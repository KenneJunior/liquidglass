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
export { LiquidGlassButton } from "./components/button.ts";
export { LiquidGlassToast } from "./components/toast.ts";
export { LiquidGlassModal } from "./components/modal.ts";
export { LiquidGlassSplitAction } from "./components/splitAction.ts";
export { LiquidGlassSlideConfirm } from "./components/slideConfirm.ts";
export { LiquidGlassSelectMenu } from "./components/selectMenu.ts";
export { LiquidGlassDropdownMenu } from "./components/dropdownMenu.ts";
export { LiquidGlassPopoverMenu } from "./components/popoverMenu.ts";
export { LiquidGlassExpandableCard } from "./components/expandableCard.ts";
export { LiquidGlassNavPill } from "./components/navPill.ts";
export { LiquidGlassNavbar } from "./components/navbar.ts";
export { LiquidGlassToolbar } from "./components/toolbar.ts";
export { LiquidGlassBottomSheet } from "./components/bottomSheet.ts";
export { LiquidGlassTooltip } from "./components/tooltip.ts";
export { LiquidGlassTabs } from "./components/tabs.ts";
export { LiquidGlassMetaballCluster } from "./effects/MetaballCluster.ts";

export {
  buildGlassFilterAsync,
  GlassFilterBuilder,
  releaseFilterResult,
  sharedFilterBuilder,
} from "./components/filters.ts";
export { MathUtils } from "./core/Mathutils.ts";
export {
  Spring,
  SPRING_PRESETS,
  resolveSpringPreset,
  sampleDampedSpring,
  toSpringTuple,
} from "./core/Spring.ts";
export type { SpringPresetName, SpringPresetSpec } from "./core/Spring.ts";
export {
  normalizeSnapPoints,
  computeSheetSnapTarget,
  computeTooltipPosition,
  stepTabIndex,
  boundaryTabIndex,
} from "./core/PrimitivesUtils.ts";
export type {
  TooltipPlacement,
  RectLike,
  SheetSnapResult,
  TooltipPositionResult,
} from "./core/PrimitivesUtils.ts";
export {
  LruCache,
  OpticalMapCache,
  isBlobObjectUrl,
  safeRevokeObjectUrl,
  serializeOpticalMapKey,
} from "./core/LruCache.ts";
export type {
  LruCacheStats,
  OpticalShapeKind,
  OpticalTierKind,
  OpticalMapKeyInput,
  OpticalMapCacheStats,
  OpticalMapLease,
  OpticalMapCacheOptions,
} from "./core/LruCache.ts";
export {
  DEFAULT_LIGHT_SOURCE,
  computeCausticProjection,
  computeCausticLayerCss,
} from "./core/CausticsUtils.ts";
export type {
  LightSourceState,
  CausticProjectionInput,
  CausticProjectionResult,
  CausticLayerCss,
} from "./core/CausticsUtils.ts";
export {
  computeNavbarScrollState,
  resolveToolbarPlacement,
  stepToolbarFocusIndex,
} from "./core/ChromeUtils.ts";
export type {
  NavbarScrollInput,
  NavbarScrollState,
  ToolbarPlacementResult,
} from "./core/ChromeUtils.ts";
export {
  NAVPILL_LIQUID_SPRINGS,
  createNavPillScrollState,
  stepNavPillScrollState,
  computeNavPillMorphFrame,
  computeNavPillWidthSpringParams,
  computeNavPillLengthStretch,
  computeNavPillProgressFromWidth,
  computeNavPillExpandedWidth,
  resolveCollapsedIcon,
  stepNavPillFocusIndex,
  boundaryNavPillFocusIndex,
} from "./core/NavPillUtils.ts";
export type {
  NavPillItemDescriptor,
  NavPillScrollTrackerState,
  NavPillScrollConfig,
  NavPillScrollAction,
  NavPillScrollStepResult,
  NavPillMorphFrame,
  NavPillWidthSpringMode,
  CollapsedIconResolution,
} from "./core/NavPillUtils.ts";
export {
  DEFAULT_PERF_CONFIG,
  normalizePerformanceMode,
  createAutoTierState,
  evaluateAutoPerformanceTier,
  parseRgbaColor,
  compositeOverBackdrop,
  evaluateWcagContrast,
  autoTuneContrastPair,
  auditGlassContrastPalette,
  getRuntimePerformanceMode,
  getRuntimeResolvedTier,
  isEcoTierActive,
  getRuntimeReducedMotionOverride,
  isReducedMotionActive,
} from "./core/PerformanceUtils.ts";
export type {
  PerformanceMode,
  ResolvedPerformanceTier,
  PerformanceEvaluatorConfig,
  AutoTierEvaluatorState,
  PerformanceSnapshot,
  WcagEvaluation,
  ContrastAutoTuneResult,
  ContrastAuditRow,
  ContrastAuditSummary,
} from "./core/PerformanceUtils.ts";
export {
  evaluateMetaballField,
  bakeMetaballOpticalBuffers,
  countConnectedDropletGroups,
  stepDropletPhysics,
} from "./core/MetaballUtils.ts";
export {
  DEFAULT_PRESET_CATEGORY,
  PRESET_SHARE_SCHEMA,
  PRESET_SHARE_PARAM,
  normalizePresetCategory,
  parsePresetTags,
  collectPresetCategoryCounts,
  collectPresetTagCounts,
  filterCustomPresetEntries,
  computeIntensityProfile,
  encodePresetSharePayload,
  decodePresetSharePayload,
  buildPresetShareUrl,
  extractPresetTokenFromUrl,
} from "./core/PresetUtils.ts";
export {
  computeEcoRefractionProfile,
  computeScaledBakeDimensions,
  detectBackdropEngine,
  describeSimulatedEngine,
  getFallbackEngineProfile,
  computeFallbackLensStyle,
  getForceFallbackPreview,
  setForceFallbackPreview,
  getSimulatedBackdropEngine,
  setSimulatedBackdropEngine,
  resolveEffectiveBackdropEngine,
  shouldUseFallbackBackdrop,
} from "./core/RefractionFallback.ts";
export type {
  BackdropEngine,
  SimulatedBackdropEngine,
  EcoRefractionProfile,
  FallbackThemeMode,
  FallbackEngineProfile,
  FallbackLensInput,
  FallbackLensStyle,
} from "./core/RefractionFallback.ts";
export {
  BUTTON_SIZE_METRICS,
  MODAL_SIZE_MAP,
  DEFAULT_STAGE_BACKDROP_MODE,
  STAGE_BACKDROP_ORDER,
  STAGE_BACKDROP_PRESETS,
  TOAST_LIQUID_SPRINGS,
  DOCK_LIQUID_SPRINGS,
  MENU_LIQUID_SPRINGS,
  MODAL_LIQUID_SPRINGS,
  SEGMENTED_LIQUID_SPRINGS,
  SPLIT_ACTION_LIQUID_SPRINGS,
  SLIDE_CONFIRM_LIQUID_SPRINGS,
  POPOVER_LIQUID_SPRINGS,
  resolveButtonMetrics,
  resolveButtonVariantStyle,
  resolveToastToneStyle,
  computeToastEvictions,
  computeToastStackTransition,
  computeDockPressImpulse,
  computeMenuMorphGeometry,
  computeMenuHighlightStretch,
  computeModalLockedBounce,
  computeSegmentedDragTarget,
  computeSplitMergeGeometry,
  computeSlideConfirmProgress,
  shouldConfirmSlide,
  computeFloatingMenuPlacement,
  resolveModalDimensions,
  normalizeStageBackdropMode,
  parseRgbColor,
  relativeLuminance,
  contrastRatio,
  isLightCssColor,
  resolveContrastForeground,
} from "./core/ComponentUtils.ts";
export type {
  ToastTransitionPhase,
  ToastStackTransitionSpec,
  DockPressImpulse,
  MenuMorphInput,
  MenuMorphGeometry,
  ModalLockedBounce,
  SegmentedMetric,
  SegmentedDragTarget,
  SplitMergeInput,
  SplitMergeGeometry,
  FloatingPlacementInput,
  FloatingPlacementResult,
} from "./core/ComponentUtils.ts";
export {
  ALPHA_MASK_PRESETS,
  escapeXmlText,
  svgToMaskDataUrl,
  computeTypographyFontSize,
  createPresetMaskSvg,
  createPresetMaskUrl,
  createTypographyMaskSvg,
  createTypographyMaskUrl,
  normalizeSvgMaskMarkup,
} from "./core/AlphaMaskUtils.ts";
export {
  cloneStockAssets,
  computeStockStats7D,
  computeSmoothSplinePath,
  computeStockChartScene,
  findNearestChartIndex,
  stepSimulatedMarketTick,
} from "./core/StockChartUtils.ts";
export type {
  StockPricePoint,
  StockCardAsset,
  StockStats7D,
  ChartBounds,
  ChartCoordinatePoint,
  ChartGridTick,
  StockChartSeriesLayout,
  StockChartScene,
} from "./core/StockChartUtils.ts";

