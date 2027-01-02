#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ai;
mod db;
mod discord_rpc;
mod integrations;
mod ipc;
mod navidrome;
mod radio;
mod state;
mod taskbar;
mod tray;
mod updater;
mod ytmusic;

use std::borrow::Cow;
use std::sync::{Arc, Mutex};

#[cfg(target_os = "windows")]
use tao::platform::windows::{WindowBuilderExtWindows, WindowExtWindows};
use tao::{
    dpi::{LogicalPosition, LogicalSize, PhysicalPosition, PhysicalSize},
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoop, EventLoopBuilder},
    window::{Icon, WindowBuilder},
};
use wry::{
    http::{header::CONTENT_TYPE, Response},
    PageLoadEvent, WebViewBuilder,
};

use crate::{
    ai::AiPlaylist,
    discord_rpc::{DiscordRpcHandle, NowPlayingPresence},
    integrations::NavidromeConfig,
    ipc::IpcOutcome,
    navidrome::{NavidromeHomeData, NavidromeSearchData},
    state::AppState,
    taskbar::{TaskbarAction, TaskbarController},
    tray::{TrayAction, TrayController},
    updater::{UpdateInfo, UpdateInstallOutcome},
    ytmusic::{
        AccountData, ArtistPageData, HomeData, LyricsData, MoodGenreSection, NewReleasesData,
        PlaylistItem, TrackItem,
    },
};

#[derive(Debug)]
enum UserEvent {
    IpcMessage(String),
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    TaskbarCommand(TaskbarAction),
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    TrayCommand(TrayAction),
    AccountLoaded(Result<AccountData, String>),
    PlaylistLoaded(Result<Vec<TrackItem>, String>),
    AiPlaylistGenerated(Result<AiPlaylist, String>),
    TracksLoaded(Result<HomeData, String>),
    NewReleasesLoaded(Result<NewReleasesData, String>),
    SearchLoaded(Result<Vec<TrackItem>, String>),
    MoodGenresLoaded(Result<Vec<MoodGenreSection>, String>),
    MoodCategoryLoaded(Result<Vec<PlaylistItem>, String>),
    PodcastsLoaded(Result<Vec<TrackItem>, String>),
    ArtistsLoaded(Result<Vec<ytmusic::ArtistSection>, String>),
    ArtistLoaded(Result<ArtistPageData, String>),
    LyricsLoaded(String, Result<LyricsData, String>),
    RadioLoaded { req_id: u64, tracks: Vec<TrackItem> },
    UpdateChecked(Result<UpdateInfo, String>),
    UpdateInstallDone(Result<UpdateInstallOutcome, String>),
    NavidromeTested(Result<String, String>),
    NavidromeHomeLoaded(Result<NavidromeHomeData, String>),
    NavidromeCollectionLoaded(Result<Vec<TrackItem>, String>),
    NavidromeSearchLoaded(Result<NavidromeSearchData, String>),
    CheckLoginCookies,
    SilentRefreshFailed,
    #[cfg(debug_assertions)]
    ReloadUi,
}

const MINI_W: f64 = 420.0;
const MINI_H: f64 = 130.0;
const MINI_MIN_W: f64 = 340.0;
const MINI_MIN_H: f64 = 120.0;
const MINI_COVER_W: f64 = 300.0;
const MINI_COVER_H: f64 = 430.0;
const MINI_COVER_MIN_W: f64 = 260.0;
const MINI_COVER_MIN_H: f64 = 380.0;

struct SavedWindowGeometry {
    size: PhysicalSize<u32>,
    position: Option<PhysicalPosition<i32>>,
    maximized: bool,
}

fn percent_decode_simple(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3])
            && let Ok(val) = u8::from_str_radix(hex, 16)
        {
            out.push(val);
            i += 3;
            continue;
        }
        if bytes[i] == b'+' {
            out.push(b' ');
        } else {
            out.push(bytes[i]);
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

// Debug reads from disk for live-reload; release embeds assets into the binary.
fn serve_ui_asset(path: &str) -> Response<Cow<'static, [u8]>> {
    #[cfg(debug_assertions)]
    let response = serve_ui_from_disk(path);

    #[cfg(not(debug_assertions))]
    let response = serve_ui_embedded(path);

    response
}

#[cfg(debug_assertions)]
fn serve_ui_from_disk(path: &str) -> Response<Cow<'static, [u8]>> {
    let (file_path, content_type) = match path {
        "/" | "/index.html" => ("ui/index.html", "text/html; charset=utf-8"),
        "/tray-popup.html" => ("ui/tray-popup.html", "text/html; charset=utf-8"),
        "/styles.css" => ("ui/styles.css", "text/css; charset=utf-8"),
        "/i18n.js" => ("ui/i18n.js", "application/javascript; charset=utf-8"),
        "/app.js" => ("ui/app.js", "application/javascript; charset=utf-8"),
        "/player.js" => ("ui/player.js", "application/javascript; charset=utf-8"),
        "/pages/home.js" => ("ui/pages/home.js", "application/javascript; charset=utf-8"),
        "/pages/discover.js" => ("ui/pages/discover.js", "application/javascript; charset=utf-8"),
        "/pages/new-releases.js" => (
            "ui/pages/new-releases.js",
            "application/javascript; charset=utf-8",
        ),
        "/pages/ai-playlist.js" => (
            "ui/pages/ai-playlist.js",
            "application/javascript; charset=utf-8",
        ),
        "/pages/settings.js" => (
            "ui/pages/settings.js",
            "application/javascript; charset=utf-8",
        ),
        "/pages/library.js" => (
            "ui/pages/library.js",
            "application/javascript; charset=utf-8",
        ),
        "/pages/lyrics.js" => (
            "ui/pages/lyrics.js",
            "application/javascript; charset=utf-8",
        ),
        "/pages/navidrome.js" => (
            "ui/pages/navidrome.js",
            "application/javascript; charset=utf-8",
        ),
        "/resonance.png" => ("ui/resonance.png", "image/png"),
        _ => {
            return Response::builder()
                .status(404)
                .header(CONTENT_TYPE, "text/plain; charset=utf-8")
                .body(Cow::Borrowed(b"Not Found" as &[u8]))
                .expect("gagal membangun response 404");
        }
    };

    match std::fs::read(file_path) {
        Ok(bytes) => Response::builder()
            .status(200)
            .header(CONTENT_TYPE, content_type)
            .header("Cache-Control", "no-store")
            .body(Cow::Owned(bytes))
            .expect("gagal membangun response aset UI"),
        Err(err) => Response::builder()
            .status(500)
            .header(CONTENT_TYPE, "text/plain; charset=utf-8")
            .body(Cow::Owned(format!("Gagal membaca {file_path}: {err}").into_bytes()))
            .expect("gagal membangun response error"),
    }
}

