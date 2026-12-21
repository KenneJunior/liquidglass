/**
 * Supported optical glass shape geometries.
 * - `auto`: Infers circle / pill / card from element dimensions and border-radius
 * - `circle`: Exact radial spherical/dome lens math
 * - `pill`: Exact stadium/capsule spine SDF and continuous end-cap refraction
 * - `card`: Architectural rounded-rect / continuous squircle SDF
 */
export type GlassShape = "auto" | "circle" | "pill" | "card";

/**
 * Configuration options for LiquidGlass surfaces
 *
 * All properties are optional and will fall back to sensible defaults or CSS variables.
 */
export interface LiquidGlassOptions {
  /** Optical geometry preset. Default: 'auto' */
  shape?: GlassShape;

  /**
   * Lens curvature exponent for surface profile (higher = sharper rim, flatter center).
   * Circles/pills default to a smoother dome (~2.2–2.6); cards default to ~4.0.
   */
  domeCurvature?: number;

  /**
   * Continuous corner smoothing (squircle exponent >= 2) for cards.
   * 2 = circular arc corners, 2.8–3.5 = iOS-style continuous squircle. Default: 2.6
   */
  cornerSmoothing?: number;

  /** Refractive index of the glass material (affects refraction intensity). Default: 1.6 */
  refractiveIndex?: number;

  /** Virtual glass thickness in pixels (affects displacement map). Default: 120 */
  glassThickness?: number;

  backdrop?: {
    /** Amount of background blur (stdDeviation for feGaussianBlur). Default: 0.6 */
    blur?: number;

    /** Color saturation multiplier (1 = normal, >1 = vibrant). Default: 1.35 */
    saturation?: number;

    /** Brightness multiplier (1 = normal, <1 = darker, >1 = brighter). Default: 1.0 */
    brightness?: number;

    /** Etched / sandblasted micro-noise grain intensity (0-1). Default: 0 */
    grain?: number;

    /** Respect system prefers-reduced-motion setting. Default: false */
    reducedMotion?: boolean;
  };
  /** Width of the glass bezel/border in pixels. Default: 28 */
  bezelWidth?: number;

  /** Global scale multiplier for refraction intensity. Default: 1.2 */
  refractionScale?: number;

  /** Alpha (opacity) value for the specular highlight (0-1). Default: 0.75 */
  specularAlpha?: number;

  /** Maximum tilt angle in degrees when tilting based on pointer. Default: 7 */
  maxTilt?: number;

  /** Spring stiffness for hover 3D tilt (higher = snappier). Default: 180 (150 on cards) */
  tiltStiffness?: number;

  /** Spring damping for hover 3D tilt transitions (higher = smoother viscous glide). Default: 25 */
  tiltDamping?: number;

  /** Respect system prefers-reduced-motion setting. Default: false */
  reducedMotion?: boolean;

  /** Enable the ambient orb effects following the pointer. Default: true */
  enableOrb?: boolean;

  /** Color of the orb as an rgba() string. Default: soft indigo glow ('rgba(165,180,252,0.42)') */
  orbColor?: string;

  /** Enable mobile device orientation (gyroscope) support. Default: true */
  enableMobileSupport?: boolean;

  /** Intensity of the RGB split / Chromatic Aberration. Default: 0.05 */
  aberration?: number;
  /** Maximum distance in pixels the element will move towards the cursor. Default: 15 */
  magneticPull?: number;
  /** Fluid press squish & drag stretch intensity multiplier (0 = off, 1 = standard, 2.5 = extreme). Default: 1 */
  elasticity?: number;
  /** Hover glow halo & rim boost intensity multiplier (0 = off, 1 = standard, 2.5 = extreme). Default: 1 */
  hoverGlow?: number;
  /** Intensity of live transmitted caustic light projections (0 = off, 0.85 = subtle, 2.5 = vivid). Default: 0.65 */
  caustics?: number;
}

/** Configuration options tailored for LiquidGlassCircle */
export interface CircleOptions extends Omit<LiquidGlassOptions, "shape"> {
  /** Optional explicit diameter in px (sets element width/height if provided) */
  diameter?: number;
  /** Spherical dome curvature exponent. Default: 2.2 */
  domeCurvature?: number;
}

/** Configuration options tailored for LiquidGlassPill */
export interface PillOptions extends Omit<LiquidGlassOptions, "shape"> {
  /** Balance 3D tilt across major/minor pill axes so wide pills don't over-pitch. Default: true */
  axisTiltBalance?: boolean;
  /** Capsule dome curvature exponent. Default: 2.5 */
  domeCurvature?: number;
}

/** Configuration options tailored for LiquidGlassCard */
export interface CardOptions extends Omit<LiquidGlassOptions, "shape"> {
  /** Explicit corner radius in px (falls back to CSS border-radius) */
  borderRadius?: number;
  /** Continuous squircle corner exponent (2 = circular, 2.8 = continuous). Default: 2.8 */
  cornerSmoothing?: number;
}

/**
 * Normalized options accepted by GlassFilterBuilder and buildGlassFilterAsync
 */
export type ResolvedSurfaceFilterOptions = Required<
  Omit<
    LiquidGlassOptions,
    | "enableOrb"
    | "orbColor"
    | "enableMobileSupport"
    | "shape"
    | "domeCurvature"
    | "cornerSmoothing"
    | "elasticity"
    | "hoverGlow"
    | "tiltStiffness"
    | "tiltDamping"
    | "caustics"
  >
> & {
  shape?: GlassShape;
  domeCurvature?: number;
  cornerSmoothing?: number;
  elasticity?: number;
  hoverGlow?: number;
  tiltStiffness?: number;
  tiltDamping?: number;
  caustics?: number;
};

/**
 * Internal result of a built/cached glass filter
 * Used to track SVG filter elements and their properties
 */
export interface FilterCacheResult {
  /** Unique ID of the SVG filter element */
  id: string;

  /** Maximum displacement magnitude from the displacement map */
  maxDisp: number;

  /** Maximum safe SVG feDisplacementMap scale for the element's dimensions */
  maxSafeScale: number;

  /** Reference to the feDisplacementMap element for runtime scale updates */
  mapElR: SVGFEDisplacementMapElement | null;
  mapElG: SVGFEDisplacementMapElement | null;
  mapElB: SVGFEDisplacementMapElement | null;

  offsetR: SVGFEOffsetElement | null;
  offsetB: SVGFEOffsetElement | null;

  /** Whether the SVG filter uses the 3-channel RGB chromatic split topology */
  isChromatic: boolean;

  /** Whether the SVG filter includes the feTurbulence frosted micro-grain stage */
  isFrosted: boolean;

  /** Active primitive topology flags so disabled stages are omitted and detected on toggle */
  hasBlur?: boolean;
  hasSaturation?: boolean;
  hasBrightness?: boolean;
  hasRefraction?: boolean;
  hasSpecular?: boolean;

  /** Quality tier the filter topology and baked maps were constructed for */
  tier: "eco" | "ultra";

  /** Refraction multiplier applied in this tier (1.0 in ultra, 0.78 in eco) */
  refractionMultiplier: number;

  /** Pixel dimensions at which the optical displacement/specular maps were baked */
  bakeWidth: number;
  bakeHeight: number;

  /** Reference to the SVG element containing the filter definition */
  svg: SVGSVGElement;

  /** Synchronously resize SVG filter bounds & feImage boxes to match live element dimensions */
  syncBounds: (width: number, height: number) => void;

  /** Update the dynamic rim specular light direction vector (unit vector lx, ly) */
  setSpecularLight: (lx: number, ly: number) => void;

  /** Update the specular rim opacity slope */
  setSpecularAlpha: (alpha: number) => void;

  /** Update the frosted micro-grain opacity and frequency in place */
  setFrostedGrain: (grain: number, blur: number) => void;

  /**
   * Release this filter's reference-counted lease on its cached displacement/specular maps.
   * Safe and idempotent to call multiple times; call before removing the SVG element.
   */
  release?: () => void;
}


export interface RippleOptions {
  /**
   * Colour of the main radial fill expanding from the origin.
   * Accepts any CSS colour string.
   * Default: 'rgba(255, 255, 255, 0.28)'
   */
  color?: string;

