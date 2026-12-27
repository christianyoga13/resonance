// Komponen halaman Settings: pengaturan umum pemutar musik Resonance
(function () {
  function escapeHtml(text) {
    return String(text ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  window.renderSettingsPage = function (container, appState) {
    if (!container) return;

    const state = appState || window.__appState || {};
    const settings = window.getPlayerSettings
      ? window.getPlayerSettings()
      : { autoplay: true, repeat: "all", rememberPlayback: true };
    const miniPinned = window.isMiniPinned ? window.isMiniPinned() : true;
    const volume = window.getPlayerVolume ? window.getPlayerVolume() : 80;
    const recentCount = window.getRecentTracks ? window.getRecentTracks().length : 0;

    container.innerHTML = `
      <div class="home-header">
        <h1 class="title-page">Settings</h1>
      </div>

      <div class="settings-stack">
        <div class="settings-col">
        <section class="settings-card">
          <h2 class="settings-card-title">Playback</h2>

          <div class="settings-row">
            <div class="settings-info">
              <div class="settings-label">Autoplay next track</div>
              <div class="settings-desc">Otomatis lanjut ke lagu berikutnya di antrean saat lagu selesai.</div>
            </div>
            <label class="settings-switch">
              <input type="checkbox" id="set-autoplay" ${settings.autoplay ? "checked" : ""} />
              <span class="settings-slider"></span>
            </label>
          </div>

          <div class="settings-row">
            <div class="settings-info">
              <div class="settings-label">Repeat mode</div>
              <div class="settings-desc">Atur pengulangan saat akhir antrean tercapai.</div>
            </div>
            <select id="set-repeat" class="settings-select">
              <option value="off" ${settings.repeat === "off" ? "selected" : ""}>Off</option>
              <option value="all" ${settings.repeat === "all" ? "selected" : ""}>Repeat All</option>
              <option value="one" ${settings.repeat === "one" ? "selected" : ""}>Repeat One</option>
            </select>
          </div>

          <div class="settings-row">
            <div class="settings-info">
              <div class="settings-label">Remember last playback</div>
              <div class="settings-desc">Simpan lagu & posisi terakhir agar bisa dilanjutkan saat aplikasi dibuka ulang.</div>
            </div>
            <label class="settings-switch">
              <input type="checkbox" id="set-remember" ${settings.rememberPlayback ? "checked" : ""} />
              <span class="settings-slider"></span>
            </label>
          </div>

          <div class="settings-row">
            <div class="settings-info">
              <div class="settings-label">Volume</div>
              <div class="settings-desc">Atur volume pemutar musik saat ini.</div>
            </div>
            <div class="settings-volume-control">
              <input type="range" id="set-volume" class="player-slider settings-vol-slider" min="0" max="100" value="${volume}" />
              <span class="settings-vol-value" id="set-volume-value">${volume}%</span>
            </div>
          </div>
        </section>

        <section class="settings-card">
          <h2 class="settings-card-title">Mini Player</h2>

          <div class="settings-row">
            <div class="settings-info">
              <div class="settings-label">Always on top</div>
              <div class="settings-desc">Tampilkan Mini Player tetap berada di atas jendela aplikasi lain.</div>
            </div>
            <label class="settings-switch">
              <input type="checkbox" id="set-mini-pinned" ${miniPinned ? "checked" : ""} />
              <span class="settings-slider"></span>
            </label>
          </div>
        </section>
        </div>

        <div class="settings-col">
        <section class="settings-card">
          <h2 class="settings-card-title">Storage &amp; History</h2>

          <div class="settings-row">
            <div class="settings-info">
              <div class="settings-label">Recently Played history</div>
              <div class="settings-desc" id="set-history-desc">${recentCount} lagu tersimpan di riwayat lokal.</div>
            </div>
            <button type="button" class="refresh-btn" id="set-clear-history">Clear History</button>
          </div>

          <div class="settings-row">
            <div class="settings-info">
              <div class="settings-label">Audio cache</div>
              <div class="settings-desc" id="set-cache-desc">Hapus file sementara audio fallback untuk mengosongkan ruang disk.</div>
            </div>
            <button type="button" class="refresh-btn" id="set-clear-cache">Clear Cache</button>
          </div>

          <div class="settings-row">
            <div class="settings-info">
              <div class="settings-label">Sync library data</div>
              <div class="settings-desc" id="set-sync-desc">Muat ulang Home, New Releases, dan Moods &amp; Genres dari YouTube Music.</div>
            </div>
            <button type="button" class="refresh-btn" id="set-refresh-all">Refresh Now</button>
          </div>
        </section>

        <section class="settings-card">
          <h2 class="settings-card-title">Account &amp; About</h2>

          <div class="settings-row">
            <div class="settings-info">
              <div class="settings-label">${state.has_cookies ? escapeHtml(state.name || "YouTube Account") : "Guest Mode"}</div>
              <div class="settings-desc">${state.has_cookies ? escapeHtml(state.handle || "Signed in to YouTube Music") : "Masuk untuk menyinkronkan playlist & rekomendasi pribadi."}</div>
            </div>
            ${
              state.has_cookies
                ? `<button type="button" class="refresh-btn" id="set-signout">Sign Out</button>`
                : `<button type="button" class="refresh-btn" id="set-signin">Sign In</button>`
            }
          </div>

          <div class="settings-row">
            <div class="settings-info">
              <div class="settings-label">Resonance</div>
              <div class="settings-desc">Desktop Music Player • Tekan Esc untuk keluar dari Mini Player.</div>
            </div>
            <span class="settings-version">v0.1.0</span>
          </div>
        </section>
        </div>
      </div>
    `;

    document.getElementById("set-autoplay")?.addEventListener("change", (e) => {
      window.updatePlayerSettings?.({ autoplay: e.target.checked });
    });

    document.getElementById("set-repeat")?.addEventListener("change", (e) => {
      window.updatePlayerSettings?.({ repeat: e.target.value });
    });

    document.getElementById("set-remember")?.addEventListener("change", (e) => {
      window.updatePlayerSettings?.({ rememberPlayback: e.target.checked });
    });

    const volInput = document.getElementById("set-volume");
    const volLabel = document.getElementById("set-volume-value");
    volInput?.addEventListener("input", () => {
      const val = Number(volInput.value);
      if (volLabel) volLabel.textContent = `${val}%`;
      window.setPlayerVolume?.(val);
    });

    document.getElementById("set-mini-pinned")?.addEventListener("change", (e) => {
      window.setMiniPinnedPreference?.(e.target.checked);
    });

    document.getElementById("set-clear-history")?.addEventListener("click", () => {
      window.clearPlayHistory?.();
      const desc = document.getElementById("set-history-desc");
      if (desc) desc.textContent = "Riwayat putar lokal sudah dibersihkan.";
    });

    document.getElementById("set-clear-cache")?.addEventListener("click", () => {
      window.sendToRust?.({ action: "clear_audio_cache" });
      const desc = document.getElementById("set-cache-desc");
      if (desc) desc.textContent = "Cache audio sementara sudah dibersihkan.";
    });

    document.getElementById("set-refresh-all")?.addEventListener("click", () => {
      window.sendToRust?.({ action: "load_home_tracks" });
      window.sendToRust?.({ action: "load_new_releases" });
      window.sendToRust?.({ action: "load_mood_genres" });
      const desc = document.getElementById("set-sync-desc");
      if (desc) desc.textContent = "Menyinkronkan data terbaru di latar belakang...";
    });

    document.getElementById("set-signin")?.addEventListener("click", () => {
      window.sendToRust?.({ action: "open_login" });
    });

    document.getElementById("set-signout")?.addEventListener("click", () => {
      window.sendToRust?.({ action: "sign_out" });
    });

    if (window.lucide) {
      window.lucide.createIcons();
    }
  };
})();
