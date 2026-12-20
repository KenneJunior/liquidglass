/**
 * Pure optical & gel-physics helper functions shared across glass components.
 */

export interface ChromaticScaleSet {
  scaleR: number;
  scaleG: number;
  scaleB: number;
}

export interface SquishScale2D {
  sx: number;
  sy: number;
}

/**
 * Soft-clamp a raw displacement scale and compute monotonically ordered
 * per-channel R/G/B scales so green never exceeds blue or red.
 */
export function computeChromaticScales(
  rawScale: number,
  maxSafeScale: number,
  dispSpread: number
): ChromaticScaleSet {
  const safeMax = Math.max(1e-3, maxSafeScale);
  const safeRaw = Math.max(0, rawScale);
  const spread = Math.max(0, Math.min(0.45, dispSpread));
  const softClamp = (raw: number) => safeMax * Math.tanh(raw / safeMax);

  return {
    scaleR: softClamp(safeRaw * (1 - spread)),
    scaleG: softClamp(safeRaw),
    scaleB: softClamp(safeRaw * (1 + spread)),
  };
}

/**
 * Map a raw user aberration setting into a smoothly bounded chromatic dispersion
 * spread so prism fringes remain crisp and optical rather than tearing neon halos
 * across curved rims and text edges.
 */
export function computeSafeChromaticSpread(aberration: number): number {
  const safe = Math.max(0, Number.isFinite(aberration) ? aberration : 0);
  if (safe <= 0.001) return 0;
  return Math.min(0.18, Math.tanh(safe * 0.45) * 0.16);
}

export interface SegmentedOpticsBounds {
  effectiveBezel: number;
  maxSafeScale: number;
}

/**
 * Compute orb-safe optical bounds for text-bearing segmented lenses so edge
 * refraction bends smoothly without folding center labels into streaks.
 */
export function computeSegmentedOpticsBounds(
  heightPx: number,
  requestedBezelPx: number
): SegmentedOpticsBounds {
  const safeH = Math.max(16, heightPx);
  const safeBezel = Math.max(4, requestedBezelPx);
  return {
    effectiveBezel: Math.max(4, Math.min(safeBezel, Math.round(safeH * 0.27))),
    maxSafeScale: Math.max(5, Math.min(13.5, safeH * 0.29)),
  };
}

/**
 * Volume-preserving 2D squash-and-stretch scale for a squishy liquid glass orb.
 * - Pressing down (`pressScale < 1`) flattens vertically and bulges horizontally.
 * - Horizontal flight (`stretch > 0`) elongates along X and thins along Y.
 * - Spring overshoot (`pressScale > 1` or `stretch < 0`) yields a gel rebound.
 */
export function computeSquishTransform(
  pressScale: number,
  stretch: number
): SquishScale2D {
  const clampedPress = Math.max(0.74, Math.min(1.18, pressScale));
  const clampedStretch = Math.max(-0.22, Math.min(0.42, stretch));
  const pressDelta = 1 - clampedPress;

  const rawSx = (1 + pressDelta * 0.96) * (1 + clampedStretch);
  const rawSy = clampedPress / Math.max(0.72, 1 + clampedStretch * 0.72);

  return {
    sx: Math.max(0.8, Math.min(1.28, rawSx)),
    sy: Math.max(0.75, Math.min(1.22, rawSy)),
  };
}

/**
 * Subtle inertial jelly skew angle (in degrees) from horizontal travel velocity
 * and pointer drag pull.
 */
export function computeGelVelocitySkew(
  velocityPxPerSec: number,
  dragPullPx: number
): number {
  const rawSkew = -velocityPxPerSec / 220 + dragPullPx * 0.22;
  return Math.max(-5.5, Math.min(5.5, rawSkew));
}

export interface CardHoverGlowResult {
  boxShadow: string;
  specularAlpha: number;
  innerOpacityBoost: number;
  clampedGlow: number;
}

/**
 * Compute multi-layered luminous glass hover glow (outer halo, specular rim
 * ring, and SVG rim boost) from an underdamped hover spring value.
 * Supports mild spring overshoot (`hoverGlow` up to 1.25) and a customizable
 * `glowIntensity` multiplier (0 = disabled, 1 = standard, up to 2.5 = intense).
 */
