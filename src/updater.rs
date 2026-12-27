use std::cmp::Ordering;
use std::fs::{self, File};
use std::io::Write;
use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use serde_json::Value;

const RELEASES_API_URL: &str =
    "https://api.github.com/repos/christianyoga13/resonance/releases?per_page=15";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub tag_name: String,
    pub is_prerelease: bool,
    pub notes: String,
    pub release_url: String,
    pub asset_name: String,
    pub asset_url: String,
    pub update_available: bool,
}

#[derive(Debug, Clone)]
pub enum UpdateInstallOutcome {
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    LaunchedInstaller,
    Downloaded { path: String },
    OpenedReleasePage,
}

pub fn current_version() -> &'static str {
    option_env!("RESONANCE_VERSION").unwrap_or(env!("CARGO_PKG_VERSION"))
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ParsedVersion {
    major: u64,
    minor: u64,
    patch: u64,
    pre: Option<(String, u64)>,
}

fn parse_version(raw: &str) -> Option<ParsedVersion> {
    let trimmed = raw.trim().trim_start_matches(['v', 'V']);
    let (core, pre_raw) = match trimmed.split_once('-') {
        Some((c, p)) => (c, Some(p)),
        None => (trimmed, None),
    };
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
    let patch = parts.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);

    let pre = pre_raw.map(|p| {
        let lower = p.to_ascii_lowercase();
        let mut num_start = lower.len();
        for (idx, ch) in lower.char_indices().rev() {
            if ch.is_ascii_digit() {
                num_start = idx;
            } else {
                break;
            }
        }
        let label = lower[..num_start].trim_end_matches(['.', '-', '_']).to_string();
        let num = lower[num_start..].parse::<u64>().unwrap_or(0);
        (label, num)
    });

    Some(ParsedVersion {
        major,
        minor,
        patch,
        pre,
    })
}

fn compare_versions(a: &ParsedVersion, b: &ParsedVersion) -> Ordering {
    match (a.major, a.minor, a.patch).cmp(&(b.major, b.minor, b.patch)) {
        Ordering::Equal => match (&a.pre, &b.pre) {
            (None, None) => Ordering::Equal,
            (None, Some(_)) => Ordering::Greater,
            (Some(_), None) => Ordering::Less,
            (Some((la, na)), Some((lb, nb))) => la.cmp(lb).then_with(|| na.cmp(nb)),
        },
        other => other,
    }
}

pub fn is_newer_version(latest: &str, current: &str) -> bool {
    match (parse_version(latest), parse_version(current)) {
        (Some(l), Some(c)) => compare_versions(&l, &c) == Ordering::Greater,
        _ => false,
    }
}

fn pick_platform_asset(assets: &[Value]) -> (String, String) {
    let candidates: Vec<(String, String)> = assets
        .iter()
        .filter_map(|a| {
            let name = a.get("name").and_then(Value::as_str)?.to_string();
            let url = a
                .get("browser_download_url")
                .and_then(Value::as_str)?
                .to_string();
            Some((name, url))
        })
        .collect();

    #[cfg(target_os = "windows")]
    {
        if let Some(found) = candidates
            .iter()
            .find(|(n, _)| n.to_ascii_lowercase().ends_with(".exe"))
        {
            return found.clone();
        }
        if let Some(found) = candidates
            .iter()
            .find(|(n, _)| n.to_ascii_lowercase().contains("windows") && n.ends_with(".zip"))
        {
            return found.clone();
        }
    }

    #[cfg(target_os = "linux")]
    {
        if let Some(found) = candidates
            .iter()
            .find(|(n, _)| n.to_ascii_lowercase().ends_with(".deb"))
        {
            return found.clone();
        }
        if let Some(found) = candidates
            .iter()
            .find(|(n, _)| n.to_ascii_lowercase().contains("linux") && n.ends_with(".tar.gz"))
        {
            return found.clone();
        }
    }

    (String::new(), String::new())
}

fn summarize_release_notes(raw: &str) -> String {
    let lines: Vec<&str> = raw
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .take(6)
        .collect();
    let joined = lines.join("\n");
    if joined.len() > 420 {
        format!("{}...", &joined[..420])
    } else {
        joined
    }
}

pub fn check_for_updates(include_beta: bool) -> Result<UpdateInfo, String> {
    let client = Client::builder()
        .timeout(Duration::from_secs(12))
        .user_agent("Resonance-Desktop-Updater")
        .build()
        .map_err(|err| format!("Gagal membuat HTTP client: {err}"))?;

    let res = client
        .get(RELEASES_API_URL)
        .header("Accept", "application/vnd.github+json")
        .send()
        .map_err(|err| format!("Gagal menghubungi GitHub Releases: {err}"))?;

    if !res.status().is_success() {
        return Err(format!("GitHub API error (HTTP {})", res.status()));
    }

    let releases = res
        .json::<Vec<Value>>()
        .map_err(|err| format!("Gagal membaca daftar release: {err}"))?;

    let current = current_version().to_string();
    let mut best: Option<(ParsedVersion, UpdateInfo)> = None;

    for rel in releases {
        if rel.get("draft").and_then(Value::as_bool).unwrap_or(false) {
            continue;
        }
        let is_prerelease = rel
            .get("prerelease")
            .and_then(Value::as_bool)
            .unwrap_or(false);
        if is_prerelease && !include_beta {
            continue;
        }

        let Some(tag_name) = rel.get("tag_name").and_then(Value::as_str) else {
            continue;
        };
        let Some(parsed) = parse_version(tag_name) else {
            continue;
        };

        let is_better = match &best {
            None => true,
            Some((best_ver, _)) => compare_versions(&parsed, best_ver) == Ordering::Greater,
        };
        if !is_better {
            continue;
        }

        let latest_version = tag_name.trim_start_matches(['v', 'V']).to_string();
        let release_url = rel
            .get("html_url")
            .and_then(Value::as_str)
            .unwrap_or("https://github.com/christianyoga13/resonance/releases")
            .to_string();
        let notes = summarize_release_notes(rel.get("body").and_then(Value::as_str).unwrap_or(""));
        let assets = rel
            .get("assets")
            .and_then(Value::as_array)
            .map(Vec::as_slice)
            .unwrap_or(&[]);
        let (asset_name, asset_url) = pick_platform_asset(assets);
        let update_available = is_newer_version(&latest_version, &current);

        best = Some((
            parsed,
            UpdateInfo {
                current_version: current.clone(),
                latest_version,
                tag_name: tag_name.to_string(),
                is_prerelease,
                notes,
                release_url,
                asset_name,
                asset_url,
                update_available,
            },
        ));
    }

    match best {
        Some((_, info)) => Ok(info),
        None => Ok(UpdateInfo {
            current_version: current.clone(),
            latest_version: current,
            tag_name: String::new(),
            is_prerelease: false,
            notes: String::new(),
            release_url: String::from("https://github.com/christianyoga13/resonance/releases"),
            asset_name: String::new(),
            asset_url: String::new(),
            update_available: false,
        }),
    }
}

