function sendToRust(payload) {
  window.ipc.postMessage(JSON.stringify(payload));
}
window.sendToRust = sendToRust;

window.__appState = null;
window.currentPage = "Home";

window.onRustMessage = function (state) {
  window.__appState = state;

  const sidebarUserName = document.querySelector(".user-name");
  const sidebarUserRole = document.querySelector(".user-role");
  const avatarBox = document.querySelector(".user-avatar");
  const loginBtn = document.getElementById("btn-account-login");
  const logoutBtn = document.getElementById("btn-account-logout");
  const descEl = document.getElementById("account-menu-desc");

  if (sidebarUserName && state.name) {
    sidebarUserName.textContent = state.has_cookies ? state.name : t("account.guest");
  }
  if (sidebarUserRole) {
    sidebarUserRole.textContent =
      state.handle || (state.has_cookies ? t("account.signed_in") : t("account.sign_in"));
  }
  if (avatarBox) {
    if (state.avatar_url) {
      avatarBox.innerHTML = `<img class="user-avatar-img" src="${state.avatar_url}" alt="" referrerpolicy="no-referrer" onerror="this.remove()" />`;
    } else {
      avatarBox.innerHTML = `<i data-lucide="user"></i>`;
      if (window.lucide) window.lucide.createIcons();
    }
  }
  if (loginBtn && logoutBtn && descEl) {
    loginBtn.hidden = Boolean(state.has_cookies);
    logoutBtn.hidden = !state.has_cookies;
    descEl.textContent = state.has_cookies
      ? t("account.desc_signed_in", { name: state.name })
      : t("account.desc_guest");
  }

  const navNavidrome = document.getElementById("nav-navidrome-item");
  if (navNavidrome) {
    navNavidrome.hidden = !state.integrations?.navidrome_connected;
  }

  renderSidebarPlaylists(state);

  if (window.currentPage === "Home" && window.updateHomeTracks) {
    window.updateHomeTracks(state);
  } else if (window.currentPage === "Discover" && window.updateDiscoverResults) {
    window.updateDiscoverResults(state);
  } else if (window.currentPage === "New Releases" && window.updateNewReleases) {
    window.updateNewReleases(state);
  } else if (window.currentPage === "Playlist") {
    renderPlaylistPage(contentEl, state);
  } else if (window.currentPage === "AI Playlist" && window.updateAiPlaylistPage) {
    window.updateAiPlaylistPage(state);
  } else if (window.currentPage === "Settings" && window.renderSettingsPage) {
    window.renderSettingsPage(contentEl, state);
  } else if (window.currentPage === "Artists" && window.renderArtistsPage) {
    window.renderArtistsPage(contentEl, state);
  } else if (window.currentPage === "Artist" && window.renderArtistDetailPage) {
    window.renderArtistDetailPage(contentEl, state);
  } else if (window.currentPage === "Podcasts" && window.renderPodcastsPage) {
    window.renderPodcastsPage(contentEl, state);
  } else if (window.currentPage === "Made For You" && window.renderMadeForYouPage) {
    window.renderMadeForYouPage(contentEl, state);
  } else if (window.currentPage === "Lyrics" && window.renderLyricsPage) {
    window.renderLyricsPage(contentEl, state);
  } else if (window.currentPage === "Navidrome" && window.renderNavidromePage) {
    window.renderNavidromePage(contentEl, state);
  }

  syncUpdateModal(state);
};

