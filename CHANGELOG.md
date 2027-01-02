# Changelog — Resonance

Semua perubahan penting pada setiap rilis dan pra-rilis (*pre-release*) Resonance dicatat di sini.

---

## [v0.1.1] — 2027-01-02 (Stable Release)

Rilis stabil **v0.1.1** menggabungkan seluruh fitur baru, penyempurnaan antarmuka, dan peningkatan performa audio dari rangkaian pra-rilis `v0.1.1-beta.1` hingga `v0.1.1-beta.6`:

### Fitur Baru
- **Full-Window Liquid Ambient Background (Main App + Mini Player):** Mengekstrak 5 warna harmonis dari cover lagu aktif ke dalam *liquid mesh* yang mengalir menyeluruh ke segala sisi (sidebar, kanvas utama, player bar, serta **Mini Player** *Compact* & *Cover Art*) dan bereaksi real-time terhadap **Bass (+ beat-kick)**, **Mid**, dan **Treble** via Web Audio `AnalyserNode`. Dapat diaktifkan/dimatikan di **Pengaturan → Pemutaran → Latar adaptif cover lagu**.
- **Settings → Account & Integrations:**
  - **Navidrome / Subsonic:** Hubungkan server musik self-hosted cukup dengan **Server URL + API Key** (Username opsional), lengkap dengan *Test Connection*, pilihan kualitas streaming, dan halaman koleksi **Navidrome** di sidebar.
  - **Discord Rich Presence:** Menampilkan lagu yang sedang diputar, cover album, dan progress waktu secara real-time di profil Discord.
  - **Preferensi YouTube Music:** Toggle *Share Listening Activity to YouTube* dan *YouTube Premium Audio* (~256 kbps Opus/AAC).
- **Custom System Tray Popup & Close-to-Tray (Windows):** Menekan **`×`** atau `Alt+F4` menyembunyikan jendela ke *Show hidden icons* agar musik tetap berjalan. Klik kanan ikon tray membuka kartu kontrol cepat bertema Resonance (*Prev / Play-Pause / Next, Like, Mute, Mini Player, Open, Quit*).
- **Tombol Like (♥) Terpadu:** Tersedia di Player Bar, Mini Player (*Compact* & *Cover Art*), dan Tray Popup — tersinkron ke lokal, Smart Radio, serta **Liked Music** YouTube Music.

### Peningkatan UI & Pengalaman Pengguna
- **Unslop UI Redesign:** Ramp 4 tingkat ink-slate yang lebih tenang dengan aksen khas Resonance (`#E0A48A`), tipografi **`Instrument Sans`** + **`JetBrains Mono`** (`tabular-nums`), grid 4px, nested radius konsisten, indikator aktif garis vertikal `2px`, ikon Lucide seragam (`stroke-width: 1.5`), dan ikon aplikasi *rounded-square badge* agar tajam di taskbar/tray.
- **Smart Refresh Tanpa Tombol Header:** Menghapus tombol *Muat Ulang* dari header halaman — penyegaran kini berjalan lewat klik ulang menu aktif di sidebar, `Ctrl+R` / `F5` (tanpa memutus audio), dan auto-refresh latar belakang saat data >10 menit.

### Perbaikan Performa Audio & Smart Radio
- **Streaming & Transisi Lagu Instan:** Ukuran chunk dinaikkan ke **`1 MB`** dengan **RAM Chunk Cache** + **Background Lookahead** (chunk berikutnya otomatis siap di RAM), prefetch non-blocking untuk 2 lagu berikutnya + Shuffle + hover-intent, serta debounce indikator loading agar transisi mulus tanpa jeda tengah lagu.
- **Koherensi & Anti-Duplikat Smart Radio:** Menjaga rekomendasi *Up Next* tetap setia pada vibe/genre lagu seed sambil memblokir pengulangan lagu yang sama (lintas `videoId` YouTube, riwayat SQLite, sesi aktif, dan mode Shuffle).

---

## [v0.1.1-beta.6] — 2027-01-02 (Pre-release)

### Fitur Baru
- **Full-Window Liquid Ambient Background (Main App + Mini Player):** Mengekstrak 5 warna harmonis dari cover lagu aktif ke dalam *liquid mesh* yang mengalir menyeluruh ke segala sisi (belakang sidebar, kanvas utama, player bar, dan **Mini Player** *Compact* & *Cover Art*), bereaksi real-time terhadap **Bass (+ beat-kick)**, **Mid**, dan **Treble** lewat Web Audio `AnalyserNode` (`fftSize = 256`), hemat daya saat dijeda/di-tray, serta dapat diaktifkan/dimatikan di **Pengaturan → Pemutaran → Latar adaptif cover lagu**.