  /**
   * Colour of the bright refraction ring that races ahead of the fill.
   * This is the "edge of the pressure wave" — should be lighter/more opaque
   * than `color`. Default: 'rgba(255, 255, 255, 0.70)'
   */
  ringColor?: string;

  /**
   * Whether to show a sharp specular flash at the exact click point
   * at t=0, simulating the impact moment before the wave expands.
   * Default: true
   */
  originFlash?: boolean;

  /**
   * Colour of the origin flash. Default: 'rgba(255, 255, 255, 0.90)'
   */
  originFlashColor?: string;

  /**
   * How large the ripple grows relative to the element's longest dimension.
   * 2.0 = fills the element exactly, 3.0 = overflows the edges.
   * Default: 2.8
   */
  sizeMultiplier?: number;

  /**
   * Total animation duration in milliseconds. Default: 900
   */
  durationMs?: number;

  /**
   * CSS mix-blend-mode applied to the ripple layer.
   * 'screen' adds light — correct for glass. 'normal' composites flatly.
   * Default: 'screen'
   */
  blendMode?: string;

  /**
   * Whether to render a thin chromatic aberration ring just outside
   * the main wave front — a faint red/blue split matching the library's
   * glass surfaces. Default: true
   */
  aberration?: boolean;

  /**
   * Easing function for the expand animation.
   * Default: 'cubic-bezier(0.16, 1, 0.3, 1)'
   */
  easing?: string;

  /**
   * Starting opacity of the ripple fill. Default: 1
   */
  startOpacity?: number;

  /**
   * Ending opacity of the ripple fill. Default: 0
   */
  endOpacity?: number;

  /**
   * Called when the animation fully completes and all DOM nodes
   * have been cleaned up.
   */
  onComplete?: () => void;
}


/**
 * Configuration for LiquidGlassSlider.
 *
 * Glass physics params fall back to the same defaults as LiquidGlassOptions
 * so sliders feel visually consistent with hover surfaces out of the box.
 */
export interface SliderOptions {
  // ── Glass optics ────────────────────────────────────────────────────────
  /** Refractive index. Default: 1.45 */
  refractiveIndex?: number;
  /** Virtual glass slab depth in px. Default: 80 */
  glassThickness?: number;
  /** Rim transition width in px. Default: 16 */
  bezelWidth?: number;
  /** Global refraction multiplier. Default: 1.2 */
  refractionScale?: number;
  /** Specular highlight opacity 0–1. Default: 0.4 */
  specularAlpha?: number;

  // ── Track geometry ───────────────────────────────────────────────────────
  /** Track total width in px. Default: 330 */
  trackWidth?: number;
  /** Track height in px. Default: 18 */
  trackHeight?: number;
  /** Track fill colour (any CSS gradient or colour). Default: linear-gradient(90deg,#3b82f6,#60a5fa) */
  trackFill?: string;
  /** Optional explicit glow colour for the track fill. Auto-inferred from trackFill if omitted. */
  trackGlowColor?: string;
  /** Track background colour. Default: rgba(255,255,255,0.05) */
  trackBackground?: string;
  /** Render subtle tick marks along the track. Default: false */
  showTicks?: boolean;

  // ── Thumb geometry ───────────────────────────────────────────────────────
  /** Thumb width in px. Default: 90 */
  thumbWidth?: number;
  /** Thumb height in px. Default: 60 */
  thumbHeight?: number;
  /** Thumb corner radius in px. Default: 30 */
  thumbRadius?: number;
  /**
   * Optional solid primary color for the thumb button at rest (e.g. '#ffffff').
   * When provided, the thumb renders solid at rest and smoothly activates
   * Snell-refractive Liquid Glass on hover, click, drag, or keyboard input.
   */
  thumbColor?: string;

  // ── Press behaviour ──────────────────────────────────────────────────────
  /** Scale the thumb springs to on press (squish). Default: 1 */
  pressScale?: number;

  // ── Range & value ────────────────────────────────────────────────────────
  /** Minimum slider value. Default: 0 */
  min?: number;
  /** Maximum slider value. Default: 100 */
  max?: number;
  /** Step increment (0 = continuous). Default: 0 */
  step?: number;
  /** Starting value within [min, max]. Default: 10 */
  value?: number;
  /** Accessible label for screen readers. Default: 'Slider' */
  ariaLabel?: string;

  // ── Value label ──────────────────────────────────────────────────────────
  /**
   * Where to render the live value readout relative to the track.
   * Omit to show no label.
   */
  labelPosition?: "top" | "bottom" | "left" | "right";
  /**
   * When true and labelPosition is 'top' or 'bottom', the label
   * follows the thumb horizontally as it slides — like a tooltip.
   * When false (default) the label stays fixed at the container edge.
   */
  labelSticky?: boolean;
  /**
   * How many decimal places to show. Default: 0 (whole numbers).
   * Set to 1 or 2 for fractional display.
   */
  labelDecimals?: number;
  /** CSS for the label text. Default: '600 13px/1 Inter,sans-serif' */
  labelFont?: string;
  /** Label text colour. Default: 'rgba(255,255,255,0.8)' */
  labelColor?: string;
  /** Gap between label and track/thumb in px. Default: 10 */
  labelGap?: number;
  /**
   * Optional formatter — receives the raw value and returns the
   * string to display. Overrides labelDecimals when provided.
   * @example  formatter: v => `${Math.round(v)}%`
   */
  labelFormatter?: (value: number) => string;

  // ── Callbacks ────────────────────────────────────────────────────────────
  /** Called during interaction/animation with the live value. */
  onChange?: (value: number) => void;
  /** Called once on pointerup or keyboard commit with the final value. */
  onCommit?: (value: number) => void;
}

/**
 * Configuration for LiquidGlassSwitch.
 */
export interface SwitchOptions {
  // ── Glass optics ────────────────────────────────────────────────────────
  /** Default: 1.5 */
  refractiveIndex: number;
  /** Default: 47 */
  glassThickness: number;
  /** Default: 19 */
  bezelWidth: number;
  /** Default: 1.2 */
  refractionScale: number;
  /** Default: 0.5 */
  specularAlpha: number;

  // ── Track geometry ───────────────────────────────────────────────────────
  /** Track outer width in px. Default: 160 */
  trackWidth: number;
  /** Track outer height in px. Default: 67 */
  trackHeight: number;

  // ── Thumb geometry ───────────────────────────────────────────────────────
  /** Thumb width in px. Default: 146 */
  thumbWidth: number;
  /** Thumb height in px. Default: 92 */
  thumbHeight: number;
  /** Thumb corner radius in px. Default: 46 */
  thumbRadius: number;

  /**
   * [R, G, B, A] for the OFF track tint.
   * Default: [255, 255, 255, 0.05]
   */
  colorOff: [number, number, number, number];
  /**
   * [R, G, B, A] for the ON track tint rendered at variable alpha.
   * Default: [139, 92, 246, 0.5]
   */
  colorOn: [number, number, number, number];
  /**
   * Solid primary background color of the thumb button at rest
   * (e.g. '#ffffff', '#818cf8'). Liquid Glass refraction activates
   * when the user hovers or clicks/drags the switch.
   * Default: '#ffffff'
   */
  thumbColor?: string;
  checked: boolean;
  /**
   * HTML string for the OFF-state icon rendered on the thumb.
   * Accepts any inline HTML: SVG markup, a Font Awesome <i> tag,
   * a Lucide <svg>, an emoji, plain text, etc.
   *
   * @example '<i class="fa-solid fa-moon"></i>'
   * @example '<svg viewBox="0 0 24 24">…</svg>'
   */
  iconOff: string;
  /**
   * HTML string for the ON-state icon rendered on the thumb.
   * Same format as iconOff.
   *
   * @example '<i class="fa-solid fa-sun"></i>'
   */
  iconOn: string;
  iconColorOff: string;
  iconColorOn: string;
  /** Size of the icon in px. Applied as font-size (works for both font icons and SVGs via em). */
  iconSize: number;
  /** Optional subtle label or symbol shown on the OFF side of the track behind the thumb. */
  trackLabelOff?: string;
  /** Optional subtle label or symbol shown on the ON side of the track behind the thumb. */
  trackLabelOn?: string;
  /** Accessible aria-label applied to the role="switch" track element. */
  ariaLabel?: string;
  // ── Callbacks ────────────────────────────────────────────────────────────
  /** Fired when the switch commits to a new checked state on release. */
  onChange: (checked: boolean) => void;
}

