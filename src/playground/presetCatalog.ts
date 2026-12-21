/**
 * Curated built-in optical presets and pure preview/hot-swap state machine
 * for the inspector preset picker.
 */

export interface OpticalPresetDef {
  label: string;
  group?: string;
  swatch: string;
  vars: Record<string, string>;
  surfaceBg: string;
  surfaceBorder: string;
}

/** Dwell duration (ms) for desktop hover-to-preview fill bar. */
export const PRESET_DWELL_MS_DESKTOP = 2200;

/** Dwell duration (ms) for touch press-and-hold preview fill bar. */
export const PRESET_DWELL_MS_TOUCH = 1100;

export const OPTICAL_PRESETS: Record<string, OpticalPresetDef> = {
  // ── Core & Crystal ─────────────────────────────────────────
  default: {
    label: "Default Studio",
    group: "Core & Crystal",
    swatch: "linear-gradient(135deg, #e2e8f0 0%, #94a3b8 100%)",
    vars: {
      "--lg-refractive-index": "1.9",
      "--lg-glass-thickness": "120",
      "--lg-bezel-width": "40",
      "--lg-refraction-scale": "1.6",
      "--lg-aberration": "0.8",
      "--lg-specular-alpha": "0.75",
      "--lg-corner-smoothing": "2.8",
      "--lg-blur": "0",
      "--lg-saturation": "2.0",
      "--lg-brightness": "1.0",
      "--lg-grain": "0",
    },
    surfaceBg: "rgba(255, 255, 255, 0.03)",
    surfaceBorder: "rgba(255, 255, 255, 0.15)",
  },
  clear: {
    label: "Pure Flint",
    group: "Core & Crystal",
    swatch: "linear-gradient(135deg, #ffffff 0%, #e2e8f0 60%, #cbd5e1 100%)",
    vars: {
      "--lg-refractive-index": "1.52",
      "--lg-glass-thickness": "90",
      "--lg-bezel-width": "28",
      "--lg-refraction-scale": "1.15",
      "--lg-aberration": "0.22",
      "--lg-specular-alpha": "0.82",
      "--lg-corner-smoothing": "2.6",
      "--lg-blur": "0",
      "--lg-saturation": "1.12",
      "--lg-brightness": "1.04",
      "--lg-grain": "0",
    },
    surfaceBg: "rgba(255, 255, 255, 0.02)",
    surfaceBorder: "rgba(255, 255, 255, 0.24)",
  },
  diamond: {
    label: "Diamond Crystal",
    group: "Core & Crystal",
    swatch: "linear-gradient(135deg, #ffffff 0%, #bae6fd 55%, #e0e7ff 100%)",
    vars: {
      "--lg-refractive-index": "2.42",
      "--lg-glass-thickness": "165",
      "--lg-bezel-width": "34",
      "--lg-refraction-scale": "2.15",
      "--lg-aberration": "1.45",
      "--lg-specular-alpha": "0.95",
      "--lg-corner-smoothing": "3.0",
      "--lg-blur": "0",
      "--lg-saturation": "2.4",
      "--lg-brightness": "0.85",
      "--lg-grain": "0",
    },
    surfaceBg: "rgba(235, 245, 255, 0.04)",
    surfaceBorder: "rgba(220, 238, 255, 0.28)",
  },
  opal: {
    label: "Iridescent Opal",
    group: "Core & Crystal",
    swatch: "linear-gradient(135deg, #f8fafc 0%, #c4b5fd 45%, #a5f3fc 100%)",
    vars: {
      "--lg-refractive-index": "2.18",
      "--lg-glass-thickness": "130",
      "--lg-bezel-width": "46",
      "--lg-refraction-scale": "1.7",
      "--lg-aberration": "1.65",
      "--lg-specular-alpha": "0.88",
      "--lg-corner-smoothing": "3.1",
      "--lg-blur": "5",
      "--lg-saturation": "2.25",
      "--lg-brightness": "1.06",
      "--lg-grain": "0.14",
    },
    surfaceBg: "rgba(240, 238, 255, 0.1)",
    surfaceBorder: "rgba(224, 231, 255, 0.36)",
  },
  aurora: {
    label: "Aurora Prism",
    group: "Core & Crystal",
    swatch: "linear-gradient(135deg, #22d3ee 0%, #818cf8 50%, #e879f9 100%)",
    vars: {
      "--lg-refractive-index": "2.28",
      "--lg-glass-thickness": "155",
      "--lg-bezel-width": "48",
      "--lg-refraction-scale": "2.25",
      "--lg-aberration": "1.85",
      "--lg-specular-alpha": "0.92",
      "--lg-corner-smoothing": "3.1",
      "--lg-blur": "1",
      "--lg-saturation": "2.8",
      "--lg-brightness": "0.86",
      "--lg-grain": "0",
    },
    surfaceBg: "rgba(129, 140, 248, 0.08)",
    surfaceBorder: "rgba(165, 180, 252, 0.34)",
  },
  nebula: {
    label: "Cosmic Nebula",
    group: "Core & Crystal",
    swatch: "linear-gradient(135deg, #c084fc 0%, #6366f1 50%, #ec4899 100%)",
    vars: {
      "--lg-refractive-index": "2.35",
      "--lg-glass-thickness": "190",
      "--lg-bezel-width": "50",
      "--lg-refraction-scale": "2.3",
      "--lg-aberration": "1.95",
      "--lg-specular-alpha": "0.9",
      "--lg-corner-smoothing": "3.0",
      "--lg-blur": "2",
      "--lg-saturation": "2.9",
      "--lg-brightness": "0.74",
      "--lg-grain": "0.05",
    },
    surfaceBg: "rgba(147, 51, 234, 0.14)",
    surfaceBorder: "rgba(216, 180, 254, 0.34)",
  },

  // ── Jewel & Color Glass ────────────────────────────────────
  ocean: {
    label: "Deep Ocean",
    group: "Jewel & Color",
    swatch: "linear-gradient(135deg, #38bdf8 0%, #1d4ed8 100%)",
    vars: {
      "--lg-refractive-index": "1.65",
      "--lg-glass-thickness": "210",
      "--lg-bezel-width": "58",
      "--lg-refraction-scale": "1.85",
      "--lg-aberration": "0.35",
      "--lg-specular-alpha": "0.65",
      "--lg-corner-smoothing": "2.8",
      "--lg-blur": "3.5",
      "--lg-saturation": "2.65",
      "--lg-brightness": "0.72",
      "--lg-grain": "0.16",
    },
    surfaceBg: "rgba(38, 120, 215, 0.11)",
    surfaceBorder: "rgba(110, 195, 255, 0.26)",
  },
  sapphire: {
    label: "Royal Sapphire",
    group: "Jewel & Color",
    swatch: "linear-gradient(135deg, #60a5fa 0%, #1e3a8a 100%)",
    vars: {
      "--lg-refractive-index": "2.1",
      "--lg-glass-thickness": "185",
      "--lg-bezel-width": "36",
      "--lg-refraction-scale": "2.0",
      "--lg-aberration": "0.85",
      "--lg-specular-alpha": "0.9",
      "--lg-corner-smoothing": "2.7",
      "--lg-blur": "1",
      "--lg-saturation": "2.5",
      "--lg-brightness": "0.66",
      "--lg-grain": "0",
    },
    surfaceBg: "rgba(30, 64, 175, 0.18)",
    surfaceBorder: "rgba(147, 197, 253, 0.34)",
  },
  cobalt: {
    label: "Electric Cobalt",
    group: "Jewel & Color",
    swatch: "linear-gradient(135deg, #38bdf8 0%, #2563eb 55%, #4f46e5 100%)",
    vars: {
      "--lg-refractive-index": "1.98",
      "--lg-glass-thickness": "145",
      "--lg-bezel-width": "44",
      "--lg-refraction-scale": "1.95",
      "--lg-aberration": "1.1",
      "--lg-specular-alpha": "0.86",
      "--lg-corner-smoothing": "2.9",
      "--lg-blur": "0.5",
      "--lg-saturation": "2.85",
      "--lg-brightness": "0.9",
      "--lg-grain": "0",
    },
    surfaceBg: "rgba(37, 99, 235, 0.16)",
    surfaceBorder: "rgba(96, 165, 250, 0.38)",
  },
  emerald: {
    label: "Misty Jade",
    group: "Jewel & Color",
    swatch: "linear-gradient(135deg, #6ee7b7 0%, #059669 100%)",
    vars: {
      "--lg-refractive-index": "1.58",
      "--lg-glass-thickness": "135",
      "--lg-bezel-width": "46",
      "--lg-refraction-scale": "1.45",
      "--lg-aberration": "0.25",
      "--lg-specular-alpha": "0.62",
      "--lg-corner-smoothing": "2.9",
      "--lg-blur": "7.5",
      "--lg-saturation": "2.1",
      "--lg-brightness": "0.78",
      "--lg-grain": "0.24",
    },
    surfaceBg: "rgba(34, 197, 134, 0.11)",
    surfaceBorder: "rgba(110, 231, 183, 0.28)",
  },
  jade: {
    label: "Imperial Jade",
    group: "Jewel & Color",
    swatch: "linear-gradient(135deg, #34d399 0%, #065f46 100%)",
    vars: {
      "--lg-refractive-index": "1.92",
      "--lg-glass-thickness": "195",
      "--lg-bezel-width": "38",
      "--lg-refraction-scale": "1.78",
      "--lg-aberration": "0.48",
      "--lg-specular-alpha": "0.84",
      "--lg-corner-smoothing": "2.8",
      "--lg-blur": "2.5",
      "--lg-saturation": "2.25",
      "--lg-brightness": "0.64",
      "--lg-grain": "0.08",
    },
    surfaceBg: "rgba(5, 150, 105, 0.18)",
    surfaceBorder: "rgba(110, 231, 183, 0.3)",
  },
  ruby: {
    label: "Velvet Crimson",
    group: "Jewel & Color",
    swatch: "linear-gradient(135deg, #fb7185 0%, #9f1239 100%)",
    vars: {
      "--lg-refractive-index": "2.05",
      "--lg-glass-thickness": "175",
      "--lg-bezel-width": "42",
      "--lg-refraction-scale": "1.9",
      "--lg-aberration": "0.65",
      "--lg-specular-alpha": "0.82",
      "--lg-corner-smoothing": "2.8",
      "--lg-blur": "2.5",
      "--lg-saturation": "2.3",
      "--lg-brightness": "0.68",
      "--lg-grain": "0.06",
    },
    surfaceBg: "rgba(190, 24, 65, 0.14)",
    surfaceBorder: "rgba(253, 164, 175, 0.28)",
  },
  rose: {
    label: "Rose Quartz",
    group: "Jewel & Color",
    swatch: "linear-gradient(135deg, #fbcfe8 0%, #e11d48 100%)",
    vars: {
      "--lg-refractive-index": "1.72",
      "--lg-glass-thickness": "115",
      "--lg-bezel-width": "38",
      "--lg-refraction-scale": "1.55",
      "--lg-aberration": "0.55",
      "--lg-specular-alpha": "0.78",
      "--lg-corner-smoothing": "3.0",
      "--lg-blur": "4",
      "--lg-saturation": "1.95",
      "--lg-brightness": "0.88",
      "--lg-grain": "0.1",
    },
    surfaceBg: "rgba(244, 114, 182, 0.11)",
    surfaceBorder: "rgba(251, 207, 232, 0.30)",
  },
  amethyst: {
    label: "Amethyst Haze",
    group: "Jewel & Color",
    swatch: "linear-gradient(135deg, #ddd6fe 0%, #7c3aed 100%)",
    vars: {
      "--lg-refractive-index": "1.78",
      "--lg-glass-thickness": "140",
      "--lg-bezel-width": "48",
      "--lg-refraction-scale": "1.6",
      "--lg-aberration": "0.72",
      "--lg-specular-alpha": "0.7",
      "--lg-corner-smoothing": "3.0",
      "--lg-blur": "9",
      "--lg-saturation": "2.05",
      "--lg-brightness": "0.82",
      "--lg-grain": "0.22",
    },
    surfaceBg: "rgba(139, 92, 246, 0.13)",
    surfaceBorder: "rgba(221, 214, 254, 0.32)",
  },
  sunset: {
    label: "Solar Sunset",
    group: "Jewel & Color",
    swatch: "linear-gradient(135deg, #fdba74 0%, #fb7185 55%, #be123c 100%)",
    vars: {
      "--lg-refractive-index": "1.74",
      "--lg-glass-thickness": "130",
      "--lg-bezel-width": "46",
      "--lg-refraction-scale": "1.65",
      "--lg-aberration": "0.9",
      "--lg-specular-alpha": "0.8",
      "--lg-corner-smoothing": "2.9",
      "--lg-blur": "4.5",
      "--lg-saturation": "2.35",
      "--lg-brightness": "0.94",
      "--lg-grain": "0.12",
    },
    surfaceBg: "rgba(251, 146, 60, 0.14)",
    surfaceBorder: "rgba(254, 215, 170, 0.34)",
  },

  // ── Frosted & Matte ────────────────────────────────────────
  glacier: {
    label: "Arctic Frost",
    group: "Frosted & Matte",
    swatch: "linear-gradient(135deg, #f0f9ff 0%, #7dd3fc 100%)",
    vars: {
      "--lg-refractive-index": "1.42",
      "--lg-glass-thickness": "110",
      "--lg-bezel-width": "52",
      "--lg-refraction-scale": "1.35",
      "--lg-aberration": "0.2",
      "--lg-specular-alpha": "0.55",
      "--lg-corner-smoothing": "2.8",
      "--lg-blur": "18",
      "--lg-saturation": "1.35",
      "--lg-brightness": "1.08",
      "--lg-grain": "0.42",
    },
    surfaceBg: "rgba(200, 236, 255, 0.14)",
    surfaceBorder: "rgba(224, 242, 254, 0.36)",
  },
  pearl: {
    label: "Satin Pearl",
    group: "Frosted & Matte",
    swatch: "linear-gradient(135deg, #ffffff 0%, #f1f5f9 55%, #e2e8f0 100%)",
    vars: {
      "--lg-refractive-index": "1.36",
      "--lg-glass-thickness": "85",
      "--lg-bezel-width": "56",
      "--lg-refraction-scale": "1.1",
      "--lg-aberration": "0.1",
      "--lg-specular-alpha": "0.52",
      "--lg-corner-smoothing": "3.0",
      "--lg-blur": "22",
      "--lg-saturation": "1.18",
      "--lg-brightness": "1.14",
      "--lg-grain": "0.48",
    },
    surfaceBg: "rgba(255, 255, 255, 0.22)",
    surfaceBorder: "rgba(255, 255, 255, 0.44)",
  },
  seafoam: {
    label: "Coastal Seafoam",
    group: "Frosted & Matte",
    swatch: "linear-gradient(135deg, #ccfbf1 0%, #2dd4bf 100%)",
    vars: {
      "--lg-refractive-index": "1.46",
      "--lg-glass-thickness": "105",
      "--lg-bezel-width": "50",
      "--lg-refraction-scale": "1.28",
      "--lg-aberration": "0.18",
      "--lg-specular-alpha": "0.58",
      "--lg-corner-smoothing": "2.9",
      "--lg-blur": "15",
      "--lg-saturation": "1.6",
      "--lg-brightness": "1.02",
      "--lg-grain": "0.34",
    },
    surfaceBg: "rgba(45, 212, 191, 0.14)",
    surfaceBorder: "rgba(153, 246, 228, 0.34)",
  },
  amber: {
    label: "Frosted Amber",
    group: "Frosted & Matte",
    swatch: "linear-gradient(135deg, #fde68a 0%, #d97706 100%)",
    vars: {
      "--lg-refractive-index": "1.48",
      "--lg-glass-thickness": "95",
      "--lg-bezel-width": "44",
      "--lg-refraction-scale": "1.25",
      "--lg-aberration": "0.15",
      "--lg-specular-alpha": "0.45",
      "--lg-corner-smoothing": "2.8",
      "--lg-blur": "14",
      "--lg-saturation": "1.65",
      "--lg-brightness": "0.92",
      "--lg-grain": "0.52",
    },
    surfaceBg: "rgba(245, 165, 55, 0.12)",
    surfaceBorder: "rgba(255, 205, 120, 0.28)",
  },

  // ── Metallic & Smoked ──────────────────────────────────────
  mercury: {
    label: "Liquid Mercury",
    group: "Metallic & Smoked",
    swatch: "linear-gradient(135deg, #f8fafc 0%, #64748b 52%, #e2e8f0 100%)",
    vars: {
      "--lg-refractive-index": "2.15",
      "--lg-glass-thickness": "140",
      "--lg-bezel-width": "26",
      "--lg-refraction-scale": "2.4",
      "--lg-aberration": "0.6",
      "--lg-specular-alpha": "0.95",
      "--lg-corner-smoothing": "2.4",
      "--lg-blur": "0",
      "--lg-saturation": "0.45",
      "--lg-brightness": "1.15",
      "--lg-grain": "0",
    },
    surfaceBg: "rgba(225, 230, 240, 0.08)",
    surfaceBorder: "rgba(255, 255, 255, 0.34)",
  },
  champagne: {
    label: "Champagne Gold",
    group: "Metallic & Smoked",
    swatch: "linear-gradient(135deg, #fef3c7 0%, #eab308 55%, #a16207 100%)",
    vars: {
      "--lg-refractive-index": "1.88",
      "--lg-glass-thickness": "135",
      "--lg-bezel-width": "32",
      "--lg-refraction-scale": "1.8",
      "--lg-aberration": "0.45",
      "--lg-specular-alpha": "0.92",
      "--lg-corner-smoothing": "2.7",
      "--lg-blur": "2.5",
      "--lg-saturation": "1.55",
      "--lg-brightness": "1.08",
      "--lg-grain": "0.1",
    },
    surfaceBg: "rgba(234, 179, 8, 0.11)",
    surfaceBorder: "rgba(254, 240, 138, 0.34)",
  },
  copper: {
    label: "Brushed Copper",
    group: "Metallic & Smoked",
    swatch: "linear-gradient(135deg, #fed7aa 0%, #c2410c 60%, #7c2d12 100%)",
    vars: {
      "--lg-refractive-index": "1.94",
      "--lg-glass-thickness": "155",
      "--lg-bezel-width": "30",
      "--lg-refraction-scale": "1.75",
      "--lg-aberration": "0.42",
      "--lg-specular-alpha": "0.86",
      "--lg-corner-smoothing": "2.5",
      "--lg-blur": "4",
      "--lg-saturation": "1.4",
      "--lg-brightness": "0.82",
      "--lg-grain": "0.32",
    },
    surfaceBg: "rgba(194, 65, 12, 0.16)",
    surfaceBorder: "rgba(253, 186, 116, 0.3)",
  },
  graphite: {
    label: "Carbon Graphite",
    group: "Metallic & Smoked",
    swatch: "linear-gradient(135deg, #64748b 0%, #334155 55%, #0f172a 100%)",
    vars: {
      "--lg-refractive-index": "1.76",
      "--lg-glass-thickness": "160",
      "--lg-bezel-width": "28",
      "--lg-refraction-scale": "1.55",
      "--lg-aberration": "0.18",
      "--lg-specular-alpha": "0.72",
      "--lg-corner-smoothing": "2.4",
      "--lg-blur": "8",
      "--lg-saturation": "0.55",
      "--lg-brightness": "0.56",
      "--lg-grain": "0.28",
    },
    surfaceBg: "rgba(30, 41, 59, 0.36)",
    surfaceBorder: "rgba(148, 163, 184, 0.28)",
  },
  obsidian: {
    label: "Smoked Obsidian",
    group: "Metallic & Smoked",
    swatch: "linear-gradient(135deg, #475569 0%, #090d16 100%)",
    vars: {
      "--lg-refractive-index": "1.85",
      "--lg-glass-thickness": "180",
      "--lg-bezel-width": "24",
      "--lg-refraction-scale": "1.75",
      "--lg-aberration": "0.3",
      "--lg-specular-alpha": "0.88",
      "--lg-corner-smoothing": "2.5",
      "--lg-blur": "2",
      "--lg-saturation": "1.15",
      "--lg-brightness": "0.36",
      "--lg-grain": "0.08",
    },
    surfaceBg: "rgba(8, 10, 18, 0.42)",
    surfaceBorder: "rgba(255, 255, 255, 0.22)",
  },
};

