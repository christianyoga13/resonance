// Komponen halaman New Releases:
// - New Albums & Singles (carousel kartu besar 4/slide)
// - New Albums (carousel kartu persegi 6/slide)
// - New Singles (carousel kartu persegi 6/slide)
// - Top New Hits (daftar lagu siap putar)
(function () {
  const slideIndexes = {};
  let lastContainer = null;

  function escapeHtml(text) {
    return String(text ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function chunk(array, size) {
    const out = [];
    for (let i = 0; i < array.length; i += size) {
      out.push(array.slice(i, i + size));
    }
    return out;
  }

  function coverImgTag(url, videoId) {
    const fallbackUrl = videoId
      ? `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`
      : "";
    const src = url || fallbackUrl;
    if (!src) return "";
    const onerr = fallbackUrl
      ? `if(!this.dataset.fb){this.dataset.fb=1;this.src='${fallbackUrl}';}else{this.remove();}`
      : "this.remove()";
    return `<img class="cover-img" src="${escapeHtml(src)}" alt="" referrerpolicy="no-referrer" onerror="${onerr}" />`;
  }

  function renderReleaseCard(pl) {
    const title = escapeHtml(pl.title);
    const subtitle = escapeHtml(pl.subtitle || "New Release");
    return `
      <article
        class="song-card"
        role="button"
        tabindex="0"
        data-release-browse-id="${escapeHtml(pl.id)}"
        data-release-browse-title="${title}"
      >
        <div class="cover-art">
          <i data-lucide="disc-3" class="cover-icon"></i>
          ${coverImgTag(pl.cover_url)}
        </div>
        <div class="song-title">${title}</div>
        <div class="song-artist">${subtitle}</div>
      </article>
    `;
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

  function renderCarouselSection(id, title, items, layout) {
    const perSlide = layout === "large" ? 4 : 6;
    const slides = chunk(items.slice(0, perSlide * 3), perSlide);
    if (slides.length === 0) return "";
    const activeSlide = Math.min(slideIndexes[id] || 0, slides.length - 1);
    slideIndexes[id] = activeSlide;

    const controlsHtml =
      slides.length > 1
        ? `
          <div class="carousel-controls">
            <div class="carousel-dots">
              ${slides
                .map(
                  (_, idx) =>
                    `<button class="carousel-dot ${idx === activeSlide ? "active" : ""}" data-nr-dot="${escapeHtml(id)}" data-slide="${idx}" title="Slide ${idx + 1}"></button>`
                )
                .join("")}
            </div>
            <div class="scroll-controls">
              <button class="scroll-btn" data-nr-prev="${escapeHtml(id)}" title="Sebelumnya">
                <i data-lucide="chevron-left"></i>
              </button>
              <button class="scroll-btn" data-nr-next="${escapeHtml(id)}" title="Berikutnya">
                <i data-lucide="chevron-right"></i>
              </button>
            </div>
          </div>
        `
        : "";

    return `
      <section class="home-section">
        <div class="section-header">
          <div class="section-title-group">
            <h2 class="section-title">${escapeHtml(title)}</h2>
          </div>
          ${controlsHtml}
        </div>
        <div class="carousel-viewport">
          <div class="carousel-track" data-nr-track="${escapeHtml(id)}" data-slide-count="${slides.length}">
            ${slides
              .map(
                (group) =>
                  `<div class="carousel-slide ${layout}">${group.map(renderReleaseCard).join("")}</div>`
              )
              .join("")}
          </div>
        </div>
      </section>
    `;
  }

  function renderSkeleton() {
    const cards = Array.from({ length: 4 })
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
      <section class="home-section">
        <div class="section-header"><h2 class="section-title">New Albums &amp; Singles</h2></div>
        <div class="skeleton-cards-grid">${cards}</div>
      </section>
      <section class="home-section">
        <div class="section-header"><h2 class="section-title">Top New Hits</h2></div>
        <div class="track-list">${rows}</div>
      </section>
    `;
  }

  function bindCarousels(container) {
    container.querySelectorAll("[data-nr-track]").forEach((trackEl) => {
      const id = trackEl.dataset.nrTrack;
      const slideCount = Number(trackEl.dataset.slideCount) || 1;
      const prevBtn = container.querySelector(`[data-nr-prev="${id}"]`);
      const nextBtn = container.querySelector(`[data-nr-next="${id}"]`);
      const dotBtns = container.querySelectorAll(`[data-nr-dot="${id}"]`);

      function update() {
        const idx = Math.max(0, Math.min(slideIndexes[id] || 0, slideCount - 1));
        slideIndexes[id] = idx;
        trackEl.style.transform = `translateX(-${idx * 100}%)`;
        if (prevBtn) prevBtn.disabled = idx === 0;
        if (nextBtn) nextBtn.disabled = idx >= slideCount - 1;
        dotBtns.forEach((dot, i) => dot.classList.toggle("active", i === idx));
      }

      prevBtn?.addEventListener("click", () => {
        if ((slideIndexes[id] || 0) > 0) {
          slideIndexes[id] = (slideIndexes[id] || 0) - 1;
          update();
        }
      });

      nextBtn?.addEventListener("click", () => {
        if ((slideIndexes[id] || 0) < slideCount - 1) {
          slideIndexes[id] = (slideIndexes[id] || 0) + 1;
          update();
        }
      });

      dotBtns.forEach((dot) => {
        dot.addEventListener("click", () => {
          slideIndexes[id] = Number(dot.dataset.slide) || 0;
          update();
        });
      });

      update();
    });
  }

  window.renderNewReleasesPage = function (container, appState) {
    if (!container) return;
    lastContainer = container;

    const state = appState || window.__appState || {
      new_releases: [],
      release_sections: [],
      is_loading_releases: false,
      releases_error: null,
    };

    const tracks = Array.isArray(state.new_releases) ? state.new_releases : [];
    const sections = Array.isArray(state.release_sections) ? state.release_sections : [];

    let statusHtml = "";
    if (state.releases_error && tracks.length === 0 && sections.length === 0) {
      statusHtml = `
        <div class="home-banner error">
          <span>${escapeHtml(state.releases_error)}</span>
          <button class="retry-btn" id="releases-retry-btn">Coba lagi</button>
        </div>
      `;
    }

    const sectionsHtml = sections
      .map((sec, idx) => {
        const items = Array.isArray(sec.playlists) ? sec.playlists : [];
        const layout = idx === 0 ? "large" : "square";
        return renderCarouselSection(`nr-sec-${idx}`, sec.title, items, layout);
      })
      .join("");

    const topHitsHtml =
      tracks.length > 0
        ? `
          <section class="home-section">
            <div class="section-header">
              <h2 class="section-title">Top New Hits</h2>
            </div>
            <div class="track-list-header">
              <span class="col-num">#</span>
              <span>Title</span>
              <span class="col-album">Album</span>
              <span class="col-duration"><i data-lucide="clock"></i></span>
            </div>
            <div class="track-list">
              ${tracks.map(renderTrackRow).join("")}
            </div>
          </section>
        `
        : "";

    const hasContent = sectionsHtml.length > 0 || topHitsHtml.length > 0;
    const bodyHtml = !hasContent
      ? state.is_loading_releases
        ? renderSkeleton()
        : `<div class="home-empty">Belum ada rilis terbaru yang dimuat. Klik <b>Refresh</b>.</div>`
      : `${sectionsHtml}${topHitsHtml}`;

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

    container.querySelectorAll("[data-release-browse-id]").forEach((card) => {
      const openRelease = () => {
        const id = card.dataset.releaseBrowseId;
        const title = card.dataset.releaseBrowseTitle || "New Release";
        if (!id || !window.sendToRust) return;
        window.currentPage = "Playlist";
        window.sendToRust({ action: "load_playlist", id, title });
      };
      card.addEventListener("click", openRelease);
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openRelease();
        }
      });
    });

    bindCarousels(container);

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