// ---------- Effect------------------//
/**
 * Options for LiquidGlass.addShatter()
 */
export interface ShatterOptions {
  /**
   * Number of shards to break the element into.
   * More shards = finer, more intricate fracture pattern.
   * Diminishing returns above ~20; DOM cost scales linearly.
   * Default: 12
   */
  shardCount?: number;

  /**
   * Controls whether the shards fly outward (scattered) or
   * crumble in-place (not scattered).
   *
   * - `true`  (default) — each shard launches with a velocity vector
   *   pointing away from the impact point, decelerates under damping,
   *   and drifts downward under gravity. Ideal for dramatic destruction.
   *
   * - `false` — shards stay roughly where they are. They rotate slightly,
   *   scale down a fraction, then fade. Ideal for a subtle "crumble"
   *   effects where you don't want shards leaving the element's footprint.
   *
   * Default: true
   */
  scattered?: boolean;

  /**
   * Initial launch speed in px/s for each shard (scattered mode only).
   * Each shard gets a randomised fraction of this value so they don't
   * all travel the same distance. Default: 480
   */
  velocity?: number;

  /**
   * Downward acceleration in px/s² (scattered mode only).
   * 0 = no gravity, shards fly in straight lines.
   * Default: 900
   */
  gravity?: number;

  /**
   * Spring damping applied to each shard's translation springs.
   * Higher = shards decelerate faster, less overshoot.
   * Default: 14
   */
  damping?: number;

  /**
   * Maximum rotation applied to each shard in degrees.
   * Each shard gets a random value in [-spinMax, +spinMax].
   * Default: 55
   */
  spinMax?: number;

  /**
   * Point of impact (relative to the element's top-left corner)
   * from which the fracture pattern radiates and shards launch.
   * If omitted, defaults to the element's centre.
   * @example { x: 20, y: 30 }  // near top-left corner
   */
  origin?: { x: number; y: number };

  /**
   * Duration in ms each shard waits after the physics animation
   * settles before beginning its fade-out.
   * Staggered per-shard by +0..30ms so they don't all vanish at once.
   * Default: 320
   */
  fadeDelay?: number;

  /**
   * Duration of each shard's opacity fade-out in ms. Default: 380
   */
  fadeDuration?: number;

  /**
   * Whether to paint a refraction-edge shimmer on each shard's
   * cut edges, simulating the way broken glass catches light.
   * Implemented as a thin inset box-shadow on each shard div.
   * Default: true
   */
  edgeShimmer?: boolean;

  /**
   * CSS colour of the edge shimmer. Default: 'rgba(255,255,255,0.55)'
   */
  edgeShimmerColor?: string;

  /**
   * Whether to hide the original element immediately before shattering.
   * Set to false if you want to handle element removal yourself.
   * Default: true
   */
  hideOrigin?: boolean;

  /**
   * Easing function for the physics animation (CSS easing string).
   * Applied to the Web Animations API keyframe, not spring-driven motion.
   * The spring drives position; this easing is applied to the CSS filter
   * brightness pulse that flashes on impact.
   * Default: 'cubic-bezier(0.16, 1, 0.3, 1)'
   */
  easing?: string;

  /**
   * High-level shatter physics preset.
   * - `'scattered'` — radial ballistic burst with air drag, 3D tumble, and gravity (default when `scattered !== false`).
   * - `'crumble'` — tight mosaic fracture that catches light before cascading softly (default when `scattered === false`).
   * - `'explosive'` — higher-velocity dramatic burst with wider 3D tumble and extra micro-splinters.
   */
  mode?: 'scattered' | 'crumble' | 'explosive';

  /**
   * Aerodynamic drag coefficient slowing shards smoothly after impact launch.
   * Default: 2.15
   */
  drag?: number;

  /**
   * Multiplier for 3D pitch/yaw tumble (`rotateX` / `rotateY`) and perspective separation.
   * Set to 0 for flat 2D motion. Default: 1
   */
  depth3d?: number;

  /**
   * Duration in ms of the radial crack-propagation beat before shards burst apart.
   * Default: 85
   */
  crackDuration?: number;

  /**
   * Paint subtle cyan/magenta prismatic chromatic fringes along fractured interior cut edges.
   * Default: true
   */
  chromaticEdge?: boolean;

  /**
   * Emit tiny spinning triangular glass splinters and sparkling diamond dust from impact.
   * Default: true
   */
  splinters?: boolean;

  /**
   * Clone non-interactive inner label/content nodes so text fractures cleanly along cut lines.
   * Default: true
   */
  preserveContent?: boolean;

  /**
   * Optional numeric seed for reproducible fracture patterns.
   * When omitted, each click varies organically with impact coordinates and timestamp.
   */
  seed?: number;

  /**
   * Callback fired once all shards have faded out and been removed.
   */
  onComplete?: () => void;
}

/** Item definition for LiquidGlassSegmented */
export interface SegmentedItem {
  /** Unique identifier returned by onChange and getValue() */
  id: string;
  /** Visible text label inside the segment */
  label: string;
  /** Optional inline HTML/SVG icon rendered before the label */
  icon?: string;
}

/**
 * Configuration for LiquidGlassSegmented.
 */
export interface SegmentedOptions {
  /** Ordered list of selectable segments */
  items: SegmentedItem[];
  /** Currently selected segment id (defaults to first item) */
  value?: string;
  /** Outer bar height in px. Default: 54 */
  height?: number;
  /** Inner inset padding between bar edge and gliding thumb in px. Default: 5 */
  padding?: number;
  /** Gap between segment buttons in px. Default: 4 */
  gap?: number;
  /** Maximum mid-flight horizontal velocity stretch factor (0–0.45). Default: 0.22 */
  thumbStretch?: number;
  /** Active segment accent glow/tint hex or CSS colour. Default: '#818cf8' */
  accentColor?: string;
  /**
   * Optional solid primary color for the active segment pill at rest
   * (e.g. '#ffffff'). When set, the pill renders solid at rest and activates
   * Liquid Glass refraction on hover, glide, or drag.
   */
  thumbColor?: string;
  /** Track shell background colour. Default: 'rgba(12, 14, 24, 0.48)' */
  trackBackground?: string;
  /** Refractive index of the gliding glass thumb. Default: 1.55 */
  refractiveIndex?: number;
  /** Virtual glass slab thickness in px. Default: 68 */
  glassThickness?: number;
  /** Rim transition width in px. Default: 18 */
  bezelWidth?: number;
  /** Global refraction multiplier. Default: 1.35 */
  refractionScale?: number;
  /** Specular highlight opacity (0–1). Default: 0.55 */
  specularAlpha?: number;
  /** Chromatic aberration split intensity. Default: 0.45 */
  aberration?: number;
  /** Accessible aria-label for the tablist. Default: 'Segmented control' */
  ariaLabel?: string;
  /** Fired whenever the active segment changes */
  onChange?: (value: string, index: number) => void;
}

/** Item definition for LiquidGlassDock */
export interface DockItem {
  /** Unique identifier for this dock item */
  id: string;
  /** Accessible label & optional floating tooltip text */
  label: string;
  /** Inline HTML/SVG/icon markup rendered inside the dock slot */
  icon: string;
}

/**
 * Configuration for LiquidGlassDock.
 */
