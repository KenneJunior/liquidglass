/**
 * ============================================================
 * LIQUID GLASS LIBRARY (v4 - TypeScript Edition)
 * ============================================================
 *
 * A high-performance glass morphism (glassmorphism) effects library that uses SVG filters
 * to create realistic refractive glass surfaces with physics-based animations.
 *
 * Features:
 * - Real-time refraction and displacement mapping using SVG filters
 * - Physics-based spring animations for smooth pointer following
 * - Responsive design with resize observer support
 * - GPU-accelerated 3D transforms and backdrop filters
 * - Mobile device orientation support for gyroscope-based interactions
 * - Reduced motion preference detection for accessibility
 * - Optional ripple effects with customizable appearance
 * - CSS variable configuration for runtime customization
 * - Filter caching for improved performance with multiple elements
 *
 * @example
 * // Initialize with default settings
 * LiquidGlass.init('.glass-effects');
 *
 * // Initialize with custom options
 * LiquidGlass.init('.glass-effects', {
 *   refractiveIndex: 1.8,
 *   glassThickness: 150,
 *   maxTilt: 10
 * });
 *
 * // Add a ripple effects on click
 * element.addEventListener('click', (e) => {
 *   LiquidGlass.addRipple(element, e);
 * });
 */

export { LiquidGlass } from "./api/api.ts";
export { LiquidGlassSlider } from "./components/slider.ts";
export { LiquidGlassSwitch } from "./components/switch.ts";
export { LiquidGlassSurface } from "./components/surface.ts";
export { LiquidGlassCircle } from "./components/circle.ts";
export { LiquidGlassPill } from "./components/pill.ts";
export { LiquidGlassCard } from "./components/card.ts";
export { LiquidGlassSegmented } from "./components/segmented.ts";
export { LiquidGlassDock } from "./components/dock.ts";
export { LiquidGlassMenu } from "./components/menu.ts";
export { LiquidGlassInput } from "./components/input.ts";
export { LiquidGlassKnob } from "./components/knob.ts";

export {
  buildGlassFilterAsync,
  GlassFilterBuilder,
  sharedFilterBuilder,
} from "./components/filters.ts";
export { MathUtils } from "./core/Mathutils.ts";
export { Spring } from "./core/Spring.ts";
export {
  DEFAULT_PRESET_CATEGORY,
  normalizePresetCategory,
  parsePresetTags,
  collectPresetCategoryCounts,
  collectPresetTagCounts,
  filterCustomPresetEntries,
  computeIntensityProfile,
  buildAmbientOrbBackground,
} from "./core/PresetUtils.ts";

export type {
  CustomPresetRecord,
  PresetFilterOptions,
  OpticalIntensitySnapshot,
} from "./core/PresetUtils.ts";

export type {
  GlowPulseOptions,
  GlowPulseInstance,
} from "./api/api.ts";

export type {
  GlassShape,
  LiquidGlassOptions,
  CircleOptions,
  PillOptions,
  CardOptions,
  SliderOptions,
  SwitchOptions,
  SegmentedItem,
  SegmentedOptions,
  DockItem,
  DockOptions,
  MenuItem,
  MenuOptions,
  InputOptions,
  KnobOptions,
  RippleOptions,
  ShatterOptions,
} from "./types/Types.ts";
