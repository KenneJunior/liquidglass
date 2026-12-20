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
  };
}

export const PRESET_SHARE_SCHEMA = "lg-p1";
export const PRESET_SHARE_PARAM = "preset";

export interface SharedPresetPayload {
  v: 1;
  label: string;
  category: string;
  tags: string[];
  vars: Record<string, string>;
  featureFlags?: Record<string, boolean>;
  surfaceBg?: string;
  surfaceBorder?: string;
}

const BASE64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64Url(bytes: Uint8Array): string {
  if (typeof btoa === "function") {
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (a << 16) | (b << 8) | c;
    out += BASE64_ALPHABET[(triplet >> 18) & 63];
    out += BASE64_ALPHABET[(triplet >> 12) & 63];
    if (i + 1 < bytes.length) out += BASE64_ALPHABET[(triplet >> 6) & 63];
    if (i + 2 < bytes.length) out += BASE64_ALPHABET[triplet & 63];
  }
  return out.replace(/\+/g, "-").replace(/\//g, "_");
}

function base64UrlToBytes(token: string): Uint8Array | null {
  if (!token || !/^[A-Za-z0-9\-_]+$/.test(token)) return null;
  const padded = token.replace(/-/g, "+").replace(/_/g, "/");
  const rem = padded.length % 4;
  if (rem === 1) return null;
  const base64 = rem === 0 ? padded : padded + "=".repeat(4 - rem);
  try {
    if (typeof atob === "function") {
      const binary = atob(base64);
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        out[i] = binary.charCodeAt(i);
      }
      return out;
    }
    const clean = base64.replace(/=+$/g, "");
    const byteLen = Math.floor((clean.length * 3) / 4);
    const out = new Uint8Array(byteLen);
    let pos = 0;
    for (let i = 0; i < clean.length; i += 4) {
      const c1 = BASE64_ALPHABET.indexOf(clean[i]);
      const c2 = BASE64_ALPHABET.indexOf(clean[i + 1]);
      const c3 = i + 2 < clean.length ? BASE64_ALPHABET.indexOf(clean[i + 2]) : -1;
      const c4 = i + 3 < clean.length ? BASE64_ALPHABET.indexOf(clean[i + 3]) : -1;
      if (c1 < 0 || c2 < 0) return null;
      const triplet = (c1 << 18) | (c2 << 12) | ((c3 < 0 ? 0 : c3) << 6) | (c4 < 0 ? 0 : c4);
      if (pos < byteLen) out[pos++] = (triplet >> 16) & 255;
      if (c3 >= 0 && pos < byteLen) out[pos++] = (triplet >> 8) & 255;
      if (c4 >= 0 && pos < byteLen) out[pos++] = triplet & 255;
    }
    return out;
  } catch {
    return null;
  }
}

