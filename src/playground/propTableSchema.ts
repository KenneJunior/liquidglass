/**
 * Pure schema and validation helpers for the interactive Liquid Glass prop table
 * and live JSON configuration sandbox inside the Export modal.
 */

export type PropCategory = "all" | "optics" | "backdrop" | "interaction" | "effects";

export interface GlassPropDefinition {
  key: string;
  cssVar: string;
  type: "number" | "boolean";
  category: Exclude<PropCategory, "all">;
  defaultValue: number | boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  description: string;
  flagKey?: string;
}

export const GLASS_PROP_DEFINITIONS: readonly GlassPropDefinition[] = [
  {
    key: "refractiveIndex",
    cssVar: "--lg-refractive-index",
    type: "number",
    category: "optics",
    defaultValue: 1.9,
    min: 1,
    max: 3,
    step: 0.01,
    description: "Snell's Law bending strength (1.33 water, 1.5 glass, 2.4 diamond).",
  },
  {
    key: "glassThickness",
    cssVar: "--lg-glass-thickness",
    type: "number",
    category: "optics",
    defaultValue: 120,
    min: 20,
    max: 300,
    step: 1,
    unit: "px",
    description: "Simulated physical depth controlling perimeter displacement distance.",
  },
  {
    key: "bezelWidth",
    cssVar: "--lg-bezel-width",
    type: "number",
    category: "optics",
    defaultValue: 40,
    min: 2,
    max: 100,
    step: 1,
    unit: "px",
    description: "Width of the curved refracting rim wrapping the surface edge.",
  },
  {
    key: "refractionScale",
    cssVar: "--lg-refraction-scale",
    type: "number",
    category: "optics",
    defaultValue: 1.6,
    min: 0.1,
    max: 4.5,
    step: 0.01,
    description: "Global multiplier scaling the calculated displacement vectors.",
  },
  {
    key: "aberration",
    cssVar: "--lg-aberration",
    type: "number",
    category: "optics",
    defaultValue: 0.8,
    min: 0,
    max: 3,
    step: 0.01,
    description: "Chromatic RGB prism dispersion intensity along curved glass edges.",
  },
  {
    key: "caustics",
    cssVar: "--lg-caustics",
    type: "number",
    category: "optics",
    defaultValue: 0.65,
    min: 0,
    max: 2.2,
    step: 0.05,
    description: "Transmitted caustic light lobes projected opposite the light vector.",
  },
  {
    key: "specularAlpha",
    cssVar: "--lg-specular-alpha",
    type: "number",
    category: "optics",
    defaultValue: 0.75,
    min: 0,
    max: 1.35,
    step: 0.05,
    description: "Opacity of the directional Fresnel specular highlight along the rim.",
  },
  {
    key: "domeCurvature",
    cssVar: "--lg-dome-curvature",
    type: "number",
    category: "optics",
    defaultValue: 2.5,
    min: 1.2,
    max: 6,
    step: 0.1,
    description: "Higher values flatten the center lens and concentrate curve at edges.",
  },
  {
    key: "cornerSmoothing",
    cssVar: "--lg-corner-smoothing",
    type: "number",
    category: "optics",
    defaultValue: 2.8,
    min: 2,
    max: 4.5,
    step: 0.1,
    description: "Superellipse squircle exponent (2.0 circle, 2.8–3.2 continuous).",
  },
  {
    key: "blur",
    cssVar: "--lg-blur",
    type: "number",
    category: "backdrop",
    defaultValue: 0,
    min: 0,
    max: 40,
    step: 0.5,
    unit: "px",
    description: "Gaussian frosted blur applied to the backdrop behind the lens.",
  },
  {
    key: "saturation",
    cssVar: "--lg-saturation",
    type: "number",
    category: "backdrop",
    defaultValue: 2.0,
    min: 0,
    max: 5,
    step: 0.05,
    description: "Color saturation multiplier for content refracted through the glass.",
  },
  {
    key: "brightness",
    cssVar: "--lg-brightness",
    type: "number",
    category: "backdrop",
    defaultValue: 1.0,
    min: 0,
    max: 2,
    step: 0.01,
    description: "Luminance multiplier brightening or dimming the refracted backdrop.",
  },
  {
    key: "grain",
    cssVar: "--lg-grain",
    type: "number",
    category: "backdrop",
    defaultValue: 0,
    min: 0,
    max: 1,
    step: 0.02,
    description: "Sandblasted frosted micro-grain density overlaid onto the glass.",
  },
  {
    key: "maxTilt",
    cssVar: "--lg-max-tilt",
    type: "number",
    category: "interaction",
    defaultValue: 8,
    min: 0,
    max: 22,
    step: 0.5,
    unit: "deg",
    description: "Maximum 3D perspective tilt angle when hovering across the surface.",
  },
  {
    key: "magneticPull",
    cssVar: "--lg-magnetic-pull",
    type: "number",
    category: "interaction",
    defaultValue: 5,
    min: 0,
    max: 22,
    step: 0.5,
    unit: "px",
    description: "Maximum magnetic translation following the pointer on hover.",
  },
  {
    key: "tiltDamping",
    cssVar: "--lg-tilt-damping",
    type: "number",
    category: "interaction",
    defaultValue: 25,
    min: 10,
    max: 44,
    step: 1,
    description: "Spring damping controlling how quickly tilt motion settles.",
  },
  {
    key: "elasticity",
    cssVar: "--lg-elasticity",
    type: "number",
    category: "interaction",
    defaultValue: 1.0,
    min: 0,
    max: 2.4,
    step: 0.05,
    description: "Press squish and drag stretch elasticity factor.",
  },
  {
    key: "hoverGlow",
    cssVar: "--lg-hover-glow",
    type: "number",
    category: "effects",
    defaultValue: 1.0,
    min: 0,
    max: 2.4,
    step: 0.05,
    description: "Intensity multiplier for the ambient halo glow on hover.",
  },
];