### Perbaikan Performa Audio
- **Streaming & Transisi Lagu Instan (Tanpa Jeda Tengah Lagu):**
  - Menaikkan ukuran chunk streaming dari `256 KB` → **`1 MB`** dengan **RAM Chunk Cache** + **Background Lookahead** (chunk `N+1` otomatis diunduh ke RAM sebelum chunk `N` selesai diputar).
  - Prefetch non-blocking kini memanaskan **URL + 1 MB chunk pertama** untuk **2 lagu berikutnya**, **lagu Shuffle berikutnya**, serta **hover-intent prefetch** saat kursor diarahkan ke lagu.
  - Menambahkan debounce indikator *"Memuat audio..."* sehingga transisi cepat tidak lagi mengedipkan teks loading.

---

## [v0.1.1-beta.5] — 2026-12-30 (Pre-release)

### Peningkatan UI & Pengalaman Pengguna
- **Unslop UI Redesign (9-Pass Polish):**
  - **4-Step Ink-Slate Ramp:** Penyempurnaan permukaan gelap menjadi 4 tingkat kedalaman (`#0F131B` sidebar → `#141923` kanvas → `#1B2230` kartu/player → `#242D3E` raised/active) dengan 3 peran teks, warna semantik halus, dan tetap mempertahankan aksen khas Resonance (`#E0A48A`) serta konsistensi penuh pada Tray Popup.
  - **Tipografi & Grid 4px:** Beralih ke **`Instrument Sans`** (UI) dan **`JetBrains Mono`** (`tabular-nums` untuk durasi, nomor track, frekuensi/gain EQ, versi, dan meta) dengan fallback sistem lokal saat offline, serta penyelarasan seluruh jarak & radius nested pada grid 4px (sidebar `240px`, player bar `72px`, kontrol `8px`, kartu `12px`).
  - **Signature Active Indicator & Ikon Seragam:** Garis aksen vertikal `2px` pada menu navigasi aktif, playlist aktif, dan lagu yang sedang diputar, ikon Lucide seragam dengan ketebalan garis `1.5`, ikon *New Releases* baru (`disc-3`), label *sentence case*, serta satu kurva gerak halus tanpa efek zoom berlebihan.
- **Smart Refresh Tanpa Tombol Header:** Menghapus tombol *Muat Ulang* yang mengganggu di header *Beranda*, *Rilis Baru*, *Artis*, *Podcast*, dan *Navidrome*. Penyegaran data kini bekerja alami lewat **klik ulang menu aktif di sidebar**, shortcut **`Ctrl+R` / `F5`** (tanpa memutus audio), dan **auto-refresh latar belakang** otomatis jika data sudah lebih dari 10 menit.

---

## [v0.1.1-beta.4] — 2026-12-28 (Pre-release)

### Perbaikan
- **Koherensi Vibe & Genre Smart Radio / Autoplay:** Menyelaraskan ulang skor antrean *Up Next* agar memprioritaskan urutan rekomendasi radio YouTube Music dari lagu seed, membatasi tetangga histori lokal hanya pada seed yang sedang diputar (maksimal 6 lagu), serta mengunci `seedId` agar genre tidak melenceng setelah 10 lagu — sambil tetap mempertahankan penuh proteksi anti-duplikat (`videoId` + normalisasi judul/artis, riwayat SQLite, dan Shuffle tanpa pengulangan dini).

---

## [v0.1.1-beta.3] — 2026-12-28 (Pre-release)

### Perbaikan
- **Close to System Tray (Windows):** Menekan tombol **`×` (Close)** atau `Alt+F4` kini menyembunyikan jendela ke **Show hidden icons** (System Tray) agar musik tetap berjalan di latar belakang. Untuk keluar penuh dari aplikasi, gunakan **Quit Resonance** di menu klik-kanan ikon tray.

---

## [v0.1.1-beta.2] — 2026-12-28 (Pre-release)

### Fitur Baru
- **Custom System Tray Popup ("Show hidden icons"):** Klik kanan ikon Resonance di Windows System Tray kini membuka kartu kontrol cepat bertema Resonance lengkap dengan cover art lagu aktif/terakhir diputar, tombol **Previous / Play-Pause / Next**, **Like / Liked**, **Mute / Unmute**, **Mini Player**, **Open Resonance**, dan **Quit Resonance**.
- **Tombol Like (♥) Terpadu:** Hadir di Player Bar utama, **Mini Player** (*Compact* & *Cover Art*), dan **Tray Popup**. Status Like tersimpan lokal (ikut memperkuat rekomendasi Smart Radio) sekaligus disinkronkan ke playlist **Liked Music** YouTube Music saat login.
- **Navidrome URL + API Key Langsung:** Menghubungkan server Navidrome kini cukup memasukkan **Server URL** dan **API Key** (Username menjadi opsional untuk autentikasi Subsonic klasik).

