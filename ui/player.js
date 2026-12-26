// Player Bar bawah + pemutaran audio lewat proxy Rust `/stream/<track_id>`
// - Tersembunyi jika user belum pernah memutar lagu sama sekali.
// - Menyimpan lagu & posisi terakhir ke localStorage agar saat app dibuka ulang
//   bekas pemutaran terakhir tetap tampil dan langsung bisa di-play.
(function () {
  const STORAGE_KEY = "resonance:last_playback";
  const HISTORY_KEY = "resonance:play_history";
  const MAX_HISTORY = 24;

  const mainArea = document.querySelector(".main-area");
  const playerDock = document.getElementById("player-dock");
  const audio = document.getElementById("audio-player");
  const coverBox = document.getElementById("player-cover");
  const titleEl = document.getElementById("player-title");
  const artistEl = document.getElementById("player-artist");
  const playBtn = document.getElementById("player-play");
  const prevBtn = document.getElementById("player-prev");
  const nextBtn = document.getElementById("player-next");
  const seekBar = document.getElementById("player-seek");
  const currentTimeEl = document.getElementById("player-current-time");
  const durationEl = document.getElementById("player-duration");
  const muteBtn = document.getElementById("player-mute");
  const volumeBar = document.getElementById("player-volume");

  let queue = [];
  let currentIndex = -1;
  let currentTrack = null;
  let isSeeking = false;
  let lastVolume = 0.8;
  let loadedTrackId = null;
  let pendingSeekTime = 0;
  let lastSaveMs = 0;
  const prefetchedIds = new Set();

  function showPlayerBar() {
    if (playerDock && playerDock.hidden) {
      playerDock.hidden = false;
    }
    mainArea?.classList.add("has-player");
  }

  function savePlaybackState(force) {
    if (!currentTrack) return;
    const now = Date.now();
    if (!force && now - lastSaveMs < 2000) return;
    lastSaveMs = now;

    const position =
      loadedTrackId === currentTrack.id && Number.isFinite(audio.currentTime)
        ? audio.currentTime
        : pendingSeekTime;

    const payload = {
      track: currentTrack,
      queue: queue.slice(0, 30),
      currentIndex: Math.max(0, Math.min(currentIndex, 29)),
      position,
      volume: audio ? audio.volume : lastVolume,
    };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {
      // Abaikan jika storage tidak tersedia
    }
  }

  function prefetchTrack(trackId) {
    if (!trackId || prefetchedIds.has(trackId)) return;
    prefetchedIds.add(trackId);
    if (window.sendToRust) {
      window.sendToRust({ action: "prefetch_track", id: trackId });
    }
  }

  if (audio) audio.volume = lastVolume;

  function formatTime(secs) {
    if (!Number.isFinite(secs) || secs < 0) return "0:00";
    const total = Math.floor(secs);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function setButtonIcon(btn, iconName) {
    if (!btn) return;
    btn.innerHTML = `<i data-lucide="${iconName}"></i>`;
    if (window.lucide) window.lucide.createIcons();
  }

  function highlightActiveTrack() {
    const id = currentTrack?.id || "";
    document.querySelectorAll(".song-card, .track-row, .recent-hero, .row-card").forEach((el) => {
      el.classList.toggle("playing", Boolean(id) && el.dataset.trackId === id);
    });
  }

  function updateNowPlayingUI(track) {
    if (!track) return;
    showPlayerBar();
    titleEl.textContent = track.title || "Untitled";
    artistEl.textContent = track.artist || "Unknown Artist";
    const hasLabel = track.duration_label && track.duration_label !== "—";
    durationEl.textContent = hasLabel
      ? track.duration_label
      : track.duration > 0
        ? formatTime(track.duration)
        : "0:00";

    const coverTag = track.cover_url
      ? `<img class="cover-img" src="${track.cover_url}" alt="" referrerpolicy="no-referrer" onerror="this.remove()" />`
      : "";
    coverBox.innerHTML = `
      <i data-lucide="music"></i>
      ${coverTag}
    `;
    if (window.lucide) window.lucide.createIcons();
    highlightActiveTrack();

    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: track.title || "Untitled",
          artist: track.artist || "YouTube Music",
          album: track.album || "",
          artwork: track.cover_url ? [{ src: track.cover_url, sizes: "300x300", type: "image/jpeg" }] : [],
        });
      } catch (_) {
        // Abaikan jika MediaMetadata tidak didukung
      }
    }
  }

  function startAudioForCurrentTrack(resumeAtSeconds) {
    if (!currentTrack) return;
    pendingSeekTime = Number.isFinite(resumeAtSeconds) && resumeAtSeconds > 0 ? resumeAtSeconds : 0;
    loadedTrackId = currentTrack.id;

    artistEl.textContent = "Memuat audio...";
    if (pendingSeekTime === 0) {
      currentTimeEl.textContent = "0:00";
      seekBar.value = 0;
    }

    audio.src = `stream/${encodeURIComponent(currentTrack.id)}`;
    audio.play().catch((err) => {
      console.error("Gagal memutar audio:", err);
      artistEl.textContent = "Gagal memutar lagu (coba lagu lain atau login)";
      setButtonIcon(playBtn, "play");
    });

    // Prefetch lagu berikutnya supaya tombol Next terasa instan
    if (queue.length > 1) {
      const nextTrack = queue[(currentIndex + 1) % queue.length];
      prefetchTrack(nextTrack?.id);
    }

    savePlaybackState(true);
  }

  function loadPlayHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function recordPlayHistory(track) {
    if (!track?.id) return;
    const now = Date.now();
    const list = loadPlayHistory();
    const existingIdx = list.findIndex((item) => item.id === track.id);
    if (existingIdx !== -1) {
      const prev = list[existingIdx];
      list.splice(existingIdx, 1);
      list.unshift({
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: track.duration,
        duration_label: track.duration_label,
        cover_url: track.cover_url,
        play_count: (prev.play_count || 1) + 1,
        last_played_at: now,
      });
    } else {
      list.unshift({
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: track.duration,
        duration_label: track.duration_label,
        cover_url: track.cover_url,
        play_count: 1,
        last_played_at: now,
      });
    }

    // Urutkan berdasarkan kombinasi frekuensi putar & waktu terakhir diputar
    list.sort((a, b) => {
      const countDiff = (b.play_count || 1) - (a.play_count || 1);
      if (countDiff !== 0) return countDiff;
      return (b.last_played_at || 0) - (a.last_played_at || 0);
    });

    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX_HISTORY)));
    } catch (_) {
      // Abaikan jika storage penuh
    }
  }

  window.getRecentTracks = function () {
    return loadPlayHistory();
  };

  function playTrackFromQueue(index) {
    if (index < 0 || index >= queue.length) return;
    currentIndex = index;
    currentTrack = queue[index];
    recordPlayHistory(currentTrack);
    updateNowPlayingUI(currentTrack);
    startAudioForCurrentTrack(0);
  }

  // API global agar halaman mana pun bisa memanggil pemutar lagu
  window.playTrackById = function (trackId, sourceList) {
    const state = window.__appState || {};
    let list =
      Array.isArray(sourceList) && sourceList.length > 0
        ? sourceList
        : window.currentPage === "Discover"
          ? state.search_results || []
          : window.currentPage === "New Releases"
            ? state.new_releases || []
            : window.currentPage === "Playlist"
              ? state.playlist_tracks || []
              : window.currentPage === "AI Playlist"
                ? state.active_ai_playlist?.tracks || []
                : state.tracks || [];

    let idx = list.findIndex((t) => t.id === trackId);
    if (idx === -1 && Array.isArray(state.home_sections)) {
      for (const sec of state.home_sections) {
        const secTracks = Array.isArray(sec?.tracks) ? sec.tracks : [];
        const secIdx = secTracks.findIndex((t) => t.id === trackId);
        if (secIdx !== -1) {
          list = secTracks;
          idx = secIdx;
          break;
        }
      }
    }
    if (idx === -1) {
      const recent = loadPlayHistory();
      const recentIdx = recent.findIndex((t) => t.id === trackId);
      if (recentIdx !== -1) {
        list = recent;
        idx = recentIdx;
      }
    }
    if (idx === -1) return;

    queue = list;
    playTrackFromQueue(idx);
  };

  window.highlightActiveTrack = highlightActiveTrack;

  // Event delegation: klik kartu lagu atau baris lagu di Home / Discover / Playlist / AI Playlist
  document.addEventListener("click", (event) => {
    const cardOrRow = event.target.closest(
      ".song-card[data-track-id], .track-row[data-track-id], .recent-hero[data-track-id], .row-card[data-track-id]"
    );
    if (!cardOrRow) return;
    window.playTrackById(cardOrRow.dataset.trackId);
  });

  playBtn?.addEventListener("click", () => {
    if (!currentTrack) return;

    // Jika ini lagu terakhir yang dipulihkan dari sesi sebelumnya (belum di-load ke <audio>)
    if (loadedTrackId !== currentTrack.id || !audio.src) {
      startAudioForCurrentTrack(pendingSeekTime);
      return;
    }

    if (audio.paused) {
      audio.play().catch((err) => console.error(err));
    } else {
      audio.pause();
    }
  });

  prevBtn?.addEventListener("click", () => {
    if (queue.length === 0) return;
    if (loadedTrackId === currentTrack?.id && audio.currentTime > 3) {
      audio.currentTime = 0;
      savePlaybackState(true);
      return;
    }
    const prevIdx = (currentIndex - 1 + queue.length) % queue.length;
    playTrackFromQueue(prevIdx);
  });

  nextBtn?.addEventListener("click", () => {
    if (queue.length === 0) return;
    const nextIdx = (currentIndex + 1) % queue.length;
    playTrackFromQueue(nextIdx);
  });

  audio?.addEventListener("loadedmetadata", () => {
    if (pendingSeekTime > 0 && Number.isFinite(audio.duration) && pendingSeekTime < audio.duration - 1) {
      audio.currentTime = pendingSeekTime;
    }
    pendingSeekTime = 0;
  });

  audio?.addEventListener("waiting", () => {
    if (currentTrack) artistEl.textContent = "Memuat audio...";
  });
  audio?.addEventListener("playing", () => {
    if (currentTrack) artistEl.textContent = currentTrack.artist || "YouTube Music";
    setButtonIcon(playBtn, "pause");
  });
  audio?.addEventListener("play", () => {
    setButtonIcon(playBtn, "pause");
    window.sendToRust?.({ action: "playback_state", is_playing: true });
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing";
  });
  audio?.addEventListener("pause", () => {
    setButtonIcon(playBtn, "play");
    window.sendToRust?.({ action: "playback_state", is_playing: false });
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused";
    savePlaybackState(true);
  });
  audio?.addEventListener("error", () => {
    artistEl.textContent = "Gagal memuat audio (coba lagi atau login)";
    setButtonIcon(playBtn, "play");
  });
  audio?.addEventListener("ended", () => {
    if (queue.length > 0) {
      const nextIdx = (currentIndex + 1) % queue.length;
      playTrackFromQueue(nextIdx);
    }
  });

  audio?.addEventListener("timeupdate", () => {
    if (isSeeking) return;
    const total = Number.isFinite(audio.duration) && audio.duration > 0
      ? audio.duration
      : currentTrack?.duration || 0;
    currentTimeEl.textContent = formatTime(audio.currentTime);
    if (total > 0) {
      durationEl.textContent = formatTime(total);
      seekBar.value = Math.min(100, (audio.currentTime / total) * 100);
    }
    savePlaybackState(false);
  });

  seekBar?.addEventListener("input", () => {
    isSeeking = true;
    const total = Number.isFinite(audio.duration) && audio.duration > 0
      ? audio.duration
      : currentTrack?.duration || 0;
    if (total > 0) {
      currentTimeEl.textContent = formatTime((Number(seekBar.value) / 100) * total);
    }
  });

  seekBar?.addEventListener("change", () => {
    const total = Number.isFinite(audio.duration) && audio.duration > 0
      ? audio.duration
      : currentTrack?.duration || 0;
    if (total > 0) {
      const targetTime = (Number(seekBar.value) / 100) * total;
      if (loadedTrackId === currentTrack?.id && audio.src) {
        audio.currentTime = targetTime;
      } else {
        pendingSeekTime = targetTime;
      }
      savePlaybackState(true);
    }
    isSeeking = false;
  });

  function updateVolumeIcon() {
    if (audio.muted || audio.volume === 0) {
      setButtonIcon(muteBtn, "volume-x");
    } else if (audio.volume < 0.5) {
      setButtonIcon(muteBtn, "volume-1");
    } else {
      setButtonIcon(muteBtn, "volume-2");
    }
  }

  volumeBar?.addEventListener("input", () => {
    const vol = Number(volumeBar.value) / 100;
    audio.volume = vol;
    audio.muted = vol === 0;
    if (vol > 0) lastVolume = vol;
    updateVolumeIcon();
    savePlaybackState(false);
  });

  muteBtn?.addEventListener("click", () => {
    if (audio.muted || audio.volume === 0) {
      audio.muted = false;
      audio.volume = lastVolume || 0.8;
      volumeBar.value = Math.round(audio.volume * 100);
    } else {
      lastVolume = audio.volume;
      audio.muted = true;
      volumeBar.value = 0;
    }
    updateVolumeIcon();
    savePlaybackState(true);
  });

  window.addEventListener("beforeunload", () => savePlaybackState(true));

  // Pulihkan bekas lagu terakhir saat app dibuka (kalau pernah memutar lagu sebelumnya).
  // Jika belum pernah memutar apa-apa, player-dock tetap tersembunyi (`hidden`).
  function restoreLastPlayback() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved?.track?.id) return;

      currentTrack = saved.track;
      queue = Array.isArray(saved.queue) && saved.queue.length > 0 ? saved.queue : [saved.track];
      currentIndex = Number.isInteger(saved.currentIndex) ? saved.currentIndex : 0;
      pendingSeekTime = Number.isFinite(saved.position) && saved.position > 0 ? saved.position : 0;

      if (Number.isFinite(saved.volume)) {
        lastVolume = Math.max(0, Math.min(1, saved.volume));
        if (audio) audio.volume = lastVolume;
        if (volumeBar) volumeBar.value = Math.round(lastVolume * 100);
        updateVolumeIcon();
      }

      updateNowPlayingUI(currentTrack);

      const total = currentTrack.duration || 0;
      currentTimeEl.textContent = formatTime(pendingSeekTime);
      if (total > 0) {
        seekBar.value = Math.min(100, (pendingSeekTime / total) * 100);
      }

      // Hangatkan URL stream di background agar saat tombol Play diklik langsung jalan!
      setTimeout(() => prefetchTrack(currentTrack.id), 300);
    } catch (_) {
      // Abaikan jika data storage rusak
    }
  }

  // Callback dari Windows Taskbar Thumbnail Toolbar (hover icon di taskbar)
  window.onTaskbarMediaAction = function (action) {
    if (action === "prev") {
      prevBtn?.click();
    } else if (action === "next") {
      nextBtn?.click();
    } else if (action === "play_pause") {
      playBtn?.click();
    }
  };

  if ("mediaSession" in navigator) {
    try {
      navigator.mediaSession.setActionHandler("play", () => {
        if (audio?.paused) playBtn?.click();
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        if (audio && !audio.paused) playBtn?.click();
      });
      navigator.mediaSession.setActionHandler("previoustrack", () => prevBtn?.click());
      navigator.mediaSession.setActionHandler("nexttrack", () => nextBtn?.click());
    } catch (_) {
      // Abaikan jika handler tertentu tidak didukung
    }
  }

  restoreLastPlayback();
})();