function escapeHtmlApp(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderPlaylistArtwork(coverUrl, tracks, sizeClass, fallbackIcon) {
  const safeCover = (coverUrl || "").trim();
  if (safeCover) {
    return `
      <div class="pl-art ${sizeClass}">
        <i data-lucide="${fallbackIcon}"></i>
        <img class="cover-img" src="${escapeHtmlApp(safeCover)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()" />
      </div>
    `;
  }

  const covers = [];
  const seen = new Set();
  if (Array.isArray(tracks)) {
    for (const t of tracks) {
      if (t?.cover_url && !seen.has(t.cover_url)) {
        seen.add(t.cover_url);
        covers.push(t.cover_url);
        if (covers.length === 4) break;
      }
    }
  }

  if (covers.length >= 2) {
    while (covers.length < 4) {
      covers.push(covers[covers.length % covers.length] || covers[0]);
    }
    return `
      <div class="pl-art ${sizeClass} collage">
        ${covers
          .slice(0, 4)
          .map(
            (url) =>
              `<img src="${escapeHtmlApp(url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'" />`
          )
          .join("")}
      </div>
    `;
  }

  if (covers.length === 1) {
    return `
      <div class="pl-art ${sizeClass}">
        <i data-lucide="${fallbackIcon}"></i>
        <img class="cover-img" src="${escapeHtmlApp(covers[0])}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" />
      </div>
    `;
  }

  return `
    <div class="pl-art ${sizeClass}">
      <i data-lucide="${fallbackIcon}"></i>
    </div>
  `;
}
window.renderPlaylistArtwork = renderPlaylistArtwork;

function renderSidebarPlaylists(state) {
  const listEl = document.getElementById("sidebar-playlists");
  if (!listEl) return;
  const aiPlaylists = Array.isArray(state?.ai_playlists) ? state.ai_playlists : [];
  const ytPlaylists = Array.isArray(state?.playlists) ? state.playlists : [];

  const aiHtml = aiPlaylists
    .map(
      (pl) => `
        <li class="sidebar-playlist-item ai ${state.active_ai_playlist?.id === pl.id && window.currentPage === "AI Playlist" ? "active" : ""}"
            data-ai-playlist-id="${escapeHtmlApp(pl.id)}">
          ${renderPlaylistArtwork("", pl.tracks, "sm", "wand-2")}
          <span>${escapeHtmlApp(pl.title)}</span>
        </li>
      `
    )
    .join("");

  const ytHtml = ytPlaylists
    .map(
      (pl) => `
        <li class="sidebar-playlist-item ${state.active_playlist_id === pl.id && window.currentPage === "Playlist" ? "active" : ""}"
            data-playlist-id="${escapeHtmlApp(pl.id)}"
            data-playlist-title="${escapeHtmlApp(pl.title)}">
          ${renderPlaylistArtwork(pl.cover_url, state.active_playlist_id === pl.id ? state.playlist_tracks : [], "sm", "list-music")}
          <span>${escapeHtmlApp(pl.title)}</span>
        </li>
      `
    )
    .join("");

  listEl.innerHTML = aiHtml + ytHtml;
  if (window.lucide) window.lucide.createIcons();
}

function renderPlaylistPage(container, state) {
  if (!container) return;
  const title = state?.active_playlist_title || "Playlist";
  const tracks = Array.isArray(state?.playlist_tracks) ? state.playlist_tracks : [];
  const activeMeta = (state?.playlists || []).find((p) => p.id === state?.active_playlist_id);
  const heroArt = renderPlaylistArtwork(activeMeta?.cover_url || "", tracks, "lg", "list-music");

  let bodyHtml = "";
  if (state?.is_loading_playlist) {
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
  } else if (state?.playlist_error) {
    bodyHtml = `<div class="home-banner error"><span>${escapeHtmlApp(state.playlist_error)}</span></div>`;
  } else if (tracks.length === 0) {
    bodyHtml = `<div class="home-empty">${escapeHtmlApp(t("playlist.empty"))}</div>`;
  } else {
    bodyHtml = `
      <div class="track-list-header">
        <span class="col-num">#</span>
        <span>${escapeHtmlApp(t("common.title"))}</span>
        <span class="col-album">${escapeHtmlApp(t("common.album"))}</span>
        <span class="col-duration"><i data-lucide="clock"></i></span>
      </div>
      <div class="track-list">
        ${tracks
          .map(
            (t, idx) => `
              <div class="track-row" data-track-id="${escapeHtmlApp(t.id)}">
                <div class="track-index">
                  <span class="track-num">${idx + 1}</span>
                  <i data-lucide="play" class="track-play-icon"></i>
                </div>
                <div class="track-main">
                  <div class="track-thumb" style="background: #252a34;">
                    <i data-lucide="music"></i>
                    ${`<img class="cover-img" src="${escapeHtmlApp(t.cover_url || `https://i.ytimg.com/vi/${encodeURIComponent(t.id)}/hqdefault.jpg`)}" alt="" referrerpolicy="no-referrer" onerror="if(!this.dataset.fb){this.dataset.fb=1;this.src='https://i.ytimg.com/vi/${encodeURIComponent(t.id)}/hqdefault.jpg';}else{this.remove();}" />`}
                  </div>
                  <div class="track-meta">
                    <div class="track-title">${escapeHtmlApp(t.title)}</div>
                    <div class="track-artist">${escapeHtmlApp(t.artist)}</div>
                  </div>
                </div>
                <div class="track-album">${escapeHtmlApp(t.album)}</div>
                <div class="track-duration">${escapeHtmlApp(t.duration_label)}</div>
              </div>
            `
          )
          .join("")}
      </div>
    `;
  }

  const settings = window.getPlayerSettings ? window.getPlayerSettings() : { shuffle: false, repeat: "all" };
  const repeatMode = settings.repeat || "all";
  const repeatIcon = repeatMode === "one" ? "repeat-1" : "repeat";
  const repeatText =
    repeatMode === "one"
      ? t("common.loop_one")
      : repeatMode === "all"
        ? t("common.loop_all")
        : t("common.loop_off");

  const actionsHtml =
    tracks.length > 0 && !state?.is_loading_playlist
      ? `
        <div class="playlist-actions">
          <button type="button" class="playlist-play-btn" id="playlist-play-btn" title="${escapeHtmlApp(t("common.play"))}">
            <i data-lucide="play"></i>
            <span>${escapeHtmlApp(t("common.play"))}</span>
          </button>
          <button type="button" class="playlist-action-btn ${settings.shuffle ? "active" : ""}" id="playlist-shuffle-btn" title="${escapeHtmlApp(settings.shuffle ? t("player.shuffle_on") : t("player.shuffle_off"))}">
            <i data-lucide="shuffle"></i>
            <span>${escapeHtmlApp(t("common.shuffle"))}</span>
          </button>
          <button type="button" class="playlist-action-btn ${repeatMode !== "off" ? "active" : ""}" id="playlist-repeat-btn" title="${escapeHtmlApp(repeatText)}">
            <i data-lucide="${repeatIcon}"></i>
            <span>${escapeHtmlApp(repeatText)}</span>
          </button>
        </div>
      `
      : "";

  container.innerHTML = `
    <div class="playlist-hero">
      ${heroArt}
      <div class="playlist-hero-meta">
        <span class="playlist-hero-label">${escapeHtmlApp(t("common.playlist"))}</span>
        <h1 class="title-page">${escapeHtmlApp(title)}</h1>
        ${actionsHtml}
      </div>
    </div>
    ${bodyHtml}
  `;

  document.getElementById("playlist-play-btn")?.addEventListener("click", () => {
    window.playTrackList?.(tracks);
  });

  document.getElementById("playlist-shuffle-btn")?.addEventListener("click", () => {
    window.playTrackList?.(tracks, { shuffle: true });
  });

  document.getElementById("playlist-repeat-btn")?.addEventListener("click", () => {
    window.cycleRepeatMode?.();
  });

  if (window.lucide) window.lucide.createIcons();
  if (window.highlightActiveTrack) window.highlightActiveTrack();
}

document.addEventListener("click", (event) => {
  const aiItem = event.target.closest(".sidebar-playlist-item[data-ai-playlist-id]");
  if (aiItem) {
    window.currentPage = "AI Playlist";
    syncGeminiButtonState();
    sendToRust({ action: "open_ai_playlist", id: aiItem.dataset.aiPlaylistId });
    if (window.renderAiPlaylistPage) {
      window.renderAiPlaylistPage(contentEl, window.__appState);
    }
    return;
  }

  const plItem = event.target.closest(".sidebar-playlist-item[data-playlist-id]");
  if (!plItem) return;
  const id = plItem.dataset.playlistId;
  const title = plItem.dataset.playlistTitle || "Playlist";
  window.currentPage = "Playlist";
  syncGeminiButtonState();
  sendToRust({ action: "load_playlist", id, title });
});

const geminiBtn = document.getElementById("btn-open-ai");
const settingsBtn = document.getElementById("btn-open-settings");
const lyricsBtn = document.getElementById("player-lyrics");
let previousNonLyricsPage = "Home";

function syncGeminiButtonState() {
  geminiBtn?.classList.toggle("active", window.currentPage === "AI Playlist");
  settingsBtn?.classList.toggle("active", window.currentPage === "Settings");
  lyricsBtn?.classList.toggle("active", window.currentPage === "Lyrics");
  document.querySelectorAll(".menu-item[data-page]").forEach((el) => {
    const page = el.dataset.page;
    const isActive =
      window.currentPage === page ||
      (window.currentPage === "Artist" && page === "Artists");
    el.classList.toggle("active", isActive);
  });
}

function requestLyricsForCurrentTrack() {
  const track = window.getCurrentTrack?.();
  if (!track?.id) return;
  const st = window.__appState;
  if (st?.lyrics?.track_id === track.id || (st?.is_loading_lyrics && st?.lyrics_track_id === track.id)) {
    return;
  }
  sendToRust({
    action: "load_lyrics",
    id: track.id,
    title: track.title || "",
    artist: track.artist || "",
  });
}
window.requestLyricsForCurrentTrack = requestLyricsForCurrentTrack;

lyricsBtn?.addEventListener("click", () => {
  if (window.currentPage === "Lyrics") {
    showPage(previousNonLyricsPage || "Home");
    return;
  }
  previousNonLyricsPage = window.currentPage || "Home";
  window.currentPage = "Lyrics";
  syncGeminiButtonState();
  requestLyricsForCurrentTrack();
  window.renderLyricsPage?.(contentEl, window.__appState);
});

geminiBtn?.addEventListener("click", () => {
  window.currentPage = "AI Playlist";
  syncGeminiButtonState();
  if (window.renderAiPlaylistPage) {
    window.renderAiPlaylistPage(contentEl, window.__appState);
  }
});

document.getElementById("btn-add-playlist")?.addEventListener("click", () => {
  window.currentPage = "Create Playlist";
  syncGeminiButtonState();
  if (contentEl) {
    contentEl.innerHTML = `
      <h1 class="title-page">${escapeHtmlApp(t("playlist.create_title"))}</h1>
      <div class="home-empty">
        ${escapeHtmlApp(t("playlist.create_desc"))}
      </div>
    `;
  }
});

// Custom window drag/controls (decorations: false)
document.addEventListener("mousedown", (event) => {
  if (
    event.button === 0 &&
    event.target.closest("[data-drag-region]") &&
    !event.target.closest(".win-btn, .gemini-btn, button, input")
  ) {
    sendToRust({ action: "drag_window" });
  }
});

document.addEventListener("dblclick", (event) => {
  if (
    !document.body.classList.contains("mini") &&
    event.target.closest("[data-drag-region]") &&
    !event.target.closest(".win-btn, .gemini-btn")
  ) {
    sendToRust({ action: "toggle_maximize" });
  }
});

const PIN_KEY = "resonance:mini_pinned";
const MINI_STYLE_KEY = "resonance:mini_style";
const btnMini = document.getElementById("btn-mini");
const btnPin = document.getElementById("btn-pin");
const btnMiniStyle = document.getElementById("btn-mini-style");

function isPinned() {
  return localStorage.getItem(PIN_KEY) !== "0";
}

function getMiniStyle() {
  return localStorage.getItem(MINI_STYLE_KEY) === "cover" ? "cover" : "compact";
}

function syncMiniButtons() {
  const mini = document.body.classList.contains("mini");
  const pinned = isPinned();
  const style = getMiniStyle();
  const isCover = mini && style === "cover";

  document.body.classList.toggle("mini-cover", isCover);
  document.documentElement.classList.toggle("mini-cover", isCover);

  btnMini?.setAttribute("title", mini ? t("win.mini_exit") : t("win.mini_enter"));
  btnPin?.classList.toggle("active", pinned);
  btnPin?.setAttribute("title", pinned ? t("win.pin_on") : t("win.pin_off"));
  btnMiniStyle?.setAttribute(
    "title",
    style === "cover" ? t("win.mini_to_compact") : t("win.mini_to_cover")
  );
}

function setMiniMode(enabled) {
  const style = getMiniStyle();
  document.body.classList.toggle("mini", enabled);
  document.documentElement.classList.toggle("mini", enabled);
  document.querySelector(".player-bar")?.toggleAttribute("data-drag-region", enabled && style !== "cover");
  syncMiniButtons();
  sendToRust({ action: "set_mini_player", enabled, pinned: isPinned(), style });
}

btnMini?.addEventListener("click", () => {
  btnMini.blur();
  setMiniMode(!document.body.classList.contains("mini"));
});

btnPin?.addEventListener("click", () => {
  btnPin.blur();
  const next = !isPinned();
  localStorage.setItem(PIN_KEY, next ? "1" : "0");
  syncMiniButtons();
  sendToRust({ action: "set_always_on_top", pinned: next });
});

btnMiniStyle?.addEventListener("click", () => {
  btnMiniStyle.blur();
  const next = getMiniStyle() === "cover" ? "compact" : "cover";
  window.setMiniStylePreference(next);
});

window.isMiniPinned = isPinned;
window.onTrayAction = function (action) {
  if (action === "mini") {
    setMiniMode(!document.body.classList.contains("mini"));
  } else if (action === "mute") {
    document.getElementById("player-mute")?.click();
  } else if (action === "like") {
    window.toggleCurrentTrackLike?.();
  }
};
window.setMiniPinnedPreference = function (pinned) {
  localStorage.setItem(PIN_KEY, pinned ? "1" : "0");
  syncMiniButtons();
  sendToRust({ action: "set_always_on_top", pinned: Boolean(pinned) });
};

window.getMiniStyle = getMiniStyle;
window.setMiniStylePreference = function (style) {
  const normalized = style === "cover" ? "cover" : "compact";
  localStorage.setItem(MINI_STYLE_KEY, normalized);
  const inMini = document.body.classList.contains("mini");
  document.querySelector(".player-bar")?.toggleAttribute("data-drag-region", inMini && normalized !== "cover");
  syncMiniButtons();
  if (inMini) {
    sendToRust({ action: "set_mini_player", enabled: true, pinned: isPinned(), style: normalized });
  }
};

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.body.classList.contains("mini")) {
    setMiniMode(false);
  }
});

