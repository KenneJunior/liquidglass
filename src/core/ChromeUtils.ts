/**
 * Pure, DOM-free math helpers for sticky scroll-reactive navbars
 * and floating glass toolbars.
 */

export interface NavbarScrollInput {
  scrollY: number;
  collapseDistance?: number;
  baseHeight?: number;
  compactHeight?: number;
  baseBlur?: number;
  scrolledBlur?: number;
  baseTintAlpha?: number;
  scrolledTintAlpha?: number;
  baseSpecularAlpha?: number;
  scrolledSpecularAlpha?: number;
}

export interface NavbarScrollState {
  /** Normalized scroll progress in [0, 1]. */
  progress: number;
  /** True once scroll passes threshold (progress >= 0.12). */
  isScrolled: boolean;
  /** Interpolated bar height in px. */
  heightPx: number;
  /** Interpolated backdrop blur stdDeviation in px. */
  blur: number;
  /** Interpolated surface tint alpha in [0, 1]. */
  tintAlpha: number;
  /** Interpolated specular rim opacity in [0, 1]. */
  specularAlpha: number;
  /** Interpolated border highlight alpha. */
  borderAlpha: number;
  /** Interpolated shadow depth alpha. */
  shadowAlpha: number;
  /** Interpolated vertical elevation shift in px. */
  shadowBlurPx: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Ease-out cubic for natural optical tightening as users begin scrolling.
 */
function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Compute smooth scroll-reactive optical and dimensional state for LiquidGlassNavbar.
 */
export function computeNavbarScrollState(
  input: NavbarScrollInput
): NavbarScrollState {
  const collapseDistance = Math.max(24, input.collapseDistance ?? 140);
  const rawProgress = clamp(
    Number.isFinite(input.scrollY) ? input.scrollY / collapseDistance : 0,
    0,
    1
  );
  const t = easeOutCubic(rawProgress);

  const baseHeight = input.baseHeight ?? 68;
  const compactHeight = input.compactHeight ?? 52;
  const baseBlur = input.baseBlur ?? 4;
  const scrolledBlur = input.scrolledBlur ?? 14;
  const baseTint = input.baseTintAlpha ?? 0.08;
  const scrolledTint = input.scrolledTintAlpha ?? 0.34;
  const baseSpec = input.baseSpecularAlpha ?? 0.45;
  const scrolledSpec = input.scrolledSpecularAlpha ?? 0.82;

  return {
    progress: Number(rawProgress.toFixed(4)),
    isScrolled: rawProgress >= 0.12,
    heightPx: Number(lerp(baseHeight, compactHeight, t).toFixed(1)),
    blur: Number(lerp(baseBlur, scrolledBlur, t).toFixed(2)),
    tintAlpha: Number(lerp(baseTint, scrolledTint, t).toFixed(3)),
    specularAlpha: Number(lerp(baseSpec, scrolledSpec, t).toFixed(3)),
    borderAlpha: Number(lerp(0.14, 0.28, t).toFixed(3)),
    shadowAlpha: Number(lerp(0.08, 0.36, t).toFixed(3)),
    shadowBlurPx: Number(lerp(12, 34, t).toFixed(1)),
  };
}

export interface ToolbarPlacementResult {
  positionCss: string;
  alignCss: string;
}

/**
 * Resolve layout positioning hints for a floating LiquidGlassToolbar.
 */
export function resolveToolbarPlacement(
  position: "top" | "bottom" | "floating" = "bottom"
): ToolbarPlacementResult {
  switch (position) {
    case "top":
      return {
        positionCss: "top: 16px; left: 50%; transform: translateX(-50%);",
        alignCss: "row",
      };
    case "floating":
      return {
        positionCss: "position: relative;",
        alignCss: "row",
      };
    case "bottom":
    default:
      return {
        positionCss: "bottom: 18px; left: 50%; transform: translateX(-50%);",
        alignCss: "row",
      };
  }
}

/**
 * Clamp and wrap keyboard focus index across toolbar action items.
 */
export function stepToolbarFocusIndex(
  current: number,
  delta: number,
  total: number
): number {
  if (total <= 0) return -1;
  if (current < 0) return delta >= 0 ? 0 : total - 1;
  return (current + delta + total) % total;
}
