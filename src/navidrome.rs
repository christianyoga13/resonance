use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use md5::{Digest, Md5};
use reqwest::blocking::Client;
use serde::Serialize;
use serde_json::Value;

use crate::integrations::NavidromeConfig;
use crate::ytmusic::{AudioResponse, PlaylistItem, TrackItem};

const SUBSONIC_API_VERSION: &str = "1.16.1";
const SUBSONIC_CLIENT: &str = "Resonance";

static ND_CLIENT: OnceLock<Client> = OnceLock::new();
static COVER_CACHE: OnceLock<Mutex<HashMap<String, (String, Vec<u8>)>>> = OnceLock::new();

fn http_client() -> Result<&'static Client, String> {
    if let Some(c) = ND_CLIENT.get() {
        return Ok(c);
    }
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .pool_max_idle_per_host(6)
        .user_agent("Resonance-Desktop")
        .build()
        .map_err(|err| format!("Navidrome HTTP client error: {err}"))?;
    let _ = ND_CLIENT.set(client);
    Ok(ND_CLIENT.get().expect("ND_CLIENT just initialized"))
}

fn cover_cache() -> &'static Mutex<HashMap<String, (String, Vec<u8>)>> {
    COVER_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct NavidromeHomeData {
    pub playlists: Vec<PlaylistItem>,
    pub recent_albums: Vec<PlaylistItem>,
    pub frequent_albums: Vec<PlaylistItem>,
    pub songs: Vec<TrackItem>,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct NavidromeSearchData {
    pub songs: Vec<TrackItem>,
    pub albums: Vec<PlaylistItem>,
}

pub fn normalize_server_url(raw: &str) -> String {
    let trimmed = raw.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return String::new();
    }
    if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        trimmed.to_string()
    } else {
        format!("https://{trimmed}")
    }
}

pub fn build_subsonic_auth_params(
    username: &str,
    password_or_key: &str,
    salt: &str,
) -> Vec<(String, String)> {
    let mut hasher = Md5::new();
    hasher.update(password_or_key.as_bytes());
    hasher.update(salt.as_bytes());
    let token = format!("{:x}", hasher.finalize());

    vec![
        ("u".to_string(), username.trim().to_string()),
        ("t".to_string(), token),
        ("s".to_string(), salt.to_string()),
        ("v".to_string(), SUBSONIC_API_VERSION.to_string()),
        ("c".to_string(), SUBSONIC_CLIENT.to_string()),
        ("f".to_string(), "json".to_string()),
    ]
}

fn make_salt() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(123456789);
    format!("res{:x}", nanos & 0xFFFF_FFFF_FFFF)
}

fn build_request_auth(
    cfg: &NavidromeConfig,
    salt: &str,
) -> (Vec<(String, String)>, Option<String>) {
    if cfg.username.trim().is_empty() {
        let key = cfg.password_or_key.trim().to_string();
        let params = vec![
            ("apiKey".to_string(), key.clone()),
            ("v".to_string(), SUBSONIC_API_VERSION.to_string()),
            ("c".to_string(), SUBSONIC_CLIENT.to_string()),
            ("f".to_string(), "json".to_string()),
        ];
        (params, Some(format!("Bearer {key}")))
    } else {
        (
            build_subsonic_auth_params(&cfg.username, &cfg.password_or_key, salt),
            None,
        )
    }
}

