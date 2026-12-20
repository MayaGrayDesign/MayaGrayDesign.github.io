(() => {
  const PRESETS = [
    {
      id: "ocean-gold",
      name: "Ocean & Gold (14)",
      colors: [
        "#0F172A", "#17314A", "#145663", "#1E858C", "#2EC4B6", "#7DD3FC", "#F4B942",
        "#F2913D", "#E0604A", "#C94A6A", "#8B5CF6", "#64748B", "#CBD5E1", "#F8FAFC"
      ]
    },
    {
      id: "vibrant-candy",
      name: "Sweet Candy (14)",
      colors: [
        "#1B102E", "#2F195F", "#5B21B6", "#9333EA", "#EC4899", "#FB7185", "#F97316",
        "#FACC15", "#4ADE80", "#22D3EE", "#38BDF8", "#94A3B8", "#E2E8F0", "#FFFDF7"
      ]
    },
    {
      id: "ancient-emerald",
      name: "Ancient Relic (14)",
      colors: [
        "#111613", "#1D2B24", "#24473A", "#1F6F5B", "#34D399", "#A7F3D0", "#D97706",
        "#F59E0B", "#FDE047", "#B45309", "#78350F", "#6B7280", "#D1D5DB", "#F9FAFB"
      ]
    },
    {
      id: "nordic-light",
      name: "Nordic Light (14)",
      colors: [
        "#F8FAFC", "#F1F5F9", "#E2E8F0", "#CBD5E1", "#94A3B8", "#475569", "#0F172A",
        "#0369A1", "#0284C7", "#0D9488", "#D97706", "#DC2626", "#4F46E5", "#1E293B"
      ]
    }
  ];

  // CVD simulation matrices (Machado/Brettel) for numeric collision analysis
  const CVD_MATRICES = {
    normal: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
    protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
    tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
    achromatopsia: [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722]
  };

  let activePreset = PRESETS[0].id;
  let activeVision = "normal";
  let currentPalette = [...PRESETS[0].colors];
  let exportFormat = "tailwind4";

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rgbToHex = (r, g, b) =>
    "#" + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("").toUpperCase();

  const hexToRgb = (hex) => {
    const clean = hex.replace("#", "").trim();
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
    const num = parseInt(full, 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  };

  const relativeLuminance = (hex) => {
    const { r, g, b } = hexToRgb(hex);
    const ch = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
  };

  const contrastRatio = (a, b) => {
    const l1 = relativeLuminance(a);
    const l2 = relativeLuminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };

  // APCA 0.0.98G-4g perceptual lightness contrast (Lc)
  const apcaLc = (textHex, bgHex) => {
    const lin = ({ r, g, b }) =>
      0.2126729 * Math.pow(r / 255, 2.4) +
      0.7151522 * Math.pow(g / 255, 2.4) +
      0.072175 * Math.pow(b / 255, 2.4);
    let yTxt = lin(hexToRgb(textHex));
    let yBg = lin(hexToRgb(bgHex));
    if (yTxt < 0.022) yTxt += Math.pow(0.022 - yTxt, 1.414);
    if (yBg < 0.022) yBg += Math.pow(0.022 - yBg, 1.414);
    if (Math.abs(yBg - yTxt) < 0.0005) return 0;
    let sapc;
    if (yBg > yTxt) {
      sapc = (Math.pow(yBg, 0.56) - Math.pow(yTxt, 0.57)) * 1.14;
      return sapc < 0.1 ? 0 : (sapc - 0.027) * 100;
    }
    sapc = (Math.pow(yBg, 0.65) - Math.pow(yTxt, 0.62)) * 1.14;
    return sapc > -0.1 ? 0 : (sapc + 0.027) * 100;
  };

  const saturation = (hex) => {
    const { r, g, b } = hexToRgb(hex);
    const max = Math.max(r, g, b) / 255;
    const min = Math.min(r, g, b) / 255;
    return max === 0 ? 0 : (max - min) / max;
  };

  const simulateCvdRgb = (rgb, vision) => {
    const m = CVD_MATRICES[vision] || CVD_MATRICES.normal;
    return {
      r: clamp(m[0] * rgb.r + m[1] * rgb.g + m[2] * rgb.b, 0, 255),
      g: clamp(m[3] * rgb.r + m[4] * rgb.g + m[5] * rgb.b, 0, 255),
      b: clamp(m[6] * rgb.r + m[7] * rgb.g + m[8] * rgb.b, 0, 255)
    };
  };

  const colorDist = (a, b) => {
    const dr = a.r - b.r;
    const dg = a.g - b.g;
    const db = a.b - b.b;
    return Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db);
  };

  const wcagGrade = (ratio) => {
    if (ratio >= 7.0) return { label: "AAA", cls: "badge-ok", bar: "#34D399" };
    if (ratio >= 4.5) return { label: "AA", cls: "badge-ok", bar: "#2EC4B6" };
    if (ratio >= 3.0) return { label: "AA Lg", cls: "badge-warn", bar: "#F4B942" };
    return { label: "FAIL", cls: "badge-fail", bar: "#F87171" };
  };

  const deriveSemanticTokens = (colors) => {
    const byLum = [...colors].sort((a, b) => relativeLuminance(a) - relativeLuminance(b));
    const darkSurface = relativeLuminance(colors[0]) < 0.35;
    const surface = darkSurface ? byLum[0] : byLum[byLum.length - 1];
    const surfaceAlt = darkSurface ? byLum[1] || surface : byLum[byLum.length - 2] || surface;
    const textPrimary = darkSurface ? byLum[byLum.length - 1] : byLum[0];

    const neutralMuted = [...colors]
      .filter((c) => c !== surface && c !== textPrimary && saturation(c) <= 0.35 && contrastRatio(c, surface) >= 4.5)
      .sort((a, b) => Math.abs(contrastRatio(a, surface) - 6.5) - Math.abs(contrastRatio(b, surface) - 6.5));
    const fallbackMuted = [...colors]
      .filter((c) => c !== surface && c !== textPrimary)
      .sort((a, b) => Math.abs(contrastRatio(a, surface) - 6.2) - Math.abs(contrastRatio(b, surface) - 6.2));
    const textMuted = neutralMuted[0] || fallbackMuted[0] || textPrimary;

    const vivid = [...colors]
      .filter((c) => saturation(c) >= 0.32 && contrastRatio(c, surface) >= 3.2)
      .sort((a, b) => contrastRatio(b, surface) - contrastRatio(a, surface));

    const accentPrimary = vivid[0] || textPrimary;
    const accentSecondary = vivid.find((c) => c !== accentPrimary) || accentPrimary;
    const onAccent = contrastRatio("#090C11", accentPrimary) >= contrastRatio("#FFFFFF", accentPrimary)
      ? "#090C11"
      : "#FFFFFF";

    const symbolTokens = vivid.slice(0, 4);
    while (symbolTokens.length < 4) symbolTokens.push(colors[symbolTokens.length % colors.length]);

    return { surface, surfaceAlt, textPrimary, textMuted, accentPrimary, accentSecondary, onAccent, symbolTokens };
  };

  // Client-side k-means++ 14-color extractor from any uploaded/pasted image
  const extractPaletteFromImage = (img, k = 14) => {
    const t0 = performance.now();
    const maxDim = 96;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(16, Math.round(img.width * scale));
    const h = Math.max(16, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    const pixels = [];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      pixels.push([data[i], data[i + 1], data[i + 2]]);
    }
    if (pixels.length < k) return { colors: PRESETS[0].colors, ms: 0 };

    // Deterministic farthest-point seeding (k-means++)
    const centroids = [pixels[0].slice()];
    while (centroids.length < k) {
      let bestIdx = 0;
      let bestDist = -1;
      for (let i = 0; i < pixels.length; i += 2) {
        const p = pixels[i];
        let minD = Infinity;
        for (const c of centroids) {
          const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
          if (d < minD) minD = d;
        }
        if (minD > bestDist) {
          bestDist = minD;
          bestIdx = i;
        }
      }
      centroids.push(pixels[bestIdx].slice());
    }

    for (let iter = 0; iter < 6; iter++) {
      const sums = Array.from({ length: k }, () => [0, 0, 0, 0]);
      for (const p of pixels) {
        let best = 0;
        let bestD = Infinity;
        for (let ci = 0; ci < k; ci++) {
          const c = centroids[ci];
          const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
          if (d < bestD) { bestD = d; best = ci; }
        }
        sums[best][0] += p[0];
        sums[best][1] += p[1];
        sums[best][2] += p[2];
        sums[best][3] += 1;
      }
      for (let ci = 0; ci < k; ci++) {
        if (sums[ci][3] > 0) {
          centroids[ci] = [
            sums[ci][0] / sums[ci][3],
            sums[ci][1] / sums[ci][3],
            sums[ci][2] / sums[ci][3]
          ];
        }
      }
    }

    const unique = [];
    const sortedHex = centroids
      .map(([r, g, b]) => rgbToHex(r, g, b))
      .sort((a, b) => relativeLuminance(a) - relativeLuminance(b));
    for (const hex of sortedHex) {
      if (!unique.includes(hex)) unique.push(hex);
    }
    return { colors: unique, ms: Math.max(1, Math.round(performance.now() - t0)) };
  };

  const renderExport = (tokens) => {
    if (exportFormat === "tailwind4") {
      return `@import "tailwindcss";\n\n@theme {\n  --color-surface: ${tokens.surface};\n  --color-surface-elevated: ${tokens.surfaceAlt};\n  --color-ink: ${tokens.textPrimary};\n  --color-ink-muted: ${tokens.textMuted};\n  --color-accent: ${tokens.accentPrimary};\n  --color-accent-secondary: ${tokens.accentSecondary};\n  --color-on-accent: ${tokens.onAccent};\n}`;
    }
    if (exportFormat === "css") {
      return `:root {\n  --surface-bg: ${tokens.surface};\n  --surface-elevated: ${tokens.surfaceAlt};\n  --text-primary: ${tokens.textPrimary};\n  --text-muted: ${tokens.textMuted};\n  --accent-primary: ${tokens.accentPrimary};\n  --accent-secondary: ${tokens.accentSecondary};\n  --on-accent: ${tokens.onAccent};\n}`;
    }
    if (exportFormat === "figma") {
      const toRgba = (hex) => {
        const { r, g, b } = hexToRgb(hex);
        return { r: +(r / 255).toFixed(4), g: +(g / 255).toFixed(4), b: +(b / 255).toFixed(4), a: 1 };
      };
      const vars = [
        ["surface/base", tokens.surface],
        ["surface/elevated", tokens.surfaceAlt],
        ["text/primary", tokens.textPrimary],
        ["text/muted", tokens.textMuted],
        ["accent/primary", tokens.accentPrimary],
        ["accent/secondary", tokens.accentSecondary],
        ["accent/on-primary", tokens.onAccent]
      ];
      return JSON.stringify(
        {
          collection: "AutoTheme Palette",
          mode: relativeLuminance(tokens.surface) < 0.35 ? "Dark" : "Light",
          variables: vars.map(([name, hex]) => ({
            name,
            resolvedType: "COLOR",
            $value: hex,
            rgba: toRgba(hex)
          }))
        },
        null,
        2
      );
    }
    return JSON.stringify({ count: currentPalette.length, palette: currentPalette }, null, 2);
  };

  const detectCvdCollisions = (symbols, vision) => {
    if (vision === "normal") return [];
    const hits = [];
    for (let i = 0; i < symbols.length; i++) {
      for (let j = i + 1; j < symbols.length; j++) {
        const a = hexToRgb(symbols[i]);
        const b = hexToRgb(symbols[j]);
        const normalD = colorDist(a, b);
        const simD = colorDist(simulateCvdRgb(a, vision), simulateCvdRgb(b, vision));
        if (normalD >= 36 && simD < 26) {
          hits.push({ a: symbols[i], b: symbols[j], simD: Math.round(simD) });
        }
      }
    }
    return hits;
  };

  const renderAll = () => {
    const strip = document.getElementById("swatch-strip");
    strip.innerHTML = currentPalette
      .map(
        (hex) =>
          `<div class="swatch-item" data-copy-hex="${hex}" title="Click to copy ${hex}"><div class="swatch-tile" style="background:${hex}"></div><span class="swatch-hex">${hex.toUpperCase()}</span></div>`
      )
      .join("");

    strip.querySelectorAll("[data-copy-hex]").forEach((el) => {
      el.addEventListener("click", async () => {
        const hex = el.dataset.copyHex;
        try { await navigator.clipboard.writeText(hex); } catch { /* noop */ }
        const lbl = el.querySelector(".swatch-hex");
        lbl.textContent = "COPIED";
        setTimeout(() => (lbl.textContent = hex), 900);
      });
    });

    const t = deriveSemanticTokens(currentPalette);
    const card = document.getElementById("preview-card");
    card.style.background = t.surface;
    card.style.color = t.textPrimary;
    card.style.borderColor = t.surfaceAlt;

    const chip = document.getElementById("preview-chip");
    chip.style.background = t.surfaceAlt;
    chip.style.color = t.accentPrimary;

    const cta = document.getElementById("preview-cta");
    cta.style.background = t.accentPrimary;
    cta.style.color = t.onAccent;

    const sec = document.getElementById("preview-secondary");
    sec.style.background = t.surfaceAlt;
    sec.style.color = t.textPrimary;

    const shapes = [
      '<circle cx="8" cy="8" r="5" fill="currentColor"/>',
      '<polygon points="8,2 14,8 8,14 2,8" fill="currentColor"/>',
      '<polygon points="8,2 14,13 2,13" fill="currentColor"/>',
      '<rect x="3" y="3" width="10" height="10" rx="2" fill="currentColor"/>'
    ];
    document.getElementById("preview-symbols").innerHTML = t.symbolTokens
      .map((bg, i) => {
        const fg = contrastRatio("#090C11", bg) >= contrastRatio("#FFFFFF", bg) ? "#090C11" : "#FFFFFF";
        return `<span class="sym-pill" style="background:${bg};color:${fg}" title="Symbol token ${bg}"><svg width="15" height="15" viewBox="0 0 16 16">${shapes[i]}</svg></span>`;
      })
      .join("");

    const pairs = [
      { name: "Text / Surface", fg: t.textPrimary, bg: t.surface },
      { name: "Muted / Surface", fg: t.textMuted, bg: t.surface },
      { name: "Accent / Surface", fg: t.accentPrimary, bg: t.surface },
      { name: "CTA / Accent", fg: t.onAccent, bg: t.accentPrimary },
      { name: "Accent 2 / Surf", fg: t.accentSecondary, bg: t.surface }
    ];

    const ratios = pairs.map((p) => contrastRatio(p.fg, p.bg));
    const minPrimary = Math.min(ratios[0], ratios[3]);
    const badge = document.getElementById("overall-badge");
    const grade = wcagGrade(minPrimary);
    badge.className = `badge ${grade.cls}`;
    badge.textContent = `WCAG ${grade.label} (${minPrimary.toFixed(1)}:1)`;

    document.getElementById("contrast-list").innerHTML = pairs
      .map((p, idx) => {
        const r = ratios[idx];
        const lc = Math.round(Math.abs(apcaLc(p.fg, p.bg)));
        const g = wcagGrade(r);
        const pct = Math.min(100, Math.round((r / 12) * 100));
        return `<div class="contrast-row">
          <span class="pair-label"><span class="pair-dot" style="background:${p.fg}"></span>${p.name}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${g.bar}"></div></div>
          <span class="ratio-cell">${r.toFixed(1)}:1 · Lc${lc} <span class="badge ${g.cls}">${g.label}</span></span>
        </div>`;
      })
      .join("");

    const collisions = detectCvdCollisions(t.symbolTokens, activeVision);
    const pill = document.getElementById("collision-pill");
    const cbox = document.getElementById("collision-box");
    if (activeVision === "normal") {
      pill.textContent = "Switch CVD to test";
      cbox.innerHTML = "<span>Select Deuteranopia / Protanopia / Tritanopia to run numeric symbol collision check.</span>";
    } else if (collisions.length === 0) {
      pill.textContent = "0 CVD collisions";
      cbox.innerHTML = `<span class="badge badge-ok">PASS</span><span>All 4 symbol accents remain distinguishable under ${activeVision}.</span>`;
    } else {
      pill.textContent = `${collisions.length} collision(s)`;
      cbox.innerHTML =
        `<span class="badge badge-warn">WARN</span><span>Indistinguishable under ${activeVision}:</span>` +
        collisions
          .map((c) => `<span class="collision-chip"><span class="pair-dot" style="background:${c.a}"></span>≈<span class="pair-dot" style="background:${c.b}"></span>(Δ${c.simD})</span>`)
          .join("");
    }

    document.getElementById("custom-hex").value = currentPalette.join(", ");
    document.getElementById("export-code").textContent = renderExport(t);
  };

  const handleImageFile = (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const { colors, ms } = extractPaletteFromImage(img, 14);
      currentPalette = colors;
      activePreset = "";
      document.querySelectorAll("#preset-buttons .pill-btn").forEach((b) => b.classList.remove("active"));
      const thumb = document.getElementById("drop-thumb");
      thumb.src = url;
      thumb.classList.remove("hidden");
      document.getElementById("drop-status").textContent =
        `Extracted ${colors.length} colors from "${file.name || "clipboard"}" (${img.width}×${img.height}) in ${ms}ms.`;
      renderAll();
    };
    img.src = url;
  };

  // Init presets
  const presetWrap = document.getElementById("preset-buttons");
  PRESETS.forEach((p) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `pill-btn${p.id === activePreset ? " active" : ""}`;
    btn.textContent = p.name;
    btn.addEventListener("click", () => {
      activePreset = p.id;
      currentPalette = [...p.colors];
      presetWrap.querySelectorAll(".pill-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderAll();
    });
    presetWrap.appendChild(btn);
  });

  // Load palette from URL hash (#p=HEX-HEX-...)
  if (location.hash.startsWith("#p=")) {
    const raw = location.hash.slice(3).split("-").filter((h) => /^[0-9a-fA-F]{3,6}$/.test(h));
    if (raw.length >= 4) {
      currentPalette = raw.slice(0, 14).map((h) => `#${h.toUpperCase()}`);
      activePreset = "";
      presetWrap.querySelectorAll(".pill-btn").forEach((b) => b.classList.remove("active"));
    }
  }

  // Dropzone & global Ctrl+V paste
  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("file-input");
  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") fileInput.click(); });
  fileInput.addEventListener("change", (e) => handleImageFile(e.target.files?.[0]));
  dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("dragover"); });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    handleImageFile(e.dataTransfer?.files?.[0]);
  });
  window.addEventListener("paste", (e) => {
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        handleImageFile(item.getAsFile());
        break;
      }
    }
  });

  document.querySelectorAll("[data-vision]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-vision]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeVision = btn.dataset.vision;
      const stage = document.getElementById("sim-stage");
      stage.className = "sim-stage";
      if (activeVision !== "normal") stage.classList.add(`vision-${activeVision}`);
      renderAll();
    });
  });

  document.querySelectorAll("[data-export]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-export]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      exportFormat = btn.dataset.export;
      renderAll();
    });
  });

  document.getElementById("apply-hex").addEventListener("click", () => {
    const raw = document.getElementById("custom-hex").value;
    const parsed = raw.match(/#[0-9a-fA-F]{3,6}/g) || [];
    if (parsed.length >= 4) {
      currentPalette = parsed.slice(0, 14).map((h) => h.toUpperCase());
      renderAll();
    }
  });

  document.getElementById("share-url").addEventListener("click", async (ev) => {
    const hash = "#p=" + currentPalette.map((c) => c.replace("#", "")).join("-");
    history.replaceState(null, "", hash);
    const full = location.origin + location.pathname + hash;
    try {
      await navigator.clipboard.writeText(full);
      ev.target.textContent = "Link Copied!";
      setTimeout(() => (ev.target.textContent = "Share Link"), 1600);
    } catch {
      ev.target.textContent = "Hash Updated";
    }
  });

  document.getElementById("copy-export").addEventListener("click", async (ev) => {
    const text = document.getElementById("export-code").textContent;
    try {
      await navigator.clipboard.writeText(text);
      ev.target.textContent = "Copied!";
      setTimeout(() => (ev.target.textContent = "Copy"), 1500);
    } catch {
      ev.target.textContent = "Select & Copy";
    }
  });

  renderAll();
})();