#[cfg(not(debug_assertions))]
fn serve_ui_embedded(path: &str) -> Response<Cow<'static, [u8]>> {
    let (status, content_type, body): (u16, &str, &'static [u8]) = match path {
        "/" | "/index.html" => (200, "text/html; charset=utf-8", include_bytes!("../ui/index.html")),
        "/tray-popup.html" => (
            200,
            "text/html; charset=utf-8",
            include_bytes!("../ui/tray-popup.html"),
        ),
        "/styles.css" => (200, "text/css; charset=utf-8", include_bytes!("../ui/styles.css")),
        "/i18n.js" => (
            200,
            "application/javascript; charset=utf-8",
            include_bytes!("../ui/i18n.js"),
        ),
        "/app.js" => (
            200,
            "application/javascript; charset=utf-8",
            include_bytes!("../ui/app.js"),
        ),
        "/player.js" => (
            200,
            "application/javascript; charset=utf-8",
            include_bytes!("../ui/player.js"),
        ),
        "/pages/home.js" => (
            200,
            "application/javascript; charset=utf-8",
            include_bytes!("../ui/pages/home.js"),
        ),
        "/pages/discover.js" => (
            200,
            "application/javascript; charset=utf-8",
            include_bytes!("../ui/pages/discover.js"),
        ),
        "/pages/new-releases.js" => (
            200,
            "application/javascript; charset=utf-8",
            include_bytes!("../ui/pages/new-releases.js"),
        ),
        "/pages/ai-playlist.js" => (
            200,
            "application/javascript; charset=utf-8",
            include_bytes!("../ui/pages/ai-playlist.js"),
        ),
        "/pages/settings.js" => (
            200,
            "application/javascript; charset=utf-8",
            include_bytes!("../ui/pages/settings.js"),
        ),
        "/pages/library.js" => (
            200,
            "application/javascript; charset=utf-8",
            include_bytes!("../ui/pages/library.js"),
        ),
        "/pages/lyrics.js" => (
            200,
            "application/javascript; charset=utf-8",
            include_bytes!("../ui/pages/lyrics.js"),
        ),
        "/pages/navidrome.js" => (
            200,
            "application/javascript; charset=utf-8",
            include_bytes!("../ui/pages/navidrome.js"),
        ),
        "/resonance.png" => (200, "image/png", include_bytes!("../ui/resonance.png")),
        _ => (404, "text/plain; charset=utf-8", b"Not Found"),
    };

    Response::builder()
        .status(status)
        .header(CONTENT_TYPE, content_type)
        .body(Cow::Borrowed(body))
        .expect("gagal membangun response aset UI")
}

#[cfg(debug_assertions)]
fn spawn_ui_watcher(proxy: tao::event_loop::EventLoopProxy<UserEvent>) {
    use std::time::{Duration, SystemTime};

    const WATCHED_FILES: [&str; 14] = [
        "ui/index.html",
        "ui/tray-popup.html",
        "ui/styles.css",
        "ui/i18n.js",
        "ui/app.js",
        "ui/player.js",
        "ui/pages/home.js",
        "ui/pages/discover.js",
        "ui/pages/new-releases.js",
        "ui/pages/ai-playlist.js",
        "ui/pages/settings.js",
        "ui/pages/library.js",
        "ui/pages/lyrics.js",
        "ui/pages/navidrome.js",
    ];

    fn snapshot_mtimes() -> Vec<Option<SystemTime>> {
        WATCHED_FILES
            .iter()
            .map(|path| std::fs::metadata(path).and_then(|m| m.modified()).ok())
            .collect()
    }

    std::thread::spawn(move || {
        let mut last = snapshot_mtimes();
        loop {
            std::thread::sleep(Duration::from_millis(400));
            let current = snapshot_mtimes();
            if current != last {
                last = current;
                if proxy.send_event(UserEvent::ReloadUi).is_err() {
                    break;
                }
            }
        }
    });
}

fn build_webview_for_window(
    builder: WebViewBuilder<'_>,
    window: &tao::window::Window,
) -> wry::Result<wry::WebView> {
    #[cfg(target_os = "linux")]
    {
        use tao::platform::unix::WindowExtUnix;
        use wry::WebViewBuilderExtUnix;
        let vbox = window
            .default_vbox()
            .expect("GTK default vbox tidak ditemukan");
        builder.build_gtk(vbox)
    }
    #[cfg(not(target_os = "linux"))]
    {
        builder.build(window)
    }
}

fn load_window_icon_sized(size: u32) -> Option<Icon> {
    let img = image::load_from_memory(include_bytes!("../ui/resonance-appicon.png")).ok()?;
    let resized = img
        .resize_exact(size, size, image::imageops::FilterType::Lanczos3)
        .into_rgba8();
    let (width, height) = resized.dimensions();
    Icon::from_rgba(resized.into_raw(), width, height).ok()
}

fn load_window_icon() -> Option<Icon> {
    #[cfg(target_os = "windows")]
    let size = unsafe {
        use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CXSMICON};
        GetSystemMetrics(SM_CXSMICON).clamp(16, 64) as u32
    };
    #[cfg(not(target_os = "windows"))]
    let size = 64;
    load_window_icon_sized(size)
}

#[cfg(target_os = "windows")]
fn load_taskbar_icon() -> Option<Icon> {
    let size = unsafe {
        use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CXICON};
        GetSystemMetrics(SM_CXICON).clamp(32, 128) as u32
    };
    load_window_icon_sized(size)
}

fn extract_and_save_login_cookies(lwv: &wry::WebView) -> bool {
    let Ok(cookies) = lwv.cookies_for_url("https://music.youtube.com") else {
        return false;
    };
    let has_auth = cookies.iter().any(|c| {
        matches!(
            c.name(),
            "SAPISID" | "__Secure-3PAPISID" | "__Secure-1PAPISID" | "SID"
        )
    });
    if !has_auth {
        return false;
    }

    let entries: Vec<(String, String, bool, i64, String, String)> = cookies
        .into_iter()
        .map(|c| {
            let domain = c.domain().unwrap_or(".youtube.com").to_string();
            let path = c.path().unwrap_or("/").to_string();
            let secure = c.secure().unwrap_or(true);
            let expires = c
                .expires_datetime()
                .map(|dt| dt.unix_timestamp())
                .unwrap_or(0);
            (
                domain,
                path,
                secure,
                expires,
                c.name().to_string(),
                c.value().to_string(),
            )
        })
        .collect();

    if let Err(err) = ytmusic::save_netscape_cookies(&entries) {
        eprintln!("Gagal menyimpan cookies login: {err}");
        return false;
    }
    true
}

// Scale initial window to ~78%x80% of the primary monitor (clamped 960x640..1440x900) and center it.
fn compute_initial_window_geometry<T>(
    event_loop: &EventLoop<T>,
) -> (LogicalSize<f64>, Option<LogicalPosition<f64>>) {
    let Some(monitor) = event_loop
        .primary_monitor()
        .or_else(|| event_loop.available_monitors().next())
    else {
        return (LogicalSize::new(1180.0, 740.0), None);
    };

    let scale = monitor.scale_factor().max(1.0);
    let mon_size = monitor.size();
    let mon_pos = monitor.position();

    let desktop_w = (mon_size.width as f64) / scale;
    let desktop_h = (mon_size.height as f64) / scale;

    let width = (desktop_w * 0.78).clamp(960.0, 1440.0).min(desktop_w - 32.0).max(820.0);
    let height = (desktop_h * 0.80).clamp(640.0, 900.0).min(desktop_h - 64.0).max(540.0);

    let origin_x = (mon_pos.x as f64) / scale;
    let origin_y = (mon_pos.y as f64) / scale;
    let x = origin_x + ((desktop_w - width) / 2.0).max(0.0);
    let y = origin_y + ((desktop_h - height) / 2.0).max(0.0);

    (LogicalSize::new(width, height), Some(LogicalPosition::new(x, y)))
}

