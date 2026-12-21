/**
 * Pure configuration, geometry, and state helpers for LiquidGlassButton,
 * LiquidGlassToast, LiquidGlassModal, and playground stage backdrops.
 *
 * Kept DOM-free so component state, stacking, and layout math can be
 * thoroughly unit-tested in Node.
 */

import { toSpringTuple } from "./Spring.ts";

export type ButtonVariant = "glass" | "primary" | "accent" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export type ToastTone = "info" | "success" | "warn" | "error";
export type ToastPosition =
  | "top-right"
  | "top-center"
  | "bottom-right"
  | "bottom-center";

export type ModalSize = "sm" | "md" | "lg";

export type StageBackdropMode =
  | "studio"
  | "dark"
  | "light"
  | "text"
  | "image"
  | "aurora"
  | "neon"
  | "marble"
  | "botanical"
  | "horizon";

export interface ButtonSizeMetrics {
  height: number;
  paddingX: number;
  fontSize: number;
  iconSize: number;
  gap: number;
  radius: number;
}

export const BUTTON_SIZE_METRICS: Record<ButtonSize, ButtonSizeMetrics> = {
  sm: { height: 38, paddingX: 16, fontSize: 12.5, iconSize: 13, gap: 7, radius: 19 },
  md: { height: 48, paddingX: 22, fontSize: 14, iconSize: 15, gap: 9, radius: 24 },
  lg: { height: 58, paddingX: 28, fontSize: 15.5, iconSize: 17, gap: 10, radius: 29 },
};

export function resolveButtonMetrics(
  size: ButtonSize = "md",
  customRadius?: number,
  pill = true
): ButtonSizeMetrics {
  const base = BUTTON_SIZE_METRICS[size] ?? BUTTON_SIZE_METRICS.md;
  const maxRadius = base.height / 2;
  const radius =
    typeof customRadius === "number" && Number.isFinite(customRadius)
      ? Math.max(6, Math.min(maxRadius, customRadius))
      : pill
        ? maxRadius
        : Math.round(base.height * 0.28);
  return { ...base, radius };
}

export interface ButtonVariantStyle {
  background: string;
  rimBorder: string;
  glowColor: string;
  textColor: string;
}

export function resolveButtonVariantStyle(
  variant: ButtonVariant = "glass",
  accentColor = "#818cf8"
): ButtonVariantStyle {
  switch (variant) {
    case "primary":
      return {
        background: `linear-gradient(180deg, color-mix(in srgb, ${accentColor} 38%, rgba(255,255,255,0.16)) 0%, color-mix(in srgb, ${accentColor} 24%, rgba(12,14,24,0.42)) 100%)`,
        rimBorder: `color-mix(in srgb, ${accentColor} 58%, rgba(255,255,255,0.34))`,
        glowColor: accentColor,
        textColor: "#FFFFFF",
      };
    case "accent":
      return {
        background: `linear-gradient(135deg, color-mix(in srgb, ${accentColor} 46%, rgba(255,255,255,0.12)) 0%, rgba(56,189,248,0.22) 100%)`,
        rimBorder: `color-mix(in srgb, ${accentColor} 65%, rgba(255,255,255,0.42))`,
        glowColor: accentColor,
        textColor: "#FFFFFF",
      };
    case "danger":
      return {
        background:
          "linear-gradient(180deg, rgba(248,113,113,0.34) 0%, rgba(127,29,29,0.44) 100%)",
        rimBorder: "rgba(252,165,165,0.52)",
        glowColor: "#f87171",
        textColor: "#FEF2F2",
      };
    case "glass":
    default:
      return {
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(14,16,28,0.32) 100%)",
        rimBorder: "rgba(255,255,255,0.26)",
        glowColor: accentColor,
        textColor: "#FFFFFF",
      };
  }
}

export interface ToastToneStyle {
  accent: string;
  iconBg: string;
  border: string;
  badgeBg: string;
  badgeText: string;
}

