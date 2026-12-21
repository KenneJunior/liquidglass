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

export type FallbackThemeMode = "dark" | "light";

export interface FallbackEngineProfile {
  engine: BackdropEngine;
  blurFactor: number;
  saturationFactor: number;
  rimScaleFactor: number;
  prefersWebkitMask: boolean;
  rimContrast: number;
  dualRimEnabled: boolean;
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
  glassThickness?: number;
  grain?: number;
  elementMinDim?: number;
  theme?: FallbackThemeMode;
  borderRadiusPx?: number;
  aimX?: number;
  aimY?: number;
  engine?: BackdropEngine;
}

export interface FallbackLensStyle {
  engine: BackdropEngine;
  /** Base CSS backdrop-filter for the glass interior. */
  baseBackdropFilter: string;
  /** Magnified CSS backdrop-filter used on the perimeter lens ring. */
  rimBackdropFilter: string;
  /** Secondary inner meniscus backdrop-filter string for dual-ring depth. */
  innerMeniscusFilter: string;
  /** Scale transform applied to the perimeter lens ring to bend edges visibly. */
  rimScale: number;
  /** Secondary inner meniscus scale bridging magnified rim into frosted core. */
  meniscusScale: number;
  /** Pointer-tracked parallax translation (px) for the lens ring. */
  parallaxX: number;
  parallaxY: number;
  /** Perimeter bezel width (px) used for the CSS mask cutout. */
  bezelPx: number;
  /** Specular crescent CSS background gradient string. */
  prismGradient: string;
  /** Opposite-edge transmitted caustic bounce gradient matching primary light vector. */
  causticGradient: string;
  /** Directional outer bevel rim gradient for hollow 1-2px glass lip. */
  bevelGradient: string;
  /** Layered inset box-shadow recreating Fresnel edge + gentle chromatic rim. */
  rimBoxShadow: string;
  /** Secondary crisp inner meniscus box-shadow reinforcing curved edge depth. */
  meniscusShadow: string;
  /** CSS mask-composite style value for the hollow rim ring. */
  ringBorderWidthPx: number;
  /** Micro-grain opacity (0 when disabled or zero). */
  grainOpacity: number;
  /** True for WebKit/Safari where -webkit-mask-composite: xor is preferred. */
  prefersWebkitMask: boolean;
}

export type SimulatedBackdropEngine = BackdropEngine | null;

let runtimeForceFallbackPreview = false;
let runtimeSimulatedEngine: SimulatedBackdropEngine = null;

export function getSimulatedBackdropEngine(): SimulatedBackdropEngine {
  return runtimeSimulatedEngine;
}

export function setSimulatedBackdropEngine(
  engine: SimulatedBackdropEngine
): SimulatedBackdropEngine {
  if (
    engine === "chromium-svg" ||
    engine === "webkit-safari" ||
    engine === "gecko-firefox" ||
    engine === "css-basic"
  ) {
    runtimeSimulatedEngine = engine;
    runtimeForceFallbackPreview = engine !== "chromium-svg";
  } else {
    runtimeSimulatedEngine = null;
    runtimeForceFallbackPreview = false;
  }
  return runtimeSimulatedEngine;
}

export function getForceFallbackPreview(): boolean {
  return (
    runtimeForceFallbackPreview ||
    (runtimeSimulatedEngine !== null && runtimeSimulatedEngine !== "chromium-svg")
  );
}

export function setForceFallbackPreview(enabled: boolean): boolean {
  const next = Boolean(enabled);
  runtimeForceFallbackPreview = next;
  if (!next) {
    runtimeSimulatedEngine = null;
  }
  return runtimeForceFallbackPreview;
}

export function resolveEffectiveBackdropEngine(
  detected?: BackdropEngine
): BackdropEngine {
  if (runtimeSimulatedEngine !== null) {
    return runtimeSimulatedEngine;
  }
  if (runtimeForceFallbackPreview) {
    return "css-basic";
  }
  return detected ?? detectBackdropEngine();
}

export function shouldUseFallbackBackdrop(
  supportsSvgBackdrop: boolean
): boolean {
  if (runtimeSimulatedEngine !== null) {
    if (runtimeSimulatedEngine === "chromium-svg") {
      return !supportsSvgBackdrop;
    }
    return true;
  }
  return !supportsSvgBackdrop || runtimeForceFallbackPreview;
}

