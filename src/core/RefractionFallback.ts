/**
 * Pure, DOM-free helpers for:
 * 1. Always-on-refraction Eco GPU profile (never disables image bending!)
 * 2. Firefox / Safari optical lens-rim fallback calculations
 * 3. Runtime fallback preview flag for side-by-side comparison & testing
 */

import type { ResolvedPerformanceTier } from "./PerformanceUtils.ts";

export type BackdropEngine =
  | "chromium-svg"
  | "webkit-safari"
  | "gecko-firefox"
  | "css-basic";

export interface EcoRefractionProfile {
  /** Always true — refraction bending is never fully disabled. */
  enabled: true;
  tier: ResolvedPerformanceTier;
  /** Multiplier applied to refraction scale (1.0 in ultra, 0.78 in eco). */
  refractionMultiplier: number;
  /** Whether 3-channel RGB chromatic split is allowed in this tier. */
  chromaticEnabled: boolean;
  /** Whether procedural feTurbulence frosted grain is allowed in this tier. */
  grainEnabled: boolean;
  /** Resolution scale factor for baked optical displacement & specular maps. */
  mapResolutionScale: number;
  /** Minimum baked dimension in pixels so edges remain smooth after upscaling. */
  minBakeDim: number;
}

export interface FallbackLensInput {
  blur: number;
  saturation: number;
  brightness: number;
  refractiveIndex: number;
  refractionScale: number;
  bezelWidth: number;
  specularAlpha: number;
  aberration: number;
  borderRadiusPx?: number;
  aimX?: number;
  aimY?: number;
  engine?: BackdropEngine;
}

export interface FallbackLensStyle {
  /** Base CSS backdrop-filter for the glass interior. */
  baseBackdropFilter: string;
  /** Magnified CSS backdrop-filter used on the perimeter lens ring. */
  rimBackdropFilter: string;
  /** Scale transform applied to the perimeter lens ring to bend edges visibly. */
  rimScale: number;
  /** Pointer-tracked parallax translation (px) for the lens ring. */
  parallaxX: number;
  parallaxY: number;
  /** Perimeter bezel width (px) used for the CSS mask cutout. */
  bezelPx: number;
  /** Specular crescent CSS background gradient string. */
  prismGradient: string;
  /** Layered inset box-shadow recreating Fresnel edge + gentle chromatic rim. */
  rimBoxShadow: string;
  /** CSS mask-composite style value for the hollow rim ring. */
  ringBorderWidthPx: number;
}

let runtimeForceFallbackPreview = false;

export function getForceFallbackPreview(): boolean {
  return runtimeForceFallbackPreview;
}

export function setForceFallbackPreview(enabled: boolean): boolean {
  runtimeForceFallbackPreview = Boolean(enabled);
  return runtimeForceFallbackPreview;
}

/**
 * Compute the optical filter profile for the given performance tier.
 * In Eco mode, image bending stays ACTIVE via single-pass SVG displacement
 * with reduced map baking resolution and no 3-channel RGB split / grain noise.
 */
export function computeEcoRefractionProfile(
  tier: ResolvedPerformanceTier
): EcoRefractionProfile {
  if (tier === "eco") {
    return {
      enabled: true,
      tier: "eco",
      refractionMultiplier: 0.78,
      chromaticEnabled: false,
      grainEnabled: false,
      mapResolutionScale: 0.5,
      minBakeDim: 48,
    };
  }
  return {
    enabled: true,
    tier: "ultra",
    refractionMultiplier: 1.0,
    chromaticEnabled: true,
    grainEnabled: true,
    mapResolutionScale: 1.0,
    minBakeDim: 1,
  };
}

/**
 * Compute scaled bake dimensions for displacement/specular maps while preserving
 * a minimum resolution floor so hardware bilinear upscaling stays smooth.
 */
