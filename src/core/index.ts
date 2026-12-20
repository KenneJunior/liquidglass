/**
 * Pure, DOM-free core utilities for Liquid Glass.
 * Import from `@kennejunior/liquidglass/core` for a lightweight tree-shakeable subset.
 */

export { LruCache } from "./LruCache.ts";
export type { LruCacheStats } from "./LruCache.ts";
export {
  DEFAULT_LIGHT_SOURCE,
  computeCausticProjection,
  computeCausticLayerCss,
} from "./CausticsUtils.ts";
export type {
  LightSourceState,
  CausticProjectionInput,
  CausticProjectionResult,
  CausticLayerCss,
} from "./CausticsUtils.ts";
export {
  computeNavbarScrollState,
  resolveToolbarPlacement,
  stepToolbarFocusIndex,
} from "./ChromeUtils.ts";
export type {
  NavbarScrollInput,
  NavbarScrollState,
  ToolbarPlacementResult,
} from "./ChromeUtils.ts";
export {
  computeEcoRefractionProfile,
  computeScaledBakeDimensions,
  detectBackdropEngine,
  computeFallbackLensStyle,
  getForceFallbackPreview,
  setForceFallbackPreview,
} from "./RefractionFallback.ts";
export type {
  BackdropEngine,
  EcoRefractionProfile,
  FallbackLensInput,
  FallbackLensStyle,
} from "./RefractionFallback.ts";
export {
  computeTiltSpringProfile,
  computeHoverProximityWeight,
  computeSafeChromaticSpread,
} from "./OpticsMath.ts";
export type { TiltSpringProfile } from "./OpticsMath.ts";
export { Spring } from "./Spring.ts";
export { MathUtils } from "./Mathutils.ts";
