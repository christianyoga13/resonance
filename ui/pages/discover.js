(function () {
  let resultsEl = null;
  let debounceTimer = null;

  function escapeHtml(text) {
    return String(text ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function coverImgTag(url, videoId) {
    const src = url || (videoId ? `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg` : "");
    if (!src) return "";
    const fallback = videoId
      ? `if(!this.dataset.fb){this.dataset.fb=1;this.src='https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg';}else{this.remove();}`
      : "this.remove()";
    return `<img class="cover-img" src="${escapeHtml(src)}" alt="" referrerpolicy="no-referrer" onerror="${fallback}" />`;
  }

  function renderTrackRow(track, idx) {
    return `
      <div class="track-row" data-track-id="${escapeHtml(track.id)}">
        <div class="track-index">
          <span class="track-num">${idx + 1}</span>
          <i data-lucide="play" class="track-play-icon"></i>
        </div>
        <div class="track-main">
          <div class="track-thumb">
            <i data-lucide="music"></i>
            ${coverImgTag(track.cover_url, track.id)}
          </div>
          <div class="track-meta">
            <div class="track-title">${escapeHtml(track.title)}</div>
            <div class="track-artist">${escapeHtml(track.artist)}</div>
          </div>
        </div>
        <div class="track-album">${escapeHtml(track.album)}</div>
        <div class="track-duration">${escapeHtml(track.duration_label)}</div>
      </div>
    `;
  }

  function renderCategoryCard(item) {
    return `
      <div
        class="genre-card"
        role="button"
        tabindex="0"
        data-category-params="${escapeHtml(item.params)}"
        data-category-title="${escapeHtml(item.title)}"
      >
        <div class="genre-name">${escapeHtml(item.title)}</div>
        <div class="genre-card-art">
          <i data-lucide="disc-3"></i>
          ${coverImgTag(item.cover_url)}
        </div>
      </div>
    `;
  }

  function renderPlaylistCard(pl) {
    return `
      <div
        class="song-card"
        role="button"
        tabindex="0"
        data-discover-playlist-id="${escapeHtml(pl.id)}"
        data-discover-playlist-title="${escapeHtml(pl.title)}"
      >
        <div class="cover-art">
          <i data-lucide="list-music" class="cover-icon"></i>
          ${coverImgTag(pl.cover_url)}
        </div>
        <div class="song-title">${escapeHtml(pl.title)}</div>
        <div class="song-artist">${escapeHtml(pl.subtitle || "YouTube Music Playlist")}</div>
      </div>
    `;
  }

  function renderMoodGenresSkeleton() {
    const cards = Array.from({ length: 8 })
      .map(() => `<div class="skeleton" style="height: 76px; border-radius: 10px;"></div>`)
      .join("");
    return `
      <section class="home-section">
        <div class="section-header">
          <div class="skeleton skeleton-line" style="width: 150px; height: 16px; margin: 0;"></div>
        </div>
        <div class="genre-grid">${cards}</div>
      </section>
    `;
  }

  function renderCategorySkeleton() {
    const cards = Array.from({ length: 8 })
      .map(
        () => `
          <div>
            <div class="skeleton skeleton-card-cover"></div>
            <div class="skeleton skeleton-line"></div>
            <div class="skeleton skeleton-line short"></div>
          </div>
        `
      )
      .join("");
    return `<div class="skeleton-cards-grid">${cards}</div>`;
  }

  function renderBrowseSections(state) {
    const sections = Array.isArray(state?.mood_genres) ? state.mood_genres : [];

    if (state?.is_loading_mood_genres && sections.length === 0) {
      return renderMoodGenresSkeleton();
    }

    if (state?.mood_genres_error && sections.length === 0) {
      const tr = window.t || ((k) => k);
      return `
        <div class="home-banner error">
          <span>${escapeHtml(state.mood_genres_error)}</span>
          <button type="button" class="retry-btn" id="discover-retry-moods">${escapeHtml(tr("common.retry"))}</button>
        </div>
      `;
    }

    if (sections.length === 0) {
      const tr = window.t || ((k) => k);
      return `
        <div class="home-empty">
          ${escapeHtml(tr("discover.no_moods"))}
        </div>
      `;
    }

    return sections
      .map(
        (section) => `
          <section class="home-section">
            <div class="section-header">
              <div class="section-title-group">
                <h2 class="section-title">${escapeHtml(section.title)}</h2>
              </div>
            </div>
            <div class="genre-grid">
              ${section.items.map(renderCategoryCard).join("")}
            </div>
          </section>
        `
      )
      .join("");
  }

  function renderCategoryView(state) {
    const title = state?.active_category_title || "Category";
    const playlists = Array.isArray(state?.category_playlists) ? state.category_playlists : [];

    let bodyHtml = "";
    if (state?.is_loading_category) {
      bodyHtml = renderCategorySkeleton();
    } else if (state?.category_error) {
      bodyHtml = `<div class="home-banner error"><span>${escapeHtml(state.category_error)}</span></div>`;
    } else if (playlists.length === 0) {
      bodyHtml = `<div class="home-empty">${escapeHtml((window.t || ((k) => k))("discover.no_category_playlists"))}</div>`;
    } else {
      bodyHtml = `<div class="releases-grid">${playlists.map(renderPlaylistCard).join("")}</div>`;
    }

    return `
      <section class="home-section">
        <div class="section-header">
          <div class="section-title-group">
            <button type="button" class="refresh-btn" id="discover-back-btn">
              <i data-lucide="arrow-left"></i>
              <span>${escapeHtml((window.t || ((k) => k))("discover.moods_genres"))}</span>
            </button>
            <h2 class="section-title">${escapeHtml(title)}</h2>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  function bindInteractiveElements() {
    if (!resultsEl) return;

    resultsEl.querySelectorAll(".genre-card[data-category-params]").forEach((card) => {
      const open = () => {
        const params = card.dataset.categoryParams || "";
        const title = card.dataset.categoryTitle || "Category";
        if (!params || !window.sendToRust) return;
        window.sendToRust({ action: "load_mood_category", params, title });
      };
      card.addEventListener("click", open);
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      });
    });

    resultsEl.querySelectorAll(".song-card[data-discover-playlist-id]").forEach((card) => {
      const openPlaylist = () => {
        const id = card.dataset.discoverPlaylistId || "";
        const title = card.dataset.discoverPlaylistTitle || "Playlist";
        if (!id || !window.sendToRust) return;
        window.currentPage = "Playlist";
        window.sendToRust({ action: "load_playlist", id, title });
      };
      card.addEventListener("click", openPlaylist);
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openPlaylist();
        }
      });
    });

    const backBtn = resultsEl.querySelector("#discover-back-btn");
    if (backBtn) {
      backBtn.addEventListener("click", () => {
        if (window.sendToRust) {
          window.sendToRust({ action: "clear_mood_category" });
        }
      });
    }

    const retryBtn = resultsEl.querySelector("#discover-retry-moods");
    if (retryBtn) {
      retryBtn.addEventListener("click", () => {
        if (window.sendToRust) {
          window.sendToRust({ action: "load_mood_genres" });
        }
      });
    }
  }

  function renderResults(state) {
    if (!resultsEl) return;

    const query = (state?.search_query || "").trim();
    const results = Array.isArray(state?.search_results) ? state.search_results : [];

    if (state?.is_searching) {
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
      resultsEl.innerHTML = `<div class="track-list">${rows}</div>`;
      return;
    }

    if (state?.search_error) {
      resultsEl.innerHTML = `<div class="home-banner error"><span>${escapeHtml(state.search_error)}</span></div>`;
      return;
    }

    if (!query) {
      if (state?.active_category_params) {
        resultsEl.innerHTML = renderCategoryView(state);
      } else {
        resultsEl.innerHTML = renderBrowseSections(state);
      }
      bindInteractiveElements();
      if (window.lucide) {
        window.lucide.createIcons();
      }
      return;
    }

    const tr = window.t || ((k) => k);

    if (results.length === 0) {
      resultsEl.innerHTML = `
        <div class="home-empty">
          ${escapeHtml(tr("discover.no_results", { query }))}
        </div>
      `;
      return;
    }

    resultsEl.innerHTML = `
      <div class="section-header">
        <div class="section-title-group">
          <h2 class="section-title">${escapeHtml(tr("discover.search_results"))}</h2>
        </div>
      </div>
      <div class="track-list-header">
        <span class="col-num">#</span>
        <span>${escapeHtml(tr("common.title"))}</span>
        <span class="col-album">${escapeHtml(tr("common.album"))}</span>
        <span class="col-duration"><i data-lucide="clock"></i></span>
      </div>
      <div class="track-list">
        ${results.map(renderTrackRow).join("")}
      </div>
    `;

    if (window.lucide) {
      window.lucide.createIcons();
    }
    if (window.highlightActiveTrack) {
      window.highlightActiveTrack();
    }
  }

  function triggerSearch(query) {
    if (window.sendToRust) {
      window.sendToRust({ action: "search_tracks", query });
    }
  }

  window.renderDiscoverPage = function (container, appState) {
    if (!container) return;

    const state = appState || window.__appState || {
      search_query: "",
      search_results: [],
      is_searching: false,
      search_error: null,
      mood_genres: [],
      is_loading_mood_genres: false,
      mood_genres_error: null,
      active_category_params: null,
      active_category_title: "",
      category_playlists: [],
      is_loading_category: false,
      category_error: null,
    };

    const tr = window.t || ((k) => k);
    container.innerHTML = `
      <h1 class="title-page">${escapeHtml(tr("discover.title"))}</h1>

      <form class="search-bar" id="discover-search-form" autocomplete="off">
        <i data-lucide="search" class="search-icon"></i>
        <input
          id="discover-search-input"
          class="search-input"
          type="text"
          placeholder="${escapeHtml(tr("discover.placeholder"))}"
          value="${escapeHtml(state.search_query || "")}"
        />
        <button type="button" class="search-clear-btn" id="discover-clear-btn" title="${escapeHtml(tr("common.clear"))}">
          <i data-lucide="x"></i>
        </button>
        <button type="submit" class="search-submit-btn">${escapeHtml(tr("common.search"))}</button>
      </form>

      <div id="discover-results"></div>
    `;

    resultsEl = document.getElementById("discover-results");
    const form = document.getElementById("discover-search-form");
    const input = document.getElementById("discover-search-input");
    const clearBtn = document.getElementById("discover-clear-btn");

    function updateClearVisibility() {
      clearBtn.style.display = input.value ? "flex" : "none";
    }

    input.addEventListener("input", () => {
      updateClearVisibility();
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        triggerSearch(input.value);
      }, 350);
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      clearTimeout(debounceTimer);
      triggerSearch(input.value);
    });

    clearBtn.addEventListener("click", () => {
      clearTimeout(debounceTimer);
      input.value = "";
      updateClearVisibility();
      triggerSearch("");
      input.focus();
    });

    updateClearVisibility();
    renderResults(state);

    const hasMoods = Array.isArray(state.mood_genres) && state.mood_genres.length > 0;
    const hasAnyMoodCover =
      hasMoods &&
      state.mood_genres.some((sec) => Array.isArray(sec?.items) && sec.items.some((it) => Boolean(it?.cover_url)));

    if ((!hasMoods || !hasAnyMoodCover) && !state.is_loading_mood_genres && window.sendToRust) {
      window.sendToRust({ action: "load_mood_genres" });
    }

    if (window.lucide) {
      window.lucide.createIcons();
    }

    input.focus();
  };

  window.updateDiscoverResults = function (appState) {
    if (resultsEl && window.currentPage === "Discover") {
      renderResults(appState);
    }
  };
})();