### Perbaikan Visual
- **Ikon Aplikasi Rounded-Square Badge:** Ikon di Windows Taskbar, Hover Preview, System Tray, dan Linux launcher kini memakai badge navy membulat (`#1B2433`) sehingga tampil tajam dan tidak lagi menyaru pada taskbar gelap, sementara logo transparan di sidebar tetap dipertahankan.

---

## [v0.1.1-beta.1] — 2026-12-28 (Pre-release)

### Fitur Baru
- **Settings → Account & Integrations:** Tampilan baru yang menyatukan akun YouTube Music, Navidrome/Subsonic, Discord Rich Presence, dan Spotify *(Fase 2)* beserta preferensi audio YouTube Music.
- **Integrasi Navidrome / Subsonic:** Hubungkan server musik self-hosted milikmu (Server URL, Username, Password/API Key, tombol *Test Connection*, dan pilihan kualitas streaming *Original / MP3 320k / Opus 192k*). Setelah terhubung, menu **Navidrome** otomatis muncul di sidebar lengkap dengan Search, Playlists, Recently Added Albums, Frequently Played, dan Songs — diputar lewat player & 10-Band EQ yang sama.
- **Discord Rich Presence:** Menampilkan status *Listening* (judul lagu, artis, cover album, dan progress waktu) di profil Discord secara real-time, dengan toggle ON/OFF dan input opsional Custom Discord Application ID.
- **YouTube Music Preferences:**
  - **Share Listening Activity to YouTube:** Mengirim aktivitas pemutaran ke riwayat YouTube Music agar membantu rekomendasi.
  - **YouTube Premium Audio:** Memprioritaskan stream kualitas tinggi (~256 kbps Opus/AAC) saat aktif dan login.

### Perbaikan
- **Smart Radio & Shuffle Anti-Duplikat:** Memperbaiki bug lagu yang sama bisa muncul berulang di urutan #4, #10, atau #15 karena perbedaan `videoId` YouTube (*Official Audio / Official Video / Lyrics*). Kini dedupe memeriksa `videoId` sekaligus judul+artis normalisasi lintas batch, 50 riwayat terakhir di SQLite, dan 60 lagu terakhir di sesi aktif.
- **Mode Shuffle Tanpa Pengulangan Dini:** Mode Shuffle kini melacak indeks lagu yang sudah diputar (`playedQueueIndices`) sehingga tidak melompat kembali ke lagu yang baru diputar dalam siklus queue yang sama.

---

## [v0.1.0] — 2026-12-27 (Stable Release)

### Fitur Utama
- **Dukungan Windows & Linux:** Installer Windows (`.exe` + Portable `.zip`) dan paket Linux (`.deb` + Portable `.tar.gz`) dengan `yt-dlp` terbawa di dalam paket rilis.
- **Smart Radio & Autoplay:** Antrean *Up Next* otomatis berbasis riwayat dengar lokal (SQLite) dengan rasio 70% favorit / 30% eksplorasi.
- **Koleksi Lengkap & Artist Detail:** Halaman *Artists* (foto profil asli YouTube Music), *Artist Detail* (*Popular, Albums, Singles & EPs, Videos, Featured On, Fans Might Also Like*), *Podcasts*, dan *Made For You*.
- **Discover Moods & Genres Cover Art:** Kartu kategori Moods & Genres lengkap dengan cover art playlist kurasi YouTube Music.
- **Resonance Sound (Equalizer 10-Band):** Grafik kurva interaktif drag-and-drop (`32Hz–16kHz`), 10 profil suara bawaan, dan soft-limiter otomatis.
- **Synced Lyrics:** Layar lirik tersinkronisasi (LRCLIB + fallback YouTube Music) dengan klik-untuk-lompat (*click-to-seek*).
- **Mini Player (Compact & Cover Art):** Dua gaya Mini Player dengan preview visual di Settings, tombol switch cepat, *Always on Top*, serta kontrol media di hover **Windows Taskbar**.
- **Pengaturan Berkategori, Multi-Bahasa & Silent Auto-Update:** Menu Settings rapi per kategori, pilihan bahasa **Bahasa Indonesia / English**, *Check for Updates*, *Mode Beta*, dialog izin update, dan *silent in-app update* + restart otomatis di Windows.
