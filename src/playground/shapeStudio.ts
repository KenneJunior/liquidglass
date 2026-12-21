/**
 * Pure state, angle geometry, and transform helpers for the playground's
 * long-press Shape Studio (rotate, scale, 3D flip, spin, jelly, orbit, prism, breathe).
 */

export const SHAPE_STUDIO_STORAGE_KEY = "lg_card_transforms_v1";
export const HOLD_RING_DELAY_MS = 120;
export const HOLD_TRIGGER_MS = 520;
export const HOLD_MOVE_CANCEL_PX = 8;
export const MIN_CARD_SCALE = 0.55;
export const MAX_CARD_SCALE = 1.65;

export type ShapeFxKey = "flipY" | "spin" | "breathe" | "jelly" | "orbit" | "prism";

export interface CardTransformState {
  rotateDeg: number;
  scale: number;
  flipY: boolean;
  spin: boolean;
  breathe: boolean;
  jelly: boolean;
  orbit: boolean;
  prism: boolean;
}

export const DEFAULT_CARD_TRANSFORM: CardTransformState = {
  rotateDeg: 0,
  scale: 1,
  flipY: false,
  spin: false,
  breathe: false,
  jelly: false,
  orbit: false,
  prism: false,
};

export function createDefaultCardTransform(): CardTransformState {
  return { ...DEFAULT_CARD_TRANSFORM };
}

export function normalizeAngleDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a === -180) a = 180;
  return Math.round(a * 10) / 10;
}

export function computePointerAngleDeg(
  centerX: number,
  centerY: number,
  pointerX: number,
  pointerY: number
): number {
  const rad = Math.atan2(pointerY - centerY, pointerX - centerX);
  return normalizeAngleDeg((rad * 180) / Math.PI);
}

export function computeAngleDeltaDeg(fromDeg: number, toDeg: number): number {
  if (!Number.isFinite(fromDeg) || !Number.isFinite(toDeg)) return 0;
  let delta = ((toDeg - fromDeg + 540) % 360) - 180;
  if (delta < -180) delta += 360;
  return Math.round(delta * 10) / 10;
}

export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.round(Math.min(MAX_CARD_SCALE, Math.max(MIN_CARD_SCALE, scale)) * 100) / 100;
}

export function computeHoldProgress(
  elapsedMs: number,
  delayMs: number = HOLD_RING_DELAY_MS,
  triggerMs: number = HOLD_TRIGGER_MS
): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= delayMs) return 0;
  const span = Math.max(1, triggerMs - delayMs);
  return Math.min(1, Math.max(0, (elapsedMs - delayMs) / span));
}

export function sanitizeCardTransform(raw: unknown): CardTransformState {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    rotateDeg:
      typeof src.rotateDeg === "number" ? normalizeAngleDeg(src.rotateDeg) : 0,
    scale: typeof src.scale === "number" ? clampScale(src.scale) : 1,
    flipY: Boolean(src.flipY),
    spin: Boolean(src.spin),
    breathe: Boolean(src.breathe),
    jelly: Boolean(src.jelly),
    orbit: Boolean(src.orbit),
    prism: Boolean(src.prism),
  };
}

export function isDefaultCardTransform(t: CardTransformState): boolean {
  return (
    Math.abs(t.rotateDeg) < 0.05 &&
    Math.abs(t.scale - 1) < 0.005 &&
    !t.flipY &&
    !t.spin &&
    !t.breathe &&
    !t.jelly &&
    !t.orbit &&
    !t.prism
  );
}

export function sanitizeSavedTransforms(
  raw: unknown
): Record<string, CardTransformState> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, CardTransformState> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!key) continue;
    const state = sanitizeCardTransform(value);
    if (!isDefaultCardTransform(state)) {
      out[key] = state;
    }
  }
  return out;
}

export function computeStaticTransformCss(t: CardTransformState): {
  rotate: string;
  scale: string;
} {
  const rotDeg = normalizeAngleDeg(t.rotateDeg);
  const sc = clampScale(t.scale);
  let rotate = "0deg";
  if (t.flipY) {
    rotate = `${rotDeg}deg`;
  } else if (Math.abs(rotDeg) >= 0.05) {
    rotate = `${rotDeg}deg`;
  }
  return {
    rotate,
    scale: Math.abs(sc - 1) >= 0.005 ? `${sc}` : "1",
  };
}

export function buildTransformCssClasses(t: CardTransformState): string[] {
  const classes: string[] = [];
  if (t.flipY) classes.push("lg-fx-flip");
  if (t.spin) classes.push("lg-fx-spin");
  if (t.breathe) classes.push("lg-fx-breathe");
  if (t.jelly) classes.push("lg-fx-jelly");
  if (t.orbit) classes.push("lg-fx-orbit");
  if (t.prism) classes.push("lg-fx-prism");
  return classes;
}

export interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export function clampStudioPopoverPos(
  cardRect: RectLike,
  popoverWidth: number,
  popoverHeight: number,
  viewportW: number,
  viewportH: number,
  gap: number = 14
): { left: number; top: number } {
  const margin = 12;
  const centeredLeft = cardRect.left + cardRect.width / 2 - popoverWidth / 2;
  const maxLeft = Math.max(margin, viewportW - popoverWidth - margin);
  const left = Math.round(Math.min(maxLeft, Math.max(margin, centeredLeft)));

  const spaceBelow = viewportH - cardRect.bottom - margin;
  const spaceAbove = cardRect.top - margin;
  let top = cardRect.bottom + gap;
  if (spaceBelow < popoverHeight + gap && spaceAbove > spaceBelow) {
    top = cardRect.top - popoverHeight - gap;
  }
  const maxTop = Math.max(margin, viewportH - popoverHeight - margin);
  top = Math.round(Math.min(maxTop, Math.max(margin, top)));

  return { left, top };
}
