/**
 * Pure, DOM-free core utilities for Liquid Glass.
 * Import from `@kennejunior/liquidglass/core` for a lightweight tree-shakeable subset.
 */

export {
  LruCache,
  OpticalMapCache,
  isBlobObjectUrl,
  safeRevokeObjectUrl,
  serializeOpticalMapKey,
} from "./LruCache.ts";
export type {
  LruCacheStats,
  OpticalShapeKind,
  OpticalTierKind,
  OpticalMapKeyInput,
  OpticalMapCacheStats,
  OpticalMapLease,
  OpticalMapCacheOptions,
} from "./LruCache.ts";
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
  getFallbackEngineProfile,
  computeFallbackLensStyle,
  getForceFallbackPreview,
  setForceFallbackPreview,
} from "./RefractionFallback.ts";
export type {
  BackdropEngine,
  EcoRefractionProfile,
  FallbackThemeMode,
  FallbackEngineProfile,
  FallbackLensInput,
  FallbackLensStyle,
} from "./RefractionFallback.ts";
export {
  computeTiltSpringProfile,
  computeHoverProximityWeight,
  computeSafeChromaticSpread,
} from "./OpticsMath.ts";
export type { TiltSpringProfile } from "./OpticsMath.ts";
export {
  Spring,
  SPRING_PRESETS,
  resolveSpringPreset,
  sampleDampedSpring,
  toSpringTuple,
} from "./Spring.ts";
export type { SpringPresetName, SpringPresetSpec } from "./Spring.ts";
export {
  normalizeSnapPoints,
  computeSheetSnapTarget,
  computeTooltipPosition,
  stepTabIndex,
  boundaryTabIndex,
} from "./PrimitivesUtils.ts";
export type {
  TooltipPlacement,
  RectLike,
  SheetSnapResult,
  TooltipPositionResult,
} from "./PrimitivesUtils.ts";
export { MathUtils } from "./Mathutils.ts";
export {
  resolveShatterMode,
  buildShapeBoundaryPolygon,
  computePolygonMetrics,
  computeSignedArea,
  pointInConvexPolygon,
  clampImpactPoint,
  generateImpactSeeds,
  computeVoronoiCells,
  toClipPathPolygon,
  toSvgPoints,
  buildCrackLines,
  computeGlintIntensity,
  initializeShardStates,
  stepShardPhysics,
  generateMicroSplinters,
  stepMicroSplinters,
} from "./ShatterUtils.ts";
export type {
  Point2D,
  ShatterMode,
  VoronoiCell,
  CrackSegment,
  MicroSplinter,
  ShardMotionConfig,
  ShardPhysicsState,
} from "./ShatterUtils.ts";
export {
  computeOptimalWorkerCount,
  shouldUseChromaticFilter,
  shouldPauseAmbientMotion,
  shouldDisableShardBackdropFilter,
  sharedRafTicker,
  sharedResizeObserver,
  getSharedGrainTextureUrl,
  isAmbientMotionPaused,
} from "./RuntimeScheduler.ts";
export type { TickerCallback } from "./RuntimeScheduler.ts";

