/**
 * Pure state, angle/scale math, and preset helpers for long-press
 * glass shape manipulation (rotate, scale, spin, morph, prism glow).
 */

export type ShapeTransformTool = "rotate" | "scale";
export type ShapeMorphMode = "none" | "liquid" | "diamond" | "jelly" | "orbit";
export type ShapePrismMode = "off" | "chromatic" | "hyper";

export interface ShapeTransformState {
  angleDeg: number;
  scale: number;
  spinning: boolean;
  spinDirection: 1 | -1;
  morph: ShapeMorphMode;
  prism: ShapePrismMode;
}

export const LONG_PRESS_DURATION_MS = 380;
export const LONG_PRESS_CANCEL_DISTANCE_PX = 7;
export const MIN_SHAPE_SCALE = 0.55;
export const MAX_SHAPE_SCALE = 1.9;

export const SHAPE_MORPH_ORDER: readonly ShapeMorphMode[] = [
  "none",
  "liquid",
  "diamond",
  "jelly",
  "orbit",
];

export const SHAPE_MORPH_LABELS: Record<ShapeMorphMode, string> = {
  none: "Normal",
  liquid: "Liquid",
  diamond: "Facet",
  jelly: "Jelly",
  orbit: "Warp",
};

export const SHAPE_PRISM_ORDER: readonly ShapePrismMode[] = [
  "off",
  "chromatic",
  "hyper",
];

export const SHAPE_PRISM_LABELS: Record<ShapePrismMode, string> = {
  off: "Off",
  chromatic: "Prism",
  hyper: "Hyper",
};

export function createDefaultShapeTransform(): ShapeTransformState {
  return {
    angleDeg: 0,
    scale: 1,
    spinning: false,
    spinDirection: 1,
    morph: "none",
    prism: "off",
  };
}

export function normalizeAngleDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  let norm = deg % 360;
  if (norm > 180) norm -= 360;
  if (norm <= -180) norm += 360;
  return Math.round(norm * 10) / 10;
}

export function clampShapeScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  const clamped = Math.min(MAX_SHAPE_SCALE, Math.max(MIN_SHAPE_SCALE, scale));
  return Math.round(clamped * 100) / 100;
}

/**
 * Compute angle in degrees from a shape's center to a pointer coordinate.
 */
export function computePointerAngleDeg(
  centerX: number,
  centerY: number,
  pointerX: number,
  pointerY: number
): number {
  const rad = Math.atan2(pointerY - centerY, pointerX - centerX);
  return (rad * 180) / Math.PI;
}

/**
 * Compute the updated rotation angle during a rotational drag gesture.
 */
export function computeRotatedAngleDeg(
  startAngleDeg: number,
  startPointerAngleDeg: number,
  currentPointerAngleDeg: number,
  snapDeg = 0
): number {
  const delta = currentPointerAngleDeg - startPointerAngleDeg;
  let next = startAngleDeg + delta;
  if (snapDeg > 0) {
    next = Math.round(next / snapDeg) * snapDeg;
  }
  return normalizeAngleDeg(next);
}

/**
 * Compute updated scale ratio from radial distance change relative to shape center.
 */
export function computeScaledRatio(
  startScale: number,
  startDistancePx: number,
  currentDistancePx: number
): number {
  const safeStart = Math.max(16, startDistancePx);
  const ratio = currentDistancePx / safeStart;
  return clampShapeScale(startScale * ratio);
}

export function cycleShapeMorph(current: ShapeMorphMode): ShapeMorphMode {
  const idx = SHAPE_MORPH_ORDER.indexOf(current);
  return SHAPE_MORPH_ORDER[(idx + 1) % SHAPE_MORPH_ORDER.length];
}

export function cycleShapePrism(current: ShapePrismMode): ShapePrismMode {
  const idx = SHAPE_PRISM_ORDER.indexOf(current);
  return SHAPE_PRISM_ORDER[(idx + 1) % SHAPE_PRISM_ORDER.length];
}

export function isShapeTransformModified(state: ShapeTransformState): boolean {
  return (
    Math.abs(state.angleDeg) > 0.2 ||
    Math.abs(state.scale - 1) > 0.01 ||
    state.spinning ||
    state.morph !== "none" ||
    state.prism !== "off"
  );
}

export function formatAngleReadout(deg: number): string {
  const rounded = Math.round(deg);
  return `${rounded === 0 ? 0 : rounded}°`;
}

export function formatScaleReadout(scale: number): string {
  return `${clampShapeScale(scale).toFixed(2).replace(/\.?0+$/, "")}×`;
}

export function shouldCancelLongPress(
  dx: number,
  dy: number,
  thresholdPx = LONG_PRESS_CANCEL_DISTANCE_PX
): boolean {
  return Math.hypot(dx, dy) > thresholdPx;
}

export function computeHoldProgress(
  elapsedMs: number,
  durationMs = LONG_PRESS_DURATION_MS
): number {
  if (durationMs <= 0) return 1;
  return Math.max(0, Math.min(1, elapsedMs / durationMs));
}
