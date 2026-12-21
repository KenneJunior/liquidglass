/**
 * CSS variable resolution and optical map cache signature helpers for `LiquidGlassSurface`.
 * Performs a single `getComputedStyle()` read per sync instead of 18 separate calls.
 */

import type {
  GlassShape,
  LiquidGlassOptions,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { serializeOpticalMapKey } from "../core/LruCache.ts";
import {
  getRuntimeResolvedTier,
  isReducedMotionActive,
} from "../core/PerformanceUtils.ts";
import {
  computeEcoRefractionProfile,
  computeScaledBakeDimensions,
} from "../core/RefractionFallback.ts";

function readCssNumber(
  cs: CSSStyleDeclaration,
  prop: string,
  fallback: number
): number {
  const raw = cs.getPropertyValue(prop).trim();
  if (raw === "") return fallback;
  const parsed = parseFloat(raw);
  return Number.isNaN(parsed) ? fallback : parsed;
}

export interface SurfaceDefaults {
  shape: GlassShape;
  domeCurvature?: number;
  cornerSmoothing: number;
  tiltStiffness: number;
  tiltDamping: number;
}

export function resolveSurfaceOptions(
  el: HTMLElement,
  jsOptions: LiquidGlassOptions,
  defaults: SurfaceDefaults
): ResolvedSurfaceFilterOptions {
  const cs = getComputedStyle(el);
  const rawCurvature = cs.getPropertyValue("--lg-dome-curvature").trim();
  const parsedCurvature =
    rawCurvature !== "" ? parseFloat(rawCurvature) : undefined;
  const domeCurvature =
    parsedCurvature !== undefined && !Number.isNaN(parsedCurvature)
      ? parsedCurvature
      : jsOptions.domeCurvature ?? defaults.domeCurvature;

  return {
    shape: defaults.shape,
    domeCurvature,
    cornerSmoothing: readCssNumber(
      cs,
      "--lg-corner-smoothing",
      jsOptions.cornerSmoothing ?? defaults.cornerSmoothing
    ),
    refractiveIndex: readCssNumber(
      cs,
      "--lg-refractive-index",
      jsOptions.refractiveIndex ?? 1.6
    ),
    glassThickness: readCssNumber(
      cs,
      "--lg-glass-thickness",
      jsOptions.glassThickness ?? 120
    ),
    bezelWidth: readCssNumber(
      cs,
      "--lg-bezel-width",
      jsOptions.bezelWidth ?? 28
    ),
    refractionScale: readCssNumber(
      cs,
      "--lg-refraction-scale",
      jsOptions.refractionScale ?? 1.2
    ),
    specularAlpha: readCssNumber(
      cs,
      "--lg-specular-alpha",
      jsOptions.specularAlpha ?? 0.75
    ),
    maxTilt: readCssNumber(cs, "--lg-max-tilt", jsOptions.maxTilt ?? 0),
    tiltStiffness: readCssNumber(
      cs,
      "--lg-tilt-stiffness",
      jsOptions.tiltStiffness ?? defaults.tiltStiffness
    ),
    tiltDamping: readCssNumber(
      cs,
      "--lg-tilt-damping",
      jsOptions.tiltDamping ?? defaults.tiltDamping
    ),
    reducedMotion: jsOptions.reducedMotion ?? isReducedMotionActive(),
    aberration: readCssNumber(
      cs,
      "--lg-aberration",
      jsOptions.aberration ?? 0
    ),
    magneticPull: readCssNumber(
      cs,
      "--lg-magnetic-pull",
      jsOptions.magneticPull ?? 0
    ),
    elasticity: readCssNumber(
      cs,
      "--lg-elasticity",
      jsOptions.elasticity ?? 0
    ),
    hoverGlow: readCssNumber(cs, "--lg-hover-glow", jsOptions.hoverGlow ?? 0),
    caustics: readCssNumber(cs, "--lg-caustics", jsOptions.caustics ?? 0),
    backdrop: {
      blur: readCssNumber(cs, "--lg-blur", jsOptions.backdrop?.blur ?? 0),
      saturation: readCssNumber(
        cs,
        "--lg-saturation",
        jsOptions.backdrop?.saturation ?? 1
      ),
      brightness: readCssNumber(
        cs,
        "--lg-brightness",
        jsOptions.backdrop?.brightness ?? 1.0
      ),
      grain: readCssNumber(cs, "--lg-grain", jsOptions.backdrop?.grain ?? 0),
    },
  };
}

export function computeSurfaceBakeSignature(
  el: HTMLElement,
  opts: ResolvedSurfaceFilterOptions,
  W: number,
  H: number,
  R: number
): string {
  const maskUrl = el.getAttribute("data-lg-mask");
  const requested = opts.shape;
  let shape: "circle" | "pill" | "card" = "card";
  if (requested === "circle" || requested === "pill" || requested === "card") {
    shape = requested;
  } else {
    const minHalf = Math.min(W, H) * 0.5;
    if (R >= minHalf - 1.5) {
      shape = Math.abs(W - H) <= 2 ? "circle" : "pill";
    }
  }
  const profile = computeEcoRefractionProfile(getRuntimeResolvedTier());
  const { bakeW, bakeH, scaleX, scaleY } = computeScaledBakeDimensions(
    W,
    H,
    profile
  );
  const avgScale = (scaleX + scaleY) * 0.5;
  const glassThickness =
    avgScale < 0.999
      ? Math.max(8, opts.glassThickness * avgScale)
      : opts.glassThickness;
  const bezelWidth =
    avgScale < 0.999
      ? Math.max(4, opts.bezelWidth * avgScale)
      : opts.bezelWidth;

  return serializeOpticalMapKey({
    tier: profile.tier,
    bakeW,
    bakeH,
    radius: R * avgScale,
    shape,
    curvature: opts.domeCurvature,
    cornerSmoothing: opts.cornerSmoothing,
    refractiveIndex: opts.refractiveIndex,
    glassThickness,
    bezelWidth,
    maskUrl,
  });
}