export type {
  AlphaMaskCategory,
  AlphaMaskIconId,
  AlphaMaskBadgeId,
  AlphaMaskShapeId,
  AlphaMaskPresetId,
  AlphaMaskPreset,
  TypographyMaskOptions,
} from "./core/AlphaMaskUtils.ts";

export type {
  MetaballMotionMode,
  MetaballDroplet,
  MetaballSample,
  MetaballOpticalBuffers,
  MetaballPhysicsOptions,
} from "./core/MetaballUtils.ts";

export type {
  CustomPresetRecord,
  PresetFilterOptions,
  OpticalIntensitySnapshot,
  SharedPresetPayload,
} from "./core/PresetUtils.ts";

export type {
  GlowPulseOptions,
  GlowPulseInstance,
} from "./api/api.ts";

export {
  computeTiltSpringProfile,
  computeHoverProximityWeight,
  computeSafeChromaticSpread,
} from "./core/OpticsMath.ts";
export type { TiltSpringProfile } from "./core/OpticsMath.ts";

export {
  LiquidGlassHostElement,
  LiquidGlassCardElement,
  LiquidGlassPillElement,
  LiquidGlassCircleElement,
  LiquidGlassSliderElement,
  LiquidGlassSwitchElement,
  LiquidGlassSegmentedElement,
  LiquidGlassDockElement,
  LiquidGlassMenuElement,
  LiquidGlassInputElement,
  LiquidGlassKnobElement,
  LiquidGlassButtonElement,
  LiquidGlassToastElement,
  LiquidGlassModalElement,
  LiquidGlassSplitActionElement,
  LiquidGlassSlideConfirmElement,
  LiquidGlassSelectMenuElement,
  LiquidGlassDropdownMenuElement,
  LiquidGlassPopoverMenuElement,
  LiquidGlassExpandableCardElement,
  LiquidGlassMetaballsElement,
  LiquidGlassNavbarElement,
  LiquidGlassToolbarElement,
  LiquidGlassBottomSheetElement,
  LiquidGlassTooltipElement,
  LiquidGlassTabsElement,
  parseSurfaceAttributes,
  defineLiquidGlassElements,
  enableAutoHydration,
} from "./integrations/elements.ts";

