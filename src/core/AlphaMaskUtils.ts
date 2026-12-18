/**
 * Utilities for generating, normalizing, and encoding custom SVG alpha masks
 * used with `data-lg-mask` and the 2D Euclidean Distance Transform (EDT) pipeline.
 */

export type AlphaMaskCategory = "icon" | "badge" | "typography";

export type AlphaMaskIconId =
  | "star"
  | "bolt"
  | "gem"
  | "heart"
  | "clover";

export type AlphaMaskBadgeId =
  | "shield"
  | "seal"
  | "hexagon"
  | "crown";

export type AlphaMaskShapeId = AlphaMaskIconId | AlphaMaskBadgeId;

export type AlphaMaskPresetId = AlphaMaskShapeId | "typography";

export interface AlphaMaskPreset {
  id: AlphaMaskPresetId;
  label: string;
  category: AlphaMaskCategory;
  description: string;
  viewBoxSize: number;
}

export interface TypographyMaskOptions {
  width?: number;
  height?: number;
  fontWeight?: number;
  fontFamily?: string;
  letterSpacingEm?: number;
  paddingRatio?: number;
  strokeRatio?: number;
}

export const ALPHA_MASK_PRESETS: readonly AlphaMaskPreset[] = [
  {
    id: "star",
    label: "Star",
    category: "icon",
    description: "Rounded 5-point refractive star emblem",
    viewBoxSize: 240,
  },
  {
    id: "bolt",
    label: "Bolt",
    category: "icon",
    description: "Sculpted high-voltage lightning glyph",
    viewBoxSize: 240,
  },
  {
    id: "gem",
    label: "Gem",
    category: "icon",
    description: "Faceted crystal diamond silhouette",
    viewBoxSize: 240,
  },
  {
    id: "heart",
    label: "Heart",
    category: "icon",
    description: "Curved continuous heart emblem",
    viewBoxSize: 240,
  },
  {
    id: "clover",
    label: "Clover",
    category: "icon",
    description: "Four-lobe organic petal emblem",
    viewBoxSize: 240,
  },
  {
    id: "shield",
    label: "Shield",
    category: "badge",
    description: "Architectural crest shield badge",
    viewBoxSize: 240,
  },
  {
    id: "seal",
    label: "Seal",
    category: "badge",
    description: "Scalloped rosette verification badge",
    viewBoxSize: 240,
  },
  {
    id: "hexagon",
    label: "Hexagon",
    category: "badge",
    description: "Soft-chamfered hexagonal badge",
    viewBoxSize: 240,
  },
  {
    id: "crown",
    label: "Crown",
    category: "badge",
    description: "Geometric three-peak royal badge",
    viewBoxSize: 240,
  },
  {
    id: "typography",
    label: "Bold Type",
    category: "typography",
    description: "Custom bold monogram or wordmark glyph mask",
    viewBoxSize: 240,
  },
];

/**
 * Escape special XML characters before embedding user text inside SVG markup.
 */
export function escapeXmlText(raw: string): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Encode an SVG document string into a CSS- and canvas-safe UTF-8 data URL.
 */
