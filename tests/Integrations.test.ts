import test from "node:test";
import assert from "node:assert/strict";
import { parseSurfaceAttributes } from "../src/integrations/attributes.ts";
import {
  createLiquidGlassHooksWithRuntime,
  createSurfaceCleanupRef,
  type LiquidGlassRuntimeAdapter,
  type ReactHooksApi,
} from "../src/integrations/reactCore.ts";

function makeMockElement(attrs: Record<string, string>): Element {
  return {
    hasAttribute: (name: string) => Object.prototype.hasOwnProperty.call(attrs, name),
    getAttribute: (name: string) => (Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null),
  } as unknown as Element;
}

test("parseSurfaceAttributes parses kebab-case custom element attrs and data-lg-* overrides", () => {
  const host = makeMockElement({
    shape: "card",
    "refractive-index": "2.15",
    "glass-thickness": "140",
    "bezel-width": "32",
    "refraction-scale": "1.9",
    "specular-alpha": "0.88",
    aberration: "1.1",
    "max-tilt": "12",
    "tilt-damping": "30",
    "magnetic-pull": "8",
    blur: "6",
    saturation: "1.75",
    brightness: "0.9",
    grain: "0.25",
  });

  const opts = parseSurfaceAttributes(host);
  assert.equal(opts.shape, "card");
  assert.equal(opts.refractiveIndex, 2.15);
  assert.equal(opts.glassThickness, 140);
  assert.equal(opts.bezelWidth, 32);
  assert.equal(opts.refractionScale, 1.9);
  assert.equal(opts.specularAlpha, 0.88);
  assert.equal(opts.aberration, 1.1);
  assert.equal(opts.maxTilt, 12);
  assert.equal(opts.tiltDamping, 30);
  assert.equal(opts.magneticPull, 8);
  assert.deepEqual(opts.backdrop, {
    blur: 6,
    saturation: 1.75,
    brightness: 0.9,
    grain: 0.25,
  });

  // Auto-hydration data-lg attribute shorthand
  const div = makeMockElement({
    "data-lg": "pill",
    "data-lg-ri": "1.72",
  });
  const divOpts = parseSurfaceAttributes(div);
  assert.equal(divOpts.shape, "pill");
  assert.equal(divOpts.refractiveIndex, 1.72);
  assert.equal(divOpts.backdrop, undefined);
});

test("React integration factory exposes typed hooks and SSR-safe null ref callbacks", () => {
  const mockReact: ReactHooksApi = {
    useRef<T>(initialValue: T) {
      return { current: initialValue };
    },
    useEffect() {},
    useState<S>(initialState: S | (() => S)) {
      const val = typeof initialState === "function" ? (initialState as () => S)() : initialState;
      return [val, () => {}];
    },
  };

  let destroyCalls = 0;
  const mockRuntime = {
    instances: new Map(),
    destroy: () => {
      destroyCalls++;
    },
  } as unknown as LiquidGlassRuntimeAdapter;

  const hooks = createLiquidGlassHooksWithRuntime(mockReact, mockRuntime);
  assert.equal(typeof hooks.useLiquidGlass, "function");
  assert.equal(typeof hooks.useLiquidGlassCard, "function");
  assert.equal(typeof hooks.useLiquidGlassPill, "function");
  assert.equal(typeof hooks.useLiquidGlassCircle, "function");
  assert.equal(typeof hooks.useLiquidGlassSlider, "function");
  assert.equal(typeof hooks.useLiquidGlassSwitch, "function");
  assert.equal(typeof hooks.useLiquidGlassSegmented, "function");
  assert.equal(typeof hooks.useLiquidGlassDock, "function");
  assert.equal(typeof hooks.useLiquidGlassMenu, "function");
  assert.equal(typeof hooks.useLiquidGlassInput, "function");
  assert.equal(typeof hooks.useLiquidGlassKnob, "function");
  assert.equal(typeof hooks.useLiquidGlassButton, "function");
  assert.equal(typeof hooks.useLiquidGlassSplitAction, "function");
  assert.equal(typeof hooks.useLiquidGlassSlideConfirm, "function");
  assert.equal(typeof hooks.useLiquidGlassSelectMenu, "function");
  assert.equal(typeof hooks.useLiquidGlassDropdownMenu, "function");
  assert.equal(typeof hooks.useLiquidGlassPopoverMenu, "function");
  assert.equal(typeof hooks.useLiquidGlassExpandableCard, "function");
  assert.equal(typeof hooks.useLiquidGlassToast, "function");
  assert.equal(typeof hooks.useLiquidGlassModal, "function");
  assert.equal(typeof hooks.useLiquidGlassMetaballs, "function");
  assert.equal(typeof hooks.useLiquidGlassNavbar, "function");
  assert.equal(typeof hooks.useLiquidGlassToolbar, "function");
  assert.equal(typeof hooks.useLiquidGlassBottomSheet, "function");
  assert.equal(typeof hooks.useLiquidGlassTooltip, "function");
  assert.equal(typeof hooks.useLiquidGlassTabs, "function");

  const hookResult = hooks.useLiquidGlassCard({ refractiveIndex: 1.8 });
  assert.deepEqual(hookResult.ref, { current: null });
  assert.equal(hookResult.surface, null);

  // React 19 cleanup callbacks return safe no-op cleanup when passed null
  const cleanupNull = createSurfaceCleanupRef(mockRuntime, () => {}, {})(null);
  assert.equal(typeof cleanupNull, "function");
  cleanupNull();
  assert.equal(destroyCalls, 0);

  // And invoke destroy once when passed an element and cleaned up
  let inited = false;
  const fakeEl = {} as HTMLElement;
  const cleanupEl = createSurfaceCleanupRef(
    mockRuntime,
    () => {
      inited = true;
    },
    {}
  )(fakeEl);
  assert.equal(inited, true);
  cleanupEl();
  assert.equal(destroyCalls, 1);
});

