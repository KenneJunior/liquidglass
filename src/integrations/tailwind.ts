/**
 * Zero-dependency Tailwind CSS plugin & class registry for Liquid Glass.
 * Works with Tailwind v3 (`plugins: [liquidGlassTailwindPlugin]`) and exports
 * pure CSS utility definitions for Tailwind v4 / docs / code generators.
 */

export interface TailwindPluginApi {
  addBase?: (styles: Record<string, Record<string, string>>) => void;
  addComponents: (styles: Record<string, Record<string, string>>) => void;
  addUtilities: (styles: Record<string, Record<string, string>>) => void;
  theme?: (path: string, fallback?: unknown) => unknown;
}

export const LIQUID_GLASS_TAILWIND_THEME = {
  borderRadius: {
    "lg-card": "var(--lg-surface-radius, 24px)",
    "lg-pill": "9999px",
  },
  colors: {
    "lg-accent": "var(--lg-accent-color, #818cf8)",
    "lg-surface": "var(--lg-surface-bg, rgba(255, 255, 255, 0.06))",
    "lg-border": "var(--lg-surface-border, rgba(255, 255, 255, 0.18))",
  },
} as const;

export const LIQUID_GLASS_BASE_VARS: Record<string, Record<string, string>> = {
  ":root": {
    "--lg-refractive-index": "1.52",
    "--lg-glass-thickness": "120",
    "--lg-bezel-width": "28",
    "--lg-refraction-scale": "1.4",
    "--lg-aberration": "0",
    "--lg-specular-alpha": "0.72",
    "--lg-corner-smoothing": "2.6",
    "--lg-max-tilt": "0",
    "--lg-magnetic-pull": "0",
    "--lg-elasticity": "0",
    "--lg-hover-glow": "0",
    "--lg-caustics": "0",
    "--lg-blur": "0",
    "--lg-saturation": "1",
    "--lg-brightness": "1",
    "--lg-grain": "0",
    "--lg-surface-bg": "rgba(255, 255, 255, 0.06)",
    "--lg-surface-border": "rgba(255, 255, 255, 0.18)",
    "--lg-surface-fg": "#f8fafc",
    "--lg-accent-color": "#818cf8",
    "--lg-surface-radius": "20px",
  },
};

export const LIQUID_GLASS_COMPONENTS: Record<string, Record<string, string>> = {
  ".lg-glass": {
    position: "relative",
    borderRadius: "var(--lg-surface-radius, 20px)",
    background: "var(--lg-surface-bg, rgba(255, 255, 255, 0.06))",
    border: "1px solid var(--lg-surface-border, rgba(255, 255, 255, 0.18))",
    color: "var(--lg-surface-fg, #f8fafc)",
    backdropFilter:
      "blur(calc(var(--lg-blur, 0) * 1px)) saturate(var(--lg-saturation, 1)) brightness(var(--lg-brightness, 1))",
    WebkitBackdropFilter:
      "blur(calc(var(--lg-blur, 0) * 1px)) saturate(var(--lg-saturation, 1)) brightness(var(--lg-brightness, 1))",
    boxShadow:
      "0 18px 46px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, calc(0.28 * var(--lg-specular-alpha, 0.72)))",
    overflow: "hidden",
  },
  ".lg-card": {
    position: "relative",
    borderRadius: "var(--lg-surface-radius, 24px)",
    padding: "1.25rem 1.5rem",
    background: "var(--lg-surface-bg, rgba(255, 255, 255, 0.06))",
    border: "1px solid var(--lg-surface-border, rgba(255, 255, 255, 0.18))",
    color: "var(--lg-surface-fg, #f8fafc)",
    backdropFilter:
      "blur(calc(var(--lg-blur, 8) * 1px)) saturate(var(--lg-saturation, 1.45)) brightness(var(--lg-brightness, 0.96))",
    WebkitBackdropFilter:
      "blur(calc(var(--lg-blur, 8) * 1px)) saturate(var(--lg-saturation, 1.45)) brightness(var(--lg-brightness, 0.96))",
    boxShadow:
      "0 22px 54px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(255, 255, 255, calc(0.32 * var(--lg-specular-alpha, 0.72)))",
    overflow: "hidden",
  },
  ".lg-pill": {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "0.5rem",
    borderRadius: "9999px",
    padding: "0.55rem 1.15rem",
    background: "var(--lg-surface-bg, rgba(255, 255, 255, 0.08))",
    border: "1px solid var(--lg-surface-border, rgba(255, 255, 255, 0.2))",
    color: "var(--lg-surface-fg, #f8fafc)",
    backdropFilter:
      "blur(calc(var(--lg-blur, 8) * 1px)) saturate(var(--lg-saturation, 1.45)) brightness(var(--lg-brightness, 0.96))",
    WebkitBackdropFilter:
      "blur(calc(var(--lg-blur, 8) * 1px)) saturate(var(--lg-saturation, 1.45)) brightness(var(--lg-brightness, 0.96))",
    overflow: "hidden",
  },
  ".lg-circle": {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "9999px",
    aspectRatio: "1 / 1",
    background: "var(--lg-surface-bg, rgba(255, 255, 255, 0.08))",
    border: "1px solid var(--lg-surface-border, rgba(255, 255, 255, 0.2))",
    color: "var(--lg-surface-fg, #f8fafc)",
    backdropFilter:
      "blur(calc(var(--lg-blur, 8) * 1px)) saturate(var(--lg-saturation, 1.45)) brightness(var(--lg-brightness, 0.96))",
    WebkitBackdropFilter:
      "blur(calc(var(--lg-blur, 8) * 1px)) saturate(var(--lg-saturation, 1.45)) brightness(var(--lg-brightness, 0.96))",
    overflow: "hidden",
  },
  ".lg-btn": {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "0.45rem",
    borderRadius: "9999px",
    padding: "0.6rem 1.2rem",
    fontWeight: "600",
    cursor: "pointer",
    background: "rgba(255, 255, 255, 0.1)",
    border: "1px solid rgba(255, 255, 255, 0.22)",
    color: "var(--lg-surface-fg, #f8fafc)",
    backdropFilter:
      "blur(calc(var(--lg-blur, 8) * 1px)) saturate(var(--lg-saturation, 1.45))",
    WebkitBackdropFilter:
      "blur(calc(var(--lg-blur, 8) * 1px)) saturate(var(--lg-saturation, 1.45))",
  },
  ".lg-input": {
    width: "100%",
    borderRadius: "9999px",
    padding: "0.65rem 1.1rem",
    background: "rgba(255, 255, 255, 0.06)",
    border: "1px solid rgba(255, 255, 255, 0.18)",
    color: "var(--lg-surface-fg, #f8fafc)",
    backdropFilter:
      "blur(calc(var(--lg-blur, 8) * 1px)) saturate(var(--lg-saturation, 1.45))",
    WebkitBackdropFilter:
      "blur(calc(var(--lg-blur, 8) * 1px)) saturate(var(--lg-saturation, 1.45))",
    outline: "none",
  },
};

