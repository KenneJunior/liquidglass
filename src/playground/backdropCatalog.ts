/**
 * Expanded studio backdrop catalog for the playground's always-compact
 * backdrop dropdown switcher. Preserves the original core `dark` wallpaper
 * while adding a new `studio` default plus curated high-contrast refraction art.
 */

export type PlaygroundBackdropId =
  | "studio"
  | "dark"
  | "light"
  | "text"
  | "image"
  | "neon"
  | "aurora"
  | "chrome"
  | "botanical"
  | "dune";

export type CoreBackdropMode = "dark" | "light" | "text" | "image";

export interface PlaygroundBackdropMeta {
  id: PlaygroundBackdropId;
  label: string;
  group: "core" | "studio";
  scheme: "dark" | "light";
  coreMode: CoreBackdropMode;
  swatch: string;
  description: string;
}

export const DEFAULT_BACKDROP_ID: PlaygroundBackdropId = "studio";

export const BACKDROP_CATALOG: readonly PlaygroundBackdropMeta[] = [
  {
    id: "studio",
    label: "Studio",
    group: "core",
    scheme: "dark",
    coreMode: "dark",
    swatch: "linear-gradient(135deg, #0b1020 0%, #0ea5e9 45%, #f59e0b 100%)",
    description: "Obsidian ribbons & crystal prisms (default)",
  },
  {
    id: "dark",
    label: "Dark",
    group: "core",
    scheme: "dark",
    coreMode: "dark",
    swatch: "linear-gradient(135deg, #0f172a 0%, #312e81 55%, #1e293b 100%)",
    description: "Original classic dark wallpaper",
  },
  {
    id: "light",
    label: "Light",
    group: "core",
    scheme: "light",
    coreMode: "light",
    swatch: "linear-gradient(135deg, #f8fafc 0%, #bae6fd 50%, #fecdd3 100%)",
    description: "Luminous frosted glass ribbons (light UI)",
  },
  {
    id: "text",
    label: "Text",
    group: "core",
    scheme: "dark",
    coreMode: "text",
    swatch: "linear-gradient(135deg, #1e1b4b 0%, #38bdf8 55%, #f472b6 100%)",
    description: "Live high-contrast typography grid",
  },
  {
    id: "image",
    label: "Image",
    group: "core",
    scheme: "dark",
    coreMode: "image",
    swatch: "linear-gradient(135deg, #0e4a6f 0%, #ea580c 55%, #facc15 100%)",
    description: "Sunlit diagrid glass conservatory",
  },
  {
    id: "neon",
    label: "Neon Grid",
    group: "studio",
    scheme: "dark",
    coreMode: "image",
    swatch: "linear-gradient(135deg, #090624 0%, #22d3ee 50%, #e879f9 100%)",
    description: "Electric cyan & magenta perspective grid",
  },
  {
    id: "aurora",
    label: "Aurora",
    group: "studio",
    scheme: "dark",
    coreMode: "image",
    swatch: "linear-gradient(135deg, #020617 0%, #10b981 48%, #8b5cf6 100%)",
    description: "Emerald, cobalt & violet light waves",
  },
  {
    id: "chrome",
    label: "Chrome",
    group: "studio",
    scheme: "dark",
    coreMode: "image",
    swatch: "linear-gradient(135deg, #1f2937 0%, #e2e8f0 48%, #38bdf8 100%)",
    description: "Iridescent fluted liquid mercury folds",
  },
  {
    id: "botanical",
    label: "Botanical",
    group: "studio",
    scheme: "dark",
    coreMode: "image",
    swatch: "linear-gradient(135deg, #064e3b 0%, #10b981 55%, #fbbf24 100%)",
    description: "Sunlit monstera behind fluted glass",
  },
  {
    id: "dune",
    label: "Warm Dune",
    group: "studio",
    scheme: "dark",
    coreMode: "image",
    swatch: "linear-gradient(135deg, #0369a1 0%, #ea580c 55%, #fde68a 100%)",
    description: "Terracotta arches & sharp cobalt shadows",
  },
];

const BACKDROP_MAP = new Map<PlaygroundBackdropId, PlaygroundBackdropMeta>(
  BACKDROP_CATALOG.map((entry) => [entry.id, entry])
);

export function normalizePlaygroundBackdropId(
  raw: unknown
): PlaygroundBackdropId {
  if (typeof raw === "string" && BACKDROP_MAP.has(raw as PlaygroundBackdropId)) {
    return raw as PlaygroundBackdropId;
  }
  return DEFAULT_BACKDROP_ID;
}

export function getBackdropMeta(
  id: unknown
): PlaygroundBackdropMeta {
  const normalized = normalizePlaygroundBackdropId(id);
  return BACKDROP_MAP.get(normalized)!;
}

export function isLightBackdrop(id: unknown): boolean {
  return getBackdropMeta(id).scheme === "light";
}

export function toCoreBackdropMode(id: unknown): CoreBackdropMode {
  return getBackdropMeta(id).coreMode;
}

export function getNextBackdropId(current: unknown): PlaygroundBackdropId {
  const cur = normalizePlaygroundBackdropId(current);
  const idx = BACKDROP_CATALOG.findIndex((entry) => entry.id === cur);
  const nextIdx = idx >= 0 ? (idx + 1) % BACKDROP_CATALOG.length : 0;
  return BACKDROP_CATALOG[nextIdx].id;
}
