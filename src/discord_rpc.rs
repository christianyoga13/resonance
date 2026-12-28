use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc};
use std::time::{SystemTime, UNIX_EPOCH};

use discord_rich_presence::{activity, DiscordIpc, DiscordIpcClient};

const DEFAULT_DISCORD_APP_ID: &str = "1322164715356487740";

#[derive(Debug, Clone)]
pub struct NowPlayingPresence {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub cover_url: String,
    pub duration_s: f64,
    pub position_s: f64,
    pub is_playing: bool,
}

enum RpcCmd {
    Configure { enabled: bool, app_id: String },
    Update(NowPlayingPresence),
    Clear,
}

#[derive(Clone)]
pub struct DiscordRpcHandle {
    tx: mpsc::Sender<RpcCmd>,
    connected: Arc<AtomicBool>,
}

impl DiscordRpcHandle {
    pub fn spawn(initial_enabled: bool, initial_app_id: String) -> Self {
        let (tx, rx) = mpsc::channel::<RpcCmd>();
        let connected = Arc::new(AtomicBool::new(false));
        let connected_worker = Arc::clone(&connected);

        std::thread::spawn(move || {
            let mut enabled = initial_enabled;
            let mut app_id = resolve_app_id(&initial_app_id);
            let mut client: Option<DiscordIpcClient> = None;
            let mut last_track: Option<NowPlayingPresence> = None;

            let ensure_connected = |client: &mut Option<DiscordIpcClient>,
                                    app_id: &str,
                                    flag: &Arc<AtomicBool>|
             -> bool {
                if client.is_some() {
                    return true;
                }
                if let Ok(mut c) = DiscordIpcClient::new(app_id)
                    && c.connect().is_ok()
                {
                    *client = Some(c);
                    flag.store(true, Ordering::Relaxed);
                    return true;
                }
                flag.store(false, Ordering::Relaxed);
                false
            };

            let disconnect =
                |client: &mut Option<DiscordIpcClient>, flag: &Arc<AtomicBool>| {
                    if let Some(mut c) = client.take() {
                        let _ = c.clear_activity();
                        let _ = c.close();
                    }
                    flag.store(false, Ordering::Relaxed);
                };

            let push_activity = |client: &mut Option<DiscordIpcClient>,
                                 app_id: &str,
                                 flag: &Arc<AtomicBool>,
                                 track: &NowPlayingPresence| {
                if !track.is_playing {
                    if let Some(c) = client.as_mut() {
                        let _ = c.clear_activity();
                    }
                    return;
                }
                if !ensure_connected(client, app_id, flag) {
                    return;
                }
                let Some(c) = client.as_mut() else {
                    return;
                };

                let details = if track.title.is_empty() {
                    "Listening to Resonance"
                } else {
                    track.title.as_str()
                };
                let state = if track.artist.is_empty() {
                    "Resonance"
                } else {
                    track.artist.as_str()
                };

                let mut act = activity::Activity::new()
                    .activity_type(activity::ActivityType::Listening)
                    .details(details)
                    .state(state);

                let large_img = if track.cover_url.starts_with("https://") {
                    track.cover_url.as_str()
                } else {
                    "resonance"
                };
                let large_text = if track.album.is_empty() {
                    "Resonance"
                } else {
                    track.album.as_str()
                };
                act = act.assets(
                    activity::Assets::new()
                        .large_image(large_img)
                        .large_text(large_text),
                );

                if track.duration_s > 1.0 {
                    let now = SystemTime::now()
                        .duration_since(UNIX_EPOCH)
                        .map(|d| d.as_secs() as i64)
                        .unwrap_or(0);
                    let start = (now - track.position_s.max(0.0) as i64).max(0);
                    let end = start + track.duration_s as i64;
                    act = act.timestamps(activity::Timestamps::new().start(start).end(end));
                }

                if c.set_activity(act).is_err() {
                    *client = None;
                    flag.store(false, Ordering::Relaxed);
                }
            };

            if enabled {
                let _ = ensure_connected(&mut client, &app_id, &connected_worker);
            }

            while let Ok(cmd) = rx.recv() {
                match cmd {
                    RpcCmd::Configure {
                        enabled: next_en,
                        app_id: next_id,
                    } => {
                        let resolved = resolve_app_id(&next_id);
                        let id_changed = resolved != app_id;
                        enabled = next_en;
                        app_id = resolved;

                        if !enabled {
                            disconnect(&mut client, &connected_worker);
                        } else {
                            if id_changed {
                                disconnect(&mut client, &connected_worker);
                            }
                            if let Some(ref tr) = last_track {
                                push_activity(&mut client, &app_id, &connected_worker, tr);
                            } else {
                                let _ = ensure_connected(&mut client, &app_id, &connected_worker);
                            }
                        }
                    }
                    RpcCmd::Update(track) => {
                        last_track = Some(track.clone());
                        if enabled {
                            push_activity(&mut client, &app_id, &connected_worker, &track);
                        }
                    }
                    RpcCmd::Clear => {
                        last_track = None;
                        if let Some(c) = client.as_mut() {
                            let _ = c.clear_activity();
                        }
                    }
                }
            }

            disconnect(&mut client, &connected_worker);
        });

        Self { tx, connected }
    }

    pub fn is_connected(&self) -> bool {
        self.connected.load(Ordering::Relaxed)
    }

    pub fn reconfigure(&self, enabled: bool, app_id: String) {
        let _ = self.tx.send(RpcCmd::Configure { enabled, app_id });
    }

    pub fn update(&self, presence: NowPlayingPresence) {
        let _ = self.tx.send(RpcCmd::Update(presence));
    }

    #[allow(dead_code)]
    pub fn clear(&self) {
        let _ = self.tx.send(RpcCmd::Clear);
    }
}

fn resolve_app_id(custom: &str) -> String {
    let trimmed = custom.trim();
    if trimmed.is_empty() {
        DEFAULT_DISCORD_APP_ID.to_string()
    } else {
        trimmed.to_string()
    }
}
