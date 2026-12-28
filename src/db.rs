use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{Connection, params};

use crate::ytmusic::{self, TrackItem};

const RADIO_EDGE_RETENTION_SECS: i64 = 60 * 86_400;
const PLAY_EVENT_RETENTION_SECS: i64 = 180 * 86_400;

#[derive(Default, Clone, Debug)]
pub struct Stat {
    pub sum_vd: f64,
    pub sum_d: f64,
    pub n: u32,
    pub n_slot: u32,
    pub last_at: i64,
}

impl Stat {
    pub fn affinity(&self, k: f64) -> f64 {
        (self.sum_vd / (self.sum_d + k)).clamp(-1.0, 1.0)
    }

    pub fn add(&mut self, v: f64, d: f64, at: i64, same_slot: bool) {
        self.sum_vd += v * d;
        self.sum_d += d;
        self.n += 1;
        self.n_slot += same_slot as u32;
        self.last_at = self.last_at.max(at);
    }
}

pub type Stats = HashMap<String, Stat>;

pub fn now_unix() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

pub fn normalize_artist_key(artist: &str) -> String {
    artist
        .split(&[',', '&'][..])
        .next()
        .unwrap_or(artist)
        .trim()
        .to_lowercase()
}

fn db_path() -> PathBuf {
    ytmusic::app_config_dir().join("history.db")
}

pub fn open_db() -> rusqlite::Result<Connection> {
    let conn = Connection::open(db_path())?;
    init_schema(&conn)?;
    Ok(conn)
}

pub fn init_schema(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA synchronous = NORMAL;

         CREATE TABLE IF NOT EXISTS track (
             video_id   TEXT PRIMARY KEY,
             title      TEXT NOT NULL,
             artist     TEXT NOT NULL,
             artist_key TEXT NOT NULL,
             album      TEXT NOT NULL DEFAULT '',
             duration_s REAL NOT NULL DEFAULT 0,
             cover_url  TEXT NOT NULL DEFAULT ''
         );

         CREATE TABLE IF NOT EXISTS play_event (
             id         INTEGER PRIMARY KEY,
             video_id   TEXT NOT NULL,
             started_at INTEGER NOT NULL,
             listened_s REAL NOT NULL,
             duration_s REAL NOT NULL,
             end_reason TEXT NOT NULL,
             source     TEXT NOT NULL
         );
         CREATE INDEX IF NOT EXISTS ix_event_time ON play_event(started_at);

         CREATE TABLE IF NOT EXISTS radio_edge (
             seed_id    TEXT NOT NULL,
             video_id   TEXT NOT NULL,
             rank       INTEGER NOT NULL,
             fetched_at INTEGER NOT NULL,
             PRIMARY KEY (seed_id, video_id)
         );

         CREATE TABLE IF NOT EXISTS feedback (
             video_id TEXT PRIMARY KEY,
             value    INTEGER NOT NULL
         );",
    )
}

pub fn upsert_track(conn: &Connection, track: &TrackItem) -> rusqlite::Result<()> {
    let artist_key = normalize_artist_key(&track.artist);
    conn.execute(
        "INSERT INTO track (video_id, title, artist, artist_key, album, duration_s, cover_url)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT(video_id) DO UPDATE SET
             title = excluded.title,
             artist = excluded.artist,
             artist_key = excluded.artist_key,
             album = CASE WHEN excluded.album != '' THEN excluded.album ELSE track.album END,
             duration_s = CASE WHEN excluded.duration_s > 0 THEN excluded.duration_s ELSE track.duration_s END,
             cover_url = CASE WHEN excluded.cover_url != '' THEN excluded.cover_url ELSE track.cover_url END",
        params![
            track.id,
            track.title,
            track.artist,
            artist_key,
            track.album,
            track.duration as f64,
            track.cover_url,
        ],
    )?;
    Ok(())
}

pub fn record_play_event(
    track: &TrackItem,
    source: &str,
    started_at: i64,
    listened_s: f64,
    duration_s: f64,
    end_reason: &str,
) -> rusqlite::Result<()> {
    let conn = open_db()?;
    record_play_event_on(&conn, track, source, started_at, listened_s, duration_s, end_reason)
}

