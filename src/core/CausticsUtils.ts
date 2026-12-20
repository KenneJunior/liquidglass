/**
 * Pure optics math for directional light sources and refracted caustic projections
 * cast through convex glass slabs onto underlying backdrops.
 */

export interface LightSourceState {
  /** 'angle' uses uniform distant direction; 'position' aims dynamically from a viewport light puck */
  mode: "angle" | "position";
  /** Light azimuth in degrees (screen coords: -90 = top, -60 = top-right). Default: -60 */
  angleDeg: number;
  /** Light elevation above the glass plane in degrees (15–85). Default: 48 */
  elevationDeg: number;
  /** Normalized light strength multiplier (0–2). Default: 1 */
  intensity: number;
  /** Viewport X coordinate when mode === 'position' */
  x: number;
  /** Viewport Y coordinate when mode === 'position' */
  y: number;
}

export interface CausticProjectionInput {
  elementCenterX: number;
  elementCenterY: number;
  width: number;
  height: number;
  refractiveIndex: number;
  glassThickness: number;
  aberration: number;
  causticIntensity: number;
  tiltXDeg: number;
  tiltYDeg: number;
  light: LightSourceState;
}

export interface CausticProjectionResult {
  enabled: boolean;
  /** Unit vector pointing FROM element center TOWARD the light source */
  lx: number;
  ly: number;
  /** Specular hot-spot percentages (0–100) for top glass sheen */
  spotX: number;
  spotY: number;
  /** CSS gradient rim angle in degrees */
  rimDeg: number;
  /** Caustic cast translation opposite to light in px */
  castX: number;
  castY: number;
  /** Directional caustic stretch scale along the light axis */
  stretchScale: number;
  /** Azimuth rotation angle of the caustic lobe in degrees */
  castAngleDeg: number;
  /** Overall opacity (0–1) of the focused caustic projection */
  opacity: number;
  /** Focal tightness (0–1, higher = sharper concentrated arc) */
  focus: number;
  /** Prismatic RGB caustic shift in px */
  dispersionPx: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), hi);
}

export const DEFAULT_LIGHT_SOURCE: LightSourceState = {
  mode: "angle",
  angleDeg: -60,
  elevationDeg: 48,
  intensity: 1,
  x: 0,
  y: 0,
};

/**
 * Compute physically coherent light vector, top specular spot coordinates,
 * and transmitted caustic projection geometry for a glass surface.
 */
export function computeCausticProjection(
  input: CausticProjectionInput
): CausticProjectionResult {
  const safeCaustics = clamp(
    Number.isFinite(input.causticIntensity) ? input.causticIntensity : 0.85,
    0,
    2.5
  );
  const safeLightIntensity = clamp(
    Number.isFinite(input.light.intensity) ? input.light.intensity : 1,
    0,
    2
  );

  // Resolve unit vector toward light source
  let lx: number;
  let ly: number;
  if (input.light.mode === "position") {
    const dx = input.light.x - input.elementCenterX;
    const dy = input.light.y - input.elementCenterY;
    const len = Math.hypot(dx, dy);
    if (len > 2) {
      lx = dx / len;
      ly = dy / len;
    } else {
      const rad = (input.light.angleDeg * Math.PI) / 180;
      lx = Math.cos(rad);
      ly = Math.sin(rad);
    }
  } else {
    const rad = (input.light.angleDeg * Math.PI) / 180;
    lx = Math.cos(rad);
    ly = Math.sin(rad);
  }

  // Incorporate gentle physical tilt coupling so tilting the card shifts specular & caustic
  const tiltedLx = clamp(lx + (input.tiltYDeg / 20) * 0.45, -1, 1);
  const tiltedLy = clamp(ly - (input.tiltXDeg / 20) * 0.45, -1, 1);
  const tLen = Math.hypot(tiltedLx, tiltedLy) || 1;
  const effLx = tiltedLx / tLen;
  const effLy = tiltedLy / tLen;

  const spotX = 50 + effLx * 46;
  const spotY = 50 + effLy * 46;
  const rimDeg = (Math.atan2(effLy, effLx) * 180) / Math.PI + 90;

  if (safeCaustics <= 0.01 || safeLightIntensity <= 0.01) {
    return {
      enabled: false,
      lx: effLx,
      ly: effLy,
      spotX,
      spotY,
      rimDeg,
      castX: 0,
      castY: 0,
      stretchScale: 1,
      castAngleDeg: 0,
      opacity: 0,
      focus: 0,
      dispersionPx: 0,
    };
  }

  const elevRad = (clamp(input.light.elevationDeg, 15, 85) * Math.PI) / 180;
  // Cotangent projection length scaled reasonably to slab thickness & size
  const elevReach = clamp(Math.cos(elevRad) / Math.max(0.25, Math.sin(elevRad)), 0.2, 2.1);
  const refractiveGain = clamp((input.refractiveIndex - 1) * 1.15, 0.1, 1.8);
  const thicknessNorm = clamp(input.glassThickness / 120, 0.4, 2.4);
  const spanScale = clamp(Math.min(input.width, input.height) / 160, 0.55, 1.8);

  const castMag = (12 + 22 * elevReach * thicknessNorm) * spanScale;
  const castX = -effLx * castMag;
  const castY = -effLy * castMag;
  const castAngleDeg = (Math.atan2(-effLy, -effLx) * 180) / Math.PI;

  const focus = clamp(0.28 + refractiveGain * 0.42 + (1 - elevReach * 0.25) * 0.2, 0.2, 1);
  const opacity = clamp(
    0.22 + safeCaustics * safeLightIntensity * (0.24 + refractiveGain * 0.28),
    0,
    0.92
  );
  const stretchScale = 1 + elevReach * 0.18;
  const dispersionPx = clamp(input.aberration * 4.5 * refractiveGain, 0, 14);

  return {
    enabled: true,
    lx: effLx,
    ly: effLy,
    spotX,
    spotY,
    rimDeg,
    castX,
    castY,
    stretchScale,
    castAngleDeg,
    opacity,
    focus,
    dispersionPx,
  };
}