pub fn open_external_url(url: &str) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("URL tidak valid".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .args(["/C", "start", "", url])
            .spawn()
            .map_err(|err| format!("Gagal membuka browser: {err}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(url)
            .spawn()
            .map_err(|err| format!("Gagal membuka browser: {err}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(url)
            .spawn()
            .map_err(|err| format!("Gagal membuka browser: {err}"))?;
    }
    Ok(())
}

fn download_dir() -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        std::env::temp_dir()
    }
    #[cfg(not(target_os = "windows"))]
    {
        if let Ok(home) = std::env::var("HOME") {
            let dl = PathBuf::from(home).join("Downloads");
            if dl.is_dir() {
                return dl;
            }
        }
        std::env::temp_dir()
    }
}

pub fn download_and_install_update(info: &UpdateInfo) -> Result<UpdateInstallOutcome, String> {
    if info.asset_url.is_empty() || info.asset_name.is_empty() {
        open_external_url(&info.release_url)?;
        return Ok(UpdateInstallOutcome::OpenedReleasePage);
    }

    let client = Client::builder()
        .timeout(Duration::from_secs(180))
        .user_agent("Resonance-Desktop-Updater")
        .build()
        .map_err(|err| format!("Gagal membuat HTTP client: {err}"))?;

    let res = client
        .get(&info.asset_url)
        .send()
        .map_err(|err| format!("Gagal mengunduh update: {err}"))?;

    if !res.status().is_success() {
        return Err(format!("Gagal mengunduh file update (HTTP {})", res.status()));
    }

    let bytes = res
        .bytes()
        .map_err(|err| format!("Gagal membaca file update: {err}"))?;

    let dir = download_dir();
    let _ = fs::create_dir_all(&dir);
    let safe_name = info
        .asset_name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
        .collect::<String>();
    let target_path = dir.join(if safe_name.is_empty() {
        String::from("resonance-update.bin")
    } else {
        safe_name
    });

    let mut file =
        File::create(&target_path).map_err(|err| format!("Gagal menyimpan file update: {err}"))?;
    file.write_all(&bytes)
        .map_err(|err| format!("Gagal menulis file update: {err}"))?;
    drop(file);

    #[cfg(target_os = "windows")]
    if target_path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("exe"))
    {
        let installed_exe = std::env::var("LOCALAPPDATA")
            .map(|la| {
                PathBuf::from(la)
                    .join("Programs")
                    .join("Resonance")
                    .join("resonance.exe")
            })
            .ok()
            .filter(|p| p.exists())
            .or_else(|| std::env::current_exe().ok())
            .unwrap_or_else(|| PathBuf::from("resonance.exe"));

        let helper_script = dir.join("resonance-apply-update.cmd");
        let script_body = format!(
            "@echo off\r\n\
             ping -n 2 127.0.0.1 >nul\r\n\
             \"{}\" /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP- /CLOSEAPPLICATIONS\r\n\
             if exist \"{}\" start \"\" \"{}\"\r\n\
             del /f /q \"{}\" >nul 2>&1\r\n\
             del /f /q \"%~f0\" >nul 2>&1\r\n",
            target_path.display(),
            installed_exe.display(),
            installed_exe.display(),
            target_path.display(),
        );

        fs::write(&helper_script, script_body)
            .map_err(|err| format!("Gagal menyiapkan skrip update: {err}"))?;

        Command::new("cmd")
            .args(["/C", &helper_script.to_string_lossy()])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|err| format!("Gagal menjalankan update otomatis: {err}"))?;

        return Ok(UpdateInstallOutcome::LaunchedInstaller);
    }

    Ok(UpdateInstallOutcome::Downloaded {
        path: target_path.to_string_lossy().to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn semver_compares_betas_and_stable() {
        assert!(is_newer_version("0.1.0-beta.4", "0.1.0-beta.3"));
        assert!(!is_newer_version("0.1.0-beta.3", "0.1.0-beta.3"));
        assert!(is_newer_version("0.1.0", "0.1.0-beta.3"));
        assert!(!is_newer_version("0.1.0-beta.3", "0.1.0"));
        assert!(is_newer_version("0.2.0-beta.1", "0.1.0"));
        assert!(is_newer_version("v0.1.1", "0.1.0"));
    }
}
