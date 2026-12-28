use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::ytmusic;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NavidromeConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub server_url: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password_or_key: String,
    #[serde(default = "default_stream_format")]
    pub stream_format: String,
}

fn default_stream_format() -> String {
    String::from("raw")
}

impl Default for NavidromeConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            server_url: String::new(),
            username: String::new(),
            password_or_key: String::new(),
            stream_format: default_stream_format(),
        }
    }
}

impl NavidromeConfig {
    pub fn is_configured(&self) -> bool {
        self.enabled
            && !self.server_url.trim().is_empty()
            && !self.username.trim().is_empty()
            && !self.password_or_key.is_empty()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscordConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub custom_app_id: String,
}

impl Default for DiscordConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            custom_app_id: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IntegrationsConfig {
    #[serde(default = "default_true")]
    pub share_yt_history: bool,
    #[serde(default)]
    pub yt_premium_audio: bool,
    #[serde(default)]
    pub navidrome: NavidromeConfig,
    #[serde(default)]
    pub discord: DiscordConfig,
}

fn default_true() -> bool {
    true
}

impl Default for IntegrationsConfig {
    fn default() -> Self {
        Self {
            share_yt_history: true,
            yt_premium_audio: false,
            navidrome: NavidromeConfig::default(),
            discord: DiscordConfig::default(),
        }
    }
}

/// Safe projection sent to the WebView (never exposes raw Navidrome password/API key).
#[derive(Debug, Clone, Default, Serialize)]
pub struct IntegrationsPublicState {
    pub share_yt_history: bool,
    pub yt_premium_audio: bool,
    pub navidrome_connected: bool,
    pub navidrome_server_url: String,
    pub navidrome_username: String,
    pub navidrome_has_secret: bool,
    pub navidrome_stream_format: String,
    pub discord_enabled: bool,
    pub discord_custom_app_id: String,
    pub discord_connected: bool,
}

impl IntegrationsConfig {
    pub fn to_public(&self, discord_connected: bool) -> IntegrationsPublicState {
        IntegrationsPublicState {
            share_yt_history: self.share_yt_history,
            yt_premium_audio: self.yt_premium_audio,
            navidrome_connected: self.navidrome.is_configured(),
            navidrome_server_url: self.navidrome.server_url.clone(),
            navidrome_username: self.navidrome.username.clone(),
            navidrome_has_secret: !self.navidrome.password_or_key.is_empty(),
            navidrome_stream_format: self.navidrome.stream_format.clone(),
            discord_enabled: self.discord.enabled,
            discord_custom_app_id: self.discord.custom_app_id.clone(),
            discord_connected,
        }
    }
}

fn config_path() -> PathBuf {
    ytmusic::app_config_dir().join("integrations.json")
}

pub fn load_config() -> IntegrationsConfig {
    let path = config_path();
    let Ok(raw) = fs::read_to_string(&path) else {
        return IntegrationsConfig::default();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

pub fn save_config(cfg: &IntegrationsConfig) -> Result<(), String> {
    let path = config_path();
    let json = serde_json::to_string_pretty(cfg)
        .map_err(|err| format!("Gagal serialize integrations config: {err}"))?;
    fs::write(&path, json).map_err(|err| format!("Gagal menyimpan integrations.json: {err}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&path, fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn public_projection_hides_raw_secret() {
        let mut cfg = IntegrationsConfig::default();
        cfg.navidrome.enabled = true;
        cfg.navidrome.server_url = "https://music.example.com".to_string();
        cfg.navidrome.username = "yogs".to_string();
        cfg.navidrome.password_or_key = "super-secret".to_string();

        let pub_state = cfg.to_public(true);
        assert!(pub_state.navidrome_connected);
        assert!(pub_state.navidrome_has_secret);
        assert!(pub_state.discord_connected);
        let serialized = serde_json::to_string(&pub_state).unwrap();
        assert!(!serialized.contains("super-secret"));
    }
}
