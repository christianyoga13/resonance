<div align="center">
  <img src="ui/resonance.png" alt="Resonance" width="110" />

  # Resonance

  **Desktop music player ringan untuk Windows — dibangun dengan Rust (`tao` + `wry`) tanpa Electron maupun Tauri.**

  [![Release](https://img.shields.io/github/v/release/christianyoga13/resonance?include_prereleases&label=release&color=06b6d4)](https://github.com/christianyoga13/resonance/releases)
  [![Downloads](https://img.shields.io/github/downloads/christianyoga13/resonance/total?color=818cf8)](https://github.com/christianyoga13/resonance/releases)
  [![Build Windows](https://img.shields.io/github/actions/workflow/status/christianyoga13/resonance/release.yml?label=windows%20build&color=22c55e)](https://github.com/christianyoga13/resonance/actions)
  [![Rust](https://img.shields.io/badge/Rust-2024%20Edition-f97316?logo=rust&logoColor=white)](Cargo.toml)

  **[Download untuk Windows](https://github.com/christianyoga13/resonance/releases)** · [Laporkan Bug](https://github.com/christianyoga13/resonance/issues)
</div>

---

## Download & Instalasi (Windows)

Unduh versi terbaru di halaman **[GitHub Releases](https://github.com/christianyoga13/resonance/releases)**:

| Paket | File | Keterangan |
| :--- | :--- | :--- |
| **Windows Installer** *(Disarankan)* | `Resonance-Setup-vX.Y.Z.exe` | Tinggal **Next → Install → Launch**. Otomatis membuat shortcut Start Menu & Desktop tanpa butuh hak Administrator. |
| **Portable ZIP** | `Resonance-vX.Y.Z-windows-x64.zip` | Ekstrak lalu langsung jalankan `resonance.exe` tanpa instalasi. |
| **Checksum** | `SHA256SUMS.txt` | Hash SHA-256 untuk verifikasi integritas file unduhan. |

> Kedua paket sudah membundel **`yt-dlp.exe`** di samping `resonance.exe` (~2,6 MB binary Rust murni) sebagai fallback audio, sehingga bisa langsung digunakan tanpa install dependency tambahan.

---

## Fitur Utama

- **Ringan & Native:** Menggunakan **`tao`** (native Win32 window & event loop) dan **`wry`** (Microsoft Edge WebView2 bawaan Windows) — ukuran binary `resonance.exe` hanya **~2,6 MB** dengan penggunaan CPU ~0% saat idle.
- **Borderless Custom UI:** Title bar custom (drag dari header/sidebar, double-click maximize, tombol minimize/maximize/close) dan floating rounded glass player bar.
- **Katalog YouTube Music (InnerTube):**
  - **Home:** Rekomendasi pribadi (*Listen Again* / *Quick Picks*) saat login, atau chart **Top 100 Songs Global** saat mode Guest.
  - **Discover:** Pencarian lagu real-time dengan debounce.
  - **New Releases:** Rilis terbaru dari YouTube Music.
- **Instant Startup & Skeleton UI:** Menyimpan cache lokal (`state_cache.json`) dengan pola *stale-while-revalidate* serta shimmer skeleton loader saat memuat data baru.
- **Hybrid Audio Engine 2-Tingkat:**
  - **Jalur Cepat (~1,5 detik):** Pure Rust direct InnerTube `/player` (`IOS` → `ANDROID_VR` → `VISIONOS`) dengan chunked `Range` streaming `256 KB`.
  - **Jalur Fallback:** `yt-dlp` lokal ke cache sementara (`%TEMP%\resonance-audio`, auto-pruning maks 40 file terbaru).
- **Sign in YouTube Music (Opsional):** Jendela login Google bawaan yang menutup otomatis setelah selesai — menyinkronkan nama & foto profil Google, rekomendasi Home pribadi, dan daftar Playlist YouTube Music di sidebar.
- **Gemini AI Playlist Generator:** Klik ikon bintang **Gemini** di pojok kanan atas untuk membuat playlist/queue otomatis berdasarkan mood atau aktivitas *(memerlukan `GEMINI_API_KEY`)*.

---

## Arsitektur Singkat

```mermaid
flowchart LR
    UI["WebView2 UI (ui/)\nHTML + CSS + Vanilla JS"]
    IPC["IPC Dua Arah\nwindow.ipc.postMessage\n↔ evaluate_script"]
    Main["src/main.rs\nTao Event Loop + Async Protocol /stream"]
    YTM["src/ytmusic.rs\nInnerTube + SAPISIDHASH\n+ Hybrid Audio Engine"]
    AI["src/ai.rs\nGemini API Playlist Generator"]

    UI <--> IPC
    IPC <--> Main
    Main --> YTM
    Main --> AI
    UI -- "<audio src='/stream/{id}'>" --> Main
```

### Struktur Proyek

```text
resonance/
├── .github/workflows/
│   └── release.yml          # CI/CD otomatis: build Windows ZIP + Inno Setup EXE
├── installer/
│   └── resonance.iss        # Script Inno Setup 6 untuk Resonance-Setup.exe
├── src/
│   ├── main.rs              # Window tao, WebView wry, event loop, custom protocol, dev live-reload
│   ├── state.rs             # AppState & snapshot cache
│   ├── ipc.rs               # Kontrak command JSON JS ↔ Rust
│   ├── ytmusic.rs           # Klien YouTube Music InnerTube, SAPISIDHASH, & hybrid audio stream
│   └── ai.rs                # Integrasi Gemini API untuk AI Playlist Generator
├── ui/
│   ├── index.html           # Shell utama (sidebar, custom titlebar, floating player bar)
│   ├── styles.css           # Styling dark theme, glass player bar, & shimmer skeleton
│   ├── app.js               # Router halaman, IPC handler, akun, & sidebar playlists
│   ├── player.js            # Queue, play/pause/prev/next, seek bar, volume, prefetch
│   ├── resonance.png / .ico # Logo & icon aplikasi Windows
│   └── pages/
│       ├── home.js          # Carousel 1 baris (3 slide) + Quick Picks
│       ├── discover.js      # Pencarian lagu real-time
│       ├── new-releases.js  # Grid rilis terbaru
│       └── ai-playlist.js   # Halaman Gemini AI Playlist Generator
├── build.rs                 # Menanamkan icon .ico ke resonance.exe di Windows
├── Cargo.toml               # Konfigurasi crate & [profile.release]
└── .env.example             # Template konfigurasi opsional (GEMINI_API_KEY)
```

---

## Development (Build dari Source)

### Prasyarat (Windows)
1. **Rust Toolchain MSVC** (`rustup`, `stable-x86_64-pc-windows-msvc`)
2. **Visual Studio C++ Build Tools** (*Desktop development with C++* + Windows 10/11 SDK)
3. **Microsoft Edge WebView2 Runtime** *(sudah terpasang bawaan di Windows 10/11)*
4. *(Opsional, untuk fallback audio saat dev)* `yt-dlp`: `winget install yt-dlp.yt-dlp`

### Menjalankan Secara Lokal

```powershell
# 1. Clone repository
git clone https://github.com/christianyoga13/resonance.git
cd resonance

# 2. (Opsional) Aktifkan fitur Gemini AI Playlist Generator
Copy-Item .env.example .env
# Edit .env lalu isi GEMINI_API_KEY dari https://aistudio.google.com/apikey

# 3. Jalankan mode development (otomatis live-reload saat file di folder ui/ disimpan)
cargo run

# 4. Build binary release teroptimasi (~2,6 MB)
cargo build --release
```

---

## Cara Membuat Release & Pre-release

Workflow [`.github/workflows/release.yml`](.github/workflows/release.yml) otomatis berjalan saat push tag `v*`:

- **Pre-release** *(tag mengandung `-`, mis. `-alpha`, `-beta`, `-rc`)*:
  ```powershell
  git tag v0.1.0-beta.2
  git push origin v0.1.0-beta.2
  ```
- **Stable Release** *(tag SemVer tanpa `-`)*:
  ```powershell
  git tag v0.1.0
  git push origin v0.1.0
  ```

---

## Disclaimer

Resonance adalah proyek belajar & klien pemutar musik pihak ketiga yang tidak berafiliasi dengan Google LLC maupun YouTube Music. Seluruh kredensial/sesi disimpan secara lokal di perangkat pengguna (`%APPDATA%\Resonance`). Gunakan secara bijak sesuai ketentuan layanan dan hukum yang berlaku.
