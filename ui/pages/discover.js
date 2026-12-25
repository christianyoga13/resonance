// Komponen halaman Discover: pencarian lagu langsung ke YouTube Music InnerTube
(function () {
  const GRADIENTS = [
    "linear-gradient(135deg, #06b6d4, #3b82f6)",
    "linear-gradient(135deg, #8b5cf6, #ec4899)",
    "linear-gradient(135deg, #10b981, #06b6d4)",
    "linear-gradient(135deg, #f59e0b, #ef4444)",
    "linear-gradient(135deg, #6366f1, #06b6d4)",
    "linear-gradient(135deg, #ec4899, #f97316)",
  ];

  let resultsEl = null;
  let debounceTimer = null;

  function escapeHtml(text) {
    return String(text ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function colorFor(index) {
    return GRADIENTS[index % GRADIENTS.length];
  }

  function coverImgTag(track) {
    if (!track.cover_url) return "";
    return `<img class="cover-img" src="${escapeHtml(track.cover_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" />`;
  }

  function renderTrackRow(track, idx) {
    return `
      <div class="track-row" data-track-id="${escapeHtml(track.id)}">
        <div class="track-index">
          <span class="track-num">${idx + 1}</span>
          <i data-lucide="play" class="track-play-icon"></i>
        </div>
        <div class="track-main">
          <div class="track-thumb" style="background: ${colorFor(idx)};">
            <i data-lucide="music"></i>
            ${coverImgTag(track)}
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
      resultsEl.innerHTML = `
        <div class="home-empty">
          Ketik judul lagu, artis, atau album di kolom pencarian untuk mencari langsung di YouTube Music.
        </div>
      `;
      return;
    }

    if (results.length === 0) {
      resultsEl.innerHTML = `
        <div class="home-empty">
          Tidak ada hasil untuk <b>"${escapeHtml(query)}"</b>.
        </div>
      `;
      return;
    }

    resultsEl.innerHTML = `
      <div class="section-header">
        <div class="section-title-group">
          <h2 class="section-title">Search Results</h2>
          <span class="section-badge">${results.length} found</span>
        </div>
      </div>
      <div class="track-list-header">
        <span class="col-num">#</span>
        <span>Title</span>
        <span class="col-album">Album</span>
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
    };

    container.innerHTML = `
      <h1 class="title-page">Discover</h1>

      <form class="search-bar" id="discover-search-form" autocomplete="off">
        <i data-lucide="search" class="search-icon"></i>
        <input
          id="discover-search-input"
          class="search-input"
          type="text"
          placeholder="Cari judul lagu, artis, atau album..."
          value="${escapeHtml(state.search_query || "")}"
        />
        <button type="button" class="search-clear-btn" id="discover-clear-btn" title="Hapus">
          <i data-lucide="x"></i>
        </button>
        <button type="submit" class="search-submit-btn">Search</button>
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