export function resolveToastToneStyle(
  tone: ToastTone = "info",
  accentColor = "#818cf8"
): ToastToneStyle {
  switch (tone) {
    case "success":
      return {
        accent: "#34d399",
        iconBg: "rgba(16, 185, 129, 0.22)",
        border: "rgba(52, 211, 153, 0.42)",
        badgeBg: "rgba(16, 185, 129, 0.2)",
        badgeText: "#6ee7b7",
      };
    case "warn":
      return {
        accent: "#fbbf24",
        iconBg: "rgba(251, 191, 36, 0.2)",
        border: "rgba(251, 191, 36, 0.44)",
        badgeBg: "rgba(251, 191, 36, 0.18)",
        badgeText: "#fde68a",
      };
    case "error":
      return {
        accent: "#f87171",
        iconBg: "rgba(248, 113, 113, 0.2)",
        border: "rgba(248, 113, 113, 0.46)",
        badgeBg: "rgba(248, 113, 113, 0.18)",
        badgeText: "#fecaca",
      };
    case "info":
    default:
      return {
        accent: accentColor,
        iconBg: `color-mix(in srgb, ${accentColor} 22%, transparent)`,
        border: `color-mix(in srgb, ${accentColor} 45%, rgba(255,255,255,0.22))`,
        badgeBg: `color-mix(in srgb, ${accentColor} 22%, transparent)`,
        badgeText: "#e0e7ff",
      };
  }
}

/**
 * Compute how many active toast items should be kept and which oldest IDs
 * should be evicted when `maxVisible` is exceeded.
 */
export function computeToastEvictions<T extends { id: string }>(
  activeItems: readonly T[],
  maxVisible: number
): T[] {
  const cap = Math.max(1, Math.min(8, Math.floor(maxVisible || 1)));
  if (activeItems.length <= cap) return [];
  const overflow = activeItems.length - cap;
  return activeItems.slice(0, overflow);
}

export type ToastTransitionPhase = "enter" | "dismiss" | "evict";

export interface ToastStackTransitionSpec {
  initialY: number;
  targetY: number;
  initialScale: number;
  targetScale: number;
  initialOpacity: number;
  targetOpacity: number;
  initialRefr: number;
  targetRefr: number;
  initialSquish: number;
  targetSquish: number;
  initialStretchY: number;
  targetStretchY: number;
  initialTiltX: number;
  targetTiltX: number;
  springY: readonly [number, number];
  springScale: readonly [number, number];
  springOpacity: readonly [number, number];
  springLayoutY: readonly [number, number];
}

/** @deprecated Prefer `SPRING_PRESETS` / `toSpringTuple` for new components. */
export const TOAST_LIQUID_SPRINGS = {
  enterY: toSpringTuple("gentle", 0.95, 0.59),
  enterX: toSpringTuple("gentle", 1.03, 0.64),
  layoutY: toSpringTuple("gentle", 0.88, 0.61),
  scale: toSpringTuple("gentle", 1.02, 0.57),
  opacity: toSpringTuple("gentle", 1.03, 0.93),
  evictY: toSpringTuple("gentle", 0.72, 0.66),
  evictScale: toSpringTuple("gentle", 0.8, 0.71),
  evictOpacity: toSpringTuple("gentle", 0.7, 0.86),
  refr: toSpringTuple("gentle", 0.52, 0.39),
  tilt: toSpringTuple("gentle", 0.57, 0.79),
  trans: toSpringTuple("gentle", 0.65, 0.79),
  glow: toSpringTuple("gentle", 0.93, 0.54),
  squish: toSpringTuple("bouncy", 0.95, 0.61),
  stretch: toSpringTuple("gentle", 0.85, 0.48),
} as const;

/**
 * Compute fluid liquid spring parameters and target kinematics for toast stack
 * entrance, manual dismissal, and overflow eviction animations.
 */
