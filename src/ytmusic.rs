use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::mpsc;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha1::{Digest, Sha1};

const INNERTUBE_BASE: &str = "https://music.youtube.com/youtubei/v1";
const YT_PLAYER_ENDPOINT: &str = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false";
const SONGS_FILTER_PARAM: &str = "EgWKAQIIAWoKEAkQBRAKEAMQBA==";
const MAX_SONG_DURATION_SECS: f32 = 10.0 * 60.0;
const CHUNK_READ_BYTES: u64 = 256 * 1024;
const MAX_CACHED_AUDIO_FILES: usize = 40;
const UNPLAYABLE_TTL: Duration = Duration::from_secs(10 * 60);
const DIRECT_STREAM_TTL: Duration = Duration::from_secs(20 * 60);

struct DirectStreamEntry {
    url: String,
    user_agent: String,
    content_type: String,
    created_at: Instant,
}

static DIRECT_STREAM_CACHE: OnceLock<Mutex<HashMap<String, DirectStreamEntry>>> = OnceLock::new();

fn direct_stream_cache() -> &'static Mutex<HashMap<String, DirectStreamEntry>> {
    DIRECT_STREAM_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

// Per-video lock so concurrent <audio> range requests only spawn one yt-dlp download.
static DOWNLOAD_LOCKS: OnceLock<Mutex<HashMap<String, Arc<Mutex<()>>>>> = OnceLock::new();
static UNPLAYABLE_CACHE: OnceLock<Mutex<HashMap<String, (String, Instant)>>> = OnceLock::new();
static PLAYLIST_CACHE: OnceLock<Mutex<HashMap<String, Vec<TrackItem>>>> = OnceLock::new();
static MOOD_CATEGORY_CACHE: OnceLock<Mutex<HashMap<String, Vec<PlaylistItem>>>> = OnceLock::new();
static PODCAST_CACHE: OnceLock<Mutex<Option<Vec<TrackItem>>>> = OnceLock::new();
static PREFETCH_TX: OnceLock<Mutex<mpsc::Sender<String>>> = OnceLock::new();
static HTTP_CLIENT: OnceLock<Client> = OnceLock::new();

fn playlist_cache() -> &'static Mutex<HashMap<String, Vec<TrackItem>>> {
    PLAYLIST_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn mood_category_cache() -> &'static Mutex<HashMap<String, Vec<PlaylistItem>>> {
    MOOD_CATEGORY_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn podcast_cache() -> &'static Mutex<Option<Vec<TrackItem>>> {
    PODCAST_CACHE.get_or_init(|| Mutex::new(None))
}

fn prefetch_sender() -> mpsc::Sender<String> {
    let mutex = PREFETCH_TX.get_or_init(|| {
        let (tx, rx) = mpsc::channel::<String>();
        std::thread::spawn(move || {
            let mut seen = HashSet::new();
            while let Ok(video_id) = rx.recv() {
                if seen.insert(video_id.clone()) {
                    if resolve_direct_stream(&video_id).is_err() {
                        let _ = ensure_cached_audio(&video_id);
                    }
                }
            }
        });
        Mutex::new(tx)
    });
    mutex.lock().unwrap_or_else(|e| e.into_inner()).clone()
}

fn lock_for_video(video_id: &str) -> Arc<Mutex<()>> {
    let map_mutex = DOWNLOAD_LOCKS.get_or_init(|| Mutex::new(HashMap::new()));
    let mut map = map_mutex.lock().unwrap_or_else(|e| e.into_inner());
    map.entry(video_id.to_string())
        .or_insert_with(|| Arc::new(Mutex::new(())))
        .clone()
}

fn unplayable_cache() -> &'static Mutex<HashMap<String, (String, Instant)>> {
    UNPLAYABLE_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn known_unplayable(video_id: &str) -> Option<String> {
    let mut cache = unplayable_cache().lock().ok()?;
    if let Some((reason, at)) = cache.get(video_id) {
        if at.elapsed() < UNPLAYABLE_TTL {
            return Some(reason.clone());
        }
        cache.remove(video_id);
    }
    None
}

fn remember_unplayable(video_id: &str, reason: &str) {
    if let Ok(mut cache) = unplayable_cache().lock() {
        if cache.len() >= 64 {
            cache.clear();
        }
        cache.insert(video_id.to_string(), (reason.to_string(), Instant::now()));
    }
}

/// Lokasi folder konfigurasi aplikasi (`%APPDATA%\Resonance`) untuk opsional `cookies.txt`.
pub fn app_config_dir() -> PathBuf {
    if let Ok(app_data) = std::env::var("APPDATA") {
        let dir = PathBuf::from(app_data).join("Resonance");
        let _ = fs::create_dir_all(&dir);
        return dir;
    }
    PathBuf::from(".")
}

/// Mencari file `cookies.txt` opsional (format Netscape) untuk melewati age-gate / bot check.
pub fn find_cookies_file() -> Option<PathBuf> {
    let app_cookie = app_config_dir().join("cookies.txt");
    if app_cookie.exists() {
        return Some(app_cookie);
    }
    let local_cookie = PathBuf::from("cookies.txt");
    if local_cookie.exists() {
        return Some(local_cookie);
    }
    None
}

/// Membersihkan cache audio lama di `%TEMP%\resonance-audio` agar disk tidak penuh.
/// Menyimpan maksimal `MAX_CACHED_AUDIO_FILES` file terbaru.
pub fn prune_audio_cache() {
    let Ok(dir) = audio_cache_dir() else {
        return;
    };
    let Ok(entries) = fs::read_dir(&dir) else {
        return;
    };

    let mut files: Vec<(PathBuf, SystemTime)> = entries
        .flatten()
        .filter_map(|e| {
            let path = e.path();
            if !path.is_file() {
                return None;
            }
            let modified = e.metadata().and_then(|m| m.modified()).unwrap_or(SystemTime::UNIX_EPOCH);
            Some((path, modified))
        })
        .collect();

    if files.len() <= MAX_CACHED_AUDIO_FILES {
        return;
    }

    // Urutkan dari yang paling baru ke paling lama, lalu hapus sisanya
    files.sort_by(|a, b| b.1.cmp(&a.1));
    for (old_path, _) in files.into_iter().skip(MAX_CACHED_AUDIO_FILES) {
        let _ = fs::remove_file(old_path);
    }
}

/// Menghapus seluruh file cache audio sementara di `%TEMP%\resonance-audio` dan cache URL stream.
pub fn clear_audio_cache() {
    if let Ok(mut cache) = direct_stream_cache().lock() {
        cache.clear();
    }
    let Ok(dir) = audio_cache_dir() else {
        return;
    };
    let Ok(entries) = fs::read_dir(&dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_file() {
            let _ = fs::remove_file(path);
        }
    }
}

fn http_client() -> Result<&'static Client, String> {
    if let Some(c) = HTTP_CLIENT.get() {
        return Ok(c);
    }
    let client = Client::builder()
        .timeout(Duration::from_secs(30))
        .pool_max_idle_per_host(6)
        .user_agent(
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) \
             AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
        )
        .build()
        .map_err(|err| format!("Gagal membuat HTTP client: {err}"))?;
    let _ = HTTP_CLIENT.set(client);
    Ok(HTTP_CLIENT.get().expect("HTTP_CLIENT baru saja di-set"))
}

/// Data profil akun YouTube Music yang sedang login.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccountProfile {
    pub name: String,
    pub handle: String,
    pub avatar_url: String,
}

/// Ringkasan playlist milik akun untuk ditampilkan di sidebar.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlaylistItem {
    pub id: String,
    pub title: String,
    pub subtitle: String,
    pub cover_url: String,
}

/// Data lengkap akun saat login (profil + daftar playlist).
#[derive(Debug, Clone)]
pub struct AccountData {
    pub profile: AccountProfile,
    pub playlists: Vec<PlaylistItem>,
}

/// Data lagu ringkas yang dikirim dari Rust ke UI JavaScript lewat IPC.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrackItem {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration: f32,
    pub duration_label: String,
    pub cover_url: String,
}

/// Satu item kategori Mood atau Genre resmi dari YouTube Music (`FEmusic_moods_and_genres`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MoodGenreItem {
    pub title: String,
    pub params: String,
}

