/**
 * Modular controllers for:
 * - Side-by-side Ultra / Eco / Fallback compare slider
 * - Sticky scroll-reactive Navbar & Floating Toolbar showcase
 * - Live LRU filter cache diagnostics readout
 * - Tailwind v4 / v3 live recipe switcher inside the Export Code dialog
 */
import {
  LiquidGlass,
  computeCausticLayerCss,
  computeCausticProjection,
  computeEcoRefractionProfile,
  computeFallbackLensStyle,
  DEFAULT_LIGHT_SOURCE,
  MathUtils,
  sharedFilterBuilder,
} from "../index.ts";
import {
  LIQUID_GLASS_RECIPES,
  buildTailwindV4RecipeCode,
  type TailwindRecipeId,
} from "../integrations/tailwind.ts";

export type CompareMode = "ultra" | "eco" | "fallback";

const COMPARE_MODE_META: Record<
  CompareMode,
  { label: string; kicker: string; desc: string; meta: string }
> = {
  ultra: {
    label: "Ultra SVG",
    kicker: "3-Channel Snell + Caustics",
    desc: "Full-resolution displacement map with RGB chromatic split and blurred transmitted caustics.",
    meta: "100% map · 3x disp · RGB split",
  },
  eco: {
    label: "Eco SVG",
    kicker: "Always-On Single-Pass",
    desc: "Bilinear-upscaled displacement map keeps image bending active while cutting GPU passes.",
    meta: "50% map · 1x disp · No grain",
  },
  fallback: {
    label: "Fallback Rim",
    kicker: "Firefox / Safari Lens Rim",
    desc: "Hollow magnified perimeter ring with Fresnel prism crescent where SVG url() filters are absent.",
    meta: "CSS lens-rim · Parallax · Prism",
  },
};

let compareInitialized = false;
let compareSvgHost: SVGSVGElement | null = null;

function buildCompareFilterSvg(id: string, isUltra: boolean, W: number, H: number): {
  svg: SVGSVGElement;
  filterId: string;
} {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText =
    "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;";

  const profile1D = MathUtils.calculateDisplacementMap1D(120, 32, 1.58, 128, 3.6);
  let maxDisp = 1;
  for (let i = 0; i < profile1D.length; i++) {
    const a = Math.abs(profile1D[i]);
    if (a > maxDisp) maxDisp = a;
  }
  const scale = isUltra ? 1 : 0.5;
  const bakeW = Math.max(48, Math.round(W * scale));
  const bakeH = Math.max(48, Math.round(H * scale));
  const dispData = MathUtils.calculateCardDisplacementMap2D(
    bakeW,
    bakeH,
    bakeW,
    bakeH,
    28 * scale,
    32 * scale,
    maxDisp,
    profile1D,
    2.6
  );
  const specData = MathUtils.calculateCardSpecularHighlight(
    bakeW,
    bakeH,
    28 * scale,
    2.6,
    true
  );

  const c1 = document.createElement("canvas");
  c1.width = bakeW;
  c1.height = bakeH;
  c1.getContext("2d")?.putImageData(dispData, 0, 0);
  const dispUrl = c1.toDataURL("image/png");

  const c2 = document.createElement("canvas");
  c2.width = bakeW;
  c2.height = bakeH;
  c2.getContext("2d")?.putImageData(specData, 0, 0);
  const specUrl = c2.toDataURL("image/png");

  const ecoProf = computeEcoRefractionProfile(isUltra ? "ultra" : "eco");
  const dispScale = Math.min(44, maxDisp * 1.45 * ecoProf.refractionMultiplier);

  const stage = isUltra
    ? `
      <feColorMatrix in="bright" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="r_ch"/>
      <feColorMatrix in="bright" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="g_ch"/>
      <feColorMatrix in="bright" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b_ch"/>
      <feDisplacementMap in="r_ch" in2="disp_map" scale="${(dispScale * 1.16).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="r_d"/>
      <feDisplacementMap in="g_ch" in2="disp_map" scale="${dispScale.toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="g_d"/>
      <feDisplacementMap in="b_ch" in2="disp_map" scale="${(dispScale * 0.84).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="b_d"/>
      <feBlend in="r_d" in2="g_d" mode="screen" result="rg"/>
      <feBlend in="b_d" in2="rg" mode="screen" result="displaced"/>`
    : `<feDisplacementMap in="bright" in2="disp_map" scale="${dispScale.toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="displaced"/>`;

  svg.innerHTML = `<defs>
    <filter id="${id}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceGraphic" stdDeviation="${isUltra ? 3 : 4}" edgeMode="duplicate" result="blurred"/>
      <feColorMatrix in="blurred" type="saturate" values="1.55" result="sat"/>
      <feComponentTransfer in="sat" result="bright">
        <feFuncR type="linear" slope="1.02"/>
        <feFuncG type="linear" slope="1.02"/>
        <feFuncB type="linear" slope="1.02"/>
      </feComponentTransfer>
      <feImage href="${dispUrl}" x="0" y="0" width="${W}" height="${H}" result="disp_map" preserveAspectRatio="none"/>
      ${stage}
      <feImage href="${specUrl}" x="0" y="0" width="${W}" height="${H}" result="spec" preserveAspectRatio="none"/>
      <feColorMatrix in="spec" type="matrix" values="0.2 0 -0.9 0 0 0.2 0 -0.9 0 0 0.2 0 -0.9 0 0 0 0 0 0.65 0" result="spec_lit"/>
      <feBlend in="spec_lit" in2="displaced" mode="screen"/>
    </filter>
  </defs>`;
  return { svg, filterId: id };
}

