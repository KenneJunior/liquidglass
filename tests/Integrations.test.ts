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
  assert.equal(typeof hooks.useLiquidGlassMetaballs, "function");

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

test("package entry re-exports React 19 cleanup refs for SplitAction, SlideConfirm, and menu suite", async () => {
  const { readFile } = await import("node:fs/promises");
  const indexSource = await readFile(new URL("../src/index.ts", import.meta.url), "utf8");
  const reactSource = await readFile(new URL("../src/integrations/react.ts", import.meta.url), "utf8");
  const expectedRefs = [
    "liquidGlassSplitActionRef",
    "liquidGlassSlideConfirmRef",
    "liquidGlassSelectMenuRef",
    "liquidGlassDropdownMenuRef",
    "liquidGlassPopoverMenuRef",
  ];
  for (const name of expectedRefs) {
    assert.match(reactSource, new RegExp(`export function ${name}\\b`), `react.ts missing ${name}`);
    assert.match(indexSource, new RegExp(`\\b${name}\\b`), `index.ts missing re-export ${name}`);
  }
});
