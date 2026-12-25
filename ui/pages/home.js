// Komponen halaman Home: terintegrasi dengan YouTube Music InnerTube lewat Rust IPC
// - Atas: carousel 1 baris (maks 3 slide, 6 card kompak per slide) tanpa scrollbar
// - Bawah: list view lagu (nomor, cover kecil, judul, artis, album, durasi)
(function () {
  const GRADIENTS = [
    "linear-gradient(135deg, #06b6d4, #3b82f6)",
    "linear-gradient(135deg, #8b5cf6, #ec4899)",
    "linear-gradient(135deg, #10b981, #06b6d4)",
    "linear-gradient(135deg, #f59e0b, #ef4444)",
    "linear-gradient(135deg, #6366f1, #06b6d4)",
    "linear-gradient(135deg, #ec4899, #f97316)",
    "linear-gradient(135deg, #14b8a6, #6366f1)",
    "linear-gradient(135deg, #3b82f6, #8b5cf6)",
    "linear-gradient(135deg, #f43f5e, #a855f7)",
    "linear-gradient(135deg, #0ea5e9, #1d4ed8)",
    "linear-gradient(135deg, #eab308, #f97316)",
    "linear-gradient(135deg, #22c55e, #0ea5e9)",
  ];

  let currentSlide = 0;
  let lastContainer = null;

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

  function chunk(array, size) {
    const out = [];
    for (let i = 0; i < array.length; i += size) {
      out.push(array.slice(i, i + size));
    }
    return out;
  }

  function coverImgTag(track) {
    if (!track.cover_url) return "";
    return `<img class="cover-img" src="${escapeHtml(track.cover_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" />`;
  }

  function renderCard(track, index) {
    const title = escapeHtml(track.title);
    const artist = escapeHtml(track.artist);
    return `
      <article class="song-card" data-track-id="${escapeHtml(track.id)}">
        <div class="cover-art" style="background: ${colorFor(index)};">
          <i data-lucide="music" class="cover-icon"></i>
          ${coverImgTag(track)}
          <button class="play-overlay" title="Putar ${title}">
            <i data-lucide="play"></i>
          </button>
        </div>
        <div class="song-title">${title}</div>
        <div class="song-artist">${artist}</div>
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

  function renderSkeletonHome() {
    const cards = Array.from({ length: 6 })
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
        <div class="section-header"><h2 class="section-title">Mix For You</h2></div>
        <div class="skeleton-cards-row">${cards}</div>
      </section>
      <section class="home-section">
        <div class="section-header"><h2 class="section-title">Quick Picks</h2></div>
        <div class="track-list">${rows}</div>
      </section>
    `;
  }

  window.renderHomePage = function (container, appState) {
    if (!container) return;
    lastContainer = container;

    const state = appState || window.__appState || {
      tracks: [],
      is_loading_tracks: true,
      tracks_error: null,
    };

    const tracks = Array.isArray(state.tracks) ? state.tracks : [];
    const slides = chunk(tracks.slice(0, 18), 6);
    if (currentSlide >= slides.length) currentSlide = 0;

    let statusHtml = "";
    if (state.tracks_error && tracks.length === 0) {
      statusHtml = `
        <div class="home-banner error">
          <span>${escapeHtml(state.tracks_error)}</span>
          <button class="retry-btn" id="home-retry-btn">Coba lagi</button>
        </div>
      `;
    }

    const bodyHtml =
      tracks.length === 0
        ? state.is_loading_tracks
          ? renderSkeletonHome()
          : `<div class="home-empty">Belum ada lagu yang dimuat. Klik <b>Refresh</b> untuk memuat dari YouTube Music.</div>`
        : `
      <section class="home-section">
        <div class="section-header">
          <div class="section-title-group">
            <h2 class="section-title">Mix For You</h2>
            <span class="section-badge">${tracks.length} tracks</span>
          </div>
          <div class="carousel-controls">
            <div class="carousel-dots">
              ${slides
                .map(
                  (_, idx) =>
                    `<button class="carousel-dot ${idx === currentSlide ? "active" : ""}" data-slide="${idx}" title="Slide ${idx + 1}"></button>`
                )
                .join("")}
            </div>
            <div class="scroll-controls">
              <button class="scroll-btn" id="home-slide-prev" title="Sebelumnya">
                <i data-lucide="chevron-left"></i>
              </button>
              <button class="scroll-btn" id="home-slide-next" title="Berikutnya">
                <i data-lucide="chevron-right"></i>
              </button>
            </div>
          </div>
        </div>

        <div class="carousel-viewport">
          <div class="carousel-track" id="home-carousel-track">
            ${slides
              .map(
                (group, sIdx) =>
                  `<div class="carousel-slide">${group
                    .map((t, i) => renderCard(t, sIdx * 6 + i))
                    .join("")}</div>`
              )
              .join("")}
          </div>
        </div>
      </section>

      <section class="home-section">
        <div class="section-header">
          <h2 class="section-title">Quick Picks</h2>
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
    `;

    container.innerHTML = `
      <div class="home-header">
        <h1 class="title-page">Home</h1>
        <button class="refresh-btn" id="home-refresh-btn" title="Refresh dari YouTube Music">
          <i data-lucide="refresh-cw"></i>
          <span>Refresh</span>
        </button>
      </div>
      ${statusHtml}
      ${bodyHtml}
    `;

    document.getElementById("home-refresh-btn")?.addEventListener("click", () => {
      if (window.sendToRust) window.sendToRust({ action: "load_home_tracks" });
    });

    document.getElementById("home-retry-btn")?.addEventListener("click", () => {
      if (window.sendToRust) window.sendToRust({ action: "load_home_tracks" });
    });

    const trackEl = document.getElementById("home-carousel-track");
    const prevBtn = document.getElementById("home-slide-prev");
    const nextBtn = document.getElementById("home-slide-next");
    const dotBtns = container.querySelectorAll(".carousel-dot");

    if (trackEl && prevBtn && nextBtn) {
      function updateSlide() {
        trackEl.style.transform = `translateX(-${currentSlide * 100}%)`;
        prevBtn.disabled = currentSlide === 0;
        nextBtn.disabled = currentSlide >= slides.length - 1;
        dotBtns.forEach((dot, idx) => {
          dot.classList.toggle("active", idx === currentSlide);
        });
      }

      prevBtn.addEventListener("click", () => {
        if (currentSlide > 0) {
          currentSlide -= 1;
          updateSlide();
        }
      });

      nextBtn.addEventListener("click", () => {
        if (currentSlide < slides.length - 1) {
          currentSlide += 1;
          updateSlide();
        }
      });

      dotBtns.forEach((dot) => {
        dot.addEventListener("click", () => {
          currentSlide = Number(dot.dataset.slide);
          updateSlide();
        });
      });

      updateSlide();
    }

    if (window.lucide) {
      window.lucide.createIcons();
    }
    if (window.highlightActiveTrack) {
      window.highlightActiveTrack();
    }
  };

  window.updateHomeTracks = function (appState) {
    if (lastContainer && window.currentPage === "Home") {
      window.renderHomePage(lastContainer, appState);
    }
  };
})();
