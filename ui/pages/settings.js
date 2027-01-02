// Komponen halaman Settings: menu kategori + sub-halaman pengaturan Resonance
(function () {
  function escapeHtml(text) {
    return String(text ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  let activeSection = null; // null = menu utama | "sound" | "playback" | "mini" | "storage" | "account"

  window.resetSettingsView = function () {
    activeSection = null;
  };

  window.renderSettingsPage = function (container, appState) {
    if (!container) return;

    const state = appState || window.__appState || {};
    const settings = window.getPlayerSettings
      ? window.getPlayerSettings()
      : { autoplay: true, repeat: "all", rememberPlayback: true };
    const miniPinned = window.isMiniPinned ? window.isMiniPinned() : true;
    const miniStyle = window.getMiniStyle ? window.getMiniStyle() : "compact";
    const volume = window.getPlayerVolume ? window.getPlayerVolume() : 80;
    const recentTracks = window.getRecentTracks ? window.getRecentTracks() : [];
    const recentCount = recentTracks.length;
    const eqBands = Array.isArray(window.EQ_BANDS) ? window.EQ_BANDS : [];
    const eqPresets = window.EQ_PRESETS || {};
    const eq = window.getEqSettings
      ? window.getEqSettings()
      : { enabled: false, preset: "flat", gains: eqBands.map(() => 0) };

    const sampleTrack =
      window.getCurrentTrack?.() ||
      recentTracks[0] ||
      (Array.isArray(state.tracks) ? state.tracks[0] : null) || {
        title: "Now Playing",
        artist: "Resonance",
        cover_url: "",
        id: "",
      };
    const sampleCover =
      sampleTrack.cover_url ||
      (sampleTrack.id ? `https://i.ytimg.com/vi/${encodeURIComponent(sampleTrack.id)}/hqdefault.jpg` : "");
    const sampleTitle = sampleTrack.title || "Now Playing";
    const sampleArtist = sampleTrack.artist || "Resonance";
    const sampleArtHtml = sampleCover
      ? `<img src="${escapeHtml(sampleCover)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()" />`
      : `<i data-lucide="music"></i>`;

    // ===== MENU UTAMA SETTINGS =====
    const tr = window.t || ((k) => k);
    const curLang = window.getLanguage ? window.getLanguage() : "id";

    if (!activeSection) {
      const eqStatus = eq.enabled
        ? eqPresets[eq.preset]?.name || tr("common.custom")
        : tr("common.off");
      const miniStatus =
        miniStyle === "cover" ? tr("settings.mini_cover") : tr("settings.mini_compact");
      const accountStatus = state.has_cookies
        ? state.name || tr("account.signed_in")
        : tr("account.guest");
      const updatePrefs = window.getUpdatePrefs
        ? window.getUpdatePrefs()
        : { autoCheck: true, includeBeta: false };
      const curVer = `v${state.app_version || "0.1.0"}`;
      const updateStatus = state.update_info?.update_available
        ? tr("settings.update_badge_meta", { ver: state.update_info.latest_version })
        : updatePrefs.includeBeta
          ? `${curVer} • Beta`
          : curVer;
      const langStatus = curLang === "en" ? "English" : "Bahasa Indonesia";

      const items = [
        {
          id: "sound",
          icon: "audio-lines",
          title: tr("settings.sound"),
          desc: tr("settings.sound_desc"),
          meta: eqStatus,
        },
        {
          id: "playback",
          icon: "play-circle",
          title: tr("settings.playback"),
          desc: tr("settings.playback_desc"),
          meta: `${volume}%`,
        },
        {
          id: "mini",
          icon: "picture-in-picture-2",
          title: tr("settings.mini"),
          desc: tr("settings.mini_desc"),
          meta: miniStatus,
        },
        {
          id: "language",
          icon: "languages",
          title: tr("settings.language"),
          desc: tr("settings.language_desc"),
          meta: langStatus,
        },
        {
          id: "storage",
          icon: "hard-drive",
          title: tr("settings.storage"),
          desc: tr("settings.storage_desc"),
          meta: tr("settings.history_meta", { count: recentCount }),
        },
        {
          id: "updates",
          icon: "download",
          title: tr("settings.updates"),
          desc: tr("settings.updates_desc"),
          meta: updateStatus,
        },
        {
          id: "account",
          icon: "user",
          title: tr("settings.account"),
          desc: tr("settings.account_desc"),
          meta: accountStatus,
        },
      ];

      container.innerHTML = `
        <div class="home-header">
          <h1 class="title-page">${escapeHtml(tr("settings.title"))}</h1>
        </div>
        <div class="settings-menu-list">
          ${items
            .map(
              (item) => `
                <button type="button" class="settings-menu-item" data-settings-nav="${item.id}">
                  <div class="settings-menu-icon"><i data-lucide="${item.icon}"></i></div>
                  <div class="settings-menu-text">
                    <div class="settings-menu-title">${escapeHtml(item.title)}</div>
                    <div class="settings-menu-desc">${escapeHtml(item.desc)}</div>
                  </div>
                  <span class="settings-menu-meta">${escapeHtml(item.meta)}</span>
                  <i data-lucide="chevron-right" class="settings-menu-chevron"></i>
                </button>
              `
            )
            .join("")}
        </div>
      `;

      container.querySelectorAll(".settings-menu-item[data-settings-nav]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeSection = btn.dataset.settingsNav;
          window.renderSettingsPage(container, window.__appState || state);
        });
      });

      if (window.lucide) window.lucide.createIcons();
      return;
    }

    const sectionTitles = {
      sound: tr("settings.sound_short"),
      playback: tr("settings.playback"),
      mini: tr("settings.mini"),
      language: tr("settings.language"),
      storage: tr("settings.storage"),
      updates: tr("settings.updates_short"),
      account: tr("settings.account"),
      navidrome: "Navidrome / Subsonic",
      discord: "Discord Rich Presence",
    };

    const subHeaderHtml = `
      <div class="settings-sub-header">
        <button type="button" class="settings-back-btn" id="settings-back-btn" title="${escapeHtml(tr("settings.back"))}">
          <i data-lucide="chevron-left"></i>
        </button>
        <h1 class="title-page" style="margin:0;">${escapeHtml(sectionTitles[activeSection] || tr("settings.title"))}</h1>
      </div>
    `;

    // ===== SUB-HALAMAN: LANGUAGE =====
    if (activeSection === "language") {
      container.innerHTML = `
        ${subHeaderHtml}
        <div class="settings-sub-body">
          <section class="settings-card">
            <h2 class="settings-card-title">${escapeHtml(tr("settings.lang_label"))}</h2>
            <div class="lang-picker" role="radiogroup" aria-label="${escapeHtml(tr("settings.language"))}">
              <button type="button" class="lang-option ${curLang === "id" ? "selected" : ""}" data-lang="id" role="radio" aria-checked="${curLang === "id"}">
                <span class="mini-radio" aria-hidden="true"></span>
                <div class="mini-style-text">
                  <span class="mini-style-name">${escapeHtml(tr("settings.lang_id"))}</span>
                  <span class="mini-style-hint">${escapeHtml(tr("settings.lang_id_hint"))}</span>
                </div>
              </button>
              <button type="button" class="lang-option ${curLang === "en" ? "selected" : ""}" data-lang="en" role="radio" aria-checked="${curLang === "en"}">
                <span class="mini-radio" aria-hidden="true"></span>
                <div class="mini-style-text">
                  <span class="mini-style-name">${escapeHtml(tr("settings.lang_en"))}</span>
                  <span class="mini-style-hint">${escapeHtml(tr("settings.lang_en_hint"))}</span>
                </div>
              </button>
            </div>
          </section>
        </div>
      `;

      document.getElementById("settings-back-btn")?.addEventListener("click", () => {
        activeSection = null;
        window.renderSettingsPage(container, window.__appState || state);
      });

      container.querySelectorAll(".lang-option[data-lang]").forEach((btn) => {
        btn.addEventListener("click", () => {
          window.setLanguage?.(btn.dataset.lang);
        });
      });

      if (window.lucide) window.lucide.createIcons();
      return;
    }

    // ===== SUB-HALAMAN: PLAYBACK =====
    if (activeSection === "playback") {
      container.innerHTML = `
        ${subHeaderHtml}
        <div class="settings-sub-body">
          <section class="settings-card">
            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">${escapeHtml(tr("settings.autoplay"))}</div>
                <div class="settings-desc">${escapeHtml(tr("settings.autoplay_desc"))}</div>
              </div>
              <label class="settings-switch">
                <input type="checkbox" id="set-autoplay" ${settings.autoplay ? "checked" : ""} />
                <span class="settings-slider"></span>
              </label>
            </div>

            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">${escapeHtml(tr("settings.repeat_mode"))}</div>
                <div class="settings-desc">${escapeHtml(tr("settings.repeat_mode_desc"))}</div>
              </div>
              <select id="set-repeat" class="settings-select">
                <option value="off" ${settings.repeat === "off" ? "selected" : ""}>${escapeHtml(tr("settings.repeat_opt_off"))}</option>
                <option value="all" ${settings.repeat === "all" ? "selected" : ""}>${escapeHtml(tr("settings.repeat_opt_all"))}</option>
                <option value="one" ${settings.repeat === "one" ? "selected" : ""}>${escapeHtml(tr("settings.repeat_opt_one"))}</option>
              </select>
            </div>

            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">${escapeHtml(tr("settings.remember"))}</div>
                <div class="settings-desc">${escapeHtml(tr("settings.remember_desc"))}</div>
              </div>
              <label class="settings-switch">
                <input type="checkbox" id="set-remember" ${settings.rememberPlayback ? "checked" : ""} />
                <span class="settings-slider"></span>
              </label>
            </div>

            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">${escapeHtml(tr("settings.ambient_bg"))}</div>
                <div class="settings-desc">${escapeHtml(tr("settings.ambient_bg_desc"))}</div>
              </div>
              <label class="settings-switch">
                <input type="checkbox" id="set-ambient-bg" ${settings.ambientBackground !== false ? "checked" : ""} />
                <span class="settings-slider"></span>
              </label>
            </div>

            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">${escapeHtml(tr("settings.volume"))}</div>
                <div class="settings-desc">${escapeHtml(tr("settings.volume_desc"))}</div>
              </div>
              <div class="settings-volume-control">
                <input type="range" id="set-volume" class="player-slider settings-vol-slider" min="0" max="100" value="${volume}" />
                <span class="settings-vol-value" id="set-volume-value">${volume}%</span>
              </div>
            </div>
          </section>
        </div>
      `;

      document.getElementById("settings-back-btn")?.addEventListener("click", () => {
        activeSection = null;
        window.renderSettingsPage(container, window.__appState || state);
      });
      document.getElementById("set-autoplay")?.addEventListener("change", (e) => {
        window.updatePlayerSettings?.({ autoplay: e.target.checked });
      });
      document.getElementById("set-repeat")?.addEventListener("change", (e) => {
        window.updatePlayerSettings?.({ repeat: e.target.value });
      });
      document.getElementById("set-remember")?.addEventListener("change", (e) => {
        window.updatePlayerSettings?.({ rememberPlayback: e.target.checked });
      });
      document.getElementById("set-ambient-bg")?.addEventListener("change", (e) => {
        window.updatePlayerSettings?.({ ambientBackground: e.target.checked });
      });
      const volInput = document.getElementById("set-volume");
      const volLabel = document.getElementById("set-volume-value");
      volInput?.addEventListener("input", () => {
        const val = Number(volInput.value);
        if (volLabel) volLabel.textContent = `${val}%`;
        window.setPlayerVolume?.(val);
      });

      if (window.lucide) window.lucide.createIcons();
      return;
    }

    // ===== SUB-HALAMAN: MINI PLAYER =====
    if (activeSection === "mini") {
      container.innerHTML = `
        ${subHeaderHtml}
        <div class="settings-sub-body">
          <section class="settings-card">
            <h2 class="settings-card-title">${escapeHtml(tr("settings.mini_layout"))}</h2>
            <div class="mini-style-picker" role="radiogroup" aria-label="Mini Player style">
              <button type="button" class="mini-style-option ${miniStyle === "compact" ? "selected" : ""}" data-mini-style="compact" role="radio" aria-checked="${miniStyle === "compact"}">
                <div class="mini-preview-stage">
                  <div class="mini-mock mini-mock-compact">
                    <div class="mm-top">
                      <i data-lucide="pin"></i>
                      <i data-lucide="maximize-2"></i>
                      <i data-lucide="x"></i>
                    </div>
                    <div class="mm-compact-row">
                      <div class="mm-thumb">${sampleArtHtml}</div>
                      <div class="mm-meta">
                        <div class="mm-title">${escapeHtml(sampleTitle)}</div>
                        <div class="mm-artist">${escapeHtml(sampleArtist)}</div>
                      </div>
                      <div class="mm-btns">
                        <i data-lucide="skip-back"></i>
                        <span class="mm-play"><i data-lucide="play"></i></span>
                        <i data-lucide="skip-forward"></i>
                      </div>
                    </div>
                    <div class="mm-bottom">
                      <span class="mm-time">0:42</span>
                      <div class="mm-bar"><span class="mm-bar-fill"></span></div>
                      <span class="mm-time">3:04</span>
                    </div>
                  </div>
                </div>
                <div class="mini-style-footer">
                  <span class="mini-radio" aria-hidden="true"></span>
                  <div class="mini-style-text">
                    <span class="mini-style-name">${escapeHtml(tr("settings.mini_compact"))}</span>
                    <span class="mini-style-hint">${escapeHtml(tr("settings.mini_compact_hint"))}</span>
                  </div>
                </div>
              </button>

              <button type="button" class="mini-style-option ${miniStyle === "cover" ? "selected" : ""}" data-mini-style="cover" role="radio" aria-checked="${miniStyle === "cover"}">
                <div class="mini-preview-stage">
                  <div class="mini-mock mini-mock-cover">
                    <div class="mm-top">
                      <i data-lucide="pin"></i>
                      <i data-lucide="maximize-2"></i>
                      <i data-lucide="x"></i>
                    </div>
                    <div class="mm-big-art">${sampleArtHtml}</div>
                    <div class="mm-meta cover">
                      <div class="mm-title">${escapeHtml(sampleTitle)}</div>
                      <div class="mm-artist">${escapeHtml(sampleArtist)}</div>
                    </div>
                    <div class="mm-bar"><span class="mm-bar-fill"></span></div>
                    <div class="mm-btns center">
                      <i data-lucide="skip-back"></i>
                      <span class="mm-play sm"><i data-lucide="play"></i></span>
                      <i data-lucide="skip-forward"></i>
                    </div>
                  </div>
                </div>
                <div class="mini-style-footer">
                  <span class="mini-radio" aria-hidden="true"></span>
                  <div class="mini-style-text">
                    <span class="mini-style-name">${escapeHtml(tr("settings.mini_cover"))}</span>
                    <span class="mini-style-hint">${escapeHtml(tr("settings.mini_cover_hint"))}</span>
                  </div>
                </div>
              </button>
            </div>

            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">${escapeHtml(tr("settings.always_on_top"))}</div>
                <div class="settings-desc">${escapeHtml(tr("settings.always_on_top_desc"))}</div>
              </div>
              <label class="settings-switch">
                <input type="checkbox" id="set-mini-pinned" ${miniPinned ? "checked" : ""} />
                <span class="settings-slider"></span>
              </label>
            </div>
          </section>
        </div>
      `;

      document.getElementById("settings-back-btn")?.addEventListener("click", () => {
        activeSection = null;
        window.renderSettingsPage(container, window.__appState || state);
      });
      container.querySelectorAll(".mini-style-option[data-mini-style]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const chosen = btn.dataset.miniStyle;
          window.setMiniStylePreference?.(chosen);
          container.querySelectorAll(".mini-style-option[data-mini-style]").forEach((b) => {
            const isSel = b.dataset.miniStyle === chosen;
            b.classList.toggle("selected", isSel);
            b.setAttribute("aria-checked", String(isSel));
          });
        });
      });
      document.getElementById("set-mini-pinned")?.addEventListener("change", (e) => {
        window.setMiniPinnedPreference?.(e.target.checked);
      });

      if (window.lucide) window.lucide.createIcons();
      return;
    }

    // ===== SUB-HALAMAN: STORAGE & HISTORY =====
    if (activeSection === "storage") {
      container.innerHTML = `
        ${subHeaderHtml}
        <div class="settings-sub-body">
          <section class="settings-card">
            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">${escapeHtml(tr("settings.history"))}</div>
                <div class="settings-desc" id="set-history-desc">${escapeHtml(tr("settings.history_count", { count: recentCount }))}</div>
              </div>
              <button type="button" class="refresh-btn" id="set-clear-history">${escapeHtml(tr("settings.clear_history"))}</button>
            </div>

            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">${escapeHtml(tr("settings.audio_cache"))}</div>
                <div class="settings-desc" id="set-cache-desc">${escapeHtml(tr("settings.audio_cache_desc"))}</div>
              </div>
              <button type="button" class="refresh-btn" id="set-clear-cache">${escapeHtml(tr("settings.clear_cache"))}</button>
            </div>

            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">${escapeHtml(tr("settings.sync_library"))}</div>
                <div class="settings-desc" id="set-sync-desc">${escapeHtml(tr("settings.sync_library_desc"))}</div>
              </div>
              <button type="button" class="refresh-btn" id="set-refresh-all">${escapeHtml(tr("settings.refresh_now"))}</button>
            </div>
          </section>
        </div>
      `;

      document.getElementById("settings-back-btn")?.addEventListener("click", () => {
        activeSection = null;
        window.renderSettingsPage(container, window.__appState || state);
      });
      document.getElementById("set-clear-history")?.addEventListener("click", () => {
        window.clearPlayHistory?.();
        const desc = document.getElementById("set-history-desc");
        if (desc) desc.textContent = tr("settings.history_cleared");
      });
      document.getElementById("set-clear-cache")?.addEventListener("click", () => {
        window.sendToRust?.({ action: "clear_audio_cache" });
        const desc = document.getElementById("set-cache-desc");
        if (desc) desc.textContent = tr("settings.audio_cache_cleared");
      });
      document.getElementById("set-refresh-all")?.addEventListener("click", () => {
        window.sendToRust?.({ action: "load_home_tracks" });
        window.sendToRust?.({ action: "load_new_releases" });
        window.sendToRust?.({ action: "load_mood_genres" });
        const desc = document.getElementById("set-sync-desc");
        if (desc) desc.textContent = tr("settings.syncing");
      });

      if (window.lucide) window.lucide.createIcons();
      return;
    }

    // ===== SUB-HALAMAN: UPDATES =====
    if (activeSection === "updates") {
      const updatePrefs = window.getUpdatePrefs
        ? window.getUpdatePrefs()
        : { autoCheck: true, includeBeta: false };
      const curVer = `v${state.app_version || "0.1.0"}`;
      const info = state.update_info;

      let statusText = tr("settings.current_ver", { ver: curVer });
      if (state.is_checking_update) {
        statusText = tr("settings.checking_msg");
      } else if (state.is_installing_update) {
        statusText = tr("settings.downloading_msg");
      } else if (state.update_notice) {
        statusText = state.update_notice;
      } else if (state.update_error) {
        statusText = state.update_error;
      } else if (info?.update_available) {
        statusText = tr("settings.update_avail_msg", {
          ver: info.latest_version,
          beta: info.is_prerelease ? " (Beta)" : "",
        });
      } else if (info) {
        statusText = tr("settings.up_to_date", { ver: curVer });
      }

      container.innerHTML = `
        ${subHeaderHtml}
        <div class="settings-sub-body">
          <section class="settings-card">
            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">${escapeHtml(tr("settings.check_updates"))}</div>
                <div class="settings-desc">${escapeHtml(statusText)}</div>
              </div>
              <div class="settings-btn-group">
                ${
                  info?.update_available
                    ? `<button type="button" class="playlist-play-btn" id="set-open-update-modal">Update v${escapeHtml(info.latest_version)}</button>`
                    : ""
                }
                <button type="button" class="refresh-btn" id="set-check-updates" ${state.is_checking_update ? "disabled" : ""}>
                  ${escapeHtml(state.is_checking_update ? tr("settings.checking") : tr("settings.check_now"))}
                </button>
              </div>
            </div>

            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">${escapeHtml(tr("settings.beta_mode"))}</div>
                <div class="settings-desc">${escapeHtml(tr("settings.beta_mode_desc"))}</div>
              </div>
              <label class="settings-switch">
                <input type="checkbox" id="set-update-beta" ${updatePrefs.includeBeta ? "checked" : ""} />
                <span class="settings-slider"></span>
              </label>
            </div>

            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">${escapeHtml(tr("settings.auto_check"))}</div>
                <div class="settings-desc">${escapeHtml(tr("settings.auto_check_desc"))}</div>
              </div>
              <label class="settings-switch">
                <input type="checkbox" id="set-update-auto" ${updatePrefs.autoCheck ? "checked" : ""} />
                <span class="settings-slider"></span>
              </label>
            </div>
          </section>
        </div>
      `;

      document.getElementById("settings-back-btn")?.addEventListener("click", () => {
        activeSection = null;
        window.renderSettingsPage(container, window.__appState || state);
      });
      document.getElementById("set-check-updates")?.addEventListener("click", () => {
        window.triggerUpdateCheck?.();
      });
      document.getElementById("set-open-update-modal")?.addEventListener("click", () => {
        window.openUpdateModal?.(window.__appState || state);
      });
      document.getElementById("set-update-beta")?.addEventListener("change", (e) => {
        window.setUpdatePrefs?.({ includeBeta: e.target.checked });
        window.triggerUpdateCheck?.();
      });
      document.getElementById("set-update-auto")?.addEventListener("change", (e) => {
        window.setUpdatePrefs?.({ autoCheck: e.target.checked });
      });

      if (window.lucide) window.lucide.createIcons();
      return;
    }

    // ===== SUB-HALAMAN: NAVIDROME CONFIG =====
    if (activeSection === "navidrome") {
      const integ = state.integrations || {};
      const fmt = integ.navidrome_stream_format || "raw";
      const statusHtml = state.navidrome_test_status
        ? `<div class="integration-status ok">${escapeHtml(state.navidrome_test_status)}</div>`
        : state.navidrome_test_error
          ? `<div class="integration-status err">${escapeHtml(state.navidrome_test_error)}</div>`
          : "";

      container.innerHTML = `
        ${subHeaderHtml}
        <div class="settings-sub-body">
          <section class="settings-card">
            <div class="integration-form">
              <label class="integration-field">
                <span class="settings-label">${escapeHtml(tr("integ.nd_url"))}</span>
                <input type="text" id="nd-server-url" class="integration-input" placeholder="https://music.example.com" value="${escapeHtml(integ.navidrome_server_url || "")}" />
              </label>
              <label class="integration-field">
                <span class="settings-label">${escapeHtml(tr("integ.nd_secret"))}</span>
                <input type="password" id="nd-secret" class="integration-input" placeholder="${escapeHtml(integ.navidrome_has_secret ? tr("integ.nd_secret_saved") : tr("integ.nd_secret_ph"))}" value="" />
              </label>
              <label class="integration-field">
                <span class="settings-label">${escapeHtml(tr("integ.nd_user"))}</span>
                <input type="text" id="nd-username" class="integration-input" placeholder="${escapeHtml(tr("integ.nd_user_ph"))}" value="${escapeHtml(integ.navidrome_username || "")}" />
              </label>
              <label class="integration-field">
                <span class="settings-label">${escapeHtml(tr("integ.nd_format"))}</span>
                <select id="nd-format" class="settings-select" style="width:100%;">
                  <option value="raw" ${fmt === "raw" ? "selected" : ""}>Original (FLAC / M4A / MP3)</option>
                  <option value="mp3" ${fmt === "mp3" ? "selected" : ""}>MP3 320 kbps</option>
                  <option value="opus" ${fmt === "opus" ? "selected" : ""}>Opus 192 kbps</option>
                </select>
              </label>
              ${statusHtml}
              <div class="integration-actions">
                <button type="button" class="refresh-btn" id="nd-test-btn" ${state.is_testing_navidrome ? "disabled" : ""}>
                  ${escapeHtml(state.is_testing_navidrome ? tr("integ.testing") : tr("integ.test_conn"))}
                </button>
                <button type="button" class="playlist-play-btn" id="nd-save-btn">
                  ${escapeHtml(tr("integ.save_connect"))}
                </button>
                ${
                  integ.navidrome_connected
                    ? `<button type="button" class="refresh-btn" id="nd-disconnect-btn">${escapeHtml(tr("integ.disconnect"))}</button>`
                    : ""
                }
              </div>
            </div>
          </section>
        </div>
      `;

      document.getElementById("settings-back-btn")?.addEventListener("click", () => {
        activeSection = "account";
        window.renderSettingsPage(container, window.__appState || state);
      });
      document.getElementById("nd-test-btn")?.addEventListener("click", () => {
        window.sendToRust?.({
          action: "test_navidrome",
          server_url: document.getElementById("nd-server-url")?.value || "",
          username: document.getElementById("nd-username")?.value || "",
          password_or_key: document.getElementById("nd-secret")?.value || "",
        });
      });
      document.getElementById("nd-save-btn")?.addEventListener("click", () => {
        window.sendToRust?.({
          action: "save_navidrome_config",
          server_url: document.getElementById("nd-server-url")?.value || "",
          username: document.getElementById("nd-username")?.value || "",
          password_or_key: document.getElementById("nd-secret")?.value || "",
          stream_format: document.getElementById("nd-format")?.value || "raw",
        });
      });
      document.getElementById("nd-disconnect-btn")?.addEventListener("click", () => {
        window.sendToRust?.({ action: "disconnect_navidrome" });
      });

      if (window.lucide) window.lucide.createIcons();
      return;
    }

    // ===== SUB-HALAMAN: DISCORD CONFIG =====
    if (activeSection === "discord") {
      const integ = state.integrations || {};
      container.innerHTML = `
        ${subHeaderHtml}
        <div class="settings-sub-body">
          <section class="settings-card">
            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">Discord Rich Presence</div>
                <div class="settings-desc">${escapeHtml(tr("integ.discord_desc"))}</div>
              </div>
              <label class="settings-switch">
                <input type="checkbox" id="dc-enabled" ${integ.discord_enabled ? "checked" : ""} />
                <span class="settings-slider"></span>
              </label>
            </div>
            <div class="integration-form" style="margin-top:12px;">
              <label class="integration-field">
                <span class="settings-label">${escapeHtml(tr("integ.discord_app_id"))}</span>
                <input type="text" id="dc-app-id" class="integration-input" placeholder="${escapeHtml(tr("integ.discord_app_id_ph"))}" value="${escapeHtml(integ.discord_custom_app_id || "")}" />
              </label>
              <div class="integration-actions">
                <button type="button" class="playlist-play-btn" id="dc-save-btn">${escapeHtml(tr("integ.save"))}</button>
              </div>
            </div>
          </section>
        </div>
      `;

      const saveDiscord = () => {
        window.sendToRust?.({
          action: "save_discord_config",
          enabled: Boolean(document.getElementById("dc-enabled")?.checked),
          custom_app_id: document.getElementById("dc-app-id")?.value || "",
        });
      };

      document.getElementById("settings-back-btn")?.addEventListener("click", () => {
        activeSection = "account";
        window.renderSettingsPage(container, window.__appState || state);
      });
      document.getElementById("dc-enabled")?.addEventListener("change", saveDiscord);
      document.getElementById("dc-save-btn")?.addEventListener("click", saveDiscord);

      if (window.lucide) window.lucide.createIcons();
      return;
    }

    // ===== SUB-HALAMAN: ACCOUNT & INTEGRATIONS =====
    if (activeSection === "account") {
      const integ = state.integrations || { share_yt_history: true, yt_premium_audio: false };
      const ndStatus = integ.navidrome_connected
        ? integ.navidrome_username || tr("integ.connected")
        : tr("integ.not_connected");
      const dcStatus = integ.discord_enabled
        ? integ.discord_connected
          ? tr("integ.connected")
          : tr("integ.enabled")
        : tr("integ.not_connected");

      container.innerHTML = `
        ${subHeaderHtml}
        <div class="settings-sub-body">
          <section class="settings-card" style="margin-bottom:16px;">
            <div class="settings-row">
              <div class="integ-row-left">
                <div class="settings-menu-icon"><i data-lucide="play-circle"></i></div>
                <div class="settings-info">
                  <div class="settings-label">YouTube Music</div>
                  <div class="settings-desc">${state.has_cookies ? escapeHtml(state.name || "YouTube Account") : escapeHtml(tr("integ.not_signed_in"))}</div>
                </div>
              </div>
              ${
                state.has_cookies
                  ? `<button type="button" class="refresh-btn" id="set-signout">${escapeHtml(tr("account.sign_out"))}</button>`
                  : `<button type="button" class="refresh-btn" id="set-signin">${escapeHtml(tr("account.sign_in"))}</button>`
              }
            </div>

            <button type="button" class="integ-nav-row" id="open-nd-settings">
              <div class="integ-row-left">
                <div class="settings-menu-icon"><i data-lucide="server"></i></div>
                <div class="settings-info">
                  <div class="settings-label">Navidrome / Subsonic</div>
                  <div class="settings-desc">${escapeHtml(integ.navidrome_connected ? integ.navidrome_server_url : tr("integ.nd_short_desc"))}</div>
                </div>
              </div>
              <span class="settings-menu-meta">${escapeHtml(ndStatus)}</span>
              <i data-lucide="chevron-right" class="settings-menu-chevron"></i>
            </button>

            <div class="settings-row">
              <div class="integ-row-left">
                <div class="settings-menu-icon"><i data-lucide="disc-3"></i></div>
                <div class="settings-info">
                  <div class="settings-label">Spotify</div>
                  <div class="settings-desc">${escapeHtml(tr("integ.spotify_soon"))}</div>
                </div>
              </div>
              <span class="settings-menu-meta">${escapeHtml(tr("integ.phase_2"))}</span>
            </div>

            <button type="button" class="integ-nav-row" id="open-dc-settings">
              <div class="integ-row-left">
                <div class="settings-menu-icon"><i data-lucide="gamepad-2"></i></div>
                <div class="settings-info">
                  <div class="settings-label">Discord</div>
                  <div class="settings-desc">${escapeHtml(tr("integ.discord_short_desc"))}</div>
                </div>
              </div>
              <span class="settings-menu-meta">${escapeHtml(dcStatus)}</span>
              <i data-lucide="chevron-right" class="settings-menu-chevron"></i>
            </button>
          </section>

          <section class="settings-card" style="margin-bottom:16px;">
            <div class="settings-row">
              <div class="integ-row-left">
                <div class="settings-menu-icon"><i data-lucide="history"></i></div>
                <div class="settings-info">
                  <div class="settings-label">${escapeHtml(tr("integ.yt_share"))}</div>
                  <div class="settings-desc">${escapeHtml(tr("integ.yt_share_desc"))}</div>
                </div>
              </div>
              <label class="settings-switch">
                <input type="checkbox" id="set-yt-share" ${integ.share_yt_history !== false ? "checked" : ""} />
                <span class="settings-slider"></span>
              </label>
            </div>

            <div class="settings-row">
              <div class="integ-row-left">
                <div class="settings-menu-icon"><i data-lucide="sparkles"></i></div>
                <div class="settings-info">
                  <div class="settings-label">${escapeHtml(tr("integ.yt_premium"))}</div>
                  <div class="settings-desc">${escapeHtml(tr("integ.yt_premium_desc"))}</div>
                </div>
              </div>
              <label class="settings-switch">
                <input type="checkbox" id="set-yt-premium" ${integ.yt_premium_audio ? "checked" : ""} />
                <span class="settings-slider"></span>
              </label>
            </div>
          </section>

          <section class="settings-card">
            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">Resonance</div>
                <div class="settings-desc">${escapeHtml(tr("settings.about_desc"))}</div>
              </div>
              <span class="settings-version">v${escapeHtml(state.app_version || "0.1.0")}</span>
            </div>
          </section>
        </div>
      `;

      const saveYtPrefs = () => {
        window.sendToRust?.({
          action: "save_yt_prefs",
          share_yt_history: Boolean(document.getElementById("set-yt-share")?.checked),
          yt_premium_audio: Boolean(document.getElementById("set-yt-premium")?.checked),
        });
      };

      document.getElementById("settings-back-btn")?.addEventListener("click", () => {
        activeSection = null;
        window.renderSettingsPage(container, window.__appState || state);
      });
      document.getElementById("open-nd-settings")?.addEventListener("click", () => {
        activeSection = "navidrome";
        window.renderSettingsPage(container, window.__appState || state);
      });
      document.getElementById("open-dc-settings")?.addEventListener("click", () => {
        activeSection = "discord";
        window.renderSettingsPage(container, window.__appState || state);
      });
      document.getElementById("set-yt-share")?.addEventListener("change", saveYtPrefs);
      document.getElementById("set-yt-premium")?.addEventListener("change", saveYtPrefs);
      document.getElementById("set-signin")?.addEventListener("click", () => {
        window.sendToRust?.({ action: "open_login" });
      });
      document.getElementById("set-signout")?.addEventListener("click", () => {
        window.sendToRust?.({ action: "sign_out" });
      });

      if (window.lucide) window.lucide.createIcons();
      return;
    }

    // ===== SUB-HALAMAN: SOUND & EQUALIZER =====
    const formatDb = (val) => {
      const n = Number(val) || 0;
      const str = Number.isInteger(n) ? String(n) : n.toFixed(1);
      return n > 0 ? `+${str} dB` : `${str} dB`;
    };

    const bandTypeLabel = (type) => {
      if (type === "lowshelf") return "Low Shelf";
      if (type === "highshelf") return "High Shelf";
      return "Peaking";
    };

    let selectedBandIdx = 0;
    let eqRangeDb = 12;

    const presetPillsHtml = Object.entries(eqPresets)
      .map(
        ([key, item]) => `
          <button type="button" class="eq-preset-pill ${eq.preset === key ? "active" : ""}" data-eq-preset="${escapeHtml(key)}">
            ${escapeHtml(item.name)}
          </button>
        `
      )
      .join("");

    const bandChipsHtml = eqBands
      .map(
        (band, idx) => `
          <button type="button" class="eq-band-chip ${idx === 0 ? "active" : ""}" data-eq-chip="${idx}">
            <span class="eq-chip-num">${idx + 1}</span>
            <span class="eq-chip-freq">${escapeHtml(band.label)}</span>
          </button>
        `
      )
      .join("");

    container.innerHTML = `
      ${subHeaderHtml}
      <div class="settings-sub-body wide">
        <section class="settings-card">
          <div class="eq-top-banner">
            <div class="eq-top-left">
              <div class="eq-top-icon"><i data-lucide="audio-lines"></i></div>
              <div class="settings-info">
                <div class="settings-label">${escapeHtml(tr("settings.eq_title"))}</div>
                <div class="settings-desc">${escapeHtml(tr("settings.eq_desc"))}</div>
              </div>
            </div>
            <label class="settings-switch" title="${escapeHtml(tr("settings.sound"))}">
              <input type="checkbox" id="set-eq-enabled" ${eq.enabled ? "checked" : ""} />
              <span class="settings-slider"></span>
            </label>
          </div>

          <div class="eq-body ${eq.enabled ? "" : "disabled"}" id="eq-body">
            <div class="eq-sublabel">${escapeHtml(tr("settings.eq_profile"))}</div>
            <div class="eq-presets-row" id="eq-presets-row">
              ${presetPillsHtml}
            </div>

            <div class="eq-sublabel">${escapeHtml(tr("settings.eq_equaliser"))}</div>
            <div class="eq-graph-panel">
              <div class="eq-graph-toolbar">
                <div class="eq-toolbar-left">
                  <span class="eq-active-profile" id="eq-active-profile">${escapeHtml(eqPresets[eq.preset]?.name || tr("common.custom"))}</span>
                  <button type="button" class="eq-text-btn" id="set-eq-reset">${escapeHtml(tr("common.reset"))}</button>
                </div>
                <div class="eq-toolbar-right">
                  <div class="eq-scale-group" role="group" aria-label="Scale range">
                    <button type="button" class="eq-scale-btn" data-eq-scale="6">±6</button>
                    <button type="button" class="eq-scale-btn active" data-eq-scale="12">±12</button>
                  </div>
                </div>
              </div>

              <div class="eq-svg-wrap" id="eq-svg-wrap">
                <svg id="eq-svg" class="eq-svg" viewBox="0 0 760 220" preserveAspectRatio="none"></svg>
              </div>

              <div class="eq-chips-row" id="eq-chips-row">
                ${bandChipsHtml}
              </div>

              <div class="eq-detail-bar" id="eq-detail-bar">
                <span class="eq-detail-badge" id="eq-detail-badge">1</span>
                <span class="eq-detail-label" id="eq-detail-label">32Hz • Low Shelf</span>
                <input type="range" class="player-slider eq-detail-slider" id="eq-detail-slider" min="-12" max="12" step="0.5" value="${eq.gains?.[0] ?? 0}" />
                <span class="eq-detail-val" id="eq-detail-val">${formatDb(eq.gains?.[0] ?? 0)}</span>
                <button type="button" class="eq-text-btn" id="eq-detail-zero">0 dB</button>
              </div>
            </div>
          </div>
        </section>
      </div>
    `;

    document.getElementById("settings-back-btn")?.addEventListener("click", () => {
      activeSection = null;
      window.renderSettingsPage(container, window.__appState || state);
    });

    const eqBody = document.getElementById("eq-body");
    const eqSvg = document.getElementById("eq-svg");
    const activeProfileEl = document.getElementById("eq-active-profile");
    const detailBadge = document.getElementById("eq-detail-badge");
    const detailLabel = document.getElementById("eq-detail-label");
    const detailSlider = document.getElementById("eq-detail-slider");
    const detailVal = document.getElementById("eq-detail-val");

    const SVG_W = 760;
    const SVG_H = 220;
    const PAD_L = 36;
    const PAD_R = 16;
    const PAD_T = 16;
    const PAD_B = 26;
    const PLOT_W = SVG_W - PAD_L - PAD_R;
    const PLOT_H = SVG_H - PAD_T - PAD_B;
    const MIN_LOG = Math.log10(20);
    const MAX_LOG = Math.log10(20000);
    const FREQ_TICKS = [
      { f: 20, label: "20" },
      { f: 50, label: "50" },
      { f: 100, label: "100" },
      { f: 200, label: "200" },
      { f: 500, label: "500" },
      { f: 1000, label: "1k" },
      { f: 2000, label: "2k" },
      { f: 5000, label: "5k" },
      { f: 10000, label: "10k" },
      { f: 20000, label: "20k" },
    ];

    const freqToX = (freq) =>
      PAD_L + ((Math.log10(Math.max(20, Math.min(20000, freq))) - MIN_LOG) / (MAX_LOG - MIN_LOG)) * PLOT_W;

    const dbToY = (db) => {
      const clamped = Math.max(-eqRangeDb, Math.min(eqRangeDb, db));
      return PAD_T + ((eqRangeDb - clamped) / (eqRangeDb * 2)) * PLOT_H;
    };

    const yToDb = (y) => {
      const norm = (y - PAD_T) / PLOT_H;
      const raw = eqRangeDb - norm * (eqRangeDb * 2);
      const clamped = Math.max(-12, Math.min(12, raw));
      return Math.round(clamped * 2) / 2;
    };

    function buildSmoothPath(points) {
      if (points.length < 2) return "";
      let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
      for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[Math.max(0, i - 1)];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[Math.min(points.length - 1, i + 2)];
        const cp1x = p1.x + (p2.x - p0.x) / 6;
        const cp1y = p1.y + (p2.y - p0.y) / 6;
        const cp2x = p2.x - (p3.x - p1.x) / 6;
        const cp2y = p2.y - (p3.y - p1.y) / 6;
        d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
      }
      return d;
    }

    function renderEqGraph(curEq) {
      if (!eqSvg || !curEq) return;
      const gains = curEq.gains || eqBands.map(() => 0);
      const zeroY = dbToY(0);
      const dbTicks = eqRangeDb === 6 ? [6, 3, 0, -3, -6] : [12, 6, 0, -6, -12];

      const hLines = dbTicks
        .map((db) => {
          const y = dbToY(db).toFixed(1);
          const isZero = db === 0;
          const label = db > 0 ? `+${db}` : String(db);
          return `
            <line x1="${PAD_L}" y1="${y}" x2="${SVG_W - PAD_R}" y2="${y}" class="${isZero ? "eq-grid-zero" : "eq-grid-line"}" />
            <text x="${PAD_L - 8}" y="${Number(y) + 3.5}" text-anchor="end" class="eq-axis-text">${label}</text>
          `;
        })
        .join("");

      const vLines = FREQ_TICKS.map((t) => {
        const x = freqToX(t.f).toFixed(1);
        return `
          <line x1="${x}" y1="${PAD_T}" x2="${x}" y2="${SVG_H - PAD_B}" class="eq-grid-line" />
          <text x="${x}" y="${SVG_H - 8}" text-anchor="middle" class="eq-axis-text">${t.label}</text>
        `;
      }).join("");

      const pts = eqBands.map((b, idx) => ({
        x: freqToX(b.freq),
        y: dbToY(gains[idx] || 0),
        idx,
      }));

      const curvePts = [
        { x: PAD_L, y: pts[0]?.y ?? zeroY },
        ...pts,
        { x: SVG_W - PAD_R, y: pts[pts.length - 1]?.y ?? zeroY },
      ];

      const strokePath = buildSmoothPath(curvePts);
      const fillPath = `${strokePath} L ${(SVG_W - PAD_R).toFixed(1)} ${zeroY.toFixed(1)} L ${PAD_L} ${zeroY.toFixed(1)} Z`;

      const nodesHtml = pts
        .map((p) => {
          const isSel = p.idx === selectedBandIdx;
          return `
            <g class="eq-node ${isSel ? "selected" : ""}" data-eq-node="${p.idx}" transform="translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)})">
              <circle r="16" class="eq-node-hit"></circle>
              <circle r="${isSel ? 11 : 9.5}" class="eq-node-circle"></circle>
              <text y="3.5" text-anchor="middle" class="eq-node-text">${p.idx + 1}</text>
            </g>
          `;
        })
        .join("");

      eqSvg.innerHTML = `
        <g class="eq-grid">${hLines}${vLines}</g>
        <path d="${fillPath}" class="eq-curve-fill" />
        <path d="${strokePath}" class="eq-curve-stroke" />
        <g class="eq-nodes">${nodesHtml}</g>
      `;
    }

    function syncDetailBar(curEq) {
      const band = eqBands[selectedBandIdx];
      if (!band || !curEq) return;
      const g = Number(curEq.gains?.[selectedBandIdx] ?? 0);
      if (detailBadge) detailBadge.textContent = String(selectedBandIdx + 1);
      if (detailLabel) detailLabel.textContent = `${band.label} • ${bandTypeLabel(band.type)}`;
      if (detailSlider) {
        detailSlider.disabled = !curEq.enabled;
        detailSlider.value = String(g);
      }
      if (detailVal) detailVal.textContent = formatDb(g);
      container.querySelectorAll(".eq-band-chip[data-eq-chip]").forEach((chip) => {
        chip.classList.toggle("active", Number(chip.dataset.eqChip) === selectedBandIdx);
      });
    }

    function syncAllEqUI(curEq) {
      if (!curEq) return;
      eqBody?.classList.toggle("disabled", !curEq.enabled);
      if (activeProfileEl) {
        activeProfileEl.textContent = eqPresets[curEq.preset]?.name || "Custom";
      }
      container.querySelectorAll(".eq-preset-pill[data-eq-preset]").forEach((pill) => {
        pill.classList.toggle("active", pill.dataset.eqPreset === curEq.preset);
      });
      renderEqGraph(curEq);
      syncDetailBar(curEq);
    }

    syncAllEqUI(eq);

    document.getElementById("set-eq-enabled")?.addEventListener("change", (e) => {
      const nextEq = window.setEqEnabled?.(e.target.checked);
      syncAllEqUI(nextEq);
    });

    container.querySelectorAll(".eq-preset-pill[data-eq-preset]").forEach((pill) => {
      pill.addEventListener("click", () => {
        const cur = window.getEqSettings?.();
        if (!cur?.enabled) return;
        const nextEq = window.setEqPreset?.(pill.dataset.eqPreset);
        syncAllEqUI(nextEq);
      });
    });

    document.getElementById("set-eq-reset")?.addEventListener("click", () => {
      const cur = window.getEqSettings?.();
      if (!cur?.enabled) return;
      const nextEq = window.resetEq?.();
      syncAllEqUI(nextEq);
    });

    container.querySelectorAll(".eq-scale-btn[data-eq-scale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        eqRangeDb = Number(btn.dataset.eqScale) || 12;
        container.querySelectorAll(".eq-scale-btn[data-eq-scale]").forEach((b) => {
          b.classList.toggle("active", Number(b.dataset.eqScale) === eqRangeDb);
        });
        renderEqGraph(window.getEqSettings?.());
      });
    });

    container.querySelectorAll(".eq-band-chip[data-eq-chip]").forEach((chip) => {
      chip.addEventListener("click", () => {
        selectedBandIdx = Number(chip.dataset.eqChip) || 0;
        const cur = window.getEqSettings?.();
        renderEqGraph(cur);
        syncDetailBar(cur);
      });
    });

    detailSlider?.addEventListener("input", () => {
      const cur = window.getEqSettings?.();
      if (!cur?.enabled) return;
      const nextEq = window.setEqBand?.(selectedBandIdx, Number(detailSlider.value));
      syncAllEqUI(nextEq);
    });

    document.getElementById("eq-detail-zero")?.addEventListener("click", () => {
      const cur = window.getEqSettings?.();
      if (!cur?.enabled) return;
      const nextEq = window.setEqBand?.(selectedBandIdx, 0);
      syncAllEqUI(nextEq);
    });

    let draggingBandIdx = null;

    function clientYToSvgY(clientY) {
      const rect = eqSvg.getBoundingClientRect();
      if (!rect.height) return PAD_T + PLOT_H / 2;
      return ((clientY - rect.top) / rect.height) * SVG_H;
    }

    eqSvg?.addEventListener("pointerdown", (e) => {
      const cur = window.getEqSettings?.();
      if (!cur?.enabled) return;
      const nodeEl = e.target.closest?.(".eq-node[data-eq-node]");
      if (!nodeEl) return;
      e.preventDefault();
      draggingBandIdx = Number(nodeEl.dataset.eqNode);
      selectedBandIdx = draggingBandIdx;
      eqSvg.setPointerCapture?.(e.pointerId);
      const nextEq = window.setEqBand?.(draggingBandIdx, yToDb(clientYToSvgY(e.clientY)));
      syncAllEqUI(nextEq);
    });

    eqSvg?.addEventListener("pointermove", (e) => {
      if (draggingBandIdx === null) return;
      const nextEq = window.setEqBand?.(draggingBandIdx, yToDb(clientYToSvgY(e.clientY)));
      syncAllEqUI(nextEq);
    });

    const endDrag = () => {
      draggingBandIdx = null;
    };
    eqSvg?.addEventListener("pointerup", endDrag);
    eqSvg?.addEventListener("pointercancel", endDrag);

    eqSvg?.addEventListener("dblclick", (e) => {
      const cur = window.getEqSettings?.();
      if (!cur?.enabled) return;
      const nodeEl = e.target.closest?.(".eq-node[data-eq-node]");
      if (!nodeEl) return;
      const idx = Number(nodeEl.dataset.eqNode);
      selectedBandIdx = idx;
      const nextEq = window.setEqBand?.(idx, 0);
      syncAllEqUI(nextEq);
    });

    if (window.lucide) {
      window.lucide.createIcons();
    }
  };
})();