export {
  liquidGlassRef,
  liquidGlassCardRef,
  liquidGlassPillRef,
  liquidGlassCircleRef,
  liquidGlassSliderRef,
  liquidGlassSwitchRef,
  liquidGlassSegmentedRef,
  liquidGlassDockRef,
  liquidGlassMenuRef,
  liquidGlassInputRef,
  liquidGlassKnobRef,
  liquidGlassButtonRef,
  liquidGlassToastRef,
  liquidGlassModalRef,
  liquidGlassSplitActionRef,
  liquidGlassSlideConfirmRef,
  liquidGlassSelectMenuRef,
  liquidGlassDropdownMenuRef,
  liquidGlassPopoverMenuRef,
  liquidGlassExpandableCardRef,
  liquidGlassMetaballsRef,
  liquidGlassNavbarRef,
  liquidGlassToolbarRef,
  liquidGlassBottomSheetRef,
  liquidGlassTooltipRef,
  liquidGlassTabsRef,
  createLiquidGlassHooks,
} from "./integrations/react.ts";
export type {
  ReactHooksApi,
  ReactCleanupRefCallback,
} from "./integrations/react.ts";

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
  ButtonVariant,
  ButtonSize,
  ButtonOptions,
  ToastTone,
  ToastPosition,
  ToastItemOptions,
  ToastOptions,
  ModalSize,
  ModalOptions,
  SplitActionOptions,
  SlideConfirmOptions,
  SelectMenuOption,
  SelectMenuOptions,
  DropdownMenuItem,
  DropdownMenuOptions,
  PopoverMenuItem,
  PopoverMenuOptions,
  ExpandableCardOptions,
  NavPillItem,
  NavPillLabelMode,
  NavPillAlign,
  NavPillOptions,
  NavbarLinkItem,
  NavbarOptions,
  ToolbarActionItem,
  ToolbarOptions,
  BottomSheetOptions,
  TooltipOptions,
  TabItem,
  TabsVariant,
  TabsOptions,
  MetaballDropletInput,
  MetaballClusterOptions,
  StageBackdropMode,
  RippleOptions,
  ShatterOptions,
} from "./types/Types.ts";
