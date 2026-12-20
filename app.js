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

  let activePreset = PRESETS[0].id;
  let currentPalette = [...PRESETS[0].colors];
  let exportFormat = "css";

  const hexToRgb = (hex) => {
    const clean = hex.replace("#", "").trim();
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
    const num = parseInt(full, 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  };

  const relativeLuminance = (hex) => {
    const { r, g, b } = hexToRgb(hex);
    const channel = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };

  const contrastRatio = (a, b) => {
    const l1 = relativeLuminance(a);
    const l2 = relativeLuminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };

  const saturation = (hex) => {
    const { r, g, b } = hexToRgb(hex);
    const max = Math.max(r, g, b) / 255;
    const min = Math.min(r, g, b) / 255;
    return max === 0 ? 0 : (max - min) / max;
  };

  const wcagGrade = (ratio) => {
    if (ratio >= 7.0) return { label: "AAA", cls: "badge-ok", bar: "#34D399" };
    if (ratio >= 4.5) return { label: "AA", cls: "badge-ok", bar: "#2EC4B6" };
    if (ratio >= 3.0) return { label: "AA Large", cls: "badge-warn", bar: "#F4B942" };
    return { label: "FAIL", cls: "badge-fail", bar: "#F87171" };
  };

  const deriveSemanticTokens = (colors) => {
    const byLum = [...colors].sort((a, b) => relativeLuminance(a) - relativeLuminance(b));
    const darkSurface = relativeLuminance(colors[0]) < 0.35;
    const surface = darkSurface ? byLum[0] : byLum[byLum.length - 1];
    const surfaceAlt = darkSurface ? byLum[1] || surface : byLum[byLum.length - 2] || surface;
    const textPrimary = darkSurface ? byLum[byLum.length - 1] : byLum[0];

    const neutralMuted = [...colors]
      .filter((c) => c !== surface && c !== textPrimary && saturation(c) <= 0.32 && contrastRatio(c, surface) >= 4.5)
      .sort((a, b) => Math.abs(contrastRatio(a, surface) - 6.5) - Math.abs(contrastRatio(b, surface) - 6.5));
    const fallbackMuted = [...colors]
      .filter((c) => c !== surface && c !== textPrimary)
      .sort((a, b) => Math.abs(contrastRatio(a, surface) - 6.2) - Math.abs(contrastRatio(b, surface) - 6.2));
    const textMuted = neutralMuted[0] || fallbackMuted[0] || textPrimary;

    const vivid = [...colors]
      .filter((c) => saturation(c) >= 0.35 && contrastRatio(c, surface) >= 3.2)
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

  const renderExport = (tokens) => {
    if (exportFormat === "css") {
      return `:root {\n  --surface-bg: ${tokens.surface};\n  --surface-elevated: ${tokens.surfaceAlt};\n  --text-primary: ${tokens.textPrimary};\n  --text-muted: ${tokens.textMuted};\n  --accent-primary: ${tokens.accentPrimary};\n  --accent-secondary: ${tokens.accentSecondary};\n  --on-accent: ${tokens.onAccent};\n}`;
    }
    if (exportFormat === "tailwind") {
      return `// tailwind.config.js\nexport default {\n  theme: {\n    extend: {\n      colors: {\n        surface: { DEFAULT: "${tokens.surface}", alt: "${tokens.surfaceAlt}" },\n        ink: { DEFAULT: "${tokens.textPrimary}", muted: "${tokens.textMuted}" },\n        accent: { primary: "${tokens.accentPrimary}", secondary: "${tokens.accentSecondary}" }\n      }\n    }\n  }\n};`;
    }
    return JSON.stringify(
      {
        palette: {
          surface: { $type: "color", $value: tokens.surface },
          surfaceAlt: { $type: "color", $value: tokens.surfaceAlt },
          textPrimary: { $type: "color", $value: tokens.textPrimary },
          textMuted: { $type: "color", $value: tokens.textMuted },
          accentPrimary: { $type: "color", $value: tokens.accentPrimary },
          accentSecondary: { $type: "color", $value: tokens.accentSecondary }
        }
      },
      null,
      2
    );
  };

  const renderAll = () => {
    const strip = document.getElementById("swatch-strip");
    strip.innerHTML = currentPalette
      .map(
        (hex) =>
          `<div class="swatch-item"><div class="swatch-tile" style="background:${hex}" title="${hex}"></div><span class="swatch-hex">${hex.toUpperCase()}</span></div>`
      )
      .join("");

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
      { name: "CTA Text / Accent", fg: t.onAccent, bg: t.accentPrimary },
      { name: "Accent 2 / Surface", fg: t.accentSecondary, bg: t.surface }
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
        const g = wcagGrade(r);
        const pct = Math.min(100, Math.round((r / 12) * 100));
        return `<div class="contrast-row">
          <span class="pair-label"><span class="pair-dot" style="background:${p.fg}"></span>${p.name}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${g.bar}"></div></div>
          <span class="ratio-cell">${r.toFixed(1)}:1 <span class="badge ${g.cls}">${g.label}</span></span>
        </div>`;
      })
      .join("");

    document.getElementById("custom-hex").value = currentPalette.join(", ");
    document.getElementById("export-code").textContent = renderExport(t);
  };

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

  document.querySelectorAll("[data-vision]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-vision]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const stage = document.getElementById("sim-stage");
      stage.className = "sim-stage";
      if (btn.dataset.vision !== "normal") stage.classList.add(`vision-${btn.dataset.vision}`);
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