test("package entry re-exports all 26 React 19 cleanup refs and Web Components", async () => {
  const { readFile } = await import("node:fs/promises");
  const indexSource = await readFile(new URL("../src/index.ts", import.meta.url), "utf8");
  const reactSource = await readFile(new URL("../src/integrations/react.ts", import.meta.url), "utf8");
  const elementsSource = await readFile(new URL("../src/integrations/elements.ts", import.meta.url), "utf8");

  const expectedRefs = [
    "liquidGlassRef",
    "liquidGlassCardRef",
    "liquidGlassPillRef",
    "liquidGlassCircleRef",
    "liquidGlassSliderRef",
    "liquidGlassSwitchRef",
    "liquidGlassSegmentedRef",
    "liquidGlassDockRef",
    "liquidGlassMenuRef",
    "liquidGlassInputRef",
    "liquidGlassKnobRef",
    "liquidGlassButtonRef",
    "liquidGlassToastRef",
    "liquidGlassModalRef",
    "liquidGlassSplitActionRef",
    "liquidGlassSlideConfirmRef",
    "liquidGlassSelectMenuRef",
    "liquidGlassDropdownMenuRef",
    "liquidGlassPopoverMenuRef",
    "liquidGlassExpandableCardRef",
    "liquidGlassMetaballsRef",
    "liquidGlassNavbarRef",
    "liquidGlassToolbarRef",
    "liquidGlassBottomSheetRef",
    "liquidGlassTooltipRef",
    "liquidGlassTabsRef",
  ];
  for (const name of expectedRefs) {
    assert.match(reactSource, new RegExp(`export function ${name}\\b`), `react.ts missing ${name}`);
    assert.match(indexSource, new RegExp(`\\b${name}\\b`), `index.ts missing re-export ${name}`);
  }

  const expectedElements: Array<[string, string]> = [
    ["liquid-glass", "LiquidGlassHostElement"],
    ["liquid-glass-card", "LiquidGlassCardElement"],
    ["liquid-glass-pill", "LiquidGlassPillElement"],
    ["liquid-glass-circle", "LiquidGlassCircleElement"],
    ["liquid-glass-slider", "LiquidGlassSliderElement"],
    ["liquid-glass-switch", "LiquidGlassSwitchElement"],
    ["liquid-glass-segmented", "LiquidGlassSegmentedElement"],
    ["liquid-glass-dock", "LiquidGlassDockElement"],
    ["liquid-glass-menu", "LiquidGlassMenuElement"],
    ["liquid-glass-input", "LiquidGlassInputElement"],
    ["liquid-glass-knob", "LiquidGlassKnobElement"],
    ["liquid-glass-button", "LiquidGlassButtonElement"],
    ["liquid-glass-toast", "LiquidGlassToastElement"],
    ["liquid-glass-modal", "LiquidGlassModalElement"],
    ["liquid-glass-split-action", "LiquidGlassSplitActionElement"],
    ["liquid-glass-slide-confirm", "LiquidGlassSlideConfirmElement"],
    ["liquid-glass-select-menu", "LiquidGlassSelectMenuElement"],
    ["liquid-glass-dropdown-menu", "LiquidGlassDropdownMenuElement"],
    ["liquid-glass-popover-menu", "LiquidGlassPopoverMenuElement"],
    ["liquid-glass-expandable-card", "LiquidGlassExpandableCardElement"],
    ["liquid-glass-metaballs", "LiquidGlassMetaballsElement"],
    ["liquid-glass-navbar", "LiquidGlassNavbarElement"],
    ["liquid-glass-toolbar", "LiquidGlassToolbarElement"],
    ["liquid-glass-bottom-sheet", "LiquidGlassBottomSheetElement"],
    ["liquid-glass-tooltip", "LiquidGlassTooltipElement"],
    ["liquid-glass-tabs", "LiquidGlassTabsElement"],
  ];
  for (const [tag, className] of expectedElements) {
    assert.match(elementsSource, new RegExp(`export class ${className}\\b`), `elements.ts missing ${className}`);
    assert.match(elementsSource, new RegExp(`"${tag}"`), `elements.ts missing registry tag ${tag}`);
    assert.match(indexSource, new RegExp(`\\b${className}\\b`), `index.ts missing re-export ${className}`);
  }
});