export interface DockOptions {
  /** Ordered list of dock items */
  items: DockItem[];
  /** Currently active item id (defaults to first item) */
  activeId?: string;
  /** Base item slot size in px. Default: 52 */
  itemSize?: number;
  /** Gap between dock items in px. Default: 10 */
  gap?: number;
  /** Inner dock padding in px. Default: 10 */
  padding?: number;
  /** Peak proximity magnification scale on hover (1 = disabled). Default: 1.34 */
  magnification?: number;
  /** Horizontal proximity falloff radius in px. Default: 110 */
  magnifyRadius?: number;
  /** Snap the floating refractive lens magnetically to the hovered item. Default: true */
  magneticSnap?: boolean;
  /** Show a floating tooltip label above the hovered dock item. Default: true */
  showLabels?: boolean;
  /** Accent tint for the active indicator and focus ring. Default: '#818cf8' */
  accentColor?: string;
  /** Refractive index of the floating glass lens. Default: 1.6 */
  refractiveIndex?: number;
  /** Virtual glass slab thickness in px. Default: 72 */
  glassThickness?: number;
  /** Rim transition width in px. Default: 18 */
  bezelWidth?: number;
  /** Global refraction multiplier. Default: 1.4 */
  refractionScale?: number;
  /** Specular highlight opacity (0–1). Default: 0.6 */
  specularAlpha?: number;
  /** Chromatic aberration split intensity. Default: 0.5 */
  aberration?: number;
  /** Accessible aria-label for the dock toolbar. Default: 'Glass dock' */
  ariaLabel?: string;
  /** Fired when a dock item is clicked or activated via keyboard */
  onSelect?: (id: string, index: number) => void;
}

/** Item definition for LiquidGlassMenu */
export interface MenuItem {
  /** Unique identifier for this menu action */
  id: string;
  /** Display label */
  label: string;
  /** Optional inline HTML/SVG icon */
  icon?: string;
  /** Optional right-aligned keyboard shortcut hint (e.g. '⌘D') */
  shortcut?: string;
  /** Style the action as destructive */
  danger?: boolean;
  /** Render a hairline divider above this item */
  dividerBefore?: boolean;
}

/**
 * Configuration for LiquidGlassMenu.
 */
export interface MenuOptions {
  /** Compact trigger button label. Default: 'Actions' */
  triggerLabel?: string;
  /** Optional inline HTML/SVG icon shown in the trigger button */
  triggerIcon?: string;
  /** Menu items displayed when expanded */
  items: MenuItem[];
  /** Initial open state. Default: false */
  open?: boolean;
  /** Compact trigger width in px. Default: 152 */
  triggerWidth?: number;
  /** Compact trigger height in px. Default: 46 */
  triggerHeight?: number;
  /** Expanded card width in px. Default: 252 */
  menuWidth?: number;
  /** Trigger corner radius in px. Default: 23 */
  triggerRadius?: number;
  /** Expanded card corner radius in px. Default: 20 */
  menuRadius?: number;
  /** Per-item reveal stagger delay in ms. Default: 32 */
  staggerMs?: number;
  /** Horizontal alignment of expanded menu relative to trigger. Default: 'center' */
  align?: "left" | "center" | "right";
  /** Accent tint for highlighted menu items. Default: '#818cf8' */
  accentColor?: string;
  /** Refractive index of the morphing glass shell. Default: 1.65 */
  refractiveIndex?: number;
  /** Virtual glass slab thickness in px. Default: 90 */
  glassThickness?: number;
  /** Rim transition width in px. Default: 24 */
  bezelWidth?: number;
  /** Global refraction multiplier. Default: 1.35 */
  refractionScale?: number;
  /** Specular highlight opacity (0–1). Default: 0.65 */
  specularAlpha?: number;
  /** Chromatic aberration split intensity. Default: 0.45 */
  aberration?: number;
  /** Accessible aria-label for the trigger button */
  ariaLabel?: string;
  /** Fired when a menu item is chosen */
  onSelect?: (item: MenuItem, index: number) => void;
  /** Fired when open/closed state changes */
  onOpenChange?: (open: boolean) => void;
}

/**
 * Configuration for LiquidGlassInput.
 */
export interface InputOptions {
  /** Initial input text value. Default: '' */
  value?: string;
  /** Placeholder text. Default: 'Search optical surfaces...' */
  placeholder?: string;
  /** Outer pill width in px. Default: 360 */
  width?: number;
  /** Outer pill height in px. Default: 54 */
  height?: number;
  /** Accent tint for focus glow & active icon. Default: '#818cf8' */
  accentColor?: string;
  /** Show embedded clear button when input has text. Default: true */
  clearable?: boolean;
  /** Disable input interaction. Default: false */
  disabled?: boolean;
  /** Subtle scale lift on focus (1 = none). Default: 1.02 */
  focusScale?: number;
  /** Additional specular rim alpha added on focus (0–0.6). Default: 0.35 */
  focusSpecularBoost?: number;
  /** Optional quiet shortcut text shown when empty & unfocused (e.g. '⌘K'). Default: '⌘K' */
  shortcutHint?: string;
  /** Refractive index of the glass input shell. Default: 1.65 */
  refractiveIndex?: number;
  /** Virtual glass slab thickness in px. Default: 85 */
  glassThickness?: number;
  /** Rim transition width in px. Default: 22 */
  bezelWidth?: number;
  /** Global refraction multiplier. Default: 1.3 */
  refractionScale?: number;
  /** Base specular highlight opacity (0–1). Default: 0.5 */
  specularAlpha?: number;
  /** Chromatic aberration split intensity. Default: 0.45 */
  aberration?: number;
  /** Accessible aria-label for the input. Default: 'Search' */
  ariaLabel?: string;
  /** Fired on every input value change */
  onInput?: (value: string) => void;
  /** Fired when pressing Enter */
  onSubmit?: (value: string) => void;
  /** Fired when the clear button or Escape clears the text */
  onClear?: () => void;
  /** Fired when focus enters or leaves the input */
  onFocusChange?: (focused: boolean) => void;
}

/**
 * Configuration for LiquidGlassKnob (rotary dome dial).
 */
export interface KnobOptions {
  /** Initial value within [min, max]. Default: 50 */
  value?: number;
  /** Minimum value. Default: 0 */
  min?: number;
  /** Maximum value. Default: 100 */
  max?: number;
  /** Step increment (0 = continuous). Default: 1 */
  step?: number;
  /** Circular glass dome diameter in px. Default: 132 */
  size?: number;
  /** Sweep start angle in degrees (0 = 12 o'clock). Default: -135 */
  startAngle?: number;
  /** Sweep end angle in degrees (0 = 12 o'clock). Default: 135 */
  endAngle?: number;
  /** Number of radial tick marks around the dial. Default: 25 */
  tickCount?: number;
  /** Show radial tick marks beneath the refractive rim. Default: true */
  showTicks?: boolean;
  /** Show numeric value readout inside/below the dial. Default: true */
  showValue?: boolean;
  /** Optional unit suffix appended to readout (e.g. '%', 'dB'). Default: '%' */
  unit?: string;
  /** Optional label displayed beneath the knob. Default: 'Gain' */
  label?: string;
  /** Accent tint for active ticks, arc, and indicator pip. Default: '#818cf8' */
  accentColor?: string;
  /**
   * Optional solid primary color for the rotary dome at rest (e.g. '#ffffff').
   * When provided, the dome renders solid at rest and smoothly activates
   * Liquid Glass refraction on hover, drag, wheel, or keyboard input.
   */
  thumbColor?: string;
  /** Refractive index of the circular dome lens. Default: 1.75 */
  refractiveIndex?: number;
  /** Virtual glass dome slab thickness in px. Default: 95 */
  glassThickness?: number;
  /** Bezel rim transition width in px. Default: 26 */
  bezelWidth?: number;
  /** Global refraction multiplier. Default: 1.45 */
  refractionScale?: number;
  /** Specular highlight opacity (0–1). Default: 0.7 */
  specularAlpha?: number;
  /** Chromatic aberration split intensity. Default: 0.45 */
  aberration?: number;
  /** Accessible aria-label for role="slider". Default: 'Rotary dial' */
  ariaLabel?: string;
  /** Fired continuously as the dial turns */
  onChange?: (value: number) => void;
  /** Fired when a drag, wheel, or keyboard adjustment finishes */
  onCommit?: (value: number) => void;
}

export type {
  ButtonSize,
  ButtonVariant,
  ModalSize,
  StageBackdropMode,
  ToastPosition,
  ToastTone,
} from "../core/ComponentUtils.ts";

/**
 * Configuration for LiquidGlassButton.
 */