/// Kelompok kategori dari YouTube Music (mis. `Moods & moments` dan `Genres`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MoodGenreSection {
    pub title: String,
    pub items: Vec<MoodGenreItem>,
}

/// Satu section/shelf asli dari halaman Home YouTube Music
/// (mis. "Listen again", "Mixed for you", "Forgotten favorites", "Today's Hits", dll.).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HomeSection {
    pub title: String,
    #[serde(default)]
    pub subtitle: String,
    #[serde(default)]
    pub tracks: Vec<TrackItem>,
    #[serde(default)]
    pub playlists: Vec<PlaylistItem>,
}

/// Data lengkap untuk halaman Home (lagu + playlist Mix For You + section asli YT Music).
#[derive(Debug, Clone)]
pub struct HomeData {
    pub tracks: Vec<TrackItem>,
    pub mixes: Vec<PlaylistItem>,
    pub sections: Vec<HomeSection>,
}

/// Data lengkap untuk halaman New Releases (section album/single + daftar Top New Hits).
#[derive(Debug, Clone)]
pub struct NewReleasesData {
    pub tracks: Vec<TrackItem>,
    pub sections: Vec<HomeSection>,
}

/// Snapshot cache lokal (`%APPDATA%\Resonance\state_cache.json`) agar saat app dibuka
/// semua data langsung tampil instan (`0ms`) sambil di-refresh di background.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct CachedSnapshot {
    pub profile: Option<AccountProfile>,
    pub playlists: Vec<PlaylistItem>,
    pub tracks: Vec<TrackItem>,
    #[serde(default)]
    pub home_mixes: Vec<PlaylistItem>,
    #[serde(default)]
    pub home_sections: Vec<HomeSection>,
    pub new_releases: Vec<TrackItem>,
    #[serde(default)]
    pub release_sections: Vec<HomeSection>,
    #[serde(default)]
    pub mood_genres: Vec<MoodGenreSection>,
}

pub fn load_state_cache() -> Option<CachedSnapshot> {
    let path = app_config_dir().join("state_cache.json");
    let raw = fs::read_to_string(path).ok()?;
    serde_json::from_str(&raw).ok()
}

pub fn save_state_cache(snapshot: &CachedSnapshot) {
    let path = app_config_dir().join("state_cache.json");
    if let Ok(json) = serde_json::to_string(snapshot) {
        let _ = fs::write(path, json);
    }
}

pub fn clear_state_cache() {
    let path = app_config_dir().join("state_cache.json");
    let _ = fs::remove_file(path);
    if let Ok(mut cache) = playlist_cache().lock() {
        cache.clear();
    }
}

/// Response audio stream mentah untuk diteruskan ke `<audio>` di WebView.
pub struct AudioResponse {
    pub status: u16,
    pub content_type: String,
    pub content_range: Option<String>,
    pub accept_ranges: Option<String>,
    pub bytes: Vec<u8>,
}

fn build_http_client(_timeout_secs: u64) -> Result<&'static Client, String> {
    http_client()
}

fn innertube_context() -> Value {
    json!({
        "client": {
            "clientName": "WEB_REMIX",
            "clientVersion": "1.20260401.01.00",
            "hl": "en",
            "gl": "US"
        }
    })
}

/// Membaca `cookies.txt` (format Netscape) menjadi header `Cookie` + nilai `SAPISID`
/// untuk membuat header `Authorization: SAPISIDHASH ...` (sama seperti Avyra & BitChord-PC).
fn load_innertube_auth() -> Option<(String, String)> {
    let path = find_cookies_file()?;
    let raw = fs::read_to_string(path).ok()?;

    let mut pairs: Vec<String> = Vec::new();
    let mut sapisid: Option<String> = None;

    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        let cols: Vec<&str> = trimmed.split('\t').collect();
        if cols.len() < 7 {
            continue;
        }
        let name = cols[5];
        let value = cols[6];
        if (name == "SAPISID" || name == "__Secure-3PAPISID")
            && (sapisid.is_none() || name == "SAPISID")
        {
            sapisid = Some(value.to_string());
        }
        pairs.push(format!("{name}={value}"));
    }

    let sid = sapisid?;
    if pairs.is_empty() {
        return None;
    }

    let now = SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let mut hasher = Sha1::new();
    hasher.update(format!("{now} {sid} https://music.youtube.com").as_bytes());
    let hash_hex: String = hasher
        .finalize()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();

    let auth_header = format!("SAPISIDHASH {now}_{hash_hex}");
    Some((pairs.join("; "), auth_header))
}

fn innertube_post(client: &Client, endpoint: &str, mut body: Value) -> Result<Value, String> {
    if let Some(obj) = body.as_object_mut() {
        obj.insert("context".to_string(), innertube_context());
    }

    let url = format!("{INNERTUBE_BASE}/{endpoint}?prettyPrint=false");
    let mut req = client
        .post(&url)
        .header("Origin", "https://music.youtube.com")
        .header("X-Origin", "https://music.youtube.com")
        .header("Referer", "https://music.youtube.com/")
        .header("Content-Type", "application/json");

    if let Some((cookie_header, auth_header)) = load_innertube_auth() {
        req = req
            .header("Cookie", cookie_header)
            .header("Authorization", auth_header)
            .header("X-Goog-AuthUser", "0");
    }

    let res = req
        .json(&body)
        .send()
        .map_err(|err| format!("Gagal menghubungi YouTube Music ({endpoint}): {err}"))?;

    if !res.status().is_success() {
        return Err(format!("YouTube Music {endpoint} HTTP {}", res.status()));
    }

    res.json::<Value>()
        .map_err(|err| format!("Gagal membaca JSON YouTube Music ({endpoint}): {err}"))
}

/// Mengambil profil akun Google (nama, handle, avatar) dan daftar playlist pribadi.
pub fn fetch_account_data() -> Result<AccountData, String> {
    if load_innertube_auth().is_none() {
        return Err("Belum login".to_string());
    }

    let client = build_http_client(15)?;

    let menu_json = innertube_post(&client, "account/account_menu", json!({}))?;
    let profile = parse_account_profile(&menu_json).unwrap_or(AccountProfile {
        name: String::from("YouTube Account"),
        handle: String::from("Signed in"),
        avatar_url: String::new(),
    });

    let mut playlists = Vec::new();
    let mut seen = HashSet::new();
    if let Ok(pl_json) = innertube_post(
        &client,
        "browse",
        json!({ "browseId": "FEmusic_liked_playlists" }),
    ) {
        collect_playlists(&pl_json, &mut playlists, &mut seen, 20);
    }

    Ok(AccountData { profile, playlists })
}

/// Mengambil isi lagu dari sebuah playlist berdasarkan `browseId` (mis. `VLPL...` atau `VLLM`).
/// Hasil di-cache di memori agar membuka ulang playlist terasa instan.
pub fn fetch_playlist_tracks(browse_id: &str) -> Result<Vec<TrackItem>, String> {
    if let Ok(cache) = playlist_cache().lock()
        && let Some(cached) = cache.get(browse_id)
    {
        return Ok(cached.clone());
    }

    let client = build_http_client(15)?;
    let mut tracks = Vec::new();
    let mut seen = HashSet::new();

    let json = innertube_post(&client, "browse", json!({ "browseId": browse_id }))?;
    let header_cover = find_object_by_key(&json, "musicResponsiveHeaderRenderer")
        .or_else(|| find_object_by_key(&json, "musicDetailHeaderRenderer"))
        .map(extract_best_thumbnail)
        .unwrap_or_default();

    collect_tracks(&json, &mut tracks, &mut seen, 50);
    for track in tracks.iter_mut() {
        if track.cover_url.is_empty() {
            if !header_cover.is_empty() {
                track.cover_url = header_cover.clone();
            } else {
                track.cover_url = yt_fallback_thumbnail(&track.id);
            }
        }
    }
    fill_missing_durations(client, &mut [&mut tracks]);

    if let Ok(mut cache) = playlist_cache().lock() {
        cache.insert(browse_id.to_string(), tracks.clone());
    }

    Ok(tracks)
}

/// Menghapus file `cookies.txt` saat user Sign Out.
pub fn clear_cookies_file() {
    let app_cookie = app_config_dir().join("cookies.txt");
    let _ = fs::remove_file(app_cookie);
    let local_cookie = PathBuf::from("cookies.txt");
    let _ = fs::remove_file(local_cookie);
}

