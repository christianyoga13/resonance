(function () {
  let activeLineIdx = -1;
  let lastSyncedLines = [];

  function escapeHtml(text) {
    return String(text ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function coverImgTag(track) {
    const fallbackUrl = track?.id
      ? `https://i.ytimg.com/vi/${encodeURIComponent(track.id)}/hqdefault.jpg`
      : "";
    const src = track?.cover_url || fallbackUrl;
    if (!src) return "";
    const onerr = fallbackUrl
      ? `if(!this.dataset.fb){this.dataset.fb=1;this.src='${fallbackUrl}';}else{this.remove();}`
      : "this.remove()";
    return `<img class="cover-img" src="${escapeHtml(src)}" alt="" referrerpolicy="no-referrer" onerror="${onerr}" />`;
  }

  window.renderLyricsPage = function (container, appState) {
    if (!container) return;

    const state = appState || window.__appState || {};
    const track = window.getCurrentTrack ? window.getCurrentTrack() : null;
    activeLineIdx = -1;
    lastSyncedLines = [];

    const tr = window.t || ((k) => k);

    if (!track) {
      container.innerHTML = `
        <div class="home-header">
          <h1 class="title-page">${escapeHtml(tr("lyrics.title"))}</h1>
        </div>
        <div class="home-empty">
          ${escapeHtml(tr("lyrics.empty"))}
        </div>
      `;
      return;
    }

    const lyrics = state.lyrics && state.lyrics.track_id === track.id ? state.lyrics : null;
    const isLoading = state.is_loading_lyrics && state.lyrics_track_id === track.id;
    const error = state.lyrics_track_id === track.id ? state.lyrics_error : null;

    let bodyHtml = "";
    if (isLoading && !lyrics) {
      const lines = Array.from({ length: 10 })
        .map((_, idx) => {
          const w = 45 + ((idx * 17) % 40);
          return `<div class="skeleton lyrics-skeleton-line" style="width:${w}%;"></div>`;
        })
        .join("");
      bodyHtml = `<div class="lyrics-lines">${lines}</div>`;
    } else if (lyrics && Array.isArray(lyrics.synced) && lyrics.synced.length > 0) {
      lastSyncedLines = lyrics.synced;
      bodyHtml = `
        <div class="lyrics-lines" id="lyrics-lines">
          ${lyrics.synced
            .map(
              (line, idx) =>
                `<button type="button" class="lyrics-line synced" data-line-idx="${idx}" data-time-sec="${line.time_sec}">${escapeHtml(line.text)}</button>`
            )
            .join("")}
        </div>
        ${lyrics.source ? `<div class="lyrics-source">${escapeHtml(tr("lyrics.source", { source: lyrics.source }))}</div>` : ""}
      `;
    } else if (lyrics && lyrics.plain) {
      const lines = lyrics.plain.split(/\r?\n/);
      bodyHtml = `
        <div class="lyrics-lines plain">
          ${lines
            .map((line) =>
              line.trim()
                ? `<p class="lyrics-line plain">${escapeHtml(line)}</p>`
                : `<div class="lyrics-gap"></div>`
            )
            .join("")}
        </div>
        ${lyrics.source ? `<div class="lyrics-source">${escapeHtml(tr("lyrics.source", { source: lyrics.source }))}</div>` : ""}
      `;
    } else if (error) {
      bodyHtml = `<div class="home-empty">${escapeHtml(error)}</div>`;
    } else {
      bodyHtml = `<div class="home-empty">${escapeHtml(tr("lyrics.loading"))}</div>`;
    }

    container.innerHTML = `
      <div class="lyrics-screen">
        <aside class="lyrics-aside">
          <div class="lyrics-cover">
            <i data-lucide="music"></i>
            ${coverImgTag(track)}
          </div>
          <h1 class="lyrics-track-title">${escapeHtml(track.title)}</h1>
          <div class="lyrics-track-artist">${escapeHtml(track.artist)}</div>
          ${track.album && track.album !== "Single" ? `<div class="lyrics-track-album">${escapeHtml(track.album)}</div>` : ""}
        </aside>
        <section class="lyrics-body">
          ${bodyHtml}
        </section>
      </div>
    `;

    container.querySelectorAll(".lyrics-line.synced[data-time-sec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sec = Number(btn.dataset.timeSec);
        if (Number.isFinite(sec)) {
          window.seekToSeconds?.(sec);
        }
      });
    });

    if (window.lucide) window.lucide.createIcons();

    if (lastSyncedLines.length > 0 && window.getCurrentAudioTime) {
      window.syncLyricsTime(window.getCurrentAudioTime(), true);
    }
  };

  window.syncLyricsTime = function (currentSec, forceScroll = false) {
    if (window.currentPage !== "Lyrics" || lastSyncedLines.length === 0) return;

    let idx = -1;
    for (let i = 0; i < lastSyncedLines.length; i++) {
      if (currentSec + 0.15 >= lastSyncedLines[i].time_sec) {
        idx = i;
      } else {
        break;
      }
    }

    if (idx === activeLineIdx && !forceScroll) return;
    activeLineIdx = idx;

    const listEl = document.getElementById("lyrics-lines");
    if (!listEl) return;

    const nodes = listEl.querySelectorAll(".lyrics-line.synced");
    nodes.forEach((node, i) => {
      node.classList.toggle("active", i === idx);
      node.classList.toggle("past", idx >= 0 && i < idx);
    });

    if (idx >= 0 && nodes[idx]) {
      nodes[idx].scrollIntoView({ behavior: forceScroll ? "auto" : "smooth", block: "center" });
    }
  };
})();
