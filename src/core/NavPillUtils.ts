/**
 * Pure, DOM-free scroll hysteresis and width-morph geometry helpers
 * for LiquidGlassNavPill (scroll-reactive expanding/shrinking bottom nav pill).
 */

import { toSpringTuple } from "./Spring.ts";

export type NavPillLabelMode = "none" | "active" | "always";
export type NavPillAlign = "center" | "left" | "right";
export type NavPillCollapseAlign = "same" | "left" | "center" | "right";

export interface NavPillItemDescriptor {
  id: string;
  label: string;
  icon: string;
  disabled?: boolean;
}

export interface NavPillScrollTrackerState {
  lastScrollY: number;
  accumulatedDown: number;
  accumulatedUp: number;
  collapsed: boolean;
}

export interface NavPillScrollConfig {
  /** Whether scroll-driven collapse/expand is active. Default: true */
  autoCollapse?: boolean;
  /** Scroll distance in px moved downward before shrinking. Default: 36 */
  downThreshold?: number;
  /** Scroll distance in px moved upward before expanding. Default: 22 */
  upThreshold?: number;
  /** Always stay expanded when scrollTop <= this value. Default: 28 */
  topRevealOffset?: number;
  /** Ignore tiny sub-pixel scroll jitter below this delta. Default: 1.5 */
  minDelta?: number;
}

export type NavPillScrollAction = "none" | "collapse" | "expand";