/// Menyimpan cookie sesi dari jendela login WebView2 ke `%APPDATA%\Resonance\cookies.txt`
/// dalam format Netscape agar otomatis dibaca oleh `yt-dlp`.
pub fn save_netscape_cookies(entries: &[(String, String, bool, i64, String, String)]) -> Result<(), String> {
    let mut content = String::from("# Netscape HTTP Cookie File\n");
    for (domain, path, secure, expires, name, value) in entries {
        let include_subdomains = if domain.starts_with('.') { "TRUE" } else { "FALSE" };
        let secure_str = if *secure { "TRUE" } else { "FALSE" };
        content.push_str(&format!(
            "{domain}\t{include_subdomains}\t{path}\t{secure_str}\t{expires}\t{name}\t{value}\n"
        ));
    }

    let cookie_path = app_config_dir().join("cookies.txt");
    fs::write(&cookie_path, content)
        .map_err(|err| format!("Gagal menyimpan session cookies: {err}"))
}

/// Mengambil data untuk halaman **Home** (lagu + playlist *Mix For You* + section asli YouTube Music):
/// - Memanggil `FEmusic_home` (+ 1 continuation jika perlu) agar seluruh shelf seperti
///   *Listen again*, *Mixed for you*, *Forgotten favorites*, *Recommended albums*, dll. ikut terbawa.
/// - Jika Guest atau data kurang -> lengkapi dari chart `Top 100 Songs Global` & `FEmusic_explore`.
pub fn fetch_home_data() -> Result<HomeData, String> {
    let client = build_http_client(15)?;
    let mut tracks = Vec::new();
    let mut seen_tracks = HashSet::new();
    let mut mixes = Vec::new();
    let mut seen_mixes = HashSet::new();
    let mut sections = Vec::new();
    let mut seen_sections = HashSet::new();

    if let Ok(home_json) =
        innertube_post(&client, "browse", json!({ "browseId": "FEmusic_home" }))
    {
        collect_home_sections(&home_json, &mut sections, &mut seen_sections);
        collect_tracks(&home_json, &mut tracks, &mut seen_tracks, 24);
        collect_playlists(&home_json, &mut mixes, &mut seen_mixes, 12);

        // Tarik 1 halaman continuation dari FEmusic_home jika shelf masih sedikit (< 5)
        if sections.len() < 5
            && let Some(cont_token) = extract_continuation_token(&home_json)
            && let Ok(cont_json) =
                innertube_post(&client, "browse", json!({ "continuation": cont_token }))
        {
            collect_home_sections(&cont_json, &mut sections, &mut seen_sections);
            if tracks.len() < 24 {
                collect_tracks(&cont_json, &mut tracks, &mut seen_tracks, 24);
            }
            if mixes.len() < 12 {
                collect_playlists(&cont_json, &mut mixes, &mut seen_mixes, 12);
            }
        }
    }

    if tracks.len() < 12
        && let Ok(chart_json) = innertube_post(
            &client,
            "browse",
            json!({ "browseId": "VLPL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i" }),
        )
    {
        collect_tracks(&chart_json, &mut tracks, &mut seen_tracks, 24);
    }

    if (tracks.len() < 12 || mixes.len() < 6 || sections.len() < 3)
        && let Ok(explore_json) =
            innertube_post(&client, "browse", json!({ "browseId": "FEmusic_explore" }))
    {
        if sections.len() < 4 {
            collect_home_sections(&explore_json, &mut sections, &mut seen_sections);
        }
        if tracks.len() < 12 {
            collect_tracks(&explore_json, &mut tracks, &mut seen_tracks, 24);
        }
        if mixes.len() < 6 {
            collect_playlists(&explore_json, &mut mixes, &mut seen_mixes, 12);
        }
    }

    if tracks.is_empty() && mixes.is_empty() && sections.is_empty() {
        return Err("Tidak ada lagu yang ditemukan dari YouTube Music".to_string());
    }

    sections.truncate(8);
    {
        let mut groups: Vec<&mut Vec<TrackItem>> = vec![&mut tracks];
        for sec in sections.iter_mut() {
            groups.push(&mut sec.tracks);
        }
        fill_missing_durations(client, &mut groups);
    }
    Ok(HomeData {
        tracks,
        mixes,
        sections,
    })
}

/// Mengambil data untuk halaman **New Releases** dari endpoint resmi YouTube Music:
/// - `New Albums & Singles` (`FEmusic_new_releases`)
/// - `New Albums` & `New Singles` (`FEmusic_new_releases_albums`, dipisah berdasarkan label Album/EP vs Single)
/// - `Top New Hits` (lagu baru dari `FEmusic_new_releases` + `FEmusic_explore` + durasi)
pub fn fetch_new_releases() -> Result<NewReleasesData, String> {
    let client = build_http_client(15)?;
    let mut tracks = Vec::new();
    let mut seen_tracks = HashSet::new();
    let mut albums_and_singles = Vec::new();
    let mut seen_featured = HashSet::new();

    if let Ok(nr_json) =
        innertube_post(&client, "browse", json!({ "browseId": "FEmusic_new_releases" }))
    {
        collect_playlists(&nr_json, &mut albums_and_singles, &mut seen_featured, 18);
        collect_tracks(&nr_json, &mut tracks, &mut seen_tracks, 20);
    }

    let mut all_releases = Vec::new();
    let mut seen_all = HashSet::new();
    if let Ok(albums_json) = innertube_post(
        &client,
        "browse",
        json!({ "browseId": "FEmusic_new_releases_albums" }),
    ) {
        collect_playlists(&albums_json, &mut all_releases, &mut seen_all, 60);
    }

    let mut new_albums = Vec::new();
    let mut new_singles = Vec::new();
    for item in all_releases {
        let lower = item.subtitle.to_ascii_lowercase();
        if lower.starts_with("single") {
            if new_singles.len() < 18 {
                new_singles.push(item);
            }
        } else if lower.starts_with("album") || lower.starts_with("ep") {
            if new_albums.len() < 18 {
                new_albums.push(item);
            }
        }
    }

    if tracks.len() < 12
        && let Ok(explore_json) =
            innertube_post(&client, "browse", json!({ "browseId": "FEmusic_explore" }))
    {
        collect_tracks(&explore_json, &mut tracks, &mut seen_tracks, 20);
    }

    if tracks.len() < 8
        && let Ok(search_json) = innertube_post(
            &client,
            "search",
            json!({
                "query": "new songs 2026",
                "params": SONGS_FILTER_PARAM
            }),
        )
    {
        collect_tracks(&search_json, &mut tracks, &mut seen_tracks, 20);
    }

    fill_missing_durations(client, &mut [&mut tracks]);

    let mut sections = Vec::new();
    if !albums_and_singles.is_empty() {
        sections.push(HomeSection {
            title: String::from("New Albums & Singles"),
            subtitle: String::new(),
            tracks: Vec::new(),
            playlists: albums_and_singles,
        });
    }
    if !new_albums.is_empty() {
        sections.push(HomeSection {
            title: String::from("New Albums"),
            subtitle: String::new(),
            tracks: Vec::new(),
            playlists: new_albums,
        });
    }
    if !new_singles.is_empty() {
        sections.push(HomeSection {
            title: String::from("New Singles"),
            subtitle: String::new(),
            tracks: Vec::new(),
            playlists: new_singles,
        });
    }

    if tracks.is_empty() && sections.is_empty() {
        return Err("Tidak ada rilis baru yang ditemukan dari YouTube Music".to_string());
    }

    Ok(NewReleasesData { tracks, sections })
}

/// Mengambil daftar kategori **Moods & moments** dan **Genres** resmi dari YouTube Music
/// (`POST /youtubei/v1/browse` dengan `browseId: "FEmusic_moods_and_genres"`).
pub fn fetch_moods_and_genres() -> Result<Vec<MoodGenreSection>, String> {
    let client = build_http_client(15)?;
    let json = innertube_post(
        &client,
        "browse",
        json!({ "browseId": "FEmusic_moods_and_genres" }),
    )?;

    let mut sections = Vec::new();
    collect_mood_genre_sections(&json, &mut sections);

    if sections.is_empty() {
        return Err("Tidak ada kategori Mood & Genre dari YouTube Music".to_string());
    }

    Ok(sections)
}

