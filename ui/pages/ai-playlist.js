(function () {
  const QUICK_PROMPTS = [
    "Lagu santai buat ngoding malam hari",
    "Pop upbeat buat olahraga & semangat",
    "Lagu galau akustik saat hujan sore",
    "Indie & R&B chill untuk road trip",
  ];

  let lastContainer = null;

  function escapeHtml(text) {
    return String(text ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function renderSkeletonRows() {
    const rows = Array.from({ length: 6 })
      .map(
        () => `
          <div class="skeleton-row">
            <div class="skeleton skeleton-line" style="height:10px;width:16px;margin:0 auto;"></div>
            <div class="track-main">
              <div class="skeleton skeleton-thumb"></div>
              <div style="flex:1;min-width:0;">
                <div class="skeleton skeleton-line" style="width:55%;"></div>
                <div class="skeleton skeleton-line short" style="width:35%;margin:0;"></div>
              </div>
            </div>
            <div class="skeleton skeleton-line" style="width:70%;margin:0;"></div>
            <div class="skeleton skeleton-line" style="width:36px;margin:0 0 0 auto;"></div>
          </div>
        `
      )
      .join("");

    return `
      <div class="home-banner">Gemini sedang merancang playlist & mencocokkan lagu di YouTube Music...</div>
      <div class="track-list">${rows}</div>
    `;
  }

  function renderResult(playlist) {
    if (!playlist) {
      return `
        <div class="home-empty">
          Tulis mood atau aktivitas di atas (atau pilih salah satu saran cepat), lalu klik <b>Generate with Gemini</b>.
        </div>
      `;
    }

    const tr = window.t || ((k) => k);
    const tracks = Array.isArray(playlist.tracks) ? playlist.tracks : [];
    const heroArt = window.renderPlaylistArtwork
      ? window.renderPlaylistArtwork("", tracks, "lg", "wand-2")
      : "";
    return `
      <section class="home-section">
        <div class="playlist-hero">
          ${heroArt}
          <div class="playlist-hero-meta">
            <span class="playlist-hero-label">AI Playlist</span>
            <h2 class="title-page">${escapeHtml(playlist.title)}</h2>
            <div class="ai-prompt-caption">Prompt: "${escapeHtml(playlist.prompt)}"</div>
            <div class="ai-result-actions">
              <button class="ai-play-all-btn" id="ai-play-all-btn">
                <i data-lucide="play"></i>
                <span>${escapeHtml(tr("common.play"))}</span>
              </button>
              <button class="refresh-btn" id="ai-delete-btn" title="Hapus AI playlist ini">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          </div>
        </div>
        <div class="track-list-header">
          <span class="col-num">#</span>
          <span>${escapeHtml(tr("common.title"))}</span>
          <span class="col-album">${escapeHtml(tr("common.album"))}</span>
          <span class="col-duration"><i data-lucide="clock"></i></span>
        </div>
        <div class="track-list">
          ${tracks
            .map(
              (t, idx) => `
                <div class="track-row" data-track-id="${escapeHtml(t.id)}">
                  <div class="track-index">
                    <span class="track-num">${idx + 1}</span>
                    <i data-lucide="play" class="track-play-icon"></i>
                  </div>
                  <div class="track-main">
                    <div class="track-thumb">
                      <i data-lucide="music"></i>
                      ${`<img class="cover-img" src="${escapeHtml(t.cover_url || `https://i.ytimg.com/vi/${encodeURIComponent(t.id)}/hqdefault.jpg`)}" alt="" referrerpolicy="no-referrer" onerror="if(!this.dataset.fb){this.dataset.fb=1;this.src='https://i.ytimg.com/vi/${encodeURIComponent(t.id)}/hqdefault.jpg';}else{this.remove();}" />`}
                    </div>
                    <div class="track-meta">
                      <div class="track-title">${escapeHtml(t.title)}</div>
                      <div class="track-artist">${escapeHtml(t.artist)}</div>
                    </div>
                  </div>
                  <div class="track-album">${escapeHtml(t.album)}</div>
                  <div class="track-duration">${escapeHtml(t.duration_label)}</div>
                </div>
              `
            )
            .join("")}
        </div>
      </section>
    `;
  }

  window.renderAiPlaylistPage = function (container, appState) {
    if (!container) return;
    lastContainer = container;

    const state = appState || window.__appState || {
      active_ai_playlist: null,
      is_generating_ai: false,
      ai_error: null,
    };

    const existingPrompt =
      document.getElementById("ai-prompt-input")?.value ??
      state.active_ai_playlist?.prompt ??
      "";
    const existingCount = document.getElementById("ai-track-count")?.value ?? "8";

    const chipsHtml = QUICK_PROMPTS.map(
      (p) => `<button type="button" class="ai-chip" data-prompt="${escapeHtml(p)}">${escapeHtml(p)}</button>`
    ).join("");

    const errorHtml = state.ai_error
      ? `<div class="home-banner error"><span>${escapeHtml(state.ai_error)}</span></div>`
      : "";

    const bodyHtml = state.is_generating_ai
      ? renderSkeletonRows()
      : renderResult(state.active_ai_playlist);

    const tr = window.t || ((k) => k);
    container.innerHTML = `
      <div class="home-header">
        <div class="section-title-group">
          <h1 class="title-page">${escapeHtml(tr("nav.ai_generator"))}</h1>
          <span class="section-badge">Gemini</span>
        </div>
      </div>

      <form class="ai-form" id="ai-playlist-form">
        <div class="ai-input-row">
          <input
            id="ai-prompt-input"
            class="ai-prompt-input"
            type="text"
            placeholder="Ceritakan mood, genre, atau aktivitasmu..."
            value="${escapeHtml(existingPrompt)}"
            ${state.is_generating_ai ? "disabled" : ""}
          />
          <select id="ai-track-count" class="ai-select" ${state.is_generating_ai ? "disabled" : ""}>
            <option value="6" ${existingCount === "6" ? "selected" : ""}>6 lagu</option>
            <option value="8" ${existingCount === "8" ? "selected" : ""}>8 lagu</option>
            <option value="12" ${existingCount === "12" ? "selected" : ""}>12 lagu</option>
          </select>
          <button type="submit" class="ai-generate-btn" ${state.is_generating_ai ? "disabled" : ""}>
            <i data-lucide="wand-2"></i>
            <span>${state.is_generating_ai ? "Generating..." : "Generate"}</span>
          </button>
        </div>
        <div class="ai-chips">${chipsHtml}</div>
      </form>

      ${errorHtml}
      ${bodyHtml}
    `;

    const form = document.getElementById("ai-playlist-form");
    const input = document.getElementById("ai-prompt-input");
    const countSel = document.getElementById("ai-track-count");

    form?.addEventListener("submit", (event) => {
      event.preventDefault();
      const prompt = input.value.trim();
      const count = Number(countSel.value) || 8;
      if (!prompt) {
        input.focus();
        return;
      }
      if (window.sendToRust) {
        window.sendToRust({ action: "generate_ai_playlist", prompt, count });
      }
    });

    container.querySelectorAll(".ai-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        if (state.is_generating_ai) return;
        input.value = chip.dataset.prompt || "";
        input.focus();
      });
    });

    document.getElementById("ai-play-all-btn")?.addEventListener("click", () => {
      const tracks = state.active_ai_playlist?.tracks || [];
      if (tracks.length > 0 && window.playTrackById) {
        window.playTrackById(tracks[0].id, tracks);
      }
    });

    document.getElementById("ai-delete-btn")?.addEventListener("click", () => {
      const id = state.active_ai_playlist?.id;
      if (id && window.sendToRust) {
        window.sendToRust({ action: "delete_ai_playlist", id });
      }
    });

    if (window.lucide) window.lucide.createIcons();
    if (window.highlightActiveTrack) window.highlightActiveTrack();
  };

  window.updateAiPlaylistPage = function (appState) {
    if (lastContainer && window.currentPage === "AI Playlist") {
      window.renderAiPlaylistPage(lastContainer, appState);
    }
  };
})();