export interface ButtonOptions {
  /** Visible button label. Default: 'Refract' */
  label?: string;
  /** Optional inline HTML/SVG icon rendered beside the label */
  icon?: string;
  /** Icon placement relative to label. Default: 'left' */
  iconPosition?: "left" | "right";
  /** Visual variant. Default: 'glass' */
  variant?: "glass" | "primary" | "accent" | "danger";
  /** Size preset. Default: 'md' */
  size?: "sm" | "md" | "lg";
  /** Use full capsule border-radius (true) or rounded-rect (false). Default: true */
  pill?: boolean;
  /** Explicit border-radius override in px when pill is false */
  borderRadius?: number;
  /** Optional explicit width in px (auto-sizes to content when omitted) */
  width?: number;
  /** Show an animated loading spinner and pause interaction. Default: false */
  loading?: boolean;
  /** Disable pointer & keyboard activation. Default: false */
  disabled?: boolean;
  /** Emit LiquidGlass.addRipple wave on click. Default: true */
  ripple?: boolean;
  /** Accent tint hex or CSS color. Default: '#818cf8' */
  accentColor?: string;
  /** Spring scale multiplier on press (0.85–1). Default: 0.94 */
  pressScale?: number;
  /** Hover lift scale multiplier (1–1.1). Default: 1.03 */
  hoverScale?: number;
  /** Refractive index of the glass button. Default: 1.7 */
  refractiveIndex?: number;
  /** Virtual glass slab thickness in px. Default: 90 */
  glassThickness?: number;
  /** Rim transition width in px. Default: 22 */
  bezelWidth?: number;
  /** Global refraction multiplier. Default: 1.4 */
  refractionScale?: number;
  /** Specular highlight opacity (0–1). Default: 0.65 */
  specularAlpha?: number;
  /** Chromatic aberration split intensity. Default: 0.45 */
  aberration?: number;
  /** Accessible aria-label override */
  ariaLabel?: string;
  /** Click callback */
  onClick?: (event: MouseEvent) => void;
}

/**
 * Payload for showing a single toast notification via LiquidGlassToast.
 */
export interface ToastItemOptions {
  /** Optional stable identifier */
  id?: string;
  /** Main notification headline */
  title: string;
  /** Optional secondary detail text */
  detail?: string;
  /** Optional monospace pill badge (e.g. '2.4ms', 'Saved') */
  badge?: string;
  /** Semantic tone affecting icon and edge tint. Default: 'info' */
  tone?: "info" | "success" | "warn" | "error";
  /** Auto-dismiss delay in ms (0 disables auto-dismiss). Default: 3800 */
  duration?: number;
  /** Show manual close button. Default: true */
  dismissible?: boolean;
  /** Optional inline action button label */
  actionLabel?: string;
  /** Callback when the action button is clicked */
  onAction?: () => void;
  /** Callback when this toast is dismissed */
  onDismiss?: () => void;
}

/**
 * Configuration for LiquidGlassToast stack manager.
 */
export interface ToastOptions {
  /** Corner or edge position inside container/viewport. Default: 'bottom-right' */
  position?: "top-right" | "top-center" | "bottom-right" | "bottom-center";
  /** Positioning mode: 'fixed' viewport overlay or 'contained' inside container. Default: 'contained' */
  placement?: "contained" | "fixed";
  /** Maximum simultaneous visible toasts before evicting oldest. Default: 3 */
  maxVisible?: number;
  /** Default auto-dismiss duration in ms for show(). Default: 3800 */
  duration?: number;
  /** Toast width in px. Default: 340 */
  width?: number;
  /** Pause countdown timer while pointer hovers a toast. Default: true */
  pauseOnHover?: boolean;
  /** Accent tint for 'info' toasts. Default: '#818cf8' */
  accentColor?: string;
  /** Refractive index of toast cards. Default: 1.65 */
  refractiveIndex?: number;
  /** Virtual glass slab thickness in px. Default: 88 */
  glassThickness?: number;
  /** Rim transition width in px. Default: 24 */
  bezelWidth?: number;
  /** Global refraction multiplier. Default: 1.3 */
  refractionScale?: number;
  /** Specular highlight opacity (0–1). Default: 0.6 */
  specularAlpha?: number;
  /** Chromatic aberration split intensity. Default: 0.45 */
  aberration?: number;
}

/**
 * Configuration for LiquidGlassModal.
 */
export interface ModalOptions {
  /** Dialog heading */
  title?: string;
  /** Optional small eyebrow/badge beside title */
  badge?: string;
  /** Dialog body text or HTML content */
  content?: string | HTMLElement;
  /** Initial open state. Default: false */
  open?: boolean;
  /** Size preset. Default: 'md' */
  size?: "sm" | "md" | "lg";
  /** Explicit dialog width override in px */
  width?: number;
  /** Dialog corner radius override in px */
  borderRadius?: number;
  /** Render inside container ('contained') or viewport overlay ('fixed'). Default: 'fixed' */
  placement?: "fixed" | "contained";
  /** Dimming/blur backdrop scrim opacity (0–0.85). Default: 0.52 */
  scrimOpacity?: number;
  /** Allow closing by clicking outside the dialog card. Default: true */
  closeOnBackdrop?: boolean;
  /** Allow closing with Escape key. Default: true */
  closeOnEscape?: boolean;
  /** Show top-right close button. Default: true */
  showCloseButton?: boolean;
  /** Primary confirm action label (omit to hide confirm button). Default: 'Apply Optics' */
  confirmLabel?: string;
  /** Secondary cancel action label (omit to hide cancel button). Default: 'Cancel' */
  cancelLabel?: string;
  /** Accent tint for confirm action & rim glow. Default: '#818cf8' */
  accentColor?: string;
  /** Refractive index of modal surface. Default: 1.75 */
  refractiveIndex?: number;
  /** Virtual glass slab thickness in px. Default: 110 */
  glassThickness?: number;
  /** Rim transition width in px. Default: 28 */
  bezelWidth?: number;
  /** Global refraction multiplier. Default: 1.45 */
  refractionScale?: number;
  /** Specular highlight opacity (0–1). Default: 0.7 */
  specularAlpha?: number;
  /** Chromatic aberration split intensity. Default: 0.55 */
  aberration?: number;
  /** Accessible aria-label override */
  ariaLabel?: string;
  /** Fired when primary confirm button is clicked */
  onConfirm?: () => void;
  /** Fired when cancel button or dismiss is triggered */
  onCancel?: () => void;
  /** Fired when open state changes */
  onOpenChange?: (open: boolean) => void;
}

/** Initial droplet configuration inside a MetaballCluster */
export interface MetaballDropletInput {
  id?: string;
  /** Horizontal center in px inside the cluster arena */
  x: number;
  /** Vertical center in px inside the cluster arena */
  y: number;
  /** Droplet radius in px. Default: 42 */
  r?: number;
  /** Optional micro label rendered near the droplet handle on hover */
  label?: string;
}

/**
 * Configuration for LiquidGlassMetaballCluster (liquid droplet merge & meniscus refraction).
 */
export interface MetaballClusterOptions {
  /** Cluster arena width in px. Default: 460 */
  width?: number;
  /** Cluster arena height in px. Default: 240 */
  height?: number;
  /** Initial droplet definitions */
  droplets?: MetaballDropletInput[];
  /** Smooth-min liquid bridge radius in px. Default: 34 */
  smoothK?: number;
  /** Motion choreography mode ('free' | 'orbit' | 'coalesce' | 'scatter'). Default: 'free' */
  motionMode?: "free" | "orbit" | "coalesce" | "scatter";
  /** Mutual liquid tension pull strength (0–1). Default: 0.4 */
  cohesion?: number;
  /** Refractive index of liquid droplets. Default: 1.85 */
  refractiveIndex?: number;
  /** Virtual glass slab thickness in px. Default: 110 */
  glassThickness?: number;
  /** Rim bevel width in px. Default: 26 */
  bezelWidth?: number;
  /** Global refraction displacement multiplier. Default: 1.65 */
  refractionScale?: number;
  /** Specular Fresnel rim highlight alpha (0–1.35). Default: 0.8 */
  specularAlpha?: number;
  /** Chromatic aberration intensity (0–3). Default: 0.75 */
  aberration?: number;
  /** Backdrop blur radius inside liquid droplets. Default: 1.2 */
  blur?: number;
  /** Backdrop color saturation inside droplets. Default: 1.85 */
  saturation?: number;
  /** Backdrop brightness multiplier inside droplets. Default: 0.96 */
  brightness?: number;
  /** Allow dragging droplets directly with pointer. Default: true */
  interactive?: boolean;
  /** Fired whenever connected droplet group count changes */
  onMergeChange?: (groupCount: number, totalDroplets: number) => void;
}