/// Mengambil daftar playlist kurasi untuk satu kategori Mood/Genre YouTube Music
/// (`browseId: "FEmusic_moods_and_genres_category"` + `params`).
pub fn fetch_mood_category_playlists(params: &str) -> Result<Vec<PlaylistItem>, String> {
    if params.trim().is_empty() {
        return Ok(Vec::new());
    }

    if let Ok(cache) = mood_category_cache().lock()
        && let Some(cached) = cache.get(params)
    {
        return Ok(cached.clone());
    }

    let client = build_http_client(15)?;
    let json = innertube_post(
        &client,
        "browse",
        json!({
            "browseId": "FEmusic_moods_and_genres_category",
            "params": params
        }),
    )?;

    let mut playlists = Vec::new();
    let mut seen = HashSet::new();
    collect_playlists(&json, &mut playlists, &mut seen, 24);

    if let Ok(mut cache) = mood_category_cache().lock() {
        cache.insert(params.to_string(), playlists.clone());
    }

    Ok(playlists)
}

/// Banyak item di feed Home / playlist / explore (`musicTwoRowItemRenderer`) tidak membawa durasi.
/// Durasinya dilengkapi lewat `music/get_queue` (1 request per 40 lagu) agar kolom durasi terisi.
fn needs_duration(track: &TrackItem) -> bool {
    track.duration <= 0.0 || track.duration_label.is_empty() || track.duration_label == "—"
}

fn collect_queue_durations(value: &Value, out: &mut HashMap<String, String>) {
    match value {
        Value::Object(map) => {
            if let Some(renderer) = map.get("playlistPanelVideoRenderer")
                && let Some(id) = renderer.get("videoId").and_then(Value::as_str)
            {
                let label = join_runs(renderer.pointer("/lengthText/runs"));
                if looks_like_duration(&label) {
                    out.insert(id.to_string(), label);
                }
            }
            for child in map.values() {
                collect_queue_durations(child, out);
            }
        }
        Value::Array(items) => {
            for child in items {
                collect_queue_durations(child, out);
            }
        }
        _ => {}
    }
}

fn fill_missing_durations(client: &Client, groups: &mut [&mut Vec<TrackItem>]) {
    let mut ids: Vec<String> = Vec::new();
    let mut seen = HashSet::new();
    for group in groups.iter() {
        for track in group.iter() {
            if needs_duration(track) && seen.insert(track.id.clone()) {
                ids.push(track.id.clone());
            }
        }
    }
    if ids.is_empty() {
        return;
    }

    let mut found: HashMap<String, String> = HashMap::new();
    for chunk in ids.chunks(40) {
        if let Ok(json) = innertube_post(client, "music/get_queue", json!({ "videoIds": chunk })) {
            collect_queue_durations(&json, &mut found);
        }
    }
    if found.is_empty() {
        return;
    }

    for group in groups.iter_mut() {
        for track in group.iter_mut() {
            if let Some(label) = found.get(&track.id) {
                track.duration = parse_duration_secs(label);
                track.duration_label = label.clone();
            }
        }
    }
}

/// Mengambil daftar episode **Podcasts** dari YouTube Music (library pribadi jika login + pencarian populer).
pub fn fetch_podcasts(query_override: Option<&str>) -> Result<Vec<TrackItem>, String> {
    let custom_q = query_override.map(str::trim).filter(|s| !s.is_empty());

    if custom_q.is_none()
        && let Ok(cache) = podcast_cache().lock()
        && let Some(cached) = cache.as_ref()
    {
        return Ok(cached.clone());
    }

    let client = build_http_client(15)?;
    let mut episodes = Vec::new();
    let mut seen = HashSet::new();

    if custom_q.is_none()
        && load_innertube_auth().is_some()
        && let Ok(lib_json) = innertube_post(
            &client,
            "browse",
            json!({ "browseId": "FEmusic_library_non_music_audio_list" }),
        )
    {
        collect_podcast_episodes(&lib_json, &mut episodes, &mut seen, 20);
    }

    let search_q = custom_q.unwrap_or("podcast episode");
    if episodes.len() < 12
        && let Ok(search_json) = innertube_post(
            &client,
            "search",
            json!({
                "query": search_q,
                "params": "EgWKAQJQAWoSEAUQCRADEAQQCBMQERAOEBMQEg=="
            }),
        )
    {
        collect_podcast_episodes(&search_json, &mut episodes, &mut seen, 24);
    }

    if episodes.is_empty()
        && let Ok(fallback_json) =
            innertube_post(&client, "search", json!({ "query": format!("{search_q} podcast") }))
    {
        collect_podcast_episodes(&fallback_json, &mut episodes, &mut seen, 24);
    }

    fill_missing_durations(client, &mut [&mut episodes]);

    if custom_q.is_none()
        && !episodes.is_empty()
        && let Ok(mut cache) = podcast_cache().lock()
    {
        *cache = Some(episodes.clone());
    }

    Ok(episodes)
}

/// Mencari lagu di YouTube Music (`POST /youtubei/v1/search`).
pub fn search_tracks(query: &str) -> Result<Vec<TrackItem>, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }

    let client = build_http_client(15)?;
    let mut tracks = Vec::new();
    let mut seen = HashSet::new();

    let songs_json = innertube_post(
        &client,
        "search",
        json!({
            "query": trimmed,
            "params": SONGS_FILTER_PARAM
        }),
    )?;
    collect_tracks(&songs_json, &mut tracks, &mut seen, 30);

    // Fallback tanpa filter Songs jika filter mengembalikan kosong
    if tracks.is_empty() {
        let fallback_json = innertube_post(&client, "search", json!({ "query": trimmed }))?;
        collect_tracks(&fallback_json, &mut tracks, &mut seen, 30);
    }

    Ok(tracks)
}

/// Hybrid Audio Engine 2-Tingkat:
/// 0. Cek cache disk lokal (`0ms`) jika sudah pernah diunduh lewat fallback.
/// 1. Jalur Cepat (~1,5 detik): Pure Rust InnerTube `/youtubei/v1/player` (`IOS -> ANDROID_VR -> VISIONOS`)
///    + streaming chunk 256 KB dengan `User-Agent` yang cocok.
/// 2. Jalur Fallback: `yt-dlp` (tanpa cookies dulu agar lebih cepat, baru pakai cookies jika diminta).
pub fn fetch_audio_stream(
    video_id: &str,
    range_header: Option<&str>,
) -> Result<AudioResponse, String> {
    if let Ok(dir) = audio_cache_dir()
        && let Some(existing) = find_cached_audio_file(&dir, video_id)
    {
        return serve_local_audio_range(&existing, range_header);
    }

    if let Some(reason) = known_unplayable(video_id) {
        return Err(reason);
    }

    // Tier 1: Direct InnerTube `/player` (Pure Rust, ~1,5 detik sampai bunyi!)
    if let Ok(resp) = fetch_direct_innertube_stream(video_id, range_header) {
        return Ok(resp);
    }

    // Tier 2: Fallback ke `yt-dlp` lokal
    let audio_path = ensure_cached_audio(video_id)?;
    serve_local_audio_range(&audio_path, range_header)
}

const DIRECT_CLIENTS: [(&str, &str, &str); 3] = [
    (
        "ANDROID_VR",
        "1.60.19",
        "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
    ),
    (
        "IOS",
        "20.10.4",
        "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
    ),
    (
        "VISIONOS",
        "0.1",
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
    ),
];

fn resolve_client_stream_url(
    client: &Client,
    video_id: &str,
    client_name: &str,
    client_version: &str,
    ua: &str,
) -> Option<(String, String)> {
    let body = json!({
        "videoId": video_id,
        "contentCheckOk": true,
        "racyCheckOk": true,
        "context": {
            "client": {
                "clientName": client_name,
                "clientVersion": client_version,
                "hl": "en",
                "gl": "US"
            }
        }
    });

    let res = client
        .post(YT_PLAYER_ENDPOINT)
        .header("User-Agent", ua)
        .header("Content-Type", "application/json")
        .json(&body)
        .send()
        .ok()?;

    if !res.status().is_success() {
        return None;
    }

    let data = res.json::<Value>().ok()?;
    if data.pointer("/playabilityStatus/status").and_then(Value::as_str) != Some("OK") {
        return None;
    }

    let formats = data
        .pointer("/streamingData/adaptiveFormats")
        .and_then(Value::as_array)?;

    let best = formats
        .iter()
        .filter(|f| {
            let mime = f.get("mimeType").and_then(Value::as_str).unwrap_or("");
            mime.starts_with("audio/mp4") && f.get("url").and_then(Value::as_str).is_some()
        })
        .max_by_key(|f| f.get("bitrate").and_then(Value::as_u64).unwrap_or(0))
        .or_else(|| {
            formats.iter().find(|f| {
                let mime = f.get("mimeType").and_then(Value::as_str).unwrap_or("");
                mime.starts_with("audio/") && f.get("url").and_then(Value::as_str).is_some()
            })
        })?;

    let url = best.get("url").and_then(Value::as_str)?;
    let mime = best
        .get("mimeType")
        .and_then(Value::as_str)
        .unwrap_or("audio/mp4")
        .split(';')
        .next()
        .unwrap_or("audio/mp4")
        .to_string();

    Some((url.to_string(), mime))
}

