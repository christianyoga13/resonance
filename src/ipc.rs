use std::collections::HashMap;

use serde::Deserialize;

use crate::radio::RadioRequest;
use crate::state::AppState;
use crate::ytmusic::TrackItem;

#[derive(Debug, Deserialize)]
#[serde(tag = "action", rename_all = "snake_case")]
pub enum IpcCommand {
    GetState,
    LoadHomeTracks,
    LoadNewReleases,
    LoadPlaylist { id: String, title: String },
    SearchTracks { query: String },
    LoadMoodGenres,
    LoadMoodCategory { params: String, title: String },
    ClearMoodCategory,
    LoadPodcasts { query: Option<String> },
    LoadArtists {
        #[serde(default)]
        names: Vec<String>,
        #[serde(default)]
        force: bool,
    },
    LoadArtist { name: String, id: Option<String> },
    LoadLyrics { id: String, title: String, artist: String },
    RequestRadio {
        req_id: u64,
        seed_id: String,
        playlist_id: Option<String>,
        #[serde(default)]
        exclude: Vec<String>,
        #[serde(default)]
        exclude_titles: Vec<String>,
        #[serde(default)]
        skips: HashMap<String, u32>,
        #[serde(default)]
        recent_artists: Vec<String>,
    },
    RecordPlayEvent {
        track: TrackItem,
        source: String,
        started_at: i64,
        listened_s: f64,
        duration_s: f64,
        end_reason: String,
    },
    GenerateAiPlaylist { prompt: String, count: usize },
    OpenAiPlaylist { id: String },
    DeleteAiPlaylist { id: String },
    PrefetchTrack { id: String },
    ClearAudioCache,
    CheckUpdates { include_beta: bool },
    InstallUpdate,
    OpenExternalUrl { url: String },
    SaveYtPrefs {
        share_yt_history: bool,
        yt_premium_audio: bool,
    },
    SaveNavidromeConfig {
        server_url: String,
        username: String,
        #[serde(default)]
        password_or_key: String,
        #[serde(default)]
        stream_format: String,
    },
    TestNavidrome {
        server_url: String,
        username: String,
        #[serde(default)]
        password_or_key: String,
    },
    DisconnectNavidrome,
    LoadNavidromeHome,
    LoadNavidromeCollection { id: String, title: String },
    SearchNavidrome { query: String },
    SaveDiscordConfig {
        enabled: bool,
        #[serde(default)]
        custom_app_id: String,
    },
    UpdateNowPlaying {
        id: String,
        title: String,
        artist: String,
        #[serde(default)]
        album: String,
        #[serde(default)]
        cover_url: String,
        #[serde(default)]
        duration_s: f64,
        #[serde(default)]
        position_s: f64,
        is_playing: bool,
        #[serde(default)]
        track_started: bool,
        #[serde(default)]
        liked: bool,
    },
    ToggleLike {
        id: String,
        liked: bool,
    },
    OpenLogin,
    SignOut,
    DragWindow,
    Minimize,
    ToggleMaximize,
    SetMiniPlayer {
        enabled: bool,
        pinned: bool,
        #[serde(default)]
        style: Option<String>,
    },
    SetAlwaysOnTop { pinned: bool },
    PlaybackState { is_playing: bool },
    Close,
}

