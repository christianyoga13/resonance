// Player Bar bawah + pemutaran audio lewat proxy Rust `/stream/<track_id>`
(function () {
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
  const prefetchedIds = new Set();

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
    document.querySelectorAll(".song-card, .track-row").forEach((el) => {
      el.classList.toggle("playing", Boolean(id) && el.dataset.trackId === id);
    });
  }

  function updateNowPlayingUI(track) {
    if (!track) return;
    titleEl.textContent = track.title || "Untitled";
    artistEl.textContent = track.artist || "Unknown Artist";
    durationEl.textContent = track.duration_label || formatTime(track.duration);

    const coverTag = track.cover_url
      ? `<img class="cover-img" src="${track.cover_url}" alt="" referrerpolicy="no-referrer" onerror="this.remove()" />`
      : "";
    coverBox.innerHTML = `
      <i data-lucide="music"></i>
      ${coverTag}
    `;
    if (window.lucide) window.lucide.createIcons();
    highlightActiveTrack();
  }

  function playTrackFromQueue(index) {
    if (index < 0 || index >= queue.length) return;
    currentIndex = index;
    currentTrack = queue[index];
    updateNowPlayingUI(currentTrack);

    artistEl.textContent = "Memuat audio...";
    currentTimeEl.textContent = "0:00";
    seekBar.value = 0;

    audio.src = `stream/${encodeURIComponent(currentTrack.id)}`;
    audio.play().catch((err) => {
      console.error("Gagal memutar audio:", err);
      artistEl.textContent = "Gagal memutar lagu (coba lagu lain atau pasang cookies.txt)";
      setButtonIcon(playBtn, "play");
    });

    // Prefetch lagu berikutnya supaya tombol Next terasa instan
    if (queue.length > 1) {
      const nextTrack = queue[(currentIndex + 1) % queue.length];
      prefetchTrack(nextTrack?.id);
    }
  }

  // API global agar halaman mana pun bisa memanggil pemutar lagu
  window.playTrackById = function (trackId, sourceList) {
    const state = window.__appState || {};
    const list =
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

    const idx = list.findIndex((t) => t.id === trackId);
    if (idx === -1) return;

    queue = list;
    playTrackFromQueue(idx);
  };

  window.highlightActiveTrack = highlightActiveTrack;

  // Event delegation: klik kartu lagu atau baris lagu di Home / Discover
  document.addEventListener("click", (event) => {
    const cardOrRow = event.target.closest(".song-card[data-track-id], .track-row[data-track-id]");
    if (!cardOrRow) return;
    window.playTrackById(cardOrRow.dataset.trackId);
  });

  playBtn?.addEventListener("click", () => {
    if (!currentTrack) {
      const tracks = window.__appState?.tracks || [];
      if (tracks.length > 0) {
        queue = tracks;
        playTrackFromQueue(0);
      }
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
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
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

  audio?.addEventListener("waiting", () => {
    if (currentTrack) artistEl.textContent = "Memuat audio...";
  });
  audio?.addEventListener("playing", () => {
    if (currentTrack) artistEl.textContent = currentTrack.artist || "YouTube Music";
    setButtonIcon(playBtn, "pause");
  });
  audio?.addEventListener("play", () => setButtonIcon(playBtn, "pause"));
  audio?.addEventListener("pause", () => setButtonIcon(playBtn, "play"));
  audio?.addEventListener("error", () => {
    artistEl.textContent = "Gagal memuat audio (cek terminal atau cookies.txt)";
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
      audio.currentTime = (Number(seekBar.value) / 100) * total;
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
  });
})();