export interface PresetPreviewState {
  isOpen: boolean;
  baselineKey: string | null;
  previewedKey: string | null;
}

export function createPresetPreviewState(): PresetPreviewState {
  return {
    isOpen: false,
    baselineKey: null,
    previewedKey: null,
  };
}

export function openPresetPreview(
  _state: PresetPreviewState,
  currentKey: string
): PresetPreviewState {
  return {
    isOpen: true,
    baselineKey: currentKey,
    previewedKey: null,
  };
}

export function applyPresetHotSwap(
  state: PresetPreviewState,
  nextKey: string
): { state: PresetPreviewState; shouldApply: boolean } {
  if (!state.isOpen) {
    return { state, shouldApply: false };
  }
  const activeShown = state.previewedKey ?? state.baselineKey;
  if (activeShown === nextKey) {
    return { state, shouldApply: false };
  }
  return {
    state: {
      ...state,
      previewedKey: nextKey,
    },
    shouldApply: true,
  };
}

export function commitPresetPreview(
  _state: PresetPreviewState,
  chosenKey: string
): { state: PresetPreviewState; commitKey: string } {
  return {
    state: {
      isOpen: false,
      baselineKey: chosenKey,
      previewedKey: null,
    },
    commitKey: chosenKey,
  };
}

export function closePresetPreview(
  state: PresetPreviewState
): { state: PresetPreviewState; shouldRevert: boolean; revertKey: string | null } {
  const shouldRevert =
    state.isOpen &&
    state.baselineKey !== null &&
    state.previewedKey !== null &&
    state.previewedKey !== state.baselineKey;
  return {
    state: {
      isOpen: false,
      baselineKey: null,
      previewedKey: null,
    },
    shouldRevert,
    revertKey: shouldRevert ? state.baselineKey : null,
  };
}
