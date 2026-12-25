# Resonance

Desktop music player ringan untuk Windows yang dibangun dengan **Rust (`tao` + `wry`)** tanpa Electron / Tauri.

[![Latest Release](https://img.shields.io/github/v/release/christianyoga13/resonance?include_prereleases&label=release&color=06b6d4)](https://github.com/christianyoga13/resonance/releases)

## Download (Windows)

Unduh versi terbaru di halaman **[GitHub Releases](https://github.com/christianyoga13/resonance/releases)**:
- **Installer (`Resonance-Setup-vX.Y.Z.exe`)** — tinggal Next → Install → Launch (tidak butuh hak Administrator).
- **Portable (`Resonance-vX.Y.Z-windows-x64.zip`)** — ekstrak dan langsung jalankan `resonance.exe`.

Keduanya sudah membundel `yt-dlp.exe` untuk fallback pemutaran audio sehingga langsung siap pakai.

## Fitur Utama
- **Ringan & Native:** Rust + `tao` + `wry` (WebView2 bawaan Windows), jendela borderless dengan custom title bar.
- **YouTube Music InnerTube:** Home, Discover Search, New Releases, dan pemutaran audio cepat (Pure Rust direct stream + fallback `yt-dlp` lokal).
- **Sign in YouTube Music (Opsional):** sinkronisasi nama & foto profil Google, rekomendasi Home pribadi, dan daftar Playlist pribadimu.
- **Gemini AI Playlist Generator:** klik ikon bintang **Gemini** di pojok kanan atas untuk membuat playlist otomatis berdasarkan mood/aktivitas *(opsional, isi `GEMINI_API_KEY` di `.env`)*.

## Development (Build dari Source)

Prasyarat di Windows: Rust (`stable-x86_64-pc-windows-msvc`), Visual Studio C++ Build Tools, dan Microsoft Edge WebView2 Runtime.

```powershell
# Opsional: copy .env.example ke .env dan isi GEMINI_API_KEY untuk fitur AI Playlist
Copy-Item .env.example .env

# Jalankan mode dev (otomatis live-reload saat file di folder ui/ diubah)
cargo run

# Build binary release
cargo build --release
```

## Cara Membuat Release & Pre-release di GitHub

Workflow [`.github/workflows/release.yml`](.github/workflows/release.yml) berjalan otomatis saat push tag `v*`:

- **Pre-release (Alpha / Beta / RC):** tag mengandung tanda `-`
  ```powershell
  git tag v0.1.0-beta.1
  git push origin v0.1.0-beta.1
  ```
- **Stable Release:** tag SemVer tanpa `-`
  ```powershell
  git tag v0.1.0
  git push origin v0.1.0
  ```

GitHub Actions akan otomatis meng-compile `resonance.exe`, membundel `yt-dlp.exe`, membangun installer `Resonance-Setup-*.exe` + portable `.zip` + `SHA256SUMS.txt`, lalu mempublikasikannya ke halaman **Releases**.