export function computeToastStackTransition(
  phase: ToastTransitionPhase,
  isTop: boolean
): ToastStackTransitionSpec {
  const dir = isTop ? -1 : 1;
  switch (phase) {
    case "enter":
      return {
        initialY: dir * 36,
        targetY: 0,
        initialScale: 0.82,
        targetScale: 1,
        initialOpacity: 0,
        targetOpacity: 1,
        initialRefr: 1.62,
        targetRefr: 0.95,
        initialSquish: -0.34,
        targetSquish: 0,
        initialStretchY: dir * 0.46,
        targetStretchY: 0,
        initialTiltX: isTop ? 5.5 : -5.5,
        targetTiltX: 0,
        springY: TOAST_LIQUID_SPRINGS.enterY,
        springScale: TOAST_LIQUID_SPRINGS.scale,
        springOpacity: TOAST_LIQUID_SPRINGS.opacity,
        springLayoutY: TOAST_LIQUID_SPRINGS.layoutY,
      };
    case "evict":
      return {
        initialY: 0,
        targetY: dir * 34,
        initialScale: 1,
        targetScale: 0.83,
        initialOpacity: 1,
        targetOpacity: 0,
        initialRefr: 1.12,
        targetRefr: 1.58,
        initialSquish: 0,
        targetSquish: 0.36,
        initialStretchY: 0,
        targetStretchY: dir * 0.42,
        initialTiltX: 0,
        targetTiltX: isTop ? -5.0 : 5.0,
        springY: TOAST_LIQUID_SPRINGS.evictY,
        springScale: TOAST_LIQUID_SPRINGS.evictScale,
        springOpacity: TOAST_LIQUID_SPRINGS.evictOpacity,
        springLayoutY: TOAST_LIQUID_SPRINGS.layoutY,
      };
    case "dismiss":
    default:
      return {
        initialY: 0,
        targetY: dir * 26,
        initialScale: 1,
        targetScale: 0.88,
        initialOpacity: 1,
        targetOpacity: 0,
        initialRefr: 1.05,
        targetRefr: 1.34,
        initialSquish: 0,
        targetSquish: 0.22,
        initialStretchY: 0,
        targetStretchY: dir * 0.28,
        initialTiltX: 0,
        targetTiltX: isTop ? -3.0 : 3.0,
        springY: TOAST_LIQUID_SPRINGS.evictY,
        springScale: TOAST_LIQUID_SPRINGS.evictScale,
        springOpacity: TOAST_LIQUID_SPRINGS.evictOpacity,
        springLayoutY: TOAST_LIQUID_SPRINGS.layoutY,
      };
  }
}

/** @deprecated Prefer `SPRING_PRESETS` / `toSpringTuple` for new components. */
export const DOCK_LIQUID_SPRINGS = {
  lensX: toSpringTuple("snappy", 0.93, 0.69),
  lensScale: toSpringTuple("snappy", 1.0, 0.72),
  lensPress: toSpringTuple("snappy", 0.91, 0.44),
  lensStretch: toSpringTuple("gentle", 1.0, 0.43),
  lensSkew: toSpringTuple("gentle", 1.07, 0.57),
  dragBias: toSpringTuple("bouncy", 0.95, 0.91),
  refr: toSpringTuple("gentle", 0.63, 0.46),
  glow: toSpringTuple("gentle", 1.07, 0.57),
  trayTilt: toSpringTuple("gentle", 0.63, 0.86),
  trayLift: toSpringTuple("gentle", 0.8, 0.75),
  tooltipX: toSpringTuple("crisp", 0.96, 0.67),
  tooltipPop: toSpringTuple("snappy", 1.0, 0.69),
  itemScale: toSpringTuple("snappy", 1.0, 0.66),
  itemLift: toSpringTuple("snappy", 1.0, 0.66),
  itemShift: toSpringTuple("snappy", 0.91, 0.75),
} as const;

/** @deprecated Prefer `SPRING_PRESETS` / `toSpringTuple` for new components. */
export const MODAL_LIQUID_SPRINGS = {
  openEnter: toSpringTuple("gentle", 0.85, 0.77),
  openExit: toSpringTuple("gentle", 0.68, 0.91),
  opacityEnter: toSpringTuple("gentle", 0.95, 1.0),
  opacityExit: toSpringTuple("gentle", 0.75, 1.0),
  refr: toSpringTuple("gentle", 0.48, 0.46),
  tilt: toSpringTuple("gentle", 0.55, 0.82),
  trans: toSpringTuple("gentle", 0.62, 0.82),
  glow: toSpringTuple("gentle", 0.93, 0.57),
  squish: toSpringTuple("sheet", 1.03, 0.5),
  stretch: toSpringTuple("gentle", 0.87, 0.54),
} as const;

