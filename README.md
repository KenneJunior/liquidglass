# Liquid Glass

A physically accurate glass UI component library. Every surface bends light using Snell's Law, every interaction is driven by damped harmonic oscillators, and every visual is composited through a real SVG filter pipeline — not CSS tricks.

---

## Table of Contents

- [What it actually does](#what-it-actually-does)
- [How the physics works](#how-the-physics-works)
  - [Snell's Law displacement](#snells-law-displacement)
  - [Spring oscillator](#spring-oscillator)
  - [SVG filter pipeline](#svg-filter-pipeline)
  - [Dual render path](#dual-render-path)
- [Getting started](#getting-started)
- [Glass surfaces — `LiquidGlass.init()`](#glass-surfaces--liquidglassinit)
  - [Shape primitives — Circle, Pill, and Card](#shape-primitives--circle-pill-and-card)
  - [Alpha-Mask & Typography Glass — `data-lg-mask`](#alpha-mask--typography-glass--data-lg-mask)
  - [Options reference](#options-reference)
  - [CSS variable overrides](#css-variable-overrides)
  - [Ripple effect](#ripple-effect)
- [Interactive Components](#interactive-components)
  - [Slider — `LiquidGlass.createSlider()`](#slider--liquidglasscreateslider)
  - [Switch — `LiquidGlass.createSwitch()`](#switch--liquidglasscreateswitch)
  - [Segmented Control — `LiquidGlass.createSegmented()`](#segmented-control--liquidglasscreatesegmented)
  - [Dock — `LiquidGlass.createDock()`](#dock--liquidglasscreatedock)
  - [Menu — `LiquidGlass.createMenu()`](#menu--liquidglasscreatemenu)
  - [Search Input — `LiquidGlass.createInput()`](#search-input--liquidglasscreateinput)
  - [Rotary Knob — `LiquidGlass.createKnob()`](#rotary-knob--liquidglasscreateknob)
  - [Button — `LiquidGlass.createButton()`](#button--liquidglasscreatebutton)
  - [Toast Notifications — `LiquidGlass.createToast()`](#toast-notifications--liquidglasscreatetoast)
  - [Modal Dialog — `LiquidGlass.createModal()`](#modal-dialog--liquidglasscreatemodal)
  - [Expandable Card — `LiquidGlass.createExpandableCard()`](#expandable-card--liquidglasscreateexpandablecard)
  - [Navbar & Floating Toolbar — `createNavbar()` / `createToolbar()`](#navbar--floating-toolbar--createnavbar--createtoolbar)
  - [Bottom Sheet — `LiquidGlass.createBottomSheet()`](#bottom-sheet--liquidglasscreatebottomsheet)
  - [Tooltip — `LiquidGlass.createTooltip()`](#tooltip--liquidglasscreatetooltip)
  - [Tabs — `LiquidGlass.createTabs()`](#tabs--liquidglasscreatetabs)
- [Optical Effects](#optical-effects)
  - [Glow Pulse — `LiquidGlass.addGlowPulse()`](#glow-pulse--liquidglassaddglowpulse)
  - [Shatter — `LiquidGlass.addShatter()`](#shatter--liquidglassaddshatter)
  - [Liquid Droplet Merge & Metaballs — `LiquidGlass.createMetaballCluster()`](#liquid-droplet-merge--metaballs--liquidglasscreatemetaballcluster)
- [Framework Integrations](#framework-integrations)
  - [Auto-Hydrating Custom Elements & `[data-lg]`](#auto-hydrating-custom-elements--data-lg)
  - [React 18 / 19 Hooks & Ref Callbacks](#react-18--19-hooks--ref-callbacks)
- [Architecture deep dive](#architecture-deep-dive)
  - [Filter cache](#filter-cache)
  - [Spring internals](#spring-internals)
  - [Geometry calculations](#geometry-calculations)
  - [Clone-world fallback](#clone-world-fallback)
- [Playground Demo](#playground-demo)
- [Browser support](#browser-support)
- [Design constraints and known limits](#design-constraints-and-known-limits)

---

## What it actually does

Most "glassmorphism" libraries apply `backdrop-filter: blur()` and call it done. This library does something different.

Each glass surface runs a Snell's Law simulation: 128 rays are traced through a virtual convex glass slab. The angle each ray bends is computed per-pixel from the surface normal using the physics equation `n₁ sin θ₁ = n₂ sin θ₂`. The signed displacement values are baked into an RG `ImageData` canvas (R channel = horizontal displacement, G channel = vertical displacement) and fed into a three-channel SVG `feDisplacementMap` filter for prism dispersion. A second ImageData encodes a dual-lobe specular + Fresnel rim highlight against a 60° light vector. Both images are composited through a full SVG filter chain that runs on the GPU.

All interactive properties — tilt, shadow depth, refraction scale, track colour, thumb brightness, and velocity squash & stretch — are driven by damped harmonic oscillators rather than CSS transitions. This produces the characteristic overshoot-and-settle motion that makes interactions feel physically grounded.

---

## How the physics works

### Snell's Law displacement

The displacement profile is computed once per geometry/optics combination by `calculateDisplacementMap1D`:

```text
For each of 128 sample points across the glass rim:
  1. Evaluate the super-ellipse surface height  y = surfaceProfile(x, curvature)
  2. Compute the surface normal using a centred finite difference
  3. Apply Snell's law:  k = 1 - (n_air/n_glass)² · (1 - cos²θ_i)
  4. Apply smooth Fresnel roll-off near Total Internal Reflection (k → 0) to prevent harsh banding
  5. Otherwise, compute the refracted ray direction [rf_x, rf_z]
  6. Project the ray to a pixel displacement: disp = rf_x · (y·bezelWidth + glassThickness) / rf_z
  7. Clamp to [-maxAllowed, +maxAllowed] to prevent runaway values
```

The resulting `Float32Array` is then mapped to 2D using shape-specific signed distance fields (SDFs):
- **Circle** (`calculateCircleDisplacementMap2D`): exact isotropic radial/ellipse gradient with zero corner-box artifacts.
- **Pill** (`calculatePillDisplacementMap2D`): capsule spine SDF with C¹-continuous normals where semicircular end-caps meet the straight waist (horizontal or vertical).
- **Card** (`calculateCardDisplacementMap2D`): rounded-rectangle / continuous-curvature squircle SDF controlled by `cornerSmoothing`.

Each 2D map is baked into `ImageData`, converted to a PNG object URL (`blob:`), and cached in `sharedFilterBuilder`. At runtime, only the `scale` and `dx`/`dy` chromatic offset attributes on the per-instance `<svg>` filter are animated by the spring loop.

### Spring oscillator

Every animated property is an instance of the `Spring` class:

```text
velocity += (force - velocity · damping) · dt
value    += velocity · dt

where force = (target - value) · stiffness
```

This is Hooke's Law with damping — the standard equation for a damped harmonic oscillator. The `isSettled()` check stops the rAF loop once both displacement and velocity are below 0.001, preventing unnecessary frames when nothing is moving.

Unified `SPRING_PRESETS` shared across components (`import { SPRING_PRESETS, resolveSpringPreset, sampleDampedSpring } from '@kennejunior/liquidglass'`):

| Preset   | Stiffness | Damping | `dampingRatio` | `naturalFreq` | Duration | Character |
|----------|-----------|---------|----------------|---------------|----------|-----------|
| `snappy` | `460`     | `32`    | `0.82`         | `14.0`        | `220ms`  | Crisp tabs, tooltips, and toolbar highlights |
| `gentle` | `300`     | `28`    | `0.88`         | `10.5`        | `320ms`  | Soft opacity & ambient reveals |
| `bouncy` | `380`     | `22`    | `0.68`         | `12.2`        | `420ms`  | Staggered child entrances & playful lifts |
| `sheet`  | `340`     | `30`    | `0.82`         | `11.4`        | `380ms`  | Bottom sheets & accordion expansions |
| `crisp`  | `520`     | `42`    | `0.96`         | `11.0`        | `200ms`  | Near-critical dismissals without wobble |

### SVG filter pipeline

Each glass element gets its own lightweight `<svg>` containing a `<filter>` (sharing cached `dispURL` / `specURL` PNG maps across matching elements):

```text
SourceGraphic
  → feGaussianBlur (edgeMode="duplicate", stdDeviation configurable)
  → R / G / B channel split (feColorMatrix)
  → Neutral-padded feOffset + three feDisplacementMap nodes (scaleR < scaleG < scaleB)
  → feComposite arithmetic recombine
  → feColorMatrix type="saturate" + feComponentTransfer brightness
  → feBlend mode="screen" with shape-matched dual-lobe specular feImage
```

The specular highlight (`feImage`) is a separately baked canvas combining a primary catch-light, opposite-edge crescent bounce, and Fresnel rim falloff for the specific shape geometry (`circle`, `pill`, or `card`).

All surfaces, sliders, and switches use the three-channel R/G/B displacement pipeline with neutral `rgb(128,128,128)` flood padding under `feOffset`, producing crisp prism dispersion without edge clipping or wrap-around artifacts.

### Dual render path

`backdrop-filter: url(#filterId)` only works reliably in Chrome. For all other browsers the library uses the clone-world pattern:

**Chrome path:** The `thumbInner` div receives `backdrop-filter: url(#filterId)`. The browser composites whatever is behind the element through the SVG filter in a single GPU pass.

**Clone-world path:** A `.clone-inner` div holds a pixel-accurate copy of the background scene, sized and positioned via `transform: translate()` so the visible portion perfectly aligns with the element's viewport. The SVG filter is applied to this clone div as a regular CSS `filter`. The clone's transform is recomputed every frame in the spring loop as the element moves.

Detection:

```ts
const t = document.createElement('div');
t.style.backdropFilter = 'url(#test)';
useBackdrop = !!(window as any).chrome && t.style.backdropFilter.includes('url');
```

This is computed once per class and cached as a static field.

---

## Getting started

```js
// 1. Import styles and library
import '@kennejunior/liquidglass/styles.css';
import { LiquidGlass } from '@kennejunior/liquidglass';

// 2. Apply auto-detected glass or shape-specific primitives
LiquidGlass.init('.my-card');
LiquidGlass.initCircle('.my-circle');
LiquidGlass.initPill('.my-pill');
LiquidGlass.initCard('.my-panel');
```

```css
/* 3. Style your glass element */
.my-card {
  position: relative;
  overflow: hidden;
  border-radius: 24px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.18);
}
```

The library injects its own `<svg>` filter and `.liquid-glass-inner` highlight layer, ensures `position: relative` and `overflow: hidden` when needed, and keeps `transform-style: flat` so 3D tilt and magnetic pull never split the glass backdrop from the inner sheen layer.

---

## Glass surfaces — `LiquidGlass.init()`

Applies the full glass effect to every element matching a CSS selector. When `shape` is `'auto'` (the default), `LiquidGlassSurface` infers `circle`, `pill`, or `card` optics from the element's width, height, and `border-radius` while preserving full backwards compatibility.

```ts
LiquidGlass.init(selector: string | string[], options?: LiquidGlassOptions): void
LiquidGlass.destroy(selector?: string): void
LiquidGlass.clearFilterCache(): void
```

```js
LiquidGlass.init('.my-glass-card', {
  shape:           'auto',
  refractiveIndex: 1.9,
  glassThickness:  120,
  bezelWidth:      40,
  refractionScale: 1.6,
  maxTilt:         8,
  aberration:      0.8,
  magneticPull:    5,
  backdrop: {
    blur:       0,
    saturation: 2.0,
    brightness: 0.5,
  },
  enableOrb: true,
  orbColor:  'rgba(120,130,255,0.13)',
});
```

### Shape primitives — Circle, Pill, and Card

For more accurate optical geometry and interaction physics, you can target specific shapes with dedicated subclasses (`LiquidGlassCircle`, `LiquidGlassPill`, `LiquidGlassCard`) or their static initializers:

| Method / Class | Shape & Curvature | Specialized Behaviour |
|---|---|---|
| `LiquidGlass.initCircle(selector, CircleOptions?)` / `LiquidGlassCircle` | Exact radial/ellipse SDF, default `domeCurvature: 2.2` | Enforces `border-radius: 50%`, supports `diameter`, and clamps pointer vectors onto a unit disk for isotropic circular tilt. |
| `LiquidGlass.initPill(selector, PillOptions?)` / `LiquidGlassPill` | Capsule spine SDF with C¹ end-cap continuity, default `domeCurvature: 2.5` | Enforces `border-radius: 9999px` and supports `axisTiltBalance` (default `true`) so wide/tall pills don't over-pitch on their long axis. |
| `LiquidGlass.initCard(selector, CardOptions?)` / `LiquidGlassCard` | Rounded-rect / continuous squircle SDF, default `domeCurvature: 4.0` | Supports `borderRadius` and `cornerSmoothing` (default `2.8` squircle) with `perspective(1000px)` architectural depth. |

### Alpha-Mask & Typography Glass — `data-lg-mask`

Any element with a `data-lg-mask` attribute (pointing to an image, SVG URL, or `data:image/svg+xml` URL) automatically runs the library's 2D Euclidean Distance Transform (`O(W·H)` Felzenszwalb-Huttenlocher EDT) instead of a standard rounded-box SDF. This turns arbitrary SVG icons, app badges, or bold typography into true 3D refractive glass emblems with matched specular rims and CSS masking.

```js
// Use built-in icon/badge presets ('sparkle', 'aperture', 'prism', 'hexagon', 'shield', 'bolt', 'heart')
const iconEl = document.querySelector('#emblem-icon');
iconEl.setAttribute('data-lg-mask', LiquidGlass.createPresetMask('aperture', 240));

// Or generate bold refractive typography masks dynamically
const typeEl = document.querySelector('#emblem-type');
typeEl.setAttribute('data-lg-mask', LiquidGlass.createTextMask('GLASS', {
  width: 360,
  height: 144,
  weight: 800,
}));

LiquidGlass.init('#emblem-icon, #emblem-type', {
  refractiveIndex: 1.85,
  glassThickness: 120,
  bezelWidth: 26,
});
```

### Options reference

#### Shape & glass optics

| Option            | Type                                  | Default  | Description |
|-------------------|---------------------------------------|----------|-------------|
| `shape`           | `'auto' \| 'circle' \| 'pill' \| 'card'` | `'auto'` | Optical geometry preset. `'auto'` inspects element dimensions and `border-radius`. |
| `domeCurvature`   | `number`                              | per-shape | Super-ellipse profile exponent (circle `2.2`, pill `2.5`, card `4.0`). Higher = flatter center and sharper rim. |
| `cornerSmoothing` | `number`                              | `2.6` (`2.8` on Card) | Continuous squircle corner exponent (`>= 2`). `2` = circular arc corners, `2.8`–`3.5` = continuous squircle. |
| `refractiveIndex` | `number`                              | `1.6`    | Index of refraction of the glass (crown ≈ 1.52, flint ≈ 1.9, diamond ≈ 2.42). |
| `glassThickness`  | `number`                              | `120`    | Virtual depth of the glass slab in pixels. Increasing this increases maximum ray displacement travel. |
| `bezelWidth`      | `number`                              | `28`     | Width of the rim transition zone in pixels where refraction ramps up from zero to peak. |
| `refractionScale` | `number`                              | `1.2`    | Global multiplier applied to `feDisplacementMap` scale. |
| `specularAlpha`   | `number`                              | `0.75`   | Opacity of the `feComponentTransfer` specular highlight layer (`0`–`1`). |
| `aberration`      | `number`                              | `0.05`   | Controls the R/G/B channel dispersion spread and directional offset. `0` = clean, `2` = heavy fringing. |

#### Backdrop

Configured as a nested object:

```js
backdrop: {
  blur:       6,    // Gaussian blur behind the glass (stdDeviation). 0 = sharp refraction.
  saturation: 1.35, // feColorMatrix saturation of the displaced backdrop.
  brightness: 1.0,  // Brightness multiplier of the backdrop content.
}
```

#### Interaction

| Option                | Type      | Default                    | Description |
|-----------------------|-----------|----------------------------|-------------|
| `maxTilt`             | `number`  | `7`                        | Maximum rotation in degrees on hover. `0` disables tilt entirely. |
| `magneticPull`        | `number`  | `15`                       | Maximum translation in pixels toward the cursor. |
| `enableOrb`           | `boolean` | `true`                     | Whether to show or hide the radial gradient orb that follows the cursor. |
| `orbColor`            | `string`  | `'rgba(120,130,255,0.13)'` | CSS colour for the pointer orb radial gradient. |
| `enableMobileSupport` | `boolean` | `true`                     | Enables `deviceorientation` tilt (including iOS 13+ permission prompt on first gesture). |

### CSS variable overrides

All optical properties can be overridden per-element using CSS custom properties.

```css
:root {
  --lg-refractive-index: 1.9;
  --lg-glass-thickness:  120;
  --lg-bezel-width:      40;
  --lg-refraction-scale: 1.6;
  --lg-specular-alpha:   0.75;
  --lg-dome-curvature:   2.5;
  --lg-corner-smoothing: 2.8;
  --lg-max-tilt:         8;
  --lg-blur:             0;
  --lg-saturation:       2.0;
  --lg-brightness:       0.5;
  --lg-aberration:       0.2;
  --lg-magnetic-pull:    5;
}
```

CSS variables take precedence over JS options when both are present.

### Ripple effect

```ts
LiquidGlass.addRipple(element, event, options?): Promise<void>
```

```js
element.addEventListener('click', e => {
  LiquidGlass.addRipple(element, e, {
    color:          'rgba(255,255,255,0.6)',
    sizeMultiplier: 4,
    durationMs:     4000,
    easing:         'cubic-bezier(0.16, 1, 0.3, 1)',
    startOpacity:   1,
    endOpacity:     0,
  });
});
```

| Option           | Type     | Default                        | Description                                                                                                                         |
|------------------|----------|--------------------------------|-------------------------------------------------------------------------------------------------------------------------------------|
| `color`          | `string` | `'rgba(255,255,255,0.46)'`     | Colour of the ripple radial gradient centre.                                                                                        |
| `sizeMultiplier` | `number` | `2`                            | Ripple diameter as a multiple of the element's largest dimension. `4` produces a ripple that extends well beyond the element edges. |
| `durationMs`     | `number` | `1200`                         | Animation duration in milliseconds.                                                                                                 |
| `easing`         | `string` | `'cubic-bezier(0.16,1,0.3,1)'` | CSS easing function for the ripple scale animation.                                                                                 |
| `startOpacity`   | `number` | `1`                            | Initial opacity of the ripple.                                                                                                      |
| `endOpacity`     | `number` | `0`                            | Final opacity of the ripple.                                                                                                        |

---

## Interactive Components

## Slider — `LiquidGlass.createSlider()`

A physics-driven glass thumb that slides along a filled track. The thumb is a real glass surface with its own Snell's Law displacement map. Dragging triggers a scale squish spring. The value readout animates with an odometer-style digit drum.

```ts
LiquidGlass.createSlider(container: string | HTMLElement, options?: SliderOptions): LiquidGlassSlider
```

```js
const slider = LiquidGlass.createSlider('#my-container', {
  value:         30,
  trackWidth:    330,
  labelPosition: 'top',
  labelSticky:   true,
  labelFormatter: v => `${Math.round(v)}%`,
  onChange:  v => console.log('live:',      v),
  onCommit:  v => console.log('committed:', v),
});
```

### Slider options reference

#### Glass optics

| Option            | Type     | Default | Description                                                                                                                                                                                      |
|-------------------|----------|---------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `refractiveIndex` | `number` | `1.45`  | Refractive index of the thumb glass. Slightly lower than surface default for a subtler look on small elements.                                                                                   |
| `glassThickness`  | `number` | `80`    | Virtual glass slab depth for the thumb.                                                                                                                                                          |
| `bezelWidth`      | `number` | `16`    | Rim transition width for the thumb.                                                                                                                                                              |
| `refractionScale` | `number` | `1.2`   | Global refraction multiplier. This value is also modulated by the refraction spring — it increases when the thumb is pressed, creating the effect that squishing glass makes it bend light more. |
| `specularAlpha`   | `number` | `0.4`   | Specular highlight opacity on the thumb rim.                                                                                                                                                     |

#### Track

| Option            | Type     | Default                                    | Description                                                                                                        |
|-------------------|----------|--------------------------------------------|--------------------------------------------------------------------------------------------------------------------|
| `trackWidth`      | `number` | `330`                                      | Total width of the slider track in pixels.                                                                         |
| `trackHeight`     | `number` | `18`                                       | Height of the track bar in pixels.                                                                                 |
| `trackFill`       | `string` | `'linear-gradient(90deg,#3b82f6,#60a5fa)'` | Any valid CSS `background` value for the filled portion of the track. Accepts gradients, solid colours, or images. |
| `trackBackground` | `string` | `'rgba(255,255,255,0.05)'`                 | Background colour of the unfilled track portion.                                                                   |

#### Thumb

| Option        | Type     | Default | Description                                                                                                                                                                          |
|---------------|----------|---------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `thumbWidth`  | `number` | `90`    | Width of the glass thumb pill in pixels.                                                                                                                                             |
| `thumbHeight` | `number` | `60`    | Height of the glass thumb pill in pixels. The aspect ratio `thumbHeight / thumbWidth` becomes the resting scale applied via `transform: scale()`.                                    |
| `thumbRadius` | `number` | `30`    | Corner radius of the thumb in pixels. `thumbHeight / 2` produces a perfect pill shape.                                                                                               |
| `pressScale`  | `number` | `1`     | The scale target when the thumb is pressed. Values below `1` produce the squish-on-press effect. The actual animation is spring-driven so the transition always overshoots slightly. |

#### Value

| Option  | Type     | Default | Description                       |
|---------|----------|---------|-----------------------------------|
| `value` | `number` | `10`    | Initial value on the 0–100 range. |

#### Value label

| Option           | Type                                     | Default                         | Description                                                                                                                                                                                                          |
|------------------|------------------------------------------|---------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `labelPosition`  | `'top' \| 'bottom' \| 'left' \| 'right'` | —                               | Which side of the track to render the value label. Omit entirely to show no label. `'left'` and `'right'` are always fixed. `'top'` and `'bottom'` can be sticky.                                                    |
| `labelSticky`    | `boolean`                                | `false`                         | When `true` and `labelPosition` is `'top'` or `'bottom'`, the label follows the thumb horizontally as it slides. When `false`, the label is centred over the full track width.                                       |
| `labelDecimals`  | `number`                                 | `0`                             | Number of decimal places shown. `0` = whole numbers, `1` = one decimal, etc. Ignored when `labelFormatter` is set.                                                                                                   |
| `labelFont`      | `string`                                 | `'600 13px/1 Inter,sans-serif'` | CSS `font` shorthand applied to the label element.                                                                                                                                                                   |
| `labelColor`     | `string`                                 | `'rgba(255,255,255,0.8)'`       | Label text colour.                                                                                                                                                                                                   |
| `labelGap`       | `number`                                 | `10`                            | Gap in pixels between the label and the track edge (for `top`/`bottom`) or the container edge (for `left`/`right`).                                                                                                  |
| `labelFormatter` | `(value: number) => string`              | —                               | Custom formatter function. Receives the raw `0–100` value and returns the display string. When provided, overrides `labelDecimals`. Examples: `v => \`${Math.round(v)}%\`` or `v => \`${(v * 0.5).toFixed(1)} dB\``. |

#### Callbacks

| Option     | Type                      | Description                                                                                                                                        |
|------------|---------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------|
| `onChange` | `(value: number) => void` | Called on every animation frame during drag with the current live value. Use for real-time updates like driving a CSS property or audio gain node. |
| `onCommit` | `(value: number) => void` | Called once on `pointerup` with the final settled value. Use for saving preferences, network calls, or anything that should not fire at 60 fps.    |

### Slider instance API

```ts
slider.setValue(50);    // Animate to 50 without triggering onCommit
slider.getValue();      // Returns the current value as a number
slider.destroy();       // Cancel rAF, remove SVG filter, clear DOM
```

### Value label and digit drum

When `labelPosition` is set, each digit of the displayed value is rendered in its own isolated drum cell. The drum mechanism:

- Each cell contains three spans: a ghost (invisible, holds layout width), slot A, and slot B
- On every value change, the formatted string is diffed character by character
- Only cells whose character actually changed are animated — static digits never move
- The incoming slot slides in from above or below depending on the direction of change
- Direction is determined per-character, not globally — so a wrap-around like `9→0` while incrementing correctly animates upward (the old digit exits the top, the new one enters from the bottom)
- When the string length changes (e.g. `9→10`), all drums are rebuilt cleanly

The drum animation duration is 240ms with `cubic-bezier(0.16,1,0.3,1)`. This matches the spring ease used for tilt and scale across the library, keeping all motion feeling cohesive.

---

## Switch — `LiquidGlass.createSwitch()`

A physics-driven glass toggle with drag-to-slide, rubber-band overshoot at the ends, and per-state icon cross-fade.

```ts
LiquidGlass.createSwitch(container: string | HTMLElement, options?: SwitchOptions): LiquidGlassSwitch
```

```js
const toggle = LiquidGlass.createSwitch('#my-toggle', {
  checked:      false,
  colorOn:      [99, 102, 241, 0.5],  // indigo with 50% alpha
  colorOff:     [255, 255, 255, 0.05],
  iconOff:      '<i class="fa-solid fa-moon"></i>',
  iconOn:       '<i class="fa-solid fa-sun"></i>',
  iconColorOff: '#8A8A98',
  iconColorOn:  '#ffffff',
  iconSize:     20,
  onChange:     v => console.log('switched:', v),
});
```

### Switch options reference

#### Glass optics

| Option            | Type     | Default | Description                                                             |
|-------------------|----------|---------|-------------------------------------------------------------------------|
| `refractiveIndex` | `number` | `1.5`   | Refractive index of the thumb glass.                                    |
| `glassThickness`  | `number` | `47`    | Virtual glass slab depth for the thumb.                                 |
| `bezelWidth`      | `number` | `19`    | Rim transition width for the thumb.                                     |
| `refractionScale` | `number` | `1.2`   | Global refraction multiplier, driven by the refraction spring on press. |
| `specularAlpha`   | `number` | `0.5`   | Specular highlight opacity on the thumb rim.                            |

#### Track geometry

| Option        | Type     | Default | Description                                                                                                      |
|---------------|----------|---------|------------------------------------------------------------------------------------------------------------------|
| `trackWidth`  | `number` | `160`   | Outer width of the switch track in pixels.                                                                       |
| `trackHeight` | `number` | `67`    | Outer height of the switch track in pixels. The track border-radius is always `trackHeight / 2` (fully rounded). |

#### Thumb geometry

| Option        | Type     | Default | Description                                                                                                                                           |
|---------------|----------|---------|-------------------------------------------------------------------------------------------------------------------------------------------------------|
| `thumbWidth`  | `number` | `146`   | Width of the glass thumb in pixels. The thumb is wider than the track and overflows it — this is by design, matching the original demo.html geometry. |
| `thumbHeight` | `number` | `92`    | Height of the glass thumb in pixels.                                                                                                                  |
| `thumbRadius` | `number` | `46`    | Corner radius of the thumb in pixels.                                                                                                                 |

#### Colours

Colours are specified as 4-element `[R, G, B, A]` arrays where A is `0.0–1.0`. The spring loop interpolates all four channels independently frame-by-frame, producing smooth RGBA transitions without CSS.

| Option     | Type                               | Default                 | Description                                                                                                                                               |
|------------|------------------------------------|-------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------|
| `colorOff` | `[number, number, number, number]` | `[255, 255, 255, 0.05]` | Track background colour when the switch is fully OFF.                                                                                                     |
| `colorOn`  | `[number, number, number, number]` | `[139, 92, 246, 0.5]`   | Track background colour when the switch is fully ON. During drag, the colour follows `thumbRatio` so it transitions continuously as the thumb is dragged. |

#### Icons

| Option         | Type     | Default     | Description                                                                                                                                                                             |
|----------------|----------|-------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `iconOff`      | `string` | `''`        | HTML string rendered on the thumb when the switch is OFF. Accepts any inline HTML. See [Icon system](#icon-system) for examples.                                                        |
| `iconOn`       | `string` | `''`        | HTML string rendered on the thumb when the switch is ON.                                                                                                                                |
| `iconColorOff` | `string` | `'#8A8A98'` | CSS colour applied to the OFF icon container. Works as `color` for font icons and fills for SVG icons that use `currentColor`.                                                          |
| `iconColorOn`  | `string` | `'#ffffff'` | CSS colour applied to the ON icon container.                                                                                                                                            |
| `iconSize`     | `number` | `20`        | Applied as `font-size` in pixels on the icon container. For font icons this sets their size directly. For inline SVGs, set `width` and `height` using `em` units to inherit this value. |

#### State and callbacks

| Option     | Type                         | Default | Description                                                                                                                                |
|------------|------------------------------|---------|--------------------------------------------------------------------------------------------------------------------------------------------|
| `checked`  | `boolean`                    | `true`  | Initial state. Springs are seeded at this value so there is no entry animation.                                                            |
| `onChange` | `(checked: boolean) => void` | —       | Fired when the switch commits to a new state. This is after the user releases the pointer. During a drag, no callbacks fire until release. |

### Icon system

Icons are passed as raw HTML strings so you can use any icon library without imposing a dependency:

```js
// Font Awesome 6
iconOff: '<i class="fa-solid fa-moon"></i>',
iconOn:  '<i class="fa-solid fa-sun"></i>',

// Lucide (inline SVG — use currentColor and em sizing)
iconOff: `<svg width="1em" height="1em" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-width="2">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
          </svg>`,

// Emoji
iconOff: '🌙',
iconOn:  '☀️',

// Plain text
iconOff: 'OFF',
iconOn:  'ON',
```

Icons are cross-faded and scale-animated by the `tc` (track colour) spring. As the thumb travels from OFF to ON:
- The OFF icon fades from `opacity:1` to `opacity:0` and scales from `scale(1)` to `scale(0.8)`
- The ON icon fades from `opacity:0` to `opacity:1` and scales from `scale(0.8)` to `scale(1)`

Both animations are driven by the same spring value, keeping their motion perfectly coupled to the track colour transition. The slight scale bounce adds physical pop that feels connected to the thumb's momentum.

Swap icons at runtime without rebuilding the switch:

```js
toggle.setIcons(
  '<i class="fa-solid fa-wifi"></i>',
  '<i class="fa-solid fa-wifi"></i>'
);
```

### Switch instance API

```ts
toggle.setChecked(true);    // Animate to new state
toggle.isChecked();         // Returns current boolean state
toggle.setIcons(off, on);   // Swap icon HTML strings at runtime
toggle.destroy();           // Cancel rAF, remove SVG filter, clear DOM
```

#### Drag behaviour

The switch supports both tap-to-toggle and drag-to-slide:

- **Tap** (drag distance < 4px): simple toggle, same as clicking
- **Drag**: thumb follows the pointer. The final checked state is determined by whether `thumbRatio > 0.5` at release
- **Rubber-band**: dragging past the ends is allowed with exponential compression (`overshoot / 22`), giving the ends a physical boundary feel without a hard stop
- **Track click**: clicking anywhere on the track outside the thumb also toggles

---

## Segmented Control — `LiquidGlass.createSegmented()`

A physics-driven segmented tab bar with a gliding capsule glass thumb, mid-flight velocity stretch, and full keyboard navigation.

```ts
const segmented = LiquidGlass.createSegmented('#segmented', {
  items: [
    { id: 'design', label: 'Design', icon: '<i class="fa-solid fa-pen-nib"></i>' },
    { id: 'optics', label: 'Optics', icon: '<i class="fa-solid fa-gem"></i>' },
    { id: 'code',   label: 'Code' },
  ],
  value: 'optics',
  height: 54,
  thumbStretch: 0.22,
  accentColor: '#818cf8',
  onChange: (value, index) => console.log('selected:', value, index),
});

segmented.setValue('code');
segmented.updateOptions({ height: 48 });
segmented.destroy();
```

---

## Dock — `LiquidGlass.createDock()`

A macOS-style magnifying glass dock with horizontal cursor proximity waves, optional magnetic lens snapping, active indicators, and floating tooltip labels.

```ts
const dock = LiquidGlass.createDock('#dock', {
  items: [
    { id: 'finder',  label: 'Finder',  icon: '<i class="fa-solid fa-compass"></i>' },
    { id: 'studio',  label: 'Studio',  icon: '<i class="fa-solid fa-wand-magic-sparkles"></i>' },
    { id: 'shader',  label: 'Optics',  icon: '<i class="fa-solid fa-gem"></i>' },
  ],
  activeId: 'studio',
  itemSize: 52,
  magnification: 1.34,
  magnifyRadius: 110,
  magneticSnap: true,
  showLabels: true,
  onSelect: (id) => console.log('dock item:', id),
});

dock.setActive('shader');
dock.destroy();
```

---

## Menu — `LiquidGlass.createMenu()`

Morphing glass popover menu that springs smoothly from a compact trigger pill into a full optical menu card with staggered item reveal and danger/divider rows.

```ts
const menu = LiquidGlass.createMenu('#menu', {
  triggerLabel: 'Actions',
  items: [
    { id: 'duplicate', label: 'Duplicate Surface', shortcut: '⌘D' },
    { id: 'export',    label: 'Export TSX',        shortcut: '⌘E' },
    { id: 'delete',    label: 'Destroy Filter',    danger: true, dividerBefore: true },
  ],
  align: 'center',
  staggerMs: 32,
  onSelect: (item) => console.log('chosen:', item.id),
});

menu.open();
menu.close();
menu.toggle();
menu.destroy();
```

---

## Search Input — `LiquidGlass.createInput()`

Refractive search pill with spring focus lift, dynamic specular rim intensification on focus, keyboard shortcut badge (`⌘K`), and embedded clear control.

```ts
const input = LiquidGlass.createInput('#search', {
  placeholder: 'Search optical surfaces...',
  width: 360,
  height: 54,
  focusScale: 1.02,
  focusSpecularBoost: 0.35,
  shortcutHint: '⌘K',
  clearable: true,
  onInput: (val) => console.log('query:', val),
  onSubmit: (val) => console.log('submitted:', val),
});

input.focus();
input.setValue('diamond');
input.destroy();
```

---

## Rotary Knob — `LiquidGlass.createKnob()`

Circular convex glass dome dial with calibrated radial ticks, smooth vertical/circular drag, mousewheel support, arrow-key stepping, and live optical readout.

```ts
const knob = LiquidGlass.createKnob('#knob', {
  value: 65,
  min: 0,
  max: 100,
  step: 1,
  size: 132,
  tickCount: 25,
  label: 'Refraction',
  unit: '%',
  onChange: (val) => console.log('live:', val),
  onCommit: (val) => console.log('committed:', val),
});

knob.setValue(80);
knob.destroy();
```

---

## Button — `LiquidGlass.createButton()`

Spring-animated tactile glass button supporting `glass`, `primary`, `accent`, and `danger` variants, `sm` / `md` / `lg` sizes, capsule/rounded-rect geometry, loading spinners, and integrated click ripples.

```ts
const button = LiquidGlass.createButton('#cta', {
  label: 'Apply Optics',
  variant: 'primary',
  size: 'md',
  pill: true,
  ripple: true,
  pressScale: 0.94,
  hoverScale: 1.03,
  onClick: () => console.log('clicked'),
});

button.setLoading(true);
button.setDisabled(false);
button.destroy();
```

---

## Toast Notifications — `LiquidGlass.createToast()`

Stacking optical notification cards with semantic tones (`info`, `success`, `warn`, `error`), `contained` or `fixed` placement, hover-to-pause timers, inline actions, and spring enter/exit choreography.

```ts
const toast = LiquidGlass.createToast('#toast-mount', {
  placement: 'contained',
  position: 'bottom-right',
  maxVisible: 3,
  duration: 3800,
  pauseOnHover: true,
});

const id = toast.show({
  tone: 'success',
  title: 'Shaders Compiled',
  badge: '1.8ms',
  detail: 'All displacement & specular buffers cached.',
  actionLabel: 'Inspect',
  onAction: () => console.log('inspect'),
});

toast.dismiss(id);
```

---

## Modal Dialog — `LiquidGlass.createModal()`

Refractive glass sheet/dialog with blurred scrim backdrop, size presets (`sm`, `md`, `lg`), Escape & backdrop-click dismissal, focus restoration, and confirm/cancel actions. Supports both viewport-level (`placement: 'fixed'`) and scoped container (`placement: 'contained'`) rendering.

```ts
const modal = LiquidGlass.createModal(document.body, {
  badge: 'Glass OS 1.0',
  title: 'Spatial Refraction Engine',
  content: 'Real-time Snell dispersion, spring physics, and fluid metaball fusion.',
  size: 'md',
  placement: 'fixed',
  confirmLabel: 'Apply Optics',
  cancelLabel: 'Dismiss',
  onConfirm: () => console.log('confirmed'),
});

modal.open();
```

---

## Expandable Card — `LiquidGlass.createExpandableCard()`

Accessible collapsible card (`aria-expanded`, `aria-controls`, `role="region"`, Escape collapse) with wall-clock `requestAnimationFrame` damped spring accordion motion (`SPRING_PRESETS.sheet` / `crisp`) and staggered child entrances (`SPRING_PRESETS.bouncy`). Writes element-level `--lg-*` properties so global `:root` defaults never shadow per-card options.

```ts
const card = LiquidGlass.createExpandableCard('#panel', {
  title: 'Optical Metrics',
  subtitle: 'Snell displacement summary',
  badge: 'LIVE',
  expanded: false,
  blur: 14,
  content: '<p>Detailed metrics staggered smoothly on expand.</p>',
});
card.toggle();
```

---

## Navbar & Floating Toolbar — `createNavbar()` / `createToolbar()`

Responsive navigation primitives backed by `ResizeObserver`:
- **`LiquidGlassNavbar`**: Scroll-reactive sticky header bar that auto-collapses into a frosted glass mobile dropdown drawer when width is constrained.
- **`LiquidGlassToolbar`**: Floating pill action bar with spring-gliding highlight (`SPRING_PRESETS.snappy` / `gentle`), keyboard Left/Right navigation, and auto-compact icon-only mode on narrow screens.

Both ship zero-JS SSR shells (`.lg-navbar-shell`, `.lg-toolbar-shell`) in `liquid-glass.css` and `tailwind-v4.css`.

---

## Bottom Sheet — `LiquidGlass.createBottomSheet()`

Draggable detent-based glass overlay (`fixed` viewport modal or `contained` preview frame). Tracks pointer flick velocity (`px/ms`) via `computeSheetSnapTarget`, animates between detents with `SPRING_PRESETS.sheet` / `crisp`, dims the backdrop scrim, closes on Escape or scrim click, and restores focus cleanly.

```ts
const sheet = LiquidGlass.createBottomSheet('#sheet-host', {
  title: 'Preset Inspector',
  placement: 'contained', // or 'fixed'
  snapPoints: [0.46, 0.84],
  springPreset: 'sheet',
  content: '<p>Drag handle up/down or flick to dismiss.</p>',
});
sheet.open(0); // peek detent
```

- **React 19 Ref / Hook**: `liquidGlassBottomSheetRef`, `useLiquidGlassBottomSheet`
- **Web Component**: `<liquid-glass-bottom-sheet placement="contained" snap-points="[0.46,0.84]">`
- **Zero-JS CSS Shell**: `.lg-sheet-shell`

---

## Tooltip — `LiquidGlass.createTooltip()`

Accessible hover/focus glass tooltip with automatic edge-flipping and viewport clamping (`computeTooltipPosition`), directional caret arrow tracking, optional `shortcut` kbd badge, hover delay / hide delay, optional `interactive` hover bridge, and `aria-describedby` wiring.

```ts
const tip = LiquidGlass.createTooltip('#toolbar', {
  target: myButton, // or pass triggerLabel to auto-create a trigger button
  placement: 'top',
  title: 'Apply Refraction',
  content: 'Rebuilds displacement map with current IOR.',
  shortcut: '⌘R',
  springPreset: 'snappy',
});
```

- **React 19 Ref / Hook**: `liquidGlassTooltipRef`, `useLiquidGlassTooltip`
- **Web Component**: `<liquid-glass-tooltip trigger-label="Info" content="Snell optics" shortcut="⌘I">`
- **Zero-JS CSS Shell**: `.lg-tooltip-shell`

---

## Tabs — `LiquidGlass.createTabs()`

Accessible tabbed container (`role="tablist"` / `tab` / `tabpanel`) with `"pill"` and `"underline"` variants, spring-gliding indicator driven by `SPRING_PRESETS`, directional panel reveal transitions, horizontal scroll safety on narrow screens, and Arrow/Home/End keyboard navigation skipping disabled tabs (`stepTabIndex`, `boundaryTabIndex`).

```ts
const tabs = LiquidGlass.createTabs('#tabs-host', {
  variant: 'pill', // or 'underline'
  springPreset: 'snappy',
  items: [
    { id: 'optics', label: 'Optics', badge: 'n=1.52', content: 'Snell bezel settings.' },
    { id: 'motion', label: 'Motion', content: 'Unified damped spring presets.' },
  ],
  onChange: (id) => console.log('Active tab:', id),
});
```

- **React 19 Ref / Hook**: `liquidGlassTabsRef`, `useLiquidGlassTabs`
- **Web Component**: `<liquid-glass-tabs variant="pill" spring-preset="snappy">`
- **Zero-JS CSS Shell**: `.lg-tabs-shell`

---

## Optical Effects

### Glow Pulse — `LiquidGlass.addGlowPulse()`

Animates a slow, breathing specular light orbit around any surface bezel (`period`, `radius`, `intensity`, `color`). Automatically yields to direct pointer hover and resumes cleanly on leave.

```ts
const pulse = LiquidGlass.addGlowPulse('.my-card', {
  period: 4.5,
  radius: 180,
  intensity: 0.95,
});

pulse.pause();
pulse.resume();
pulse.destroy();
```

### Shatter — `LiquidGlass.addShatter()`

Shatters any glass element into Voronoi tessellated shards launched by spring physics and gravity from the click impact origin, complete with specular edge shimmer.

```ts
card.addEventListener('click', async (e) => {
  await LiquidGlass.addShatter(card, e, {
    shardCount: 14,
    scattered: true,
    velocity: 480,
    gravity: 900,
    edgeShimmer: true,
    hideOrigin: false,
  });
});
```

### Liquid Droplet Merge & Metaballs — `LiquidGlass.createMetaballCluster()`

Simulates real-time N-body Log-Sum-Exp smooth-min liquid droplets inside a single unified optical canvas. As droplets approach within `smoothK` pixels, their signed distance fields fuse smoothly into a continuous curved meniscus bridge, baking joint Snell displacement, directional Fresnel rim highlights, and chromatic aberration across the merged silhouette every frame. Supports direct pointer dragging plus `free`, `orbit`, `coalesce`, and `scatter` choreography modes.

```ts
const cluster = LiquidGlass.createMetaballCluster('#metaballs', {
  width: 440,
  height: 224,
  smoothK: 34,
  motionMode: 'free', // 'free' | 'orbit' | 'coalesce' | 'scatter'
  cohesion: 0.4,
  refractiveIndex: 1.85,
  refractionScale: 1.65,
  specularAlpha: 0.8,
  aberration: 0.75,
  droplets: [
    { id: 'd1', x: 136, y: 112, r: 44 },
    { id: 'd2', x: 215, y: 106, r: 38 },
    { id: 'd3', x: 295, y: 120, r: 34 },
  ],
  onMergeChange: (groups, total) => {
    console.log(`${total} droplets fused into ${groups} group(s)`);
  },
});

cluster.setMotionMode('orbit');
cluster.setSmoothK(46);
cluster.addDroplet();
```

---

## Framework Integrations

### Auto-Hydrating Custom Elements & `[data-lg]`

Register first-class Web Components once, or mount a live `MutationObserver` that automatically hydrates and tears down any dynamically injected `[data-lg]` element:

```ts
import {
  defineLiquidGlassElements,
  enableAutoHydration,
} from 'liquid-glass';

// Register <liquid-glass>, <liquid-glass-card>, <liquid-glass-pill>,
// <liquid-glass-circle>, <liquid-glass-button>, and <liquid-glass-metaballs>
defineLiquidGlassElements();

// Or auto-hydrate declarative [data-lg] HTML nodes across dynamic views
const stopHydration = enableAutoHydration(document.body);
```

```html
<liquid-glass-card refractive-index="1.95" max-tilt="10" blur="4">
  Architectural Card
</liquid-glass-card>

<div data-lg="pill" data-lg-ri="1.75" data-lg-aberration="0.8">
  Declarative Pill
</div>
```

### React 18 / 19 Hooks & Ref Callbacks

Zero-dependency React helpers work out of the box without bundling React into the library:

```tsx
import * as React from 'react';
import { createLiquidGlassHooks, liquidGlassCardRef } from 'liquid-glass';

const { useLiquidGlassCard, useLiquidGlassSlider } =
  createLiquidGlassHooks(React);

// Option A: React 19 cleanup ref callback (no extra wrapper hook needed)
export function GlassCard({ children }: { children: React.ReactNode }) {
  return (
    <div ref={liquidGlassCardRef({ refractiveIndex: 1.9, maxTilt: 10 })}>
      {children}
    </div>
  );
}

// Option B: Stateful hooks for React 18 & 19
export function ControlDeck() {
  const { ref } = useLiquidGlassSlider({ value: 50, trackWidth: 300 });
  return <div ref={ref} />;
}
```

---

## Architecture deep dive

### Filter cache

`buildGlassFilterAsync` delegates to `sharedFilterBuilder` (an instance of `GlassFilterBuilder`), backed by the **48-entry ref-counted `OpticalMapCache`** (`src/core/LruCache.ts`). Heavy 1D/2D Snell displacement maps and specular highlights are baked once per canonical quantized signature (excluding CSS-only props like blur/saturation/tilt so sliders don't thrash cache entries):

- **Canonical key serialization** (`serializeOpticalMapKey`): explicit defaults, delimiter-safe field encoding, and dimension/ratio quantization scoped by shape and rendering tier (`ultra` / `eco`).
- **True LRU hit promotion & in-flight deduplication**: cache hits promote entries to most-recently-used, and concurrent identical requests share one bake promise.
- **Ref-counted blob URL safety**: active mounted surfaces hold leases; `URL.revokeObjectURL` only fires via `safeRevokeObjectUrl` once an evicted entry's ref-count reaches zero (non-`blob:` URLs are ignored). Every component's `destroy()` releases its lease via `releaseFilterResult`.

Because baking is async on first creation, components remain interactive immediately and upgrade visually once the filter promise resolves. A sequence/destruction guard prevents stale async callbacks from mutating destroyed or rebuilt elements.

### Spring internals

The `Spring` class is a minimal implementation of a critically-damped harmonic oscillator with variable stiffness and damping. It integrates with semi-implicit Euler (velocity updated before position), which is stable at typical game-loop time steps.

```ts
class Spring {
  update(dt: number): number {
    const force = (target - value) * stiffness;
    const damp  = velocity * damping;
    velocity += (force - damp) * dt;
    value    += velocity * dt;
    return value;
  }
}
```

`dt` is clamped to `1/30` (≈ 32ms) so that a tab in the background or a slow frame doesn't cause the spring to overshoot catastrophically on resume. The `isSettled()` check uses `0.001` as the threshold for both displacement and velocity. The rAF loop stops as soon as all springs on a surface have settled, consuming zero CPU when the UI is idle.

### Geometry calculations

The switch thumb position is derived from two precomputed constants that must be recalculated whenever dimensions change (e.g. on window resize):

```text
restScale = thumbHeight / thumbWidth

ro (restOffset) = ((1 - restScale) * thumbWidth) / 2
tr (thumbTravel) = trackWidth - trackHeight - (thumbWidth - thumbHeight) * restScale

tx = -ro + (trackHeight - thumbHeight * restScale) / 2 + xr * tr
```

This formula is ported verbatim from the original Pebble & Void demo.html. `xr` is the position spring value (0 = fully off, 1 = fully on). `sc` (the scale spring) is intentionally not mixed into `tx` — it only drives `transform:scale()`. Mixing scale into the position calculation would cause the thumb to drift left as it grows, which looks wrong.

### Clone-world fallback

On non-Chrome browsers, each glass thumb contains:

```text
.lg-switch-thumb (or .lg-slider-thumb)
  └─ .clone-layer                    ← overflow:hidden clips the filter output
       └─ .clone-inner               ← sized to match the parent scene
                                        filter: url(#filterId) applied here
```

Every frame, the `_loop` method computes the offset between the container's viewport position and the clone-inner's origin and applies it as a `translate()` transform. This keeps the clone perfectly registered with the actual background. The clone's background is resolved via `MathUtils.resolveBackdropBackground(container)`, which walks ancestor elements to capture the nearest visible gradient or wallpaper image.

---

## Playground Demo

**[Launch the Live Playground →](https://kennejunior.github.io/liquidglass/)** · **[Browse the Component Gallery →](https://kennejunior.github.io/liquidglass/?tab=gallery)**

Run `npm run dev` locally or jump straight to any interactive demo below on GitHub Pages. Append `&backdrop=light` (or `&backdrop=dark`) to open any demo on a light or dark stage. *(Deploys automatically from `main` via `.github/workflows/pages.yml` once **Settings → Pages → Source: GitHub Actions** is enabled.)*

### Visual Showcase (Dark & Light)

| Dark / Studio Stage | Light Gallery Stage |
| :---: | :---: |
| [![Component Gallery — Dark](docs/screenshots/gallery-dark.png)](https://kennejunior.github.io/liquidglass/?tab=gallery)<br>**[Component Gallery →](https://kennejunior.github.io/liquidglass/?tab=gallery)** | [![Component Gallery — Light](docs/screenshots/gallery-light.png)](https://kennejunior.github.io/liquidglass/?tab=gallery&backdrop=light)<br>**[Component Gallery (Light) →](https://kennejunior.github.io/liquidglass/?tab=gallery&backdrop=light)** |
| [![Control Center — Dark](docs/screenshots/controlcenter-dark.png)](https://kennejunior.github.io/liquidglass/?tab=controlcenter)<br>**[Control Center →](https://kennejunior.github.io/liquidglass/?tab=controlcenter)** | [![Control Center — Light](docs/screenshots/controlcenter-light.png)](https://kennejunior.github.io/liquidglass/?tab=controlcenter&backdrop=light)<br>**[Control Center (Light) →](https://kennejunior.github.io/liquidglass/?tab=controlcenter&backdrop=light)** |
| [![Menus Suite — Dark](docs/screenshots/menus-dark.png)](https://kennejunior.github.io/liquidglass/?tab=menus)<br>**[Menus 2×2 Suite →](https://kennejunior.github.io/liquidglass/?tab=menus)** | [![Menus Suite — Light](docs/screenshots/menus-light.png)](https://kennejunior.github.io/liquidglass/?tab=menus&backdrop=light)<br>**[Menus 2×2 Suite (Light) →](https://kennejunior.github.io/liquidglass/?tab=menus&backdrop=light)** |
| [![Refraction Compare — Dark](docs/screenshots/compare-dark.png)](https://kennejunior.github.io/liquidglass/?tab=compare)<br>**[Refraction Compare →](https://kennejunior.github.io/liquidglass/?tab=compare)** | [![Liquid Glass Slider — Light](docs/screenshots/slider-light.png)](https://kennejunior.github.io/liquidglass/?tab=slider&backdrop=light)<br>**[Slider (Light) →](https://kennejunior.github.io/liquidglass/?tab=slider&backdrop=light)** |
| [![Surface Lab — Dark](docs/screenshots/surface-dark.png)](https://kennejunior.github.io/liquidglass/?tab=surface)<br>**[Surface Lab →](https://kennejunior.github.io/liquidglass/?tab=surface)** | [![Expandable Card — Dark](docs/screenshots/expandable-dark.png)](https://kennejunior.github.io/liquidglass/?tab=expandable)<br>**[Expandable Card →](https://kennejunior.github.io/liquidglass/?tab=expandable)** |
| [![Stocks Watchlist — Dark](docs/screenshots/stocks-dark.png)](https://kennejunior.github.io/liquidglass/?tab=stocks)<br>**[Stocks Workspace →](https://kennejunior.github.io/liquidglass/?tab=stocks)** | [![Primitives — Dark](docs/screenshots/primitives-dark.png)](https://kennejunior.github.io/liquidglass/?tab=primitives)<br>**[Tabs, Tooltips & Sheet →](https://kennejunior.github.io/liquidglass/?tab=primitives)** |

### All Interactive Demos

| Demo | Live Link | What it shows |
| --- | --- | --- |
| **Gallery** | [Open](https://kennejunior.github.io/liquidglass/?tab=gallery) | Filterable visual overview of all 17 live demos with dark/light optical miniature previews. |
| **Surface** | [Open](https://kennejunior.github.io/liquidglass/?tab=surface) | Shape primitives (`initPill`, `initCircle`, `initCard`), Snell optics, frosted grain, hover glow, Voronoi shatter, preset compare, and **Alpha Mask (2D EDT)**. |
| **Primitives** | [Open](https://kennejunior.github.io/liquidglass/?tab=primitives) | Side-by-side optical showcase of spring tabs, directional tooltips, and draggable bottom sheet. |
| **Control Center** | [Open](https://kennejunior.github.io/liquidglass/?tab=controlcenter) | Live-wired display preview driven by glass sliders, switches, segmented control, EQ knob, split share, and slide-to-lock. |
| **Stocks** | [Open](https://kennejunior.github.io/liquidglass/?tab=stocks) | Glass-framed workspace with toolbar controls and interactive chart surface. |
| **Compare** | [Open](https://kennejunior.github.io/liquidglass/?tab=compare) | Split slider comparing CSS `backdrop-filter: blur()` against Snell optical refraction. |
| **Slider** | [Open](https://kennejunior.github.io/liquidglass/?tab=slider) | Track/thumb dimensions, ticks, floating value readout, and press-squish refraction. |
| **Switch** | [Open](https://kennejunior.github.io/liquidglass/?tab=switch) | Track/thumb geometry, RGBA color spring interpolation, labels, and icon presets. |
| **Segmented** | [Open](https://kennejunior.github.io/liquidglass/?tab=segmented) | Sliding pill tabs with mid-flight velocity stretch and label bending. |
| **Knob** | [Open](https://kennejunior.github.io/liquidglass/?tab=knob) | Rotary circular dome dial with radial ticks and unit readouts. |
| **Buttons** | [Open](https://kennejunior.github.io/liquidglass/?tab=button) | Glass button, mergeable split action, and slide-to-confirm control. |
| **Input** | [Open](https://kennejunior.github.io/liquidglass/?tab=input) | Refractive search pill with focus lift, shortcut hint, and quick-jump presets. |
| **Dock** | [Open](https://kennejunior.github.io/liquidglass/?tab=dock) | Magnifying dock with proximity wave falloff and magnetic lens snap. |
| **Menus** | [Open](https://kennejunior.github.io/liquidglass/?tab=menus) | 2×2 suite covering Context, Select, Drop Down, and Popover morphing glass menus. |
| **Expandable** | [Open](https://kennejunior.github.io/liquidglass/?tab=expandable) | Spring-expanding glass card showcase. |
| **Navbar & Bar** | [Open](https://kennejunior.github.io/liquidglass/?tab=chrome) | Scroll-reactive sticky navbar and floating glass toolbar. |
| **Toast** | [Open](https://kennejunior.github.io/liquidglass/?tab=toast) | Stacking refractive notification manager with semantic tones and hover pause. |
| **Modal** | [Open](https://kennejunior.github.io/liquidglass/?tab=modal) | Scrimmed dialog sheet with size presets and Escape/backdrop dismiss controls. |

All inspector controls are debounced (200–500ms) or applied in-place via `refreshLive()` / `updateOptions()` so continuous dragging stays locked at 60 FPS.

---

## Browser support

| Feature                           | Chrome | Firefox       | Safari                  | Edge   |
|-----------------------------------|--------|---------------|-------------------------|--------|
| Glass refraction (SVG filter)     | ✅ Full | ✅ Full        | ✅ Full                  | ✅ Full |
| `backdrop-filter: url()` path     | ✅ Yes  | ❌ Clone-world | ❌ Clone-world           | ✅ Yes  |
| Spring physics loop               | ✅      | ✅             | ✅                       | ✅      |
| Mobile tilt (`deviceorientation`) | ✅      | ✅             | ✅ (requires permission) | ✅      |
| Chromatic aberration              | ✅ Full | ✅ Full        | ✅ Full                  | ✅ Full |

The clone-world fallback produces visually identical output to the `backdrop-filter` path on static backgrounds. On animated backgrounds (video, canvas, CSS animations), the clone may lag or mirror the initial background read rather than real-time compositing.

---

## Design constraints and known limits

**One filter node per element, shared map cache.** Each glass surface owns a lightweight `<svg>` filter node so its springs can animate independently, while identical dimensions and optics share the same baked PNG displacement and specular maps. If you resize a surface element dynamically, `ResizeObserver` triggers a rebuild automatically, or you can call `surface.rebuild()` / `surface.updateOptions()`.

**Background must be visible behind the element.** The glass refraction bends the backdrop content. If the element has a fully opaque `background-color`, there is nothing to refract and the effect is invisible. The recommended base style is `background: rgba(255,255,255,0.03)`–`0.08`.

**`overflow:hidden` on the container prevents the orb.** The pointer-follow orb is positioned fixed to the body. If your page clips fixed-position children (e.g. via `transform` on a parent), the orb will not be visible. Disable it with `enableOrb: false` in that case.

**High `refractiveIndex` values roll off near total internal reflection.** At high refractive indices (`n > ~2.0`), rays near the steepest rim angle hit the total-internal-reflection condition (`k → 0`) and fade smoothly via a Fresnel roll-off to avoid harsh banding.

**Managing cache and instance lifecycles.** Cached optical maps stay in `sharedFilterBuilder` until cleared. In long-running SPAs that create many uniquely sized glass elements, call `LiquidGlass.clearFilterCache()` to revoke object URLs and release memory. Call `LiquidGlass.destroy(selector?)` to tear down surfaces, remove their `<svg>` filters, and unregister them cleanly from `LiquidGlass.instances`.