syncMiniButtons();

document.getElementById("btn-min")?.addEventListener("click", () => {
  sendToRust({ action: "minimize" });
});

document.getElementById("btn-max")?.addEventListener("click", () => {
  sendToRust({ action: "toggle_maximize" });
});

document.getElementById("btn-close")?.addEventListener("click", () => {
  sendToRust({ action: "close" });
});

const userBtn = document.getElementById("sidebar-user-btn");
const accountMenu = document.getElementById("account-menu");

userBtn?.addEventListener("click", (event) => {
  event.stopPropagation();
  if (accountMenu) {
    accountMenu.hidden = !accountMenu.hidden;
  }
});

document.addEventListener("click", (event) => {
  if (accountMenu && !accountMenu.hidden && !event.target.closest(".user-wrapper")) {
    accountMenu.hidden = true;
  }
});

document.getElementById("btn-open-settings")?.addEventListener("click", (event) => {
  event.stopPropagation();
  if (accountMenu) accountMenu.hidden = true;
  window.currentPage = "Settings";
  syncGeminiButtonState();
  window.resetSettingsView?.();
  if (window.renderSettingsPage) {
    window.renderSettingsPage(contentEl, window.__appState);
  }
});

document.getElementById("btn-account-login")?.addEventListener("click", () => {
  if (accountMenu) accountMenu.hidden = true;
  sendToRust({ action: "open_login" });
});