export function computeScaledBakeDimensions(
  W: number,
  H: number,
  profile: EcoRefractionProfile
): { bakeW: number; bakeH: number; scaleX: number; scaleY: number } {
  const safeW = Math.max(1, Math.round(W));
  const safeH = Math.max(1, Math.round(H));
  if (profile.mapResolutionScale >= 0.999) {
    return { bakeW: safeW, bakeH: safeH, scaleX: 1, scaleY: 1 };
  }
  const minW = Math.min(safeW, profile.minBakeDim);
  const minH = Math.min(safeH, profile.minBakeDim);
  const bakeW = Math.max(minW, Math.round(safeW * profile.mapResolutionScale));
  const bakeH = Math.max(minH, Math.round(safeH * profile.mapResolutionScale));
  return {
    bakeW,
    bakeH,
    scaleX: bakeW / safeW,
    scaleY: bakeH / safeH,
  };
}

/**
 * Classify the active browser backdrop-filter engine. Accepts explicit overrides
 * for deterministic unit testing and SSR safety.
 */
export function detectBackdropEngine(
  userAgent?: string,
  supportsSvgUrl?: boolean
): BackdropEngine {
  if (typeof supportsSvgUrl === "boolean") {
    if (supportsSvgUrl) return "chromium-svg";
  }
  const ua =
    userAgent ??
    (typeof navigator !== "undefined" ? navigator.userAgent : "");

  const isFirefox = /Firefox|Gecko\/\d+/i.test(ua) && !/Chrome|Chromium|Edg\//i.test(ua);
  const isSafari =
    /Safari/i.test(ua) && !/Chrome|Chromium|Edg\/|OPR\/|Android/i.test(ua);
  const isChromium = /Chrome|Chromium|Edg\/|OPR\//i.test(ua);

  if (supportsSvgUrl === undefined) {
    if (isChromium && typeof document !== "undefined") {
      const probe = document.createElement("div");
      probe.style.backdropFilter = "url(#test)";
      if (probe.style.backdropFilter.includes("url")) {
        return "chromium-svg";
      }
    }
  }

  if (isSafari) return "webkit-safari";
  if (isFirefox) return "gecko-firefox";
  return "css-basic";
}

function clamp(value: number, lo: number, hi: number): number {
  return value < lo ? lo : value > hi ? hi : value;
}

/**
 * Compute CSS styling for the Firefox/Safari optical lens-rim fallback.
 * Uses a hollow perimeter refraction ring with slightly magnified backdrop-filter
 * + pointer-tracked parallax + Fresnel prism rim so curved edges visibly bend
 * light in browsers that lack `backdrop-filter: url(#svg)`.
 */
