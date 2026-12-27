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

  function artistAvatarImgTag(url) {
    const src = (url || "").trim();
    if (!src) return "";
    return `<img class="cover-img" src="${escapeHtml(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" />`;
  }

  function collectSeedArtistNames(state) {
    const counts = new Map();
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
      const prev = counts.get(key);
      if (!prev) {
        counts.set(key, { name: primary, count: 1 });
      } else {
        prev.count += 1;
      }
    }

    return [...counts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 12)
      .map((entry) => entry.name);
  }
  window.collectSeedArtistNames = collectSeedArtistNames;

  window.renderArtistsPage = function (container, appState) {
    if (!container) return;
    const state = appState || window.__appState || {};
    const sections = Array.isArray(state.artist_sections) ? state.artist_sections : [];

    let bodyHtml = "";
    if (state.is_loading_artists && sections.length === 0) {
      const cards = Array.from({ length: 6 })
        .map(
          () => `
            <div class="artist-card">
              <div class="skeleton artist-avatar"></div>
              <div class="skeleton skeleton-line" style="width:72%;margin:10px auto 6px;"></div>
              <div class="skeleton skeleton-line short" style="width:48%;margin:0 auto;"></div>
            </div>
          `
        )
        .join("");
      bodyHtml = `
        <section class="home-section">
          <div class="section-header">
            <div class="skeleton skeleton-line" style="width:160px;height:18px;margin:0;"></div>
          </div>
          <div class="artist-grid">${cards}</div>
        </section>
      `;
    } else if (state.artists_error && sections.length === 0) {
      bodyHtml = `<div class="home-banner error"><span>${escapeHtml(state.artists_error)}</span></div>`;
    } else if (sections.length === 0) {
      bodyHtml = `<div class="home-empty">Belum ada daftar artis. Klik Refresh atau putar lagu terlebih dahulu.</div>`;
    } else {
      bodyHtml = sections
        .map(
          (sec) => `
            <section class="home-section">
              <div class="section-header">
                <h2 class="section-title">${escapeHtml(sec.title)}</h2>
              </div>
              <div class="artist-grid">
                ${(sec.artists || [])
                  .map(
                    (a) => `
                      <article class="artist-card" role="button" tabindex="0" data-artist-id="${escapeHtml(a.id)}" data-artist-name="${escapeHtml(a.name)}">
                        <div class="artist-avatar">
                          <i data-lucide="mic-2"></i>
                          ${artistAvatarImgTag(a.avatar_url)}
                        </div>
                        <div class="artist-name">${escapeHtml(a.name)}</div>
                        <div class="artist-role">${escapeHtml(a.subtitle || "Artist")}</div>
                      </article>
                    `
                  )
                  .join("")}
              </div>
            </section>
          `
        )
        .join("");
    }

    const tr = window.t || ((k) => k);
    container.innerHTML = `
      <div class="home-header">
        <h1 class="title-page">${escapeHtml(tr("artists.title"))}</h1>
        <button class="refresh-btn" id="artists-refresh-btn" title="${escapeHtml(tr("common.refresh"))}">
          <i data-lucide="refresh-cw"></i>
          <span>${escapeHtml(tr("common.refresh"))}</span>
        </button>
      </div>
      ${bodyHtml}
    `;

    document.getElementById("artists-refresh-btn")?.addEventListener("click", () => {
      const names = collectSeedArtistNames(window.__appState || state);
      window.sendToRust?.({ action: "load_artists", names, force: true });
    });

    container.querySelectorAll(".artist-card[data-artist-name]").forEach((card) => {
      const openArtist = () => {
        const name = card.dataset.artistName;
        const id = card.dataset.artistId || null;
        if (!name) return;
        window.currentPage = "Artist";
        window.sendToRust?.({ action: "load_artist", name, id });
        window.renderArtistDetailPage?.(container, {
          ...(window.__appState || {}),
          active_artist_name: name,
          artist_page: null,
          is_loading_artist: true,
          artist_error: null,
        });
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

  window.renderArtistDetailPage = function (container, appState) {
    if (!container) return;
    const state = appState || window.__appState || {};
    const page = state.artist_page;
    const fallbackName = state.active_artist_name || "Artist";

    let bodyHtml = "";
    if (state.is_loading_artist && !page) {
      const rows = Array.from({ length: 5 })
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

      bodyHtml = `
        <div class="artist-hero">
          <div class="skeleton artist-hero-avatar"></div>
          <div class="artist-hero-meta" style="flex:1;min-width:0;">
            <div class="playlist-label">ARTIST</div>
            <h1 class="title-page">${escapeHtml(fallbackName)}</h1>
            <div class="skeleton skeleton-line short" style="width:160px;margin-top:8px;"></div>
          </div>
        </div>
        <div class="track-list">${rows}</div>
      `;
    } else if (state.artist_error && !page) {
      bodyHtml = `
        <div class="home-header">
          <h1 class="title-page">${escapeHtml(fallbackName)}</h1>
        </div>
        <div class="home-banner error"><span>${escapeHtml(state.artist_error)}</span></div>
      `;
    } else if (page) {
      const topSongs = Array.isArray(page.top_songs) ? page.top_songs : [];
      const albums = Array.isArray(page.albums) ? page.albums : [];
      const singles = Array.isArray(page.singles) ? page.singles : [];
      const videos = Array.isArray(page.videos) ? page.videos : [];
      const featuredOn = Array.isArray(page.featured_on) ? page.featured_on : [];
      const related = Array.isArray(page.related_artists) ? page.related_artists : [];

      const actionsHtml =
        topSongs.length > 0
          ? `
            <div class="playlist-actions">
              <button type="button" class="playlist-play-btn" id="artist-play-btn" title="Putar lagu terpopuler">
                <i data-lucide="play"></i>
                <span>Play</span>
              </button>
              <button type="button" class="playlist-action-btn" id="artist-shuffle-btn" title="Putar acak">
                <i data-lucide="shuffle"></i>
                <span>Shuffle</span>
              </button>
            </div>
          `
          : "";

      const songsSection =
        topSongs.length > 0
          ? `
            <section class="home-section">
              <div class="section-header">
                <h2 class="section-title">Popular</h2>
              </div>
              <div class="track-list-header">
                <span class="col-num">#</span>
                <span>Title</span>
                <span class="col-album">Album</span>
                <span class="col-duration"><i data-lucide="clock"></i></span>
              </div>
              <div class="track-list">
                ${topSongs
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
                            ${coverImgTag(t.cover_url, t.id)}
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
          `
          : "";

      const renderReleaseSection = (title, items) => {
        if (!items.length) return "";
        return `
          <section class="home-section">
            <div class="section-header">
              <h2 class="section-title">${escapeHtml(title)}</h2>
            </div>
            <div class="releases-grid">
              ${items
                .map(
                  (pl) => `
                    <article class="song-card" role="button" tabindex="0" data-artist-pl-id="${escapeHtml(pl.id)}" data-artist-pl-title="${escapeHtml(pl.title)}">
                      <div class="cover-art">
                        <i data-lucide="disc-3" class="cover-icon"></i>
                        ${coverImgTag(pl.cover_url)}
                      </div>
                      <div class="song-title">${escapeHtml(pl.title)}</div>
                      <div class="song-artist">${escapeHtml(pl.subtitle || "")}</div>
                    </article>
                  `
                )
                .join("")}
            </div>
          </section>
        `;
      };

      const videosSection =
        videos.length > 0
          ? `
            <section class="home-section">
              <div class="section-header">
                <h2 class="section-title">Videos</h2>
              </div>
              <div class="releases-grid">
                ${videos
                  .map(
                    (v) => `
                      <article class="song-card" role="button" tabindex="0" data-track-id="${escapeHtml(v.id)}">
                        <div class="cover-art">
                          <i data-lucide="play-circle" class="cover-icon"></i>
                          ${coverImgTag(v.cover_url, v.id)}
                        </div>
                        <div class="song-title">${escapeHtml(v.title)}</div>
                        <div class="song-artist">${escapeHtml(v.artist)}</div>
                      </article>
                    `
                  )
                  .join("")}
              </div>
            </section>
          `
          : "";

      const relatedSection =
        related.length > 0
          ? `
            <section class="home-section">
              <div class="section-header">
                <h2 class="section-title">Fans Might Also Like</h2>
              </div>
              <div class="artist-grid">
                ${related
                  .map(
                    (a) => `
                      <article class="artist-card" role="button" tabindex="0" data-related-artist-id="${escapeHtml(a.id)}" data-related-artist-name="${escapeHtml(a.name)}">
                        <div class="artist-avatar">
                          <i data-lucide="mic-2"></i>
                          ${artistAvatarImgTag(a.avatar_url)}
                        </div>
                        <div class="artist-name">${escapeHtml(a.name)}</div>
                        <div class="artist-role">${escapeHtml(a.subtitle || "Artist")}</div>
                      </article>
                    `
                  )
                  .join("")}
              </div>
            </section>
          `
          : "";

      const emptyFallback =
        !songsSection && !albums.length && !singles.length && !videos.length && !featuredOn.length && !related.length
          ? `<div class="home-empty">Belum ada daftar lagu atau album yang tersedia untuk artis ini.</div>`
          : "";

      bodyHtml = `
        <div class="artist-hero">
          <div class="artist-hero-avatar">
            <i data-lucide="mic-2"></i>
            ${artistAvatarImgTag(page.avatar_url)}
          </div>
          <div class="artist-hero-meta">
            <div class="playlist-label">ARTIST</div>
            <h1 class="title-page">${escapeHtml(page.name || fallbackName)}</h1>
            ${page.subscribers ? `<div class="artist-hero-sub">${escapeHtml(page.subscribers)}</div>` : ""}
            ${actionsHtml}
            ${page.description ? `<p class="artist-hero-bio">${escapeHtml(page.description)}</p>` : ""}
          </div>
        </div>
        ${songsSection}
        ${renderReleaseSection("Albums", albums)}
        ${renderReleaseSection("Singles & EPs", singles)}
        ${videosSection}
        ${renderReleaseSection("Featured On", featuredOn)}
        ${relatedSection}
        ${emptyFallback}
      `;
    }

    container.innerHTML = `
      <div class="artist-topbar">
        <button type="button" class="artist-back-btn" id="artist-back-btn">
          <i data-lucide="arrow-left"></i>
          <span>Artists</span>
        </button>
      </div>
      ${bodyHtml}
    `;

    document.getElementById("artist-back-btn")?.addEventListener("click", () => {
      window.currentPage = "Artists";
      window.renderArtistsPage?.(container, window.__appState);
    });

    if (page && Array.isArray(page.top_songs) && page.top_songs.length > 0) {
      document.getElementById("artist-play-btn")?.addEventListener("click", () => {
        window.playTrackList?.(page.top_songs, { shuffle: false });
      });
      document.getElementById("artist-shuffle-btn")?.addEventListener("click", () => {
        window.playTrackList?.(page.top_songs, { shuffle: true });
      });
    }

    container.querySelectorAll("[data-artist-pl-id]").forEach((card) => {
      const openPl = () => {
        const id = card.dataset.artistPlId;
        const title = card.dataset.artistPlTitle || "Album";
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

    container.querySelectorAll("[data-related-artist-name]").forEach((card) => {
      const openRelated = () => {
        const name = card.dataset.relatedArtistName;
        const id = card.dataset.relatedArtistId || null;
        if (!name) return;
        window.currentPage = "Artist";
        container.scrollTo?.({ top: 0, behavior: "smooth" });
        window.sendToRust?.({ action: "load_artist", name, id });
        window.renderArtistDetailPage?.(container, {
          ...(window.__appState || {}),
          active_artist_name: name,
          artist_page: null,
          is_loading_artist: true,
          artist_error: null,
        });
      };
      card.addEventListener("click", openRelated);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openRelated();
        }
      });
    });

    if (window.lucide) window.lucide.createIcons();
    if (window.highlightActiveTrack) window.highlightActiveTrack();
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

    const tr = window.t || ((k) => k);
    container.innerHTML = `
      <div class="home-header">
        <h1 class="title-page">${escapeHtml(tr("podcasts.title"))}</h1>
        <button class="refresh-btn" id="podcasts-refresh-btn" title="${escapeHtml(tr("common.refresh"))}">
          <i data-lucide="refresh-cw"></i>
          <span>${escapeHtml(tr("common.refresh"))}</span>
        </button>
      </div>

      <form class="search-bar" id="podcast-search-form" autocomplete="off">
        <i data-lucide="search" class="search-icon"></i>
        <input
          id="podcast-search-input"
          class="search-input"
          type="text"
          placeholder="${escapeHtml(tr("podcasts.placeholder"))}"
          value="${escapeHtml(lastPodcastQuery)}"
        />
        <button type="submit" class="search-submit-btn">${escapeHtml(tr("common.search"))}</button>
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

    const tr = window.t || ((k) => k);
    container.innerHTML = `
      <div class="home-header">
        <h1 class="title-page">${escapeHtml(tr("mfy.title"))}</h1>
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
