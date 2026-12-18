import type { GlassShape, LiquidGlassOptions } from "../types/Types.ts";

export function parseNumAttr(el: Element, attr: string): number | undefined {
  const raw = el.getAttribute(attr);
  if (raw === null || raw.trim() === "") return undefined;
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : undefined;
}

export function parseBoolAttr(
  el: Element,
  attr: string,
  defaultVal = false
): boolean {
  if (!el.hasAttribute(attr)) return defaultVal;
  const raw = (el.getAttribute(attr) ?? "").trim().toLowerCase();
  if (raw === "" || raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return defaultVal;
}

/**
 * Parse declarative `data-lg-*` or kebab-case HTML attributes into `LiquidGlassOptions`.
 */
export function parseSurfaceAttributes(
  el: Element,
  defaultShape: GlassShape = "auto"
): LiquidGlassOptions {
  const get = (name: string) =>
    parseNumAttr(el, name) ?? parseNumAttr(el, `data-lg-${name}`);

  const shapeRaw =
    el.getAttribute("shape") ?? el.getAttribute("data-lg") ?? defaultShape;
  const shape: GlassShape =
    shapeRaw === "circle" ||
    shapeRaw === "pill" ||
    shapeRaw === "card" ||
    shapeRaw === "auto"
      ? shapeRaw
      : defaultShape;

  const opts: LiquidGlassOptions = {
    shape,
    refractiveIndex: get("refractive-index") ?? get("ri"),
    glassThickness: get("glass-thickness") ?? get("thickness"),
    bezelWidth: get("bezel-width") ?? get("bezel"),
    refractionScale: get("refraction-scale") ?? get("scale"),
    specularAlpha: get("specular-alpha") ?? get("specular"),
    aberration: get("aberration"),
    maxTilt: get("max-tilt") ?? get("tilt"),
    tiltStiffness: get("tilt-stiffness"),
    tiltDamping: get("tilt-damping"),
    magneticPull: get("magnetic-pull") ?? get("pull"),
    causticIntensity: get("caustics"),
    cornerSmoothing: get("corner-smoothing"),
    domeCurvature: get("dome-curvature"),
    elasticity: get("elasticity"),
    hoverGlow: get("hover-glow"),
  };

  const blur = get("blur");
  const saturation = get("saturation");
  const brightness = get("brightness");
  const grain = get("grain");
  if (
    blur !== undefined ||
    saturation !== undefined ||
    brightness !== undefined ||
    grain !== undefined
  ) {
    opts.backdrop = {
      blur,
      saturation,
      brightness,
      grain,
    };
  }

  return opts;
}