pub enum IpcOutcome {
    EvalScript(String),
    FetchHomeTracks,
    FetchNewReleases,
    FetchPlaylist { id: String, title: String },
    SearchTracks(String),
    FetchMoodGenres,
    FetchMoodCategory { params: String, title: String },
    ClearMoodCategory,
    FetchPodcasts(Option<String>),
    FetchArtists { names: Vec<String>, force: bool },
    FetchArtist { name: String, id: Option<String> },
    FetchLyrics { id: String, title: String, artist: String },
    FetchRadio { req_id: u64, req: RadioRequest },
    RecordPlayEvent {
        track: TrackItem,
        source: String,
        started_at: i64,
        listened_s: f64,
        duration_s: f64,
        end_reason: String,
    },
    GenerateAiPlaylist { prompt: String, count: usize },
    OpenAiPlaylist(String),
    DeleteAiPlaylist(String),
    PrefetchTrack(String),
    ClearAudioCache,
    CheckUpdates { include_beta: bool },
    InstallUpdate,
    OpenExternalUrl(String),
    SaveYtPrefs {
        share_yt_history: bool,
        yt_premium_audio: bool,
    },
    SaveNavidromeConfig {
        server_url: String,
        username: String,
        password_or_key: String,
        stream_format: String,
    },
    TestNavidrome {
        server_url: String,
        username: String,
        password_or_key: String,
    },
    DisconnectNavidrome,
    LoadNavidromeHome,
    LoadNavidromeCollection { id: String, title: String },
    SearchNavidrome(String),
    SaveDiscordConfig {
        enabled: bool,
        custom_app_id: String,
    },
    UpdateNowPlaying {
        id: String,
        title: String,
        artist: String,
        album: String,
        cover_url: String,
        duration_s: f64,
        position_s: f64,
        is_playing: bool,
        track_started: bool,
        liked: bool,
    },
    ToggleLike {
        id: String,
        liked: bool,
    },
    OpenLoginWindow,
    SignOut,
    DragWindow,
    MinimizeWindow,
    ToggleMaximizeWindow,
    SetMiniPlayer { enabled: bool, pinned: bool, style: String },
    SetAlwaysOnTop(bool),
    UpdatePlaybackState(bool),
    CloseWindow,
}

