/**
 * Pure utilities for custom optical preset categorization, tagging, filtering,
 * and Normal-to-Extreme optical intensity interpolation.
 */

export const DEFAULT_PRESET_CATEGORY = "General";

export interface CustomPresetRecord {
  label: string;
  category?: string;
  tags?: string[];
  vars: Record<string, string>;
  featureFlags?: Record<string, boolean>;
  surfaceBg?: string;
  surfaceBorder?: string;
  savedAt?: number;
}

export interface PresetFilterOptions {
  query?: string;
  category?: string;
  tags?: string[];
}

export function normalizePresetCategory(raw: unknown): string {
  if (typeof raw !== "string") return DEFAULT_PRESET_CATEGORY;
  const trimmed = raw.trim().replace(/\s+/g, " ").slice(0, 24);
  return trimmed || DEFAULT_PRESET_CATEGORY;
}

/**
 * Normalize a comma/space-separated tag string or array into unique,
 * lowercase hyphenated tag tokens (max 8 tags, max 20 chars each).
 */
export function parsePresetTags(raw: unknown): string[] {
  const parts: string[] = Array.isArray(raw)
    ? raw.filter((item): item is string => typeof item === "string")
    : typeof raw === "string"
      ? raw.split(/[,;\n]+/)
      : [];

  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of parts) {
    const cleaned = part
      .trim()
      .replace(/^#+/, "")
      .toLowerCase()
      .replace(/[^a-z0-9\s_-]/g, "")
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 20);

    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
    if (result.length >= 8) break;
  }

  return result;
}

export function collectPresetCategoryCounts(
  entries: Array<[string, CustomPresetRecord]>
): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const [, preset] of entries) {
    const cat = normalizePresetCategory(preset.category);
    counts.set(cat, (counts.get(cat) || 0) + 1);
  }
  return Array.from(counts.entries()).sort(([a], [b]) => a.localeCompare(b));
}

export function collectPresetTagCounts(
  entries: Array<[string, CustomPresetRecord]>
): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const [, preset] of entries) {
    const tags = parsePresetTags(preset.tags);
    for (const tag of tags) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return Array.from(counts.entries()).sort(([a, ca], [b, cb]) =>
    cb !== ca ? cb - ca : a.localeCompare(b)
  );
}

export function filterCustomPresetEntries<T extends CustomPresetRecord>(
  entries: Array<[string, T]>,
  options: PresetFilterOptions
): Array<[string, T]> {
  const category = options.category && options.category !== "All" ? options.category : "All";
  const requiredTags = parsePresetTags(options.tags || []);
  const query = (options.query || "").trim().toLowerCase();

  return entries.filter(([key, preset]) => {
    const cat = normalizePresetCategory(preset.category);
    if (category !== "All" && cat !== category) {
      return false;
    }

    const presetTags = parsePresetTags(preset.tags);
    if (requiredTags.length > 0) {
      const tagSet = new Set(presetTags);
      if (!requiredTags.every((t) => tagSet.has(t))) {
        return false;
      }
    }

    if (!query) return true;

    return (
      preset.label.toLowerCase().includes(query) ||
      cat.toLowerCase().includes(query) ||
      key.toLowerCase().includes(query) ||
      presetTags.some((tag) => tag.includes(query))
    );
  });
}

export interface OpticalIntensitySnapshot {
  vars: Record<string, string>;
  featureFlags: {
    refraction: boolean;
    aberration: boolean;
    specular: boolean;
    blur: boolean;
    colorGrade: boolean;
    grain: boolean;
    tilt: boolean;
    elasticity: boolean;
    hoverGlow: boolean;
    orb: boolean;
    ripple: boolean;
    shatter: boolean;
    glowPulse: boolean;
  };
  glowPulseIntensity: number;
  orbIntensity: number;
}

function clampNum(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function parseRgbComponents(color?: string): [number, number, number] {
  const fallback: [number, number, number] = [124, 140, 255];
  if (typeof color !== "string") return fallback;
  const trimmed = color.trim();
  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
  if (hexMatch) {
    const hex = hexMatch[1];
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
      ];
    }
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ];
  }
  const rgbMatch = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(trimmed);
  if (rgbMatch) {
    return [
      clampNum(Math.round(Number(rgbMatch[1])), 0, 255),
      clampNum(Math.round(Number(rgbMatch[2])), 0, 255),
      clampNum(Math.round(Number(rgbMatch[3])), 0, 255),
    ];
  }
  return fallback;
}

