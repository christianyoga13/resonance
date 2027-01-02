(function () {
  const STORAGE_KEY = "resonance:last_playback";
  const HISTORY_KEY = "resonance:play_history";
  const SETTINGS_KEY = "resonance:settings";
  const EQ_STORAGE_KEY = "resonance:eq_v1";
  const LIKED_KEY = "resonance:liked_ids";
  const MAX_HISTORY = 24;

  const EQ_BANDS = [
    { freq: 32, label: "32Hz", type: "lowshelf" },
    { freq: 64, label: "64Hz", type: "peaking" },
    { freq: 125, label: "125Hz", type: "peaking" },
    { freq: 250, label: "250Hz", type: "peaking" },
    { freq: 500, label: "500Hz", type: "peaking" },
    { freq: 1000, label: "1kHz", type: "peaking" },
    { freq: 2000, label: "2kHz", type: "peaking" },
    { freq: 4000, label: "4kHz", type: "peaking" },
    { freq: 8000, label: "8kHz", type: "peaking" },
    { freq: 16000, label: "16kHz", type: "highshelf" },
  ];

  const EQ_PRESETS = {
    flat: { name: "Flat", gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    bass_boost: { name: "Bass Boost", gains: [7, 6, 4.5, 2, 0, 0, 0.5, 1, 1.5, 2] },
    vocal: { name: "Vocal", gains: [-2, -1.5, -1, 1, 3.5, 4.5, 3.5, 2, 0.5, -1] },
    rock: { name: "Rock", gains: [4.5, 3.5, 2, 0.5, -1, -0.5, 1.5, 3, 4, 4.5] },
    pop: { name: "Pop", gains: [-1, 1.5, 3.5, 4, 2, 0, -1, 1, 2, 2.5] },
    acoustic: { name: "Acoustic", gains: [2.5, 2, 1.5, 0.5, 0.5, 0.5, 1.5, 2.5, 2, 1.5] },
    classical: { name: "Classical", gains: [3, 2.5, 1.5, 0, -0.5, -0.5, 0, 1.5, 2.5, 3] },
    electronic: { name: "Electronic", gains: [6, 5, 2.5, 0, -1.5, 1, 2.5, 4, 5, 5.5] },
    late_night: { name: "Late Night", gains: [3, 2, 1, 0, -1, -1.5, -2, -2.5, -3, -3.5] },
    podcast: { name: "Podcast", gains: [-4, -3, -1.5, 1, 3, 4, 3.5, 2, 0, -2] },
  };

  function clampEqGain(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return Math.max(-12, Math.min(12, Math.round(n * 2) / 2));
  }

  function loadEqState() {
    try {
      const raw = localStorage.getItem(EQ_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && Array.isArray(parsed.gains) && parsed.gains.length === EQ_BANDS.length) {
        return {
          enabled: Boolean(parsed.enabled),
          preset: typeof parsed.preset === "string" ? parsed.preset : "flat",
          gains: parsed.gains.map(clampEqGain),
        };
      }
    } catch (_) {}
    return {
      enabled: false,
      preset: "flat",
      gains: EQ_PRESETS.flat.gains.slice(),
    };
  }

  let eqState = loadEqState();
  let audioCtx = null;
  let mediaSourceNode = null;
  let eqFilterNodes = [];
  let eqLimiterNode = null;
  let analyserNode = null;
  let analyserData = null;
  let eqRoutingEnabled = null;

  function saveEqState() {
    try {
      localStorage.setItem(EQ_STORAGE_KEY, JSON.stringify(eqState));
    } catch (_) {}
  }

  function initAudioEqGraph() {
    if (audioCtx || !audio) return Boolean(audioCtx);
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    try {
      audioCtx = new Ctx();
      mediaSourceNode = audioCtx.createMediaElementSource(audio);
      eqFilterNodes = EQ_BANDS.map((band, idx) => {
        const filter = audioCtx.createBiquadFilter();
        filter.type = band.type;
        filter.frequency.value = band.freq;
        if (band.type === "peaking") {
          filter.Q.value = 1.4;
        }
        filter.gain.value = eqState.gains[idx] || 0;
        return filter;
      });

      eqLimiterNode = audioCtx.createDynamicsCompressor();
      eqLimiterNode.threshold.value = -3;
      eqLimiterNode.knee.value = 6;
      eqLimiterNode.ratio.value = 12;
      eqLimiterNode.attack.value = 0.003;
      eqLimiterNode.release.value = 0.15;

      analyserNode = audioCtx.createAnalyser();
      analyserNode.fftSize = 256;
      analyserNode.smoothingTimeConstant = 0.72;
      analyserData = new Uint8Array(analyserNode.frequencyBinCount);

      for (let i = 0; i < eqFilterNodes.length - 1; i++) {
        eqFilterNodes[i].connect(eqFilterNodes[i + 1]);
      }
      eqFilterNodes[eqFilterNodes.length - 1].connect(eqLimiterNode);
      eqLimiterNode.connect(analyserNode);
      analyserNode.connect(audioCtx.destination);

      eqRoutingEnabled = null;
      applyEqAudioState();
      return true;
    } catch (err) {
      console.error("Gagal inisialisasi Web Audio EQ:", err);
      audioCtx = null;
      mediaSourceNode = null;
      eqFilterNodes = [];
      eqLimiterNode = null;
      analyserNode = null;
      analyserData = null;
      return false;
    }
  }

  function applyEqAudioState() {
    if (!audioCtx || !mediaSourceNode) return;
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }

    const now = audioCtx.currentTime;
    eqFilterNodes.forEach((filter, idx) => {
      const target = eqState.enabled ? eqState.gains[idx] || 0 : 0;
      filter.gain.setTargetAtTime(target, now, 0.015);
    });

    if (eqRoutingEnabled !== eqState.enabled) {
      try {
        mediaSourceNode.disconnect();
      } catch (_) {}
      if (eqState.enabled && eqFilterNodes.length > 0) {
        mediaSourceNode.connect(eqFilterNodes[0]);
      } else if (analyserNode) {
        mediaSourceNode.connect(analyserNode);
      } else {
        mediaSourceNode.connect(audioCtx.destination);
      }
      eqRoutingEnabled = eqState.enabled;
    }
  }

  window.EQ_BANDS = EQ_BANDS;
  window.EQ_PRESETS = EQ_PRESETS;

  window.getEqSettings = function () {
    return {
      enabled: eqState.enabled,
      preset: eqState.preset,
      gains: eqState.gains.slice(),
    };
  };

  window.setEqEnabled = function (enabled) {
    eqState.enabled = Boolean(enabled);
    saveEqState();
    if (eqState.enabled || audioCtx) {
      initAudioEqGraph();
      applyEqAudioState();
    }
    return window.getEqSettings();
  };

  window.setEqPreset = function (presetKey) {
    const preset = EQ_PRESETS[presetKey];
    if (!preset) return window.getEqSettings();
    eqState.preset = presetKey;
    eqState.gains = preset.gains.slice();
    saveEqState();
    if (eqState.enabled || audioCtx) {
      initAudioEqGraph();
      applyEqAudioState();
    }
    return window.getEqSettings();
  };

  window.setEqBand = function (index, gainDb) {
    if (index < 0 || index >= EQ_BANDS.length) return window.getEqSettings();
    eqState.gains[index] = clampEqGain(gainDb);
    eqState.preset = "custom";
    saveEqState();
    if (eqState.enabled || audioCtx) {
      initAudioEqGraph();
      applyEqAudioState();
    }
    return window.getEqSettings();
  };

  window.resetEq = function () {
    return window.setEqPreset("flat");
  };

  const DEFAULT_SETTINGS = {
    autoplay: true,
    repeat: "all", // "off" | "all" | "one"
    shuffle: false,
    rememberPlayback: true,
    ambientBackground: true,
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return { ...DEFAULT_SETTINGS, ...(parsed && typeof parsed === "object" ? parsed : {}) };
    } catch (_) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  let playerSettings = loadSettings();

  window.getPlayerSettings = function () {
    return { ...playerSettings };
  };

  window.updatePlayerSettings = function (patch) {
    playerSettings = { ...playerSettings, ...(patch || {}) };
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(playerSettings));
      if (!playerSettings.rememberPlayback) {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch (_) {
      // Abaikan jika storage tidak tersedia
    }
    syncModeButtons();
    syncAmbientPreference();
    return { ...playerSettings };
  };

  window.clearPlayHistory = function () {
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch (_) {
      // Abaikan
    }
  };

  const mainArea = document.querySelector(".main-area");
  const playerDock = document.getElementById("player-dock");
  const audio = document.getElementById("audio-player");
  const coverBox = document.getElementById("player-cover");
  const titleEl = document.getElementById("player-title");
  const artistEl = document.getElementById("player-artist");
  const playBtn = document.getElementById("player-play");
  const prevBtn = document.getElementById("player-prev");
  const nextBtn = document.getElementById("player-next");
  const shuffleBtn = document.getElementById("player-shuffle");
  const repeatBtn = document.getElementById("player-repeat");
  const likeBtn = document.getElementById("player-like");
  const seekBar = document.getElementById("player-seek");
  const currentTimeEl = document.getElementById("player-current-time");
  const durationEl = document.getElementById("player-duration");
  const muteBtn = document.getElementById("player-mute");
  const volumeBar = document.getElementById("player-volume");

  let queue = [];
  let currentIndex = -1;
  let currentTrack = null;
  let isSeeking = false;
  let lastVolume = 0.8;
  let loadedTrackId = null;
  let pendingSeekTime = 0;
  let lastSaveMs = 0;
  let audioRetryCount = 0;
  let loadingStatusTimer = null;
  let plannedShuffleNextIdx = null;
  const prefetchedIds = new Map();
  const PREFETCH_CLIENT_TTL_MS = 12 * 60 * 1000;

  // Full-window fluid liquid ambient background reactive to Bass, Mid, and Treble
  const ambientCanvas = document.getElementById("ambient-canvas");
  const ambientCtx = ambientCanvas ? ambientCanvas.getContext("2d") : null;
  if (ambientCanvas) {
    ambientCanvas.width = 160;
    ambientCanvas.height = 100;
  }
  const coverPaletteCache = new Map();
  let ambientRafId = null;
  let ambientTime = 0;
  let smoothBass = 0;
  let smoothMid = 0;
  let smoothTreble = 0;
  let bassAvg = 0;
  let bassKick = 0;
  let lastAmbientCover = "";
  let paletteTransitioning = false;

  // 5 RGB tuples: [baseDark, primary, secondary, tertiary, trebleHighlight]
  let currentPalette = [
    [15, 20, 32],
    [42, 54, 78],
    [52, 42, 68],
    [34, 58, 72],
    [160, 128, 112],
  ];
  let targetPalette = currentPalette.map((c) => c.slice());

  function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return [h, s, l];
  }

  function hslToRgbTuple(h, s, l) {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [
      Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
      Math.round(hue2rgb(p, q, h) * 255),
      Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
    ];
  }

  function drawLiquidFrame() {
    if (!ambientCtx || !ambientCanvas) return;
    const w = ambientCanvas.width;
    const h = ambientCanvas.height;

    // Smoothly morph currentPalette toward targetPalette
    let maxDiff = 0;
    for (let i = 0; i < 5; i++) {
      for (let ch = 0; ch < 3; ch++) {
        const diff = targetPalette[i][ch] - currentPalette[i][ch];
        if (Math.abs(diff) > maxDiff) maxDiff = Math.abs(diff);
        currentPalette[i][ch] += diff * 0.08;
      }
    }
    paletteTransitioning = maxDiff > 0.6;

    const [base, c1, c2, c3, hi] = currentPalette;

    // Deep tinted base covering every edge of the window
    ambientCtx.globalCompositeOperation = "source-over";
    ambientCtx.fillStyle = `rgb(${Math.round(base[0])}, ${Math.round(base[1])}, ${Math.round(base[2])})`;
    ambientCtx.fillRect(0, 0, w, h);

    // Organic liquid mesh blobs distributed across ALL 4 corners, sides, and center
    const t = ambientTime;
    const bassBoost = smoothBass * 0.55 + bassKick * 0.75;
    const midSwirl = smoothMid * 1.15;
    const trebleGlow = smoothTreble;

    const blobs = [
      // Top-left & sidebar flow (Bass-driven primary)
      {
        x: w * (0.14 + Math.sin(t * 0.42) * 0.14 + Math.cos(t * 0.25) * 0.05),
        y: h * (0.18 + Math.cos(t * 0.36) * 0.16),
        rx: w * (0.42 + bassBoost * 0.18),
        ry: h * (0.48 + bassBoost * 0.2),
        rot: t * 0.18 + midSwirl * 0.6,
        col: c1,
        alpha: 0.58 + bassBoost * 0.22,
      },
      // Bottom-left & sidebar lower flow (Secondary)
      {
        x: w * (0.18 + Math.cos(t * 0.38 + 1.4) * 0.16),
        y: h * (0.86 + Math.sin(t * 0.31 + 0.8) * 0.14),
        rx: w * (0.44 + smoothMid * 0.16),
        ry: h * (0.46 + bassBoost * 0.15),
        rot: -t * 0.15 + midSwirl * 0.5,
        col: c2,
        alpha: 0.52 + smoothMid * 0.24,
      },
      // Top-right flow (Secondary + Mid curl)
      {
        x: w * (0.86 + Math.cos(t * 0.45 + 2.2) * 0.15),
        y: h * (0.16 + Math.sin(t * 0.4 + 1.1) * 0.16),
        rx: w * (0.46 + smoothMid * 0.2),
        ry: h * (0.44 + smoothMid * 0.16),
        rot: t * 0.22 - midSwirl * 0.7,
        col: c2,
        alpha: 0.54 + smoothMid * 0.24,
      },
      // Bottom-right flow (Primary + Bass swell)
      {
        x: w * (0.84 + Math.sin(t * 0.34 + 3.1) * 0.16),
        y: h * (0.84 + Math.cos(t * 0.39 + 2.0) * 0.15),
        rx: w * (0.48 + bassBoost * 0.2),
        ry: h * (0.46 + bassBoost * 0.18),
        rot: -t * 0.2 + bassKick * 0.5,
        col: c1,
        alpha: 0.56 + bassBoost * 0.24,
      },
      // Center-left liquid ribbon (Mid/Vocal wave)
      {
        x: w * (0.46 + Math.sin(t * 0.58 + 0.6) * 0.22),
        y: h * (0.48 + Math.cos(t * 0.52 + 1.7) * 0.22),
        rx: w * (0.44 + smoothMid * 0.22),
        ry: h * (0.34 + smoothBass * 0.16),
        rot: t * 0.32 + midSwirl,
        col: c3,
        alpha: 0.46 + smoothMid * 0.26,
      },
      // Treble shimmer crest 1 (high-frequency sparkle & ripple)
      {
        x: w * (0.64 + Math.cos(t * 0.85 + 0.4) * 0.26),
        y: h * (0.32 + Math.sin(t * 0.78 + 2.4) * 0.24),
        rx: w * (0.28 + trebleGlow * 0.24),
        ry: h * (0.24 + trebleGlow * 0.22),
        rot: -t * 0.45 + trebleGlow * 1.1,
        col: hi,
        alpha: 0.18 + trebleGlow * 0.42,
      },
      // Treble shimmer crest 2 (counter-phase edge ripple)
      {
        x: w * (0.32 + Math.sin(t * 0.92 + 3.8) * 0.24),
        y: h * (0.68 + Math.cos(t * 0.84 + 1.2) * 0.22),
        rx: w * (0.26 + trebleGlow * 0.22),
        ry: h * (0.22 + trebleGlow * 0.2),
        rot: t * 0.5 - trebleGlow * 0.9,
        col: hi,
        alpha: 0.15 + trebleGlow * 0.38,
      },
    ];

    ambientCtx.globalCompositeOperation = "screen";
    for (const b of blobs) {
      ambientCtx.save();
      ambientCtx.translate(b.x, b.y);
      ambientCtx.rotate(b.rot);
      ambientCtx.scale(1, b.ry / Math.max(1, b.rx));
      const grad = ambientCtx.createRadialGradient(0, 0, 0, 0, 0, b.rx);
      const r = Math.round(b.col[0]);
      const g = Math.round(b.col[1]);
      const bl = Math.round(b.col[2]);
      const a = Math.min(0.95, Math.max(0.05, b.alpha));
      grad.addColorStop(0, `rgba(${r}, ${g}, ${bl}, ${a.toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(${r}, ${g}, ${bl}, ${(a * 0.45).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${bl}, 0)`);
      ambientCtx.fillStyle = grad;
      ambientCtx.beginPath();
      ambientCtx.arc(0, 0, b.rx, 0, Math.PI * 2);
      ambientCtx.fill();
      ambientCtx.restore();
    }

    // Subtle tactile bass vibration + treble micro-shimmer on the canvas layer
    const pulseScale = 1 + bassKick * 0.045 + smoothBass * 0.025;
    const vibX = Math.sin(t * 14) * (bassKick * 3.5 + smoothTreble * 1.4);
    const vibY = Math.cos(t * 11) * (bassKick * 2.8 + smoothTreble * 1.2);
    ambientCanvas.style.transform = `translate3d(${vibX.toFixed(2)}px, ${vibY.toFixed(2)}px, 0) scale(${pulseScale.toFixed(4)})`;
  }

  function applyAmbientPalette(palette) {
    if (!palette || palette.length < 5) return;
    targetPalette = palette.map((c) => c.slice());
    paletteTransitioning = true;
    document.body.classList.add("has-ambient");
    if (ambientRafId === null) {
      startAmbientLoop(true);
    }
  }

  function extractCoverPalette(coverUrl) {
    if (!coverUrl || playerSettings.ambientBackground === false) return;
    if (coverUrl === lastAmbientCover) return;
    lastAmbientCover = coverUrl;

    if (coverPaletteCache.has(coverUrl)) {
      applyAmbientPalette(coverPaletteCache.get(coverUrl));
      return;
    }

    const proxySrc = coverUrl.startsWith("http")
      ? `cover-proxy?url=${encodeURIComponent(coverUrl)}`
      : coverUrl;

    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const size = 28;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // Bucket pixels by hue (12 buckets) weighted by saturation & mid-lightness
        const buckets = Array.from({ length: 12 }, () => ({ w: 0, h: 0, s: 0, l: 0 }));
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let count = 0;

        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 180) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          sumR += r;
          sumG += g;
          sumB += b;
          count += 1;

          const [h, s, l] = rgbToHsl(r, g, b);
          if (l < 0.06 || l > 0.94) continue;
          const weight = (s * 2.1 + 0.14) * (1 - Math.abs(l - 0.5) * 1.05);
          const idx = Math.min(11, Math.floor(h * 12));
          buckets[idx].w += weight;
          buckets[idx].h += h * weight;
          buckets[idx].s += s * weight;
          buckets[idx].l += l * weight;
        }

        const ranked = buckets
          .map((b, i) => ({ ...b, idx: i }))
          .filter((b) => b.w > 0.4)
          .sort((a, b) => b.w - a.w);

        let baseDark;
        let primaryCol;
        let secondaryCol;
        let tertiaryCol;
        let highlightCol;

        if (ranked.length > 0) {
          const p = ranked[0];
          const h1 = p.h / p.w;
          const s1 = Math.max(0.45, Math.min(0.85, p.s / p.w));
          const l1 = Math.max(0.36, Math.min(0.54, p.l / p.w));

          baseDark = hslToRgbTuple(h1, Math.min(0.42, s1 * 0.6), 0.11);
          primaryCol = hslToRgbTuple(h1, s1, l1);

          const sec =
            ranked.find((b) => {
              const dist = Math.abs(b.idx - p.idx);
              return Math.min(dist, 12 - dist) >= 2;
            }) || ranked[1];

          if (sec) {
            const h2 = sec.h / sec.w;
            const s2 = Math.max(0.42, Math.min(0.82, sec.s / sec.w));
            const l2 = Math.max(0.34, Math.min(0.52, sec.l / sec.w));
            secondaryCol = hslToRgbTuple(h2, s2, l2);
          } else {
            secondaryCol = hslToRgbTuple((h1 + 0.12) % 1, Math.max(0.36, s1 * 0.9), Math.max(0.32, l1 - 0.05));
          }

          const ter = ranked.find((b) => b !== p && b !== sec);
          if (ter) {
            tertiaryCol = hslToRgbTuple(
              ter.h / ter.w,
              Math.max(0.38, Math.min(0.76, ter.s / ter.w)),
              Math.max(0.32, Math.min(0.48, ter.l / ter.w))
            );
          } else {
            tertiaryCol = hslToRgbTuple((h1 + 0.54) % 1, Math.max(0.34, s1 * 0.78), 0.36);
          }

          highlightCol = hslToRgbTuple((h1 + 0.06) % 1, Math.min(0.9, s1 + 0.12), Math.min(0.68, l1 + 0.16));
        } else if (count > 0) {
          const [h, s, l] = rgbToHsl(sumR / count, sumG / count, sumB / count);
          const sat = Math.max(0.28, s);
          baseDark = hslToRgbTuple(h, sat * 0.5, 0.1);
          primaryCol = hslToRgbTuple(h, sat, Math.max(0.34, Math.min(0.5, l)));
          secondaryCol = hslToRgbTuple((h + 0.14) % 1, sat, 0.38);
          tertiaryCol = hslToRgbTuple((h + 0.5) % 1, sat * 0.85, 0.32);
          highlightCol = hslToRgbTuple((h + 0.05) % 1, Math.min(0.6, sat + 0.15), 0.58);
        } else {
          return;
        }

        const palette = [baseDark, primaryCol, secondaryCol, tertiaryCol, highlightCol];
        if (coverPaletteCache.size > 48) {
          const firstKey = coverPaletteCache.keys().next().value;
          if (firstKey) coverPaletteCache.delete(firstKey);
        }
        coverPaletteCache.set(coverUrl, palette);
        if (lastAmbientCover === coverUrl) {
          applyAmbientPalette(palette);
        }
      } catch (_) {}
    };
    img.src = proxySrc;
  }

  function stopAmbientLoop() {
    if (ambientRafId !== null) {
      cancelAnimationFrame(ambientRafId);
      ambientRafId = null;
    }
    smoothBass = 0;
    smoothMid = 0;
    smoothTreble = 0;
    bassKick = 0;
    if (ambientCanvas) {
      ambientCanvas.style.transform = "translate3d(0, 0, 0) scale(1)";
    }
  }

  function startAmbientLoop(allowStaticMorph = false) {
    if (ambientRafId !== null) return;
    if (playerSettings.ambientBackground === false) return;
    if (document.visibilityState === "hidden") return;
    const isPlaying = Boolean(audio && !audio.paused);
    if (!isPlaying && !allowStaticMorph) return;

    const tick = () => {
      if (playerSettings.ambientBackground === false || document.visibilityState === "hidden") {
        ambientRafId = null;
        return;
      }
      const playingNow = Boolean(audio && !audio.paused);

      let rawBass = 0;
      let rawMid = 0;
      let rawTreble = 0;

      if (playingNow && analyserNode && analyserData) {
        analyserNode.getByteFrequencyData(analyserData);
        const len = analyserData.length; // 128 bins (~187Hz/bin at 48kHz)

        // Bass: ~20Hz - 560Hz (bins 0..3)
        const bassEnd = Math.min(4, len);
        for (let i = 0; i < bassEnd; i++) rawBass += analyserData[i];
        rawBass /= Math.max(1, bassEnd) * 255;

        // Mid: ~560Hz - 3kHz (bins 4..16)
        const midEnd = Math.min(17, len);
        for (let i = bassEnd; i < midEnd; i++) rawMid += analyserData[i];
        rawMid /= Math.max(1, midEnd - bassEnd) * 255;

        // Treble: ~3kHz - 12kHz (bins 17..64)
        const trebleEnd = Math.min(64, len);
        for (let i = midEnd; i < trebleEnd; i++) rawTreble += analyserData[i];
        rawTreble /= Math.max(1, trebleEnd - midEnd) * 255;
      }

      // Fast-attack / smooth-decay envelopes so kick drums, vocals, and hi-hats pop naturally
      smoothBass += (rawBass - smoothBass) * (rawBass > smoothBass ? 0.45 : 0.12);
      smoothMid += (rawMid - smoothMid) * (rawMid > smoothMid ? 0.36 : 0.1);
      smoothTreble += (rawTreble - smoothTreble) * (rawTreble > smoothTreble ? 0.5 : 0.15);

      // Transient beat-kick detector on bass
      bassAvg = bassAvg * 0.94 + rawBass * 0.06;
      const instantKick = Math.max(0, (rawBass - bassAvg) * 2.4);
      bassKick += (instantKick - bassKick) * (instantKick > bassKick ? 0.55 : 0.14);

      if (playingNow) {
        ambientTime += 0.008 + smoothMid * 0.028 + smoothBass * 0.022 + smoothTreble * 0.012;
      }

      drawLiquidFrame();

      if (playingNow || paletteTransitioning) {
        ambientRafId = requestAnimationFrame(tick);
      } else {
        ambientRafId = null;
      }
    };

    ambientRafId = requestAnimationFrame(tick);
  }

  function syncAmbientPreference() {
    const enabled = playerSettings.ambientBackground !== false;
    document.body.classList.toggle("ambient-off", !enabled);
    if (!enabled) {
      stopAmbientLoop();
    } else {
      if (currentTrack) {
        const url = resolvedCoverUrl(currentTrack);
        if (url) {
          lastAmbientCover = "";
          extractCoverPalette(url);
        }
      }
      if (audio && !audio.paused) {
        startAmbientLoop();
      }
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      stopAmbientLoop();
    } else if (audio && !audio.paused && playerSettings.ambientBackground !== false) {
      startAmbientLoop();
    }
  });

  // Smart Radio & listening tracker state
  let radioReqId = 0;
  let pendingRadioReqId = null;
  let waitingForRadio = false;
  let radioContext = { kind: "collection", source: "home", seedId: null, playlistId: null };
  let lastCompletedTrackId = null;
  const sessionSkips = {};
  const sessionRecentArtists = [];
  const sessionPlayedIds = [];
  const sessionPlayedTitles = [];
  let playedQueueIndices = new Set();

  function loadLikedSet() {
    try {
      const raw = localStorage.getItem(LIKED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch (_) {
      return new Set();
    }
  }

  const likedIds = loadLikedSet();

  function saveLikedSet() {
    try {
      localStorage.setItem(LIKED_KEY, JSON.stringify([...likedIds]));
    } catch (_) {}
  }

  function isTrackLiked(id) {
    return Boolean(id) && likedIds.has(id);
  }

  function syncLikeButton() {
    const liked = isTrackLiked(currentTrack?.id);
    likeBtn?.classList.toggle("active", liked);
    likeBtn?.setAttribute("title", liked ? "Liked" : "Like");
  }

  function resolvedCoverUrl(track) {
    if (!track) return "";
    if (track.cover_url) return track.cover_url;
    if (track.id && !track.id.startsWith("nd:")) {
      return `https://i.ytimg.com/vi/${encodeURIComponent(track.id)}/hqdefault.jpg`;
    }
    return "";
  }

  function pushNowPlayingToRust(isPlaying, trackStarted = false) {
    if (!currentTrack?.id) return;
    window.sendToRust?.({
      action: "update_now_playing",
      id: currentTrack.id,
      title: currentTrack.title || "",
      artist: currentTrack.artist || "",
      album: currentTrack.album || "",
      cover_url: resolvedCoverUrl(currentTrack),
      duration_s:
        Number.isFinite(audio?.duration) && audio.duration > 0
          ? audio.duration
          : Number(currentTrack.duration) || 0,
      position_s: Number.isFinite(audio?.currentTime) ? audio.currentTime : pendingSeekTime || 0,
      is_playing: Boolean(isPlaying),
      track_started: Boolean(trackStarted),
      liked: isTrackLiked(currentTrack.id),
    });
  }

  window.toggleCurrentTrackLike = function () {
    if (!currentTrack?.id) return false;
    const id = currentTrack.id;
    const nextLiked = !likedIds.has(id);
    if (nextLiked) {
      likedIds.add(id);
    } else {
      likedIds.delete(id);
    }
    saveLikedSet();
    syncLikeButton();
    window.sendToRust?.({ action: "toggle_like", id, liked: nextLiked });
    pushNowPlayingToRust(Boolean(audio && !audio.paused), false);
    return nextLiked;
  };

  likeBtn?.addEventListener("click", () => {
    window.toggleCurrentTrackLike();
  });

  function normalizeArtistKey(artist) {
    return String(artist || "")
      .split(/[,&]/)[0]
      .trim()
      .toLowerCase();
  }

  function normalizeTitleKey(track) {
    let base = String(track?.title || "").toLowerCase();
    base = base.split(/[(\[{|]/)[0];
    base = base.replace(/\s*-\s*(official|lyric|audio|video|remaster|live).*$/i, "");
    base = base.replace(/\s+(feat\.|ft\.).*$/i, "");
    const cleanTitle = base.replace(/[^a-z0-9]+/g, " ").trim();
    const cleanArtist = normalizeArtistKey(track?.artist).replace(/[^a-z0-9]+/g, " ").trim();
    return `${cleanArtist}|${cleanTitle}`;
  }

  function rememberSessionPlayed(track) {
    if (!track?.id) return;
    if (!sessionPlayedIds.includes(track.id)) {
      sessionPlayedIds.push(track.id);
      if (sessionPlayedIds.length > 60) sessionPlayedIds.shift();
    }
    const tk = normalizeTitleKey(track);
    if (tk && !sessionPlayedTitles.includes(tk)) {
      sessionPlayedTitles.push(tk);
      if (sessionPlayedTitles.length > 60) sessionPlayedTitles.shift();
    }
  }

  function currentDurationSecs() {
    if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
      return audio.duration;
    }
    return currentTrack?.duration > 0 ? currentTrack.duration : 0;
  }

  const listenTracker = {
    cur: null,
    start(track, source) {
      if (!track?.id) {
        this.cur = null;
        return;
      }
      this.cur = {
        track: {
          id: track.id,
          title: track.title || "",
          artist: track.artist || "",
          album: track.album || "",
          duration: Number(track.duration) || 0,
          duration_label: track.duration_label || "—",
          cover_url: track.cover_url || "",
        },
        source: source || "home",
        listened: 0,
        lastPos: null,
        startedAt: Math.floor(Date.now() / 1000),
      };
    },
    tick(pos) {
      const c = this.cur;
      if (!c || !Number.isFinite(pos)) return;
      const delta = c.lastPos === null ? 0 : pos - c.lastPos;
      if (delta > 0 && delta < 2.0) {
        c.listened += delta;
      }
      c.lastPos = pos;
    },
    finish(reason) {
      const c = this.cur;
      if (!c) return;
      this.cur = null;
      const dur = currentDurationSecs() || c.track.duration || 0;
      window.sendToRust?.({
        action: "record_play_event",
        track: c.track,
        source: c.source,
        started_at: c.startedAt,
        listened_s: c.listened,
        duration_s: dur,
        end_reason: reason,
      });

      if (reason === "ended" || (dur > 0 && c.listened / dur >= 0.8)) {
        lastCompletedTrackId = c.track.id;
      }

      const earlyThreshold = dur > 0 ? Math.min(30, dur * 0.5) : 30;
      if (reason === "next" && c.listened < earlyThreshold) {
        const key = normalizeArtistKey(c.track.artist);
        if (key) {
          sessionSkips[key] = (sessionSkips[key] || 0) + 1;
          pruneSkippedFromQueue();
        }
      }
    },
  };

  function pruneSkippedFromQueue() {
    queue = queue.filter((t, i) => {
      if (i <= currentIndex || !t?.auto) return true;
      const key = normalizeArtistKey(t.artist);
      return (sessionSkips[key] || 0) < 2;
    });
  }

  function requestRadioQueue() {
    if (radioContext.kind === "podcast") return;
    const seedId = radioContext.seedId || currentTrack?.id || queue[queue.length - 1]?.id;
    if (!seedId) return;

    radioContext.seedId = seedId;
    const reqId = ++radioReqId;
    pendingRadioReqId = reqId;

    window.sendToRust?.({
      action: "request_radio",
      req_id: reqId,
      seed_id: seedId,
      playlist_id: radioContext.kind === "collection" ? radioContext.playlistId : null,
      exclude: [...new Set([...queue.map((t) => t.id), ...sessionPlayedIds])],
      exclude_titles: [...new Set([...queue.map(normalizeTitleKey), ...sessionPlayedTitles])],
      skips: sessionSkips,
      recent_artists: sessionRecentArtists.slice(-6),
    });
  }

  function maybeRefillRadio() {
    if (radioContext.kind === "podcast") return;
    if (!playerSettings.autoplay || pendingRadioReqId !== null) return;

    const remaining = queue.length - currentIndex - 1;
    if (radioContext.kind === "radio") {
      if (queue.length > 1 && remaining <= 5) {
        requestRadioQueue();
      }
    } else if (radioContext.kind === "collection" && playerSettings.repeat === "off") {
      if (remaining <= 2) {
        requestRadioQueue();
      }
    }
  }

  window.onRadioLoaded = function (reqId, tracks) {
    if (reqId !== radioReqId) return;
    pendingRadioReqId = null;
    if (!Array.isArray(tracks) || tracks.length === 0) {
      waitingForRadio = false;
      return;
    }

    const existingIds = new Set([...queue.map((t) => t.id), ...sessionPlayedIds]);
    const existingTitles = new Set([...queue.map(normalizeTitleKey), ...sessionPlayedTitles]);
    const fresh = [];
    for (const t of tracks) {
      if (!t?.id || existingIds.has(t.id)) continue;
      const tk = normalizeTitleKey(t);
      if (tk && existingTitles.has(tk)) continue;
      existingIds.add(t.id);
      if (tk) existingTitles.add(tk);
      fresh.push({ ...t, auto: true });
    }

    if (fresh.length === 0) {
      waitingForRadio = false;
      return;
    }

    queue.push(...fresh);
    radioContext.kind = "radio";

    if (waitingForRadio && currentIndex + 1 < queue.length) {
      waitingForRadio = false;
      playTrackFromQueue(currentIndex + 1);
    } else if (currentIndex + 1 < queue.length) {
      prefetchUpcomingTracks();
    }
  };

  function showPlayerBar() {
    if (playerDock && playerDock.hidden) {
      playerDock.hidden = false;
    }
    mainArea?.classList.add("has-player");
  }

  function savePlaybackState(force) {
    if (!currentTrack || !playerSettings.rememberPlayback) return;
    const now = Date.now();
    if (!force && now - lastSaveMs < 2000) return;
    lastSaveMs = now;

    const position =
      loadedTrackId === currentTrack.id && Number.isFinite(audio.currentTime)
        ? audio.currentTime
        : pendingSeekTime;

    const payload = {
      track: currentTrack,
      queue: queue.slice(0, 30),
      currentIndex: Math.max(0, Math.min(currentIndex, 29)),
      position,
      volume: audio ? audio.volume : lastVolume,
    };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

  function prefetchTrack(trackId) {
    if (!trackId || String(trackId).startsWith("nd:")) return;
    const prev = prefetchedIds.get(trackId);
    if (prev && Date.now() - prev < PREFETCH_CLIENT_TTL_MS) return;
    prefetchedIds.set(trackId, Date.now());
    if (prefetchedIds.size > 64) {
      const firstKey = prefetchedIds.keys().next().value;
      if (firstKey) prefetchedIds.delete(firstKey);
    }
    if (window.sendToRust) {
      window.sendToRust({ action: "prefetch_track", id: trackId });
    }
  }

  function clearLoadingStatusTimer() {
    if (loadingStatusTimer !== null) {
      clearTimeout(loadingStatusTimer);
      loadingStatusTimer = null;
    }
  }

  function scheduleLoadingStatus(message, delayMs) {
    clearLoadingStatusTimer();
    const targetId = currentTrack?.id;
    loadingStatusTimer = setTimeout(() => {
      loadingStatusTimer = null;
      if (currentTrack?.id === targetId && audio && (audio.readyState < 3 || audio.paused)) {
        artistEl.textContent = message;
      }
    }, delayMs);
  }

  function computeShuffleCandidate() {
    if (queue.length <= 1) return 0;
    const candidates = [];
    for (let i = 0; i < queue.length; i++) {
      if (i === currentIndex || playedQueueIndices.has(i)) continue;
      if (radioContext.kind === "radio" && i < currentIndex) continue;
      candidates.push(i);
    }
    if (candidates.length > 0) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
    if (radioContext.kind === "radio" && currentIndex + 1 < queue.length) {
      return currentIndex + 1;
    }
    const fallback = [];
    for (let i = 0; i < queue.length; i++) {
      if (i !== currentIndex) fallback.push(i);
    }
    return fallback.length > 0 ? fallback[Math.floor(Math.random() * fallback.length)] : 0;
  }

  function prefetchUpcomingTracks() {
    if (queue.length <= 1) return;
    if (playerSettings.shuffle) {
      if (
        plannedShuffleNextIdx === null ||
        plannedShuffleNextIdx === currentIndex ||
        plannedShuffleNextIdx >= queue.length
      ) {
        plannedShuffleNextIdx = computeShuffleCandidate();
      }
      if (queue[plannedShuffleNextIdx]?.id) {
        prefetchTrack(queue[plannedShuffleNextIdx].id);
      }
      return;
    }
    plannedShuffleNextIdx = null;
    const next1 = queue[(currentIndex + 1) % queue.length];
    if (next1?.id && next1.id !== currentTrack?.id) prefetchTrack(next1.id);
    if (queue.length > 2) {
      const next2 = queue[(currentIndex + 2) % queue.length];
      if (next2?.id && next2.id !== currentTrack?.id) prefetchTrack(next2.id);
    }
  }

  if (audio) audio.volume = lastVolume;

  function formatTime(secs) {
    if (!Number.isFinite(secs) || secs < 0) return "0:00";
    const total = Math.floor(secs);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function setButtonIcon(btn, iconName) {
    if (!btn) return;
    btn.innerHTML = `<i data-lucide="${iconName}"></i>`;
    if (window.lucide) window.lucide.createIcons();
  }

  function repeatLabel(mode) {
    if (mode === "one") return window.t ? window.t("player.repeat_one") : "Repeat: One";
    if (mode === "all") return window.t ? window.t("player.repeat_all") : "Repeat: All";
    return window.t ? window.t("player.repeat_off") : "Repeat: Off";
  }

  function syncModeButtons() {
    const isShuffle = Boolean(playerSettings.shuffle);
    const repeat = playerSettings.repeat || "all";
    const repeatIcon = repeat === "one" ? "repeat-1" : "repeat";
    const tr = window.t || ((k) => k);

    shuffleBtn?.classList.toggle("active", isShuffle);
    shuffleBtn?.setAttribute("title", isShuffle ? tr("player.shuffle_on") : tr("player.shuffle_off"));

    repeatBtn?.classList.toggle("active", repeat !== "off");
    repeatBtn?.setAttribute("title", repeatLabel(repeat));
    setButtonIcon(repeatBtn, repeatIcon);

    const plShuffle = document.getElementById("playlist-shuffle-btn");
    if (plShuffle) {
      plShuffle.classList.toggle("active", isShuffle);
      plShuffle.setAttribute("title", isShuffle ? tr("player.shuffle_on") : tr("player.shuffle_off"));
    }

    const plRepeat = document.getElementById("playlist-repeat-btn");
    if (plRepeat) {
      plRepeat.classList.toggle("active", repeat !== "off");
      plRepeat.setAttribute("title", repeatLabel(repeat));
      const labelSpan = plRepeat.querySelector("span");
      const iconEl = plRepeat.querySelector("i, svg");
      if (iconEl) {
        const fresh = document.createElement("i");
        fresh.setAttribute("data-lucide", repeatIcon);
        iconEl.replaceWith(fresh);
        if (window.lucide) window.lucide.createIcons();
      }
      if (labelSpan) {
        labelSpan.textContent =
          repeat === "one"
            ? tr("common.loop_one")
            : repeat === "all"
              ? tr("common.loop_all")
              : tr("common.loop_off");
      }
    }
  }
  window.syncPlayerI18n = syncModeButtons;

  function pickNextIndex(step) {
    if (queue.length <= 1) return 0;
    if (playerSettings.shuffle && step > 0) {
      if (
        plannedShuffleNextIdx !== null &&
        plannedShuffleNextIdx !== currentIndex &&
        plannedShuffleNextIdx >= 0 &&
        plannedShuffleNextIdx < queue.length
      ) {
        const chosen = plannedShuffleNextIdx;
        plannedShuffleNextIdx = null;
        return chosen;
      }
      const candidates = [];
      for (let i = 0; i < queue.length; i++) {
        if (i === currentIndex || playedQueueIndices.has(i)) continue;
        if (radioContext.kind === "radio" && i < currentIndex) continue;
        candidates.push(i);
      }
      if (candidates.length > 0) {
        return candidates[Math.floor(Math.random() * candidates.length)];
      }
      if (radioContext.kind === "radio" && currentIndex + 1 < queue.length) {
        return currentIndex + 1;
      }
      playedQueueIndices.clear();
      playedQueueIndices.add(currentIndex);
      const fallback = [];
      for (let i = 0; i < queue.length; i++) {
        if (i !== currentIndex) fallback.push(i);
      }
      return fallback[Math.floor(Math.random() * fallback.length)];
    }
    return (currentIndex + step + queue.length) % queue.length;
  }

  window.toggleShuffle = function () {
    const res = window.updatePlayerSettings({ shuffle: !playerSettings.shuffle });
    plannedShuffleNextIdx = null;
    prefetchUpcomingTracks();
    return res;
  };

  window.cycleRepeatMode = function () {
    const order = ["off", "all", "one"];
    const next = order[(order.indexOf(playerSettings.repeat) + 1) % order.length];
    return window.updatePlayerSettings({ repeat: next });
  };

  window.playTrackList = function (tracks, options) {
    if (!Array.isArray(tracks) || tracks.length === 0) return;
    listenTracker.finish("pick");
    if (options && typeof options.shuffle === "boolean") {
      window.updatePlayerSettings({ shuffle: options.shuffle });
    }
    const state = window.__appState || {};
    const page = window.currentPage || "Playlist";
    radioReqId += 1;
    pendingRadioReqId = null;
    waitingForRadio = false;
    radioContext = {
      kind: page === "Podcasts" ? "podcast" : "collection",
      source: page === "AI Playlist" ? "ai_playlist" : page === "Artist" ? "artist" : "playlist",
      seedId: null,
      playlistId: page === "Playlist" ? state.active_playlist_id || null : null,
    };
    queue = tracks.slice();
    playedQueueIndices = new Set();
    const startIdx = playerSettings.shuffle ? Math.floor(Math.random() * queue.length) : 0;
    playTrackFromQueue(startIdx);
  };

  function highlightActiveTrack() {
    const id = currentTrack?.id || "";
    document.querySelectorAll(".song-card, .track-row, .recent-hero, .row-card").forEach((el) => {
      el.classList.toggle("playing", Boolean(id) && el.dataset.trackId === id);
    });
  }

  function updateNowPlayingUI(track) {
    if (!track) return;
    showPlayerBar();
    titleEl.textContent = track.title || "Untitled";
    artistEl.textContent = track.artist || "Unknown Artist";
    const hasLabel = track.duration_label && track.duration_label !== "—";
    durationEl.textContent = hasLabel
      ? track.duration_label
      : track.duration > 0
        ? formatTime(track.duration)
        : "0:00";

    const fallbackSrc = track.id
      ? `https://i.ytimg.com/vi/${encodeURIComponent(track.id)}/hqdefault.jpg`
      : "";
    const coverSrc = track.cover_url || fallbackSrc;
    const coverTag = coverSrc
      ? `<img class="cover-img" src="${coverSrc}" alt="" referrerpolicy="no-referrer" onerror="if(!this.dataset.fb&&'${fallbackSrc}'){this.dataset.fb=1;this.src='${fallbackSrc}';}else{this.remove();}" />`
      : "";
    coverBox.innerHTML = `
      <i data-lucide="music"></i>
      ${coverTag}
    `;
    if (window.lucide) window.lucide.createIcons();
    highlightActiveTrack();
    syncLikeButton();
    if (coverSrc) {
      extractCoverPalette(coverSrc);
    }

    if (window.currentPage === "Lyrics") {
      window.requestLyricsForCurrentTrack?.();
      const contentEl = document.querySelector(".content");
      window.renderLyricsPage?.(contentEl, window.__appState);
    }

    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: track.title || "Untitled",
          artist: track.artist || "YouTube Music",
          album: track.album || "",
          artwork: track.cover_url ? [{ src: track.cover_url, sizes: "300x300", type: "image/jpeg" }] : [],
        });
      } catch (_) {
        // Abaikan jika MediaMetadata tidak didukung
      }
    }
  }

  function startAudioForCurrentTrack(resumeAtSeconds, isRetry = false) {
    if (!currentTrack) return;
    if (!isRetry) audioRetryCount = 0;
    pendingSeekTime = Number.isFinite(resumeAtSeconds) && resumeAtSeconds > 0 ? resumeAtSeconds : 0;
    loadedTrackId = currentTrack.id;
    plannedShuffleNextIdx = null;

    // Keep artist name visible immediately; only show loading text if fetch takes > 450ms
    scheduleLoadingStatus(
      isRetry ? "Menyambung ulang audio..." : "Memuat audio...",
      isRetry ? 150 : 450
    );
    if (pendingSeekTime === 0) {
      currentTimeEl.textContent = "0:00";
      seekBar.value = 0;
    }

    const cacheBust = isRetry ? `?retry=${audioRetryCount}` : "";
    const isNavidrome = currentTrack.id.startsWith("nd:");
    audio.src = isNavidrome
      ? `navidrome-stream/${encodeURIComponent(currentTrack.id.slice(3))}${cacheBust}`
      : `stream/${encodeURIComponent(currentTrack.id)}${cacheBust}`;
    audio.play().catch((err) => {
      clearLoadingStatusTimer();
      console.error("Gagal memutar audio:", err);
      artistEl.textContent = "Gagal memutar lagu (coba lagu lain atau login)";
      setButtonIcon(playBtn, "play");
    });

    prefetchUpcomingTracks();

    if (!isRetry) {
      pushNowPlayingToRust(true, true);
    }

    savePlaybackState(true);
  }

  function loadPlayHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function recordPlayHistory(track) {
    if (!track?.id) return;
    const now = Date.now();
    const list = loadPlayHistory();
    const existingIdx = list.findIndex((item) => item.id === track.id);
    if (existingIdx !== -1) {
      const prev = list[existingIdx];
      list.splice(existingIdx, 1);
      list.unshift({
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: track.duration,
        duration_label: track.duration_label,
        cover_url: track.cover_url,
        play_count: (prev.play_count || 1) + 1,
        last_played_at: now,
      });
    } else {
      list.unshift({
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: track.duration,
        duration_label: track.duration_label,
        cover_url: track.cover_url,
        play_count: 1,
        last_played_at: now,
      });
    }

    list.sort((a, b) => {
      const countDiff = (b.play_count || 1) - (a.play_count || 1);
      if (countDiff !== 0) return countDiff;
      return (b.last_played_at || 0) - (a.last_played_at || 0);
    });

    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX_HISTORY)));
    } catch (_) {}
  }

  window.getRecentTracks = function () {
    return loadPlayHistory();
  };

  function playTrackFromQueue(index) {
    if (index < 0 || index >= queue.length) return;
    waitingForRadio = false;
    currentIndex = index;
    currentTrack = queue[index];
    playedQueueIndices.add(index);
    rememberSessionPlayed(currentTrack);

    const ak = normalizeArtistKey(currentTrack.artist);
    if (ak) {
      sessionRecentArtists.push(ak);
      if (sessionRecentArtists.length > 12) sessionRecentArtists.shift();
    }

    listenTracker.start(currentTrack, currentTrack.auto ? "radio" : radioContext.source);
    recordPlayHistory(currentTrack);
    updateNowPlayingUI(currentTrack);
    startAudioForCurrentTrack(0);
    maybeRefillRadio();
  }

  window.playTrackById = function (trackId, sourceList) {
    const state = window.__appState || {};
    const page = window.currentPage || "Home";
    let list =
      Array.isArray(sourceList) && sourceList.length > 0
        ? sourceList
        : page === "Discover"
          ? state.search_results || []
          : page === "New Releases"
            ? state.new_releases || []
            : page === "Playlist"
              ? state.playlist_tracks || []
              : page === "AI Playlist"
                ? state.active_ai_playlist?.tracks || []
                : page === "Podcasts"
                  ? state.podcasts || []
                  : page === "Artist"
                    ? [...(state.artist_page?.top_songs || []), ...(state.artist_page?.videos || [])]
                    : page === "Navidrome"
                      ? [
                          ...(state.navidrome_collection_tracks || []),
                          ...(state.navidrome_search_results?.songs || []),
                          ...(state.navidrome_home?.songs || []),
                        ]
                      : state.tracks || [];

    let idx = list.findIndex((t) => t.id === trackId);
    if (idx === -1 && Array.isArray(state.home_sections)) {
      for (const sec of state.home_sections) {
        const secTracks = Array.isArray(sec?.tracks) ? sec.tracks : [];
        const secIdx = secTracks.findIndex((t) => t.id === trackId);
        if (secIdx !== -1) {
          list = secTracks;
          idx = secIdx;
          break;
        }
      }
    }
    if (idx === -1) {
      const recent = loadPlayHistory();
      const recentIdx = recent.findIndex((t) => t.id === trackId);
      if (recentIdx !== -1) {
        list = recent;
        idx = recentIdx;
      }
    }
    if (idx === -1) return;

    listenTracker.finish("pick");

    const isCollection =
      page === "Playlist" || page === "AI Playlist" || page === "Artist" || page === "Navidrome";
    const isPodcast = page === "Podcasts";

    if (isPodcast) {
      radioReqId += 1;
      pendingRadioReqId = null;
      radioContext = { kind: "podcast", source: "podcast", seedId: null, playlistId: null };
      queue = list.slice();
      playedQueueIndices = new Set();
      playTrackFromQueue(idx);
      return;
    }

    if (isCollection) {
      radioReqId += 1;
      pendingRadioReqId = null;
      radioContext = {
        kind: "collection",
        source: page === "AI Playlist" ? "ai_playlist" : page === "Artist" ? "artist" : "playlist",
        seedId: null,
        playlistId: page === "Playlist" ? state.active_playlist_id || null : null,
      };
      queue = list.slice();
      playedQueueIndices = new Set();
      playTrackFromQueue(idx);
      return;
    }

    // Single-track contexts (Quick Picks, Recently Played, Home shelves, Discover, New Releases):
    // play immediately and populate Up Next via Smart Radio in the background.
    const selected = list[idx];
    const srcName = page === "Discover" ? "search" : "home";
    radioContext = { kind: "radio", source: srcName, seedId: selected.id, playlistId: null };
    pendingRadioReqId = null;
    queue = [selected];
    playedQueueIndices = new Set();
    playTrackFromQueue(0);
    requestRadioQueue();
  };

  window.highlightActiveTrack = highlightActiveTrack;

  // Hover-intent prefetch: warm stream URL + first 1MB chunk before user clicks
  let hoverPrefetchTimer = null;
  document.addEventListener("pointerover", (event) => {
    const el = event.target.closest?.(
      ".song-card[data-track-id], .track-row[data-track-id], .recent-hero[data-track-id], .row-card[data-track-id]"
    );
    if (!el) return;
    const id = el.dataset.trackId;
    if (!id || id === currentTrack?.id || id.startsWith("nd:")) return;
    if (hoverPrefetchTimer) clearTimeout(hoverPrefetchTimer);
    hoverPrefetchTimer = setTimeout(() => {
      hoverPrefetchTimer = null;
      prefetchTrack(id);
    }, 160);
  });

  document.addEventListener("click", (event) => {
    const cardOrRow = event.target.closest(
      ".song-card[data-track-id], .track-row[data-track-id], .recent-hero[data-track-id], .row-card[data-track-id]"
    );
    if (!cardOrRow) return;
    window.playTrackById(cardOrRow.dataset.trackId);
  });

  playBtn?.addEventListener("click", () => {
    if (!currentTrack) return;

    if (loadedTrackId !== currentTrack.id || !audio.src) {
      startAudioForCurrentTrack(pendingSeekTime);
      return;
    }

    if (audio.paused) {
      audio.play().catch((err) => console.error(err));
    } else {
      audio.pause();
    }
  });

  prevBtn?.addEventListener("click", () => {
    if (queue.length === 0) return;
    if (loadedTrackId === currentTrack?.id && audio.currentTime > 3) {
      audio.currentTime = 0;
      savePlaybackState(true);
      return;
    }
    listenTracker.finish("prev");
    const prevIdx = pickNextIndex(-1);
    playTrackFromQueue(prevIdx);
  });

  nextBtn?.addEventListener("click", () => {
    if (queue.length === 0) return;
    listenTracker.finish("next");
    if (queue.length === 1 && pendingRadioReqId !== null) {
      waitingForRadio = true;
      artistEl.textContent = "Memuat lagu berikutnya...";
      return;
    }
    const nextIdx = pickNextIndex(1);
    playTrackFromQueue(nextIdx);
  });

  shuffleBtn?.addEventListener("click", () => {
    window.toggleShuffle();
  });

  repeatBtn?.addEventListener("click", () => {
    window.cycleRepeatMode();
  });

  audio?.addEventListener("loadedmetadata", () => {
    if (pendingSeekTime > 0 && Number.isFinite(audio.duration) && pendingSeekTime < audio.duration - 1) {
      audio.currentTime = pendingSeekTime;
    }
    pendingSeekTime = 0;
  });

  audio?.addEventListener("canplay", () => {
    clearLoadingStatusTimer();
    if (currentTrack) artistEl.textContent = currentTrack.artist || "YouTube Music";
  });
  audio?.addEventListener("waiting", () => {
    if (currentTrack) {
      scheduleLoadingStatus("Memuat audio...", 500);
    }
  });
  audio?.addEventListener("playing", () => {
    clearLoadingStatusTimer();
    if (currentTrack) artistEl.textContent = currentTrack.artist || "YouTube Music";
    setButtonIcon(playBtn, "pause");
    startAmbientLoop();
  });
  audio?.addEventListener("play", () => {
    initAudioEqGraph();
    applyEqAudioState();
    setButtonIcon(playBtn, "pause");
    startAmbientLoop();
    window.sendToRust?.({ action: "playback_state", is_playing: true });
    pushNowPlayingToRust(true, false);
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing";
  });
  audio?.addEventListener("pause", () => {
    clearLoadingStatusTimer();
    stopAmbientLoop();
    setButtonIcon(playBtn, "play");
    window.sendToRust?.({ action: "playback_state", is_playing: false });
    pushNowPlayingToRust(false, false);
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused";
    savePlaybackState(true);
  });
  audio?.addEventListener("error", () => {
    if (currentTrack && loadedTrackId === currentTrack.id && audioRetryCount < 1) {
      audioRetryCount += 1;
      const resumeAt = Number.isFinite(audio.currentTime) && audio.currentTime > 0 ? audio.currentTime : pendingSeekTime;
      setTimeout(() => {
        if (currentTrack && loadedTrackId === currentTrack.id) {
          startAudioForCurrentTrack(resumeAt, true);
        }
      }, 400);
      return;
    }
    listenTracker.finish("error");
    artistEl.textContent = "Gagal memuat audio (coba lagi atau login)";
    setButtonIcon(playBtn, "play");
  });
  audio?.addEventListener("ended", () => {
    if (queue.length === 0) return;
    listenTracker.finish("ended");
    if (playerSettings.repeat === "one") {
      listenTracker.start(currentTrack, currentTrack?.auto ? "radio" : radioContext.source);
      audio.currentTime = 0;
      audio.play().catch((err) => console.error(err));
      return;
    }
    if (!playerSettings.autoplay) {
      setButtonIcon(playBtn, "play");
      return;
    }
    if (playerSettings.shuffle) {
      playTrackFromQueue(pickNextIndex(1));
    } else if (currentIndex + 1 < queue.length) {
      playTrackFromQueue(currentIndex + 1);
    } else if (pendingRadioReqId !== null) {
      waitingForRadio = true;
      artistEl.textContent = "Memuat lagu berikutnya...";
    } else if (playerSettings.repeat === "all") {
      playTrackFromQueue(0);
    } else {
      setButtonIcon(playBtn, "play");
    }
  });

  audio?.addEventListener("timeupdate", () => {
    if (isSeeking) return;
    listenTracker.tick(audio.currentTime);
    const total = Number.isFinite(audio.duration) && audio.duration > 0
      ? audio.duration
      : currentTrack?.duration || 0;
    currentTimeEl.textContent = formatTime(audio.currentTime);
    if (total > 0) {
      durationEl.textContent = formatTime(total);
      seekBar.value = Math.min(100, (audio.currentTime / total) * 100);
    }
    if (window.currentPage === "Lyrics") {
      window.syncLyricsTime?.(audio.currentTime);
    }
    savePlaybackState(false);
  });

  seekBar?.addEventListener("input", () => {
    isSeeking = true;
    const total = Number.isFinite(audio.duration) && audio.duration > 0
      ? audio.duration
      : currentTrack?.duration || 0;
    if (total > 0) {
      currentTimeEl.textContent = formatTime((Number(seekBar.value) / 100) * total);
    }
  });

  seekBar?.addEventListener("change", () => {
    const total = Number.isFinite(audio.duration) && audio.duration > 0
      ? audio.duration
      : currentTrack?.duration || 0;
    if (total > 0) {
      const targetTime = (Number(seekBar.value) / 100) * total;
      if (loadedTrackId === currentTrack?.id && audio.src) {
        audio.currentTime = targetTime;
      } else {
        pendingSeekTime = targetTime;
      }
      savePlaybackState(true);
    }
    isSeeking = false;
  });

  function updateVolumeIcon() {
    if (audio.muted || audio.volume === 0) {
      setButtonIcon(muteBtn, "volume-x");
    } else if (audio.volume < 0.5) {
      setButtonIcon(muteBtn, "volume-1");
    } else {
      setButtonIcon(muteBtn, "volume-2");
    }
  }

  volumeBar?.addEventListener("input", () => {
    const vol = Number(volumeBar.value) / 100;
    audio.volume = vol;
    audio.muted = vol === 0;
    if (vol > 0) lastVolume = vol;
    updateVolumeIcon();
    savePlaybackState(false);
  });

  muteBtn?.addEventListener("click", () => {
    if (audio.muted || audio.volume === 0) {
      audio.muted = false;
      audio.volume = lastVolume || 0.8;
      volumeBar.value = Math.round(audio.volume * 100);
    } else {
      lastVolume = audio.volume;
      audio.muted = true;
      volumeBar.value = 0;
    }
    updateVolumeIcon();
    savePlaybackState(true);
  });

  window.getCurrentTrack = function () {
    return currentTrack;
  };

  window.getCurrentAudioTime = function () {
    return audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  };

  window.seekToSeconds = function (sec) {
    if (!currentTrack || !Number.isFinite(sec)) return;
    if (loadedTrackId === currentTrack.id && audio.src) {
      audio.currentTime = Math.max(0, sec);
      if (audio.paused) {
        audio.play().catch((err) => console.error(err));
      }
    } else {
      startAudioForCurrentTrack(Math.max(0, sec));
    }
  };

  window.getPlayerVolume = function () {
    return Math.round((audio ? audio.volume : lastVolume) * 100);
  };

  window.setPlayerVolume = function (percent) {
    const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
    const vol = clamped / 100;
    if (audio) {
      audio.volume = vol;
      audio.muted = vol === 0;
    }
    if (vol > 0) lastVolume = vol;
    if (volumeBar) volumeBar.value = clamped;
    updateVolumeIcon();
    savePlaybackState(true);
  };

  window.addEventListener("beforeunload", () => {
    listenTracker.finish("quit");
    savePlaybackState(true);
  });

  function restoreLastPlayback() {
    if (!playerSettings.rememberPlayback) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved?.track?.id) return;

      currentTrack = saved.track;
      queue = Array.isArray(saved.queue) && saved.queue.length > 0 ? saved.queue : [saved.track];
      currentIndex = Number.isInteger(saved.currentIndex) ? saved.currentIndex : 0;
      pendingSeekTime = Number.isFinite(saved.position) && saved.position > 0 ? saved.position : 0;

      if (Number.isFinite(saved.volume)) {
        lastVolume = Math.max(0, Math.min(1, saved.volume));
        if (audio) audio.volume = lastVolume;
        if (volumeBar) volumeBar.value = Math.round(lastVolume * 100);
        updateVolumeIcon();
      }

      updateNowPlayingUI(currentTrack);
      pushNowPlayingToRust(false, false);

      const total = currentTrack.duration || 0;
      currentTimeEl.textContent = formatTime(pendingSeekTime);
      if (total > 0) {
        seekBar.value = Math.min(100, (pendingSeekTime / total) * 100);
      }

      setTimeout(() => prefetchTrack(currentTrack.id), 300);
    } catch (_) {}
  }

  // Callback dari Windows Taskbar Thumbnail Toolbar (hover icon di taskbar)
  window.onTaskbarMediaAction = function (action) {
    if (action === "prev") {
      prevBtn?.click();
    } else if (action === "next") {
      nextBtn?.click();
    } else if (action === "play_pause") {
      playBtn?.click();
    }
  };

  if ("mediaSession" in navigator) {
    try {
      navigator.mediaSession.setActionHandler("play", () => {
        if (audio?.paused) playBtn?.click();
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        if (audio && !audio.paused) playBtn?.click();
      });
      navigator.mediaSession.setActionHandler("previoustrack", () => prevBtn?.click());
      navigator.mediaSession.setActionHandler("nexttrack", () => nextBtn?.click());
    } catch (_) {
      // Abaikan jika handler tertentu tidak didukung
    }
  }

  restoreLastPlayback();
  syncModeButtons();
  syncAmbientPreference();
})();