test("liquidGlassTailwindPlugin registers base vars, components, utilities, and stylesheet matches", async () => {
  const { readFile } = await import("node:fs/promises");
  const {
    liquidGlassTailwindPlugin,
    LIQUID_GLASS_CSS_CLASSES,
  } = await import("../src/integrations/tailwind.ts");

  const registeredBase: Record<string, Record<string, string>> = {};
  const registeredComponents: Record<string, Record<string, string>> = {};
  const registeredUtilities: Record<string, Record<string, string>> = {};

  liquidGlassTailwindPlugin({
    addBase: (styles) => Object.assign(registeredBase, styles),
    addComponents: (styles) => Object.assign(registeredComponents, styles),
    addUtilities: (styles) => Object.assign(registeredUtilities, styles),
  });

  assert.ok(registeredBase[":root"]?.["--lg-refractive-index"]);
  for (const cls of [".lg-glass", ".lg-card", ".lg-pill", ".lg-circle", ".lg-btn", ".lg-input"]) {
    assert.ok(registeredComponents[cls], `Missing Tailwind component ${cls}`);
  }
  for (const cls of [".lg-frost", ".lg-crystal", ".lg-dark", ".lg-light", ".lg-prism", ".lg-eco", ".lg-interactive"]) {
    assert.ok(registeredUtilities[cls], `Missing Tailwind utility ${cls}`);
  }

  const cssSource = await readFile(new URL("../src/styles/liquid-glass.css", import.meta.url), "utf8");
  for (const cls of LIQUID_GLASS_CSS_CLASSES) {
    assert.ok(cssSource.includes(cls), `liquid-glass.css missing ${cls}`);
  }
  assert.ok(cssSource.includes(".lg-navbar-shell"), "liquid-glass.css missing .lg-navbar-shell");
  assert.ok(cssSource.includes(".lg-toolbar-shell"), "liquid-glass.css missing .lg-toolbar-shell");
  assert.ok(cssSource.includes(".lg-tabs-shell"), "liquid-glass.css missing .lg-tabs-shell");
  assert.ok(cssSource.includes(".lg-tooltip-shell"), "liquid-glass.css missing .lg-tooltip-shell");
  assert.ok(cssSource.includes(".lg-sheet-shell"), "liquid-glass.css missing .lg-sheet-shell");
  assert.ok(cssSource.includes('[data-lg-theme="light"]'), "liquid-glass.css missing light theme selector");
  assert.ok(cssSource.includes('[data-lg-theme="auto"]'), "liquid-glass.css missing auto theme selector");
  assert.ok(cssSource.includes("@supports not (backdrop-filter: url("), "liquid-glass.css missing Safari/Firefox fallback query");
  assert.ok(cssSource.includes("prefers-reduced-transparency"), "liquid-glass.css missing reduced transparency support");
  assert.ok(cssSource.includes("safe-area-inset-bottom"), "liquid-glass.css missing safe-area inset");
  assert.ok(cssSource.includes("touch-action: manipulation"), "liquid-glass.css missing touch-action polish");
});

test("Tailwind v4 stylesheet defines @theme tokens and utilities matching live recipes", async () => {
  const { readFile } = await import("node:fs/promises");
  const {
    LIQUID_GLASS_RECIPES,
    buildTailwindV4RecipeCode,
  } = await import("../src/integrations/tailwind.ts");

  const tw4 = await readFile(new URL("../src/styles/tailwind-v4.css", import.meta.url), "utf8");
  for (const directive of [
    "@custom-variant dark",
    "@theme",
    "@utility lg-surface",
    "@utility lg-refraction-soft",
    "@utility lg-refraction-crystal",
    "@utility lg-caustic-glow",
    "@utility lg-rim-prism",
    "@utility lg-navbar-shell",
    "@utility lg-toolbar-shell",
    "@utility lg-tabs-shell",
    "@utility lg-tooltip-shell",
    "@utility lg-sheet-shell",
    "@utility lg-theme-light",
    "@utility lg-theme-dark",
  ]) {
    assert.ok(tw4.includes(directive), `tailwind-v4.css missing ${directive}`);
  }

  assert.ok(LIQUID_GLASS_RECIPES.length >= 5);
  const code = buildTailwindV4RecipeCode("sticky-navbar", {
    refractiveIndex: 1.72,
    caustics: 0.9,
    accentColor: "#38bdf8",
  });
  assert.ok(code.includes("@kennejunior/liquidglass/tailwind-v4.css"));
  assert.ok(code.includes("--lg-refractive-index: 1.72;"));
  assert.ok(code.includes("--lg-caustics: 0.9;"));
  assert.ok(code.includes("lg-navbar-shell"));
});