function applyCompareCardMode(
  cardEl: HTMLElement,
  mode: CompareMode,
  filterIds: { ultra: string; eco: string }
): void {
  const meta = COMPARE_MODE_META[mode];
  cardEl.dataset.compareMode = mode;

  const kicker = cardEl.querySelector<HTMLElement>(".compare-card-kicker");
  const title = cardEl.querySelector<HTMLElement>(".compare-card-title");
  const desc = cardEl.querySelector<HTMLElement>(".compare-card-desc");
  const metaEl = cardEl.querySelector<HTMLElement>(".compare-card-meta");
  if (kicker) kicker.textContent = "OPTICAL SPECIMEN · IOR 1.58";
  if (title) title.textContent = "Snell Refraction";
  if (desc) desc.textContent = "Drag the divider left or right to compare live edge bending, chromatic split, caustics, and rim highlights.";
  if (metaEl) metaEl.textContent = "Live split · 24px bevel · Caustics on";

  cardEl.querySelectorAll(".lg-fallback-lens, .lg-fallback-prism, .lg-caustic-layer").forEach((n) => n.remove());

  const caustic = document.createElement("div");
  caustic.className = "lg-caustic-layer";
  caustic.setAttribute("aria-hidden", "true");
  const proj = computeCausticProjection({
    elementCenterX: 220,
    elementCenterY: 110,
    width: 440,
    height: 220,
    refractiveIndex: 1.58,
    glassThickness: 120,
    aberration: mode === "ultra" ? 0.85 : 0,
    causticIntensity: 0.9,
    tiltXDeg: 0,
    tiltYDeg: 0,
    light: { ...DEFAULT_LIGHT_SOURCE, angleDeg: -52 },
  });
  const cCss = computeCausticLayerCss(proj, { eco: mode !== "ultra" });
  caustic.style.cssText = `position:absolute;inset:-6%;border-radius:inherit;pointer-events:none;z-index:1;mix-blend-mode:screen;opacity:${cCss.opacity};transform:${cCss.transform};background:${cCss.background};filter:${cCss.filter};`;
  cardEl.insertBefore(caustic, cardEl.firstChild);

  if (mode === "fallback") {
    const lensStyle = computeFallbackLensStyle({
      blur: 6,
      saturation: 1.55,
      brightness: 1.02,
      refractiveIndex: 1.58,
      refractionScale: 1.65,
      bezelWidth: 28,
      specularAlpha: 0.8,
      aberration: 0.75,
      aimX: -0.25,
      aimY: -0.4,
    });
    cardEl.style.backdropFilter = lensStyle.baseBackdropFilter;
    cardEl.style.setProperty("-webkit-backdrop-filter", lensStyle.baseBackdropFilter);

    const lens = document.createElement("div");
    lens.className = "lg-fallback-lens";
    lens.setAttribute("aria-hidden", "true");
    lens.style.cssText = `position:absolute;inset:-2px;border-radius:inherit;pointer-events:none;z-index:0;box-sizing:border-box;border:${lensStyle.ringBorderWidthPx}px solid transparent;-webkit-mask:linear-gradient(#000 0 0) border-box,linear-gradient(#000 0 0) padding-box;-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) border-box,linear-gradient(#000 0 0) padding-box;mask-composite:exclude;backdrop-filter:${lensStyle.rimBackdropFilter};-webkit-backdrop-filter:${lensStyle.rimBackdropFilter};transform:translate3d(${lensStyle.parallaxX}px,${lensStyle.parallaxY}px,0) scale(${lensStyle.rimScale});`;
    cardEl.insertBefore(lens, cardEl.firstChild);

    const prism = document.createElement("div");
    prism.className = "lg-fallback-prism";
    prism.setAttribute("aria-hidden", "true");
    prism.style.cssText = `position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:2;mix-blend-mode:screen;background:${lensStyle.prismGradient};box-shadow:${lensStyle.rimBoxShadow};`;
    cardEl.appendChild(prism);
  } else {
    const id = mode === "ultra" ? filterIds.ultra : filterIds.eco;
    const bf = `url(#${id})`;
    cardEl.style.backdropFilter = bf;
    cardEl.style.setProperty("-webkit-backdrop-filter", bf);
  }
}