/**
 * Configuration for LiquidGlassSplitAction (mergeable pill + adjacent arrow action button).
 */
export interface SplitActionOptions {
  /** Primary pill button label. Default: 'Execute' */
  label?: string;
  /** Optional inline HTML/SVG icon rendered inside the primary pill */
  icon?: string;
  /** Optional inline HTML/SVG arrow icon rendered inside the adjacent arrow key */
  arrowIcon?: string;
  /** Optional label shown once merged (defaults to `label`) */
  mergedLabel?: string;
  /** Initial merged state. Default: false */
  merged?: boolean;
  /** Gap in px between the pill button and arrow key when separated. Default: 12 */
  gap?: number;
  /** Shared capsule height in px. Default: 50 */
  height?: number;
  /** Explicit width in px for the primary pill (auto-sizes if omitted) */
  pillWidth?: number;
  /** Visual tint style. Default: 'glass' */
  variant?: "glass" | "primary" | "accent" | "danger";
  /** Accent color for focus/rim glow and meniscus flash. Default: '#818cf8' */
  accentColor?: string;
  /** Optional delay in ms before automatically separating again after merge (0 = stay merged until clicked). Default: 0 */
  autoResetMs?: number;
  /** Refractive index of the merging glass surfaces. Default: 1.72 */
  refractiveIndex?: number;
  /** Virtual glass slab thickness in px. Default: 90 */
  glassThickness?: number;
  /** Rim bevel width in px. Default: 22 */
  bezelWidth?: number;
  /** Global refraction multiplier. Default: 1.45 */
  refractionScale?: number;
  /** Specular highlight opacity (0–1). Default: 0.68 */
  specularAlpha?: number;
  /** Chromatic aberration split intensity. Default: 0.45 */
  aberration?: number;
  /** Accessible aria-label override for primary button */
  ariaLabel?: string;
  /** Fired when either key is clicked and triggers the action */
  onAction?: (source: "pill" | "arrow", merged: boolean) => void;
  /** Fired specifically when merged state changes */
  onMergeChange?: (merged: boolean) => void;
}

/**
 * Configuration for LiquidGlassSlideConfirm (slide-to-turn-off alarm style glass track).
 */
export interface SlideConfirmOptions {
  /** Shimmer hint text inside the track before confirmation. Default: 'Slide to turn off alarm' */
  label?: string;
  /** Optional subtle eyebrow/time label rendered above or beside the slider (e.g. '07:00 AM Alarm') */
  alarmTime?: string;
  /** Confirmation text shown once slid past threshold. Default: 'Alarm Turned Off' */
  confirmedLabel?: string;
  /** Optional inline HTML/SVG icon inside the draggable glass puck */
  thumbIcon?: string;
  /** Optional inline HTML/SVG icon rendered when confirmed */
  confirmedIcon?: string;
  /** Outer track width in px. Default: 336 */
  width?: number;
  /** Outer track height in px. Default: 66 */
  height?: number;
  /**Normalized threshold ratio [0.65–0.98] required to lock confirmation on release. Default: 0.84 */
  threshold?: number;
  /** Initial confirmed state. Default: false */
  confirmed?: boolean;
  /** Active progress wake color / accent. Default: '#f97316' */
  accentColor?: string;
  /** Primary solid color of the thumb button at rest (before liquid glass activates on click/drag). Default: '#ffffff' */
  thumbColor?: string;
  /** Confirmed emerald/success tint color. Default: '#34d399' */
  confirmColor?: string;
  /** Refractive index of the sliding glass puck. Default: 1.72 */
  refractiveIndex?: number;
  /** Virtual glass slab thickness in px. Default: 88 */
  glassThickness?: number;
  /** Rim bevel width in px. Default: 22 */
  bezelWidth?: number;
  /** Global refraction multiplier. Default: 1.45 */
  refractionScale?: number;
  /** Specular highlight opacity (0–1). Default: 0.65 */
  specularAlpha?: number;
  /** Chromatic aberration split intensity. Default: 0.45 */
  aberration?: number;
  /** Accessible aria-label. Default: 'Slide to confirm' */
  ariaLabel?: string;
  /** Fired continuously while dragging (progress 0..1) */
  onProgress?: (progress: number) => void;
  /** Fired when user slides past threshold and confirms */
  onConfirm?: () => void;
  /** Fired when the control is reset back to ready state */
  onReset?: () => void;
}

/** Single option entry for LiquidGlassSelectMenu */
export interface SelectMenuOption {
  value: string;
  label: string;
  description?: string;
  icon?: string;
  disabled?: boolean;
}

/**
 * Configuration for LiquidGlassSelectMenu (single-value glass select listbox).
 */
export interface SelectMenuOptions {
  /** Selectable options */
  options: SelectMenuOption[];
  /** Currently selected value */
  value?: string;
  /** Placeholder when no value is matched. Default: 'Select material…' */
  placeholder?: string;
  /** Trigger and dropdown width in px. Default: 248 */
  width?: number;
  /** Trigger height in px. Default: 46 */
  height?: number;
  /** Maximum height of the floating listbox in px. Default: 240 */
  maxHeight?: number;
  /** Initial open state. Default: false */
  open?: boolean;
  /** Accent tint for checked option and hover rim. Default: '#818cf8' */
  accentColor?: string;
  /** Refractive index of trigger & floating menu. Default: 1.68 */
  refractiveIndex?: number;
  /** Virtual glass slab thickness in px. Default: 92 */
  glassThickness?: number;
  /** Rim bevel width in px. Default: 22 */
  bezelWidth?: number;
  /** Global refraction multiplier. Default: 1.35 */
  refractionScale?: number;
  /** Specular highlight opacity (0–1). Default: 0.62 */
  specularAlpha?: number;
  /** Chromatic aberration split intensity. Default: 0.45 */
  aberration?: number;
  /** Accessible aria-label. Default: 'Select option' */
  ariaLabel?: string;
  /** Fired when the selected option changes */
  onChange?: (option: SelectMenuOption, index: number) => void;
  /** Fired when the dropdown opens or closes */
  onOpenChange?: (open: boolean) => void;
}

/** Action item for LiquidGlassDropdownMenu */
export interface DropdownMenuItem {
  id: string;
  label: string;
  icon?: string;
  shortcut?: string;
  section?: string;
  dividerBefore?: boolean;
  danger?: boolean;
  disabled?: boolean;
}

/**
 * Configuration for LiquidGlassDropdownMenu (detached glass dropdown action menu).
 */
export interface DropdownMenuOptions {
  /** Trigger button text. Default: 'Options' */
  triggerLabel?: string;
  /** Optional inline HTML/SVG trigger icon */
  triggerIcon?: string;
  /** Action items */
  items: DropdownMenuItem[];
  /** Initial open state. Default: false */
  open?: boolean;
  /** Horizontal alignment relative to trigger button. Default: 'left' */
  align?: "left" | "center" | "right";
  /** Floating dropdown panel width in px. Default: 236 */
  menuWidth?: number;
  /** Accent tint for sliding row highlight. Default: '#818cf8' */
  accentColor?: string;
  /** Refractive index. Default: 1.68 */
  refractiveIndex?: number;
  /** Virtual glass slab thickness in px. Default: 94 */
  glassThickness?: number;
  /** Rim bevel width in px. Default: 22 */
  bezelWidth?: number;
  /** Global refraction multiplier. Default: 1.35 */
  refractionScale?: number;
  /** Specular highlight opacity (0–1). Default: 0.64 */
  specularAlpha?: number;
  /** Chromatic aberration split intensity. Default: 0.45 */
  aberration?: number;
  /** Accessible aria-label. Default: 'Dropdown menu' */
  ariaLabel?: string;
  /** Fired when an action item is selected */
  onSelect?: (item: DropdownMenuItem, index: number) => void;
  /** Fired when dropdown opens or closes */
  onOpenChange?: (open: boolean) => void;
}