export const SANDBOX_QUICK_PRESETS: Record<
  string,
  { label: string; values: Record<string, number> }
> = {
  default: {
    label: "Default Studio",
    values: {
      refractiveIndex: 1.9,
      glassThickness: 120,
      bezelWidth: 40,
      refractionScale: 1.6,
      aberration: 0.8,
      specularAlpha: 0.75,
      blur: 0,
      saturation: 2,
      brightness: 1,
      grain: 0,
      cornerSmoothing: 2.8,
    },
  },
  crystal: {
    label: "Crystal Prism",
    values: {
      refractiveIndex: 2.45,
      glassThickness: 170,
      bezelWidth: 52,
      refractionScale: 2.4,
      aberration: 1.65,
      specularAlpha: 1.15,
      blur: 0.5,
      saturation: 2.35,
      brightness: 1.08,
      grain: 0,
      cornerSmoothing: 3.1,
    },
  },
  frosted: {
    label: "Soft Frosted",
    values: {
      refractiveIndex: 1.45,
      glassThickness: 70,
      bezelWidth: 26,
      refractionScale: 0.9,
      aberration: 0.15,
      specularAlpha: 0.55,
      blur: 14,
      saturation: 1.45,
      brightness: 1.06,
      grain: 0.28,
      cornerSmoothing: 2.8,
    },
  },
  lens: {
    label: "Heavy Lens",
    values: {
      refractiveIndex: 2.2,
      glassThickness: 220,
      bezelWidth: 68,
      refractionScale: 2.8,
      aberration: 0.9,
      specularAlpha: 0.95,
      blur: 0,
      saturation: 1.85,
      brightness: 0.98,
      grain: 0,
      cornerSmoothing: 2.2,
    },
  },
};

export function clampNumericProp(def: GlassPropDefinition, raw: unknown): number {
  const num = Number(raw);
  const fallback = typeof def.defaultValue === "number" ? def.defaultValue : 0;
  if (!Number.isFinite(num)) return fallback;
  const min = def.min ?? -Infinity;
  const max = def.max ?? Infinity;
  const clamped = Math.min(max, Math.max(min, num));
  const step = def.step ?? 0.01;
  const decimals = step < 0.1 ? 2 : step < 1 ? 1 : 0;
  return Number(clamped.toFixed(decimals));
}