export interface CausticLayerCss {
  enabled: boolean;
  opacity: string;
  transform: string;
  background: string;
  filter: string;
}

/**
 * Turn a computed CausticProjectionResult into compositor-friendly CSS properties
 * for the transmitted caustic light lobe cast inside/beneath a refractive surface.
 */
export function computeCausticLayerCss(
  projection: CausticProjectionResult,
  options: { eco?: boolean } = {}
): CausticLayerCss {
  if (!projection.enabled || projection.opacity <= 0.01) {
    return {
      enabled: false,
      opacity: "0",
      transform: "translate3d(0px, 0px, 0) scale(1)",
      background: "none",
      filter: "none",
    };
  }

  const isEco = Boolean(options.eco);
  const clampedOpacity = clamp(projection.opacity * (isEco ? 0.55 : 0.72), 0, 0.78);
  const shiftX = clamp(projection.castX * 0.48, -32, 32);
  const shiftY = clamp(projection.castY * 0.48, -32, 32);
  const spread = clamp(projection.focus, 0.2, 1);
  const innerStop = Math.round(18 + spread * 14);
  const outerStop = Math.round(52 + (1 - spread) * 20);
  const disp = isEco ? 0 : clamp(projection.dispersionPx * 0.42, 0, 5.5);

  const highlightX = clamp(50 - projection.lx * 32, 10, 90);
  const highlightY = clamp(50 - projection.ly * 32, 10, 90);

  const primaryLobe = `radial-gradient(ellipse 68% 42% at ${highlightX.toFixed(1)}% ${highlightY.toFixed(1)}%, rgba(255, 255, 255, ${(0.34 + spread * 0.24).toFixed(3)}) 0%, rgba(186, 230, 253, ${(0.18 + spread * 0.14).toFixed(3)}) ${innerStop}%, transparent ${outerStop}%)`;
  const rimArc = `conic-gradient(from ${(projection.rimDeg + 180).toFixed(1)}deg at 50% 50%, transparent 0deg, rgba(255, 255, 255, ${(0.12 + spread * 0.18).toFixed(3)}) 34deg, transparent 74deg, transparent 360deg)`;

  const layers = [primaryLobe, rimArc];
  if (disp > 0.25) {
    const cyanX = clamp(highlightX - disp * 1.1, 6, 94);
    const warmX = clamp(highlightX + disp * 1.1, 6, 94);
    layers.push(
      `radial-gradient(ellipse 56% 32% at ${cyanX.toFixed(1)}% ${highlightY.toFixed(1)}%, rgba(125, 211, 252, 0.19) 0%, transparent 56%)`,
      `radial-gradient(ellipse 56% 32% at ${warmX.toFixed(1)}% ${highlightY.toFixed(1)}%, rgba(253, 186, 116, 0.14) 0%, transparent 56%)`
    );
  }

  return {
    enabled: true,
    opacity: clampedOpacity.toFixed(3),
    transform: `translate3d(${shiftX.toFixed(1)}px, ${shiftY.toFixed(1)}px, 0) rotate(${(projection.castAngleDeg * 0.12).toFixed(1)}deg) scale(${projection.stretchScale.toFixed(3)}, ${(1 / Math.sqrt(projection.stretchScale)).toFixed(3)})`,
    background: layers.join(", "),
    filter: isEco ? "none" : `blur(${(6 - spread * 2.5).toFixed(1)}px)`,
  };
}