export function computeCardHoverGlow(
  hoverGlow: number,
  shadowY: number,
  shadowBlur: number,
  shadowAlpha: number,
  baseSpecularAlpha: number,
  glowIntensity = 1
): CardHoverGlowResult {
  const safeMultiplier = Math.max(
    0,
    Math.min(2.5, Number.isFinite(glowIntensity) ? glowIntensity : 1)
  );
  const clampedGlow = Math.max(0, Math.min(1.25, hoverGlow));
  const scaledGlow = clampedGlow * safeMultiplier;
  const baseShadow = `0 ${shadowY.toFixed(2)}px ${shadowBlur.toFixed(
    2
  )}px rgba(0, 0, 0, ${Math.max(0, shadowAlpha).toFixed(3)})`;

  if (scaledGlow <= 0.005) {
    return {
      boxShadow: baseShadow,
      specularAlpha: Math.max(0, baseSpecularAlpha),
      innerOpacityBoost: 0,
      clampedGlow: 0,
    };
  }

  const ringAlpha = Math.min(0.82, scaledGlow * 0.36);
  const tightAuraBlur = 8 + scaledGlow * 10;
  const tightAuraAlpha = Math.min(0.75, scaledGlow * 0.3);
  const haloBlur = 18 + scaledGlow * 30;
  const haloAlpha = Math.min(0.88, scaledGlow * 0.44);
  const innerRimBlur = 3 + scaledGlow * 10;
  const innerRimAlpha = Math.min(0.95, 0.16 + scaledGlow * 0.44);

  const boxShadow = [
    baseShadow,
    `0 0 0 ${(0.75 + Math.min(2.5, scaledGlow * 0.85)).toFixed(
      2
    )}px rgba(255, 255, 255, ${ringAlpha.toFixed(3)})`,
    `0 0 ${tightAuraBlur.toFixed(
      1
    )}px rgba(224, 232, 255, ${tightAuraAlpha.toFixed(3)})`,
    `0 0 ${haloBlur.toFixed(1)}px rgba(165, 180, 252, ${haloAlpha.toFixed(3)})`,
    `inset 0 1px ${innerRimBlur.toFixed(
      1
    )}px rgba(255, 255, 255, ${innerRimAlpha.toFixed(3)})`,
  ].join(", ");

  const specCap = safeMultiplier > 1 ? Math.min(1.75, 1.35 + (safeMultiplier - 1) * 0.3) : 1.35;
  return {
    boxShadow,
    specularAlpha: Math.min(
      specCap,
      Math.max(0, baseSpecularAlpha * (1 + scaledGlow * 0.45))
    ),
    innerOpacityBoost: Math.min(0.55, scaledGlow * 0.24),
    clampedGlow: Math.min(2.5, scaledGlow),
  };
}

export interface FrostedGrainParams {
  enabled: boolean;
  grainAlpha: number;
  baseFrequency: number;
  numOctaves: number;
  matrixValues: string;
}

/**
 * Compute SVG feTurbulence + feColorMatrix parameters for sandblasted/etched glass grain.
 * Produces zero overhead when grain <= 0.001 and scales tactile frost presence with blur.
 */