export function filterGlassProps(
  category: PropCategory,
  query: string
): GlassPropDefinition[] {
  const q = (query || "").trim().toLowerCase();
  return GLASS_PROP_DEFINITIONS.filter((prop) => {
    if (category !== "all" && prop.category !== category) return false;
    if (!q) return true;
    const hay = `${prop.key} ${prop.cssVar} ${prop.category} ${prop.description}`.toLowerCase();
    return q.split(/\s+/).every((tok) => hay.includes(tok));
  });
}

export function formatSandboxConfigJson(values: Record<string, number>): string {
  const out: Record<string, number> = {};
  for (const def of GLASS_PROP_DEFINITIONS) {
    if (Object.prototype.hasOwnProperty.call(values, def.key)) {
      out[def.key] = clampNumericProp(def, values[def.key]);
    }
  }
  return JSON.stringify(out, null, 2);
}

export function parseSandboxConfigJson(
  raw: string
): { ok: true; values: Record<string, number>; ignoredKeys: string[] } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON: ${err instanceof Error ? err.message : "Could not parse input."}`,
    };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Expected a JSON object mapping prop names to numbers." };
  }
  const byKey = new Map(GLASS_PROP_DEFINITIONS.map((d) => [d.key, d]));
  const values: Record<string, number> = {};
  const ignoredKeys: string[] = [];

  for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
    const def = byKey.get(k);
    if (!def) {
      ignoredKeys.push(k);
      continue;
    }
    const num = Number(v);
    if (!Number.isFinite(num)) {
      return { ok: false, error: `Prop "${k}" must be a finite number.` };
    }
    values[k] = clampNumericProp(def, num);
  }

  if (Object.keys(values).length === 0) {
    return { ok: false, error: "No recognized Liquid Glass props found in JSON." };
  }

  return { ok: true, values, ignoredKeys };
}

export function buildSandboxCardCss(values: Record<string, number>): Record<string, string> {
  const blur = Number.isFinite(values.blur) ? Math.max(0, values.blur) : 0;
  const sat = Number.isFinite(values.saturation) ? Math.max(0, values.saturation) : 1.8;
  const bri = Number.isFinite(values.brightness) ? Math.max(0.2, values.brightness) : 1;
  const spec = Number.isFinite(values.specularAlpha) ? Math.max(0, Math.min(1.5, values.specularAlpha)) : 0.75;
  const ab = Number.isFinite(values.aberration) ? Math.max(0, values.aberration) : 0.8;
  const cs = Number.isFinite(values.cornerSmoothing) ? Math.max(2, values.cornerSmoothing) : 2.8;
  const glow = Number.isFinite(values.hoverGlow) ? Math.max(0, values.hoverGlow) : 1;
  const grain = Number.isFinite(values.grain) ? Math.max(0, Math.min(1, values.grain)) : 0;

  const radiusPx = Math.round(28 - (cs - 2) * 3.5);
  const rimAlpha = Math.min(0.95, 0.22 + spec * 0.48).toFixed(2);
  const glowAlpha = Math.min(0.55, 0.08 + glow * 0.14).toFixed(2);
  const redShift = (ab * 1.4).toFixed(1);
  const blueShift = (ab * -1.4).toFixed(1);
  const filterBlur = Math.max(0, blur).toFixed(1);

  return {
    borderRadius: `${Math.max(14, radiusPx)}px`,
    backdropFilter: `blur(${filterBlur}px) saturate(${sat.toFixed(2)}) brightness(${bri.toFixed(2)})`,
    boxShadow: [
      `0 24px 48px rgba(0, 0, 0, 0.42)`,
      `0 0 ${Math.round(18 + glow * 16)}px rgba(129, 140, 248, ${glowAlpha})`,
      `inset 0 1px 1px rgba(255, 255, 255, ${rimAlpha})`,
      `inset ${redShift}px 0 8px rgba(248, 113, 113, ${Math.min(0.32, ab * 0.14).toFixed(2)})`,
      `inset ${blueShift}px 0 8px rgba(56, 189, 248, ${Math.min(0.32, ab * 0.14).toFixed(2)})`,
    ].join(", "),
    grainOpacity: grain.toFixed(2),
  };
}