export function initCompareShowcase(): void {
  const viewport = document.getElementById("compare-viewport");
  const handle = document.getElementById("compare-handle");
  const leftCard = document.getElementById("compare-card-left");
  const rightCard = document.getElementById("compare-card-right");
  const leftSelect = document.getElementById("compare-mode-left") as HTMLSelectElement | null;
  const rightSelect = document.getElementById("compare-mode-right") as HTMLSelectElement | null;
  const leftBadge = document.getElementById("compare-label-left");
  const rightBadge = document.getElementById("compare-label-right");
  const splitReadout = document.getElementById("compare-split-readout");
  const cacheStatsEl = document.getElementById("compare-cache-stats");

  if (!viewport || !handle || !leftCard || !rightCard) return;

  const updateCacheStats = () => {
    if (!cacheStatsEl) return;
    const st = sharedFilterBuilder.getDetailedCacheStats();
    cacheStatsEl.textContent = `${st.size}/${st.maxEntries} · ${st.activeRefs} live · ${st.hits} hit · ${st.evictions} ev`;
  };

  if (compareInitialized) {
    updateCacheStats();
    return;
  }
  compareInitialized = true;

  if (!compareSvgHost) {
    const host = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    host.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;";
    const ultraDef = buildCompareFilterSvg("lq-compare-ultra", true, 440, 220);
    const ecoDef = buildCompareFilterSvg("lq-compare-eco", false, 440, 220);
    host.appendChild(ultraDef.svg.querySelector("defs")!);
    host.appendChild(ecoDef.svg.querySelector("defs")!);
    document.body.appendChild(host);
    compareSvgHost = host;
  }

  const filterIds = { ultra: "lq-compare-ultra", eco: "lq-compare-eco" };

  let splitPct = 50;
  const setSplit = (pct: number) => {
    splitPct = Math.max(4, Math.min(96, Math.round(pct)));
    viewport.style.setProperty("--compare-split", `${splitPct}%`);
    handle.setAttribute("aria-valuenow", String(splitPct));
    if (splitReadout) {
      splitReadout.textContent = `${splitPct}% / ${100 - splitPct}%`;
    }
  };

  const syncModes = () => {
    const lm = (leftSelect?.value || "ultra") as CompareMode;
    const rm = (rightSelect?.value || "eco") as CompareMode;
    applyCompareCardMode(leftCard, lm, filterIds);
    applyCompareCardMode(rightCard, rm, filterIds);
    if (leftBadge) leftBadge.textContent = `${COMPARE_MODE_META[lm].label} · ${COMPARE_MODE_META[lm].meta}`;
    if (rightBadge) rightBadge.textContent = `${COMPARE_MODE_META[rm].label} · ${COMPARE_MODE_META[rm].meta}`;
    const pairs: Array<[string, CompareMode, CompareMode]> = [
      ["compare-quick-ultra-eco", "ultra", "eco"],
      ["compare-quick-ultra-fallback", "ultra", "fallback"],
      ["compare-quick-eco-fallback", "eco", "fallback"],
    ];
    for (const [id, l, r] of pairs) {
      const btn = document.getElementById(id);
      if (!btn) continue;
      const isActive = lm === l && rm === r;
      btn.classList.toggle("a11y-tune-btn", isActive);
      btn.classList.toggle("a11y-reset-btn", !isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    }
    updateCacheStats();
  };

  leftSelect?.addEventListener("change", syncModes);
  rightSelect?.addEventListener("change", syncModes);

  document.getElementById("compare-quick-ultra-eco")?.addEventListener("click", () => {
    if (leftSelect) leftSelect.value = "ultra";
    if (rightSelect) rightSelect.value = "eco";
    syncModes();
  });
  document.getElementById("compare-quick-ultra-fallback")?.addEventListener("click", () => {
    if (leftSelect) leftSelect.value = "ultra";
    if (rightSelect) rightSelect.value = "fallback";
    syncModes();
  });
  document.getElementById("compare-quick-eco-fallback")?.addEventListener("click", () => {
    if (leftSelect) leftSelect.value = "eco";
    if (rightSelect) rightSelect.value = "fallback";
    syncModes();
  });
  document.getElementById("compare-refresh-stats")?.addEventListener("click", updateCacheStats);

  let dragging = false;
  const updateFromClientX = (clientX: number) => {
    const rect = viewport.getBoundingClientRect();
    if (rect.width <= 0) return;
    setSplit(((clientX - rect.left) / rect.width) * 100);
  };

  viewport.addEventListener("pointerdown", (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest("select, button.compare-mode-btn")) return;
    dragging = true;
    viewport.setPointerCapture?.(e.pointerId);
    updateFromClientX(e.clientX);
  });
  viewport.addEventListener("pointermove", (e: PointerEvent) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  });
  const endDrag = () => {
    dragging = false;
  };
  viewport.addEventListener("pointerup", endDrag);
  viewport.addEventListener("pointercancel", endDrag);

  handle.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSplit(splitPct - (e.shiftKey ? 10 : 4));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setSplit(splitPct + (e.shiftKey ? 10 : 4));
    } else if (e.key === "Home") {
      e.preventDefault();
      setSplit(10);
    } else if (e.key === "End") {
      e.preventDefault();
      setSplit(90);
    }
  });

  setSplit(50);
  syncModes();
}