fn resolve_direct_stream(video_id: &str) -> Result<(String, String, String), String> {
    if let Ok(cache) = direct_stream_cache().lock()
        && let Some(entry) = cache.get(video_id)
        && entry.created_at.elapsed() < DIRECT_STREAM_TTL
    {
        return Ok((
            entry.url.clone(),
            entry.user_agent.clone(),
            entry.content_type.clone(),
        ));
    }

    let client = build_http_client(12)?;
    for (client_name, client_version, ua) in DIRECT_CLIENTS {
        if let Some((url, mime)) =
            resolve_client_stream_url(client, video_id, client_name, client_version, ua)
        {
            if let Ok(mut cache) = direct_stream_cache().lock() {
                cache.insert(
                    video_id.to_string(),
                    DirectStreamEntry {
                        url: url.clone(),
                        user_agent: ua.to_string(),
                        content_type: mime.clone(),
                        created_at: Instant::now(),
                    },
                );
            }
            return Ok((url, ua.to_string(), mime));
        }
    }

    Err("Direct InnerTube tidak tersedia untuk lagu ini".to_string())
}

fn normalize_direct_range(range_header: Option<&str>) -> String {
    match range_header {
        None => format!("bytes=0-{}", CHUNK_READ_BYTES - 1),
        Some(raw) => {
            let trimmed = raw.trim();
            if let Some(rest) = trimmed.strip_prefix("bytes=")
                && let Some((start_str, end_str)) = rest.split_once('-')
                && end_str.is_empty()
                && let Ok(start) = start_str.parse::<u64>()
            {
                let end = start + CHUNK_READ_BYTES - 1;
                return format!("bytes={start}-{end}");
            }
            trimmed.to_string()
        }
    }
}

fn try_fetch_stream_chunk(
    client: &Client,
    url: &str,
    ua: &str,
    fallback_mime: &str,
    range: &str,
) -> Result<AudioResponse, u16> {
    let res = client
        .get(url)
        .header("User-Agent", ua)
        .header(reqwest::header::RANGE, range)
        .send()
        .map_err(|_| 0u16)?;

    let status = res.status().as_u16();
    if !res.status().is_success() {
        return Err(status);
    }

    let content_type = res
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or(fallback_mime)
        .to_string();

    let content_range = res
        .headers()
        .get(reqwest::header::CONTENT_RANGE)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string());

    let accept_ranges = res
        .headers()
        .get(reqwest::header::ACCEPT_RANGES)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string())
        .or_else(|| Some("bytes".to_string()));

    let bytes = res.bytes().map_err(|_| 0u16)?.to_vec();

    Ok(AudioResponse {
        status,
        content_type,
        content_range,
        accept_ranges,
        bytes,
    })
}

fn fetch_direct_innertube_stream(
    video_id: &str,
    range_header: Option<&str>,
) -> Result<AudioResponse, String> {
    let client = build_http_client(15)?;
    let range = normalize_direct_range(range_header);

    let cached_entry = direct_stream_cache()
        .lock()
        .ok()
        .and_then(|cache| {
            cache
                .get(video_id)
                .filter(|e| e.created_at.elapsed() < DIRECT_STREAM_TTL)
                .map(|e| (e.url.clone(), e.user_agent.clone(), e.content_type.clone()))
        });

    if let Some((url, ua, mime)) = cached_entry {
        match try_fetch_stream_chunk(client, &url, &ua, &mime, &range) {
            Ok(resp) => return Ok(resp),
            Err(_) => {
                if let Ok(mut cache) = direct_stream_cache().lock() {
                    cache.remove(video_id);
                }
            }
        }
    }

    let mut last_status = 0u16;
    for (client_name, client_version, ua) in DIRECT_CLIENTS {
        let Some((url, mime)) =
            resolve_client_stream_url(client, video_id, client_name, client_version, ua)
        else {
            continue;
        };

        match try_fetch_stream_chunk(client, &url, ua, &mime, &range) {
            Ok(resp) => {
                if let Ok(mut cache) = direct_stream_cache().lock() {
                    cache.insert(
                        video_id.to_string(),
                        DirectStreamEntry {
                            url,
                            user_agent: ua.to_string(),
                            content_type: mime,
                            created_at: Instant::now(),
                        },
                    );
                }
                return Ok(resp);
            }
            Err(status) => {
                last_status = status;
            }
        }
    }

    Err(format!("Direct stream gagal (HTTP {last_status})"))
}

fn audio_cache_dir() -> Result<PathBuf, String> {
    let dir = std::env::temp_dir().join("resonance-audio");
    fs::create_dir_all(&dir).map_err(|err| format!("Gagal membuat folder cache audio: {err}"))?;
    Ok(dir)
}

fn find_cached_audio_file(dir: &Path, video_id: &str) -> Option<PathBuf> {
    for ext in ["m4a", "webm", "opus", "mp3", "ogg", "mp4"] {
        let candidate = dir.join(format!("{video_id}.{ext}"));
        if candidate.exists()
            && fs::metadata(&candidate)
                .map(|m| m.len() > 0)
                .unwrap_or(false)
        {
            return Some(candidate);
        }
    }
    None
}

fn ensure_cached_audio(video_id: &str) -> Result<PathBuf, String> {
    if video_id.is_empty()
        || !video_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err(format!("video_id tidak valid: {video_id}"));
    }

    let dir = audio_cache_dir()?;
    if let Some(existing) = find_cached_audio_file(&dir, video_id) {
        return Ok(existing);
    }

    if let Some(reason) = known_unplayable(video_id) {
        return Err(reason);
    }

    // Pastikan hanya 1 proses `yt-dlp` yang berjalan untuk video_id yang sama
    let video_lock = lock_for_video(video_id);
    let _guard = video_lock.lock().unwrap_or_else(|e| e.into_inner());

    if let Some(existing) = find_cached_audio_file(&dir, video_id) {
        return Ok(existing);
    }

    let out_template = dir.join(format!("{video_id}.%(ext)s"));
    let out_str = out_template.to_string_lossy().to_string();
    let watch_url = format!("https://music.youtube.com/watch?v={video_id}");

    // Coba tanpa cookies dulu (jauh lebih cepat); hanya pakai cookies jika YouTube meminta verifikasi.
    let mut last_stderr = String::new();
    let attempts: Vec<Option<PathBuf>> = match find_cookies_file() {
        Some(cookies) => vec![None, Some(cookies)],
        None => vec![None],
    };

    for cookie_opt in attempts {
        let mut cmd = Command::new(find_yt_dlp());
        cmd.args([
            "--no-playlist",
            "--no-warnings",
            "--no-part",
            "--no-mtime",
            "--socket-timeout",
            "12",
            "-f",
            "bestaudio[ext=m4a][abr<=160]/bestaudio[ext=m4a]/bestaudio/best",
            "-o",
            &out_str,
        ]);

        if let Some(ref cookies_path) = cookie_opt {
            cmd.arg("--cookies").arg(cookies_path);
        }

        cmd.arg(&watch_url);

        if let Some(deno_dir) = find_winget_tool_dir("DenoLand.Deno", "deno.exe") {
            let current_path = std::env::var("PATH").unwrap_or_default();
            cmd.env("PATH", format!("{};{}", deno_dir.display(), current_path));
        }

        #[cfg(target_os = "windows")]
        cmd.creation_flags(CREATE_NO_WINDOW);

        let output = cmd.output().map_err(|err| {
            if err.kind() == std::io::ErrorKind::NotFound {
                "yt-dlp belum terpasang. Install lewat: winget install yt-dlp.yt-dlp".to_string()
            } else {
                format!("Gagal menjalankan yt-dlp: {err}")
            }
        })?;

        if output.status.success() {
            if let Some(cached) = find_cached_audio_file(&dir, video_id) {
                return Ok(cached);
            }
        }

        last_stderr = String::from_utf8_lossy(&output.stderr).to_string();
        let lower = last_stderr.to_ascii_lowercase();
        if lower.contains("private video") || lower.contains("video unavailable") {
            break;
        }
    }

    let lower = last_stderr.to_ascii_lowercase();
    let friendly = if lower.contains("sign in to confirm your age") {
        let msg = "Lagu dibatasi usia (18+). Sign in untuk memutarnya.".to_string();
        remember_unplayable(video_id, &msg);
        msg
    } else if lower.contains("sign in to confirm") && lower.contains("not a bot") {
        "YouTube meminta verifikasi bot. Coba Sign in atau tunggu sebentar.".to_string()
    } else if lower.contains("private video") || lower.contains("video unavailable") {
        let msg = "Lagu tidak tersedia di YouTube Music.".to_string();
        remember_unplayable(video_id, &msg);
        msg
    } else {
        last_stderr
            .lines()
            .rev()
            .find(|l| !l.trim().is_empty())
            .unwrap_or("yt-dlp gagal mengunduh audio")
            .trim()
            .to_string()
    };
    Err(friendly)
}