export function computeFrostedGrainFilterParams(
  grain: number,
  blur: number
): FrostedGrainParams {
  const clampedGrain = Math.max(0, Math.min(1, Number.isFinite(grain) ? grain : 0));
  const safeBlur = Math.max(0, Number.isFinite(blur) ? blur : 0);

  if (clampedGrain <= 0.001) {
    return {
      enabled: false,
      grainAlpha: 0,
      baseFrequency: 0.78,
      numOctaves: 2,
      matrixValues:
        "0.4934 0.9686 0.1881 0 -0.2750 " +
        "0.4934 0.9686 0.1881 0 -0.2750 " +
        "0.4934 0.9686 0.1881 0 -0.2750 " +
        "0 0 0 0 0",
    };
  }

  const blurPresence = 0.82 + 0.18 * Math.min(1, safeBlur / 12);
  const grainAlpha = Math.min(0.42, (0.04 + clampedGrain * 0.34) * blurPresence);
  const baseFrequency = Number((0.72 + clampedGrain * 0.12).toFixed(3));
  const numOctaves = clampedGrain >= 0.35 ? 3 : 2;

  const contrast = 1.65;
  const wR = (0.299 * contrast).toFixed(4);
  const wG = (0.587 * contrast).toFixed(4);
  const wB = (0.114 * contrast).toFixed(4);
  const bias = (0.5 * (1 - contrast) + 0.05).toFixed(4);
  const rgbRow = `${wR} ${wG} ${wB} 0 ${bias}`;
  const matrixValues = `${rgbRow} ${rgbRow} ${rgbRow} 0 0 0 0 ${grainAlpha.toFixed(
    4
  )}`;

  return {
    enabled: true,
    grainAlpha,
    baseFrequency,
    numOctaves,
    matrixValues,
  };
}

export interface FluidElasticInput {
  baseScale: number;
  pressDepth: number;
  stretchX: number;
  stretchY: number;
  elasticity?: number;
}

export interface FluidElasticDeform {
  pressSx: number;
  pressSy: number;
  dragMajor: number;
  dragMinor: number;
  angleDeg: number;
}

/**
 * Compute droplet-like volume-preserving press squish and directional drag stretch.
 * - Pressing down (`pressDepth > 0`) flattens vertically and bulges laterally.
 * - Rebound (`pressDepth < 0`) briefly elongates vertically before settling.
 * - Dragging / magnetic pull `(stretchX, stretchY)` stretches along the vector
 *   angle while thinning orthogonally.
 * - `elasticity` scales deform strength (0 = disabled, 1 = standard, up to 2.5 = extreme).
 */
export function computeFluidElasticDeform(
  input: FluidElasticInput
): FluidElasticDeform {
  const safeBase = Math.max(0.75, Math.min(1.25, input.baseScale));
  const elasticity = Math.max(
    0,
    Math.min(2.5, Number.isFinite(input.elasticity) ? (input.elasticity as number) : 1)
  );
  if (elasticity <= 0.005) {
    return {
      pressSx: 1,
      pressSy: 1,
      dragMajor: safeBase,
      dragMinor: safeBase,
      angleDeg: 0,
    };
  }

  const clampedPress = Math.max(-0.35, Math.min(1.35, input.pressDepth));
  const pressSx = 1 + clampedPress * 0.048 * elasticity;
  const pressSy = Math.max(0.74, 1 - clampedPress * 0.056 * elasticity);

  const dragMag = Math.hypot(input.stretchX, input.stretchY);
  const dragElongation = Math.tanh(dragMag * 0.9) * 0.085 * elasticity;
  const dragMajor = safeBase * (1 + dragElongation);
  const dragMinor = safeBase / Math.sqrt(1 + dragElongation);
  const angleDeg =
    dragMag > 1e-4 ? (Math.atan2(input.stretchY, input.stretchX) * 180) / Math.PI : 0;

  return {
    pressSx,
    pressSy,
    dragMajor,
    dragMinor,
    angleDeg,
  };
}

/**
 * Detect Chromium-based engines that support SVG `backdrop-filter: url(#...)`.
 */
export function supportsSvgBackdropFilter(): boolean {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return false;
  }
  const t = document.createElement("div");
  t.style.backdropFilter = "url(#test)";
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const isChromium =
    !!(window as unknown as { chrome?: unknown }).chrome ||
    /Chrome|Chromium|Edg\//i.test(ua);
  return isChromium && t.style.backdropFilter.includes("url");
}

export interface TiltSpringProfile {
  activeStiffness: number;
  activeDamping: number;
  restStiffness: number;
  restDamping: number;
  dampingRatio: number;
}

/**
 * Compute critically/smoothly damped tilt spring parameters for active hover tracking
 * and gentle cushioned return-to-rest settling.
 */