pub fn record_play_event_on(
    conn: &Connection,
    track: &TrackItem,
    source: &str,
    started_at: i64,
    listened_s: f64,
    duration_s: f64,
    end_reason: &str,
) -> rusqlite::Result<()> {
    if track.id.is_empty() {
        return Ok(());
    }
    upsert_track(conn, track)?;
    conn.execute(
        "INSERT INTO play_event (video_id, started_at, listened_s, duration_s, end_reason, source)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            track.id,
            started_at,
            listened_s.max(0.0),
            duration_s.max(0.0),
            end_reason,
            source,
        ],
    )?;
    Ok(())
}

pub fn save_radio_edges(conn: &Connection, seed_id: &str, tracks: &[TrackItem], now: i64) {
    if seed_id.is_empty() || tracks.is_empty() {
        return;
    }
    for (idx, track) in tracks.iter().enumerate() {
        let _ = upsert_track(conn, track);
        let _ = conn.execute(
            "INSERT INTO radio_edge (seed_id, video_id, rank, fetched_at)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(seed_id, video_id) DO UPDATE SET
                 rank = excluded.rank,
                 fetched_at = excluded.fetched_at",
            params![seed_id, track.id, idx as i64, now],
        );
    }
}

pub fn get_cached_radio(
    conn: &Connection,
    seed_id: &str,
    min_fetched_at: i64,
) -> rusqlite::Result<Vec<TrackItem>> {
    let mut stmt = conn.prepare(
        "SELECT t.video_id, t.title, t.artist, t.album, t.duration_s, t.cover_url
         FROM radio_edge e
         JOIN track t USING (video_id)
         WHERE e.seed_id = ?1 AND e.fetched_at >= ?2
         ORDER BY e.rank ASC",
    )?;
    let rows = stmt.query_map(params![seed_id, min_fetched_at], row_to_track)?;
    Ok(rows.flatten().collect())
}

pub fn get_familiar_neighbors(
    conn: &Connection,
    seed_ids: &[String],
    limit: usize,
) -> rusqlite::Result<Vec<TrackItem>> {
    if seed_ids.is_empty() {
        return Ok(Vec::new());
    }
    let mut out = Vec::new();
    let mut seen = HashSet::new();
    let mut stmt = conn.prepare(
        "SELECT t.video_id, t.title, t.artist, t.album, t.duration_s, t.cover_url
         FROM radio_edge e
         JOIN track t USING (video_id)
         WHERE e.seed_id = ?1
         ORDER BY e.rank ASC
         LIMIT 25",
    )?;
    for seed in seed_ids {
        let rows = stmt.query_map(params![seed], row_to_track)?;
        for track in rows.flatten() {
            if seen.insert(track.id.clone()) {
                out.push(track);
                if out.len() >= limit {
                    return Ok(out);
                }
            }
        }
    }
    Ok(out)
}

pub fn get_offline_fallback_tracks(conn: &Connection, limit: usize) -> rusqlite::Result<Vec<TrackItem>> {
    let mut stmt = conn.prepare(
        "SELECT t.video_id, t.title, t.artist, t.album, t.duration_s, t.cover_url
         FROM play_event e
         JOIN track t USING (video_id)
         WHERE e.end_reason = 'ended' OR (e.duration_s > 0 AND e.listened_s / e.duration_s >= 0.8)
         GROUP BY t.video_id
         ORDER BY MAX(e.started_at) DESC
         LIMIT ?1",
    )?;
    let rows = stmt.query_map(params![limit as i64], row_to_track)?;
    Ok(rows.flatten().collect())
}

pub fn get_recent_played_pairs(
    conn: &Connection,
    limit: usize,
) -> rusqlite::Result<Vec<(String, String, String)>> {
    let mut stmt = conn.prepare(
        "SELECT e.video_id, COALESCE(t.title, ''), COALESCE(t.artist, '')
         FROM play_event e
         LEFT JOIN track t USING (video_id)
         ORDER BY e.started_at DESC
         LIMIT ?1",
    )?;
    let rows = stmt.query_map(params![limit as i64], |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, String>(1)?,
            r.get::<_, String>(2)?,
        ))
    })?;
    Ok(rows.flatten().collect())
}

pub fn get_disliked_ids(conn: &Connection) -> rusqlite::Result<HashSet<String>> {
    let mut stmt = conn.prepare("SELECT video_id FROM feedback WHERE value < 0")?;
    let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
    Ok(rows.flatten().collect())
}