export function computeFallbackLensStyle(
  input: FallbackLensInput
): FallbackLensStyle {
  const blur = clamp(Number.isFinite(input.blur) ? input.blur : 6, 0, 48);
  const sat = clamp(
    Number.isFinite(input.saturation) ? input.saturation : 1.35,
    0.2,
    4
  );
  const bri = clamp(
    Number.isFinite(input.brightness) ? input.brightness : 1.0,
    0.2,
    2.5
  );
  const ior = clamp(
    Number.isFinite(input.refractiveIndex) ? input.refractiveIndex : 1.5,
    1.0,
    3.5
  );
  const scale = clamp(
    Number.isFinite(input.refractionScale) ? input.refractionScale : 1.2,
    0.1,
    6.0
  );
  const spec = clamp(
    Number.isFinite(input.specularAlpha) ? input.specularAlpha : 0.6,
    0,
    1.6
  );
  const ab = clamp(
    Number.isFinite(input.aberration) ? input.aberration : 0,
    0,
    4
  );
  const bezelPx = Math.round(
    clamp(Number.isFinite(input.bezelWidth) ? input.bezelWidth : 20, 8, 44)
  );
  const ringBorderWidthPx = Math.round(clamp(bezelPx * 0.62, 6, 22));

  const aimX = clamp(Number.isFinite(input.aimX) ? (input.aimX as number) : 0, -1, 1);
  const aimY = clamp(Number.isFinite(input.aimY) ? (input.aimY as number) : -0.35, -1, 1);

  // Stronger refraction / IOR produces a visibly stronger lens magnification at the rim
  const bendStrength = clamp(((ior - 1) * 0.065 + scale * 0.022), 0.03, 0.16);
  const rimScale = Number((1 + bendStrength).toFixed(3));
  const parallaxAmp = clamp(scale * 2.1, 1.5, 6.5);
  const parallaxX = Number((aimX * parallaxAmp).toFixed(2));
  const parallaxY = Number((aimY * parallaxAmp).toFixed(2));

  const baseBackdropFilter = `blur(${blur.toFixed(1)}px) saturate(${(sat * 100).toFixed(0)}%) brightness(${(bri * 100).toFixed(0)}%)`;

  // Edge ring keeps slightly crisper blur & boosted saturation/contrast to emulate lens curvature
  const rimBlur = Math.max(0.4, blur * 0.36);
  const rimSat = clamp(sat * 1.18, 1.0, 4.2);
  const rimBri = clamp(bri * 1.06, 0.5, 2.2);
  const rimBackdropFilter = `blur(${rimBlur.toFixed(1)}px) saturate(${(rimSat * 100).toFixed(0)}%) brightness(${(rimBri * 100).toFixed(0)}%) contrast(1.06)`;

  const angleDeg = Number((((Math.atan2(aimY, aimX) * 180) / Math.PI) + 90).toFixed(1));
  const spotX = (50 + aimX * 36).toFixed(1);
  const spotY = (50 + aimY * 36).toFixed(1);

  const caAlpha = clamp(ab * 0.12, 0, 0.34);
  const specHi = clamp(0.18 + spec * 0.34, 0.1, 0.62);
  const specMid = clamp(0.06 + spec * 0.14, 0.04, 0.28);

  const prismGradient = [
    `radial-gradient(120% 90% at ${spotX}% ${spotY}%, rgba(255,255,255,${specHi.toFixed(3)}) 0%, rgba(255,255,255,${specMid.toFixed(3)}) 28%, transparent 62%)`,
    `conic-gradient(from ${angleDeg}deg at 50% 50%, rgba(255,255,255,${(spec * 0.26).toFixed(3)}) 0deg, rgba(125,211,252,${(caAlpha * 0.85).toFixed(3)}) 68deg, transparent 132deg, rgba(255,255,255,${(spec * 0.14).toFixed(3)}) 185deg, rgba(196,181,253,${(caAlpha * 0.78).toFixed(3)}) 265deg, rgba(253,186,116,${(caAlpha * 0.45).toFixed(3)}) 320deg, rgba(255,255,255,${(spec * 0.26).toFixed(3)}) 360deg)`,
  ].join(", ");

  const rimShadows = [
    `inset 0 1px 0 rgba(255,255,255,${clamp(0.24 + spec * 0.36, 0.2, 0.75).toFixed(2)})`,
    `inset 0 -1px 1px rgba(255,255,255,${clamp(0.08 + spec * 0.12, 0.06, 0.26).toFixed(2)})`,
    `inset 0 0 ${Math.round(bezelPx * 0.65)}px rgba(255,255,255,${clamp(0.07 + spec * 0.11, 0.05, 0.24).toFixed(2)})`,
  ];
  if (caAlpha > 0.01) {
    rimShadows.push(
      `inset 1.5px 0 3px rgba(56,189,248,${caAlpha.toFixed(3)})`,
      `inset -1.5px 0 3px rgba(251,146,60,${(caAlpha * 0.75).toFixed(3)})`
    );
  }

  return {
    baseBackdropFilter,
    rimBackdropFilter,
    rimScale,
    parallaxX,
    parallaxY,
    bezelPx,
    prismGradient,
    rimBoxShadow: rimShadows.join(", "),
    ringBorderWidthPx,
  };
}
