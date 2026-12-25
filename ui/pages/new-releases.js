// Komponen halaman New Releases: daftar rilis terbaru dari YouTube Music InnerTube
(function () {
  const GRADIENTS = [
    "linear-gradient(135deg, #06b6d4, #6366f1)",
    "linear-gradient(135deg, #ec4899, #f59e0b)",
    "linear-gradient(135deg, #10b981, #3b82f6)",
    "linear-gradient(135deg, #8b5cf6, #06b6d4)",
    "linear-gradient(135deg, #f97316, #ef4444)",
    "linear-gradient(135deg, #0ea5e9, #1d4ed8)",
  ];

  let lastContainer = null;

  function escapeHtml(text) {
    return String(text ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function coverImgTag(item) {
    if (!item.cover_url) return "";
    return `<img class="cover-img" src="${escapeHtml(item.cover_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" />`;
  }

  window.renderNewReleasesPage = function (container, appState) {
    if (!container) return;
    lastContainer = container;

    const state = appState || window.__appState || {
      new_releases: [],
      is_loading_releases: false,
      releases_error: null,
    };

    const releases = Array.isArray(state.new_releases) ? state.new_releases : [];

    let statusHtml = "";
    if (state.releases_error && releases.length === 0) {
      statusHtml = `
        <div class="home-banner error">
          <span>${escapeHtml(state.releases_error)}</span>
          <button class="retry-btn" id="releases-retry-btn">Coba lagi</button>
        </div>
      `;
    }

    const cardsHtml = releases
      .map(
        (item, idx) => `
          <article class="song-card" data-track-id="${escapeHtml(item.id)}">
            <div class="cover-art" style="background: ${GRADIENTS[idx % GRADIENTS.length]};">
              <i data-lucide="disc-3" class="cover-icon"></i>
              ${coverImgTag(item)}
              <button class="play-overlay" title="Putar ${escapeHtml(item.title)}">
                <i data-lucide="play"></i>
              </button>
            </div>
            <div class="song-title">${escapeHtml(item.title)}</div>
            <div class="song-artist">${escapeHtml(item.artist)}</div>
            <div class="release-meta">${escapeHtml(item.album)}</div>
          </article>
        `
      )
      .join("");

    const skeletonCards = Array.from({ length: 8 })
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

    const bodyHtml =
      releases.length === 0
        ? state.is_loading_releases
          ? `<div class="skeleton-cards-grid">${skeletonCards}</div>`
          : `<div class="home-empty">Belum ada rilis terbaru yang dimuat. Klik <b>Refresh</b>.</div>`
        : `
          <section class="home-section">
            <div class="section-header">
              <div class="section-title-group">
                <h2 class="section-title">Latest Releases</h2>
                <span class="section-badge">${releases.length} items</span>
              </div>
            </div>
            <div class="releases-grid">
              ${cardsHtml}
            </div>
          </section>
        `;

    container.innerHTML = `
      <div class="home-header">
        <h1 class="title-page">New Releases</h1>
        <button class="refresh-btn" id="releases-refresh-btn" title="Refresh New Releases">
          <i data-lucide="refresh-cw"></i>
          <span>Refresh</span>
        </button>
      </div>
      ${statusHtml}
      ${bodyHtml}
    `;

    document.getElementById("releases-refresh-btn")?.addEventListener("click", () => {
      if (window.sendToRust) window.sendToRust({ action: "load_new_releases" });
    });

    document.getElementById("releases-retry-btn")?.addEventListener("click", () => {
      if (window.sendToRust) window.sendToRust({ action: "load_new_releases" });
    });

    if (window.lucide) {
      window.lucide.createIcons();
    }
    if (window.highlightActiveTrack) {
      window.highlightActiveTrack();
    }
  };

  window.updateNewReleases = function (appState) {
    if (lastContainer && window.currentPage === "New Releases") {
      window.renderNewReleasesPage(lastContainer, appState);
    }
  };
})();