fn subsonic_get(
    cfg: &NavidromeConfig,
    endpoint: &str,
    extra: &[(&str, &str)],
) -> Result<Value, String> {
    let base = normalize_server_url(&cfg.server_url);
    if base.is_empty() || cfg.password_or_key.is_empty() {
        return Err("Server URL dan API Key / Password Navidrome wajib diisi.".to_string());
    }

    let url = format!("{base}/rest/{endpoint}");
    let salt = make_salt();
    let (mut params, bearer) = build_request_auth(cfg, &salt);
    for (k, v) in extra {
        params.push(((*k).to_string(), (*v).to_string()));
    }

    let client = http_client()?;
    let mut req = client.get(&url).query(&params);
    if let Some(auth) = bearer {
        req = req.header(reqwest::header::AUTHORIZATION, auth);
    }
    let res = req
        .send()
        .map_err(|err| format!("Gagal menghubungi server Navidrome: {err}"))?;

    if !res.status().is_success() {
        return Err(format!("Navidrome HTTP error ({})", res.status()));
    }

    let body = res
        .json::<Value>()
        .map_err(|err| format!("Respons Navidrome bukan JSON valid: {err}"))?;

    let root = body
        .get("subsonic-response")
        .ok_or_else(|| "Format subsonic-response tidak ditemukan".to_string())?;

    if root.get("status").and_then(Value::as_str) != Some("ok") {
        let msg = root
            .pointer("/error/message")
            .and_then(Value::as_str)
            .unwrap_or("Autentikasi Navidrome ditolak");
        return Err(msg.to_string());
    }

    Ok(root.clone())
}

pub fn ping(cfg: &NavidromeConfig) -> Result<String, String> {
    let root = subsonic_get(cfg, "ping.view", &[])?;
    let server = root
        .get("type")
        .and_then(Value::as_str)
        .unwrap_or("Navidrome");
    let ver = root
        .get("serverVersion")
        .or_else(|| root.get("version"))
        .and_then(Value::as_str)
        .unwrap_or("OK");
    Ok(format!("Terhubung ke {server} ({ver})"))
}

fn format_duration(secs: f32) -> String {
    if secs <= 0.0 {
        return "—".to_string();
    }
    let total = secs.round() as u32;
    let m = total / 60;
    let s = total % 60;
    format!("{m}:{s:02}")
}

fn cover_proxy_url(cover_id: Option<&str>) -> String {
    match cover_id.filter(|s| !s.is_empty()) {
        Some(id) => format!("navidrome-cover/{id}"),
        None => String::new(),
    }
}

fn parse_song(v: &Value) -> Option<TrackItem> {
    let raw_id = v.get("id").and_then(Value::as_str)?;
    let title = v
        .get("title")
        .and_then(Value::as_str)
        .unwrap_or("Untitled")
        .to_string();
    let artist = v
        .get("artist")
        .and_then(Value::as_str)
        .unwrap_or("Unknown Artist")
        .to_string();
    let album = v
        .get("album")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let duration = v.get("duration").and_then(Value::as_f64).unwrap_or(0.0) as f32;
    let cover_url = cover_proxy_url(v.get("coverArt").and_then(Value::as_str));

    Some(TrackItem {
        id: format!("nd:{raw_id}"),
        title,
        artist,
        album,
        duration,
        duration_label: format_duration(duration),
        cover_url,
    })
}

fn parse_album(v: &Value) -> Option<PlaylistItem> {
    let raw_id = v.get("id").and_then(Value::as_str)?;
    let title = v
        .get("name")
        .or_else(|| v.get("title"))
        .and_then(Value::as_str)?
        .to_string();
    let artist = v.get("artist").and_then(Value::as_str).unwrap_or("");
    let year = v
        .get("year")
        .and_then(Value::as_u64)
        .map(|y| format!(" • {y}"))
        .unwrap_or_default();
    let subtitle = format!("{artist}{year}").trim_start_matches(" • ").to_string();
    let cover_url = cover_proxy_url(v.get("coverArt").and_then(Value::as_str));

    Some(PlaylistItem {
        id: format!("nd_album:{raw_id}"),
        title,
        subtitle,
        cover_url,
    })
}

fn parse_playlist(v: &Value) -> Option<PlaylistItem> {
    let raw_id = v.get("id").and_then(Value::as_str)?;
    let title = v.get("name").and_then(Value::as_str)?.to_string();
    let count = v.get("songCount").and_then(Value::as_u64).unwrap_or(0);
    let cover_url = cover_proxy_url(v.get("coverArt").and_then(Value::as_str));
    Some(PlaylistItem {
        id: format!("nd_pl:{raw_id}"),
        title,
        subtitle: format!("{count} tracks"),
        cover_url,
    })
}