fn serve_local_audio_range(path: &Path, range_header: Option<&str>) -> Result<AudioResponse, String> {
    let mut file =
        File::open(path).map_err(|err| format!("Gagal membuka file cache audio: {err}"))?;
    let total_len = file
        .metadata()
        .map_err(|err| format!("Gagal membaca ukuran file audio: {err}"))?
        .len();

    if total_len == 0 {
        return Err("File cache audio kosong".to_string());
    }

    let content_type = match path.extension().and_then(|e| e.to_str()) {
        Some("m4a") | Some("mp4") => "audio/mp4",
        Some("webm") => "audio/webm",
        Some("opus") | Some("ogg") => "audio/ogg",
        Some("mp3") => "audio/mpeg",
        _ => "audio/mp4",
    }
    .to_string();

    let (start, end, is_partial) = parse_byte_range(range_header, total_len);
    let read_len = (end - start + 1) as usize;

    file.seek(SeekFrom::Start(start))
        .map_err(|err| format!("Gagal seek file audio: {err}"))?;

    let mut bytes = vec![0u8; read_len];
    file.read_exact(&mut bytes)
        .map_err(|err| format!("Gagal membaca bytes audio: {err}"))?;

    let (status, content_range) = if is_partial {
        (206, Some(format!("bytes {start}-{end}/{total_len}")))
    } else {
        (200, None)
    };

    Ok(AudioResponse {
        status,
        content_type,
        content_range,
        accept_ranges: Some("bytes".to_string()),
        bytes,
    })
}

fn parse_byte_range(range_header: Option<&str>, total_len: u64) -> (u64, u64, bool) {
    let last_byte = total_len - 1;
    let Some(raw) = range_header else {
        return (0, last_byte, false);
    };

    let trimmed = raw.trim();
    if let Some(rest) = trimmed.strip_prefix("bytes=")
        && let Some((start_str, end_str)) = rest.split_once('-')
        && let Ok(start) = start_str.parse::<u64>()
        && start <= last_byte
    {
        let end = if end_str.is_empty() {
            (start + CHUNK_READ_BYTES - 1).min(last_byte)
        } else {
            end_str.parse::<u64>().unwrap_or(last_byte).min(last_byte)
        };
        if end >= start {
            return (start, end, true);
        }
    }

    (0, last_byte, false)
}

fn find_winget_tool_dir(pkg_prefix: &str, exe_name: &str) -> Option<PathBuf> {
    let local_app_data = std::env::var("LOCALAPPDATA").ok()?;
    let packages = PathBuf::from(local_app_data)
        .join("Microsoft")
        .join("WinGet")
        .join("Packages");
    let entries = fs::read_dir(packages).ok()?;
    for entry in entries.flatten() {
        if entry.file_name().to_string_lossy().starts_with(pkg_prefix) {
            let direct = entry.path().join(exe_name);
            if direct.exists() {
                return Some(entry.path());
            }
        }
    }
    None
}

fn find_yt_dlp() -> PathBuf {
    // 1. Cek di sebelah `music-player.exe` (siap untuk bundling installer nanti)
    if let Ok(exe_path) = std::env::current_exe()
        && let Some(dir) = exe_path.parent()
    {
        let bundled = dir.join("yt-dlp.exe");
        if bundled.exists() {
            return bundled;
        }
    }

    // 2. Cek lokasi default instalasi WinGet di Windows (walau PATH terminal belum ter-refresh)
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let link = PathBuf::from(&local_app_data)
            .join("Microsoft")
            .join("WinGet")
            .join("Links")
            .join("yt-dlp.exe");
        if link.exists() {
            return link;
        }
    }

    if let Some(dir) = find_winget_tool_dir("yt-dlp.yt-dlp", "yt-dlp.exe") {
        return dir.join("yt-dlp.exe");
    }

    // 3. Fallback ke `PATH` sistem
    PathBuf::from("yt-dlp")
}

/// Memasukkan lagu ke antrian worker background tunggal agar tombol Play / Next instan
/// tanpa memicu banyak proses `yt-dlp` bersamaan.
pub fn prefetch_stream_url(video_id: &str) {
    if !video_id.is_empty() {
        let _ = prefetch_sender().send(video_id.to_string());
    }
}

// InnerTube WEB_REMIX response parsers

fn collect_tracks(value: &Value, out: &mut Vec<TrackItem>, seen: &mut HashSet<String>, max: usize) {
    if out.len() >= max {
        return;
    }

    match value {
        Value::Object(map) => {
            if let Some(renderer) = map.get("musicResponsiveListItemRenderer")
                && let Some(track) = parse_responsive_item(renderer)
                && seen.insert(track.id.clone())
            {
                out.push(track);
                if out.len() >= max {
                    return;
                }
            }

            if let Some(renderer) = map.get("musicTwoRowItemRenderer")
                && let Some(track) = parse_two_row_item(renderer)
                && seen.insert(track.id.clone())
            {
                out.push(track);
                if out.len() >= max {
                    return;
                }
            }

            for child in map.values() {
                collect_tracks(child, out, seen, max);
                if out.len() >= max {
                    return;
                }
            }
        }
        Value::Array(items) => {
            for child in items {
                collect_tracks(child, out, seen, max);
                if out.len() >= max {
                    return;
                }
            }
        }
        _ => {}
    }
}

fn collect_podcast_episodes(
    value: &Value,
    out: &mut Vec<TrackItem>,
    seen: &mut HashSet<String>,
    max: usize,
) {
    if out.len() >= max {
        return;
    }

    match value {
        Value::Object(map) => {
            if let Some(renderer) = map.get("musicResponsiveListItemRenderer")
                && let Some(ep) = parse_podcast_item(renderer)
                && seen.insert(ep.id.clone())
            {
                out.push(ep);
                if out.len() >= max {
                    return;
                }
            }
            if let Some(renderer) = map.get("musicMultiRowListItemRenderer")
                && let Some(ep) = parse_multi_row_podcast(renderer)
                && seen.insert(ep.id.clone())
            {
                out.push(ep);
                if out.len() >= max {
                    return;
                }
            }
            for child in map.values() {
                collect_podcast_episodes(child, out, seen, max);
                if out.len() >= max {
                    return;
                }
            }
        }
        Value::Array(items) => {
            for child in items {
                collect_podcast_episodes(child, out, seen, max);
                if out.len() >= max {
                    return;
                }
            }
        }
        _ => {}
    }
}

