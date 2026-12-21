# Liquid Glass — Framework Integration Guides

## 1. Vite / Vanilla TypeScript

```ts
import '@kennejunior/liquidglass/styles.css';
import { LiquidGlass } from '@kennejunior/liquidglass';

LiquidGlass.initCard('.glass-card', {
  refractiveIndex: 1.65,
  glassThickness: 110,
  bezelWidth: 26,
  refractionScale: 1.4,
  aberration: 0.35,
  backdrop: { blur: 6, saturation: 1.4, brightness: 1.0 },
});
```

## 2. React 18 / React 19 (Zero Dependency)

```tsx
import * as React from 'react';
import '@kennejunior/liquidglass/styles.css';
import {
  liquidGlassCardRef,
  liquidGlassButtonRef,
  createLiquidGlassHooks,
} from '@kennejunior/liquidglass/react';

// React 19 direct ref-cleanup callbacks:
export function HeroCard() {
  return (
    <div ref={liquidGlassCardRef({ refractiveIndex: 1.7, aberration: 0.3 })}>
      <h2>Refractive Surface</h2>
      <button ref={liquidGlassButtonRef({ variant: 'primary', label: 'Apply' })} />
    </div>
  );
}

// React 18/19 hooks factory:
export const { useLiquidGlassSlider, useLiquidGlassTabs } =
  createLiquidGlassHooks(React);
```

## 3. Web Components & Auto-Hydration

```html
<link rel="stylesheet" href="node_modules/@kennejunior/liquidglass/dist/liquid-glass.css" />
<script type="module">
  import { defineLiquidGlassElements, enableAutoHydration } from '@kennejunior/liquidglass/elements';
  defineLiquidGlassElements();
  enableAutoHydration(); // Hydrates any element with [data-lg]
</script>

<liquid-glass-card refractive-index="1.7" blur="8" class="lg-light">
  Declarative refractive card
</liquid-glass-card>
```

## 4. Tailwind CSS v4 (CSS-First)

```css
@import "tailwindcss";
@import "@kennejunior/liquidglass/styles.css";
@import "@kennejunior/liquidglass/tailwind-v4.css";
```

Use `.lg-glass`, `.lg-card`, `.lg-pill`, `.lg-btn`, `.lg-input`, `.lg-frost`, `.lg-crystal`, `.lg-light`, `.lg-dark`, `.lg-auto`, `.lg-prism`, and `.lg-refract-rim` immediately with zero runtime JavaScript.

## 5. Performance & Accessibility

- Use `LiquidGlass.setPerformanceMode('auto' | 'eco' | 'ultra')` to adapt between full three-channel dispersion (`ultra`) and lightweight single-pass refraction (`eco`).
- Respect OS `prefers-reduced-motion` and `prefers-reduced-transparency` automatically via the shipped stylesheets and runtime checks.
- On light backgrounds, apply `.lg-light` or `data-lg-theme="light"` so foreground text, borders, and rim highlights maintain accessible contrast.

## 6. Live Interactive Demos

Explore each component live on GitHub Pages before integrating (append `&backdrop=light` for light mode):

- **Showcases:** [Gallery](https://kennejunior.github.io/liquidglass/?tab=gallery) · [Surface](https://kennejunior.github.io/liquidglass/?tab=surface) · [Primitives](https://kennejunior.github.io/liquidglass/?tab=primitives) · [Control Center](https://kennejunior.github.io/liquidglass/?tab=controlcenter) · [Stocks](https://kennejunior.github.io/liquidglass/?tab=stocks) · [Compare](https://kennejunior.github.io/liquidglass/?tab=compare)
- **Controls:** [Slider](https://kennejunior.github.io/liquidglass/?tab=slider) · [Switch](https://kennejunior.github.io/liquidglass/?tab=switch) · [Segmented](https://kennejunior.github.io/liquidglass/?tab=segmented) · [Knob](https://kennejunior.github.io/liquidglass/?tab=knob) · [Buttons](https://kennejunior.github.io/liquidglass/?tab=button) · [Input](https://kennejunior.github.io/liquidglass/?tab=input)
- **Overlays & Chrome:** [Dock](https://kennejunior.github.io/liquidglass/?tab=dock) · [Menus](https://kennejunior.github.io/liquidglass/?tab=menus) · [Expandable](https://kennejunior.github.io/liquidglass/?tab=expandable) · [Navbar & Bar](https://kennejunior.github.io/liquidglass/?tab=chrome) · [Toast](https://kennejunior.github.io/liquidglass/?tab=toast) · [Modal](https://kennejunior.github.io/liquidglass/?tab=modal)

