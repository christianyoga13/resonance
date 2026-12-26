<div align="center">
  <img src="ui/resonance.png" alt="Resonance" width="110" />

  # Resonance

  **Pemutar musik desktop yang ringan, tenang, dan cepat untuk Windows.**

  [![Release](https://img.shields.io/github/v/release/christianyoga13/resonance?include_prereleases&label=release&color=E0A48A)](https://github.com/christianyoga13/resonance/releases)
  [![Downloads](https://img.shields.io/github/downloads/christianyoga13/resonance/total?color=9BA6BA)](https://github.com/christianyoga13/resonance/releases)
  [![Build Windows](https://img.shields.io/github/actions/workflow/status/christianyoga13/resonance/release.yml?label=windows%20build&color=22c55e)](https://github.com/christianyoga13/resonance/actions)

  **[Download untuk Windows](https://github.com/christianyoga13/resonance/releases)** · [Laporkan Bug](https://github.com/christianyoga13/resonance/issues)
</div>

---

## Fitur Utama

- **Beranda Dinamis**
  - **Recently Played** menampilkan lagu yang terakhir dan paling sering kamu putar.
  - **Mix For You** mengumpulkan playlist otomatis dan AI Mix dalam satu tempat.
  - Section rekomendasi pribadi (*Listen Again*, *Forgotten Favorites*, *Recommended Albums*, dll.) serta **Quick Picks** yang siap langsung diputar.
- **Discover & New Releases**
  - Pencarian lagu, artis, dan album secara instan.
  - Jelajahi katalog **Moods & Genres** (*Chill*, *Focus*, *Sad*, *Pop*, *Rock*, *Indie*, dan lainnya) lengkap dengan playlist kurasinya.
  - Pantau rilisan terbaru di halaman **New Releases**.
- **Mini Player (Always on Top)**
  - Ubah jendela menjadi kartu pemutar ringkas dengan satu klik (atau tekan `Esc` untuk kembali ke tampilan penuh).
  - Dilengkapi tombol **Pin** agar tetap melayang di atas aplikasi lain, kontrol volume, dan area geser di seluruh kartu.
- **Lanjutkan Pemutaran Otomatis**
  - Player bar hanya muncul saat ada lagu yang diputar, dan otomatis mengingat lagu serta posisi terakhir ketika aplikasi dibuka kembali.
- **Sinkronisasi Akun YouTube Music *(Opsional)***
  - Masuk langsung dari dalam aplikasi untuk menyinkronkan profil, rekomendasi beranda, serta daftar playlist pribadimu lengkap dengan cover art dan kolase 2×2.
- **AI Playlist Generator**
  - Klik ikon **Gemini** di pojok kanan atas untuk membuat playlist otomatis berdasarkan mood, genre, atau aktivitas yang kamu ketik.
- **Tampilan Minimalis & Ringan**
  - Tema gelap yang tenang dan nyaman di mata, ukuran jendela awal yang otomatis menyesuaikan layar, serta hemat RAM & CPU saat dipakai menemani kerja.

---

## Download & Instalasi (Windows)

Unduh versi terbaru di halaman **[GitHub Releases](https://github.com/christianyoga13/resonance/releases)**:

| Paket | File | Keterangan |
| :--- | :--- | :--- |
| **Installer Windows** *(Disarankan)* | `Resonance-Setup-vX.Y.Z.exe` | Tinggal **Next → Install → Launch**. Membuat shortcut Start Menu & Desktop tanpa perlu hak Administrator. |
| **Portable ZIP** | `Resonance-vX.Y.Z-windows-x64.zip` | Ekstrak lalu langsung jalankan `resonance.exe` tanpa instalasi. |

> Siap pakai langsung setelah diunduh — tidak perlu memasang aplikasi tambahan.

---

<details>
<summary><strong>Untuk Developer (Build dari Source & Release)</strong></summary>

### Prasyarat (Windows)
- Rust Toolchain (`stable-x86_64-pc-windows-msvc`) & Visual Studio C++ Build Tools
- Microsoft Edge WebView2 Runtime *(bawaan Windows 10/11)*
- *(Opsional)* `yt-dlp`: `winget install yt-dlp.yt-dlp`

### Menjalankan Secara Lokal
```powershell
git clone https://github.com/christianyoga13/resonance.git
cd resonance

# Opsional: aktifkan AI Playlist Generator (isi GEMINI_API_KEY di .env)
Copy-Item .env.example .env

# Mode development (auto-reload saat file di folder ui/ diubah)
cargo run

# Build release
cargo build --release
```

### Membuat Release
Push tag `v*` untuk memicu build installer otomatis via GitHub Actions:
```powershell
# Pre-release (beta/rc)
git tag v0.1.0-beta.2
git push origin v0.1.0-beta.2

# Stable release
git tag v0.1.0
git push origin v0.1.0
```

</details>

---

## Catatan

Resonance adalah pemutar musik desktop independen dan tidak berafiliasi dengan Google LLC maupun YouTube Music. Seluruh data sesi dan cache disimpan secara lokal di perangkat pengguna.