export interface DockPressImpulse {
  trayLiftTarget: number;
  trayTiltY: number;
  iconScaleTarget: number;
  iconLiftTarget: number;
}

/**
 * Compute cushioned tray depression, directional roll, and active icon dip
 * when pressing down on a dock slot.
 */
export function computeDockPressImpulse(
  pointerOffsetPx: number,
  rootWidthPx: number
): DockPressImpulse {
  const halfW = Math.max(40, rootWidthPx * 0.5);
  const nx = Math.max(-1, Math.min(1, pointerOffsetPx / halfW));
  return {
    trayLiftTarget: 1.6,
    trayTiltY: nx * 1.6,
    iconScaleTarget: 0.91,
    iconLiftTarget: 2.5,
  };
}

/** @deprecated Prefer `SPRING_PRESETS` / `toSpringTuple` for new components. */
export const MENU_LIQUID_SPRINGS = {
  morphOpen: toSpringTuple("bouncy", 0.74, 0.93),
  morphClose: toSpringTuple("gentle", 0.82, 0.93),
  refr: toSpringTuple("gentle", 0.52, 0.43),
  pressSquish: toSpringTuple("bouncy", 1.0, 0.64),
  stretch: toSpringTuple("gentle", 0.92, 0.5),
  tilt: toSpringTuple("gentle", 0.58, 0.82),
  trans: toSpringTuple("gentle", 0.65, 0.82),
  glow: toSpringTuple("gentle", 0.97, 0.57),
  highlightY: toSpringTuple("snappy", 0.93, 0.81),
  highlightH: toSpringTuple("snappy", 0.91, 0.88),
  highlightAlpha: toSpringTuple("sheet", 1.0, 0.8),
  highlightStretch: toSpringTuple("bouncy", 1.0, 0.82),
  chevron: toSpringTuple("gentle", 1.07, 0.71),
} as const;

export interface MenuMorphInput {
  morphProgress: number;
  morphVelocity: number;
  triggerWidth: number;
  triggerHeight: number;
  menuWidth: number;
  expandedHeight: number;
  triggerRadius: number;
  menuRadius: number;
}

export interface MenuMorphGeometry {
  width: number;
  height: number;
  borderRadius: number;
  morphStretchX: number;
  morphStretchY: number;
  dividerOpacity: number;
}

/**
 * Compute smooth morphing shell dimensions, corner radius interpolation, and
 * velocity-coupled elastic stretch factors for LiquidGlassMenu.
 */
export function computeMenuMorphGeometry(
  input: MenuMorphInput
): MenuMorphGeometry {
  const clampedP = Math.max(0, Math.min(1.06, input.morphProgress));
  const width =
    input.triggerWidth + (input.menuWidth - input.triggerWidth) * clampedP;
  const height =
    input.triggerHeight + (input.expandedHeight - input.triggerHeight) * clampedP;
  const borderRadius = Math.max(
    10,
    input.triggerRadius + (input.menuRadius - input.triggerRadius) * clampedP
  );

  const safeVel = Number.isFinite(input.morphVelocity)
    ? Math.max(-8, Math.min(8, input.morphVelocity))
    : 0;
  const morphStretchX = -safeVel * 0.045;
  const morphStretchY = safeVel * 0.085;
  const dividerOpacity = Math.max(0, Math.min(1, clampedP)) * 0.14;

  return {
    width,
    height,
    borderRadius,
    morphStretchX,
    morphStretchY,
    dividerOpacity,
  };
}

/**
 * Compute subtle volume-preserving vertical gel stretch for the gliding menu
 * highlight capsule based on vertical velocity.
 */
export function computeMenuHighlightStretch(velocityY: number): {
  scaleX: number;
  scaleY: number;
} {
  const safeVel = Number.isFinite(velocityY) ? Math.abs(velocityY) : 0;
  const stretch = Math.min(0.18, safeVel / 1800);
  return {
    scaleX: 1 - stretch * 0.25,
    scaleY: 1 + stretch,
  };
}

