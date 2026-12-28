use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::{Mutex, OnceLock};

use crate::db::{self, Stats};
use crate::ytmusic::{self, TrackItem};

const RADIO_CACHE_TTL_SECS: i64 = 6 * 3600;
const MAX_CONTINUATIONS_PER_SEED: u8 = 2;
const WIB_TZ_OFFSET_SECS: i64 = 7 * 3600;
const DEFAULT_RADIO_LIMIT: usize = 20;

static CONTINUATION_CACHE: OnceLock<Mutex<HashMap<String, (String, u8)>>> = OnceLock::new();

fn continuation_cache() -> &'static Mutex<HashMap<String, (String, u8)>> {
    CONTINUATION_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

#[derive(Debug, Clone)]
pub struct RadioRequest {
    pub seed_id: String,
    pub playlist_id: Option<String>,
    pub exclude: Vec<String>,
    pub exclude_titles: Vec<String>,
    pub skips: HashMap<String, u32>,
    pub recent_artists: Vec<String>,
}

pub struct Candidate {
    pub track: TrackItem,
    pub radio_rank: Option<usize>,
}

pub struct SessionContext {
    pub exclude: HashSet<String>,
    pub exclude_titles: HashSet<String>,
    pub recent_artists: Vec<String>,
    pub skips: HashMap<String, u32>,
}

pub fn normalized_title_key_parts(artist: &str, title: &str) -> String {
    let mut base = title.to_lowercase();
    for sep in ['(', '[', '{', '|'] {
        if let Some((head, _)) = base.split_once(sep) {
            base = head.to_string();
        }
    }
    for marker in [
        " - official",
        " - lyric",
        " - audio",
        " - video",
        " - remaster",
        " - live",
        " feat.",
        " ft.",
    ] {
        if let Some((head, _)) = base.split_once(marker) {
            base = head.to_string();
        }
    }
    let clean_title: String = base
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { ' ' })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");

    let clean_artist: String = db::normalize_artist_key(artist)
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { ' ' })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");

    format!("{clean_artist}|{clean_title}")
}

fn normalized_title_key(track: &TrackItem) -> String {
    normalized_title_key_parts(&track.artist, &track.title)
}

