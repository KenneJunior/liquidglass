# Liquid Glass — API Reference

Package: `@kennejunior/liquidglass` (zero runtime dependencies, ESM + CJS, full TypeScript declarations).

## Subpath Exports

| Subpath | Contents | Best For |
| --- | --- | --- |
| `@kennejunior/liquidglass` | `LiquidGlass` facade, all 26 component classes, React helpers, Web Components, and core utilities | Full-featured apps |
| `@kennejunior/liquidglass/core` | Pure DOM-free math, springs, LRU cache, caustics, chrome, shatter Voronoi, scheduler, presets, stock chart helpers | SSR, workers, Node tests, minimal bundles |
| `@kennejunior/liquidglass/react` | React 18/19 ref-cleanup callbacks (`liquidGlass*Ref`) and `createLiquidGlassHooks(React)` | React apps |
| `@kennejunior/liquidglass/elements` | 26 Custom Elements (`<liquid-glass-*>`) + `defineLiquidGlassElements()` + `enableAutoHydration()` | Vanilla HTML, Astro, Lit, Vue, Svelte |
| `@kennejunior/liquidglass/tailwind` | Tailwind v3 plugin (`liquidGlassTailwindPlugin`), theme tokens, class registry, and v4 recipes | Tailwind v3/v4 |
| `@kennejunior/liquidglass/styles.css` | Zero-JS glass classes (`.lg-glass`, `.lg-card`, `.lg-pill`, `.lg-btn`, `.lg-input`, shells, themes) | Any CSS pipeline |
| `@kennejunior/liquidglass/tailwind-v4.css` | CSS-first `@theme` tokens and utility classes for Tailwind CSS v4 | Tailwind v4 |

## Surfaces & Shape Primitives

| Method | Class | Purpose |
| --- | --- | --- |
| `LiquidGlass.init(selectorOrEl, opts?)` | `LiquidGlassSurface` | Auto-detected Snell-refractive surface (`circle`, `pill`, or `card`) |
| `LiquidGlass.initCircle(selectorOrEl, opts?)` | `LiquidGlassCircle` | Exact radial/ellipse dome lens |
| `LiquidGlass.initPill(selectorOrEl, opts?)` | `LiquidGlassPill` | Capsule spine SDF with C1 end-cap continuity |
| `LiquidGlass.initCard(selectorOrEl, opts?)` | `LiquidGlassCard` | Continuous squircle rounded-rectangle card |
| `LiquidGlass.destroy(selectorOrEl?)` | — | Tears down instance(s) and cancels rAF/observers |
| `LiquidGlass.refreshLive(selector?)` | — | Syncs active surfaces after CSS variable changes |
| `LiquidGlass.clearFilterCache()` | — | Evicts cached displacement & specular blob maps |

## Interactive Components