document.getElementById("btn-account-logout")?.addEventListener("click", () => {
  if (accountMenu) accountMenu.hidden = true;
  sendToRust({ action: "sign_out" });
});

const contentEl = document.querySelector(".content");
const PAGE_STALE_MS = 10 * 60 * 1000;
const pageLastFetched = {};

function refreshPageData(label) {
  const now = Date.now();
  pageLastFetched[label] = now;
  const st = window.__appState || {};

  if (label === "Home" || label === "Made For You") {
    if (!st.is_loading_home) sendToRust({ action: "load_home_tracks" });
  } else if (label === "Discover") {
    if (!st.is_loading_mood_genres) sendToRust({ action: "load_mood_genres" });
  } else if (label === "New Releases") {
    if (!st.is_loading_releases) sendToRust({ action: "load_new_releases" });
  } else if (label === "Artists") {
    if (!st.is_loading_artists) {
      const names = window.collectSeedArtistNames?.(st) || [];
      sendToRust({ action: "load_artists", names, force: true });
    }
  } else if (label === "Podcasts") {
    if (!st.is_loading_podcasts) sendToRust({ action: "load_podcasts", query: null });
  } else if (label === "Navidrome") {
    if (!st.is_loading_navidrome) {
      sendToRust({ action: "search_navidrome", query: "" });
      sendToRust({ action: "load_navidrome_home" });
    }
  } else if (label === "Playlist" && st.active_playlist_id) {
    if (!st.is_loading_playlist) {
      sendToRust({
        action: "load_playlist",
        id: st.active_playlist_id,
        title: st.active_playlist_title || "Playlist",
      });
    }
  }
}