/**
 * Build a multi-stop luminous radial gradient for the cursor-following ambient orb
 * so it remains clearly visible behind glass surfaces and refracts through bevels.
 */
export function buildAmbientOrbBackground(
  color = "#7c8cff",
  intensity = 1
): string {
  const [r, g, b] = parseRgbComponents(color);
  const scale = clampNum(Number.isFinite(intensity) ? intensity : 1, 0.1, 2.5);
  const coreR = Math.min(255, Math.round(r + (255 - r) * 0.68));
  const coreG = Math.min(255, Math.round(g + (255 - g) * 0.68));
  const coreB = Math.min(255, Math.round(b + (255 - b) * 0.68));

  const coreA = Number(clampNum(0.68 * scale, 0.12, 0.96).toFixed(3));
  const midA = Number(clampNum(0.4 * scale, 0.08, 0.76).toFixed(3));
  const outerA = Number(clampNum(0.14 * scale, 0.02, 0.34).toFixed(3));

  return `radial-gradient(circle closest-side, rgba(${coreR}, ${coreG}, ${coreB}, ${coreA}) 0%, rgba(${r}, ${g}, ${b}, ${midA}) 32%, rgba(${r}, ${g}, ${b}, ${outerA}) 64%, transparent 100%)`;
}

function lerpNum(a: number, b: number, t: number, decimals = 2): string {
  const v = a + (b - a) * t;
  return Number(v.toFixed(decimals)).toString();
}

/**
 * Smoothly interpolate all glass optics, backdrop, and kinetic physics variables
 * along a 0..100 spectrum from "Normal Glass" (0) to "Maximum Extreme" (100).
 */
export function computeIntensityProfile(percent: number): OpticalIntensitySnapshot {
  const pct = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 50));
  const t = pct / 100;
  // Slightly ease-in above 50% so normal-to-vivid stays tasteful while 75-100% goes hyper-intense
  const warpT = t < 0.5 ? t * 0.85 : 0.425 + Math.pow((t - 0.5) * 2, 1.35) * 0.575;

  const vars: Record<string, string> = {
    "--lg-refractive-index": lerpNum(1.42, 2.95, warpT, 2),
    "--lg-glass-thickness": lerpNum(75, 275, warpT, 0),
    "--lg-bezel-width": lerpNum(24, 72, warpT, 0),
    "--lg-refraction-scale": lerpNum(0.85, 4.4, warpT, 2),
    "--lg-aberration": t <= 0.04 ? "0" : lerpNum(0.12, 3.0, warpT, 2),
    "--lg-specular-alpha": lerpNum(0.45, 1.3, warpT, 2),
    "--lg-dome-curvature": lerpNum(2.2, 4.4, warpT, 1),
    "--lg-corner-smoothing": lerpNum(2.6, 3.6, warpT, 1),
    "--lg-blur": t <= 0.08 ? "0" : lerpNum(2, 14, warpT, 1),
    "--lg-saturation": lerpNum(1.2, 3.8, warpT, 2),
    "--lg-brightness": lerpNum(0.95, 0.72, warpT, 2),
    "--lg-grain": t < 0.35 ? "0" : lerpNum(0.08, 0.48, (t - 0.35) / 0.65, 2),
    "--lg-max-tilt": lerpNum(5, 18, warpT, 1),
    "--lg-magnetic-pull": lerpNum(3, 16, warpT, 1),
    "--lg-elasticity": lerpNum(0.65, 2.4, warpT, 2),
    "--lg-hover-glow": lerpNum(0.55, 2.4, warpT, 2),
  };

  return {
    vars,
    featureFlags: {
      refraction: true,
      aberration: t > 0.04,
      specular: true,
      blur: t > 0.08,
      colorGrade: t > 0.05,
      grain: t >= 0.35,
      tilt: true,
      elasticity: true,
      hoverGlow: true,
      orb: t >= 0.15,
      ripple: true,
      shatter: false,
      glowPulse: t >= 0.7,
    },
    glowPulseIntensity: Number((0.75 + warpT * 0.7).toFixed(2)),
    orbIntensity: Number((0.55 + warpT * 1.3).toFixed(2)),
  };
}