pub fn handle_message(raw_json: &str, state: &mut AppState) -> Result<IpcOutcome, String> {
    let command: IpcCommand =
        serde_json::from_str(raw_json).map_err(|err| format!("JSON IPC tidak valid: {err}"))?;

    match command {
        IpcCommand::GetState => Ok(IpcOutcome::EvalScript(build_state_script(state)?)),
        IpcCommand::LoadHomeTracks => Ok(IpcOutcome::FetchHomeTracks),
        IpcCommand::LoadNewReleases => Ok(IpcOutcome::FetchNewReleases),
        IpcCommand::LoadPlaylist { id, title } => Ok(IpcOutcome::FetchPlaylist { id, title }),
        IpcCommand::SearchTracks { query } => Ok(IpcOutcome::SearchTracks(query)),
        IpcCommand::LoadMoodGenres => Ok(IpcOutcome::FetchMoodGenres),
        IpcCommand::LoadMoodCategory { params, title } => {
            Ok(IpcOutcome::FetchMoodCategory { params, title })
        }
        IpcCommand::ClearMoodCategory => Ok(IpcOutcome::ClearMoodCategory),
        IpcCommand::LoadPodcasts { query } => Ok(IpcOutcome::FetchPodcasts(query)),
        IpcCommand::LoadArtists { names, force } => Ok(IpcOutcome::FetchArtists { names, force }),
        IpcCommand::LoadArtist { name, id } => Ok(IpcOutcome::FetchArtist { name, id }),
        IpcCommand::LoadLyrics { id, title, artist } => {
            Ok(IpcOutcome::FetchLyrics { id, title, artist })
        }
        IpcCommand::RequestRadio {
            req_id,
            seed_id,
            playlist_id,
            exclude,
            exclude_titles,
            skips,
            recent_artists,
        } => Ok(IpcOutcome::FetchRadio {
            req_id,
            req: RadioRequest {
                seed_id,
                playlist_id,
                exclude,
                exclude_titles,
                skips,
                recent_artists,
            },
        }),
        IpcCommand::RecordPlayEvent {
            track,
            source,
            started_at,
            listened_s,
            duration_s,
            end_reason,
        } => Ok(IpcOutcome::RecordPlayEvent {
            track,
            source,
            started_at,
            listened_s,
            duration_s,
            end_reason,
        }),
        IpcCommand::GenerateAiPlaylist { prompt, count } => {
            Ok(IpcOutcome::GenerateAiPlaylist { prompt, count })
        }
        IpcCommand::OpenAiPlaylist { id } => Ok(IpcOutcome::OpenAiPlaylist(id)),
        IpcCommand::DeleteAiPlaylist { id } => Ok(IpcOutcome::DeleteAiPlaylist(id)),
        IpcCommand::PrefetchTrack { id } => Ok(IpcOutcome::PrefetchTrack(id)),
        IpcCommand::ClearAudioCache => Ok(IpcOutcome::ClearAudioCache),
        IpcCommand::CheckUpdates { include_beta } => Ok(IpcOutcome::CheckUpdates { include_beta }),
        IpcCommand::InstallUpdate => Ok(IpcOutcome::InstallUpdate),
        IpcCommand::OpenExternalUrl { url } => Ok(IpcOutcome::OpenExternalUrl(url)),
        IpcCommand::SaveYtPrefs {
            share_yt_history,
            yt_premium_audio,
        } => Ok(IpcOutcome::SaveYtPrefs {
            share_yt_history,
            yt_premium_audio,
        }),
        IpcCommand::SaveNavidromeConfig {
            server_url,
            username,
            password_or_key,
            stream_format,
        } => Ok(IpcOutcome::SaveNavidromeConfig {
            server_url,
            username,
            password_or_key,
            stream_format,
        }),
        IpcCommand::TestNavidrome {
            server_url,
            username,
            password_or_key,
        } => Ok(IpcOutcome::TestNavidrome {
            server_url,
            username,
            password_or_key,
        }),
        IpcCommand::DisconnectNavidrome => Ok(IpcOutcome::DisconnectNavidrome),
        IpcCommand::LoadNavidromeHome => Ok(IpcOutcome::LoadNavidromeHome),
        IpcCommand::LoadNavidromeCollection { id, title } => {
            Ok(IpcOutcome::LoadNavidromeCollection { id, title })
        }
        IpcCommand::SearchNavidrome { query } => Ok(IpcOutcome::SearchNavidrome(query)),
        IpcCommand::SaveDiscordConfig {
            enabled,
            custom_app_id,
        } => Ok(IpcOutcome::SaveDiscordConfig {
            enabled,
            custom_app_id,
        }),
        IpcCommand::UpdateNowPlaying {
            id,
            title,
            artist,
            album,
            cover_url,
            duration_s,
            position_s,
            is_playing,
            track_started,
            liked,
        } => Ok(IpcOutcome::UpdateNowPlaying {
            id,
            title,
            artist,
            album,
            cover_url,
            duration_s,
            position_s,
            is_playing,
            track_started,
            liked,
        }),
        IpcCommand::ToggleLike { id, liked } => Ok(IpcOutcome::ToggleLike { id, liked }),
        IpcCommand::OpenLogin => Ok(IpcOutcome::OpenLoginWindow),
        IpcCommand::SignOut => Ok(IpcOutcome::SignOut),
        IpcCommand::DragWindow => Ok(IpcOutcome::DragWindow),
        IpcCommand::Minimize => Ok(IpcOutcome::MinimizeWindow),
        IpcCommand::ToggleMaximize => Ok(IpcOutcome::ToggleMaximizeWindow),
        IpcCommand::SetMiniPlayer {
            enabled,
            pinned,
            style,
        } => Ok(IpcOutcome::SetMiniPlayer {
            enabled,
            pinned,
            style: style.unwrap_or_else(|| String::from("compact")),
        }),
        IpcCommand::SetAlwaysOnTop { pinned } => Ok(IpcOutcome::SetAlwaysOnTop(pinned)),
        IpcCommand::PlaybackState { is_playing } => Ok(IpcOutcome::UpdatePlaybackState(is_playing)),
        IpcCommand::Close => Ok(IpcOutcome::CloseWindow),
    }
}

pub fn build_state_script(state: &AppState) -> Result<String, String> {
    let json = serde_json::to_string(&state.snapshot())
        .map_err(|err| format!("Gagal serialize state: {err}"))?;

    Ok(format!("window.onRustMessage({json});"))
}