export interface ModalLockedBounce {
  tiltX: number;
  tiltY: number;
  nudgeX: number;
  nudgeY: number;
}

/**
 * Compute directional recoil tilt and nudge when a user clicks outside a modal
 * with `closeOnBackdrop: false`, kicking the glass shell away from the click point.
 */
export function computeModalLockedBounce(
  clickX: number,
  clickY: number,
  dialogCenterX: number,
  dialogCenterY: number,
  halfWidth = 240,
  halfHeight = 160
): ModalLockedBounce {
  const rawX = (clickX - dialogCenterX) / Math.max(60, halfWidth);
  const rawY = (clickY - dialogCenterY) / Math.max(60, halfHeight);
  const nx = Math.max(-1.2, Math.min(1.2, rawX));
  const ny = Math.max(-1.2, Math.min(1.2, rawY));
  return {
    tiltX: -ny * 2.6,
    tiltY: nx * 2.8,
    nudgeX: -nx * 7,
    nudgeY: -ny * 5,
  };
}

/** @deprecated Prefer `SPRING_PRESETS` / `toSpringTuple` for new components. */
export const SEGMENTED_LIQUID_SPRINGS = {
  x: toSpringTuple("bouncy", 1.0, 0.8),
  w: toSpringTuple("bouncy", 0.95, 0.75),
  dragX: toSpringTuple("crisp", 1.15, 0.6),
  stretch: toSpringTuple("gentle", 0.87, 0.33),
  refr: toSpringTuple("gentle", 0.67, 0.45),
  press: toSpringTuple("bouncy", 0.95, 0.51),
  bias: toSpringTuple("gentle", 1.0, 0.54),
  skew: toSpringTuple("gentle", 0.93, 0.45),
  glass: toSpringTuple("gentle", 0.83, 0.79),
} as const;

export interface SegmentedMetric {
  left: number;
  width: number;
}

export interface SegmentedDragTarget {
  x: number;
  w: number;
  nearestIndex: number;
  overscrollBias: number;
}

/**
 * Compute continuous cursor-tracked thumb position, interpolated width,
 * nearest segment index, and soft edge rubber-band bias when dragging
 * across a LiquidGlassSegmented control.
 */
export function computeSegmentedDragTarget(
  localX: number,
  metrics: readonly SegmentedMetric[]
): SegmentedDragTarget {
  if (!metrics.length) {
    return { x: 0, w: 84, nearestIndex: 0, overscrollBias: 0 };
  }
  if (metrics.length === 1) {
    const only = metrics[0];
    const center = only.left + only.width / 2;
    const rawOverscroll = (localX - center) * 0.24;
    return {
      x: only.left,
      w: only.width,
      nearestIndex: 0,
      overscrollBias: Math.max(-14, Math.min(14, rawOverscroll)),
    };
  }

  const centers = metrics.map((m) => m.left + m.width / 2);
  let nearestIndex = 0;
  let bestDist = Infinity;
  for (let i = 0; i < centers.length; i++) {
    const d = Math.abs(localX - centers[i]);
    if (d < bestDist) {
      bestDist = d;
      nearestIndex = i;
    }
  }

  const firstCenter = centers[0];
  const lastCenter = centers[centers.length - 1];
  let overscrollBias = 0;
  let clampedCenter = localX;
  if (localX < firstCenter) {
    clampedCenter = firstCenter;
    overscrollBias = Math.max(-14, (localX - firstCenter) * 0.25);
  } else if (localX > lastCenter) {
    clampedCenter = lastCenter;
    overscrollBias = Math.min(14, (localX - lastCenter) * 0.25);
  }

  let segIdx = centers.length - 2;
  for (let i = 0; i < centers.length - 1; i++) {
    if (clampedCenter <= centers[i + 1]) {
      segIdx = i;
      break;
    }
  }
  const c0 = centers[segIdx];
  const c1 = centers[segIdx + 1];
  const span = Math.max(1, c1 - c0);
  const t = Math.max(0, Math.min(1, (clampedCenter - c0) / span));
  const w = metrics[segIdx].width * (1 - t) + metrics[segIdx + 1].width * t;
  const x = clampedCenter - w / 2;

  return { x, w, nearestIndex, overscrollBias };
}