let chromeInitialized = false;
let navbarInstance: ReturnType<typeof LiquidGlass.createNavbar> | null = null;
let toolbarInstance: ReturnType<typeof LiquidGlass.createToolbar> | null = null;

export function initChromeShowcase(onLog?: (msg: string, level?: string) => void): void {
  if (chromeInitialized) {
    navbarInstance?.applyScrollState();
    return;
  }
  const scrollViewport = document.getElementById("chrome-scroll-viewport");
  const navMount = document.getElementById("chrome-navbar-mount");
  const toolbarMount = document.getElementById("chrome-toolbar-mount");
  const statusEl = document.getElementById("chrome-status-line");

  if (!scrollViewport || !navMount || !toolbarMount) return;
  chromeInitialized = true;

  navbarInstance = LiquidGlass.createNavbar(navMount, {
    brand: "Liquid Glass",
    ctaLabel: "Export",
    scrollTarget: scrollViewport,
    collapseDistance: 140,
    baseHeight: 60,
    compactHeight: 48,
    scrolledBlur: 18,
    scrolledTintAlpha: 0.44,
    sticky: false,
    backdrop: {
      blur: 10,
      saturation: 1.55,
      brightness: 1.0,
      grain: 0,
    },
    links: [
      { id: "optics", label: "Optics" },
      { id: "caustics", label: "Caustics" },
      { id: "cache", label: "Cache" },
      { id: "recipes", label: "Recipes" },
    ],
    onNavigate: (id) => {
      if (statusEl) statusEl.textContent = `Navbar → ${id}`;
      onLog?.(`navbar navigate → ${id}`, "commit");
    },
    onCtaClick: () => {
      if (statusEl) statusEl.textContent = "Navbar CTA clicked";
      document.getElementById("btn-code")?.click();
    },
  });

  toolbarInstance = LiquidGlass.createToolbar(toolbarMount, {
    activeId: "lens",
    compact: false,
    position: "floating",
    backdrop: {
      blur: 16,
      saturation: 1.55,
      brightness: 0.96,
      grain: 0,
    },
    items: [
      { id: "select", label: "Select", iconClass: "fa-solid fa-arrow-pointer" },
      { id: "lens", label: "Lens", iconClass: "fa-solid fa-magnifying-glass" },
      { id: "caustics", label: "Caustics", iconClass: "fa-solid fa-sun" },
      { id: "export", label: "Share", iconClass: "fa-solid fa-share-nodes", dividerBefore: true },
    ],
    onAction: (id) => {
      if (statusEl) statusEl.textContent = `Toolbar action → ${id}`;
      onLog?.(`toolbar action → ${id}`, "commit");
    },
  });

  const compactToggle = document.getElementById("chrome-compact-toggle");
  const toggleCompact = () => {
    if (!compactToggle) return;
    const isOn = compactToggle.classList.toggle("on");
    compactToggle.setAttribute("aria-checked", String(isOn));
    toolbarInstance?.updateOptions({ compact: isOn });
    if (statusEl) statusEl.textContent = isOn ? "Toolbar: Compact icons" : "Toolbar: Labels + icons";
  };
  compactToggle?.addEventListener("click", toggleCompact);
  compactToggle?.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleCompact();
    }
  });

  const wireChromeSlider = (
    id: string,
    onValue: (v: number) => void,
    fmt: (v: number) => string = (v) => String(v)
  ) => {
    const wrap = document.getElementById(id);
    const input = wrap?.querySelector<HTMLInputElement>('input[type="range"]');
    if (!wrap || !input) return;
    const handle = () => {
      const v = Number(input.value);
      if (!Number.isFinite(v)) return;
      const valEl = wrap.querySelector<HTMLElement>(".ctrl-val");
      if (valEl) valEl.textContent = fmt(v);
      const numEl = wrap.querySelector<HTMLInputElement>(".ctrl-num");
      if (numEl && document.activeElement !== numEl) numEl.value = fmt(v);
      onValue(v);
    };
    input.addEventListener("input", handle);
    input.addEventListener("change", handle);
  };

  wireChromeSlider("chrome-collapse-dist", (v) => {
    navbarInstance?.updateOptions({ collapseDistance: v });
  }, (v) => String(Math.round(v)));

  wireChromeSlider("chrome-base-blur", (v) => {
    navbarInstance?.updateOptions({ backdrop: { blur: v } });
  }, (v) => String(Math.round(v)));

  wireChromeSlider("chrome-scrolled-blur", (v) => {
    navbarInstance?.updateOptions({ scrolledBlur: v });
  }, (v) => String(Math.round(v)));

  wireChromeSlider("chrome-scrolled-tint", (v) => {
    navbarInstance?.updateOptions({ scrolledTintAlpha: v });
  }, (v) => v.toFixed(2));

  wireChromeSlider("chrome-toolbar-blur", (v) => {
    toolbarInstance?.updateOptions({ backdrop: { blur: v } });
  }, (v) => String(Math.round(v)));

  wireChromeSlider("chrome-caustics", (v) => {
    navbarInstance?.updateOptions({ caustics: v });
    toolbarInstance?.updateOptions({ caustics: v });
  }, (v) => v.toFixed(2));

  const scrollDemoBtn = document.getElementById("chrome-scroll-toggle");
  scrollDemoBtn?.addEventListener("click", () => {
    const next = scrollViewport.scrollTop > 40 ? 0 : 220;
    scrollViewport.scrollTo({ top: next, behavior: "smooth" });
    setTimeout(() => navbarInstance?.applyScrollState(next), 320);
  });
}