pub fn set_track_feedback(video_id: &str, value: i32) -> rusqlite::Result<()> {
    let conn = open_db()?;
    conn.execute(
        "INSERT INTO feedback (video_id, value) VALUES (?1, ?2)
         ON CONFLICT(video_id) DO UPDATE SET value = excluded.value",
        params![video_id, value],
    )?;
    Ok(())
}

pub fn event_value(listened: f64, dur: f64, reason: &str) -> Option<f64> {
    if matches!(reason, "error" | "quit") || dur <= 0.0 {
        return None;
    }
    let ratio = (listened / dur).clamp(0.0, 1.0);
    Some(if reason == "ended" || ratio >= 0.8 {
        1.0
    } else if listened < 30.0_f64.min(dur * 0.5) {
        -1.0
    } else {
        ratio - 0.5
    })
}

/// Loads track & artist affinity stats over the last 180 days with 30-day half-life decay.
/// `tz_offset_secs`: local UTC offset in seconds (e.g. WIB = 25200).
pub fn load_stats(
    conn: &Connection,
    now: i64,
    tz_offset_secs: i64,
) -> rusqlite::Result<(Stats, Stats, u32)> {
    let (mut tracks, mut artists) = (Stats::new(), Stats::new());
    let slot = |t: i64| (t + tz_offset_secs).rem_euclid(86_400) / 14_400;
    let now_slot = slot(now);

    let mut q = conn.prepare(
        "SELECT e.video_id, t.artist_key, e.started_at, e.listened_s, e.duration_s, e.end_reason, e.source
         FROM play_event e
         JOIN track t USING (video_id)
         WHERE e.started_at > ?1
         ORDER BY e.started_at ASC",
    )?;

    let mut rows = q.query(params![now - PLAY_EVENT_RETENTION_SECS])?;
    let mut completed: HashMap<String, i64> = HashMap::new();
    let mut total_plays: u32 = 0;

    while let Some(r) = rows.next()? {
        let id: String = r.get(0)?;
        let artist: String = r.get(1)?;
        let at: i64 = r.get(2)?;
        let listened: f64 = r.get(3)?;
        let dur: f64 = r.get(4)?;
        let reason: String = r.get(5)?;
        let source: String = r.get(6)?;

        let Some(mut v) = event_value(listened, dur, &reason) else {
            continue;
        };

        let manual = matches!(source.as_str(), "search" | "home");
        if v >= 1.0 && manual && completed.get(&id).is_some_and(|p| at - p < 86_400) {
            v = 1.5;
        }
        if v >= 1.0 {
            completed.insert(id.clone(), at);
            total_plays += 1;
        }

        let age_days = ((now - at).max(0) as f64) / 86_400.0;
        let d = 0.5_f64.powf(age_days / 30.0);
        let same = slot(at) == now_slot;

        tracks.entry(id).or_default().add(v, d, at, same);
        artists.entry(artist).or_default().add(v, d, at, same);
    }

    Ok((tracks, artists, total_plays))
}

pub fn prune_old_records() {
    let Ok(conn) = open_db() else {
        return;
    };
    let now = now_unix();
    let _ = conn.execute(
        "DELETE FROM radio_edge WHERE fetched_at < ?1",
        params![now - RADIO_EDGE_RETENTION_SECS],
    );
    let _ = conn.execute(
        "DELETE FROM play_event WHERE started_at < ?1",
        params![now - PLAY_EVENT_RETENTION_SECS],
    );
}

fn format_duration_label(secs: f32) -> String {
    if !secs.is_finite() || secs <= 0.0 {
        return String::from("—");
    }
    let total = secs.round() as u32;
    let m = total / 60;
    let s = total % 60;
    format!("{m}:{s:02}")
}

fn row_to_track(r: &rusqlite::Row<'_>) -> rusqlite::Result<TrackItem> {
    let id: String = r.get(0)?;
    let title: String = r.get(1)?;
    let artist: String = r.get(2)?;
    let album: String = r.get(3)?;
    let dur_f64: f64 = r.get(4)?;
    let cover_url: String = r.get(5)?;
    let duration = dur_f64 as f32;
    Ok(TrackItem {
        duration_label: format_duration_label(duration),
        cover_url: if cover_url.is_empty() {
            format!("https://i.ytimg.com/vi/{id}/hqdefault.jpg")
        } else {
            cover_url
        },
        id,
        title,
        artist,
        album,
        duration,
    })
}