pub fn fetch_home(cfg: &NavidromeConfig) -> Result<NavidromeHomeData, String> {
    let mut data = NavidromeHomeData::default();

    if let Ok(root) = subsonic_get(cfg, "getPlaylists.view", &[])
        && let Some(arr) = root.pointer("/playlists/playlist").and_then(Value::as_array)
    {
        data.playlists = arr.iter().filter_map(parse_playlist).collect();
    }

    if let Ok(root) = subsonic_get(
        cfg,
        "getAlbumList2.view",
        &[("type", "recent"), ("size", "18")],
    ) && let Some(arr) = root.pointer("/albumList2/album").and_then(Value::as_array)
    {
        data.recent_albums = arr.iter().filter_map(parse_album).collect();
    }

    if let Ok(root) = subsonic_get(
        cfg,
        "getAlbumList2.view",
        &[("type", "frequent"), ("size", "12")],
    ) && let Some(arr) = root.pointer("/albumList2/album").and_then(Value::as_array)
    {
        data.frequent_albums = arr.iter().filter_map(parse_album).collect();
    }

    if let Ok(root) = subsonic_get(cfg, "getRandomSongs.view", &[("size", "24")])
        && let Some(arr) = root.pointer("/randomSongs/song").and_then(Value::as_array)
    {
        data.songs = arr.iter().filter_map(parse_song).collect();
    }

    if data.playlists.is_empty()
        && data.recent_albums.is_empty()
        && data.frequent_albums.is_empty()
        && data.songs.is_empty()
    {
        ping(cfg)?;
    }

    Ok(data)
}

pub fn fetch_collection(cfg: &NavidromeConfig, collection_id: &str) -> Result<Vec<TrackItem>, String> {
    if let Some(album_id) = collection_id.strip_prefix("nd_album:") {
        let root = subsonic_get(cfg, "getAlbum.view", &[("id", album_id)])?;
        let songs = root
            .pointer("/album/song")
            .and_then(Value::as_array)
            .map(|arr| arr.iter().filter_map(parse_song).collect())
            .unwrap_or_default();
        return Ok(songs);
    }

    if let Some(pl_id) = collection_id.strip_prefix("nd_pl:") {
        let root = subsonic_get(cfg, "getPlaylist.view", &[("id", pl_id)])?;
        let songs = root
            .pointer("/playlist/entry")
            .and_then(Value::as_array)
            .map(|arr| arr.iter().filter_map(parse_song).collect())
            .unwrap_or_default();
        return Ok(songs);
    }

    Err("ID koleksi Navidrome tidak dikenal".to_string())
}

pub fn search(cfg: &NavidromeConfig, query: &str) -> Result<NavidromeSearchData, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(NavidromeSearchData::default());
    }

    let root = subsonic_get(
        cfg,
        "search3.view",
        &[
            ("query", trimmed),
            ("songCount", "30"),
            ("albumCount", "12"),
            ("artistCount", "0"),
        ],
    )?;

    let songs = root
        .pointer("/searchResult3/song")
        .and_then(Value::as_array)
        .map(|arr| arr.iter().filter_map(parse_song).collect())
        .unwrap_or_default();

    let albums = root
        .pointer("/searchResult3/album")
        .and_then(Value::as_array)
        .map(|arr| arr.iter().filter_map(parse_album).collect())
        .unwrap_or_default();

    Ok(NavidromeSearchData { songs, albums })
}