pub fn build_radio_queue(req: &RadioRequest) -> Vec<TrackItem> {
    let now = db::now_unix();
    let conn = db::open_db().ok();

    let cache_key = match req.playlist_id.as_deref() {
        Some(pl) if !pl.is_empty() => format!("pl:{pl}"),
        _ => req.seed_id.clone(),
    };

    // Check whether we already have a stored continuation for this seed (capped at 2 pages).
    let stored_cont = continuation_cache()
        .lock()
        .ok()
        .and_then(|map| map.get(&cache_key).cloned());

    let mut radio_tracks: Vec<TrackItem> = Vec::new();
    let mut fetched_live = false;

    if let Some((token, count)) = stored_cont
        && count < MAX_CONTINUATIONS_PER_SEED
    {
        if let Ok((tracks, next_tok)) =
            ytmusic::fetch_radio_next(&req.seed_id, req.playlist_id.as_deref(), Some(&token))
        {
            radio_tracks = tracks;
            fetched_live = true;
            if let Ok(mut map) = continuation_cache().lock() {
                if let Some(nt) = next_tok {
                    map.insert(cache_key.clone(), (nt, count + 1));
                } else {
                    map.remove(&cache_key);
                }
            }
        }
    } else {
        // First request for this seed: try 6-hour SQLite radio_edge cache first.
        if let Some(ref db_conn) = conn
            && let Ok(cached) = db::get_cached_radio(db_conn, &cache_key, now - RADIO_CACHE_TTL_SECS)
            && !cached.is_empty()
        {
            radio_tracks = cached;
        }

        if radio_tracks.is_empty()
            && let Ok((tracks, next_tok)) =
                ytmusic::fetch_radio_next(&req.seed_id, req.playlist_id.as_deref(), None)
        {
            radio_tracks = tracks;
            fetched_live = true;
            if let Ok(mut map) = continuation_cache().lock() {
                if let Some(nt) = next_tok {
                    map.insert(cache_key.clone(), (nt, 0));
                } else {
                    map.remove(&cache_key);
                }
            }
        }
    }

    if fetched_live
        && !radio_tracks.is_empty()
        && let Some(ref db_conn) = conn
    {
        db::save_radio_edges(db_conn, &cache_key, &radio_tracks, now);
    }

    // Build candidate list: radio candidates + familiar neighbors from radio_edge.
    let mut candidates: Vec<Candidate> = Vec::new();
    let mut seen_ids = HashSet::new();

    for (idx, track) in radio_tracks.iter().enumerate() {
        if seen_ids.insert(track.id.clone()) {
            candidates.push(Candidate {
                track: track.clone(),
                radio_rank: Some(idx),
            });
        }
    }

    let mut exclude: HashSet<String> = req.exclude.iter().cloned().collect();
    exclude.insert(req.seed_id.clone());
    let mut exclude_titles: HashSet<String> = req.exclude_titles.iter().cloned().collect();

    let (track_stats, artist_stats, total_plays) = if let Some(ref db_conn) = conn {
        // Pull familiar neighbors from radio_edge for seed + top 10 radio tracks.
        let mut neighbor_seeds = vec![cache_key.clone()];
        neighbor_seeds.extend(radio_tracks.iter().take(10).map(|t| t.id.clone()));
        if let Ok(neighbors) = db::get_familiar_neighbors(db_conn, &neighbor_seeds, 40) {
            for track in neighbors {
                if seen_ids.insert(track.id.clone()) {
                    candidates.push(Candidate {
                        track,
                        radio_rank: None,
                    });
                }
            }
        }

        // Offline fallback if both live radio and radio_edge were empty.
        if candidates.is_empty()
            && let Ok(fallback) = db::get_offline_fallback_tracks(db_conn, 30)
        {
            for track in fallback {
                if seen_ids.insert(track.id.clone()) {
                    candidates.push(Candidate {
                        track,
                        radio_rank: None,
                    });
                }
            }
        }

        if let Ok(recent_pairs) = db::get_recent_played_pairs(db_conn, 50) {
            for (vid, title, artist) in recent_pairs {
                exclude.insert(vid);
                if !title.is_empty() {
                    exclude_titles.insert(normalized_title_key_parts(&artist, &title));
                }
            }
        }
        if let Ok(disliked) = db::get_disliked_ids(db_conn) {
            exclude.extend(disliked);
        }

        db::load_stats(db_conn, now, WIB_TZ_OFFSET_SECS).unwrap_or_default()
    } else {
        (Stats::new(), Stats::new(), 0)
    };

    let session = SessionContext {
        exclude,
        exclude_titles,
        recent_artists: req.recent_artists.clone(),
        skips: req.skips.clone(),
    };

    rank_candidates(
        candidates,
        &track_stats,
        &artist_stats,
        &session,
        now,
        total_plays,
        DEFAULT_RADIO_LIMIT,
    )
}

