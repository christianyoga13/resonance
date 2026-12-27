<div align="center">
  <img src="ui/resonance.png" alt="Resonance" width="110" />

  # Resonance

  **Pemutar musik desktop yang ringan, tenang, dan cepat untuk Windows & Linux.**

  [![Release](https://img.shields.io/github/v/release/christianyoga13/resonance?label=release&color=E0A48A)](https://github.com/christianyoga13/resonance/releases)
  [![Downloads](https://img.shields.io/github/downloads/christianyoga13/resonance/total?color=9BA6BA)](https://github.com/christianyoga13/resonance/releases)
  [![Build](https://img.shields.io/github/actions/workflow/status/christianyoga13/resonance/release.yml?label=windows%20%26%20linux%20build&color=22c55e)](https://github.com/christianyoga13/resonance/actions)

  **[Download v0.1.0](https://github.com/christianyoga13/resonance/releases)** · [Laporkan Bug](https://github.com/christianyoga13/resonance/issues)
</div>

---

## Fitur Utama

- **Beranda Dinamis & Smart Radio**
  - **Recently Played** menampilkan lagu yang terakhir dan paling sering kamu putar.
  - **Mix For You**, rekomendasi pribadi (*Listen Again*, *Forgotten Favorites*, dll.), dan **Quick Picks** siap langsung diputar.
  - **Smart Radio & Autoplay** otomatis mengisi antrean *Up Next* sesuai selera dan riwayat dengarmu secara lokal (70% lagu favorit/serupa, 30% eksplorasi baru).
- **Koleksi Lengkap (Artists, Podcasts, Made For You)**
  - Halaman **Artists** dengan foto profil resmi artis (*Your Artists*, *Recently Listened*, *Top Artists*) serta halaman **Artist Detail** lengkap (*Popular*, *Albums*, *Singles & EPs*, *Videos*, *Featured On*, dan *Fans Might Also Like*).
  - **Podcasts** dengan pencarian topik, serta **Made For You** yang menggabungkan Daily Mix dan AI Mix.
- **Discover & New Releases**
  - Pencarian lagu, artis, dan album secara instan.
  - Kartu **Moods & Genres** lengkap dengan cover art playlist kurasinya.
  - Halaman **New Releases** dengan section *New Albums & Singles*, *New Albums*, *New Singles*, dan *Top New Hits*.
- **Lirik Tersinkronisasi (Synced Lyrics)**
  - Tampilan layar lirik langsung dari player bar dengan sorotan baris yang sedang dinyanyikan dan klik baris mana saja untuk melompat ke bagian lagu tersebut.
- **Resonance Sound (Equalizer 10-Band)**
  - Equalizer 10-band (`32Hz – 16kHz`) real-time dengan grafik kurva interaktif (bisa langsung di-drag), 10 profil suara (*Flat*, *Bass Boost*, *Vocal*, *Rock*, *Pop*, *Acoustic*, *Classical*, *Electronic*, *Late Night*, *Podcast*), dan *soft-limiter* otomatis agar bass tinggi tetap bersih.
- **Mini Player (Compact & Cover Art) + Kontrol Taskbar**
  - Dua pilihan gaya Mini Player: **Compact** (ringkas horizontal) dan **Cover Art** (cover persegi besar dengan kontrol di bawah), lengkap dengan tombol switch cepat, tombol **Pin** (*Always on Top*), kontrol volume, dan tekan `Esc` untuk kembali ke tampilan penuh.
  - Kontrol **Previous / Play-Pause / Next** langsung dari hover preview **Windows Taskbar** dan tombol media keyboard.
- **Pengaturan Berkategori, Multi-Bahasa & Auto-Update**
  - Menu **Settings** terstruktur rapi per kategori dengan dukungan **Bahasa Indonesia** dan **English**.
  - **Pembaruan Otomatis & Mode Beta:** cek versi terbaru langsung dari dalam aplikasi dengan dialog izin pengguna, dan di Windows mendukung *silent in-app update* + restart otomatis.
- **Akun YouTube Music *(Opsional)* & AI Playlist Generator**
  - Masuk sekali untuk menyinkronkan profil, rekomendasi, dan playlist pribadi (dengan kolase cover 2×2 dan penyegaran sesi otomatis di latar belakang).
  - Klik ikon **Gemini** di pojok kanan atas untuk membuat playlist otomatis berdasarkan mood, genre, atau aktivitas yang kamu ketik.

---

## Download & Instalasi

Unduh versi terbaru di halaman **[GitHub Releases](https://github.com/christianyoga13/resonance/releases)**:

### Windows
| Paket | File | Keterangan |
| :--- | :--- | :--- |
| **Installer Windows** *(Disarankan)* | `Resonance-Setup-vX.Y.Z.exe` | Pasang cepat tanpa hak Administrator, lengkap dengan shortcut & dukungan silent auto-update. |
| **Portable ZIP** | `Resonance-vX.Y.Z-windows-x64.zip` | Ekstrak lalu langsung jalankan `resonance.exe` tanpa instalasi. |

### Linux
| Paket | File | Cara Instalasi |
| :--- | :--- | :--- |
| **Debian / Ubuntu / Mint / Pop!_OS** | `Resonance-vX.Y.Z-linux-amd64.deb` | `sudo apt install ./Resonance-vX.Y.Z-linux-amd64.deb` |
| **Portable (Arch / Fedora / lainnya)** | `Resonance-vX.Y.Z-linux-x86_64.tar.gz` | Ekstrak arsip lalu jalankan `./resonance` (butuh `webkit2gtk-4.1` & `gstreamer` plugins). |

> Siap pakai langsung setelah diunduh — `yt-dlp` sudah ikut dibundel di dalam paket rilis.

---

<details>
<summary><strong>Untuk Developer (Build dari Source & Release)</strong></summary>

### Prasyarat
- **Windows:** Rust Toolchain (`stable-x86_64-pc-windows-msvc`), Visual Studio C++ Build Tools, Microsoft Edge WebView2 Runtime *(bawaan Windows 10/11)*.
- **Linux (Debian/Ubuntu):** Rust Toolchain + `libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev pkg-config gstreamer1.0-plugins-good gstreamer1.0-libav`.
- *(Opsional)* `yt-dlp` di `PATH` untuk fallback audio lokal.

### Menjalankan Secara Lokal
```bash
git clone https://github.com/christianyoga13/resonance.git
cd resonance

# Opsional: aktifkan AI Playlist Generator (isi GEMINI_API_KEY di .env)
cp .env.example .env

# Mode development (auto-reload saat file di folder ui/ diubah)
cargo run

# Menjalankan unit test
cargo test

# Build release
cargo build --release
```

### Membuat Release (Windows & Linux Otomatis)
Push tag `v*` untuk memicu build Windows & Linux otomatis via GitHub Actions:
```bash
# Pre-release (beta/rc)
git tag -a v0.1.1-beta.1 -m "Resonance v0.1.1-beta.1"
git push origin v0.1.1-beta.1

# Stable release
git tag -a v0.1.1 -m "Resonance v0.1.1"
git push origin v0.1.1
```

</details>

---

## Catatan

Resonance adalah pemutar musik desktop independen dan tidak berafiliasi dengan Google LLC maupun YouTube Music. Seluruh data sesi, riwayat lokal, preferensi, dan cache disimpan secara lokal di perangkat pengguna.
