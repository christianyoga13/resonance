use serde::Deserialize;

use crate::state::AppState;

/// Perintah yang dikirim dari JavaScript ke Rust dalam bentuk JSON.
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
    GenerateAiPlaylist { prompt: String, count: usize },
    OpenAiPlaylist { id: String },
    DeleteAiPlaylist { id: String },
    PrefetchTrack { id: String },
    OpenLogin,
    SignOut,
    DragWindow,
    Minimize,
    ToggleMaximize,
    SetMiniPlayer { enabled: bool, pinned: bool },
    SetAlwaysOnTop { pinned: bool },
    PlaybackState { is_playing: bool },
    Close,
}

/// Hasil pemrosesan IPC: bisa berupa script JS, request API background,
/// atau aksi window untuk dijalankan oleh `tao` di `main.rs`.
pub enum IpcOutcome {
    EvalScript(String),
    FetchHomeTracks,
    FetchNewReleases,
    FetchPlaylist { id: String, title: String },
    SearchTracks(String),
    FetchMoodGenres,
    FetchMoodCategory { params: String, title: String },
    ClearMoodCategory,
    GenerateAiPlaylist { prompt: String, count: usize },
    OpenAiPlaylist(String),
    DeleteAiPlaylist(String),
    PrefetchTrack(String),
    OpenLoginWindow,
    SignOut,
    DragWindow,
    MinimizeWindow,
    ToggleMaximizeWindow,
    SetMiniPlayer { enabled: bool, pinned: bool },
    SetAlwaysOnTop(bool),
    UpdatePlaybackState(bool),
    CloseWindow,
}

/// Memproses pesan JSON mentah dari JS dan memperbarui `AppState`.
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
        IpcCommand::GenerateAiPlaylist { prompt, count } => {
            Ok(IpcOutcome::GenerateAiPlaylist { prompt, count })
        }
        IpcCommand::OpenAiPlaylist { id } => Ok(IpcOutcome::OpenAiPlaylist(id)),
        IpcCommand::DeleteAiPlaylist { id } => Ok(IpcOutcome::DeleteAiPlaylist(id)),
        IpcCommand::PrefetchTrack { id } => Ok(IpcOutcome::PrefetchTrack(id)),
        IpcCommand::OpenLogin => Ok(IpcOutcome::OpenLoginWindow),
        IpcCommand::SignOut => Ok(IpcOutcome::SignOut),
        IpcCommand::DragWindow => Ok(IpcOutcome::DragWindow),
        IpcCommand::Minimize => Ok(IpcOutcome::MinimizeWindow),
        IpcCommand::ToggleMaximize => Ok(IpcOutcome::ToggleMaximizeWindow),
        IpcCommand::SetMiniPlayer { enabled, pinned } => {
            Ok(IpcOutcome::SetMiniPlayer { enabled, pinned })
        }
        IpcCommand::SetAlwaysOnTop { pinned } => Ok(IpcOutcome::SetAlwaysOnTop(pinned)),
        IpcCommand::PlaybackState { is_playing } => Ok(IpcOutcome::UpdatePlaybackState(is_playing)),
        IpcCommand::Close => Ok(IpcOutcome::CloseWindow),
    }
}

/// Mengubah `AppState` menjadi panggilan JavaScript `window.onRustMessage(...)`.
pub fn build_state_script(state: &AppState) -> Result<String, String> {
    let json = serde_json::to_string(&state.snapshot())
        .map_err(|err| format!("Gagal serialize state: {err}"))?;

    Ok(format!("window.onRustMessage({json});"))
}