function maybeRefreshStale(label) {
  const last = pageLastFetched[label];
  if (!last) {
    pageLastFetched[label] = Date.now();
    return;
  }
  if (Date.now() - last > PAGE_STALE_MS) {
    refreshPageData(label);
  }
}

function showPage(label) {
  window.currentPage = label;
  syncGeminiButtonState();
  if (label === "Home" && window.renderHomePage) {
    window.renderHomePage(contentEl, window.__appState);
    maybeRefreshStale("Home");
  } else if (label === "Discover" && window.renderDiscoverPage) {
    window.renderDiscoverPage(contentEl, window.__appState);
    maybeRefreshStale("Discover");
  } else if (label === "New Releases" && window.renderNewReleasesPage) {
    window.renderNewReleasesPage(contentEl, window.__appState);
    if (!window.__appState?.new_releases?.length && !window.__appState?.is_loading_releases) {
      pageLastFetched["New Releases"] = Date.now();
      sendToRust({ action: "load_new_releases" });
    } else {
      maybeRefreshStale("New Releases");
    }
  } else if (label === "Artists" && window.renderArtistsPage) {
    window.renderArtistsPage(contentEl, window.__appState);
    if (!window.__appState?.artist_sections?.length && !window.__appState?.is_loading_artists) {
      pageLastFetched["Artists"] = Date.now();
      const names = window.collectSeedArtistNames?.(window.__appState) || [];
      sendToRust({ action: "load_artists", names, force: false });
    } else {
      maybeRefreshStale("Artists");
    }
  } else if (label === "Podcasts" && window.renderPodcastsPage) {
    window.renderPodcastsPage(contentEl, window.__appState);
    if (!window.__appState?.podcasts?.length && !window.__appState?.is_loading_podcasts) {
      pageLastFetched["Podcasts"] = Date.now();
      sendToRust({ action: "load_podcasts", query: null });
    } else {
      maybeRefreshStale("Podcasts");
    }
  } else if (label === "Made For You" && window.renderMadeForYouPage) {
    window.renderMadeForYouPage(contentEl, window.__appState);
    maybeRefreshStale("Home");
  } else if (label === "Navidrome" && window.renderNavidromePage) {
    window.resetNavidromeView?.();
    window.renderNavidromePage(contentEl, window.__appState);
    const ndHome = window.__appState?.navidrome_home;
    const hasNd =
      ndHome &&
      (ndHome.songs?.length || ndHome.recent_albums?.length || ndHome.playlists?.length);
    if (!hasNd && !window.__appState?.is_loading_navidrome) {
      pageLastFetched["Navidrome"] = Date.now();
      sendToRust({ action: "load_navidrome_home" });
    } else {
      maybeRefreshStale("Navidrome");
    }
  } else if (contentEl) {
    contentEl.innerHTML = `<h1 class="title-page">${label}</h1>`;
  }
}

