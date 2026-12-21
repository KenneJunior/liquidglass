/**
 * Pure DOM-free geometry and navigation helpers for LiquidGlassBottomSheet,
 * LiquidGlassTooltip, and LiquidGlassTabs.
 */

export type TooltipPlacement = "top" | "bottom" | "left" | "right";

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface SheetSnapResult {
  action: "dismiss" | "snap";
  index: number;
  ratio: number;
}

export interface TooltipPositionResult {
  x: number;
  y: number;
  placement: TooltipPlacement;
  arrowOffset: number;
}

/**
 * Normalize and sort sheet snap point height ratios ascending within (0.15, 0.98].
 */
export function normalizeSnapPoints(points?: number[]): number[] {
  const source = points && points.length > 0 ? points : [0.44, 0.82];
  const cleaned = source
    .filter((v) => Number.isFinite(v))
    .map((v) => Math.max(0.18, Math.min(0.96, v)))
    .sort((a, b) => a - b);
  const unique: number[] = [];
  for (const val of cleaned) {
    if (unique.length === 0 || Math.abs(val - unique[unique.length - 1]) > 0.03) {
      unique.push(val);
    }
  }
  return unique.length > 0 ? unique : [0.44, 0.82];
}

/**
 * Decide whether a dragged bottom sheet should dismiss or snap to a detent.
 * @param currentRatio Current visible height fraction [0..1]
 * @param velocityPxPerMs Downward drag velocity in px/ms (positive = dragging down)
 * @param snapPoints Sorted height ratios ascending
 * @param dismissThreshold Fraction of lowest snap point below which sheet closes
 */
export function computeSheetSnapTarget(
  currentRatio: number,
  velocityPxPerMs: number,
  snapPoints: number[],
  dismissThreshold = 0.55
): SheetSnapResult {
  const points = normalizeSnapPoints(snapPoints);
  const lowest = points[0];

  // Fast downward flick dismisses immediately if below mid-point or already at lowest detent
  if (velocityPxPerMs > 0.65 && (currentRatio <= lowest + 0.14 || velocityPxPerMs > 1.35)) {
    return { action: "dismiss", index: -1, ratio: 0 };
  }
  // Fast upward flick advances one detent up from nearest current position
  if (velocityPxPerMs < -0.65 && points.length > 1) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < points.length; i++) {
      const d = Math.abs(points[i] - currentRatio);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const nextIdx = Math.min(points.length - 1, bestIdx + 1);
    return { action: "snap", index: nextIdx, ratio: points[nextIdx] };
  }

  if (currentRatio < lowest * dismissThreshold) {
    return { action: "dismiss", index: -1, ratio: 0 };
  }

  let closestIdx = 0;
  let closestDist = Infinity;
  for (let i = 0; i < points.length; i++) {
    const dist = Math.abs(points[i] - currentRatio);
    if (dist < closestDist) {
      closestDist = dist;
      closestIdx = i;
    }
  }
  return { action: "snap", index: closestIdx, ratio: points[closestIdx] };
}

/**
 * Compute viewport/container-clamped tooltip position with automatic side flip
 * when preferred placement overflows the boundary box.
 */
export function computeTooltipPosition(
  anchor: RectLike,
  tip: { width: number; height: number },
  bounds: RectLike,
  preferred: TooltipPlacement = "top",
  offset = 10,
  padding = 8
): TooltipPositionResult {
  const minX = bounds.left + padding;
  const maxX = Math.max(minX, bounds.left + bounds.width - tip.width - padding);
  const minY = bounds.top + padding;
  const maxY = Math.max(minY, bounds.top + bounds.height - tip.height - padding);

  const anchorCx = anchor.left + anchor.width / 2;
  const anchorCy = anchor.top + anchor.height / 2;

  const fitsSide = (side: TooltipPlacement): boolean => {
    if (side === "top") return anchor.top - offset - tip.height >= minY;
    if (side === "bottom") return anchor.top + anchor.height + offset + tip.height <= bounds.top + bounds.height - padding;
    if (side === "left") return anchor.left - offset - tip.width >= minX;
    return anchor.left + anchor.width + offset + tip.width <= bounds.left + bounds.width - padding;
  };

  const opposite: Record<TooltipPlacement, TooltipPlacement> = {
    top: "bottom",
    bottom: "top",
    left: "right",
    right: "left",
  };

  let placement: TooltipPlacement = preferred;
  if (!fitsSide(preferred) && fitsSide(opposite[preferred])) {
    placement = opposite[preferred];
  } else if (!fitsSide(preferred)) {
    const fallbackOrder: TooltipPlacement[] = ["top", "bottom", "right", "left"];
    const found = fallbackOrder.find((side) => fitsSide(side));
    if (found) placement = found;
  }

  let x = 0;
  let y = 0;
  let arrowOffset = 0;

  if (placement === "top" || placement === "bottom") {
    x = Math.max(minX, Math.min(maxX, anchorCx - tip.width / 2));
    y =
      placement === "top"
        ? Math.max(minY, anchor.top - offset - tip.height)
        : Math.min(maxY, anchor.top + anchor.height + offset);
    arrowOffset = Math.max(12, Math.min(tip.width - 12, anchorCx - x));
  } else {
    y = Math.max(minY, Math.min(maxY, anchorCy - tip.height / 2));
    x =
      placement === "left"
        ? Math.max(minX, anchor.left - offset - tip.width)
        : Math.min(maxX, anchor.left + anchor.width + offset);
    arrowOffset = Math.max(10, Math.min(tip.height - 10, anchorCy - y));
  }

  return {
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10,
    placement,
    arrowOffset: Math.round(arrowOffset * 10) / 10,
  };
}

/**
 * Step focus/selection index inside a tablist while skipping disabled entries
 * and wrapping seamlessly at both ends.
 */
export function stepTabIndex(
  current: number,
  delta: 1 | -1,
  disabledFlags: boolean[]
): number {
  const count = disabledFlags.length;
  if (count === 0) return -1;
  const enabledCount = disabledFlags.filter((d) => !d).length;
  if (enabledCount === 0) return -1;

  let idx = current < 0 || current >= count ? (delta > 0 ? -1 : 0) : current;
  for (let step = 0; step < count; step++) {
    idx = (idx + delta + count) % count;
    if (!disabledFlags[idx]) return idx;
  }
  return -1;
}

/**
 * Return the first or last enabled tab index for Home / End navigation.
 */
export function boundaryTabIndex(
  edge: "first" | "last",
  disabledFlags: boolean[]
): number {
  if (edge === "first") {
    return disabledFlags.findIndex((d) => !d);
  }
  for (let i = disabledFlags.length - 1; i >= 0; i--) {
    if (!disabledFlags[i]) return i;
  }
  return -1;
}