pub fn fetch_stream(
    cfg: &NavidromeConfig,
    song_id: &str,
    range_header: Option<&str>,
) -> Result<AudioResponse, String> {
    let base = normalize_server_url(&cfg.server_url);
    if base.is_empty() || !cfg.is_configured() {
        return Err("Navidrome belum terhubung".to_string());
    }

    let url = format!("{base}/rest/stream.view");
    let salt = make_salt();
    let (mut params, bearer) = build_request_auth(cfg, &salt);
    params.push(("id".to_string(), song_id.to_string()));
    match cfg.stream_format.as_str() {
        "mp3" => {
            params.push(("format".to_string(), "mp3".to_string()));
            params.push(("maxBitRate".to_string(), "320".to_string()));
        }
        "opus" => {
            params.push(("format".to_string(), "opus".to_string()));
            params.push(("maxBitRate".to_string(), "192".to_string()));
        }
        _ => {
            params.push(("format".to_string(), "raw".to_string()));
        }
    }

    let client = http_client()?;
    let mut req = client.get(&url).query(&params);
    if let Some(auth) = bearer {
        req = req.header(reqwest::header::AUTHORIZATION, auth);
    }
    if let Some(range) = range_header {
        req = req.header(reqwest::header::RANGE, range);
    }

    let res = req
        .send()
        .map_err(|err| format!("Gagal streaming dari Navidrome: {err}"))?;
    let status = res.status().as_u16();
    if !res.status().is_success() {
        return Err(format!("Navidrome stream error (HTTP {status})"));
    }

    let content_type = res
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("audio/mpeg")
        .to_string();
    let content_range = res
        .headers()
        .get(reqwest::header::CONTENT_RANGE)
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);
    let accept_ranges = res
        .headers()
        .get(reqwest::header::ACCEPT_RANGES)
        .and_then(|v| v.to_str().ok())
        .map(str::to_string)
        .or_else(|| Some("bytes".to_string()));

    let bytes = res
        .bytes()
        .map_err(|err| format!("Gagal membaca stream Navidrome: {err}"))?
        .to_vec();

    Ok(AudioResponse {
        status,
        content_type,
        content_range,
        accept_ranges,
        bytes,
    })
}

pub fn fetch_cover_art(
    cfg: &NavidromeConfig,
    cover_id: &str,
) -> Result<(String, Vec<u8>), String> {
    if let Ok(cache) = cover_cache().lock()
        && let Some(hit) = cache.get(cover_id)
    {
        return Ok(hit.clone());
    }

    let base = normalize_server_url(&cfg.server_url);
    if base.is_empty() || !cfg.is_configured() {
        return Err("Navidrome belum terhubung".to_string());
    }

    let url = format!("{base}/rest/getCoverArt.view");
    let salt = make_salt();
    let (mut params, bearer) = build_request_auth(cfg, &salt);
    params.push(("id".to_string(), cover_id.to_string()));
    params.push(("size".to_string(), "400".to_string()));

    let client = http_client()?;
    let mut req = client.get(&url).query(&params);
    if let Some(auth) = bearer {
        req = req.header(reqwest::header::AUTHORIZATION, auth);
    }
    let res = req
        .send()
        .map_err(|err| format!("Gagal mengambil cover Navidrome: {err}"))?;

    if !res.status().is_success() {
        return Err(format!("Navidrome cover HTTP {}", res.status()));
    }

    let content_type = res
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("image/jpeg")
        .to_string();
    let bytes = res
        .bytes()
        .map_err(|err| format!("Gagal membaca cover Navidrome: {err}"))?
        .to_vec();

    if let Ok(mut cache) = cover_cache().lock() {
        if cache.len() >= 120 {
            cache.clear();
        }
        cache.insert(cover_id.to_string(), (content_type.clone(), bytes.clone()));
    }

    Ok((content_type, bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn subsonic_md5_token_matches_spec() {
        // Subsonic spec example: md5("sesame" + "c19b2d") = 26719a1196d2a940705a59634eb18eab
        let params = build_subsonic_auth_params("joe", "sesame", "c19b2d");
        let map: HashMap<String, String> = params.into_iter().collect();
        assert_eq!(map.get("t").map(String::as_str), Some("26719a1196d2a940705a59634eb18eab"));
        assert_eq!(map.get("u").map(String::as_str), Some("joe"));
        assert_eq!(map.get("f").map(String::as_str), Some("json"));
    }

    #[test]
    fn server_url_normalization() {
        assert_eq!(
            normalize_server_url("  music.example.com/ "),
            "https://music.example.com"
        );
        assert_eq!(
            normalize_server_url("http://192.168.1.5:4533/"),
            "http://192.168.1.5:4533"
        );
    }
}
