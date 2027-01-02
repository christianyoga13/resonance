(function () {
  const LANG_KEY = "resonance:lang";

  const STRINGS = {
    id: {
      // Navigation & Sidebar
      "nav.home": "Beranda",
      "nav.discover": "Jelajahi",
      "nav.new_releases": "Rilis Baru",
      "nav.library": "Koleksi",
      "nav.artists": "Artis",
      "nav.podcasts": "Podcast",
      "nav.made_for_you": "Dibuat Untukmu",
      "nav.playlist": "Playlist",
      "nav.add_playlist": "Buat Playlist",
      "nav.settings": "Pengaturan",
      "nav.ai_generator": "Generator Playlist AI Gemini",

      // Account
      "account.guest": "Tamu",
      "account.sign_in": "Masuk",
      "account.signed_in": "Terhubung",
      "account.sign_in_yt": "Masuk ke YouTube Music",
      "account.sign_out": "Keluar",
      "account.desc_guest": "Opsional — login untuk sinkronisasi profil, rekomendasi, & playlist.",
      "account.desc_signed_in": "Masuk sebagai {name}.",

      // Window & Mini Player controls
      "win.pin_on": "Selalu di atas: aktif",
      "win.pin_off": "Selalu di atas: mati",
      "win.mini_enter": "Mini Player",
      "win.mini_exit": "Kembali ke tampilan penuh",
      "win.mini_to_cover": "Ganti ke tampilan Cover Art Besar",
      "win.mini_to_compact": "Ganti ke tampilan Compact",
      "win.minimize": "Perkecil",
      "win.maximize": "Perbesar",
      "win.close": "Tutup",

      // Player Bar
      "player.no_track": "Belum ada lagu",
      "player.pick_track": "Pilih lagu di Beranda atau Jelajahi",
      "player.prev": "Sebelumnya",
      "player.next": "Berikutnya",
      "player.play_pause": "Putar / Jeda",
      "player.shuffle_on": "Acak: Aktif",
      "player.shuffle_off": "Acak: Mati",
      "player.repeat_off": "Ulangi: Mati",
      "player.repeat_all": "Ulangi: Semua",
      "player.repeat_one": "Ulangi: 1 Lagu",
      "player.lyrics": "Lirik",
      "player.mute": "Bisukan",
      "player.loading_audio": "Memuat audio...",
      "player.reconnecting_audio": "Menyambung ulang audio...",
      "player.loading_next": "Memuat lagu berikutnya...",
      "player.audio_error": "Gagal memuat audio (coba lagi atau login)",

      // Common
      "common.refresh": "Muat Ulang",
      "common.search": "Cari",
      "common.clear": "Hapus",
      "common.play": "Putar",
      "common.shuffle": "Acak",
      "common.retry": "Coba lagi",
      "common.reset": "Reset",
      "common.title": "Judul",
      "common.album": "Album",
      "common.artist": "Artis",
      "common.playlist": "Playlist",
      "common.later": "Nanti",
      "common.off": "Mati",
      "common.custom": "Kustom",
      "common.loop_off": "Loop Mati",
      "common.loop_all": "Loop Semua",
      "common.loop_one": "Loop 1",

      // Home
      "home.title": "Beranda",
      "home.recently_played": "Baru Diputar",
      "home.last_played": "Terakhir diputar",
      "home.mix_for_you": "Mix Untukmu",
      "home.quick_picks": "Pilihan Cepat",
      "home.empty": "Belum ada lagu. Tekan Ctrl+R atau klik Beranda lagi untuk memuat rekomendasi dari YouTube Music.",

      // Discover
      "discover.title": "Jelajahi",
      "discover.placeholder": "Cari lagu, artis, atau album",
      "discover.moods_genres": "Mood & Genre",
      "discover.search_results": "Hasil Pencarian",
      "discover.no_results": "Tidak ada hasil untuk \"{query}\".",
      "discover.no_moods": "Kategori Mood & Genre belum dimuat.",
      "discover.no_category_playlists": "Tidak ada playlist ditemukan untuk kategori ini.",

      // New Releases
      "releases.title": "Rilis Baru",
      "releases.empty": "Belum ada rilis baru. Tekan Ctrl+R atau klik Rilis Baru lagi untuk mencoba lagi.",

      // Library (Artists, Podcasts, Made For You)
      "artists.title": "Artis",
      "artists.empty": "Belum ada daftar artis. Putar lagu terlebih dahulu atau tekan Ctrl+R untuk memuat ulang.",
      "artists.popular": "Populer",
      "artists.albums": "Album",
      "artists.singles": "Single & EP",
      "artists.videos": "Video",
      "artists.featured_on": "Tampil Di",
      "artists.related": "Penggemar Juga Menyukai",
      "artists.detail_empty": "Belum ada daftar lagu atau album yang tersedia untuk artis ini.",
      "podcasts.title": "Podcast",
      "podcasts.episode": "Episode",
      "podcasts.show": "Acara",
      "podcasts.placeholder": "Cari podcast atau topik",
      "podcasts.empty": "Belum ada episode podcast ditemukan. Coba cari topik podcast di atas.",
      "mfy.title": "Dibuat Untukmu",
      "mfy.ai_mixes": "AI Mix",
      "mfy.daily_mixes": "Mix Harian & Rekomendasi",
      "mfy.empty": "Belum ada rekomendasi Mix. Masuk ke YouTube Music atau buat AI Playlist lewat tombol Gemini di pojok kanan atas.",

      // Playlist & Lyrics
      "playlist.empty": "Playlist ini belum memiliki lagu.",
      "playlist.create_title": "Buat Playlist Baru",
      "playlist.create_desc": "Fitur buat playlist manual akan kita sambungkan di sini. Untuk membuat playlist otomatis dengan AI, klik ikon bintang Gemini di pojok kanan atas.",
      "lyrics.title": "Lirik",
      "lyrics.empty": "Putar lagu terlebih dahulu untuk menampilkan lirik.",
      "lyrics.loading": "Memuat lirik...",
      "lyrics.source": "Sumber: {source}",

      // Settings Menu & Sub-pages
      "settings.title": "Pengaturan",
      "settings.back": "Kembali ke Pengaturan",
      "settings.sound": "Suara & Equalizer",
      "settings.sound_short": "Suara",
      "settings.sound_desc": "Equalizer 10-band, profil suara, & soft-limiter otomatis",
      "settings.playback": "Pemutaran",
      "settings.playback_desc": "Autoplay, mode ulang, volume, & lanjutkan lagu terakhir",
      "settings.mini": "Mini Player",
      "settings.mini_desc": "Pilih tampilan Compact atau Cover Art Besar & selalu di atas",
      "settings.storage": "Penyimpanan & Riwayat",
      "settings.storage_desc": "Riwayat putar lokal, cache audio sementara, & sinkronisasi",
      "settings.updates": "Pembaruan & Jalur Beta",
      "settings.updates_short": "Pembaruan",
      "settings.updates_desc": "Periksa pembaruan otomatis, jalur Beta, & izin pasang update",
      "settings.language": "Bahasa",
      "settings.language_desc": "Ubah bahasa tampilan aplikasi Resonance",
      "settings.account": "Akun & Integrasi",
      "settings.account_desc": "YouTube Music, Navidrome, Discord Rich Presence, & Spotify",

      // Settings: Playback
      "settings.autoplay": "Putar otomatis lagu berikutnya",
      "settings.autoplay_desc": "Otomatis lanjut ke lagu berikutnya di antrean saat lagu selesai.",
      "settings.repeat_mode": "Mode ulang",
      "settings.repeat_mode_desc": "Atur pengulangan saat akhir antrean tercapai.",
      "settings.repeat_opt_off": "Mati",
      "settings.repeat_opt_all": "Ulangi Semua",
      "settings.repeat_opt_one": "Ulangi 1 Lagu",
      "settings.remember": "Ingat pemutaran terakhir",
      "settings.remember_desc": "Simpan lagu & posisi terakhir agar bisa dilanjutkan saat aplikasi dibuka ulang.",
      "settings.ambient_bg": "Latar adaptif cover lagu",
      "settings.ambient_bg_desc": "Warnai latar aplikasi & Mini Player mengikuti cover lagu dan bergerak sesuai irama",
      "settings.volume": "Volume",
      "settings.volume_desc": "Atur volume pemutar musik saat ini.",

      // Settings: Mini Player
      "settings.mini_layout": "Gaya Tampilan",
      "settings.mini_compact": "Compact",
      "settings.mini_compact_hint": "Ringkas horizontal",
      "settings.mini_cover": "Cover Art",
      "settings.mini_cover_hint": "Cover besar & kontrol bawah",
      "settings.always_on_top": "Selalu di atas",
      "settings.always_on_top_desc": "Tampilkan Mini Player tetap berada di atas jendela aplikasi lain.",

      // Settings: Storage
      "settings.history": "Riwayat Baru Diputar",
      "settings.history_count": "{count} lagu tersimpan di riwayat lokal.",
      "settings.history_cleared": "Riwayat putar lokal sudah dibersihkan.",
      "settings.clear_history": "Hapus Riwayat",
      "settings.audio_cache": "Cache audio",
      "settings.audio_cache_desc": "Hapus file sementara audio fallback untuk mengosongkan ruang disk.",
      "settings.audio_cache_cleared": "Cache audio sementara sudah dibersihkan.",
      "settings.clear_cache": "Hapus Cache",
      "settings.sync_library": "Sinkronkan data koleksi",
      "settings.sync_library_desc": "Muat ulang Beranda, Rilis Baru, dan Mood & Genre dari YouTube Music.",
      "settings.syncing": "Menyinkronkan data terbaru di latar belakang...",
      "settings.refresh_now": "Muat Ulang Sekarang",
      "settings.history_meta": "{count} riwayat",

      // Settings: Updates & Modal
      "settings.check_updates": "Periksa pembaruan",
      "settings.check_now": "Periksa Sekarang",
      "settings.checking": "Memeriksa...",
      "settings.current_ver": "Versi terpasang saat ini: {ver}.",
      "settings.checking_msg": "Sedang memeriksa pembaruan dari GitHub Releases...",
      "settings.downloading_msg": "Sedang mengunduh file pembaruan...",
      "settings.update_avail_msg": "Versi baru tersedia: v{ver}{beta}.",
      "settings.up_to_date": "Resonance sudah memakai versi terbaru ({ver}).",
      "settings.beta_mode": "Mode Beta (Pre-release)",
      "settings.beta_mode_desc": "Aktifkan untuk ikut menerima pembaruan versi Beta sebelum rilis stabil.",
      "settings.auto_check": "Periksa pembaruan otomatis saat dibuka",
      "settings.auto_check_desc": "Periksa pembaruan otomatis saat aplikasi dibuka dan selalu minta izin sebelum memasang.",
      "settings.update_badge_meta": "Update v{ver}",
      "update.modal_title": "Pembaruan Tersedia",
      "update.modal_prompt": "Versi saat ini v{cur} → versi baru v{next}. Izinkan Resonance mengunduh & memasang pembaruan ini?",
      "update.modal_default_notes": "Pembaruan fitur dan perbaikan stabilitas terbaru.",
      "update.modal_downloading": "Mengunduh & memasang pembaruan — aplikasi akan restart otomatis...",
      "update.modal_view_release": "Lihat Release",
      "update.modal_install": "Update Sekarang",
      "update.modal_installing": "Mengunduh...",

      // Settings: Sound / EQ
      "settings.eq_title": "Resonance Sound",
      "settings.eq_desc": "Equalizer 10-band real-time dengan soft-limiter otomatis",
      "settings.eq_profile": "Profil suara",
      "settings.eq_equaliser": "Equaliser",

      // Settings: Language
      "settings.lang_label": "Pilih Bahasa",
      "settings.lang_id": "Bahasa Indonesia",
      "settings.lang_id_hint": "Tampilan antarmuka dalam Bahasa Indonesia",
      "settings.lang_en": "English",
      "settings.lang_en_hint": "Display the Resonance interface in English",

      // Settings: Account
      "settings.guest_mode": "Mode Tamu",
      "settings.guest_desc": "Masuk untuk menyinkronkan playlist & rekomendasi pribadi.",
      "settings.about_desc": "Pemutar Musik Desktop • Tekan Esc untuk keluar dari Mini Player.",

      // Integrations & Navidrome
      "integ.connected": "Terhubung",
      "integ.enabled": "Aktif",
      "integ.not_connected": "Belum terhubung",
      "integ.not_signed_in": "Belum masuk",
      "integ.nd_short_desc": "Hubungkan server Navidrome / Subsonic pribadimu.",
      "integ.nd_url": "Server URL",
      "integ.nd_user": "Username (Opsional — untuk login Subsonic klasik)",
      "integ.nd_user_ph": "Kosongkan jika memakai API Key langsung",
      "integ.nd_secret": "API Key / Password",
      "integ.nd_secret_ph": "Tempel API key atau password server Navidrome",
      "integ.nd_secret_saved": "•••••••• (tersimpan — kosongkan jika tidak diubah)",
      "integ.nd_format": "Kualitas Streaming",
      "integ.test_conn": "Tes Koneksi",
      "integ.testing": "Mengetes...",
      "integ.save_connect": "Simpan & Hubungkan",
      "integ.disconnect": "Putuskan",
      "integ.save": "Simpan",
      "integ.spotify_soon": "Impor playlist Spotify untuk diputar via YouTube Music.",
      "integ.phase_2": "Fase 2",
      "integ.discord_short_desc": "Tampilkan lagu yang sedang diputar di profil Discord.",
      "integ.discord_desc": "Menampilkan judul lagu, artis, cover album, dan waktu putar di status Discord secara otomatis.",
      "integ.discord_app_id": "Custom Discord Application ID (Opsional)",
      "integ.discord_app_id_ph": "Kosongkan untuk pakai App ID bawaan Resonance",
      "integ.yt_share": "Bagikan Aktivitas Mendengarkan ke YouTube",
      "integ.yt_share_desc": "Lagu yang diputar di sini dikirim ke riwayat YouTube Music untuk membentuk rekomendasimu.",
      "integ.yt_premium": "YouTube Premium Audio",
      "integ.yt_premium_desc": "Saya punya Premium: gunakan kualitas ~256 kbps Opus/AAC alih-alih 160 kbps standar. Berlaku di lagu berikutnya.",
      "navidrome.not_connected": "Navidrome belum terhubung. Atur di Pengaturan → Akun & Integrasi → Navidrome.",
      "navidrome.loading": "Memuat koleksi Navidrome...",
      "navidrome.empty": "Belum ada lagu atau album di server Navidrome.",
      "navidrome.search_placeholder": "Cari lagu atau album di Navidrome...",
      "navidrome.recent_albums": "Album Terbaru",
      "navidrome.frequent_albums": "Sering Diputar",
      "navidrome.songs": "Lagu",
    },

    en: {
      // Navigation & Sidebar
      "nav.home": "Home",
      "nav.discover": "Discover",
      "nav.new_releases": "New Releases",
      "nav.library": "Library",
      "nav.artists": "Artists",
      "nav.podcasts": "Podcasts",
      "nav.made_for_you": "Made For You",
      "nav.playlist": "Playlist",
      "nav.add_playlist": "Create Playlist",
      "nav.settings": "Settings",
      "nav.ai_generator": "Gemini AI Playlist Generator",

      // Account
      "account.guest": "Guest",
      "account.sign_in": "Sign in",
      "account.signed_in": "Signed in",
      "account.sign_in_yt": "Sign in to YouTube Music",
      "account.sign_out": "Sign Out",
      "account.desc_guest": "Optional — sign in to sync your profile, recommendations, & playlists.",
      "account.desc_signed_in": "Signed in as {name}.",

      // Window & Mini Player controls
      "win.pin_on": "Always on top: on",
      "win.pin_off": "Always on top: off",
      "win.mini_enter": "Mini Player",
      "win.mini_exit": "Back to full window",
      "win.mini_to_cover": "Switch to Cover Art view",
      "win.mini_to_compact": "Switch to Compact view",
      "win.minimize": "Minimize",
      "win.maximize": "Maximize",
      "win.close": "Close",

      // Player Bar
      "player.no_track": "No track playing",
      "player.pick_track": "Pick a song from Home or Discover",
      "player.prev": "Previous",
      "player.next": "Next",
      "player.play_pause": "Play / Pause",
      "player.shuffle_on": "Shuffle: On",
      "player.shuffle_off": "Shuffle: Off",
      "player.repeat_off": "Repeat: Off",
      "player.repeat_all": "Repeat: All",
      "player.repeat_one": "Repeat: One",
      "player.lyrics": "Lyrics",
      "player.mute": "Mute",
      "player.loading_audio": "Loading audio...",
      "player.reconnecting_audio": "Reconnecting audio...",
      "player.loading_next": "Loading next track...",
      "player.audio_error": "Failed to load audio (retry or sign in)",

      // Common
      "common.refresh": "Refresh",
      "common.search": "Search",
      "common.clear": "Clear",
      "common.play": "Play",
      "common.shuffle": "Shuffle",
      "common.retry": "Try again",
      "common.reset": "Reset",
      "common.title": "Title",
      "common.album": "Album",
      "common.artist": "Artist",
      "common.playlist": "Playlist",
      "common.later": "Later",
      "common.off": "Off",
      "common.custom": "Custom",
      "common.loop_off": "Loop Off",
      "common.loop_all": "Loop All",
      "common.loop_one": "Loop 1",

      // Home
      "home.title": "Home",
      "home.recently_played": "Recently Played",
      "home.last_played": "Last played",
      "home.mix_for_you": "Mix For You",
      "home.quick_picks": "Quick Picks",
      "home.empty": "No tracks yet. Press Ctrl+R or click Home again to load recommendations from YouTube Music.",

      // Discover
      "discover.title": "Discover",
      "discover.placeholder": "Search songs, artists, or albums",
      "discover.moods_genres": "Moods & Genres",
      "discover.search_results": "Search Results",
      "discover.no_results": "No results for \"{query}\".",
      "discover.no_moods": "Moods & Genres categories are not loaded yet.",
      "discover.no_category_playlists": "No playlists found for this category.",

      // New Releases
      "releases.title": "New Releases",
      "releases.empty": "No new releases yet. Press Ctrl+R or click New Releases again to retry.",

      // Library (Artists, Podcasts, Made For You)
      "artists.title": "Artists",
      "artists.empty": "No artists yet. Play a song first or press Ctrl+R to refresh.",
      "artists.popular": "Popular",
      "artists.albums": "Albums",
      "artists.singles": "Singles & EPs",
      "artists.videos": "Videos",
      "artists.featured_on": "Featured On",
      "artists.related": "Fans Might Also Like",
      "artists.detail_empty": "No songs or albums available for this artist yet.",
      "podcasts.title": "Podcasts",
      "podcasts.episode": "Episode",
      "podcasts.show": "Show",
      "podcasts.placeholder": "Search podcasts or topics",
      "podcasts.empty": "No podcast episodes found. Try searching a topic above.",
      "mfy.title": "Made For You",
      "mfy.ai_mixes": "AI Mixes",
      "mfy.daily_mixes": "Daily Mixes & Recommendations",
      "mfy.empty": "No Mix recommendations yet. Sign in to YouTube Music or create an AI Playlist via the Gemini button at the top right.",

      // Playlist & Lyrics
      "playlist.empty": "This playlist has no tracks yet.",
      "playlist.create_title": "Create New Playlist",
      "playlist.create_desc": "Manual playlist creation will be connected here. To generate a playlist automatically with AI, click the Gemini star icon at the top right.",
      "lyrics.title": "Lyrics",
      "lyrics.empty": "Play a song first to view its lyrics.",
      "lyrics.loading": "Loading lyrics...",
      "lyrics.source": "Source: {source}",

      // Settings Menu & Sub-pages
      "settings.title": "Settings",
      "settings.back": "Back to Settings",
      "settings.sound": "Sound & Equalizer",
      "settings.sound_short": "Sound",
      "settings.sound_desc": "10-band equalizer, sound profiles, & automatic soft-limiter",
      "settings.playback": "Playback",
      "settings.playback_desc": "Autoplay, repeat mode, volume, & resume last track",
      "settings.mini": "Mini Player",
      "settings.mini_desc": "Choose Compact or Cover Art layout & always on top",
      "settings.storage": "Storage & History",
      "settings.storage_desc": "Local play history, temporary audio cache, & library sync",
      "settings.updates": "Updates & Beta Channel",
      "settings.updates_short": "Updates",
      "settings.updates_desc": "Automatic update check, Beta channel toggle, & install prompt",
      "settings.language": "Language",
      "settings.language_desc": "Change Resonance display language",
      "settings.account": "Account & Integrations",
      "settings.account_desc": "YouTube Music, Navidrome, Discord Rich Presence, & Spotify",

      // Settings: Playback
      "settings.autoplay": "Autoplay next track",
      "settings.autoplay_desc": "Automatically continue to the next track when a song finishes.",
      "settings.repeat_mode": "Repeat mode",
      "settings.repeat_mode_desc": "Configure repeat behavior at the end of the queue.",
      "settings.repeat_opt_off": "Off",
      "settings.repeat_opt_all": "Repeat All",
      "settings.repeat_opt_one": "Repeat One",
      "settings.remember": "Remember last playback",
      "settings.remember_desc": "Save the last played track & position to resume on next launch.",
      "settings.ambient_bg": "Cover-reactive background",
      "settings.ambient_bg_desc": "Tint the app & Mini Player background from album art and animate with the beat",
      "settings.volume": "Volume",
      "settings.volume_desc": "Adjust current playback volume.",

      // Settings: Mini Player
      "settings.mini_layout": "Layout Style",
      "settings.mini_compact": "Compact",
      "settings.mini_compact_hint": "Compact horizontal bar",
      "settings.mini_cover": "Cover Art",
      "settings.mini_cover_hint": "Large artwork & bottom controls",
      "settings.always_on_top": "Always on top",
      "settings.always_on_top_desc": "Keep the Mini Player floating above other windows.",

      // Settings: Storage
      "settings.history": "Recently Played history",
      "settings.history_count": "{count} tracks saved in local history.",
      "settings.history_cleared": "Local play history has been cleared.",
      "settings.clear_history": "Clear History",
      "settings.audio_cache": "Audio cache",
      "settings.audio_cache_desc": "Delete temporary fallback audio files to free disk space.",
      "settings.audio_cache_cleared": "Temporary audio cache has been cleared.",
      "settings.clear_cache": "Clear Cache",
      "settings.sync_library": "Sync library data",
      "settings.sync_library_desc": "Reload Home, New Releases, and Moods & Genres from YouTube Music.",
      "settings.syncing": "Syncing latest data in the background...",
      "settings.refresh_now": "Refresh Now",
      "settings.history_meta": "{count} tracks",

      // Settings: Updates & Modal
      "settings.check_updates": "Check for updates",
      "settings.check_now": "Check Now",
      "settings.checking": "Checking...",
      "settings.current_ver": "Currently installed version: {ver}.",
      "settings.checking_msg": "Checking GitHub Releases for updates...",
      "settings.downloading_msg": "Downloading update installer...",
      "settings.update_avail_msg": "New version available: v{ver}{beta}.",
      "settings.up_to_date": "Resonance is up to date ({ver}).",
      "settings.beta_mode": "Beta Mode (Pre-release)",
      "settings.beta_mode_desc": "Opt in to receive Beta pre-release builds before stable releases.",
      "settings.auto_check": "Auto-check updates on startup",
      "settings.auto_check_desc": "Check automatically on startup and always ask permission before installing.",
      "settings.update_badge_meta": "Update v{ver}",
      "update.modal_title": "Update Available",
      "update.modal_prompt": "Current version v{cur} → new version v{next}. Allow Resonance to download & install this update?",
      "update.modal_default_notes": "Latest feature updates and stability improvements.",
      "update.modal_downloading": "Downloading & installing update — app will restart automatically...",
      "update.modal_view_release": "View Release",
      "update.modal_install": "Update Now",
      "update.modal_installing": "Downloading...",

      // Settings: Sound / EQ
      "settings.eq_title": "Resonance Sound",
      "settings.eq_desc": "Real-time 10-band equalizer with automatic soft-limiter",
      "settings.eq_profile": "Sound profile",
      "settings.eq_equaliser": "Equaliser",

      // Settings: Language
      "settings.lang_label": "Choose Language",
      "settings.lang_id": "Bahasa Indonesia",
      "settings.lang_id_hint": "Display the Resonance interface in Indonesian",
      "settings.lang_en": "English",
      "settings.lang_en_hint": "Display the Resonance interface in English",

      // Settings: Account
      "settings.guest_mode": "Guest Mode",
      "settings.guest_desc": "Sign in to sync your playlists & personalized recommendations.",
      "settings.about_desc": "Desktop Music Player • Press Esc to exit Mini Player.",

      // Integrations & Navidrome
      "integ.connected": "Connected",
      "integ.enabled": "Enabled",
      "integ.not_connected": "Not connected",
      "integ.not_signed_in": "Not signed in",
      "integ.nd_short_desc": "Connect your self-hosted Navidrome / Subsonic server.",
      "integ.nd_url": "Server URL",
      "integ.nd_user": "Username (Optional — for classic Subsonic login)",
      "integ.nd_user_ph": "Leave blank when using an API Key directly",
      "integ.nd_secret": "API Key / Password",
      "integ.nd_secret_ph": "Paste your Navidrome API key or password",
      "integ.nd_secret_saved": "•••••••• (saved — leave blank to keep current)",
      "integ.nd_format": "Streaming Quality",
      "integ.test_conn": "Test Connection",
      "integ.testing": "Testing...",
      "integ.save_connect": "Save & Connect",
      "integ.disconnect": "Disconnect",
      "integ.save": "Save",
      "integ.spotify_soon": "Import Spotify playlists to play via YouTube Music.",
      "integ.phase_2": "Phase 2",
      "integ.discord_short_desc": "Show currently playing track on your Discord profile.",
      "integ.discord_desc": "Automatically displays song title, artist, album art, and elapsed time on Discord.",
      "integ.discord_app_id": "Custom Discord Application ID (Optional)",
      "integ.discord_app_id_ph": "Leave blank to use default Resonance App ID",
      "integ.yt_share": "Share Listening Activity to YouTube",
      "integ.yt_share_desc": "Songs you play here go to your YouTube Music history and shape your recommendations.",
      "integ.yt_premium": "YouTube Premium Audio",
      "integ.yt_premium_desc": "I have Premium: stream higher-quality ~256 kbps Opus/AAC instead of standard 160 kbps. Applies from the next song.",
      "navidrome.not_connected": "Navidrome is not connected. Configure it in Settings → Account & Integrations → Navidrome.",
      "navidrome.loading": "Loading Navidrome library...",
      "navidrome.empty": "No songs or albums found on your Navidrome server.",
      "navidrome.search_placeholder": "Search songs or albums in Navidrome...",
      "navidrome.recent_albums": "Recently Added Albums",
      "navidrome.frequent_albums": "Frequently Played",
      "navidrome.songs": "Songs",
    },
  };

  function getLanguage() {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved === "en" || saved === "id") return saved;
    } catch (_) {}
    return "id";
  }

  function t(key, vars) {
    const lang = getLanguage();
    let str = STRINGS[lang]?.[key] ?? STRINGS.id[key] ?? key;
    if (vars && typeof vars === "object") {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll(`{${k}}`, String(v ?? ""));
      }
    }
    return str;
  }

  function applyStaticI18n() {
    const lang = getLanguage();
    document.documentElement.lang = lang;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key) el.textContent = t(key);
    });
    document.querySelectorAll("[data-i18n-title]").forEach((el) => {
      const key = el.getAttribute("data-i18n-title");
      if (key) el.setAttribute("title", t(key));
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      if (key) el.setAttribute("placeholder", t(key));
    });
  }

  function setLanguage(lang) {
    const normalized = lang === "en" ? "en" : "id";
    try {
      localStorage.setItem(LANG_KEY, normalized);
    } catch (_) {}
    applyStaticI18n();
    window.onLanguageChanged?.(normalized);
    return normalized;
  }

  window.t = t;
  window.getLanguage = getLanguage;
  window.setLanguage = setLanguage;
  window.applyStaticI18n = applyStaticI18n;
})();