fn parse_podcast_item(item: &Value) -> Option<TrackItem> {
    let video_id = item
        .pointer("/playlistItemData/videoId")
        .or_else(|| {
            item.pointer(
                "/overlay/musicItemThumbnailOverlayRenderer/content/musicPlayButtonRenderer/playNavigationEndpoint/watchEndpoint/videoId",
            )
        })
        .or_else(|| {
            item.pointer(
                "/flexColumns/0/musicResponsiveListItemFlexColumnRenderer/text/runs/0/navigationEndpoint/watchEndpoint/videoId",
            )
        })
        .and_then(Value::as_str)?;

    let title = join_runs(
        item.pointer("/flexColumns/0/musicResponsiveListItemFlexColumnRenderer/text/runs"),
    );
    if title.is_empty() {
        return None;
    }

    let subtitle_parts = split_runs_by_bullet(
        item.pointer("/flexColumns/1/musicResponsiveListItemFlexColumnRenderer/text/runs"),
    );
    let (artist, album, duration_str) = extract_meta_parts(&subtitle_parts);
    let duration = parse_duration_secs(&duration_str);
    let duration_label = if duration_str.is_empty() {
        String::from("—")
    } else {
        duration_str
    };

    let mut cover_url = extract_best_thumbnail(item);
    if cover_url.is_empty() {
        cover_url = format!("https://i.ytimg.com/vi/{video_id}/hqdefault.jpg");
    }

    Some(TrackItem {
        id: video_id.to_string(),
        title,
        artist,
        album: if album == "Single" { String::from("Podcast") } else { album },
        duration,
        duration_label,
        cover_url,
    })
}

fn parse_multi_row_podcast(item: &Value) -> Option<TrackItem> {
    let video_id = item
        .pointer("/onTap/watchEndpoint/videoId")
        .or_else(|| {
            item.pointer(
                "/overlay/musicItemThumbnailOverlayRenderer/content/musicPlayButtonRenderer/playNavigationEndpoint/watchEndpoint/videoId",
            )
        })
        .and_then(Value::as_str)?;

    let title = join_runs(item.pointer("/title/runs"));
    if title.is_empty() {
        return None;
    }

    let subtitle = join_runs(item.pointer("/subtitle/runs"));
    let artist = if subtitle.is_empty() {
        String::from("Podcast")
    } else {
        subtitle
    };

    let mut cover_url = extract_best_thumbnail(item);
    if cover_url.is_empty() {
        cover_url = format!("https://i.ytimg.com/vi/{video_id}/hqdefault.jpg");
    }

    Some(TrackItem {
        id: video_id.to_string(),
        title,
        artist,
        album: String::from("Podcast"),
        duration: 0.0,
        duration_label: String::from("—"),
        cover_url,
    })
}

fn parse_responsive_item(item: &Value) -> Option<TrackItem> {
    let video_id = item
        .pointer("/playlistItemData/videoId")
        .or_else(|| {
            item.pointer(
                "/overlay/musicItemThumbnailOverlayRenderer/content/musicPlayButtonRenderer/playNavigationEndpoint/watchEndpoint/videoId",
            )
        })
        .or_else(|| {
            item.pointer(
                "/flexColumns/0/musicResponsiveListItemFlexColumnRenderer/text/runs/0/navigationEndpoint/watchEndpoint/videoId",
            )
        })
        .and_then(Value::as_str)?;

    let title = join_runs(
        item.pointer("/flexColumns/0/musicResponsiveListItemFlexColumnRenderer/text/runs"),
    );
    if title.is_empty() {
        return None;
    }

    let subtitle_parts = split_runs_by_bullet(
        item.pointer("/flexColumns/1/musicResponsiveListItemFlexColumnRenderer/text/runs"),
    );

    if is_non_song_item(&subtitle_parts, &title) {
        return None;
    }

    let (artist, album, duration_str) = extract_meta_parts(&subtitle_parts);

    let fixed_duration = join_runs(
        item.pointer("/fixedColumns/0/musicResponsiveListItemFixedColumnRenderer/text/runs"),
    );
    let final_dur_str = if !fixed_duration.is_empty() && looks_like_duration(&fixed_duration) {
        fixed_duration
    } else {
        duration_str
    };

    let duration = parse_duration_secs(&final_dur_str);
    if duration > MAX_SONG_DURATION_SECS {
        return None;
    }
    let duration_label = if final_dur_str.is_empty() {
        String::from("—")
    } else {
        final_dur_str
    };

    let mut cover_url = extract_best_thumbnail(item);
    if cover_url.is_empty() {
        cover_url = yt_fallback_thumbnail(video_id);
    }

    Some(TrackItem {
        id: video_id.to_string(),
        title,
        artist,
        album,
        duration,
        duration_label,
        cover_url,
    })
}

fn parse_two_row_item(item: &Value) -> Option<TrackItem> {
    let video_id = item
        .pointer("/navigationEndpoint/watchEndpoint/videoId")
        .or_else(|| {
            item.pointer(
                "/thumbnailOverlay/musicItemThumbnailOverlayRenderer/content/musicPlayButtonRenderer/playNavigationEndpoint/watchEndpoint/videoId",
            )
        })
        .and_then(Value::as_str)?;

    let title = join_runs(item.pointer("/title/runs"));
    if title.is_empty() {
        return None;
    }

    let subtitle_parts = split_runs_by_bullet(item.pointer("/subtitle/runs"));
    if is_non_song_item(&subtitle_parts, &title) {
        return None;
    }

    let (artist, album, duration_str) = extract_meta_parts(&subtitle_parts);
    let duration = parse_duration_secs(&duration_str);
    if duration > MAX_SONG_DURATION_SECS {
        return None;
    }
    let duration_label = if duration_str.is_empty() {
        String::from("—")
    } else {
        duration_str
    };

    let mut cover_url = extract_best_thumbnail(item);
    if cover_url.is_empty() {
        cover_url = yt_fallback_thumbnail(video_id);
    }

    Some(TrackItem {
        id: video_id.to_string(),
        title,
        artist,
        album,
        duration,
        duration_label,
        cover_url,
    })
}

fn join_runs(runs: Option<&Value>) -> String {
    let Some(arr) = runs.and_then(Value::as_array) else {
        return String::new();
    };
    arr.iter()
        .filter_map(|r| r.get("text").and_then(Value::as_str))
        .collect::<Vec<_>>()
        .join("")
        .trim()
        .to_string()
}

fn split_runs_by_bullet(runs: Option<&Value>) -> Vec<String> {
    let Some(arr) = runs.and_then(Value::as_array) else {
        return Vec::new();
    };

    let mut parts = Vec::new();
    let mut current = String::new();

    for run in arr {
        let Some(text) = run.get("text").and_then(Value::as_str) else {
            continue;
        };
        if text.trim() == "•" {
            let trimmed = current.trim().to_string();
            if !trimmed.is_empty() {
                parts.push(trimmed);
            }
            current.clear();
        } else {
            current.push_str(text);
        }
    }

    let trimmed = current.trim().to_string();
    if !trimmed.is_empty() {
        parts.push(trimmed);
    }

    parts
}

fn is_non_song_item(parts: &[String], title: &str) -> bool {
    let has_non_song_label = parts.iter().any(|part| {
        let lower = part.trim().to_ascii_lowercase();
        matches!(
            lower.as_str(),
            "playlist" | "album" | "ep" | "artist" | "podcast" | "episode" | "station"
        )
    });
    if has_non_song_label {
        return true;
    }

    // Hindari video kompilasi/playlist panjang di hasil pencarian
    let t = title.to_ascii_lowercase();
    t.contains("top 100 songs")
        || t.contains("top hits 20")
        || t.contains("nonstop")
        || t.contains("playlist mix")
}

fn extract_meta_parts(parts: &[String]) -> (String, String, String) {
    let mut artist = String::new();
    let mut album = String::new();
    let mut duration = String::new();

    for part in parts {
        let lower = part.to_ascii_lowercase();
        if matches!(lower.as_str(), "song" | "video" | "single" | "ep" | "album")
            || lower.contains("views")
            || lower.contains("plays")
        {
            continue;
        }
        if looks_like_duration(part) {
            duration = part.clone();
        } else if artist.is_empty() {
            artist = part.clone();
        } else if album.is_empty() {
            album = part.clone();
        }
    }

    if artist.is_empty() {
        artist = String::from("YouTube Music");
    }
    if album.is_empty() {
        album = String::from("Single");
    }

    (artist, album, duration)
}

fn yt_fallback_thumbnail(video_id: &str) -> String {
    if video_id.is_empty() {
        return String::new();
    }
    format!("https://i.ytimg.com/vi/{video_id}/hqdefault.jpg")
}