export function describeSimulatedEngine(
  simulated: SimulatedBackdropEngine,
  detected?: BackdropEngine
): {
  label: string;
  hint: string;
  isSimulated: boolean;
  effectiveEngine: BackdropEngine;
} {
  const effectiveEngine =
    simulated !== null ? simulated : detected ?? detectBackdropEngine();
  const isSimulated = simulated !== null;

  switch (effectiveEngine) {
    case "webkit-safari": {
      const p = getFallbackEngineProfile("webkit-safari");
      return {
        label: isSimulated ? "Safari (Sim)" : "Safari Lens",
        hint: `WebKit lens-rim: blur ×${p.blurFactor.toFixed(2)}, sat ×${p.saturationFactor.toFixed(2)}, rim ×${p.rimScaleFactor.toFixed(2)}`,
        isSimulated,
        effectiveEngine,
      };
    }
    case "gecko-firefox": {
      const p = getFallbackEngineProfile("gecko-firefox");
      return {
        label: isSimulated ? "Firefox (Sim)" : "Firefox Lens",
        hint: `Gecko lens-rim: blur ×${p.blurFactor.toFixed(2)}, sat ×${p.saturationFactor.toFixed(2)}, rim ×${p.rimScaleFactor.toFixed(2)}`,
        isSimulated,
        effectiveEngine,
      };
    }
    case "css-basic": {
      const p = getFallbackEngineProfile("css-basic");
      return {
        label: isSimulated ? "CSS Basic (Sim)" : "CSS Lens",
        hint: `No SVG url(): blur ×${p.blurFactor.toFixed(2)}, sat ×${p.saturationFactor.toFixed(2)}, dual-rim fallback`,
        isSimulated,
        effectiveEngine,
      };
    }
    case "chromium-svg":
    default:
      return {
        label: isSimulated ? "Chromium (Sim)" : "Chromium SVG",
        hint: "Native SVG Snell displacement & chromatic split",
        isSimulated,
        effectiveEngine: "chromium-svg",
      };
  }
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
 * Return calibrated optical compensation parameters for each rendering engine
 * so Safari (WebKit) and Firefox (Gecko) achieve closer visual parity with
 * Chromium's SVG Snell-refraction pipeline.
 */
export function getFallbackEngineProfile(
  engine: BackdropEngine = "css-basic"
): FallbackEngineProfile {
  switch (engine) {
    case "webkit-safari":
      return {
        engine: "webkit-safari",
        blurFactor: 1.08,
        saturationFactor: 1.1,
        rimScaleFactor: 1.12,
        prefersWebkitMask: true,
        rimContrast: 1.08,
        dualRimEnabled: true,
      };
    case "gecko-firefox":
      return {
        engine: "gecko-firefox",
        blurFactor: 0.9,
        saturationFactor: 1.15,
        rimScaleFactor: 1.16,
        prefersWebkitMask: false,
        rimContrast: 1.1,
        dualRimEnabled: true,
      };
    case "chromium-svg":
      return {
        engine: "chromium-svg",
        blurFactor: 1.0,
        saturationFactor: 1.0,
        rimScaleFactor: 1.0,
        prefersWebkitMask: false,
        rimContrast: 1.06,
        dualRimEnabled: true,
      };
    case "css-basic":
    default:
      return {
        engine: "css-basic",
        blurFactor: 1.0,
        saturationFactor: 1.05,
        rimScaleFactor: 1.04,
        prefersWebkitMask: false,
        rimContrast: 1.06,
        dualRimEnabled: true,
      };
  }
}

/**
 * Compute CSS styling for the Firefox/Safari optical lens-rim fallback.
 * Uses a dual-layer hollow perimeter refraction ring + directional bevel lip
 * + pointer-tracked parallax + Fresnel prism rim + optional micro-grain so
 * curved edges visibly bend light in browsers lacking `backdrop-filter: url(#svg)`.
 */
export function computeFallbackLensStyle(
  input: FallbackLensInput
): FallbackLensStyle {
  const engine: BackdropEngine = input.engine ?? "css-basic";
  const profile = getFallbackEngineProfile(engine);
  const isLight = input.theme === "light";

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
  const thickness = clamp(
    Number.isFinite(input.glassThickness) ? (input.glassThickness as number) : 110,
    16,
    320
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
  const grain = clamp(
    Number.isFinite(input.grain) ? (input.grain as number) : 0,
    0,
    1
  );

  // Keep bezel proportional on small pills/buttons so small controls never wash out
  const requestedBezel = clamp(
    Number.isFinite(input.bezelWidth) ? input.bezelWidth : 20,
    6,
    44
  );
  const minDimCap =
    typeof input.elementMinDim === "number" && Number.isFinite(input.elementMinDim) && input.elementMinDim > 0
      ? Math.max(6, input.elementMinDim * 0.34)
      : 44;
  const bezelPx = Math.round(Math.min(requestedBezel, minDimCap));
  const ringBorderWidthPx = Math.round(clamp(bezelPx * 0.62, 4, 22));

  const aimX = clamp(Number.isFinite(input.aimX) ? (input.aimX as number) : 0, -1, 1);
  const aimY = clamp(Number.isFinite(input.aimY) ? (input.aimY as number) : -0.35, -1, 1);

  // Thickness subtly deepens perceived lens magnification without distorting small buttons
  const thicknessFactor = clamp(0.85 + (thickness - 80) / 480, 0.78, 1.28);
  const rawBend =
    ((ior - 1) * 0.065 + scale * 0.022) * thicknessFactor * profile.rimScaleFactor;
  const bendStrength = clamp(rawBend, 0.03, 0.16);
  const rimScale = Number((1 + bendStrength).toFixed(3));
  const meniscusScale = Number((1 + bendStrength * 0.45).toFixed(3));
  const parallaxAmp = clamp(scale * 2.1 * thicknessFactor, 1.5, 6.8);
  const parallaxX = Number((aimX * parallaxAmp).toFixed(2));
  const parallaxY = Number((aimY * parallaxAmp).toFixed(2));

  // Engine-compensated interior backdrop filter
  const baseBlur = blur * profile.blurFactor;
  const baseSat = clamp(sat * profile.saturationFactor, 0.2, 4.4);
  const baseBackdropFilter = `blur(${baseBlur.toFixed(1)}px) saturate(${(baseSat * 100).toFixed(0)}%) brightness(${(bri * 100).toFixed(0)}%)`;

  // Edge ring keeps crisper blur & boosted saturation/contrast to emulate Snell curvature
  const rimBlur = Math.max(0.35, baseBlur * (engine === "gecko-firefox" ? 0.26 : 0.32));
  const rimSat = clamp(baseSat * 1.22, 1.0, 4.4);
  const rimBri = clamp(bri * (isLight ? 1.02 : 1.07), 0.5, 2.2);
  const rimBackdropFilter = `blur(${rimBlur.toFixed(1)}px) saturate(${(rimSat * 100).toFixed(0)}%) brightness(${(rimBri * 100).toFixed(0)}%) contrast(${profile.rimContrast.toFixed(2)})`;

  // Secondary inner meniscus filter provides smooth transition between crisp rim and frosted core
  const meniscusBlur = Math.max(0.7, baseBlur * 0.58);
  const innerMeniscusFilter = `blur(${meniscusBlur.toFixed(1)}px) saturate(${(clamp(baseSat * 1.11, 0.8, 4.2) * 100).toFixed(0)}%) brightness(${(bri * 100).toFixed(0)}%)`;

  const angleDeg = Number((((Math.atan2(aimY, aimX) * 180) / Math.PI) + 90).toFixed(1));
  const spotX = (50 + aimX * 36).toFixed(1);
  const spotY = (50 + aimY * 36).toFixed(1);
  const causticX = (50 - aimX * 38).toFixed(1);
  const causticY = (50 - aimY * 38).toFixed(1);

  const caAlpha = clamp(ab * (isLight ? 0.115 : 0.14), 0, 0.36);
  const specHi = clamp((isLight ? 0.2 : 0.16) + spec * (isLight ? 0.28 : 0.26), 0.1, 0.62);
  const specMid = clamp((isLight ? 0.04 : 0.04) + spec * 0.08, 0.02, 0.18);

  const prismGradient = [
    `radial-gradient(78% 58% at ${spotX}% ${spotY}%, rgba(255,255,255,${specHi.toFixed(3)}) 0%, rgba(255,255,255,${specMid.toFixed(3)}) 24%, transparent 50%)`,
    `conic-gradient(from ${angleDeg}deg at 50% 50%, rgba(255,255,255,${(spec * (isLight ? 0.24 : 0.2)).toFixed(3)}) 0deg, rgba(125,211,252,${(caAlpha * 0.85).toFixed(3)}) 68deg, transparent 132deg, rgba(255,255,255,${(spec * (isLight ? 0.12 : 0.1)).toFixed(3)}) 185deg, rgba(196,181,253,${(caAlpha * 0.78).toFixed(3)}) 265deg, rgba(253,186,116,${(caAlpha * 0.45).toFixed(3)}) 320deg, rgba(255,255,255,${(spec * (isLight ? 0.24 : 0.2)).toFixed(3)}) 360deg)`,
  ].join(", ");

  // Opposite-edge internal caustic bounce matching Chromium's directional caustic projection
  const causticAlpha = clamp((ior - 1) * 0.09 + scale * 0.04, 0.04, 0.22);
  const causticCool = isLight
    ? `rgba(99,102,241,${(causticAlpha * 0.42).toFixed(3)})`
    : `rgba(186,230,253,${(causticAlpha * 0.82).toFixed(3)})`;
  const causticWarm = isLight
    ? `rgba(15,23,42,${(causticAlpha * 0.2).toFixed(3)})`
    : `rgba(255,255,255,${(causticAlpha * 0.56).toFixed(3)})`;
  const causticGradient = `radial-gradient(64% 52% at ${causticX}% ${causticY}%, ${causticWarm} 0%, ${causticCool} 22%, transparent 52%)`;

  const bevelLipHi = clamp((isLight ? 0.58 : 0.52) + spec * 0.28, 0.25, 0.94);
  const bevelLipShade = isLight ? "rgba(15,23,42,0.2)" : "rgba(255,255,255,0.09)";
  const bevelGradient = [
    `conic-gradient(from ${angleDeg}deg at 50% 50%`,
    `rgba(255,255,255,${bevelLipHi.toFixed(3)}) 0deg`,
    `rgba(125,211,252,${(caAlpha * 0.95).toFixed(3)}) 52deg`,
    `${bevelLipShade} 125deg`,
    `rgba(255,255,255,${(bevelLipHi * 0.56).toFixed(3)}) 188deg`,
    `rgba(251,146,60,${(caAlpha * 0.72).toFixed(3)}) 258deg`,
    `rgba(196,181,253,${(caAlpha * 0.76).toFixed(3)}) 308deg`,
    `rgba(255,255,255,${bevelLipHi.toFixed(3)}) 360deg)`,
  ].join(", ");

  const rimShadows = [
    `inset 0 1px 0 rgba(255,255,255,${clamp((isLight ? 0.52 : 0.28) + spec * 0.34, 0.2, 0.88).toFixed(2)})`,
    isLight
      ? `inset 0 -1px 1.5px rgba(15,23,42,${clamp(0.11 + spec * 0.06, 0.08, 0.19).toFixed(2)})`
      : `inset 0 -1px 1px rgba(255,255,255,${clamp(0.08 + spec * 0.12, 0.06, 0.26).toFixed(2)})`,
    `inset 0 0 ${Math.round(bezelPx * 0.65)}px ${isLight ? "rgba(15,23,42," + clamp(0.05 + spec * 0.04, 0.04, 0.11).toFixed(2) + ")" : "rgba(255,255,255," + clamp(0.07 + spec * 0.11, 0.05, 0.28).toFixed(2) + ")"}`,
  ];
  if (caAlpha > 0.01) {
    rimShadows.push(
      `inset 1.5px 0 3px rgba(56,189,248,${caAlpha.toFixed(3)})`,
      `inset -1.5px 0 3px rgba(251,146,60,${(caAlpha * 0.75).toFixed(3)})`
    );
  }

  const meniscusDepthAlpha = clamp(0.08 + (thickness / 320) * 0.16, 0.08, 0.24);
  const meniscusShadow = isLight
    ? `inset 0 0 ${Math.max(8, Math.round(bezelPx * 0.9))}px rgba(15,23,42,${(meniscusDepthAlpha * 0.58).toFixed(3)}), inset 0 1.5px 0 rgba(255,255,255,0.72)`
    : `inset 0 0 ${Math.max(8, Math.round(bezelPx * 0.9))}px rgba(255,255,255,${(meniscusDepthAlpha * 0.75).toFixed(3)}), inset 0 -2px ${Math.max(6, Math.round(bezelPx * 0.55))}px rgba(2,6,23,${(meniscusDepthAlpha * 1.15).toFixed(3)})`;

  const grainOpacity = Number(clamp(grain * 0.22, 0, 0.22).toFixed(3));

  return {
    engine,
    baseBackdropFilter,
    rimBackdropFilter,
    innerMeniscusFilter,
    rimScale,
    meniscusScale,
    parallaxX,
    parallaxY,
    bezelPx,
    prismGradient,
    causticGradient,
    bevelGradient,
    rimBoxShadow: rimShadows.join(", "),
    meniscusShadow,
    ringBorderWidthPx,
    grainOpacity,
    prefersWebkitMask: profile.prefersWebkitMask,
  };
}