export function computeTiltSpringProfile(
  tiltStiffness = 180,
  tiltDamping = 25,
  reducedMotion = false
): TiltSpringProfile {
  const safeStiffness = Math.max(40, Math.min(500, Number.isFinite(tiltStiffness) ? tiltStiffness : 180));
  const safeDamping = Math.max(6, Math.min(60, Number.isFinite(tiltDamping) ? tiltDamping : 25));
  const motionScale = reducedMotion ? 50 : 1;

  const activeStiffness = safeStiffness / motionScale;
  const activeDamping = safeDamping;
  const restStiffness = (safeStiffness * 0.72) / motionScale;
  const restDamping = safeDamping * 1.14;
  const dampingRatio = activeDamping / (2 * Math.sqrt(Math.max(1, safeStiffness)));

  return {
    activeStiffness,
    activeDamping,
    restStiffness,
    restDamping,
    dampingRatio,
  };
}

/**
 * Smoothstep proximity attenuation outside an element rect across margin `M`.
 * Returns `1` inside the element bounds and smoothly tapers to `0` at distance `M`.
 */
export function computeHoverProximityWeight(
  dxOutside: number,
  dyOutside: number,
  marginPx: number
): number {
  if (marginPx <= 0) return dxOutside === 0 && dyOutside === 0 ? 1 : 0;
  const dist = Math.hypot(Math.max(0, dxOutside), Math.max(0, dyOutside));
  if (dist <= 0) return 1;
  if (dist >= marginPx) return 0;
  const t = 1 - dist / marginPx;
  return t * t * (3 - 2 * t);
}

export interface DockSlotPhysicsTarget {
  scale: number;
  liftY: number;
  shiftX: number;
}

/**
 * Compute smooth cosine-bell dock magnification, upward lift, and neighbor lateral
 * parting (`shiftX`) so magnified icons push neighbors aside fluidly without overlap.
 */
export function computeDockWaveTargets(
  pointerX: number,
  centers: readonly number[],
  itemSize: number,
  magnification: number,
  magnifyRadius: number
): { nearestIdx: number; slots: DockSlotPhysicsTarget[] } {
  const safeRadius = Math.max(24, magnifyRadius);
  const safeSize = Math.max(20, itemSize);
  const safeMag = Math.max(1, magnification);

  let nearestIdx = 0;
  let nearestDist = Infinity;
  const scales: number[] = [];

  for (let i = 0; i < centers.length; i++) {
    const dist = Math.abs(pointerX - centers[i]);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearestIdx = i;
    }
    const norm = Math.max(0, 1 - dist / safeRadius);
    const smooth = 0.5 - 0.5 * Math.cos(Math.PI * norm);
    scales.push(1 + (safeMag - 1) * smooth);
  }

  // Push neighbors gently outward proportional to nearby extra width
  const slots: DockSlotPhysicsTarget[] = centers.map((c, i) => {
    const sc = scales[i];
    const liftY = -(sc - 1) * (safeSize * 0.34);
    let shiftX = 0;
    for (let j = 0; j < centers.length; j++) {
      if (i === j) continue;
      const extra = (scales[j] - 1) * safeSize;
      if (extra <= 0.01) continue;
      const dir = c < centers[j] ? -1 : 1;
      const d = Math.abs(c - centers[j]);
      const falloff = Math.max(0, 1 - d / (safeRadius * 1.45));
      shiftX += dir * extra * 0.36 * falloff;
    }
    return { scale: sc, liftY, shiftX };
  });

  return { nearestIdx, slots };
}

/**
 * Compute per-channel SVG feOffset (dx, dy) for directional chromatic dispersion
 * driven by pointer/motion aim vector and aberration strength.
 */
export function computeChromaticOffsetShift(
  aimX: number,
  aimY: number,
  aberration: number,
  maxShift = 2.4
): { dx: number; dy: number } {
  const safeAber = Math.max(0, Number.isFinite(aberration) ? aberration : 0);
  const shift = Math.min(maxShift, safeAber * 0.85);
  const clampedX = Math.max(-1.5, Math.min(1.5, aimX));
  const clampedY = Math.max(-1.5, Math.min(1.5, aimY));
  return {
    dx: clampedX * shift || 0,
    dy: clampedY * shift || 0,
  };
}

