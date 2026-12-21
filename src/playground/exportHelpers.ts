/**
 * Pure helper utilities for multi-format code export (JS, React TSX,
 * Web Components, CSS Tokens with fallbacks, and Tailwind recipes).
 */

export type ExportFormat =
  | "js"
  | "react"
  | "webcomponents"
  | "css"
  | "tailwind";

export interface ExportFileMeta {
  extension: string;
  mimeType: string;
  label: string;
}

export function getExportFileMeta(
  format: ExportFormat,
  tabName: string = "surface"
): { filename: string; mimeType: string; label: string } {
  const safeTab = (tabName || "surface")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-|-$/g, "") || "surface";

  switch (format) {
    case "react":
      return {
        filename: `liquid-glass-${safeTab}.tsx`,
        mimeType: "text/tsx;charset=utf-8",
        label: "React TSX",
      };
    case "webcomponents":
      return {
        filename: `liquid-glass-${safeTab}.html`,
        mimeType: "text/html;charset=utf-8",
        label: "Web Components",
      };
    case "css":
      return {
        filename: `liquid-glass-${safeTab}.css`,
        mimeType: "text/css;charset=utf-8",
        label: "CSS Tokens",
      };
    case "tailwind":
      return {
        filename: `liquid-glass-${safeTab}-tailwind.css`,
        mimeType: "text/css;charset=utf-8",
        label: "Tailwind / CSS",
      };
    case "js":
    default:
      return {
        filename: `liquid-glass-${safeTab}.js`,
        mimeType: "text/javascript;charset=utf-8",
        label: "JavaScript",
      };
  }
}

export function countCodeLines(code: string): number {
  if (!code) return 0;
  return code.split("\n").length;
}

export function validateCustomBackdropFile(file: {
  type?: string;
  name?: string;
  size?: number;
}): { ok: true } | { ok: false; reason: string } {
  const maxBytes = 15 * 1024 * 1024;
  const isImageMime = typeof file.type === "string" && file.type.startsWith("image/");
  const isImageExt =
    typeof file.name === "string" &&
    /\.(png|jpe?g|webp|gif|avif|bmp|svg)$/i.test(file.name);

  if (!isImageMime && !isImageExt) {
    return { ok: false, reason: "Please choose an image file (PNG, JPG, WebP, AVIF, or SVG)." };
  }
  if (typeof file.size === "number" && file.size > maxBytes) {
    return { ok: false, reason: "Image is larger than 15 MB. Please use a smaller image." };
  }
  return { ok: true };
}

export interface CssTokenExportInput {
  tabName: string;
  refractiveIndex: string | number;
  glassThickness: string | number;
  bezelWidth: string | number;
  refractionScale: string | number;
  specularAlpha: string | number;
  aberration: string | number;
  blur: string | number;
  saturation: string | number;
  brightness: string | number;
  grain: string | number;
  cornerSmoothing: string | number;
  accentColor: string;
  radius: string;
}

export function buildEnhancedCssTokens(input: CssTokenExportInput): string {
  const blurNum = Number.parseFloat(String(input.blur)) || 0;
  const satNum = Number.parseFloat(String(input.saturation)) || 1;
  const briNum = Number.parseFloat(String(input.brightness)) || 1;
  const fallbackBlur = Math.max(4, blurNum || 8).toFixed(1);
  const fallbackSat = Math.round(satNum * 105);
  const fallbackBri = Math.round(briNum * 100);

  return `:root {
  /* Liquid Glass — ${input.tabName.toUpperCase()} Optical Profile */
  --lg-refractive-index: ${input.refractiveIndex};
  --lg-glass-thickness:  ${input.glassThickness};
  --lg-bezel-width:      ${input.bezelWidth};
  --lg-refraction-scale: ${input.refractionScale};
  --lg-specular-alpha:   ${input.specularAlpha};
  --lg-aberration:       ${input.aberration};
  --lg-blur:             ${input.blur};
  --lg-saturation:       ${input.saturation};
  --lg-brightness:       ${input.brightness};
  --lg-grain:            ${input.grain};
  --lg-corner-smoothing: ${input.cornerSmoothing};
  --lg-accent-color:     ${input.accentColor};
  --lg-surface-radius:   ${input.radius};
}

.my-liquid-glass {
  border-radius: var(--lg-surface-radius);
  backdrop-filter: blur(calc(var(--lg-blur) * 1px))
                   saturate(var(--lg-saturation))
                   brightness(var(--lg-brightness));
  -webkit-backdrop-filter: blur(calc(var(--lg-blur) * 1px))
                           saturate(var(--lg-saturation))
                           brightness(var(--lg-brightness));
  border: 1px solid rgba(255, 255, 255, 0.18);
  box-shadow:
    0 20px 50px rgba(0, 0, 0, 0.36),
    inset 0 1px 0 rgba(255, 255, 255, calc(0.28 * var(--lg-specular-alpha)));
}

/* Safari / Firefox lens-rim fallback when SVG url() backdrop-filter is unavailable */
@supports not (backdrop-filter: url(#lg-refract)) {
  .my-liquid-glass {
    backdrop-filter: blur(${fallbackBlur}px) saturate(${fallbackSat}%) brightness(${fallbackBri}%);
    -webkit-backdrop-filter: blur(${fallbackBlur}px) saturate(${fallbackSat}%) brightness(${fallbackBri}%);
  }
}

/* Respect Reduced Transparency & Reduced Motion preferences */
@media (prefers-reduced-transparency: reduce) {
  .my-liquid-glass {
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    background: rgba(20, 25, 39, 0.96);
  }
}

@media (prefers-reduced-motion: reduce) {
  .my-liquid-glass {
    transition: none;
    animation: none;
  }
}`;
}