export interface NavPillScrollStepResult {
  action: NavPillScrollAction;
  nextState: NavPillScrollTrackerState;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Create an initial scroll tracker state starting at the given scroll position.
 */
export function createNavPillScrollState(
  initialScrollY = 0,
  initiallyCollapsed = false
): NavPillScrollTrackerState {
  return {
    lastScrollY: Number.isFinite(initialScrollY) ? Math.max(0, initialScrollY) : 0,
    accumulatedDown: 0,
    accumulatedUp: 0,
    collapsed: initiallyCollapsed,
  };
}

/**
 * Evaluate the next scroll-driven expand/collapse action with hysteresis so
 * small wheel jitters or rubber-band overscroll never cause pill flicker.
 */
export function stepNavPillScrollState(
  state: NavPillScrollTrackerState,
  rawScrollY: number,
  config: NavPillScrollConfig = {}
): NavPillScrollStepResult {
  const safeScrollY = Number.isFinite(rawScrollY) ? Math.max(0, rawScrollY) : 0;
  const autoCollapse = config.autoCollapse !== false;
  const downThreshold = Math.max(8, config.downThreshold ?? 36);
  const upThreshold = Math.max(6, config.upThreshold ?? 22);
  const topRevealOffset = Math.max(0, config.topRevealOffset ?? 28);
  const minDelta = Math.max(0, config.minDelta ?? 1.5);

  if (!autoCollapse) {
    return {
      action: "none",
      nextState: {
        ...state,
        lastScrollY: safeScrollY,
        accumulatedDown: 0,
        accumulatedUp: 0,
      },
    };
  }

  // Always reveal the full navigation bar near the top of the scroll viewport.
  if (safeScrollY <= topRevealOffset) {
    const action: NavPillScrollAction = state.collapsed ? "expand" : "none";
    return {
      action,
      nextState: {
        lastScrollY: safeScrollY,
        accumulatedDown: 0,
        accumulatedUp: 0,
        collapsed: false,
      },
    };
  }

  const delta = safeScrollY - state.lastScrollY;
  if (Math.abs(delta) < minDelta) {
    return {
      action: "none",
      nextState: {
        ...state,
        lastScrollY: safeScrollY,
      },
    };
  }

  if (delta > 0) {
    const accumulatedDown = state.accumulatedDown + delta;
    if (!state.collapsed && accumulatedDown >= downThreshold) {
      return {
        action: "collapse",
        nextState: {
          lastScrollY: safeScrollY,
          accumulatedDown: 0,
          accumulatedUp: 0,
          collapsed: true,
        },
      };
    }
    return {
      action: "none",
      nextState: {
        lastScrollY: safeScrollY,
        accumulatedDown,
        accumulatedUp: 0,
        collapsed: state.collapsed,
      },
    };
  }

  // delta < 0 (scrolling back up)
  const accumulatedUp = state.accumulatedUp + Math.abs(delta);
  if (state.collapsed && accumulatedUp >= upThreshold) {
    return {
      action: "expand",
      nextState: {
        lastScrollY: safeScrollY,
        accumulatedDown: 0,
        accumulatedUp: 0,
        collapsed: false,
      },
    };
  }
  return {
    action: "none",
    nextState: {
      lastScrollY: safeScrollY,
      accumulatedDown: 0,
      accumulatedUp,
      collapsed: state.collapsed,
    },
  };
}

export interface NavPillMorphFrame {
  /** Interpolated pill outer width in px. */
  widthPx: number;
  /** Expanded nav items strip opacity in [0, 1]. */
  itemsOpacity: number;
  /** Expanded nav items subtle horizontal scale during collapse/expand. */
  itemsScale: number;
  /** Collapsed single-icon button opacity in [0, 1]. */
  collapsedIconOpacity: number;
  /** Collapsed single-icon button scale in [0.7, 1.08]. */
  collapsedIconScale: number;
  /** Corner border radius in px (stays full capsule / circle at all widths). */
  borderRadiusPx: number;
}

/**
 * Compute smooth width-morph frame metrics for a given expansion progress.
 * `expandProgress`: 0 = fully collapsed (circle with single icon),
 *                   1 = fully expanded (full width showing all icons).
 * Allows slight damped spring overshoot (e.g. -0.04..1.06) on width while
 * keeping opacities strictly clamped to [0, 1].
 */
export function computeNavPillMorphFrame(
  expandedWidthPx: number,
  collapsedSizePx: number,
  heightPx: number,
  expandProgress: number
): NavPillMorphFrame {
  const safeHeight = Math.max(40, heightPx);
  const safeCollapsed = Math.max(safeHeight, collapsedSizePx);
  const safeExpanded = Math.max(safeCollapsed, expandedWidthPx);
  const p = Number.isFinite(expandProgress) ? expandProgress : 1;

  const widthPx = Math.max(
    safeCollapsed * 0.94,
    safeCollapsed + (safeExpanded - safeCollapsed) * p
  );

  const clamped = clamp(p, 0, 1);

  // Expanded items appear cleanly in the upper 65% of the width reveal so
  // glyphs never crush inside the narrow capsule.
  const itemsOpacity = clamp((clamped - 0.32) / 0.56, 0, 1);
  const itemsScale = 0.86 + 0.14 * clamp(p, -0.1, 1.05);

  // Collapsed single icon stays vivid when compact and crossfades smoothly away
  // as soon as the pill widens past the circle footprint.
  const collapsedIconOpacity = clamp(1 - (clamped - 0.06) / 0.36, 0, 1);
  const collapsedIconScale = 0.72 + 0.28 * (1 - clamp(clamped, 0, 1));

  return {
    widthPx: Number(widthPx.toFixed(2)),
    itemsOpacity: Number(itemsOpacity.toFixed(3)),
    itemsScale: Number(itemsScale.toFixed(4)),
    collapsedIconOpacity: Number(collapsedIconOpacity.toFixed(3)),
    collapsedIconScale: Number(collapsedIconScale.toFixed(4)),
    borderRadiusPx: Number((safeHeight / 2).toFixed(2)),
  };
}

export interface CollapsedIconResolution {
  id: string | null;
  icon: string;
  label: string;
}

/**
 * Deterministically resolve which icon and accessible label should represent
 * the collapsed single-icon pill:
 *   1. Custom `collapsedIcon` string override if non-empty
 *   2. Explicit `collapsedItemId` matching an item in `items` (use `"__active__"` to follow active item)
 *   3. Item with `id === "home"` if present
 *   4. Currently active item
 *   5. First item
 */
export function resolveCollapsedIcon(
  items: NavPillItemDescriptor[],
  options: {
    collapsedItemId?: string | null;
    activeId?: string | null;
    customIcon?: string | null;
    customLabel?: string | null;
  } = {}
): CollapsedIconResolution {
  const customIcon = options.customIcon?.trim();
  if (customIcon) {
    return {
      id: null,
      icon: customIcon,
      label: options.customLabel?.trim() || "Expand navigation",
    };
  }

  if (items.length === 0) {
    return {
      id: null,
      icon: "",
      label: options.customLabel?.trim() || "Expand navigation",
    };
  }

  const findById = (id?: string | null) =>
    id ? items.find((item) => item.id === id) : undefined;

  if (options.collapsedItemId === "__active__") {
    const active = findById(options.activeId) ?? items[0];
    return {
      id: active.id,
      icon: active.icon,
      label: options.customLabel?.trim() || `Expand navigation (${active.label})`,
    };
  }

  const explicit = findById(options.collapsedItemId);
  if (explicit) {
    return {
      id: explicit.id,
      icon: explicit.icon,
      label: options.customLabel?.trim() || `Expand navigation (${explicit.label})`,
    };
  }

  const homeItem = findById("home");
  if (homeItem) {
    return {
      id: homeItem.id,
      icon: homeItem.icon,
      label: options.customLabel?.trim() || `Expand navigation (${homeItem.label})`,
    };
  }

  const activeItem = findById(options.activeId);
  if (activeItem) {
    return {
      id: activeItem.id,
      icon: activeItem.icon,
      label: options.customLabel?.trim() || `Expand navigation (${activeItem.label})`,
    };
  }

  const first = items[0];
  return {
    id: first.id,
    icon: first.icon,
    label: options.customLabel?.trim() || `Expand navigation (${first.label})`,
  };
}

/**
 * Compute keyboard navigation focus index stepping across enabled nav items.
 */
export function stepNavPillFocusIndex(
  items: Pick<NavPillItemDescriptor, "disabled">[],
  current: number,
  delta: number
): number {
  const n = items.length;
  if (n === 0) return -1;
  const dir = delta >= 0 ? 1 : -1;
  let idx = current < 0 ? (dir > 0 ? -1 : n) : current;
  for (let tries = 0; tries < n; tries++) {
    idx = (idx + dir + n) % n;
    if (!items[idx].disabled) return idx;
  }
  return -1;
}

/**
 * Return the first or last enabled nav item index for Home / End keys.
 */
export function boundaryNavPillFocusIndex(
  items: Pick<NavPillItemDescriptor, "disabled">[],
  edge: "first" | "last"
): number {
  if (items.length === 0) return -1;
  if (edge === "first") {
    return items.findIndex((item) => !item.disabled);
  }
  for (let i = items.length - 1; i >= 0; i--) {
    if (!items[i].disabled) return i;
  }
  return -1;
}

// ── Dock-Inspired Liquid Spring Physics Helpers ─────────────────────────────

/**
 * Continuous Hooke's-law spring constants tailored for variable-width bottom
 * nav pill morphing — sharing the tactile liquid feel of `DOCK_LIQUID_SPRINGS`
 * while staying taut and glitch-free across rapid length changes.
 */
export const NAVPILL_LIQUID_SPRINGS = {
  widthExpand: toSpringTuple("bouncy", 0.78, 1.08),
  widthCollapse: toSpringTuple("snappy", 0.72, 0.92),
  widthResize: toSpringTuple("gentle", 1.12, 1.05),
  indicatorX: toSpringTuple("snappy", 0.9, 0.74),
  indicatorW: toSpringTuple("snappy", 0.86, 0.78),
  indicatorStretch: toSpringTuple("gentle", 1.0, 0.46),
  indicatorSkew: toSpringTuple("gentle", 1.05, 0.6),
  indicatorPress: toSpringTuple("snappy", 0.9, 0.5),
  hoverGlow: toSpringTuple("gentle", 1.05, 0.6),
  pillLift: toSpringTuple("gentle", 0.85, 0.8),
  dragBias: toSpringTuple("bouncy", 0.92, 0.9),
} as const;

export type NavPillWidthSpringMode = "expand" | "collapse" | "resize";

export interface NavPillSpringOverrides {
  stiffness?: number;
  damping?: number;
}

/**
 * Scale the baseline width spring `(stiffness, damping)` pair from the user's
 * `durationMs` setting (420 ms = 1.0×) while preserving damping ratio ζ so the
 * pill never turns overly bouncy or sluggish at extreme slider values.
 * Optional explicit `stiffness` and `damping` overrides take precedence.
 */
export function computeNavPillWidthSpringParams(
  durationMs = 420,
  mode: NavPillWidthSpringMode = "expand",
  overrides?: NavPillSpringOverrides
): readonly [number, number] {
  const base =
    mode === "collapse"
      ? NAVPILL_LIQUID_SPRINGS.widthCollapse
      : mode === "resize"
      ? NAVPILL_LIQUID_SPRINGS.widthResize
      : NAVPILL_LIQUID_SPRINGS.widthExpand;

  const safeDur = clamp(Number.isFinite(durationMs) ? durationMs : 420, 140, 900);
  const speedScale = 420 / safeDur; // shorter duration -> stiffer, faster spring
  const derivedStiff = Math.round(clamp(base[0] * speedScale * speedScale, 75, 1600));
  const derivedDamp = Number(clamp(base[1] * speedScale, 11, 88).toFixed(2));

  const hasCustomStiff = overrides?.stiffness !== undefined && Number.isFinite(overrides.stiffness);
  const hasCustomDamp = overrides?.damping !== undefined && Number.isFinite(overrides.damping);
  const stiffness = hasCustomStiff ? Math.round(clamp(overrides!.stiffness!, 80, 1200)) : derivedStiff;
  const damping = hasCustomDamp ? Number(clamp(overrides!.damping!, 8, 80).toFixed(2)) : derivedDamp;
  return [stiffness, damping] as const;
}

/**
 * Convert live width-spring velocity (px/s) into subtle volume-preserving
 * horizontal/vertical capsule elasticity so length changes feel fluid like
 * liquid glass without distorting icons or clipping labels.
 */
export function computeNavPillLengthStretch(
  velocityPxPerSec: number,
  maxStretch = 0.036
): { scaleX: number; scaleY: number } {
  const v = Number.isFinite(velocityPxPerSec) ? Math.abs(velocityPxPerSec) : 0;
  const cap = clamp(maxStretch, 0, 0.08);
  const stretch = cap * Math.min(1, v / 1500);
  const scaleX = Number((1 + stretch).toFixed(4));
  const scaleY = Number((1 / Math.sqrt(scaleX)).toFixed(4));
  return { scaleX, scaleY };
}

/**
 * Derive normalized expansion progress from the live spring width so icon
 * crossfades and collapsed trigger scale stay strictly locked to the pill's
 * real rendered length even during rapid mid-flight reversals.
 */
export function computeNavPillProgressFromWidth(
  currentWidthPx: number,
  collapsedSizePx: number,
  expandedWidthPx: number
): number {
  const span = expandedWidthPx - collapsedSizePx;
  if (!Number.isFinite(span) || span <= 1) {
    return currentWidthPx > collapsedSizePx ? 1 : 0;
  }
  const raw = (currentWidthPx - collapsedSizePx) / span;
  return Number(clamp(raw, -0.06, 1.08).toFixed(4));
}

/**
 * Compute natural expanded width cleanly from measured button widths without
 * forcing destructive layout toggles on the active pill wrapper.
 */
export function computeNavPillExpandedWidth(
  itemWidths: number[],
  gapPx: number,
  padXPx: number,
  minCollapsedPx: number
): number {
  const count = itemWidths.length;
  const totalItems = itemWidths.reduce(
    (sum, w) => sum + (Number.isFinite(w) && w > 0 ? w : 0),
    0
  );
  const totalGap = count > 1 ? Math.max(0, gapPx) * (count - 1) : 0;
  const padTotal = Math.max(4, padXPx) * 2;
  return Math.max(minCollapsedPx, Math.ceil(totalItems + totalGap + padTotal));
}

/**
 * Resolve the effective horizontal alignment when the pill is collapsed.
 * When `collapseAlign` is omitted or `'same'`, it preserves the expanded `align`.
 */
export function resolveNavPillCollapseAlign(
  expandedAlign: NavPillAlign = "center",
  collapseAlign?: NavPillCollapseAlign
): NavPillAlign {
  if (!collapseAlign || collapseAlign === "same") {
    return expandedAlign;
  }
  return collapseAlign;
}

function alignLeftOffset(trackW: number, pillW: number, align: NavPillAlign): number {
  if (align === "left") return 0;
  if (align === "right") return Math.max(0, trackW - pillW);
  return Math.max(0, (trackW - pillW) / 2);
}

/**
 * Compute continuous GPU translateX offset (px from left edge of mount track)
 * so the pill seamlessly glides between its expanded alignment and its
 * collapsed side (`'left' | 'center' | 'right' | 'same'`) locked directly to
 * the live width spring progress (zero flexbox jump!).
 */
export function computeNavPillSlideOffsetX(
  trackWidthPx: number,
  expandedWidthPx: number,
  collapsedSizePx: number,
  expandedAlign: NavPillAlign,
  collapseAlign: NavPillCollapseAlign | undefined,
  expandProgress: number
): number {
  const safeExpanded = Math.max(collapsedSizePx, expandedWidthPx);
  const safeTrack = Math.max(safeExpanded, Number.isFinite(trackWidthPx) ? trackWidthPx : safeExpanded);
  const targetCollapseAlign = resolveNavPillCollapseAlign(expandedAlign, collapseAlign);
  const expandedLeft = alignLeftOffset(safeTrack, safeExpanded, expandedAlign);
  const collapsedLeft = alignLeftOffset(safeTrack, collapsedSizePx, targetCollapseAlign);
  const p = clamp(Number.isFinite(expandProgress) ? expandProgress : 1, -0.06, 1.08);
  const x = collapsedLeft + (expandedLeft - collapsedLeft) * p;
  return Number(clamp(x, 0, Math.max(0, safeTrack - collapsedSizePx)).toFixed(2));
}

export interface NavPillItemMorphState {
  opacity: number;
  scale: number;
  translateXPx: number;
  blurPx: number;
  labelOpacity: number;
}

/**
 * Compute seamless Apple iOS-style per-item transform/opacity during pill
 * collapse and expansion:
 * - When `hasSharedAnchor && isAnchorItem`, the surviving icon NEVER fades out
 *   or blinks — it remains at `opacity: 1` and glides smoothly from its slot
 *   to the exact dead center of the shrinking capsule.
 * - Sibling items gracefully dissolve, soften, shrink, and tuck inward toward
 *   the pill center before the capsule closes over them.
 */
export function computeNavPillItemMorphState(options: {
  isAnchorItem: boolean;
  itemCenterOffsetPx: number;
  expandProgress: number;
  hasSharedAnchor: boolean;
}): NavPillItemMorphState {
  const p = clamp(Number.isFinite(options.expandProgress) ? options.expandProgress : 1, 0, 1);
  // Smooth ease-out cubic keeps motion calm and Apple-like
  const inv = 1 - p;
  const smoothInv = inv * inv * (3 - 2 * inv);

  // Labels fade early so glyphs never squeeze inside the shrinking capsule
  const labelOpacity = Number(clamp((p - 0.56) / 0.34, 0, 1).toFixed(3));

  if (options.hasSharedAnchor && options.isAnchorItem) {
    // Surviving icon stays 100% opaque throughout the entire morph!
    const translateXPx = Number((-options.itemCenterOffsetPx * smoothInv).toFixed(2));
    const scale = Number((1 + 0.05 * smoothInv).toFixed(4));
    return {
      opacity: 1,
      scale,
      translateXPx,
      blurPx: 0,
      labelOpacity,
    };
  }

  // Non-anchor items tuck smoothly inward, soften, and fade before edges pinch
  const fadeNorm = clamp((p - 0.30) / 0.52, 0, 1);
  const opacity = Number((fadeNorm * fadeNorm * (3 - 2 * fadeNorm)).toFixed(3));
  const scale = Number((0.62 + 0.38 * p).toFixed(4));
  const translateXPx = Number((-options.itemCenterOffsetPx * smoothInv * 0.44).toFixed(2));
  const blurPx = p >= 0.99 ? 0 : Number(((1 - opacity) * 3.2).toFixed(2));

  return {
    opacity,
    scale,
    translateXPx,
    blurPx,
    labelOpacity,
  };
}