export interface ModalDimensions {
  width: number;
  radius: number;
  padding: number;
}

export const MODAL_SIZE_MAP: Record<ModalSize, ModalDimensions> = {
  sm: { width: 380, radius: 22, padding: 22 },
  md: { width: 480, radius: 26, padding: 26 },
  lg: { width: 620, radius: 28, padding: 30 },
};

export function resolveModalDimensions(
  size: ModalSize = "md",
  customWidth?: number,
  customRadius?: number
): ModalDimensions {
  const base = MODAL_SIZE_MAP[size] ?? MODAL_SIZE_MAP.md;
  const width =
    typeof customWidth === "number" && Number.isFinite(customWidth)
      ? Math.max(280, Math.min(920, Math.round(customWidth)))
      : base.width;
  const radius =
    typeof customRadius === "number" && Number.isFinite(customRadius)
      ? Math.max(10, Math.min(44, Math.round(customRadius)))
      : base.radius;
  return { width, radius, padding: base.padding };
}

export interface StageBackdropMeta {
  id: StageBackdropMode;
  label: string;
  surfaceScheme: "dark" | "light";
  description: string;
}

export const DEFAULT_STAGE_BACKDROP_MODE: StageBackdropMode = "studio";

export const STAGE_BACKDROP_ORDER: readonly StageBackdropMode[] = [
  "studio",
  "dark",
  "light",
  "text",
  "image",
  "aurora",
  "neon",
  "marble",
  "botanical",
  "horizon",
];

export const STAGE_BACKDROP_PRESETS: Record<StageBackdropMode, StageBackdropMeta> = {
  studio: {
    id: "studio",
    label: "Studio",
    surfaceScheme: "dark",
    description: "Classic studio wallpaper default backdrop with crisp contrast",
  },
  dark: {
    id: "dark",
    label: "Dark",
    surfaceScheme: "dark",
    description: "Nocturnal optical prism ribbons for high-contrast dispersion",
  },
  light: {
    id: "light",
    label: "Light",
    surfaceScheme: "light",
    description: "Bright frosted-glass daylight gallery with pastel caustic rays",
  },
  text: {
    id: "text",
    label: "Text",
    surfaceScheme: "dark",
    description: "High-contrast typography & vector grid to inspect lens refraction",
  },
  image: {
    id: "image",
    label: "Image",
    surfaceScheme: "dark",
    description: "Custom uploaded photo or architectural glass test artwork",
  },
  aurora: {
    id: "aurora",
    label: "Aurora",
    surfaceScheme: "dark",
    description: "Emerald, cyan & violet aurora borealis over dark obsidian water",
  },
  neon: {
    id: "neon",
    label: "Neon",
    surfaceScheme: "dark",
    description: "Rain-slicked slate glass facade with amber & cobalt reflections",
  },
  marble: {
    id: "marble",
    label: "Marble",
    surfaceScheme: "dark",
    description: "Nero Marquina charcoal marble with burnished champagne veins",
  },
  botanical: {
    id: "botanical",
    label: "Botanical",
    surfaceScheme: "dark",
    description: "Sunlit emerald conservatory foliage & misted glasshouse arches",
  },
  horizon: {
    id: "horizon",
    label: "Horizon",
    surfaceScheme: "dark",
    description: "Sculpted twilight desert dunes with warm amber-indigo contrast",
  },
};

export function normalizeStageBackdropMode(raw: unknown): StageBackdropMode {
  if (typeof raw === "string" && (STAGE_BACKDROP_ORDER as readonly string[]).includes(raw)) {
    return raw as StageBackdropMode;
  }
  return DEFAULT_STAGE_BACKDROP_MODE;
}

// ── Split Action Button Kinematics ────────────────────────────────────────────

