use std::collections::HashSet;
use std::env;
use std::fs;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::ytmusic::{self, TrackItem};

const DEFAULT_GEMINI_MODEL: &str = "gemini-3.5-flash-lite";

/// Playlist yang dibuat otomatis oleh Gemini AI dan disimpan lokal di `%APPDATA%\Resonance\ai_playlists.json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiPlaylist {
    pub id: String,
    pub title: String,
    pub prompt: String,
    pub tracks: Vec<TrackItem>,
}

#[derive(Deserialize)]
struct GeminiPlaylistSchema {
    playlist_title: String,
    tracks: Vec<GeminiTrackSuggestion>,
}

#[derive(Deserialize)]
struct GeminiTrackSuggestion {
    title: String,
    artist: String,
}

fn ai_playlists_path() -> std::path::PathBuf {
    ytmusic::app_config_dir().join("ai_playlists.json")
}

pub fn load_ai_playlists() -> Vec<AiPlaylist> {
    let Ok(raw) = fs::read_to_string(ai_playlists_path()) else {
        return Vec::new();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

pub fn save_ai_playlists(playlists: &[AiPlaylist]) {
    if let Ok(json) = serde_json::to_string_pretty(playlists) {
        let _ = fs::write(ai_playlists_path(), json);
    }
}

/// Memanggil Gemini API untuk merancang daftar lagu berdasarkan prompt mood/vibe,
/// lalu mencocokkan setiap lagu ke katalog YouTube Music agar langsung bisa diputar.
pub fn generate_playlist(prompt: &str, count: usize) -> Result<AiPlaylist, String> {
    let trimmed = prompt.trim();
    if trimmed.is_empty() {
        return Err("Tulis dulu mood, genre, atau aktivitas yang kamu inginkan.".to_string());
    }

    let api_key = env::var("GEMINI_API_KEY")
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .ok_or_else(|| {
            "GEMINI_API_KEY belum diisi di file .env. Tambahkan GEMINI_API_KEY=... lalu restart app."
                .to_string()
        })?;

    let model = env::var("GEMINI_MODEL")
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| DEFAULT_GEMINI_MODEL.to_string());

    let track_count = count.clamp(4, 20);
    let system_prompt = format!(
        "You are a music curator. Create a cohesive playlist of exactly {track_count} real, well-known playable songs matching the user's request.\n\
         Return ONLY valid JSON matching this exact schema:\n\
         {{\"playlist_title\": \"Short catchy title (max 40 chars)\", \"tracks\": [{{\"title\": \"Song Title\", \"artist\": \"Primary Artist\"}}]}}\n\
         No markdown fences, no commentary, no duplicate songs.\n\
         User request: {trimmed}"
    );

    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    );

    let client = Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|err| format!("Gagal membuat HTTP client Gemini: {err}"))?;

    let body = json!({
        "contents": [
            {
                "role": "user",
                "parts": [{ "text": system_prompt }]
            }
        ],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.8
        }
    });

    let res = client
        .post(&url)
        .header("Content-Type", "application/json")
        .json(&body)
        .send()
        .map_err(|err| format!("Gagal menghubungi Gemini API: {err}"))?;

    if !res.status().is_success() {
        let status = res.status();
        let text = res.text().unwrap_or_default();
        let brief: String = text.chars().take(240).collect();
        return Err(format!("Gemini API error ({status}): {brief}"));
    }

    let resp_json: Value = res
        .json()
        .map_err(|err| format!("Gagal membaca JSON response Gemini: {err}"))?;

    let raw_text = resp_json
        .pointer("/candidates/0/content/parts/0/text")
        .and_then(Value::as_str)
        .ok_or_else(|| "Gemini tidak mengembalikan teks rekomendasi lagu.".to_string())?;

    let cleaned = strip_markdown_fences(raw_text);
    let parsed: GeminiPlaylistSchema = serde_json::from_str(cleaned)
        .map_err(|err| format!("Format JSON dari Gemini tidak sesuai: {err}"))?;

    // Cocokkan setiap rekomendasi lagu dari Gemini ke YouTube Music
    let mut resolved_tracks = Vec::new();
    let mut seen_ids = HashSet::new();

    for suggestion in parsed.tracks {
        let query = format!("{} {}", suggestion.title.trim(), suggestion.artist.trim());
        if let Ok(found) = ytmusic::search_tracks(&query)
            && let Some(best) = found.into_iter().find(|t| seen_ids.insert(t.id.clone()))
        {
            resolved_tracks.push(best);
            if resolved_tracks.len() >= track_count {
                break;
            }
        }
    }

    if resolved_tracks.is_empty() {
        return Err("Lagu rekomendasi Gemini tidak ditemukan di YouTube Music. Coba prompt lain.".to_string());
    }

    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);

    let title = if parsed.playlist_title.trim().is_empty() {
        format!("AI Mix: {trimmed}")
    } else {
        parsed.playlist_title.trim().to_string()
    };

    Ok(AiPlaylist {
        id: format!("ai_{now_ms}"),
        title,
        prompt: trimmed.to_string(),
        tracks: resolved_tracks,
    })
}

fn strip_markdown_fences(text: &str) -> &str {
    let t = text.trim();
    let without_open = t
        .strip_prefix("```json")
        .or_else(|| t.strip_prefix("```"))
        .unwrap_or(t)
        .trim();
    without_open.strip_suffix("```").unwrap_or(without_open).trim()
}
