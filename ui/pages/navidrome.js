(function () {
  let activeCollectionId = null;

  function escapeHtml(text) {
    return String(text ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function coverTag(url) {
    const src = (url || "").trim();
    if (!src) return "";
    return `<img class="cover-img" src="${escapeHtml(src)}" alt="" loading="lazy" onerror="this.remove()" />`;
  }

  function renderTrackRows(tracks) {
    const tr = window.t || ((k) => k);
    return `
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
                    ${coverTag(t.cover_url)}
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
    `;
  }

  function renderCardGrid(title, items, icon) {
    if (!Array.isArray(items) || items.length === 0) return "";
    return `
      <section class="home-section">
        <div class="section-header">
          <h2 class="section-title">${escapeHtml(title)}</h2>
        </div>
        <div class="releases-grid">
          ${items
            .map(
              (item) => `
                <article class="song-card" role="button" tabindex="0" data-nd-col-id="${escapeHtml(item.id)}" data-nd-col-title="${escapeHtml(item.title)}">
                  <div class="cover-art">
                    <i data-lucide="${icon}" class="cover-icon"></i>
                    ${coverTag(item.cover_url)}
                  </div>
                  <div class="song-title">${escapeHtml(item.title)}</div>
                  <div class="song-artist">${escapeHtml(item.subtitle || "")}</div>
                </article>
              `
            )
            .join("")}
        </div>
      </section>
    `;
  }

  window.resetNavidromeView = function () {
    activeCollectionId = null;
  };

  window.renderNavidromePage = function (container, appState) {
    if (!container) return;
    const state = appState || window.__appState || {};
    const tr = window.t || ((k) => k);
    const connected = Boolean(state.integrations?.navidrome_connected);

    if (!connected) {
      container.innerHTML = `
        <div class="home-header">
          <h1 class="title-page">Navidrome</h1>
        </div>
        <div class="home-empty">${escapeHtml(tr("navidrome.not_connected"))}</div>
      `;
      return;
    }

    // Collection detail view (Album or Playlist)
    if (activeCollectionId) {
      const tracks = Array.isArray(state.navidrome_collection_tracks)
        ? state.navidrome_collection_tracks
        : [];
      const title = state.navidrome_collection_title || "Navidrome";

      const actionsHtml =
        tracks.length > 0 && !state.is_loading_navidrome_collection
          ? `
            <div class="playlist-actions">
              <button type="button" class="playlist-play-btn" id="nd-col-play">
                <i data-lucide="play"></i>
                <span>${escapeHtml(tr("common.play"))}</span>
              </button>
              <button type="button" class="playlist-action-btn" id="nd-col-shuffle">
                <i data-lucide="shuffle"></i>
                <span>${escapeHtml(tr("common.shuffle"))}</span>
              </button>
            </div>
          `
          : "";

      const bodyHtml = state.is_loading_navidrome_collection
        ? `<div class="home-empty">${escapeHtml(tr("navidrome.loading"))}</div>`
        : tracks.length === 0
          ? `<div class="home-empty">${escapeHtml(tr("playlist.empty"))}</div>`
          : renderTrackRows(tracks);

      container.innerHTML = `
        <div class="artist-topbar">
          <button type="button" class="artist-back-btn" id="nd-back-btn">
            <i data-lucide="arrow-left"></i>
            <span>Navidrome</span>
          </button>
        </div>
        <div class="home-header" style="align-items:flex-start;flex-direction:column;gap:8px;">
          <h1 class="title-page" style="margin:0;">${escapeHtml(title)}</h1>
          ${actionsHtml}
        </div>
        ${bodyHtml}
      `;

      document.getElementById("nd-back-btn")?.addEventListener("click", () => {
        activeCollectionId = null;
        window.renderNavidromePage(container, window.__appState || state);
      });
      document.getElementById("nd-col-play")?.addEventListener("click", () => {
        window.playTrackList?.(tracks, { shuffle: false });
      });
      document.getElementById("nd-col-shuffle")?.addEventListener("click", () => {
        window.playTrackList?.(tracks, { shuffle: true });
      });

      if (window.lucide) window.lucide.createIcons();
      if (window.highlightActiveTrack) window.highlightActiveTrack();
      return;
    }

    const home = state.navidrome_home || {};
    const query = (state.navidrome_search_query || "").trim();
    const searchRes = state.navidrome_search_results || {};

    let bodyHtml = "";
    if (query) {
      if (state.is_searching_navidrome) {
        bodyHtml = `<div class="home-empty">${escapeHtml(tr("navidrome.loading"))}</div>`;
      } else {
        const sSongs = Array.isArray(searchRes.songs) ? searchRes.songs : [];
        const sAlbums = Array.isArray(searchRes.albums) ? searchRes.albums : [];
        bodyHtml =
          sSongs.length === 0 && sAlbums.length === 0
            ? `<div class="home-empty">${escapeHtml(tr("discover.no_results", { query }))}</div>`
            : `
              ${renderCardGrid(tr("artists.albums"), sAlbums, "disc-3")}
              ${
                sSongs.length > 0
                  ? `<section class="home-section"><div class="section-header"><h2 class="section-title">${escapeHtml(tr("navidrome.songs"))}</h2></div>${renderTrackRows(sSongs)}</section>`
                  : ""
              }
            `;
      }
    } else if (state.is_loading_navidrome && !(home.songs?.length || home.recent_albums?.length)) {
      bodyHtml = `<div class="home-empty">${escapeHtml(tr("navidrome.loading"))}</div>`;
    } else if (state.navidrome_error) {
      bodyHtml = `<div class="home-banner error"><span>${escapeHtml(state.navidrome_error)}</span></div>`;
    } else {
      const songs = Array.isArray(home.songs) ? home.songs : [];
      bodyHtml = `
        ${renderCardGrid(tr("nav.playlist"), home.playlists, "list-music")}
        ${renderCardGrid(tr("navidrome.recent_albums"), home.recent_albums, "disc-3")}
        ${renderCardGrid(tr("navidrome.frequent_albums"), home.frequent_albums, "disc-3")}
        ${
          songs.length > 0
            ? `<section class="home-section"><div class="section-header"><h2 class="section-title">${escapeHtml(tr("navidrome.songs"))}</h2></div>${renderTrackRows(songs)}</section>`
            : ""
        }
      `;
      if (!bodyHtml.trim()) {
        bodyHtml = `<div class="home-empty">${escapeHtml(tr("navidrome.empty"))}</div>`;
      }
    }

    container.innerHTML = `
      <div class="home-header">
        <h1 class="title-page">Navidrome</h1>
        <button class="refresh-btn" id="nd-refresh-btn" title="${escapeHtml(tr("common.refresh"))}">
          <i data-lucide="refresh-cw"></i>
          <span>${escapeHtml(tr("common.refresh"))}</span>
        </button>
      </div>

      <form class="search-bar" id="nd-search-form" autocomplete="off">
        <i data-lucide="search" class="search-icon"></i>
        <input
          id="nd-search-input"
          class="search-input"
          type="text"
          placeholder="${escapeHtml(tr("navidrome.search_placeholder"))}"
          value="${escapeHtml(query)}"
        />
        <button type="submit" class="search-submit-btn">${escapeHtml(tr("common.search"))}</button>
      </form>

      ${bodyHtml}
    `;

    document.getElementById("nd-refresh-btn")?.addEventListener("click", () => {
      window.sendToRust?.({ action: "search_navidrome", query: "" });
      window.sendToRust?.({ action: "load_navidrome_home" });
    });

    document.getElementById("nd-search-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = (document.getElementById("nd-search-input")?.value || "").trim();
      window.sendToRust?.({ action: "search_navidrome", query: val });
    });

    container.querySelectorAll("[data-nd-col-id]").forEach((card) => {
      const openCol = () => {
        const id = card.dataset.ndColId;
        const title = card.dataset.ndColTitle || "Navidrome";
        if (!id) return;
        activeCollectionId = id;
        window.sendToRust?.({ action: "load_navidrome_collection", id, title });
      };
      card.addEventListener("click", openCol);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openCol();
        }
      });
    });

    if (window.lucide) window.lucide.createIcons();
    if (window.highlightActiveTrack) window.highlightActiveTrack();
  };
})();