| Factory | Class | React 19 Ref | Custom Element |
| --- | --- | --- | --- |
| `createSlider` | `LiquidGlassSlider` | `liquidGlassSliderRef` | `<liquid-glass-slider>` |
| `createSwitch` | `LiquidGlassSwitch` | `liquidGlassSwitchRef` | `<liquid-glass-switch>` |
| `createSegmented` | `LiquidGlassSegmented` | `liquidGlassSegmentedRef` | `<liquid-glass-segmented>` |
| `createDock` | `LiquidGlassDock` | `liquidGlassDockRef` | `<liquid-glass-dock>` |
| `createMenu` | `LiquidGlassMenu` | `liquidGlassMenuRef` | `<liquid-glass-menu>` |
| `createSelectMenu` | `LiquidGlassSelectMenu` | `liquidGlassSelectMenuRef` | `<liquid-glass-select-menu>` |
| `createDropdownMenu` | `LiquidGlassDropdownMenu` | `liquidGlassDropdownMenuRef` | `<liquid-glass-dropdown-menu>` |
| `createPopoverMenu` | `LiquidGlassPopoverMenu` | `liquidGlassPopoverMenuRef` | `<liquid-glass-popover-menu>` |
| `createInput` | `LiquidGlassInput` | `liquidGlassInputRef` | `<liquid-glass-input>` |
| `createKnob` | `LiquidGlassKnob` | `liquidGlassKnobRef` | `<liquid-glass-knob>` |
| `createButton` | `LiquidGlassButton` | `liquidGlassButtonRef` | `<liquid-glass-button>` |
| `createSplitAction` | `LiquidGlassSplitAction` | `liquidGlassSplitActionRef` | `<liquid-glass-split-action>` |
| `createSlideConfirm` | `LiquidGlassSlideConfirm` | `liquidGlassSlideConfirmRef` | `<liquid-glass-slide-confirm>` |
| `createToast` | `LiquidGlassToast` | `liquidGlassToastRef` | `<liquid-glass-toast>` |
| `createModal` | `LiquidGlassModal` | `liquidGlassModalRef` | `<liquid-glass-modal>` |
| `createExpandableCard` | `LiquidGlassExpandableCard` | `liquidGlassExpandableCardRef` | `<liquid-glass-expandable-card>` |
| `createNavbar` | `LiquidGlassNavbar` | `liquidGlassNavbarRef` | `<liquid-glass-navbar>` |
| `createToolbar` | `LiquidGlassToolbar` | `liquidGlassToolbarRef` | `<liquid-glass-toolbar>` |
| `createBottomSheet` | `LiquidGlassBottomSheet` | `liquidGlassBottomSheetRef` | `<liquid-glass-bottom-sheet>` |
| `createTooltip` | `LiquidGlassTooltip` | `liquidGlassTooltipRef` | `<liquid-glass-tooltip>` |
| `createTabs` | `LiquidGlassTabs` | `liquidGlassTabsRef` | `<liquid-glass-tabs>` |
| `createMetaballCluster` | `LiquidGlassMetaballCluster` | `liquidGlassMetaballsRef` | `<liquid-glass-metaballs>` |

## Optical Effects & Masks

- `LiquidGlass.addRipple(el, event, options?)` — expanding click ripple
- `LiquidGlass.addGlowPulse(el, options?)` — breathing specular rim pulse
- `LiquidGlass.addShatter(el, event, options?)` — Voronoi glass fracture & ballistic dissolve
- `LiquidGlass.createPresetMask(id, size?)` — built-in SVG alpha mask URLs (`data-lg-mask`)
- `LiquidGlass.createTextMask(text, options?)` — dynamic typography alpha mask URL

## Core Optical CSS Tokens (`--lg-*`)

| Token | Default | Notes |
| --- | --- | --- |
| `--lg-refractive-index` | `1.52` | Crown ≈ `1.52`, Flint ≈ `1.9`, Diamond ≈ `2.42` |
| `--lg-glass-thickness` | `120` | Virtual glass slab depth in px |
| `--lg-bezel-width` | `28` | Rim refraction transition zone in px |
| `--lg-refraction-scale` | `1.4` | Displacement filter multiplier |
| `--lg-aberration` | `0` | R/G/B chromatic prism dispersion |
| `--lg-specular-alpha` | `0.72` | Highlight rim intensity (`0`–`1`) |
| `--lg-corner-smoothing` | `2.6` | Continuous squircle exponent (`>= 2`) |
| `--lg-blur` | `0` | Backdrop Gaussian blur (`stdDeviation`) |
| `--lg-saturation` | `1` | Backdrop color saturation multiplier |
| `--lg-brightness` | `1` | Backdrop brightness multiplier |
| `--lg-grain` | `0` | Frosted micro-grain intensity |
| `--lg-max-tilt` | `0` | Pointer 3D tilt angle (degrees) |
| `--lg-magnetic-pull` | `0` | Pointer translation pull (px) |

See [INTEGRATIONS.md](./INTEGRATIONS.md) and the runnable demos in `../examples/`.