fn main() -> wry::Result<()> {
    let _ = dotenvy::dotenv();
    std::thread::spawn(ytmusic::prune_audio_cache);
    std::thread::spawn(db::prune_old_records);

    let event_loop = EventLoopBuilder::<UserEvent>::with_user_event().build();
    let proxy = event_loop.create_proxy();
    let bg_proxy = proxy.clone();

    #[cfg(debug_assertions)]
    spawn_ui_watcher(proxy.clone());

    let (initial_size, initial_pos) = compute_initial_window_geometry(&event_loop);
    let mut win_builder = WindowBuilder::new()
        .with_title("Resonance")
        .with_window_icon(load_window_icon())
        .with_inner_size(initial_size)
        .with_min_inner_size(LogicalSize::new(820.0, 540.0))
        .with_decorations(false);
    #[cfg(target_os = "windows")]
    {
        win_builder = win_builder.with_taskbar_icon(load_taskbar_icon());
    }
    if let Some(pos) = initial_pos {
        win_builder = win_builder.with_position(pos);
    }
    let window = win_builder
        .build(&event_loop)
        .expect("gagal membuat window");

    // Pasang tombol Previous / Play-Pause / Next pada hover preview Taskbar Windows
    #[cfg(target_os = "windows")]
    let taskbar_ctrl =
        TaskbarController::attach(window.hwnd(), bg_proxy.clone(), UserEvent::TaskbarCommand);
    #[cfg(not(target_os = "windows"))]
    let taskbar_ctrl: Option<TaskbarController> = None;

    #[cfg(target_os = "windows")]
    let tray_ctrl =
        TrayController::attach(window.hwnd(), bg_proxy.clone(), UserEvent::TrayCommand);
    #[cfg(not(target_os = "windows"))]
    let tray_ctrl: Option<TrayController> = None;

    let initial_integrations = integrations::load_config();
    ytmusic::set_yt_audio_prefs(
        initial_integrations.share_yt_history,
        initial_integrations.yt_premium_audio,
    );
    let discord_rpc = DiscordRpcHandle::spawn(
        initial_integrations.discord.enabled,
        initial_integrations.discord.custom_app_id.clone(),
    );
    let integrations_cfg = Arc::new(Mutex::new(initial_integrations));
    let protocol_integrations = Arc::clone(&integrations_cfg);

    let webview_builder = WebViewBuilder::new()
        .with_background_color((27, 36, 51, 255))
        .with_asynchronous_custom_protocol("app".into(), move |_webview_id, request, responder| {
            let path = request.uri().path().to_string();

            if let Some(song_id) = path.strip_prefix("/navidrome-stream/") {
                let id = song_id.to_string();
                let range_header = request
                    .headers()
                    .get("range")
                    .and_then(|v| v.to_str().ok())
                    .map(|s| s.to_string());
                let nd_cfg = protocol_integrations
                    .lock()
                    .map(|g| g.navidrome.clone())
                    .unwrap_or_default();

                std::thread::spawn(move || {
                    let response = match navidrome::fetch_stream(&nd_cfg, &id, range_header.as_deref()) {
                        Ok(audio) => {
                            let mut builder = Response::builder()
                                .status(audio.status)
                                .header(CONTENT_TYPE, audio.content_type)
                                .header("Content-Length", audio.bytes.len().to_string());
                            if let Some(accept_ranges) = audio.accept_ranges {
                                builder = builder.header("Accept-Ranges", accept_ranges);
                            } else {
                                builder = builder.header("Accept-Ranges", "bytes");
                            }
                            if let Some(content_range) = audio.content_range {
                                builder = builder.header("Content-Range", content_range);
                            }
                            builder
                                .body(Cow::Owned(audio.bytes))
                                .expect("gagal membangun response stream Navidrome")
                        }
                        Err(err) => {
                            eprintln!("Navidrome stream error: {err}");
                            Response::builder()
                                .status(502)
                                .header(CONTENT_TYPE, "text/plain; charset=utf-8")
                                .body(Cow::Owned(err.into_bytes()))
                                .expect("gagal membangun response error stream Navidrome")
                        }
                    };
                    responder.respond(response);
                });
                return;
            }

            if path == "/cover-proxy" {
                let query = request.uri().query().unwrap_or("");
                let target_url = query
                    .split('&')
                    .find_map(|pair| pair.strip_prefix("url="))
                    .map(percent_decode_simple)
                    .unwrap_or_default();

                std::thread::spawn(move || {
                    let response = match ytmusic::fetch_cover_proxy(&target_url) {
                        Ok((ct, bytes)) => Response::builder()
                            .status(200)
                            .header(CONTENT_TYPE, ct)
                            .header("Cache-Control", "public, max-age=86400")
                            .body(Cow::Owned(bytes))
                            .expect("gagal membangun response cover proxy"),
                        Err(_) => Response::builder()
                            .status(404)
                            .header(CONTENT_TYPE, "text/plain; charset=utf-8")
                            .body(Cow::Borrowed(b"Not Found" as &[u8]))
                            .expect("gagal membangun response 404 cover proxy"),
                    };
                    responder.respond(response);
                });
                return;
            }

            if let Some(cover_id) = path.strip_prefix("/navidrome-cover/") {
                let id = cover_id.to_string();
                let nd_cfg = protocol_integrations
                    .lock()
                    .map(|g| g.navidrome.clone())
                    .unwrap_or_default();

                std::thread::spawn(move || {
                    let response = match navidrome::fetch_cover_art(&nd_cfg, &id) {
                        Ok((ct, bytes)) => Response::builder()
                            .status(200)
                            .header(CONTENT_TYPE, ct)
                            .header("Cache-Control", "public, max-age=86400")
                            .body(Cow::Owned(bytes))
                            .expect("gagal membangun response cover Navidrome"),
                        Err(_) => Response::builder()
                            .status(404)
                            .header(CONTENT_TYPE, "text/plain; charset=utf-8")
                            .body(Cow::Borrowed(b"Not Found" as &[u8]))
                            .expect("gagal membangun response 404 cover Navidrome"),
                    };
                    responder.respond(response);
                });
                return;
            }

            if let Some(video_id) = path.strip_prefix("/stream/") {
                let id = video_id.to_string();
                let range_header = request
                    .headers()
                    .get("range")
                    .and_then(|v| v.to_str().ok())
                    .map(|s| s.to_string());

                std::thread::spawn(move || {
                    let response = match ytmusic::fetch_audio_stream(&id, range_header.as_deref()) {
                        Ok(audio) => {
                            let mut builder = Response::builder()
                                .status(audio.status)
                                .header(CONTENT_TYPE, audio.content_type)
                                .header("Content-Length", audio.bytes.len().to_string());
                            if let Some(accept_ranges) = audio.accept_ranges {
                                builder = builder.header("Accept-Ranges", accept_ranges);
                            } else {
                                builder = builder.header("Accept-Ranges", "bytes");
                            }
                            if let Some(content_range) = audio.content_range {
                                builder = builder.header("Content-Range", content_range);
                            }
                            builder
                                .body(Cow::Owned(audio.bytes))
                                .expect("gagal membangun response stream audio")
                        }
                        Err(err) => {
                            eprintln!("Audio stream error: {err}");
                            Response::builder()
                                .status(502)
                                .header(CONTENT_TYPE, "text/plain; charset=utf-8")
                                .body(Cow::Owned(err.into_bytes()))
                                .expect("gagal membangun response error stream")
                        }
                    };
                    responder.respond(response);
                });
                return;
            }

            responder.respond(serve_ui_asset(&path));
        })
        .with_url("app://localhost/index.html")
        .with_ipc_handler(move |request| {
            let body = request.body().to_string();
            let _ = proxy.send_event(UserEvent::IpcMessage(body));
        });
    let webview = build_webview_for_window(webview_builder, &window)?;

    let mut app_state = AppState::default();
    if let Ok(cfg) = integrations_cfg.lock() {
        app_state.set_integrations(cfg.to_public(discord_rpc.is_connected()));
    }
    let initial_has_cookies = ytmusic::find_cookies_file().is_some();
    app_state.sync_cookies_status(
        initial_has_cookies,
        ytmusic::app_config_dir().to_string_lossy().to_string(),
    );

    if let Some(cached) = ytmusic::load_state_cache() {
        app_state.restore_cache(cached);
        for t in app_state.tracks.iter().take(3) {
            ytmusic::prefetch_stream_url(&t.id);
        }
    }
    app_state.ai_playlists = ai::load_ai_playlists();
    app_state.active_ai_playlist = app_state.ai_playlists.first().cloned();

    if initial_has_cookies {
        let acc_proxy = bg_proxy.clone();
        std::thread::spawn(move || {
            let res = ytmusic::fetch_account_data();
            let _ = acc_proxy.send_event(UserEvent::AccountLoaded(res));
        });
    }

    app_state.set_tracks_loading();
    {
        let home_proxy = bg_proxy.clone();
        std::thread::spawn(move || {
            let res = ytmusic::fetch_home_data();
            let _ = home_proxy.send_event(UserEvent::TracksLoaded(res));
        });
    }

    app_state.set_releases_loading();
    {
        let rel_proxy = bg_proxy.clone();
        std::thread::spawn(move || {
            let res = ytmusic::fetch_new_releases();
            let _ = rel_proxy.send_event(UserEvent::NewReleasesLoaded(res));
        });
    }

    app_state.set_mood_genres_loading();
    {
        let mg_proxy = bg_proxy.clone();
        std::thread::spawn(move || {
            let res = ytmusic::fetch_moods_and_genres();
            let _ = mg_proxy.send_event(UserEvent::MoodGenresLoaded(res));
        });
    }

    let mut login_window: Option<(tao::window::Window, wry::WebView, bool)> = None;
    let mut tray_popup: Option<(tao::window::Window, wry::WebView)> = None;
    let mut tray_now_playing = serde_json::json!({
        "id": "",
        "title": "Resonance",
        "artist": "Belum ada lagu",
        "cover_url": "",
        "is_playing": false,
        "liked": false
    });
    let mut tried_silent_refresh = false;
    let mut mini_mode = false;
    let mut saved_geometry: Option<SavedWindowGeometry> = None;

    event_loop.run(move |event, target, control_flow| {
        *control_flow = ControlFlow::Wait;

        match event {
            Event::WindowEvent {
                window_id,
                event: WindowEvent::Focused(false),
                ..
            } => {
                if let Some((ref tw, _)) = tray_popup
                    && tw.id() == window_id
                {
                    tw.set_visible(false);
                }
            }
            Event::WindowEvent {
                window_id,
                event: WindowEvent::CloseRequested,
                ..
            } => {
                if let Some((ref tw, _)) = tray_popup
                    && tw.id() == window_id
                {
                    tw.set_visible(false);
                } else if window_id == window.id() {
                    if tray_ctrl.is_some() {
                        window.set_visible(false);
                    } else {
                        *control_flow = ControlFlow::Exit;
                    }
                } else if let Some((ref lw, ref lwv, _)) = login_window
                    && window_id == lw.id()
                {
                    let _ = extract_and_save_login_cookies(lwv);
                    login_window = None;
                    app_state.sync_cookies_status(
                        ytmusic::find_cookies_file().is_some(),
                        ytmusic::app_config_dir().to_string_lossy().to_string(),
                    );
                    if let Ok(script) = ipc::build_state_script(&app_state) {
                        let _ = webview.evaluate_script(&script);
                    }
                }
            }
            Event::UserEvent(UserEvent::CheckLoginCookies) => {
                let (logged_in, was_silent) = login_window
                    .as_ref()
                    .map(|(_, lwv, silent)| (extract_and_save_login_cookies(lwv), *silent))
                    .unwrap_or((false, false));

                if logged_in {
                    login_window = None;
                    if !was_silent {
                        tried_silent_refresh = false;
                        window.set_focus();
                    }
                    app_state.sync_cookies_status(
                        true,
                        ytmusic::app_config_dir().to_string_lossy().to_string(),
                    );
                    app_state.set_tracks_loading();
                    if let Ok(script) = ipc::build_state_script(&app_state) {
                        let _ = webview.evaluate_script(&script);
                    }

                    let acc_proxy = bg_proxy.clone();
                    std::thread::spawn(move || {
                        let res = ytmusic::fetch_account_data();
                        let _ = acc_proxy.send_event(UserEvent::AccountLoaded(res));
                    });

                    let home_proxy = bg_proxy.clone();
                    std::thread::spawn(move || {
                        let res = ytmusic::fetch_home_data();
                        let _ = home_proxy.send_event(UserEvent::TracksLoaded(res));
                    });
                } else if was_silent {
                    let _ = bg_proxy.send_event(UserEvent::SilentRefreshFailed);
                }
            }
            Event::UserEvent(UserEvent::SilentRefreshFailed) => {
                if matches!(login_window, Some((_, _, true))) {
                    login_window = None;
                }
                ytmusic::clear_cookies_file();
                app_state.sync_cookies_status(
                    false,
                    ytmusic::app_config_dir().to_string_lossy().to_string(),
                );
                app_state.handle = String::from("Sesi habis — Sign in lagi");
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::AccountLoaded(result)) => {
                match result {
                    Ok(data) => {
                        tried_silent_refresh = false;
                        app_state.set_account_data(data.profile, data.playlists);
                        ytmusic::save_state_cache(&app_state.to_cache_snapshot());
                    }
                    Err(err) if err == "SESSION_EXPIRED" || err.contains("HTTP 401") => {
                        // Refresh cookies diam-diam lewat profil WebView2 yang sudah login
                        // sebelum menganggap sesi benar-benar habis.
                        if !tried_silent_refresh
                            && login_window.is_none()
                            && let Ok(lw) = WindowBuilder::new()
                                .with_title("Resonance Sync")
                                .with_visible(false)
                                .with_inner_size(LogicalSize::new(320.0, 320.0))
                                .build(target)
                        {
                            tried_silent_refresh = true;
                            let sync_proxy = bg_proxy.clone();
                            let refresh_builder = WebViewBuilder::new()
                                .with_url("https://music.youtube.com/")
                                .with_on_page_load_handler(move |load_event, url| {
                                    if matches!(load_event, PageLoadEvent::Finished) {
                                        if url.starts_with("https://music.youtube.com") {
                                            let _ = sync_proxy
                                                .send_event(UserEvent::CheckLoginCookies);
                                        } else if url.starts_with("https://accounts.google.com") {
                                            let _ = sync_proxy
                                                .send_event(UserEvent::SilentRefreshFailed);
                                        }
                                    }
                                });
                            if let Ok(lwv) = build_webview_for_window(refresh_builder, &lw) {
                                login_window = Some((lw, lwv, true));
                                return;
                            }
                        }

                        eprintln!("Sesi YouTube Music kedaluwarsa, membersihkan cookies lama.");
                        ytmusic::clear_cookies_file();
                        app_state.sync_cookies_status(
                            false,
                            ytmusic::app_config_dir().to_string_lossy().to_string(),
                        );
                        app_state.handle = String::from("Sesi habis — Sign in lagi");
                    }
                    Err(err) => eprintln!("Account fetch error: {err}"),
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::PlaylistLoaded(result)) => {
                match result {
                    Ok(tracks) => {
                        if let Some(first) = tracks.first() {
                            ytmusic::prefetch_stream_url(&first.id);
                        }
                        app_state.set_playlist_loaded(tracks);
                    }
                    Err(err) => {
                        eprintln!("Playlist fetch error: {err}");
                        app_state.set_playlist_error(err);
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::AiPlaylistGenerated(result)) => {
                match result {
                    Ok(playlist) => {
                        if let Some(first) = playlist.tracks.first() {
                            ytmusic::prefetch_stream_url(&first.id);
                        }
                        app_state.add_ai_playlist(playlist);
                        ai::save_ai_playlists(&app_state.ai_playlists);
                    }
                    Err(err) => {
                        eprintln!("Gemini AI error: {err}");
                        app_state.set_ai_error(err);
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            #[cfg(debug_assertions)]
            Event::UserEvent(UserEvent::ReloadUi) => {
                let _ = webview.evaluate_script("location.reload();");
            }
            Event::UserEvent(UserEvent::TracksLoaded(result)) => {
                match result {
                    Ok(home) => {
                        for t in home.tracks.iter().take(3) {
                            ytmusic::prefetch_stream_url(&t.id);
                        }
                        app_state.set_tracks_loaded(home.tracks, home.mixes, home.sections);
                        ytmusic::save_state_cache(&app_state.to_cache_snapshot());
                    }
                    Err(err) => {
                        eprintln!("YouTube Music Home error: {err}");
                        app_state.set_tracks_error(err);
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::NewReleasesLoaded(result)) => {
                match result {
                    Ok(data) => {
                        app_state.set_releases_loaded(data.tracks, data.sections);
                        ytmusic::save_state_cache(&app_state.to_cache_snapshot());
                    }
                    Err(err) => {
                        eprintln!("YouTube Music New Releases error: {err}");
                        app_state.set_releases_error(err);
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::SearchLoaded(result)) => {
                match result {
                    Ok(results) => app_state.set_search_loaded(results),
                    Err(err) => {
                        eprintln!("YouTube Music search error: {err}");
                        app_state.set_search_error(err);
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::MoodGenresLoaded(result)) => {
                match result {
                    Ok(sections) => {
                        app_state.set_mood_genres_loaded(sections);
                        ytmusic::save_state_cache(&app_state.to_cache_snapshot());
                    }
                    Err(err) => {
                        eprintln!("YouTube Music Moods & Genres error: {err}");
                        app_state.set_mood_genres_error(err);
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::MoodCategoryLoaded(result)) => {
                match result {
                    Ok(playlists) => app_state.set_category_loaded(playlists),
                    Err(err) => {
                        eprintln!("YouTube Music Mood Category error: {err}");
                        app_state.set_category_error(err);
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::PodcastsLoaded(result)) => {
                match result {
                    Ok(episodes) => app_state.set_podcasts_loaded(episodes),
                    Err(err) => {
                        eprintln!("YouTube Music Podcasts error: {err}");
                        app_state.set_podcasts_error(err);
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::ArtistsLoaded(result)) => {
                match result {
                    Ok(sections) => app_state.set_artists_loaded(sections),
                    Err(err) => {
                        eprintln!("YouTube Music Artists error: {err}");
                        app_state.set_artists_error(err);
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::ArtistLoaded(result)) => {
                match result {
                    Ok(page) => app_state.set_artist_loaded(page),
                    Err(err) => {
                        eprintln!("YouTube Music Artist error: {err}");
                        app_state.set_artist_error(err);
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::LyricsLoaded(track_id, result)) => {
                match result {
                    Ok(data) => app_state.set_lyrics_loaded(data),
                    Err(err) => app_state.set_lyrics_error(&track_id, err),
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::RadioLoaded { req_id, tracks }) => {
                if let Ok(json) = serde_json::to_string(&tracks) {
                    let script = format!("window.onRadioLoaded && window.onRadioLoaded({req_id}, {json});");
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::UpdateChecked(result)) => {
                match result {
                    Ok(info) => app_state.set_update_checked(info),
                    Err(err) => {
                        eprintln!("Updater check error: {err}");
                        app_state.set_update_error(err);
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::UpdateInstallDone(result)) => {
                match result {
                    Ok(UpdateInstallOutcome::LaunchedInstaller) => {
                        *control_flow = ControlFlow::Exit;
                        return;
                    }
                    Ok(UpdateInstallOutcome::Downloaded { path }) => {
                        app_state.set_update_notice(format!(
                            "File update berhasil diunduh ke: {path}"
                        ));
                    }
                    Ok(UpdateInstallOutcome::OpenedReleasePage) => {
                        app_state.set_update_notice(
                            "Halaman GitHub Releases dibuka di browser.".to_string(),
                        );
                    }
                    Err(err) => {
                        eprintln!("Updater install error: {err}");
                        app_state.set_update_error(err);
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::NavidromeTested(result)) => {
                app_state.set_navidrome_test_result(result);
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::NavidromeHomeLoaded(result)) => {
                match result {
                    Ok(data) => app_state.set_navidrome_home_loaded(data),
                    Err(err) => {
                        eprintln!("Navidrome home error: {err}");
                        app_state.set_navidrome_home_error(err);
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::NavidromeCollectionLoaded(result)) => {
                match result {
                    Ok(tracks) => app_state.set_navidrome_collection_loaded(tracks),
                    Err(err) => {
                        eprintln!("Navidrome collection error: {err}");
                        app_state.set_navidrome_collection_loaded(Vec::new());
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::NavidromeSearchLoaded(result)) => {
                match result {
                    Ok(res) => app_state.set_navidrome_search_loaded(res),
                    Err(err) => {
                        eprintln!("Navidrome search error: {err}");
                        app_state.set_navidrome_search_loaded(NavidromeSearchData::default());
                    }
                }
                if let Ok(script) = ipc::build_state_script(&app_state) {
                    let _ = webview.evaluate_script(&script);
                }
            }
            Event::UserEvent(UserEvent::TaskbarCommand(action)) => {
                let name = match action {
                    TaskbarAction::Prev => "prev",
                    TaskbarAction::PlayPause => "play_pause",
                    TaskbarAction::Next => "next",
                };
                let script = format!("window.onTaskbarMediaAction && window.onTaskbarMediaAction('{name}');");
                let _ = webview.evaluate_script(&script);
            }
            Event::UserEvent(UserEvent::TrayCommand(action)) => {
                match action {
                    TrayAction::ShowMenu { x, y } => {
                        const TRAY_W: f64 = 248.0;
                        const TRAY_H: f64 = 318.0;

                        if tray_popup.is_none() {
                            let mut tb = WindowBuilder::new()
                                .with_title("Resonance Tray")
                                .with_inner_size(LogicalSize::new(TRAY_W, TRAY_H))
                                .with_decorations(false)
                                .with_resizable(false)
                                .with_always_on_top(true)
                                .with_visible(false);
                            #[cfg(target_os = "windows")]
                            {
                                tb = tb.with_skip_taskbar(true);
                            }
                            if let Ok(tw) = tb.build(target) {
                                let tray_proxy = bg_proxy.clone();
                                let html = String::from_utf8_lossy(include_bytes!(
                                    "../ui/tray-popup.html"
                                ))
                                .into_owned();
                                let twv_builder = WebViewBuilder::new()
                                    .with_background_color((37, 48, 69, 255))
                                    .with_html(html)
                                    .with_ipc_handler(move |req| {
                                        if let Ok(v) =
                                            serde_json::from_str::<serde_json::Value>(req.body())
                                            && let Some(act) =
                                                v.get("tray_action").and_then(|a| a.as_str())
                                        {
                                            let mapped = match act {
                                                "play_pause" => Some(TrayAction::PlayPause),
                                                "prev" => Some(TrayAction::Prev),
                                                "next" => Some(TrayAction::Next),
                                                "like" => Some(TrayAction::ToggleLike),
                                                "mute" => Some(TrayAction::ToggleMute),
                                                "mini" => Some(TrayAction::ToggleMiniPlayer),
                                                "open" => Some(TrayAction::OpenWindow),
                                                "quit" => Some(TrayAction::Quit),
                                                "hide" => Some(TrayAction::HideMenu),
                                                _ => None,
                                            };
                                            if let Some(m) = mapped {
                                                let _ = tray_proxy
                                                    .send_event(UserEvent::TrayCommand(m));
                                            }
                                        }
                                    });
                                if let Ok(twv) = build_webview_for_window(twv_builder, &tw) {
                                    tray_popup = Some((tw, twv));
                                }
                            }
                        }

                        if let Some((ref tw, ref twv)) = tray_popup {
                            let scale = tw.scale_factor();
                            let pw = (TRAY_W * scale).round() as i32;
                            let ph = (TRAY_H * scale).round() as i32;
                            let mut px = x - pw / 2;
                            let mut py = y - ph - (10.0 * scale).round() as i32;

                            if let Some(mon) =
                                tw.current_monitor().or_else(|| window.current_monitor())
                            {
                                let mp = mon.position();
                                let ms = mon.size();
                                let pad = (8.0 * scale).round() as i32;
                                px = px.clamp(mp.x + pad, mp.x + ms.width as i32 - pw - pad);
                                py = py.clamp(mp.y + pad, mp.y + ms.height as i32 - ph - pad);
                            }

                            tw.set_outer_position(PhysicalPosition::new(px, py));
                            let script = format!(
                                "window.updateTrayState && window.updateTrayState({});",
                                tray_now_playing
                            );
                            let _ = twv.evaluate_script(&script);
                            tw.set_visible(true);
                            tw.set_focus();
                        }
                    }
                    TrayAction::HideMenu => {
                        if let Some((ref tw, _)) = tray_popup {
                            tw.set_visible(false);
                        }
                    }
                    TrayAction::PlayPause => {
                        let _ = webview.evaluate_script(
                            "window.onTaskbarMediaAction && window.onTaskbarMediaAction('play_pause');",
                        );
                    }
                    TrayAction::Prev => {
                        let _ = webview.evaluate_script(
                            "window.onTaskbarMediaAction && window.onTaskbarMediaAction('prev');",
                        );
                    }
                    TrayAction::Next => {
                        let _ = webview.evaluate_script(
                            "window.onTaskbarMediaAction && window.onTaskbarMediaAction('next');",
                        );
                    }
                    TrayAction::ToggleLike => {
                        let _ = webview.evaluate_script(
                            "window.onTrayAction && window.onTrayAction('like');",
                        );
                    }
                    TrayAction::ToggleMute => {
                        if let Some((ref tw, _)) = tray_popup {
                            tw.set_visible(false);
                        }
                        let _ = webview.evaluate_script(
                            "window.onTrayAction && window.onTrayAction('mute');",
                        );
                    }
                    TrayAction::ToggleMiniPlayer => {
                        if let Some((ref tw, _)) = tray_popup {
                            tw.set_visible(false);
                        }
                        window.set_minimized(false);
                        window.set_visible(true);
                        window.set_focus();
                        let _ = webview.evaluate_script(
                            "window.onTrayAction && window.onTrayAction('mini');",
                        );
                    }
                    TrayAction::OpenWindow => {
                        if let Some((ref tw, _)) = tray_popup {
                            tw.set_visible(false);
                        }
                        window.set_minimized(false);
                        window.set_visible(true);
                        window.set_focus();
                    }
                    TrayAction::Quit => {
                        *control_flow = ControlFlow::Exit;
                    }
                }
            }
            Event::UserEvent(UserEvent::IpcMessage(raw_json)) => {
                match ipc::handle_message(&raw_json, &mut app_state) {
                    Ok(IpcOutcome::EvalScript(script)) => {
                        if let Err(err) = webview.evaluate_script(&script) {
                            eprintln!("Gagal mengirim script ke WebView: {err}");
                        }
                    }
                    Ok(IpcOutcome::FetchHomeTracks) => {
                        if !app_state.is_loading_tracks {
                            app_state.set_tracks_loading();
                            if let Ok(script) = ipc::build_state_script(&app_state) {
                                let _ = webview.evaluate_script(&script);
                            }

                            let thread_proxy = bg_proxy.clone();
                            std::thread::spawn(move || {
                                let res = ytmusic::fetch_home_data();
                                let _ = thread_proxy.send_event(UserEvent::TracksLoaded(res));
                            });
                        }
                    }
                    Ok(IpcOutcome::FetchNewReleases) => {
                        if !app_state.is_loading_releases {
                            app_state.set_releases_loading();
                            if let Ok(script) = ipc::build_state_script(&app_state) {
                                let _ = webview.evaluate_script(&script);
                            }

                            let thread_proxy = bg_proxy.clone();
                            std::thread::spawn(move || {
                                let res = ytmusic::fetch_new_releases();
                                let _ = thread_proxy.send_event(UserEvent::NewReleasesLoaded(res));
                            });
                        }
                    }
                    Ok(IpcOutcome::FetchPlaylist { id, title }) => {
                        app_state.set_playlist_loading(id.clone(), title);
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }

                        let thread_proxy = bg_proxy.clone();
                        std::thread::spawn(move || {
                            let res = ytmusic::fetch_playlist_tracks(&id);
                            let _ = thread_proxy.send_event(UserEvent::PlaylistLoaded(res));
                        });
                    }
                    Ok(IpcOutcome::SearchTracks(query)) => {
                        let trimmed = query.trim().to_string();
                        if trimmed.is_empty() {
                            app_state.clear_search();
                            if let Ok(script) = ipc::build_state_script(&app_state) {
                                let _ = webview.evaluate_script(&script);
                            }
                        } else {
                            app_state.set_search_loading(trimmed.clone());
                            if let Ok(script) = ipc::build_state_script(&app_state) {
                                let _ = webview.evaluate_script(&script);
                            }

                            let thread_proxy = bg_proxy.clone();
                            std::thread::spawn(move || {
                                let res = ytmusic::search_tracks(&trimmed);
                                let _ = thread_proxy.send_event(UserEvent::SearchLoaded(res));
                            });
                        }
                    }
                    Ok(IpcOutcome::FetchMoodGenres) => {
                        if !app_state.is_loading_mood_genres {
                            app_state.set_mood_genres_loading();
                            if let Ok(script) = ipc::build_state_script(&app_state) {
                                let _ = webview.evaluate_script(&script);
                            }

                            let thread_proxy = bg_proxy.clone();
                            std::thread::spawn(move || {
                                let res = ytmusic::fetch_moods_and_genres();
                                let _ = thread_proxy.send_event(UserEvent::MoodGenresLoaded(res));
                            });
                        }
                    }
                    Ok(IpcOutcome::FetchMoodCategory { params, title }) => {
                        app_state.set_category_loading(params.clone(), title);
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }

                        let thread_proxy = bg_proxy.clone();
                        std::thread::spawn(move || {
                            let res = ytmusic::fetch_mood_category_playlists(&params);
                            let _ = thread_proxy.send_event(UserEvent::MoodCategoryLoaded(res));
                        });
                    }
                    Ok(IpcOutcome::ClearMoodCategory) => {
                        app_state.clear_category();
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }
                    }
                    Ok(IpcOutcome::FetchPodcasts(query)) => {
                        app_state.set_podcasts_loading();
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }

                        let thread_proxy = bg_proxy.clone();
                        std::thread::spawn(move || {
                            let res = ytmusic::fetch_podcasts(query.as_deref());
                            let _ = thread_proxy.send_event(UserEvent::PodcastsLoaded(res));
                        });
                    }
                    Ok(IpcOutcome::FetchArtists { names, force }) => {
                        if !app_state.is_loading_artists || force {
                            app_state.set_artists_loading();
                            if let Ok(script) = ipc::build_state_script(&app_state) {
                                let _ = webview.evaluate_script(&script);
                            }

                            let thread_proxy = bg_proxy.clone();
                            std::thread::spawn(move || {
                                let res = ytmusic::fetch_artists_directory(&names, force);
                                let _ = thread_proxy.send_event(UserEvent::ArtistsLoaded(res));
                            });
                        }
                    }
                    Ok(IpcOutcome::FetchArtist { name, id }) => {
                        app_state.set_artist_loading(name.clone());
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }

                        let thread_proxy = bg_proxy.clone();
                        std::thread::spawn(move || {
                            let res = ytmusic::fetch_artist_page(&name, id.as_deref());
                            let _ = thread_proxy.send_event(UserEvent::ArtistLoaded(res));
                        });
                    }
                    Ok(IpcOutcome::FetchLyrics { id, title, artist }) => {
                        app_state.set_lyrics_loading(id.clone());
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }

                        let thread_proxy = bg_proxy.clone();
                        std::thread::spawn(move || {
                            let res = ytmusic::fetch_lyrics(&id, &title, &artist);
                            let _ = thread_proxy.send_event(UserEvent::LyricsLoaded(id, res));
                        });
                    }
                    Ok(IpcOutcome::FetchRadio { req_id, req }) => {
                        let thread_proxy = bg_proxy.clone();
                        std::thread::spawn(move || {
                            let tracks = radio::build_radio_queue(&req);
                            let _ = thread_proxy.send_event(UserEvent::RadioLoaded { req_id, tracks });
                        });
                    }
                    Ok(IpcOutcome::RecordPlayEvent {
                        track,
                        source,
                        started_at,
                        listened_s,
                        duration_s,
                        end_reason,
                    }) => {
                        std::thread::spawn(move || {
                            if let Err(err) = db::record_play_event(
                                &track,
                                &source,
                                started_at,
                                listened_s,
                                duration_s,
                                &end_reason,
                            ) {
                                eprintln!("SQLite play_event error: {err}");
                            }
                        });
                    }
                    Ok(IpcOutcome::GenerateAiPlaylist { prompt, count }) => {
                        if !app_state.is_generating_ai {
                            app_state.set_ai_generating();
                            if let Ok(script) = ipc::build_state_script(&app_state) {
                                let _ = webview.evaluate_script(&script);
                            }

                            let ai_proxy = bg_proxy.clone();
                            std::thread::spawn(move || {
                                let res = ai::generate_playlist(&prompt, count);
                                let _ = ai_proxy.send_event(UserEvent::AiPlaylistGenerated(res));
                            });
                        }
                    }
                    Ok(IpcOutcome::OpenAiPlaylist(id)) => {
                        app_state.open_ai_playlist(&id);
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }
                    }
                    Ok(IpcOutcome::DeleteAiPlaylist(id)) => {
                        app_state.delete_ai_playlist(&id);
                        ai::save_ai_playlists(&app_state.ai_playlists);
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }
                    }
                    Ok(IpcOutcome::PrefetchTrack(id)) => {
                        if !id.is_empty() {
                            std::thread::spawn(move || {
                                ytmusic::prefetch_stream_url(&id);
                            });
                        }
                    }
                    Ok(IpcOutcome::ClearAudioCache) => {
                        std::thread::spawn(ytmusic::clear_audio_cache);
                    }
                    Ok(IpcOutcome::CheckUpdates { include_beta }) => {
                        if !app_state.is_checking_update {
                            app_state.set_update_checking();
                            if let Ok(script) = ipc::build_state_script(&app_state) {
                                let _ = webview.evaluate_script(&script);
                            }
                            let thread_proxy = bg_proxy.clone();
                            std::thread::spawn(move || {
                                let res = updater::check_for_updates(include_beta);
                                let _ = thread_proxy.send_event(UserEvent::UpdateChecked(res));
                            });
                        }
                    }
                    Ok(IpcOutcome::InstallUpdate) => {
                        if !app_state.is_installing_update
                            && let Some(info) = app_state.update_info.clone()
                        {
                            app_state.set_update_installing();
                            if let Ok(script) = ipc::build_state_script(&app_state) {
                                let _ = webview.evaluate_script(&script);
                            }
                            let thread_proxy = bg_proxy.clone();
                            std::thread::spawn(move || {
                                let res = updater::download_and_install_update(&info);
                                let _ = thread_proxy.send_event(UserEvent::UpdateInstallDone(res));
                            });
                        }
                    }
                    Ok(IpcOutcome::OpenExternalUrl(url)) => {
                        let _ = updater::open_external_url(&url);
                    }
                    Ok(IpcOutcome::SaveYtPrefs {
                        share_yt_history,
                        yt_premium_audio,
                    }) => {
                        if let Ok(mut cfg) = integrations_cfg.lock() {
                            cfg.share_yt_history = share_yt_history;
                            cfg.yt_premium_audio = yt_premium_audio;
                            let _ = integrations::save_config(&cfg);
                            ytmusic::set_yt_audio_prefs(share_yt_history, yt_premium_audio);
                            app_state.set_integrations(cfg.to_public(discord_rpc.is_connected()));
                        }
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }
                    }
                    Ok(IpcOutcome::TestNavidrome {
                        server_url,
                        username,
                        password_or_key,
                    }) => {
                        let effective_secret = if password_or_key.is_empty() {
                            integrations_cfg
                                .lock()
                                .map(|g| g.navidrome.password_or_key.clone())
                                .unwrap_or_default()
                        } else {
                            password_or_key
                        };
                        let probe = NavidromeConfig {
                            enabled: true,
                            server_url,
                            username,
                            password_or_key: effective_secret,
                            stream_format: String::from("raw"),
                        };
                        app_state.set_navidrome_testing();
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }
                        let thread_proxy = bg_proxy.clone();
                        std::thread::spawn(move || {
                            let res = navidrome::ping(&probe);
                            let _ = thread_proxy.send_event(UserEvent::NavidromeTested(res));
                        });
                    }
                    Ok(IpcOutcome::SaveNavidromeConfig {
                        server_url,
                        username,
                        password_or_key,
                        stream_format,
                    }) => {
                        let nd_snapshot = if let Ok(mut cfg) = integrations_cfg.lock() {
                            cfg.navidrome.server_url = navidrome::normalize_server_url(&server_url);
                            cfg.navidrome.username = username.trim().to_string();
                            if !password_or_key.is_empty() {
                                cfg.navidrome.password_or_key = password_or_key;
                            }
                            cfg.navidrome.stream_format = match stream_format.as_str() {
                                "mp3" | "opus" => stream_format,
                                _ => String::from("raw"),
                            };
                            cfg.navidrome.enabled = !cfg.navidrome.server_url.is_empty()
                                && !cfg.navidrome.password_or_key.is_empty();
                            let _ = integrations::save_config(&cfg);
                            app_state.set_integrations(cfg.to_public(discord_rpc.is_connected()));
                            Some(cfg.navidrome.clone())
                        } else {
                            None
                        };
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }
                        if let Some(nd_cfg) = nd_snapshot.filter(|c| c.is_configured()) {
                            let thread_proxy = bg_proxy.clone();
                            std::thread::spawn(move || {
                                let res = navidrome::fetch_home(&nd_cfg);
                                let _ = thread_proxy.send_event(UserEvent::NavidromeHomeLoaded(res));
                            });
                        }
                    }
                    Ok(IpcOutcome::DisconnectNavidrome) => {
                        if let Ok(mut cfg) = integrations_cfg.lock() {
                            cfg.navidrome = NavidromeConfig::default();
                            let _ = integrations::save_config(&cfg);
                            app_state.clear_navidrome_data();
                            app_state.set_integrations(cfg.to_public(discord_rpc.is_connected()));
                        }
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }
                    }
                    Ok(IpcOutcome::LoadNavidromeHome) => {
                        let nd_cfg = integrations_cfg
                            .lock()
                            .map(|g| g.navidrome.clone())
                            .unwrap_or_default();
                        if nd_cfg.is_configured() {
                            app_state.set_navidrome_home_loading();
                            if let Ok(script) = ipc::build_state_script(&app_state) {
                                let _ = webview.evaluate_script(&script);
                            }
                            let thread_proxy = bg_proxy.clone();
                            std::thread::spawn(move || {
                                let res = navidrome::fetch_home(&nd_cfg);
                                let _ = thread_proxy.send_event(UserEvent::NavidromeHomeLoaded(res));
                            });
                        }
                    }
                    Ok(IpcOutcome::LoadNavidromeCollection { id, title }) => {
                        let nd_cfg = integrations_cfg
                            .lock()
                            .map(|g| g.navidrome.clone())
                            .unwrap_or_default();
                        app_state.set_navidrome_collection_loading(title);
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }
                        let thread_proxy = bg_proxy.clone();
                        std::thread::spawn(move || {
                            let res = navidrome::fetch_collection(&nd_cfg, &id);
                            let _ =
                                thread_proxy.send_event(UserEvent::NavidromeCollectionLoaded(res));
                        });
                    }
                    Ok(IpcOutcome::SearchNavidrome(query)) => {
                        let nd_cfg = integrations_cfg
                            .lock()
                            .map(|g| g.navidrome.clone())
                            .unwrap_or_default();
                        app_state.set_navidrome_search_loading(query.clone());
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }
                        let thread_proxy = bg_proxy.clone();
                        std::thread::spawn(move || {
                            let res = navidrome::search(&nd_cfg, &query);
                            let _ = thread_proxy.send_event(UserEvent::NavidromeSearchLoaded(res));
                        });
                    }
                    Ok(IpcOutcome::SaveDiscordConfig {
                        enabled,
                        custom_app_id,
                    }) => {
                        if let Ok(mut cfg) = integrations_cfg.lock() {
                            cfg.discord.enabled = enabled;
                            cfg.discord.custom_app_id = custom_app_id.trim().to_string();
                            let _ = integrations::save_config(&cfg);
                            discord_rpc.reconfigure(enabled, cfg.discord.custom_app_id.clone());
                            app_state.set_integrations(cfg.to_public(discord_rpc.is_connected()));
                        }
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }
                    }
                    Ok(IpcOutcome::UpdateNowPlaying {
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
                    }) => {
                        tray_now_playing = serde_json::json!({
                            "id": id,
                            "title": title,
                            "artist": artist,
                            "cover_url": cover_url,
                            "is_playing": is_playing,
                            "liked": liked
                        });
                        if let Some((_, ref twv)) = tray_popup {
                            let script = format!(
                                "window.updateTrayState && window.updateTrayState({});",
                                tray_now_playing
                            );
                            let _ = twv.evaluate_script(&script);
                        }
                        if let Some(ref tray) = tray_ctrl {
                            tray.update_now_playing(&title, &artist);
                        }
                        discord_rpc.update(NowPlayingPresence {
                            title,
                            artist,
                            album,
                            cover_url,
                            duration_s,
                            position_s,
                            is_playing,
                        });
                        if track_started && !id.is_empty() && !id.starts_with("nd:") {
                            std::thread::spawn(move || {
                                ytmusic::report_playback_history(&id);
                            });
                        }
                    }
                    Ok(IpcOutcome::ToggleLike { id, liked }) => {
                        std::thread::spawn(move || {
                            let _ = db::set_track_feedback(&id, if liked { 1 } else { 0 });
                            ytmusic::set_track_like(&id, liked);
                        });
                    }
                    Ok(IpcOutcome::OpenLoginWindow) => {
                        if let Some((ref lw, _, silent)) = login_window {
                            if silent {
                                login_window = None;
                            } else {
                                lw.set_focus();
                            }
                        }
                        if login_window.is_none()
                            && let Ok(lw) = WindowBuilder::new()
                            .with_title("Sign in — YouTube Music")
                            .with_window_icon(load_window_icon())
                            .with_inner_size(LogicalSize::new(500.0, 660.0))
                            .build(target)
                        {
                            let login_proxy = bg_proxy.clone();
                            let login_builder = WebViewBuilder::new()
                                .with_url(
                                    "https://accounts.google.com/ServiceLogin?service=youtube&continue=https://music.youtube.com/",
                                )
                                .with_on_page_load_handler(move |load_event, url| {
                                    if matches!(load_event, PageLoadEvent::Finished)
                                        && url.starts_with("https://music.youtube.com")
                                    {
                                        let _ = login_proxy.send_event(UserEvent::CheckLoginCookies);
                                    }
                                });
                            if let Ok(lwv) = build_webview_for_window(login_builder, &lw) {
                                login_window = Some((lw, lwv, false));
                            }
                        }
                    }
                    Ok(IpcOutcome::SignOut) => {
                        ytmusic::clear_cookies_file();
                        ytmusic::clear_state_cache();
                        app_state.sync_cookies_status(
                            false,
                            ytmusic::app_config_dir().to_string_lossy().to_string(),
                        );
                        app_state.set_tracks_loading();
                        if let Ok(script) = ipc::build_state_script(&app_state) {
                            let _ = webview.evaluate_script(&script);
                        }
                        let home_proxy = bg_proxy.clone();
                        std::thread::spawn(move || {
                            let res = ytmusic::fetch_home_data();
                            let _ = home_proxy.send_event(UserEvent::TracksLoaded(res));
                        });
                    }
                    Ok(IpcOutcome::DragWindow) => {
                        let _ = window.drag_window();
                    }
                    Ok(IpcOutcome::MinimizeWindow) => {
                        window.set_minimized(true);
                    }
                    Ok(IpcOutcome::ToggleMaximizeWindow) => {
                        if !mini_mode {
                            window.set_maximized(!window.is_maximized());
                        }
                    }
                    Ok(IpcOutcome::SetMiniPlayer {
                        enabled,
                        pinned,
                        style,
                    }) => {
                        let (target_w, target_h, min_w, min_h) = if style == "cover" {
                            (MINI_COVER_W, MINI_COVER_H, MINI_COVER_MIN_W, MINI_COVER_MIN_H)
                        } else {
                            (MINI_W, MINI_H, MINI_MIN_W, MINI_MIN_H)
                        };

                        if enabled && !mini_mode {
                            mini_mode = true;
                            let was_maximized = window.is_maximized();
                            if was_maximized {
                                window.set_maximized(false);
                            }
                            saved_geometry = Some(SavedWindowGeometry {
                                size: window.inner_size(),
                                position: window.outer_position().ok(),
                                maximized: was_maximized,
                            });

                            window.set_min_inner_size(Some(LogicalSize::new(min_w, min_h)));
                            window.set_inner_size(LogicalSize::new(target_w, target_h));

                            if let Some(monitor) = window.current_monitor() {
                                let scale = window.scale_factor();
                                let mp = monitor.position();
                                let ms = monitor.size();
                                let w = (target_w * scale).round() as i32;
                                let h = (target_h * scale).round() as i32;
                                let margin = (24.0 * scale).round() as i32;
                                let taskbar = (56.0 * scale).round() as i32;
                                window.set_outer_position(PhysicalPosition::new(
                                    mp.x + ms.width as i32 - w - margin,
                                    mp.y + ms.height as i32 - h - margin - taskbar,
                                ));
                            }
                            window.set_always_on_top(pinned);
                        } else if enabled && mini_mode {
                            let old_size = window.inner_size();
                            let old_pos = window.outer_position().ok();
                            let scale = window.scale_factor();
                            let new_w = (target_w * scale).round() as i32;
                            let new_h = (target_h * scale).round() as i32;

                            window.set_min_inner_size(Some(LogicalSize::new(min_w, min_h)));
                            window.set_inner_size(LogicalSize::new(target_w, target_h));

                            if let Some(pos) = old_pos {
                                let dx = old_size.width as i32 - new_w;
                                let dy = old_size.height as i32 - new_h;
                                let mut nx = pos.x + dx;
                                let mut ny = pos.y + dy;
                                if let Some(monitor) = window.current_monitor() {
                                    let mp = monitor.position();
                                    let ms = monitor.size();
                                    nx = nx.clamp(mp.x, mp.x + ms.width as i32 - new_w);
                                    ny = ny.clamp(mp.y, mp.y + ms.height as i32 - new_h);
                                }
                                window.set_outer_position(PhysicalPosition::new(nx, ny));
                            }
                            window.set_always_on_top(pinned);
                        } else if !enabled && mini_mode {
                            mini_mode = false;
                            window.set_always_on_top(false);
                            window.set_min_inner_size(Some(LogicalSize::new(820.0, 540.0)));
                            if let Some(saved) = saved_geometry.take() {
                                window.set_inner_size(saved.size);
                                if let Some(pos) = saved.position {
                                    window.set_outer_position(pos);
                                }
                                if saved.maximized {
                                    window.set_maximized(true);
                                }
                            }
                        }
                    }
                    Ok(IpcOutcome::SetAlwaysOnTop(pinned)) => {
                        if mini_mode {
                            window.set_always_on_top(pinned);
                        }
                    }
                    Ok(IpcOutcome::UpdatePlaybackState(is_playing)) => {
                        if let Some(ref tb) = taskbar_ctrl {
                            tb.set_playing(is_playing);
                        }
                    }
                    Ok(IpcOutcome::CloseWindow) => {
                        if tray_ctrl.is_some() {
                            window.set_visible(false);
                        } else {
                            *control_flow = ControlFlow::Exit;
                        }
                    }
                    Err(err) => {
                        eprintln!("IPC error: {err}");
                    }
                }
            }
            _ => {}
        }
    });
}