/** @deprecated Prefer `SPRING_PRESETS` / `toSpringTuple` for new components. */
export const SPLIT_ACTION_LIQUID_SPRINGS = {
  merge: toSpringTuple("gentle", 1.05, 0.59),
  squish: toSpringTuple("snappy", 0.93, 0.56),
  refr: toSpringTuple("gentle", 0.67, 0.48),
  glow: toSpringTuple("gentle", 0.97, 0.61),
} as const;

export interface SplitMergeInput {
  mergeProgress: number;
  mergeVelocity: number;
  gap: number;
  height: number;
}

export interface SplitMergeGeometry {
  pillShiftX: number;
  arrowShiftX: number;
  innerRadius: number;
  outerRadius: number;
  bridgeOpacity: number;
  bridgeWidth: number;
  stretchX: number;
  stretchY: number;
}

/**
 * Compute synchronized inward translation, inner-corner fusion radius, meniscus
 * bridge visibility, and velocity stretch for the mergeable pill + arrow keys.
 */
export function computeSplitMergeGeometry(
  input: SplitMergeInput
): SplitMergeGeometry {
  const p = Math.max(0, Math.min(1.08, input.mergeProgress));
  const clampedP = Math.max(0, Math.min(1, p));
  const outerRadius = Math.max(10, input.height / 2);
  const halfGap = Math.max(0, input.gap) / 2;

  // Keys slide symmetrically inward to meet tightly at the center seam (with tiny 1.5px fuse overlap at p=1)
  const travel = halfGap + 1.5;
  const pillShiftX = p * travel;
  const arrowShiftX = p === 0 ? 0 : -p * travel;

  // Facing inner corners stay pill-rounded until keys nearly touch, then fuse smoothly to a clean seam or continuous capsule
  const innerMorph = Math.max(0, Math.min(1, (clampedP - 0.18) / 0.82));
  const innerRadius = Math.max(2, outerRadius * (1 - innerMorph * 0.88));

  // Luminous meniscus peaks mid-fusion (p ≈ 0.52) and settles gently into subtle unified rim glow
  const bell = Math.sin(clampedP * Math.PI);
  const bridgeOpacity = Math.max(0, Math.min(1, bell * 0.92 + clampedP * 0.12));
  const bridgeWidth = Math.max(8, input.gap * (1 - clampedP * 0.55) + 12);

  const safeVel = Number.isFinite(input.mergeVelocity)
    ? Math.max(-7, Math.min(7, input.mergeVelocity))
    : 0;
  const stretchX = Math.abs(safeVel) * 0.018;
  const stretchY = safeVel === 0 ? 0 : -Math.abs(safeVel) * 0.011;

  return {
    pillShiftX,
    arrowShiftX,
    innerRadius,
    outerRadius,
    bridgeOpacity,
    bridgeWidth,
    stretchX,
    stretchY,
  };
}

// ── Slide To Confirm Kinematics ───────────────────────────────────────────────

/** @deprecated Prefer `SPRING_PRESETS` / `toSpringTuple` for new components. */
export const SLIDE_CONFIRM_LIQUID_SPRINGS = {
  pos: toSpringTuple("sheet", 0.97, 0.7),
  squish: toSpringTuple("snappy", 0.91, 0.53),
  stretch: toSpringTuple("gentle", 0.97, 0.5),
  refr: toSpringTuple("gentle", 0.65, 0.48),
  glow: toSpringTuple("gentle", 0.93, 0.64),
} as const;

/**
 * Normalize drag pointer offset along usable track span with gentle end-cap rubber-banding.
 */
export function computeSlideConfirmProgress(
  deltaPx: number,
  usableSpanPx: number
): number {
  const span = Math.max(1, usableSpanPx);
  const raw = deltaPx / span;
  if (raw <= 0) {
    // Soft rubber-band resistance below 0
    return Math.max(-0.04, raw * 0.22);
  }
  if (raw >= 1) {
    // Soft rubber-band resistance past end cap
    return Math.min(1.04, 1 + (raw - 1) * 0.22);
  }
  return raw;
}

/**
 * Determine if slide release ratio meets or exceeds confirmation threshold.
 */