export function svgToMaskDataUrl(svgMarkup: string): string {
  const compact = svgMarkup.replace(/>\s+</g, "><").trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(compact)}`;
}

/**
 * Build a smooth 5-point star path with rounded tips and valleys for clean 2D EDT normals.
 */
function buildStarPath(): string {
  const cx = 120;
  const cy = 124;
  const outerR = 92;
  const innerR = 46;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push({
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    });
  }
  const n = pts.length;
  const blend = 0.24;
  const segments: string[] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const inX = curr.x + (prev.x - curr.x) * blend;
    const inY = curr.y + (prev.y - curr.y) * blend;
    const outX = curr.x + (next.x - curr.x) * blend;
    const outY = curr.y + (next.y - curr.y) * blend;
    if (i === 0) {
      segments.push(`M ${inX.toFixed(2)} ${inY.toFixed(2)}`);
    } else {
      segments.push(`L ${inX.toFixed(2)} ${inY.toFixed(2)}`);
    }
    segments.push(
      `Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} ${outX.toFixed(2)} ${outY.toFixed(2)}`
    );
  }
  segments.push("Z");
  return segments.join(" ");
}

/**
 * Build a 10-lobe scalloped rosette badge path around a 240x240 viewBox.
 */
function buildSealPath(): string {
  const cx = 120;
  const cy = 120;
  const lobes = 10;
  const baseR = 78;
  const waveAmp = 12;
  const steps = 160;
  const parts: string[] = [];
  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const r = baseR + waveAmp * Math.cos(lobes * theta);
    const x = cx + Math.cos(theta) * r;
    const y = cy + Math.sin(theta) * r;
    parts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  parts.push("Z");
  return parts.join(" ");
}

/**
 * Build a soft-chamfered hexagon path inside a 240x240 viewBox.
 */
function buildHexagonPath(): string {
  const cx = 120;
  const cy = 120;
  const r = 90;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  const blend = 0.16;
  const segs: string[] = [];
  for (let i = 0; i < 6; i++) {
    const prev = pts[(i + 5) % 6];
    const curr = pts[i];
    const next = pts[(i + 1) % 6];
    const p1x = curr.x + (prev.x - curr.x) * blend;
    const p1y = curr.y + (prev.y - curr.y) * blend;
    const p2x = curr.x + (next.x - curr.x) * blend;
    const p2y = curr.y + (next.y - curr.y) * blend;
    segs.push(`${i === 0 ? "M" : "L"} ${p1x.toFixed(2)} ${p1y.toFixed(2)}`);
    segs.push(
      `Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} ${p2x.toFixed(2)} ${p2y.toFixed(2)}`
    );
  }
  segs.push("Z");
  return segs.join(" ");
}

/**
 * Return raw SVG vector elements (white solid shapes centered inside `0 0 240 240`)
 * with generous outer padding so 2D EDT bevels wrap cleanly inside the bounding box.
 */
function getPresetVectorContent(presetId: AlphaMaskShapeId): string {
  switch (presetId) {
    case "star":
      return `<path d="${buildStarPath()}" fill="#ffffff"/>`;

    case "bolt":
      return `<path d="M134 26 C138 26 141 30 139 35 L118 96 L168 96 C175 96 179 104 174 110 L103 211 C99 216 91 212 93 206 L112 138 L66 138 C59 138 55 130 60 124 L128 29 C130 27 132 26 134 26 Z" fill="#ffffff" stroke="#ffffff" stroke-width="8" stroke-linejoin="round"/>`;

    case "gem":
      return `<path d="M68 42 L172 42 C176 42 180 44 182 48 L210 92 C213 97 212 103 208 107 L127 203 C123 208 117 208 113 203 L32 107 C28 103 27 97 30 92 L58 48 C60 44 64 42 68 42 Z" fill="#ffffff" stroke="#ffffff" stroke-width="8" stroke-linejoin="round"/>`;

    case "heart":
      return `<path d="M120 202 C116 202 112 200 108 197 C54 155 28 123 28 84 C28 53 52 32 80 32 C98 32 112 41 120 53 C128 41 142 32 160 32 C188 32 212 53 212 84 C212 123 186 155 132 197 C128 200 124 202 120 202 Z" fill="#ffffff"/>`;

    case "clover":
      return [
        `<circle cx="120" cy="70" r="40" fill="#ffffff"/>`,
        `<circle cx="170" cy="120" r="40" fill="#ffffff"/>`,
        `<circle cx="120" cy="170" r="40" fill="#ffffff"/>`,
        `<circle cx="70" cy="120" r="40" fill="#ffffff"/>`,
        `<rect x="86" y="86" width="68" height="68" rx="18" fill="#ffffff"/>`,
      ].join("");

    case "shield":
      return `<path d="M120 26 C123 26 126 27 129 28 L192 52 C198 54 202 60 202 67 L202 116 C202 163 166 196 125 213 C122 214 118 214 115 213 C74 196 38 163 38 116 L38 67 C38 60 42 54 48 52 L111 28 C114 27 117 26 120 26 Z" fill="#ffffff"/>`;

    case "seal":
      return `<path d="${buildSealPath()}" fill="#ffffff"/>`;

    case "hexagon":
      return `<path d="${buildHexagonPath()}" fill="#ffffff"/>`;

    case "crown":
      return `<path d="M40 176 L32 82 C31 74 40 70 46 75 L82 108 L113 48 C116 42 124 42 127 48 L158 108 L194 75 C200 70 209 74 208 82 L200 176 C199 185 192 192 183 192 L57 192 C48 192 41 185 40 176 Z" fill="#ffffff" stroke="#ffffff" stroke-width="10" stroke-linejoin="round"/>`;
  }
}

/**
 * Generate clean SVG markup for a built-in icon or badge alpha mask.
 */
export function createPresetMaskSvg(
  presetId: AlphaMaskShapeId,
  size = 240
): string {
  const safeSize = Math.max(48, Math.round(size));
  const content = getPresetVectorContent(presetId);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${safeSize}" height="${safeSize}" viewBox="0 0 240 240" fill="none">${content}</svg>`;
}

/**
 * Generate a `data:image/svg+xml` URL for a built-in icon or badge alpha mask.
 */
export function createPresetMaskUrl(
  presetId: AlphaMaskShapeId,
  size = 240
): string {
  return svgToMaskDataUrl(createPresetMaskSvg(presetId, size));
}

/**
 * Compute an auto-fitted font size for bold typography masks so single glyphs,
 * 2-3 character monograms, and short wordmarks fill the emblem cleanly with EDT margin.
 */