/** Entry inside LiquidGlassPopoverMenu */
export interface PopoverMenuItem {
  id: string;
  label: string;
  description?: string;
  icon?: string;
  toggleable?: boolean;
  checked?: boolean;
  danger?: boolean;
}

/**
 * Configuration for LiquidGlassPopoverMenu (anchored floating popover with directional glass caret).
 */
export interface PopoverMenuOptions {
  /** Trigger button text. Default: 'Quick Lens' */
  triggerLabel?: string;
  /** Optional inline HTML/SVG icon on trigger button */
  triggerIcon?: string;
  /** Popover header title. Default: 'Surface Optics' */
  title?: string;
  /** Optional header subtitle. Default: 'Live contextual lens controls' */
  subtitle?: string;
  /** Short descriptive paragraph shown inside the compact popover */
  description?: string;
  /** Interactive rows or toggles rendered inside the popover */
  items?: PopoverMenuItem[];
  /** Preferred placement side relative to trigger. Default: 'bottom' */
  placement?: "bottom" | "top";
  /** Initial open state. Default: false */
  open?: boolean;
  /** Popover panel width in px. Default: 276 */
  width?: number;
  /** Accent tint. Default: '#818cf8' */
  accentColor?: string;
  /** Refractive index. Default: 1.72 */
  refractiveIndex?: number;
  /** Virtual glass slab thickness in px. Default: 96 */
  glassThickness?: number;
  /** Rim bevel width in px. Default: 24 */
  bezelWidth?: number;
  /** Global refraction multiplier. Default: 1.4 */
  refractionScale?: number;
  /** Specular highlight opacity (0–1). Default: 0.66 */
  specularAlpha?: number;
  /** Chromatic aberration split intensity. Default: 0.48 */
  aberration?: number;
  /** Accessible aria-label. Default: 'Popover menu' */
  ariaLabel?: string;
  /** Fired when a popover item is clicked or toggled */
  onSelect?: (item: PopoverMenuItem, index: number) => void;
  /** Fired when popover opens or closes */
  onOpenChange?: (open: boolean) => void;
}

export type {
  PerformanceMode,
  ResolvedPerformanceTier,
  PerformanceSnapshot,
  WcagEvaluation,
} from "../core/PerformanceUtils.ts";

/**
 * Configuration for LiquidGlassExpandableCard (collapsible accordion glass card).
 */
export interface ExpandableCardOptions {
  /** Header title text. Default: 'Details' */
  title?: string;
  /** Optional subtitle below the title */
  subtitle?: string;
  /** Optional compact badge displayed next to the title */
  badge?: string;
  /** Optional right-aligned summary text or element (e.g. KPI figure) */
  summary?: string | HTMLElement;
  /** Collapsible pane content (HTML string or HTMLElement) */
  content?: string | HTMLElement;
  /** Initial expanded state. Default: false */
  expanded?: boolean;
  /** Accordion animation duration in ms. Default: 320 */
  duration?: number;
  /** Scroll card smoothly into view when expanding near bottom. Default: false */
  autoScroll?: boolean;
  /** Collapse when pressing Escape inside the card. Default: true */
  closeOnEscape?: boolean;
  /** Corner border radius in px. Default: 22 */
  borderRadius?: number;
  /** Card max width CSS value or px number. Default: undefined (fills container) */
  width?: number | string;
  /** Accent tint hex/CSS color for badge & chevron focus ring. Default: '#818cf8' */
  accentColor?: string;
  /** Translucent glass background tint opacity (0–0.45). Default: 0.08 */
  tintOpacity?: number;
  /** Maximum pointer 3D tilt angle in deg. Default: 0 (flat analytics card) */
  maxTilt?: number;
  /** Magnetic hover translation in px. Default: 0 */
  magneticPull?: number;
  /** Glass optical thickness. Default: 96 */
  glassThickness?: number;
  /** Glass bevel width in px. Default: 22 */
  bezelWidth?: number;
  /** Refractive index. Default: 1.56 */
  refractiveIndex?: number;
  /** Refraction distortion multiplier. Default: 1.15 */
  refractionScale?: number;
  /** Specular rim highlight opacity (0–1). Default: 0.62 */
  specularAlpha?: number;
  /** Chromatic aberration split intensity. Default: 0.08 */
  aberration?: number;
  /** Backdrop blur radius in px. Default: 12 */
  blur?: number;
  /** Backdrop saturation multiplier. Default: 1.35 */
  saturation?: number;
  /** Backdrop brightness multiplier. Default: 1.0 */
  brightness?: number;
  /** Frosted grain amount (0–1). Default: 0 */
  grain?: number;
  /** Hover glow halo multiplier (0–2). Default: 0.24 */
  hoverGlow?: number;
  /** Transmitted caustic intensity (0–2). Default: 0.18 */
  caustics?: number;
  /** Accessible aria-label override for the trigger button */
  ariaLabel?: string;
  /** Fired immediately when expansion state toggles */
  onToggle?: (expanded: boolean) => void;
  /** Fired after accordion animation finishes */
  onComplete?: (expanded: boolean) => void;
}

export interface NavbarLinkItem {
  id: string;
  label: string;
  href?: string;
}

export interface NavbarOptions extends Omit<LiquidGlassOptions, "shape"> {
  brand?: string;
  links?: NavbarLinkItem[];
  activeLinkId?: string;
  ctaLabel?: string;
  /** Optional scroll container element (defaults to window). */
  scrollTarget?: HTMLElement | Window | null;
  collapseDistance?: number;
  baseHeight?: number;
  compactHeight?: number;
  scrolledBlur?: number;
  scrolledTintAlpha?: number;
  sticky?: boolean;
  onNavigate?: (id: string) => void;
  onCtaClick?: () => void;
}

export interface ToolbarActionItem {
  id: string;
  label: string;
  /** FontAwesome icon class string (e.g. "fa-solid fa-wand-magic-sparkles"). */
  iconClass?: string;
  dividerBefore?: boolean;
  active?: boolean;
  disabled?: boolean;
}

export interface ToolbarOptions extends Omit<LiquidGlassOptions, "shape"> {
  items: ToolbarActionItem[];
  activeId?: string;
  compact?: boolean;
  position?: "top" | "bottom" | "floating";
  accentColor?: string;
  onAction?: (id: string, item: ToolbarActionItem) => void;
}

/**
 * Configuration for LiquidGlassBottomSheet (draggable detent-based glass sheet).
 */
export interface BottomSheetOptions extends Omit<LiquidGlassOptions, "shape"> {
  /** Sheet header title */
  title?: string;
  /** Optional subtitle below the title */
  subtitle?: string;
  /** Optional compact badge beside the title */
  badge?: string;
  /** Body content (HTML string or HTMLElement) */
  content?: string | HTMLElement;
  /** Optional footer actions node or HTML */
  footer?: string | HTMLElement;
  /** Initial open state. Default: false */
  open?: boolean;
  /** Sorted height fraction detents within (0.18, 0.96]. Default: [0.46, 0.84] */
  snapPoints?: number[];
  /** Initial detent index inside `snapPoints`. Default: 0 */
  initialSnapIndex?: number;
  /** Viewport overlay ('fixed') or inside container ('contained'). Default: 'fixed' */
  placement?: "fixed" | "contained";
  /** Dimming backdrop opacity (0–0.85). Default: 0.48 */
  scrimOpacity?: number;
  /** Allow closing by clicking outside the sheet. Default: true */
  closeOnBackdrop?: boolean;
  /** Allow closing with Escape key. Default: true */
  closeOnEscape?: boolean;
  /** Show top-right close button. Default: true */
  showCloseButton?: boolean;
  /** Show drag grabber handle bar. Default: true */
  showHandle?: boolean;
  /** Allow dragging sheet between detents and down to dismiss. Default: true */
  draggable?: boolean;
  /** Unified spring preset name. Default: 'sheet' */
  springPreset?: "snappy" | "gentle" | "bouncy" | "sheet" | "crisp";
  /** Accent tint hex or CSS color. Default: '#818cf8' */
  accentColor?: string;
  /** Maximum sheet width on wider screens (centered). Default: 560 */
  maxWidth?: number;
  /** Corner radius on top edge in px. Default: 26 */
  borderRadius?: number;
  /** Accessible aria-label override */
  ariaLabel?: string;
  /** Fired whenever open/close state changes */
  onOpenChange?: (open: boolean) => void;
  /** Fired whenever active snap detent changes */
  onSnapChange?: (index: number, ratio: number) => void;
}