export interface TailwindRecipeState {
  mode: "v4" | "v3";
  recipeId: TailwindRecipeId;
}

const twState: TailwindRecipeState = {
  mode: "v4",
  recipeId: "hero-card",
};

export function getTailwindRecipeCode(tokens: {
  refractiveIndex?: string | number;
  blur?: string | number;
  saturation?: string | number;
  specularAlpha?: string | number;
  aberration?: string | number;
  caustics?: string | number;
  accentColor?: string;
}): string {
  if (twState.mode === "v4") {
    return buildTailwindV4RecipeCode(twState.recipeId, tokens);
  }
  const recipe =
    LIQUID_GLASS_RECIPES.find((r) => r.id === twState.recipeId) ??
    LIQUID_GLASS_RECIPES[0];
  return `/* tailwind.config.js — Tailwind v3 Plugin */
import liquidGlassTailwindPlugin from '@kennejunior/liquidglass/tailwind';
export default {
  plugins: [liquidGlassTailwindPlugin],
};

/* styles.css */
@import '@kennejunior/liquidglass/styles.css';

:root {
  --lg-refractive-index: ${tokens.refractiveIndex ?? 1.52};
  --lg-blur: ${tokens.blur ?? 8};
  --lg-saturation: ${tokens.saturation ?? 1.45};
  --lg-specular-alpha: ${tokens.specularAlpha ?? 0.72};
  --lg-aberration: ${tokens.aberration ?? 0.45};
  --lg-accent-color: ${tokens.accentColor ?? "#818cf8"};
}

<!-- Recipe: ${recipe.label} -->
${recipe.markup}`;
}