export function shouldConfirmSlide(
  progress: number,
  threshold = 0.84
): boolean {
  const safeThreshold = Math.max(0.55, Math.min(0.98, threshold));
  return progress >= safeThreshold;
}

// ── Floating Select / Dropdown / Popover Menu Placement ───────────────────────

/** @deprecated Prefer `SPRING_PRESETS` / `toSpringTuple` for new components. */
export const POPOVER_LIQUID_SPRINGS = {
  openEnter: toSpringTuple("gentle", 1.05, 0.7),
  openExit: toSpringTuple("gentle", 0.87, 0.86),
  highlightY: toSpringTuple("snappy", 0.93, 0.81),
  highlightH: toSpringTuple("snappy", 0.91, 0.88),
  highlightAlpha: toSpringTuple("sheet", 1.0, 0.8),
  chevron: toSpringTuple("sheet", 0.97, 0.7),
  refr: toSpringTuple("gentle", 0.63, 0.46),
} as const;

export interface FloatingPlacementInput {
  triggerWidth: number;
  menuWidth: number;
  align: "left" | "center" | "right";
  preferredSide: "bottom" | "top";
  spaceBelow: number;
  spaceAbove: number;
  menuHeight: number;
  gap?: number;
}

export interface FloatingPlacementResult {
  side: "bottom" | "top";
  offsetX: number;
  offsetY: number;
  caretX: number;
}

/**
 * Compute side flip (bottom vs top), horizontal alignment offset, and exact
 * directional caret X position anchored back to the center of the trigger button.
 */
export function computeFloatingMenuPlacement(
  input: FloatingPlacementInput
): FloatingPlacementResult {
  const gap = input.gap ?? 12;
  let side: "bottom" | "top" = input.preferredSide;
  if (
    side === "bottom" &&
    input.spaceBelow < input.menuHeight + gap &&
    input.spaceAbove > input.spaceBelow
  ) {
    side = "top";
  } else if (
    side === "top" &&
    input.spaceAbove < input.menuHeight + gap &&
    input.spaceBelow > input.spaceAbove
  ) {
    side = "bottom";
  }

  let offsetX = 0;
  if (input.align === "center") {
    offsetX = (input.triggerWidth - input.menuWidth) / 2;
  } else if (input.align === "right") {
    offsetX = input.triggerWidth - input.menuWidth;
  }

  const triggerCenter = input.triggerWidth / 2;
  const rawCaretX = triggerCenter - offsetX;
  const caretX = Math.max(20, Math.min(Math.max(20, input.menuWidth - 20), rawCaretX));

  return {
    side,
    offsetX,
    offsetY: gap,
    caretX,
  };
}

// ── Shared Solid-Rest Color & WCAG Contrast Utilities ────────────────────────

export function parseRgbColor(color: string): [number, number, number] | null {
  const c = color.trim().toLowerCase();
  if (c === "white") return [255, 255, 255];
  if (c === "black") return [0, 0, 0];
  if (c.startsWith("#")) {
    let hex = c.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      hex = hex
        .slice(0, 3)
        .split("")
        .map((ch) => ch + ch)
        .join("");
    }
    if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        return [r, g, b];
      }
    }
  }
  const rgbMatch = c.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  return null;
}

export function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

export function contrastRatio(
  colorA: string,
  colorB: string
): number | null {
  const a = parseRgbColor(colorA);
  const b = parseRgbColor(colorB);
  if (!a || !b) return null;
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function isLightCssColor(color: string, threshold = 0.45): boolean {
  const rgb = parseRgbColor(color);
  if (!rgb) return false;
  return relativeLuminance(rgb) > threshold;
}

export function resolveContrastForeground(
  preferred: string,
  background: string,
  minRatio = 4.5
): string {
  const ratio = contrastRatio(preferred, background);
  if (ratio !== null && ratio < minRatio) {
    const darkRatio = contrastRatio("#0F172A", background) ?? 0;
    const lightRatio = contrastRatio("#FFFFFF", background) ?? 0;
    return darkRatio >= lightRatio ? "#0F172A" : "#FFFFFF";
  }
  return preferred;
}
