/**
 * Pure state machine and optical formatting helpers for comparing
 * 2 to 4 optical style presets simultaneously on the live stage.
 */

export type CompareLensShape = "card" | "pill" | "circle";

export interface PresetCompareState {
  isOpen: boolean;
  keys: string[];
  shape: CompareLensShape;
}

export const MIN_COMPARE_PRESETS = 2;
export const MAX_COMPARE_PRESETS = 4;

export const DEFAULT_COMPARE_FALLBACK_KEYS = [
  "default",
  "diamond",
  "glacier",
  "ocean",
  "amber",
  "obsidian",
  "aurora",
  "ruby",
] as const;

export const TRACKED_OPTICAL_CSS_VARS = [
  "--lg-refractive-index",
  "--lg-glass-thickness",
  "--lg-bezel-width",
  "--lg-refraction-scale",
  "--lg-aberration",
  "--lg-specular-alpha",
  "--lg-corner-smoothing",
  "--lg-dome-curvature",
  "--lg-blur",
  "--lg-saturation",
  "--lg-brightness",
  "--lg-grain",
] as const;

export interface PresetLike {
  label: string;
  vars?: Record<string, string>;
  surfaceBg?: string;
  surfaceBorder?: string;
}

export function normalizeCompareShape(raw: unknown): CompareLensShape {
  if (raw === "pill" || raw === "circle" || raw === "card") {
    return raw;
  }
  return "card";
}

function pickFallbackKey(
  availableKeys: string[],
  exclude: Set<string>,
  preferredOrder: readonly string[] = DEFAULT_COMPARE_FALLBACK_KEYS
): string | null {
  for (const candidate of preferredOrder) {
    if (availableKeys.includes(candidate) && !exclude.has(candidate)) {
      return candidate;
    }
  }
  for (const candidate of availableKeys) {
    if (!exclude.has(candidate)) {
      return candidate;
    }
  }
  return availableKeys[0] ?? null;
}

/**
 * Create a valid 2–4 slot comparison state using the supplied seed keys
 * (or contrasting defaults if fewer than 2 unique valid keys are given).
 */
export function createPresetCompareState(
  initialKeys: string[] = [],
  availableKeys: string[] = [...DEFAULT_COMPARE_FALLBACK_KEYS],
  shape: CompareLensShape = "card"
): PresetCompareState {
  const validSet = new Set(availableKeys);
  const picked: string[] = [];
  const used = new Set<string>();

  for (const rawKey of initialKeys) {
    if (!rawKey || rawKey === "custom") continue;
    if (validSet.size > 0 && !validSet.has(rawKey)) continue;
    if (used.has(rawKey)) continue;
    used.add(rawKey);
    picked.push(rawKey);
    if (picked.length >= MAX_COMPARE_PRESETS) break;
  }

  const targetInitialCount = Math.max(
    MIN_COMPARE_PRESETS,
    Math.min(MAX_COMPARE_PRESETS, Math.max(3, picked.length))
  );

  while (picked.length < targetInitialCount) {
    const next = pickFallbackKey(availableKeys, used);
    if (!next || used.has(next)) {
      if (picked.length < MIN_COMPARE_PRESETS && availableKeys.length > 0) {
        picked.push(availableKeys[0]);
      } else {
        break;
      }
    } else {
      used.add(next);
      picked.push(next);
    }
  }

  return {
    isOpen: false,
    keys: picked.slice(0, MAX_COMPARE_PRESETS),
    shape: normalizeCompareShape(shape),
  };
}

/**
 * Return a contrasting trio anchored on `currentKey` for quick comparison.
 */
export function buildDefaultCompareKeys(
  currentKey: string | null | undefined,
  availableKeys: string[] = [...DEFAULT_COMPARE_FALLBACK_KEYS]
): string[] {
  const seed: string[] = [];
  if (currentKey && currentKey !== "custom" && availableKeys.includes(currentKey)) {
    seed.push(currentKey);
  }
  const preferred =
    currentKey === "diamond"
      ? ["glacier", "ocean", "amber", "obsidian"]
      : currentKey === "glacier"
        ? ["diamond", "obsidian", "aurora", "ruby"]
        : ["diamond", "glacier", "obsidian", "ocean", "amber"];

  const used = new Set(seed);
  for (const k of preferred) {
    if (seed.length >= 3) break;
    if (availableKeys.includes(k) && !used.has(k)) {
      used.add(k);
      seed.push(k);
    }
  }
  return createPresetCompareState(seed, availableKeys).keys;
}

export function addComparePreset(
  state: PresetCompareState,
  availableKeys: string[],
  preferredKey?: string
): { state: PresetCompareState; changed: boolean; addedKey: string | null } {
  if (state.keys.length >= MAX_COMPARE_PRESETS) {
    return { state, changed: false, addedKey: null };
  }
  const used = new Set(state.keys);
  let nextKey: string | null = null;
  if (preferredKey && preferredKey !== "custom" && availableKeys.includes(preferredKey) && !used.has(preferredKey)) {
    nextKey = preferredKey;
  } else {
    nextKey = pickFallbackKey(availableKeys, used);
  }
  if (!nextKey) {
    return { state, changed: false, addedKey: null };
  }
  return {
    state: {
      ...state,
      keys: [...state.keys, nextKey],
    },
    changed: true,
    addedKey: nextKey,
  };
}