/**
 * Configuration for LiquidGlassTooltip (accessible refractive glass tooltip).
 */
export interface TooltipOptions extends Omit<LiquidGlassOptions, "shape"> {
  /** Tooltip body text or HTML node */
  content: string | HTMLElement;
  /** Optional short heading line */
  title?: string;
  /** Optional right-aligned shortcut hint (e.g. '⌘K') */
  shortcut?: string;
  /** Optional trigger label used when auto-creating a trigger button inside `container` */
  triggerLabel?: string;
  /** Optional external trigger element to attach tooltip listeners to */
  target?: HTMLElement;
  /** Preferred side relative to anchor. Default: 'top' */
  placement?: "top" | "bottom" | "left" | "right";
  /** Gap between trigger and tooltip in px. Default: 10 */
  offset?: number;
  /** Open delay on pointer hover in ms. Default: 160 */
  delay?: number;
  /** Close delay after pointer leave in ms. Default: 80 */
  hideDelay?: number;
  /** Maximum tooltip width in px. Default: 240 */
  maxWidth?: number;
  /** Show directional caret pointer. Default: true */
  showArrow?: boolean;
  /** Allow hovering inside the tooltip without dismissing. Default: false */
  interactive?: boolean;
  /** Render inside container ('contained') or viewport overlay ('fixed'). Default: 'fixed' */
  positioning?: "fixed" | "contained";
  /** Unified spring preset name. Default: 'snappy' */
  springPreset?: "snappy" | "gentle" | "bouncy" | "sheet" | "crisp";
  /** Accent tint hex or CSS color. Default: '#818cf8' */
  accentColor?: string;
  /** Fired when visibility changes */
  onOpenChange?: (open: boolean) => void;
}

/** Single tab descriptor for LiquidGlassTabs */
export interface TabItem {
  id: string;
  label: string;
  /** Optional inline HTML or SVG icon */
  icon?: string;
  /** Optional compact badge text */
  badge?: string;
  /** Disable selecting this tab */
  disabled?: boolean;
  /** Optional panel content rendered below the tablist */
  content?: string | HTMLElement;
}

/** Visual indicator style for LiquidGlassTabs */
export type TabsVariant = "pill" | "underline";

/**
 * Configuration for LiquidGlassTabs (accessible tabbed container with spring indicator).
 */
export interface TabsOptions extends Omit<LiquidGlassOptions, "shape"> {
  /** Ordered list of tabs */
  items: TabItem[];
  /** Initially active tab id (defaults to first enabled tab) */
  value?: string;
  /** Visual style: capsule 'pill' thumb or 'underline' accent bar. Default: 'pill' */
  variant?: TabsVariant;
  /** Stretch tabs evenly across available width. Default: false */
  fitted?: boolean;
  /** Unified spring preset driving indicator glide and panel transitions. Default: 'snappy' */
  springPreset?: "snappy" | "gentle" | "bouncy" | "sheet" | "crisp";
  /** Accent color for active badge/underline/focus ring. Default: '#818cf8' */
  accentColor?: string;
  /** Accessible label for the tablist. Default: 'Tabs' */
  ariaLabel?: string;
  /** Show tab panels automatically when items carry `content`. Default: true */
  showPanels?: boolean;
  /** Fired whenever the active tab changes */
  onChange?: (id: string, item: TabItem, index: number) => void;
}

/** Single navigation item descriptor for LiquidGlassNavPill */
export interface NavPillItem {
  /** Unique identifier returned by onSelect / getActiveId() */
  id: string;
  /** Accessible name and optional visible label */
  label: string;
  /** Inline SVG or HTML icon markup rendered inside the nav button */
  icon: string;
  /** Disable selecting this item */
  disabled?: boolean;
}

export type { NavPillLabelMode, NavPillAlign, NavPillCollapseAlign } from "../core/NavPillUtils.ts";

/**
 * Configuration for LiquidGlassNavPill (scroll-reactive bottom navigation pill
 * that shrinks horizontally to a single configurable icon on scroll down and
 * expands back in width to reveal all navigation items on scroll up).
 */
export interface NavPillOptions extends Omit<LiquidGlassOptions, "shape"> {
  /** Navigation items displayed when expanded */
  items: NavPillItem[];
  /** Currently active item id (defaults to first enabled item) */
  activeId?: string;
  /**
   * Item id whose icon is shown when collapsed (e.g. 'home'), or '__active__'
   * to dynamically display the currently selected item's icon.
   * Defaults to 'home' if present, otherwise the active item.
   */
  collapsedItemId?: string;
  /**
   * Optional custom inline SVG/HTML icon override shown when collapsed.
   * When set, takes precedence over `collapsedItemId`.
   */
  collapsedIcon?: string;
  /** Accessible label for the collapsed single-icon expand button */
  collapsedAriaLabel?: string;
  /** Initial collapsed state. Default: false (expanded) */
  collapsed?: boolean;
  /** Horizontal alignment inside its mount slot when expanded. Default: 'center' */
  align?: "center" | "left" | "right";
  /**
   * Horizontal edge to smoothly slide to when collapsed/minified.
   * Use `'same'` to stay aligned with `align`, or `'left' | 'center' | 'right'`
   * to glide horizontally as the pill shrinks. Default: 'same'
   */
  collapseAlign?: "same" | "left" | "center" | "right";
  /** Label visibility mode when expanded. Default: 'none' (icons only) */
  labelMode?: "none" | "active" | "always";
  /** Outer pill height (and collapsed circle diameter) in px. Default: 58 */
  height?: number;
  /** Inner horizontal padding in px when expanded. Default: 7 */
  paddingX?: number;
  /** Gap between nav item buttons in px. Default: 4 */
  itemGap?: number;
  /** Minimum expanded item button width in px. Default: 46 */
  minItemWidth?: number;
  /** Morph spring duration in ms. Default: 420 */
  duration?: number;
  /** Optional explicit width spring stiffness override (80–1200). */
  springStiffness?: number;
  /** Optional explicit width spring damping override (8–80). */
  springDamping?: number;
  /** Volume-preserving horizontal stretch elasticity during morphs (0–0.08). Default: 0.032 */
  elasticity?: number;
  /** Automatically shrink on scroll down and expand on scroll up. Default: true */
  autoCollapse?: boolean;
  /** Scroll container element or window to observe for scroll direction */
  scrollTarget?: HTMLElement | Window | null;
  /** Downward scroll distance in px before shrinking. Default: 36 */
  scrollDownThreshold?: number;
  /** Upward scroll distance in px before expanding. Default: 22 */
  scrollUpThreshold?: number;
  /** Always expand when scrollTop is at or below this offset in px. Default: 28 */
  topRevealOffset?: number;
  /** Collapse back to single icon when pressing Escape inside expanded pill. Default: true */
  closeOnEscape?: boolean;
  /** Accent hex/CSS color for active indicator & focus ring. Default: '#818cf8' */
  accentColor?: string;
  /** Translucent glass background tint opacity (0–0.45). Default: 0.14 */
  tintOpacity?: number;
  /** Accessible label for the <nav> landmark. Default: 'Bottom navigation' */
  ariaLabel?: string;
  /** Fired when a navigation item is selected */
  onSelect?: (id: string, item: NavPillItem, index: number) => void;
  /** Fired immediately when collapsed/expanded state changes */
  onStateChange?: (collapsed: boolean, reason: "scroll" | "click" | "keyboard" | "api") => void;
  /** Fired after the width-morph spring animation finishes */
  onComplete?: (collapsed: boolean) => void;
}