function sanitizeSafeCssColor(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim().slice(0, 96);
  if (!trimmed) return undefined;
  // Disallow semicolons, braces, URLs, or expression injections
  if (/[;{}<>\\]|url\(|expression\(/i.test(trimmed)) return undefined;
  return trimmed;
}

/**
 * Encode a custom optical preset into a compact, URL-safe Base64url token
 * that supports Unicode names, categories, tags, CSS vars, and feature flags.
 */
export function encodePresetSharePayload(preset: CustomPresetRecord): string {
  const cleanVars: Record<string, string> = {};
  for (const [key, val] of Object.entries(preset.vars || {})) {
    if (!key.startsWith("--lg-")) continue;
    const num = Number(val);
    if (Number.isFinite(num)) {
      cleanVars[key] = Number(num.toFixed(4)).toString();
    }
  }

  const cleanFlags: Record<string, boolean> = {};
  if (preset.featureFlags && typeof preset.featureFlags === "object") {
    for (const [key, val] of Object.entries(preset.featureFlags)) {
      if (typeof val === "boolean" && /^[a-zA-Z0-9_]{1,28}$/.test(key)) {
        cleanFlags[key] = val;
      }
    }
  }

  const payload: SharedPresetPayload = {
    v: 1,
    label: (typeof preset.label === "string" ? preset.label : "Shared Glass")
      .trim()
      .slice(0, 32) || "Shared Glass",
    category: normalizePresetCategory(preset.category),
    tags: parsePresetTags(preset.tags),
    vars: cleanVars,
    ...(Object.keys(cleanFlags).length > 0 ? { featureFlags: cleanFlags } : {}),
  };

  const bg = sanitizeSafeCssColor(preset.surfaceBg);
  const border = sanitizeSafeCssColor(preset.surfaceBorder);
  if (bg) payload.surfaceBg = bg;
  if (border) payload.surfaceBorder = border;

  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return `${PRESET_SHARE_SCHEMA}.${bytesToBase64Url(bytes)}`;
}

/**
 * Decode and strictly validate a shared preset token (or full URL containing one).
 * Returns `null` for malformed, tampered, or empty inputs.
 */
export function decodePresetSharePayload(
  rawInput: unknown
): CustomPresetRecord | null {
  if (typeof rawInput !== "string") return null;
  let token = rawInput.trim();
  if (!token) return null;

  // Support pasting a full share URL directly into the import box
  if (/^https?:\/\//i.test(token) || token.includes("preset=")) {
    const extracted = extractPresetTokenFromRawString(token);
    if (!extracted) return null;
    token = extracted;
  }

  if (token.startsWith(`${PRESET_SHARE_SCHEMA}.`)) {
    token = token.slice(PRESET_SHARE_SCHEMA.length + 1);
  }

  const bytes = base64UrlToBytes(token);
  if (!bytes || bytes.length > 8192) return null;

  let parsed: unknown;
  try {
    const text = new TextDecoder().decode(bytes);
    parsed = JSON.parse(text);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.v !== 1 || typeof obj.label !== "string" || !obj.vars || typeof obj.vars !== "object" || Array.isArray(obj.vars)) {
    return null;
  }

  const label = obj.label.trim().slice(0, 32);
  if (!label) return null;

  const cleanVars: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj.vars as Record<string, unknown>)) {
    if (!k.startsWith("--lg-") || k.length > 48) continue;
    const num = Number(v);
    if (Number.isFinite(num) && Math.abs(num) <= 10000) {
      cleanVars[k] = String(num);
    }
  }
  if (Object.keys(cleanVars).length === 0) return null;

  let cleanFlags: Record<string, boolean> | undefined;
  if (obj.featureFlags && typeof obj.featureFlags === "object" && !Array.isArray(obj.featureFlags)) {
    cleanFlags = {};
    for (const [k, v] of Object.entries(obj.featureFlags as Record<string, unknown>)) {
      if (typeof v === "boolean" && /^[a-zA-Z0-9_]{1,28}$/.test(k)) {
        cleanFlags[k] = v;
      }
    }
    if (Object.keys(cleanFlags).length === 0) cleanFlags = undefined;
  }

  return {
    label,
    category: normalizePresetCategory(obj.category),
    tags: parsePresetTags(obj.tags),
    vars: cleanVars,
    ...(cleanFlags ? { featureFlags: cleanFlags } : {}),
    surfaceBg: sanitizeSafeCssColor(obj.surfaceBg) || "rgba(255, 255, 255, 0.03)",
    surfaceBorder: sanitizeSafeCssColor(obj.surfaceBorder) || "rgba(255, 255, 255, 0.15)",
    savedAt: Date.now(),
  };
}

/**
 * Build a shareable URL containing the encoded preset in the hash fragment
 * (`#preset=lg-p1.<token>`) so servers never truncate or reject large queries.
 */
export function buildPresetShareUrl(
  baseUrl: string,
  preset: CustomPresetRecord
): string {
  const token = encodePresetSharePayload(preset);
  const hashIdx = baseUrl.indexOf("#");
  const cleanBase = hashIdx >= 0 ? baseUrl.slice(0, hashIdx) : baseUrl;
  return `${cleanBase}#${PRESET_SHARE_PARAM}=${token}`;
}

function extractPresetTokenFromRawString(raw: string): string | null {
  const match = raw.match(/(?:[#?&]|^)preset=([^&#\s]+)/i);
  if (!match || !match[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/**
 * Extract an encoded preset token from `location.search` or `location.hash`.
 */
export function extractPresetTokenFromUrl(
  search = "",
  hash = ""
): string | null {
  if (hash) {
    const cleanHash = hash.startsWith("#") ? hash.slice(1) : hash;
    const fromHash = extractPresetTokenFromRawString(cleanHash);
    if (fromHash) return fromHash;
  }
  if (search) {
    const cleanSearch = search.startsWith("?") ? search.slice(1) : search;
    const fromSearch = extractPresetTokenFromRawString(cleanSearch);
    if (fromSearch) return fromSearch;
  }
  return null;
}