export function removeComparePresetAt(
  state: PresetCompareState,
  index: number
): { state: PresetCompareState; changed: boolean } {
  if (state.keys.length <= MIN_COMPARE_PRESETS) {
    return { state, changed: false };
  }
  if (!Number.isInteger(index) || index < 0 || index >= state.keys.length) {
    return { state, changed: false };
  }
  return {
    state: {
      ...state,
      keys: state.keys.filter((_, i) => i !== index),
    },
    changed: true,
  };
}

export function setComparePresetAt(
  state: PresetCompareState,
  index: number,
  nextKey: string
): { state: PresetCompareState; changed: boolean } {
  if (!nextKey || !Number.isInteger(index) || index < 0 || index >= state.keys.length) {
    return { state, changed: false };
  }
  if (state.keys[index] === nextKey) {
    return { state, changed: false };
  }
  const nextKeys = state.keys.slice();
  nextKeys[index] = nextKey;
  return {
    state: {
      ...state,
      keys: nextKeys,
    },
    changed: true,
  };
}

export function setCompareShape(
  state: PresetCompareState,
  shape: unknown
): { state: PresetCompareState; changed: boolean } {
  const normalized = normalizeCompareShape(shape);
  if (normalized === state.shape) {
    return { state, changed: false };
  }
  return {
    state: {
      ...state,
      shape: normalized,
    },
    changed: true,
  };
}

/**
 * Resolve grid column count for desktop compare tray.
 */
export function computeCompareGridColumns(count: number): number {
  const clamped = Math.max(MIN_COMPARE_PRESETS, Math.min(MAX_COMPARE_PRESETS, Math.round(count)));
  return clamped;
}

/**
 * Build a self-contained CSS variable map for rendering one preset tile
 * completely independent of `:root` optical variables.
 */
export function buildPresetCssVarsMap(preset: PresetLike | null | undefined): Record<string, string> {
  const src = preset?.vars || {};
  const defaults: Record<string, string> = {
    "--lg-refractive-index": "1.9",
    "--lg-glass-thickness": "120",
    "--lg-bezel-width": "40",
    "--lg-refraction-scale": "1.6",
    "--lg-aberration": "0.8",
    "--lg-specular-alpha": "0.75",
    "--lg-corner-smoothing": "2.8",
    "--lg-dome-curvature": "2.5",
    "--lg-blur": "0",
    "--lg-saturation": "2.0",
    "--lg-brightness": "1.0",
    "--lg-grain": "0",
  };
  const out: Record<string, string> = {};
  for (const key of TRACKED_OPTICAL_CSS_VARS) {
    const raw = src[key];
    out[key] = raw !== undefined && String(raw).trim() !== "" ? String(raw) : defaults[key];
  }
  out["--lg-surface-bg"] = preset?.surfaceBg || "rgba(255, 255, 255, 0.04)";
  out["--lg-surface-border"] = preset?.surfaceBorder || "rgba(255, 255, 255, 0.16)";
  return out;
}

/**
 * Build numeric options object matching `LiquidGlass.initCard/Pill/Circle`.
 */
export function buildPresetSurfaceOptions(preset: PresetLike | null | undefined) {
  const vars = buildPresetCssVarsMap(preset);
  const num = (key: string, fallback: number): number => {
    const v = parseFloat(vars[key]);
    return Number.isFinite(v) ? v : fallback;
  };
  return {
    refractiveIndex: num("--lg-refractive-index", 1.9),
    glassThickness: num("--lg-glass-thickness", 120),
    bezelWidth: num("--lg-bezel-width", 40),
    refractionScale: num("--lg-refraction-scale", 1.6),
    aberration: num("--lg-aberration", 0.8),
    specularAlpha: num("--lg-specular-alpha", 0.75),
    cornerSmoothing: num("--lg-corner-smoothing", 2.8),
    domeCurvature: num("--lg-dome-curvature", 2.5),
    maxTilt: 6,
    tiltStiffness: 160,
    tiltDamping: 26,
    magneticPull: 0,
    elasticity: 0.7,
    hoverGlow: 0.85,
    enableOrb: false,
    backdrop: {
      blur: num("--lg-blur", 0),
      saturation: num("--lg-saturation", 2.0),
      brightness: num("--lg-brightness", 1.0),
      grain: num("--lg-grain", 0),
    },
  };
}

/**
 * Format compact unboxed optical specs for a compare tile footer.
 */
export function formatOpticalSpecSummary(preset: PresetLike | null | undefined): string {
  const vars = buildPresetCssVarsMap(preset);
  const ior = parseFloat(vars["--lg-refractive-index"]).toFixed(2);
  const blurVal = parseFloat(vars["--lg-blur"]);
  const blur = Number.isInteger(blurVal) ? `${blurVal}` : blurVal.toFixed(1);
  const disp = parseFloat(vars["--lg-aberration"]).toFixed(2);
  return `IOR ${ior} · Blur ${blur} · Disp ${disp}`;
}