export function computeTypographyFontSize(
  text: string,
  width: number,
  height: number,
  paddingRatio = 0.14
): number {
  const normalized = (text || "LG").trim() || "LG";
  const charCount = Math.max(1, Array.from(normalized).length);
  const availW = Math.max(24, width * (1 - paddingRatio * 2));
  const availH = Math.max(24, height * (1 - paddingRatio * 2));
  const maxByHeight = availH * (charCount === 1 ? 0.92 : 0.84);
  const maxByWidth = availW / Math.max(0.75, charCount * 0.68);
  return Math.max(18, Math.round(Math.min(maxByHeight, maxByWidth)));
}

/**
 * Generate a bold typography/monogram SVG alpha mask suitable for `data-lg-mask`.
 * Uses thick stroke-expanded letterforms so the 2D EDT produces rich refractive bevels.
 */
export function createTypographyMaskSvg(
  text: string,
  options: TypographyMaskOptions = {}
): string {
  const width = Math.max(64, Math.round(options.width ?? 360));
  const height = Math.max(64, Math.round(options.height ?? 140));
  const fontWeight = Math.min(900, Math.max(600, Math.round(options.fontWeight ?? 900)));
  const paddingRatio = Math.min(0.32, Math.max(0.06, options.paddingRatio ?? 0.14));
  const letterSpacingEm = options.letterSpacingEm ?? -0.03;
  const fontFamily =
    options.fontFamily ??
    "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

  const display = (text ?? "").trim().slice(0, 12) || "GLASS";
  const fontSize = computeTypographyFontSize(display, width, height, paddingRatio);
  const strokeWidth = Number(
    Math.max(1.5, Math.min(8, fontSize * (options.strokeRatio ?? 0.045))).toFixed(2)
  );
  const safeText = escapeXmlText(display);
  const safeFontFamily = escapeXmlText(fontFamily);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><text x="50%" y="51%" text-anchor="middle" dominant-baseline="central" fill="#ffffff" stroke="#ffffff" stroke-width="${strokeWidth}" stroke-linejoin="round" paint-order="stroke fill" font-family="${safeFontFamily}" font-size="${fontSize}" font-weight="${fontWeight}" letter-spacing="${letterSpacingEm}em">${safeText}</text></svg>`;
}

/**
 * Generate a `data:image/svg+xml` URL for a bold typography/monogram alpha mask.
 */
export function createTypographyMaskUrl(
  text: string,
  options: TypographyMaskOptions = {}
): string {
  return svgToMaskDataUrl(createTypographyMaskSvg(text, options));
}

/**
 * Normalize a user-provided SVG string for safe, reliable rasterization in both
 * CSS `mask-image` and Canvas `<canvas>` 2D EDT extraction.
 */
export function normalizeSvgMaskMarkup(
  rawSvg: string,
  fallbackSize = 240
): string {
  const trimmed = String(rawSvg ?? "").trim();
  const svgStart = trimmed.search(/<svg\b/i);
  if (svgStart === -1 || !/<\/svg>/i.test(trimmed)) {
    throw new Error("Invalid SVG markup: missing <svg> root element.");
  }

  // Strip embedded scripts and inline event handlers
  let sanitized = trimmed
    .slice(svgStart)
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  const openTagMatch = sanitized.match(/<svg\b([^>]*)>/i);
  if (!openTagMatch) {
    throw new Error("Invalid SVG markup: malformed <svg> opening tag.");
  }

  let attrs = openTagMatch[1];
  if (!/\bxmlns\s*=/i.test(attrs)) {
    attrs += ' xmlns="http://www.w3.org/2000/svg"';
  }

  const vbMatch = attrs.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
  let vbW = fallbackSize;
  let vbH = fallbackSize;
  if (vbMatch) {
    const parts = vbMatch[1]
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && Number.isFinite(parts[2]) && parts[2] > 0 && Number.isFinite(parts[3]) && parts[3] > 0) {
      vbW = Math.round(parts[2]);
      vbH = Math.round(parts[3]);
    }
  } else {
    const wMatch = attrs.match(/\bwidth\s*=\s*["']([0-9.]+)/i);
    const hMatch = attrs.match(/\bheight\s*=\s*["']([0-9.]+)/i);
    const parsedW = wMatch ? Math.round(Number(wMatch[1])) : fallbackSize;
    const parsedH = hMatch ? Math.round(Number(hMatch[1])) : fallbackSize;
    vbW = Number.isFinite(parsedW) && parsedW > 0 ? parsedW : fallbackSize;
    vbH = Number.isFinite(parsedH) && parsedH > 0 ? parsedH : fallbackSize;
    attrs += ` viewBox="0 0 ${vbW} ${vbH}"`;
  }

  if (!/\bwidth\s*=/i.test(attrs)) {
    attrs += ` width="${vbW}"`;
  }
  if (!/\bheight\s*=/i.test(attrs)) {
    attrs += ` height="${vbH}"`;
  }

  sanitized = sanitized.replace(/<svg\b[^>]*>/i, `<svg${attrs}>`);
  return sanitized;
}
