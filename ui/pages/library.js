// Komponen halaman Library: Artists, Podcasts, dan Made For You
(function () {
  function escapeHtml(text) {
    return String(text ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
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

  // ===== 1. ARTISTS =====
  function collectArtists(state) {
    const map = new Map();
    const sources = [
      ...(typeof window.getRecentTracks === "function" ? window.getRecentTracks() : []),
      ...(Array.isArray(state?.tracks) ? state.tracks : []),
      ...(Array.isArray(state?.new_releases) ? state.new_releases : []),
    ];

    if (Array.isArray(state?.home_sections)) {
      for (const sec of state.home_sections) {
        if (Array.isArray(sec?.tracks)) sources.push(...sec.tracks);
      }
    }

    for (const track of sources) {
      const raw = (track?.artist || "").trim();
      if (!raw || raw.toLowerCase() === "youtube music") continue;
      const primary = raw.split(/\s*(?:,|&|feat\.|ft\.|x)\s*/i)[0].trim();
      if (!primary) continue;
      const key = primary.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: primary,
          cover_url: track.cover_url || "",
          video_id: track.id || "",
          count: 1,
        });
      } else {
        const entry = map.get(key);
        entry.count += 1;
        if (!entry.cover_url && track.cover_url) {
          entry.cover_url = track.cover_url;
        }
      }
    }

    return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 24);
  }

  window.renderArtistsPage = function (container, appState) {
    if (!container) return;
    const state = appState || window.__appState || {};
    const artists = collectArtists(state);

    const bodyHtml =
      artists.length === 0
        ? `<div class="home-empty">Belum ada daftar artis. Putar lagu atau buka Home terlebih dahulu.</div>`
        : `
          <div class="artist-grid">
            ${artists
              .map(
                (a) => `
                  <article class="artist-card" role="button" tabindex="0" data-artist-name="${escapeHtml(a.name)}">
                    <div class="artist-avatar">
                      <i data-lucide="mic-2"></i>
                      ${coverImgTag(a.cover_url, a.video_id)}
                    </div>
                    <div class="artist-name">${escapeHtml(a.name)}</div>
                    <div class="artist-role">Artist</div>
                  </article>
                `
              )
              .join("")}
          </div>
        `;

    container.innerHTML = `
      <div class="home-header">
        <h1 class="title-page">Artists</h1>
      </div>
      ${bodyHtml}
    `;

    container.querySelectorAll(".artist-card[data-artist-name]").forEach((card) => {
      const openArtist = () => {
        const name = card.dataset.artistName;
        if (!name) return;
        window.currentPage = "Discover";
        if (window.renderDiscoverPage) {
          window.renderDiscoverPage(container, {
            ...(window.__appState || {}),
            search_query: name,
            is_searching: true,
          });
        }
        window.sendToRust?.({ action: "search_tracks", query: name });
      };
      card.addEventListener("click", openArtist);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openArtist();
        }
      });
    });

    if (window.lucide) window.lucide.createIcons();
  };

  // ===== 2. PODCASTS =====
  let lastPodcastQuery = "";

  window.renderPodcastsPage = function (container, appState) {
    if (!container) return;
    const state = appState || window.__appState || {};
    const episodes = Array.isArray(state.podcasts) ? state.podcasts : [];

    let bodyHtml = "";
    if (state.is_loading_podcasts && episodes.length === 0) {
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
      bodyHtml = `<div class="track-list">${rows}</div>`;
    } else if (state.podcasts_error && episodes.length === 0) {
      bodyHtml = `<div class="home-banner error"><span>${escapeHtml(state.podcasts_error)}</span></div>`;
    } else if (episodes.length === 0) {
      bodyHtml = `<div class="home-empty">Belum ada episode podcast ditemukan. Coba cari topik podcast di atas.</div>`;
    } else {
      bodyHtml = `
        <div class="track-list-header">
          <span class="col-num">#</span>
          <span>Episode</span>
          <span class="col-album">Show</span>
          <span class="col-duration"><i data-lucide="clock"></i></span>
        </div>
        <div class="track-list">
          ${episodes
            .map(
              (ep, idx) => `
                <div class="track-row" data-track-id="${escapeHtml(ep.id)}">
                  <div class="track-index">
                    <span class="track-num">${idx + 1}</span>
                    <i data-lucide="play" class="track-play-icon"></i>
                  </div>
                  <div class="track-main">
                    <div class="track-thumb">
                      <i data-lucide="podcast"></i>
                      ${coverImgTag(ep.cover_url, ep.id)}
                    </div>
                    <div class="track-meta">
                      <div class="track-title">${escapeHtml(ep.title)}</div>
                      <div class="track-artist">${escapeHtml(ep.artist)}</div>
                    </div>
                  </div>
                  <div class="track-album">${escapeHtml(ep.album || "Podcast")}</div>
                  <div class="track-duration">${escapeHtml(ep.duration_label)}</div>
                </div>
              `
            )
            .join("")}
        </div>
      `;
    }

    container.innerHTML = `
      <div class="home-header">
        <h1 class="title-page">Podcasts</h1>
        <button class="refresh-btn" id="podcasts-refresh-btn" title="Refresh Podcasts">
          <i data-lucide="refresh-cw"></i>
          <span>Refresh</span>
        </button>
      </div>

      <form class="search-bar" id="podcast-search-form" autocomplete="off">
        <i data-lucide="search" class="search-icon"></i>
        <input
          id="podcast-search-input"
          class="search-input"
          type="text"
          placeholder="Cari podcast atau topik (mis. teknologi, komedi, sejarah)..."
          value="${escapeHtml(lastPodcastQuery)}"
        />
        <button type="submit" class="search-submit-btn">Search</button>
      </form>

      ${bodyHtml}
    `;

    document.getElementById("podcasts-refresh-btn")?.addEventListener("click", () => {
      lastPodcastQuery = "";
      window.sendToRust?.({ action: "load_podcasts", query: null });
    });

    document.getElementById("podcast-search-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("podcast-search-input");
      lastPodcastQuery = (input?.value || "").trim();
      window.sendToRust?.({ action: "load_podcasts", query: lastPodcastQuery || null });
    });

    if (window.lucide) window.lucide.createIcons();
    if (window.highlightActiveTrack) window.highlightActiveTrack();
  };

  // ===== 3. MADE FOR YOU =====
  window.renderMadeForYouPage = function (container, appState) {
    if (!container) return;
    const state = appState || window.__appState || {};

    const aiPlaylists = Array.isArray(state.ai_playlists) ? state.ai_playlists : [];
    const ytMixes = [];
    const seen = new Set();

    for (const pl of Array.isArray(state.home_mixes) ? state.home_mixes : []) {
      if (pl?.id && !seen.has(pl.id)) {
        seen.add(pl.id);
        ytMixes.push(pl);
      }
    }
    for (const sec of Array.isArray(state.home_sections) ? state.home_sections : []) {
      for (const pl of Array.isArray(sec?.playlists) ? sec.playlists : []) {
        if (pl?.id && !seen.has(pl.id)) {
          seen.add(pl.id);
          ytMixes.push(pl);
        }
      }
    }

    const aiSectionHtml =
      aiPlaylists.length > 0
        ? `
          <section class="home-section">
            <div class="section-header">
              <h2 class="section-title">AI Mixes</h2>
            </div>
            <div class="releases-grid">
              ${aiPlaylists
                .map((pl) => {
                  const covers = [...new Set((pl.tracks || []).map((t) => t?.cover_url).filter(Boolean))].slice(0, 4);
                  const coverInner =
                    covers.length >= 4
                      ? `<div class="pl-art collage" style="position:absolute;inset:0;width:100%;height:100%;border-radius:0;">${covers
                          .map((u) => `<img src="${escapeHtml(u)}" alt="" referrerpolicy="no-referrer" />`)
                          .join("")}</div>`
                      : covers.length >= 1
                        ? coverImgTag(covers[0])
                        : `<i data-lucide="wand-2" class="cover-icon"></i>`;
                  return `
                    <article class="song-card" role="button" tabindex="0" data-mfy-ai-id="${escapeHtml(pl.id)}">
                      <div class="cover-art">${coverInner}</div>
                      <div class="song-title">${escapeHtml(pl.title)}</div>
                      <div class="song-artist">AI Mix • ${(pl.tracks || []).length} tracks</div>
                    </article>
                  `;
                })
                .join("")}
            </div>
          </section>
        `
        : "";

    const ytSectionHtml =
      ytMixes.length > 0
        ? `
          <section class="home-section">
            <div class="section-header">
              <h2 class="section-title">Daily Mixes &amp; Recommendations</h2>
            </div>
            <div class="releases-grid">
              ${ytMixes
                .slice(0, 16)
                .map(
                  (pl) => `
                    <article class="song-card" role="button" tabindex="0" data-mfy-pl-id="${escapeHtml(pl.id)}" data-mfy-pl-title="${escapeHtml(pl.title)}">
                      <div class="cover-art">
                        <i data-lucide="radio" class="cover-icon"></i>
                        ${coverImgTag(pl.cover_url)}
                      </div>
                      <div class="song-title">${escapeHtml(pl.title)}</div>
                      <div class="song-artist">${escapeHtml(pl.subtitle || "YouTube Music Mix")}</div>
                    </article>
                  `
                )
                .join("")}
            </div>
          </section>
        `
        : "";

    const bodyHtml =
      !aiSectionHtml && !ytSectionHtml
        ? `<div class="home-empty">Belum ada rekomendasi Mix. Login YouTube Music atau buat AI Playlist lewat tombol Gemini di pojok kanan atas.</div>`
        : `${aiSectionHtml}${ytSectionHtml}`;

    container.innerHTML = `
      <div class="home-header">
        <h1 class="title-page">Made For You</h1>
      </div>
      ${bodyHtml}
    `;

    container.querySelectorAll("[data-mfy-ai-id]").forEach((card) => {
      const openAi = () => {
        const id = card.dataset.mfyAiId;
        if (!id) return;
        window.currentPage = "AI Playlist";
        window.sendToRust?.({ action: "open_ai_playlist", id });
        window.renderAiPlaylistPage?.(container, window.__appState);
      };
      card.addEventListener("click", openAi);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openAi();
        }
      });
    });

    container.querySelectorAll("[data-mfy-pl-id]").forEach((card) => {
      const openPl = () => {
        const id = card.dataset.mfyPlId;
        const title = card.dataset.mfyPlTitle || "Made For You";
        if (!id) return;
        window.currentPage = "Playlist";
        window.sendToRust?.({ action: "load_playlist", id, title });
      };
      card.addEventListener("click", openPl);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openPl();
        }
      });
    });

    if (window.lucide) window.lucide.createIcons();
  };
})();