export function initTailwindRecipeBar(onChange: () => void): void {
  const bar = document.getElementById("tw-recipe-bar");
  const modeRow = document.getElementById("tw-mode-row");
  const recipeRow = document.getElementById("tw-recipe-row");
  const preview = document.getElementById("tw-recipe-preview");
  if (!bar || !modeRow || !recipeRow) return;

  const renderPreview = () => {
    const r =
      LIQUID_GLASS_RECIPES.find((x) => x.id === twState.recipeId) ??
      LIQUID_GLASS_RECIPES[0];
    if (preview) {
      preview.innerHTML = `<div><strong>${r.label}</strong><div style="opacity:.78;margin-top:2px">${r.description}</div></div><span style="font:600 10.5px/1 'JetBrains Mono',monospace;opacity:.85">${twState.mode === "v4" ? "@theme / @utility" : "v3 plugin"}</span>`;
    }
  };

  modeRow.querySelectorAll<HTMLButtonElement>("[data-tw-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = btn.dataset.twMode === "v3" ? "v3" : "v4";
      twState.mode = m;
      modeRow.querySelectorAll("[data-tw-mode]").forEach((b) => b.classList.toggle("active", b === btn));
      renderPreview();
      onChange();
    });
  });

  recipeRow.innerHTML = "";
  LIQUID_GLASS_RECIPES.forEach((recipe) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `tw-recipe-chip${recipe.id === twState.recipeId ? " active" : ""}`;
    btn.dataset.recipeId = recipe.id;
    btn.textContent = recipe.label;
    btn.addEventListener("click", () => {
      twState.recipeId = recipe.id;
      recipeRow.querySelectorAll(".tw-recipe-chip").forEach((b) => b.classList.toggle("active", b === btn));
      renderPreview();
      onChange();
    });
    recipeRow.appendChild(btn);
  });

  renderPreview();
}

export function setTailwindRecipeBarVisible(visible: boolean): void {
  document.getElementById("tw-recipe-bar")?.classList.toggle("is-visible", visible);
}