pub fn rank_candidates(
    candidates: Vec<Candidate>,
    track_stats: &Stats,
    artist_stats: &Stats,
    session: &SessionContext,
    now: i64,
    total_plays: u32,
    limit: usize,
) -> Vec<TrackItem> {
    let mut seen_titles: HashSet<String> = session.exclude_titles.clone();
    let mut familiar: Vec<(f64, TrackItem)> = Vec::new();
    let mut discovery: Vec<(f64, TrackItem)> = Vec::new();

    for c in candidates {
        let track = c.track;
        let artist_key = db::normalize_artist_key(&track.artist);
        let skips = session.skips.get(&artist_key).copied().unwrap_or(0);

        if session.exclude.contains(&track.id)
            || skips >= 2
            || !seen_titles.insert(normalized_title_key(&track))
        {
            continue;
        }

        let ts = track_stats.get(&track.id);
        let ar = artist_stats.get(&artist_key);

        let r = c.radio_rank.map_or(0.2, |i| 1.0 / (1.0 + i as f64 / 10.0));
        let ta = ts.map_or(0.0, |x| x.affinity(2.0));
        let aa = ar.map_or(0.0, |x| x.affinity(3.0));
        let h = ar.map_or(0.0, |x| x.n_slot as f64 / (x.n as f64 + 5.0));
        let f = ts.map_or(0.0, |x| {
            let hours = ((now - x.last_at).max(0) as f64) / 3600.0;
            (-hours / 24.0).exp()
        });
        let n = if ts.is_none() { 1.0 } else { 0.0 };

        let score = 0.45 * r + 0.20 * ta + 0.15 * aa + 0.05 * h + 0.05 * n
            - 0.30 * f
            - 0.25 * (skips as f64);

        if ta > 0.0 || aa >= 0.3 {
            familiar.push((score, track));
        } else {
            discovery.push((score, track));
        }
    }

    familiar.sort_by(|a, b| b.0.total_cmp(&a.0));
    discovery.sort_by(|a, b| b.0.total_cmp(&a.0));

    let familiar_ratio = 0.7 * (total_plays as f64 / 50.0).min(1.0);
    let mut recent: VecDeque<String> = session
        .recent_artists
        .iter()
        .map(|a| db::normalize_artist_key(a))
        .collect();
    let mut per_artist: HashMap<String, u32> = HashMap::new();
    let mut out = Vec::new();

    while out.len() < limit && !(familiar.is_empty() && discovery.is_empty()) {
        let k = out.len() as f64;
        let want_fam = ((k + 1.0) * familiar_ratio).round() > (k * familiar_ratio).round();

        let spacing_ok = |t: &TrackItem| {
            let ak = db::normalize_artist_key(&t.artist);
            !recent.iter().rev().take(3).any(|a| a == &ak)
                && per_artist.get(&ak).copied().unwrap_or(0) < 3
        };

        let (first, second) = if want_fam {
            (&mut familiar, &mut discovery)
        } else {
            (&mut discovery, &mut familiar)
        };

        let chosen = if let Some(i) = first.iter().position(|x| spacing_ok(&x.1)) {
            first.remove(i).1
        } else if let Some(i) = second.iter().position(|x| spacing_ok(&x.1)) {
            second.remove(i).1
        } else if !first.is_empty() {
            first.remove(0).1
        } else {
            second.remove(0).1
        };

        let ak = db::normalize_artist_key(&chosen.artist);
        *per_artist.entry(ak.clone()).or_default() += 1;
        recent.push_back(ak);
        out.push(chosen);
    }

    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;
    use serde_json::json;

    fn sample_track(id: &str, title: &str, artist: &str) -> TrackItem {
        TrackItem {
            id: id.to_string(),
            title: title.to_string(),
            artist: artist.to_string(),
            album: String::from("Single"),
            duration: 200.0,
            duration_label: String::from("3:20"),
            cover_url: String::new(),
        }
    }

    #[test]
    fn parse_radio_extracts_tracks_and_continuation() {
        let payload = json!({
            "contents": {
                "singleColumnMusicWatchNextResultsRenderer": {
                    "tabbedRenderer": {
                        "watchNextTabbedResultsRenderer": {
                            "tabs": [{
                                "tabRenderer": {
                                    "content": {
                                        "musicQueueRenderer": {
                                            "content": {
                                                "playlistPanelRenderer": {
                                                    "contents": [{
                                                        "playlistPanelVideoRenderer": {
                                                            "videoId": "abc123",
                                                            "title": { "runs": [{ "text": "Midnight" }] },
                                                            "longBylineText": { "runs": [{ "text": "Artist A" }, { "text": " • " }, { "text": "Album X" }] },
                                                            "lengthText": { "runs": [{ "text": "3:45" }] }
                                                        }
                                                    }],
                                                    "continuations": [{
                                                        "nextRadioContinuationData": { "continuation": "tok_999" }
                                                    }]
                                                }
                                            }
                                        }
                                    }
                                }
                            }]
                        }
                    }
                }
            }
        });

        let (tracks, token) = ytmusic::parse_radio_response(&payload);
        assert_eq!(tracks.len(), 1);
        assert_eq!(tracks[0].id, "abc123");
        assert_eq!(tracks[0].artist, "Artist A");
        assert_eq!(tracks[0].album, "Album X");
        assert_eq!(tracks[0].duration_label, "3:45");
        assert_eq!(token.as_deref(), Some("tok_999"));
    }

    #[test]
    fn event_value_scores_completion_skip_and_ignores_error() {
        assert_eq!(db::event_value(180.0, 200.0, "ended"), Some(1.0));
        assert_eq!(db::event_value(10.0, 200.0, "next"), Some(-1.0));
        assert_eq!(db::event_value(10.0, 200.0, "error"), None);
        assert_eq!(db::event_value(10.0, 200.0, "quit"), None);
    }

    #[test]
    fn sqlite_load_stats_applies_replay_bonus_and_decay() {
        let conn = Connection::open_in_memory().unwrap();
        db::init_schema(&conn).unwrap();
        let now = 1_750_000_000i64;
        let t1 = sample_track("v1", "Song One", "Artist One");

        db::record_play_event_on(&conn, &t1, "home", now - 3600, 190.0, 200.0, "ended").unwrap();
        db::record_play_event_on(&conn, &t1, "search", now - 600, 195.0, 200.0, "ended").unwrap();

        let (tracks, artists, total) = db::load_stats(&conn, now, WIB_TZ_OFFSET_SECS).unwrap();
        assert_eq!(total, 2);
        assert!(tracks["v1"].affinity(2.0) > 0.5);
        assert!(artists["artist one"].affinity(3.0) > 0.4);
    }

    #[test]
    fn rank_enforces_skip_filter_title_dedupe_and_artist_spacing() {
        let cands = vec![
            Candidate { track: sample_track("s1", "Track A", "Skipped Artist"), radio_rank: Some(0) },
            Candidate { track: sample_track("a1", "Love Song", "Artist A"), radio_rank: Some(1) },
            Candidate { track: sample_track("a1_vid", "Love Song (Official Video)", "Artist A"), radio_rank: Some(2) },
            Candidate { track: sample_track("a2", "Second Song", "Artist A"), radio_rank: Some(3) },
            Candidate { track: sample_track("b1", "Other Track", "Artist B"), radio_rank: Some(4) },
            Candidate { track: sample_track("c1", "Third Track", "Artist C"), radio_rank: Some(5) },
            Candidate { track: sample_track("d1", "Fourth Track", "Artist D"), radio_rank: Some(6) },
        ];

        let mut skips = HashMap::new();
        skips.insert("skipped artist".to_string(), 2);

        let mut exclude_titles = HashSet::new();
        exclude_titles.insert(normalized_title_key_parts("LANY", "Stuck"));

        let mut cands = cands;
        cands.push(Candidate {
            track: sample_track("dup_1", "Stuck - Official Audio", "LANY"),
            radio_rank: Some(7),
        });
        cands.push(Candidate {
            track: sample_track("dup_2", "Stuck [Lyrics]", "LANY"),
            radio_rank: Some(8),
        });

        let session = SessionContext {
            exclude: HashSet::new(),
            exclude_titles,
            recent_artists: Vec::new(),
            skips,
        };

        let ranked = rank_candidates(cands, &Stats::new(), &Stats::new(), &session, 1_750_000_000, 0, 10);
        let ids: Vec<&str> = ranked.iter().map(|t| t.id.as_str()).collect();

        // Skipped artist (>= 2 skips), in-batch duplicates, and cross-queue duplicate titles must be excluded.
        assert!(!ids.contains(&"s1"));
        assert!(!ids.contains(&"a1_vid"));
        assert!(!ids.contains(&"dup_1"));
        assert!(!ids.contains(&"dup_2"));

        // Artist A's two tracks must not be adjacent (spaced by at least 3 other artists).
        let pos_a1 = ids.iter().position(|&id| id == "a1").unwrap();
        let pos_a2 = ids.iter().position(|&id| id == "a2").unwrap();
        assert!(pos_a2.abs_diff(pos_a1) >= 4);
    }
}