document.querySelectorAll(".menu-item").forEach((item) => {
  item.addEventListener("click", () => {
    const label = item.dataset.page || item.querySelector("span")?.textContent;
    if (!label) return;
    if (label === window.currentPage) {
      contentEl?.scrollTo({ top: 0, behavior: "smooth" });
      refreshPageData(label);
    } else {
      showPage(label);
    }
  });
});

document.addEventListener("keydown", (event) => {
  const isRefreshKey =
    event.key === "F5" ||
    ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "r");
  if (!isRefreshKey) return;
  event.preventDefault();
  refreshPageData(window.currentPage || "Home");
});

window.onLanguageChanged = function () {
  syncMiniButtons();
  window.syncPlayerI18n?.();
  if (window.__appState) {
    window.onRustMessage(window.__appState);
  } else {
    showPage(window.currentPage || "Home");
  }
};

window.applyStaticI18n?.();
showPage("Home");

if (window.lucide) {
  window.lucide.createIcons();
}

const UPDATE_PREFS_KEY = "resonance:update_prefs";
let dismissedUpdateTag = null;

function getUpdatePrefs() {
  try {
    const raw = localStorage.getItem(UPDATE_PREFS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      autoCheck: parsed.autoCheck !== false,
      includeBeta: Boolean(parsed.includeBeta),
    };
  } catch (_) {
    return { autoCheck: true, includeBeta: false };
  }
}