export const LIQUID_GLASS_UTILITIES: Record<string, Record<string, string>> = {
  ".lg-frost": {
    "--lg-blur": "14",
    "--lg-saturation": "1.65",
    "--lg-brightness": "0.94",
  },
  ".lg-crystal": {
    "--lg-blur": "2",
    "--lg-saturation": "1.9",
    "--lg-brightness": "1.02",
    "--lg-aberration": "0.9",
    "--lg-specular-alpha": "0.95",
  },
  ".lg-dark": {
    "--lg-surface-bg": "rgba(12, 16, 28, 0.42)",
    "--lg-surface-border": "rgba(255, 255, 255, 0.14)",
    "--lg-surface-fg": "#f8fafc",
  },
  ".lg-light": {
    "--lg-surface-bg": "rgba(255, 255, 255, 0.54)",
    "--lg-surface-border": "rgba(255, 255, 255, 0.72)",
    "--lg-surface-fg": "#0f172a",
  },
  ".lg-prism": {
    boxShadow:
      "0 20px 50px rgba(0, 0, 0, 0.3), inset 1px 0 3px rgba(56, 189, 248, 0.22), inset -1px 0 3px rgba(251, 146, 60, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.38)",
  },
  ".lg-eco": {
    "--lg-aberration": "0",
    "--lg-grain": "0",
    "--lg-refraction-scale": "1.05",
  },
  ".lg-interactive": {
    transition:
      "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 220ms ease, border-color 220ms ease",
  },
};

export const LIQUID_GLASS_CSS_CLASSES = [
  ...Object.keys(LIQUID_GLASS_COMPONENTS),
  ...Object.keys(LIQUID_GLASS_UTILITIES),
  ".lg-refract-rim",
] as const;

/**
 * Tailwind CSS plugin function compatible with Tailwind v3 (`plugins: [liquidGlassTailwindPlugin]`)
 * without requiring `tailwindcss` as a runtime dependency.
 */
export function liquidGlassTailwindPlugin(api: TailwindPluginApi): void {
  api.addBase?.(LIQUID_GLASS_BASE_VARS);
  api.addComponents(LIQUID_GLASS_COMPONENTS);
  api.addUtilities(LIQUID_GLASS_UTILITIES);
}

/** Attach Tailwind's optional plugin descriptor shape for config tooling. */
(
  liquidGlassTailwindPlugin as unknown as {
    handler?: typeof liquidGlassTailwindPlugin;
    config?: { theme: { extend: typeof LIQUID_GLASS_TAILWIND_THEME } };
  }
).handler = liquidGlassTailwindPlugin;
(
  liquidGlassTailwindPlugin as unknown as {
    config?: { theme: { extend: typeof LIQUID_GLASS_TAILWIND_THEME } };
  }
).config = {
  theme: {
    extend: LIQUID_GLASS_TAILWIND_THEME,
  },
};

