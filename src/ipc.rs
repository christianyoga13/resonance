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
            skips,
            recent_artists,
        } => Ok(IpcOutcome::FetchRadio {
            req_id,
            req: RadioRequest {
                seed_id,
                playlist_id,
                exclude,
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
