// Komponen halaman Home: terintegrasi dengan YouTube Music InnerTube lewat Rust IPC
// - Atas: Recently Played (lagu paling sering/baru diputar, carousel 1 baris)
// - Tengah: Mix For You (AI Mix + YouTube Music Auto Mixes)
// - Dinamis: Section-section asli dari Home YouTube Music (Listen again, Forgotten favorites,
//   Recommended albums, Today's Hits, dll.) masing-masing dengan carousel 1 baris
// - Bawah: Quick Picks (list view lagu rekomendasi)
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
    const src = url || (videoId ? `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg` : "");
    if (!src) return "";
    const fallback = videoId
      ? `if(!this.dataset.fb){this.dataset.fb=1;this.src='https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg';}else{this.remove();}`
      : "this.remove()";
    return `<img class="cover-img" src="${escapeHtml(src)}" alt="" referrerpolicy="no-referrer" onerror="${fallback}" />`;
  }

  function renderTrackCard(track) {
    const title = escapeHtml(track.title);
    const artist = escapeHtml(track.artist);
    return `
      <article class="song-card" data-track-id="${escapeHtml(track.id)}">
        <div class="cover-art">
          <i data-lucide="music" class="cover-icon"></i>
          ${coverImgTag(track.cover_url, track.id)}
          <button class="play-overlay" title="Putar ${title}">
            <i data-lucide="play"></i>
          </button>
        </div>
        <div class="song-title">${title}</div>
        <div class="song-artist">${artist}</div>
      </article>
    `;
  }

  function renderMixCard(mix) {
    const title = escapeHtml(mix.title);
    const subtitle = escapeHtml(mix.subtitle || (mix.isAi ? "AI Mix" : "YouTube Music"));
    const dataAttrs = mix.isAi
      ? `data-home-ai-id="${escapeHtml(mix.id)}"`
      : `data-home-mix-id="${escapeHtml(mix.id)}" data-home-mix-title="${title}"`;

    let coverInner = `<i data-lucide="${mix.isAi ? "wand-2" : "list-music"}" class="cover-icon"></i>${coverImgTag(mix.cover_url)}`;
    if (!mix.cover_url && Array.isArray(mix.tracks) && mix.tracks.length > 0) {
      const covers = [...new Set(mix.tracks.map((t) => t?.cover_url).filter(Boolean))].slice(0, 4);
      if (covers.length >= 4) {
        coverInner = `<div class="pl-art collage" style="position:absolute;inset:0;width:100%;height:100%;border-radius:0;">${covers
          .map((u) => `<img src="${escapeHtml(u)}" alt="" loading="lazy" referrerpolicy="no-referrer" />`)
          .join("")}</div>`;
      } else if (covers.length >= 1) {
        coverInner = coverImgTag(covers[0]);
      }
    }

    return `
      <article class="song-card" role="button" tabindex="0" ${dataAttrs}>
        <div class="cover-art">
          ${coverInner}
        </div>
        <div class="song-title">${title}</div>
        <div class="song-artist">${subtitle}</div>
      </article>
    `;
  }

  // Recently Played: 1 kartu "lanjutkan" besar (lagu terakhir) + daftar kompak 2 kolom x 3 baris.
  // Tanpa carousel/dots/badge: ringkas, ada hierarki jelas (1 fokus + daftar pendukung).
  function renderRecentSection(tracks) {
    if (tracks.length === 0) return "";
    const [hero, ...rest] = tracks;
    const heroTitle = escapeHtml(hero.title);

    const heroHtml = `
      <article class="recent-hero" data-track-id="${escapeHtml(hero.id)}" title="Putar ${heroTitle}">
        <div class="recent-hero-cover">
          <i data-lucide="music"></i>
          ${coverImgTag(hero.cover_url, hero.id)}
        </div>
        <div class="recent-hero-meta">
          <div class="recent-hero-label">Terakhir diputar</div>
          <div class="recent-hero-title">${heroTitle}</div>
          <div class="recent-hero-artist">${escapeHtml(hero.artist)}</div>
          <span class="recent-hero-play" aria-hidden="true"><i data-lucide="play"></i></span>
        </div>
      </article>
    `;

    const listHtml = rest.length
      ? `<div class="recent-list">${rest.slice(0, 6).map(renderRowCard).join("")}</div>`
      : "";

    return `
      <section class="home-section">
        <div class="section-header">
          <h2 class="section-title">Recently Played</h2>
        </div>
        <div class="recent-layout">
          ${heroHtml}
          ${listHtml}
        </div>
      </section>
    `;
  }

  // Baris kompak ala YouTube Music (thumb kecil + judul + artis), disusun 3 kolom
  function renderRowCard(track) {
    const title = escapeHtml(track.title);
    return `
      <article class="row-card" data-track-id="${escapeHtml(track.id)}" title="Putar ${title}">
        <div class="row-cover">
          <i data-lucide="music"></i>
          ${coverImgTag(track.cover_url, track.id)}
        </div>
        <div class="row-meta">
          <div class="row-title">${title}</div>
          <div class="row-artist">${escapeHtml(track.artist)}</div>
        </div>
      </article>
    `;
  }

  const LAYOUT_PER_SLIDE = { square: 6, large: 4, rows: 12 };

  function renderCarouselSection(id, title, items, renderItemFn, layout = "square") {
    const perSlide = LAYOUT_PER_SLIDE[layout] || 6;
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
                    `<button class="carousel-dot ${idx === activeSlide ? "active" : ""}" data-carousel-dot="${escapeHtml(id)}" data-slide="${idx}" title="Slide ${idx + 1}"></button>`
                )
                .join("")}
            </div>
            <div class="scroll-controls">
              <button class="scroll-btn" data-carousel-prev="${escapeHtml(id)}" title="Sebelumnya">
                <i data-lucide="chevron-left"></i>
              </button>
              <button class="scroll-btn" data-carousel-next="${escapeHtml(id)}" title="Berikutnya">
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
          <div class="carousel-track" data-carousel-track="${escapeHtml(id)}" data-slide-count="${slides.length}">
            ${slides
              .map(
                (group) =>
                  `<div class="carousel-slide ${layout}">${group.map(renderItemFn).join("")}</div>`
              )
              .join("")}
          </div>
        </div>
      </section>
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

  function buildRecentlyPlayed(tracks) {
    const localHistory = typeof window.getRecentTracks === "function" ? window.getRecentTracks() : [];
    const merged = [];
    const seen = new Set();

    for (const item of localHistory) {
      if (item?.id && !seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }

    for (const item of tracks) {
      if (merged.length >= 18) break;
      if (item?.id && !seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }

    return merged.slice(0, 18);
  }

  function buildMixes(state) {
    const out = [];
    const seen = new Set();

    const aiPlaylists = Array.isArray(state?.ai_playlists) ? state.ai_playlists : [];
    for (const pl of aiPlaylists) {
      if (pl?.id && !seen.has(pl.id)) {
        seen.add(pl.id);
        out.push({
          id: pl.id,
          title: pl.title,
          subtitle: `AI Mix • ${(pl.tracks || []).length} tracks`,
          cover_url: "",
          tracks: pl.tracks || [],
          isAi: true,
        });
      }
    }

    const ytMixes = Array.isArray(state?.home_mixes) ? state.home_mixes : [];
    for (const pl of ytMixes) {
      if (pl?.id && !seen.has(pl.id)) {
        seen.add(pl.id);
        out.push({
          id: pl.id,
          title: pl.title,
          subtitle: pl.subtitle || "YouTube Music Mix",
          cover_url: pl.cover_url || "",
          tracks: [],
          isAi: false,
        });
      }
    }

    return out.slice(0, 12);
  }

  function renderDynamicSections(state) {
    const sections = Array.isArray(state?.home_sections) ? state.home_sections : [];
    const skipTitles = new Set(["quick picks", "mixed for you", "mix for you"]);

    // Variasi bentuk bergantian: section lagu -> rows / square, section playlist -> square / large
    let trackKind = 0;
    let playlistKind = 0;

    return sections
      .filter((sec) => sec?.title && !skipTitles.has(sec.title.trim().toLowerCase()))
      .map((sec, idx) => {
        const secId = `yt-sec-${idx}`;
        const secTracks = Array.isArray(sec.tracks) ? sec.tracks : [];
        const secPlaylists = Array.isArray(sec.playlists) ? sec.playlists : [];

        if (secPlaylists.length > 0 && secPlaylists.length >= secTracks.length) {
          const items = secPlaylists.map((pl) => ({
            id: pl.id,
            title: pl.title,
            subtitle: pl.subtitle || sec.subtitle || "Playlist",
            cover_url: pl.cover_url || "",
            tracks: [],
            isAi: false,
          }));
          const layout = playlistKind++ % 2 === 0 ? "square" : "large";
          return renderCarouselSection(
            secId,
            sec.title,
            items,
            renderMixCard,
            layout
          );
        }

        if (secTracks.length > 0) {
          const useRows = trackKind++ % 2 === 0 && secTracks.length >= 6;
          return renderCarouselSection(
            secId,
            sec.title,
            secTracks,
            useRows ? renderRowCard : renderTrackCard,
            useRows ? "rows" : "square"
          );
        }

        return "";
      })
      .join("");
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
        <div class="section-header"><h2 class="section-title">Recently Played</h2></div>
        <div class="skeleton-cards-row">${cards}</div>
      </section>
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

  function bindAllCarousels(container) {
    container.querySelectorAll("[data-carousel-track]").forEach((trackEl) => {
      const id = trackEl.dataset.carouselTrack;
      const slideCount = Number(trackEl.dataset.slideCount) || 1;
      const prevBtn = container.querySelector(`[data-carousel-prev="${id}"]`);
      const nextBtn = container.querySelector(`[data-carousel-next="${id}"]`);
      const dotBtns = container.querySelectorAll(`[data-carousel-dot="${id}"]`);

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

  window.renderHomePage = function (container, appState) {
    if (!container) return;
    lastContainer = container;

    const state = appState || window.__appState || {
      tracks: [],
      home_mixes: [],
      home_sections: [],
      ai_playlists: [],
      is_loading_tracks: true,
      tracks_error: null,
    };

    const tracks = Array.isArray(state.tracks) ? state.tracks : [];
    const recentTracks = buildRecentlyPlayed(tracks);
    const mixes = buildMixes(state);
    const dynamicHtml = renderDynamicSections(state);

    let statusHtml = "";
    if (state.tracks_error && tracks.length === 0) {
      statusHtml = `
        <div class="home-banner error">
          <span>${escapeHtml(state.tracks_error)}</span>
          <button class="retry-btn" id="home-retry-btn">Coba lagi</button>
        </div>
      `;
    }

    const hasContent = recentTracks.length > 0 || mixes.length > 0 || dynamicHtml.length > 0;
    const bodyHtml = !hasContent
      ? state.is_loading_tracks
        ? renderSkeletonHome()
        : `<div class="home-empty">Belum ada lagu yang dimuat. Klik <b>Refresh</b> untuk memuat dari YouTube Music.</div>`
      : `
      ${renderRecentSection(recentTracks)}
      ${renderCarouselSection("mixes", "Mix For You", mixes, renderMixCard, "large")}
      ${dynamicHtml}
      ${
        tracks.length > 0
          ? `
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
      `
          : ""
      }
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

    container.querySelectorAll("[data-home-mix-id]").forEach((card) => {
      const openMix = () => {
        const id = card.dataset.homeMixId;
        const title = card.dataset.homeMixTitle || "Mix For You";
        if (!id || !window.sendToRust) return;
        window.currentPage = "Playlist";
        window.sendToRust({ action: "load_playlist", id, title });
      };
      card.addEventListener("click", openMix);
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openMix();
        }
      });
    });

    container.querySelectorAll("[data-home-ai-id]").forEach((card) => {
      const openAi = () => {
        const id = card.dataset.homeAiId;
        if (!id || !window.sendToRust) return;
        window.currentPage = "AI Playlist";
        window.sendToRust({ action: "open_ai_playlist", id });
        if (window.renderAiPlaylistPage) {
          window.renderAiPlaylistPage(container, window.__appState);
        }
      };
      card.addEventListener("click", openAi);
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openAi();
        }
      });
    });

    bindAllCarousels(container);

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