export type TailwindRecipeId =
  | "hero-card"
  | "sticky-navbar"
  | "floating-toolbar"
  | "caustic-callout"
  | "search-pill";

export interface TailwindRecipe {
  id: TailwindRecipeId;
  label: string;
  description: string;
  markup: string;
}

export const LIQUID_GLASS_RECIPES: readonly TailwindRecipe[] = [
  {
    id: "hero-card",
    label: "Hero Card",
    description: "Refractive prism showcase card with caustic rim and CTA button.",
    markup: `<section class="lg-surface lg-rim-prism lg-caustic-glow p-7 max-w-md">
  <h2 class="text-xl font-semibold tracking-tight text-white">Optical Precision</h2>
  <p class="mt-2 text-sm text-white/75">Zero-JS glass styling backed by Snell refraction tokens.</p>
  <button class="lg-btn mt-5">Launch Playground</button>
</section>`,
  },
  {
    id: "sticky-navbar",
    label: "Sticky Navbar",
    description: "Scroll-reactive navigation bar with brand, links, and single action.",
    markup: `<header class="lg-navbar-shell max-w-5xl mx-auto">
  <a href="/" class="font-semibold text-white whitespace-nowrap shrink-0">Liquid Glass</a>
  <nav class="hidden md:flex items-center gap-6 text-sm text-white/80">
    <a href="#optics" class="hover:text-white whitespace-nowrap">Optics</a>
    <a href="#recipes" class="hover:text-white whitespace-nowrap">Recipes</a>
    <a href="#docs" class="hover:text-white whitespace-nowrap">Docs</a>
  </nav>
  <button class="lg-btn text-xs py-2 px-4 whitespace-nowrap shrink-0">Get Started</button>
</header>`,
  },
  {
    id: "floating-toolbar",
    label: "Floating Toolbar",
    description: "Pill-shaped action dock with magnetic highlight and divider.",
    markup: `<div class="lg-toolbar-shell" role="toolbar" aria-label="Canvas actions">
  <button class="px-3.5 py-2 rounded-full text-xs font-medium text-white bg-white/15">Select</button>
  <button class="px-3.5 py-2 rounded-full text-xs font-medium text-white/75 hover:text-white">Lens</button>
  <span class="w-px h-4 bg-white/20 mx-1" aria-hidden="true"></span>
  <button class="px-3.5 py-2 rounded-full text-xs font-medium text-white/75 hover:text-white">Export</button>
</div>`,
  },
  {
    id: "caustic-callout",
    label: "Caustic Callout",
    description: "Crystal clarity callout tuned for dark or light backdrops.",
    markup: `<aside class="lg-surface lg-refraction-crystal lg-caustic-glow p-5 dark:bg-slate-950/35">
  <p class="text-sm font-medium text-slate-900 dark:text-white">Live Caustics Active</p>
  <p class="mt-1 text-xs text-slate-700 dark:text-white/70">Transmitted light bends opposite your pointer vector.</p>
</aside>`,
  },
  {
    id: "search-pill",
    label: "Search Pill",
    description: "Accessible refractive search bar with focus halo.",
    markup: `<label class="relative block max-w-sm">
  <span class="sr-only">Search optics</span>
  <input type="search" class="lg-input pr-10" placeholder="Search presets or components…" />
</label>`,
  },
] as const;

export function buildTailwindV4RecipeCode(
  recipeId: TailwindRecipeId = "hero-card",
  tokens: {
    refractiveIndex?: string | number;
    blur?: string | number;
    saturation?: string | number;
    specularAlpha?: string | number;
    aberration?: string | number;
    caustics?: string | number;
    accentColor?: string;
  } = {}
): string {
  const recipe =
    LIQUID_GLASS_RECIPES.find((r) => r.id === recipeId) ??
    LIQUID_GLASS_RECIPES[0];
  return `/* app.css — Tailwind CSS v4 (CSS-first, no config file) */
@import "tailwindcss";
@import "@kennejunior/liquidglass/styles.css";
@import "@kennejunior/liquidglass/tailwind-v4.css";

:root {
  --lg-refractive-index: ${tokens.refractiveIndex ?? 1.52};
  --lg-blur: ${tokens.blur ?? 0};
  --lg-saturation: ${tokens.saturation ?? 1};
  --lg-specular-alpha: ${tokens.specularAlpha ?? 0.72};
  --lg-aberration: ${tokens.aberration ?? 0};
  --lg-caustics: ${tokens.caustics ?? 0};
  --lg-accent-color: ${tokens.accentColor ?? "#818cf8"};
}

<!-- Recipe: ${recipe.label} — ${recipe.description} -->
${recipe.markup}`;
}

export default liquidGlassTailwindPlugin;