function setUpdatePrefs(patch) {
  const next = { ...getUpdatePrefs(), ...(patch || {}) };
  try {
    localStorage.setItem(UPDATE_PREFS_KEY, JSON.stringify(next));
  } catch (_) {}
  return next;
}

window.getUpdatePrefs = getUpdatePrefs;
window.setUpdatePrefs = setUpdatePrefs;
window.triggerUpdateCheck = function () {
  const prefs = getUpdatePrefs();
  sendToRust({ action: "check_updates", include_beta: prefs.includeBeta });
};

const updateModal = document.getElementById("update-modal");
const updateModalBadge = document.getElementById("update-modal-badge");
const updateModalVersion = document.getElementById("update-modal-version");
const updateModalNotes = document.getElementById("update-modal-notes");
const updateModalStatus = document.getElementById("update-modal-status");
const updateModalInstallBtn = document.getElementById("update-modal-install");
const updateModalLaterBtn = document.getElementById("update-modal-later");
const updateModalCloseBtn = document.getElementById("update-modal-close");
const updateModalReleaseBtn = document.getElementById("update-modal-release-link");

function populateUpdateModal(state) {
  const info = state?.update_info;
  if (!info || !updateModal) return;

  if (updateModalBadge) updateModalBadge.hidden = !info.is_prerelease;
  if (updateModalVersion) {
    updateModalVersion.textContent = t("update.modal_prompt", {
      cur: info.current_version,
      next: info.latest_version,
    });
  }
  if (updateModalNotes) {
    updateModalNotes.textContent = info.notes || t("update.modal_default_notes");
  }

  if (updateModalStatus) {
    if (state.is_installing_update) {
      updateModalStatus.hidden = false;
      updateModalStatus.textContent = t("update.modal_downloading");
    } else if (state.update_notice) {
      updateModalStatus.hidden = false;
      updateModalStatus.textContent = state.update_notice;
    } else if (state.update_error) {
      updateModalStatus.hidden = false;
      updateModalStatus.textContent = state.update_error;
    } else {
      updateModalStatus.hidden = true;
      updateModalStatus.textContent = "";
    }
  }

  if (updateModalInstallBtn) {
    updateModalInstallBtn.disabled = Boolean(state.is_installing_update);
    updateModalInstallBtn.textContent = state.is_installing_update
      ? t("update.modal_installing")
      : t("update.modal_install");
  }
}

function syncUpdateModal(state) {
  const info = state?.update_info;
  if (!info || !updateModal) return;

  if (!updateModal.hidden) {
    populateUpdateModal(state);
    return;
  }

  if (info.update_available && info.tag_name && dismissedUpdateTag !== info.tag_name) {
    populateUpdateModal(state);
    updateModal.hidden = false;
    if (window.lucide) window.lucide.createIcons();
  }
}

window.openUpdateModal = function (state) {
  const st = state || window.__appState;
  if (!st?.update_info || !updateModal) return;
  dismissedUpdateTag = null;
  populateUpdateModal(st);
  updateModal.hidden = false;
  if (window.lucide) window.lucide.createIcons();
};

function closeUpdateModal() {
  if (!updateModal) return;
  const tag = window.__appState?.update_info?.tag_name;
  if (tag) dismissedUpdateTag = tag;
  updateModal.hidden = true;
}

updateModalLaterBtn?.addEventListener("click", closeUpdateModal);
updateModalCloseBtn?.addEventListener("click", closeUpdateModal);
updateModal?.addEventListener("click", (e) => {
  if (e.target === updateModal) closeUpdateModal();
});

updateModalReleaseBtn?.addEventListener("click", () => {
  const url = window.__appState?.update_info?.release_url;
  if (url) sendToRust({ action: "open_external_url", url });
});

updateModalInstallBtn?.addEventListener("click", () => {
  sendToRust({ action: "install_update" });
});

sendToRust({ action: "get_state" });

setTimeout(() => {
  if (getUpdatePrefs().autoCheck) {
    window.triggerUpdateCheck();
  }
}, 2500);
