/**
 * Pure state & CSS mapping helpers for the playground's customizable
 * background motion (works across Dark, Light, Text, and Image backdrops).
 */

export type BgMotionStyle = "drift" | "pan" | "zoom" | "orbit" | "sway";
export type BgMotionDirection = "normal" | "reverse" | "alternate";

export interface BgMotionSettings {
  paused: boolean;
  style: BgMotionStyle;
  speed: number;
  intensity: number;
  direction: BgMotionDirection;
  autoPauseIdle: boolean;
}

export const BG_MOTION_STYLES: readonly BgMotionStyle[] = [
  "drift",
  "pan",
  "zoom",
  "orbit",
  "sway",
];

export const BG_MOTION_DIRECTIONS: readonly BgMotionDirection[] = [
  "normal",
  "reverse",
  "alternate",
];

export const DEFAULT_BG_MOTION: BgMotionSettings = {
  paused: false,
  style: "drift",
  speed: 1,
  intensity: 1,
  direction: "normal",
  autoPauseIdle: false,
};

const BASE_DURATION_SEC: Record<BgMotionStyle, number> = {
  drift: 18,
  pan: 20,
  zoom: 16,
  orbit: 22,
  sway: 14,
};

const KEYFRAME_NAME: Record<BgMotionStyle, string> = {
  drift: "lg-bg-drift",
  pan: "lg-bg-pan",
  zoom: "lg-bg-zoom",
  orbit: "lg-bg-orbit",
  sway: "lg-bg-sway",
};

const TEXT_KEYFRAME_NAME: Record<BgMotionStyle, string> = {
  drift: "lg-bg-text-drift",
  pan: "lg-bg-text-pan",
  zoom: "lg-bg-text-zoom",
  orbit: "lg-bg-text-orbit",
  sway: "lg-bg-text-sway",
};

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function normalizeBgMotion(
  raw?: Partial<BgMotionSettings> | null
): BgMotionSettings {
  const src = raw && typeof raw === "object" ? raw : {};
  const style: BgMotionStyle =
    typeof src.style === "string" &&
    (BG_MOTION_STYLES as readonly string[]).includes(src.style)
      ? (src.style as BgMotionStyle)
      : DEFAULT_BG_MOTION.style;
  const direction: BgMotionDirection =
    typeof src.direction === "string" &&
    (BG_MOTION_DIRECTIONS as readonly string[]).includes(src.direction)
      ? (src.direction as BgMotionDirection)
      : DEFAULT_BG_MOTION.direction;
  const speedNum = typeof src.speed === "number" && Number.isFinite(src.speed)
    ? src.speed
    : DEFAULT_BG_MOTION.speed;
  const intensityNum =
    typeof src.intensity === "number" && Number.isFinite(src.intensity)
      ? src.intensity
      : DEFAULT_BG_MOTION.intensity;

  return {
    paused: Boolean(src.paused),
    style,
    speed: Math.round(clamp(speedNum, 0.2, 4) * 100) / 100,
    intensity: Math.round(clamp(intensityNum, 0, 2) * 100) / 100,
    direction,
    autoPauseIdle: Boolean(src.autoPauseIdle),
  };
}

export interface BgMotionCssVars {
  "--lg-bg-anim-name": string;
  "--lg-bg-text-anim-name": string;
  "--lg-bg-anim-duration": string;
  "--lg-bg-anim-dir": BgMotionDirection;
  "--lg-bg-play-state": "running" | "paused";
  "--lg-bg-drift-x": string;
  "--lg-bg-drift-y": string;
  "--lg-bg-text-drift-x": string;
  "--lg-bg-text-drift-y": string;
  "--lg-bg-scale-min": string;
  "--lg-bg-scale-max": string;
  "--lg-bg-text-scale-max": string;
}

export function computeBgMotionCssVars(
  raw?: Partial<BgMotionSettings> | null
): BgMotionCssVars {
  const s = normalizeBgMotion(raw);
  const baseSec = BASE_DURATION_SEC[s.style];
  const durationSec = Math.max(2, Math.round((baseSec / s.speed) * 100) / 100);
  const dx = Math.round(5.5 * s.intensity * 100) / 100;
  const dy = Math.round(4.0 * s.intensity * 100) / 100;
  const textDx = Math.round(2.4 * s.intensity * 100) / 100;
  const textDy = Math.round(1.8 * s.intensity * 100) / 100;
  const scaleMin = (1.02 + 0.03 * s.intensity).toFixed(3);
  const scaleMax = (1.02 + 0.1 * s.intensity).toFixed(3);
  const textScaleMax = (1 + 0.045 * s.intensity).toFixed(3);

  return {
    "--lg-bg-anim-name": KEYFRAME_NAME[s.style],
    "--lg-bg-text-anim-name": TEXT_KEYFRAME_NAME[s.style],
    "--lg-bg-anim-duration": `${durationSec}s`,
    "--lg-bg-anim-dir": s.direction,
    "--lg-bg-play-state": s.paused ? "paused" : "running",
    "--lg-bg-drift-x": `${dx}%`,
    "--lg-bg-drift-y": `${dy}%`,
    "--lg-bg-text-drift-x": `${textDx}%`,
    "--lg-bg-text-drift-y": `${textDy}%`,
    "--lg-bg-scale-min": scaleMin,
    "--lg-bg-scale-max": scaleMax,
    "--lg-bg-text-scale-max": textScaleMax,
  };
}