fn extract_best_thumbnail(item: &Value) -> String {
    let thumbs = item
        .pointer("/thumbnail/musicThumbnailRenderer/thumbnail/thumbnails")
        .or_else(|| item.pointer("/thumbnailRenderer/musicThumbnailRenderer/thumbnail/thumbnails"))
        .or_else(|| item.pointer("/thumbnail/croppedSquareThumbnailRenderer/thumbnail/thumbnails"))
        .or_else(|| item.pointer("/thumbnail/thumbnails"))
        .and_then(Value::as_array);

    let Some(list) = thumbs else {
        return String::new();
    };

    list.iter()
        .max_by_key(|t| t.get("width").and_then(Value::as_u64).unwrap_or(0))
        .and_then(|t| t.get("url").and_then(Value::as_str))
        .map(upgrade_thumbnail_url)
        .unwrap_or_default()
}

fn upgrade_thumbnail_url(url: &str) -> String {
    if url.contains("lh3.googleusercontent.com")
        && !url.contains('?')
        && let Some((base, suffix)) = url.rsplit_once('=')
        && (suffix.starts_with('w') || suffix.starts_with('s'))
    {
        return format!("{base}=w300-h300-l90-rj");
    }
    url.to_string()
}

fn looks_like_duration(text: &str) -> bool {
    let trimmed = text.trim();
    let mut parts = trimmed.split(':');
    let Some(first) = parts.next() else {
        return false;
    };
    let rest: Vec<&str> = parts.collect();
    !rest.is_empty()
        && rest.len() <= 2
        && first.chars().all(|c| c.is_ascii_digit())
        && rest.iter().all(|p| p.len() == 2 && p.chars().all(|c| c.is_ascii_digit()))
}

fn parse_duration_secs(text: &str) -> f32 {
    let nums: Vec<u32> = text
        .trim()
        .split(':')
        .filter_map(|p| p.parse::<u32>().ok())
        .collect();
    match nums.as_slice() {
        [m, s] => (m * 60 + s) as f32,
        [h, m, s] => (h * 3600 + m * 60 + s) as f32,
        _ => 0.0,
    }
}

fn parse_account_profile(value: &Value) -> Option<AccountProfile> {
    let header = find_object_by_key(value, "activeAccountHeaderRenderer")?;
    let name = join_runs(header.pointer("/accountName/runs"));
    if name.is_empty() {
        return None;
    }

    let handle = join_runs(header.pointer("/channelHandle/runs"));
    let email = join_runs(header.pointer("/email/runs"));
    let subtitle = if !handle.is_empty() {
        handle
    } else if !email.is_empty() {
        email
    } else {
        String::from("Signed in")
    };

    let avatar_url = header
        .pointer("/accountPhoto/thumbnails")
        .and_then(Value::as_array)
        .and_then(|arr| {
            arr.iter()
                .max_by_key(|t| t.get("width").and_then(Value::as_u64).unwrap_or(0))
                .and_then(|t| t.get("url").and_then(Value::as_str))
        })
        .unwrap_or_default()
        .to_string();

    Some(AccountProfile {
        name,
        handle: subtitle,
        avatar_url,
    })
}

fn find_object_by_key<'a>(value: &'a Value, target: &str) -> Option<&'a Value> {
    match value {
        Value::Object(map) => {
            if let Some(found) = map.get(target) {
                return Some(found);
            }
            for child in map.values() {
                if let Some(found) = find_object_by_key(child, target) {
                    return Some(found);
                }
            }
            None
        }
        Value::Array(items) => {
            for child in items {
                if let Some(found) = find_object_by_key(child, target) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

fn collect_playlists(
    value: &Value,
    out: &mut Vec<PlaylistItem>,
    seen: &mut HashSet<String>,
    max: usize,
) {
    if out.len() >= max {
        return;
    }

    match value {
        Value::Object(map) => {
            if let Some(renderer) = map.get("musicTwoRowItemRenderer")
                && let Some(pl) = parse_playlist_item(renderer)
                && seen.insert(pl.id.clone())
            {
                out.push(pl);
                if out.len() >= max {
                    return;
                }
            }
            for child in map.values() {
                collect_playlists(child, out, seen, max);
                if out.len() >= max {
                    return;
                }
            }
        }
        Value::Array(items) => {
            for child in items {
                collect_playlists(child, out, seen, max);
                if out.len() >= max {
                    return;
                }
            }
        }
        _ => {}
    }
}

fn parse_playlist_item(item: &Value) -> Option<PlaylistItem> {
    let browse_id = item
        .pointer("/navigationEndpoint/browseEndpoint/browseId")
        .and_then(Value::as_str)?;
    if !browse_id.starts_with("VL") && !browse_id.starts_with("MPREb_") && browse_id != "LM" {
        return None;
    }

    let title = join_runs(item.pointer("/title/runs"));
    if title.is_empty() || title.eq_ignore_ascii_case("new playlist") {
        return None;
    }

    let subtitle = join_runs(item.pointer("/subtitle/runs"));
    let cover_url = extract_best_thumbnail(item);

    Some(PlaylistItem {
        id: browse_id.to_string(),
        title,
        subtitle,
        cover_url,
    })
}

fn extract_continuation_token(value: &Value) -> Option<String> {
    let next = find_object_by_key(value, "nextContinuationData")?;
    next.get("continuation")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .map(String::from)
}

fn collect_home_sections(
    value: &Value,
    out: &mut Vec<HomeSection>,
    seen_titles: &mut HashSet<String>,
) {
    if out.len() >= 10 {
        return;
    }

    match value {
        Value::Object(map) => {
            if let Some(shelf) = map.get("musicCarouselShelfRenderer") {
                let title = join_runs(
                    shelf.pointer("/header/musicCarouselShelfBasicHeaderRenderer/title/runs"),
                );
                let subtitle = join_runs(
                    shelf.pointer("/header/musicCarouselShelfBasicHeaderRenderer/strapline/runs"),
                );
                let key = title.to_ascii_lowercase();

                if !title.is_empty()
                    && !key.contains("moods")
                    && !key.contains("genres")
                    && seen_titles.insert(key)
                    && let Some(contents) = shelf.get("contents")
                {
                    let mut tracks = Vec::new();
                    let mut seen_t = HashSet::new();
                    collect_tracks(contents, &mut tracks, &mut seen_t, 18);

                    let mut playlists = Vec::new();
                    let mut seen_p = HashSet::new();
                    collect_playlists(contents, &mut playlists, &mut seen_p, 12);

                    if !tracks.is_empty() || !playlists.is_empty() {
                        out.push(HomeSection {
                            title,
                            subtitle,
                            tracks,
                            playlists,
                        });
                    }
                }
            }

            for child in map.values() {
                collect_home_sections(child, out, seen_titles);
                if out.len() >= 10 {
                    return;
                }
            }
        }
        Value::Array(arr) => {
            for child in arr {
                collect_home_sections(child, out, seen_titles);
                if out.len() >= 10 {
                    return;
                }
            }
        }
        _ => {}
    }
}

fn collect_mood_genre_sections(value: &Value, out: &mut Vec<MoodGenreSection>) {
    match value {
        Value::Object(map) => {
            if let Some(grid) = map.get("gridRenderer") {
                let title = join_runs(grid.pointer("/header/gridHeaderRenderer/title/runs"));
                let mut items = Vec::new();
                let mut seen = HashSet::new();

                if let Some(arr) = grid.get("items").and_then(Value::as_array) {
                    for entry in arr {
                        let Some(btn) = entry.get("musicNavigationButtonRenderer") else {
                            continue;
                        };
                        let label = join_runs(btn.pointer("/buttonText/runs"));
                        let params = btn
                            .pointer("/clickCommand/browseEndpoint/params")
                            .and_then(Value::as_str)
                            .unwrap_or_default()
                            .to_string();

                        if !label.is_empty() && !params.is_empty() && seen.insert(params.clone()) {
                            items.push(MoodGenreItem {
                                title: label,
                                params,
                            });
                        }
                    }
                }

                if !items.is_empty() {
                    out.push(MoodGenreSection {
                        title: if title.is_empty() {
                            String::from("Browse")
                        } else {
                            title
                        },
                        items,
                    });
                }
            }

            for child in map.values() {
                collect_mood_genre_sections(child, out);
            }
        }
        Value::Array(arr) => {
            for child in arr {
                collect_mood_genre_sections(child, out);
            }
        }
        _ => {}
    }
}
