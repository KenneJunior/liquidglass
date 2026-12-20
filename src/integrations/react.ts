/**
 * Zero-dependency React 18 / React 19 integration layer for Liquid Glass.
 *
 * Provides:
 * 1. Direct React 19 ref-cleanup callbacks (`liquidGlassRef`, `liquidGlassCardRef`, etc.)
 *    that require zero imports (`<div ref={liquidGlassCardRef({ refractiveIndex: 1.8 })} />`).
 * 2. A strongly-typed `createLiquidGlassHooks(React)` factory that binds native React
 *    `useRef`, `useEffect`, and `useState` without coupling bundle dependencies to React.
 */

import type {
  ButtonOptions,
  CardOptions,
  CircleOptions,
  DropdownMenuOptions,
  ExpandableCardOptions,
  KnobOptions,
  LiquidGlassOptions,
  MetaballClusterOptions,
  PillOptions,
  PopoverMenuOptions,
  SelectMenuOptions,
  SlideConfirmOptions,
  SliderOptions,
  SplitActionOptions,
} from "../types/Types.ts";
import { LiquidGlass } from "../api/api.ts";
import {
  createLiquidGlassHooksWithRuntime,
  createSurfaceCleanupRef,
  type LiquidGlassRuntimeAdapter,
  type ReactCleanupRefCallback,
  type ReactHooksApi,
} from "./reactCore.ts";

export type { ReactHooksApi, ReactCleanupRefCallback, LiquidGlassRuntimeAdapter };
export { createLiquidGlassHooksWithRuntime, createSurfaceCleanupRef };

/** React 19 ref callback for auto-detected LiquidGlass surfaces */
export function liquidGlassRef<T extends HTMLElement = HTMLDivElement>(
  options: LiquidGlassOptions = {}
): ReactCleanupRefCallback<T> {
  return createSurfaceCleanupRef(LiquidGlass, (el, o) => LiquidGlass.init(el, o), options);
}

/** React 19 ref callback for architectural LiquidGlassCard surfaces */
export function liquidGlassCardRef<T extends HTMLElement = HTMLDivElement>(
  options: CardOptions = {}
): ReactCleanupRefCallback<T> {
  return createSurfaceCleanupRef(
    LiquidGlass,
    (el, o) => LiquidGlass.initCard(el, o),
    options
  );
}

/** React 19 ref callback for LiquidGlassPill capsules */
export function liquidGlassPillRef<T extends HTMLElement = HTMLDivElement>(
  options: PillOptions = {}
): ReactCleanupRefCallback<T> {
  return createSurfaceCleanupRef(
    LiquidGlass,
    (el, o) => LiquidGlass.initPill(el, o),
    options
  );
}

/** React 19 ref callback for LiquidGlassCircle spherical dome lenses */
export function liquidGlassCircleRef<T extends HTMLElement = HTMLDivElement>(
  options: CircleOptions = {}
): ReactCleanupRefCallback<T> {
  return createSurfaceCleanupRef(
    LiquidGlass,
    (el, o) => LiquidGlass.initCircle(el, o),
    options
  );
}

/** React 19 ref callback mounting a LiquidGlassSlider into the host node */
export function liquidGlassSliderRef<T extends HTMLElement = HTMLDivElement>(
  options: SliderOptions = {}
): ReactCleanupRefCallback<T> {
  return (el: T | null) => {
    if (!el) return () => {};
    const inst = LiquidGlass.createSlider(el, options);
    return () => inst.destroy();
  };
}

/** React 19 ref callback mounting a LiquidGlassButton into the host node */
export function liquidGlassButtonRef<T extends HTMLElement = HTMLDivElement>(
  options: ButtonOptions = {}
): ReactCleanupRefCallback<T> {
  return (el: T | null) => {
    if (!el) return () => {};
    const inst = LiquidGlass.createButton(el, options);
    return () => inst.destroy();
  };
}

/** React 19 ref callback mounting a LiquidGlassKnob into the host node */
export function liquidGlassKnobRef<T extends HTMLElement = HTMLDivElement>(
  options: KnobOptions = {}
): ReactCleanupRefCallback<T> {
  return (el: T | null) => {
    if (!el) return () => {};
    const inst = LiquidGlass.createKnob(el, options);
    return () => inst.destroy();
  };
}

/** React 19 ref callback mounting a LiquidGlassSplitAction into the host node */
export function liquidGlassSplitActionRef<T extends HTMLElement = HTMLDivElement>(
  options: SplitActionOptions = {}
): ReactCleanupRefCallback<T> {
  return (el: T | null) => {
    if (!el) return () => {};
    const inst = LiquidGlass.createSplitAction(el, options);
    return () => inst.destroy();
  };
}

/** React 19 ref callback mounting a LiquidGlassSlideConfirm into the host node */
export function liquidGlassSlideConfirmRef<T extends HTMLElement = HTMLDivElement>(
  options: SlideConfirmOptions = {}
): ReactCleanupRefCallback<T> {
  return (el: T | null) => {
    if (!el) return () => {};
    const inst = LiquidGlass.createSlideConfirm(el, options);
    return () => inst.destroy();
  };
}

/** React 19 ref callback mounting a LiquidGlassSelectMenu into the host node */
export function liquidGlassSelectMenuRef<T extends HTMLElement = HTMLDivElement>(
  options: SelectMenuOptions
): ReactCleanupRefCallback<T> {
  return (el: T | null) => {
    if (!el) return () => {};
    const inst = LiquidGlass.createSelectMenu(el, options);
    return () => inst.destroy();
  };
}

/** React 19 ref callback mounting a LiquidGlassDropdownMenu into the host node */
export function liquidGlassDropdownMenuRef<T extends HTMLElement = HTMLDivElement>(
  options: DropdownMenuOptions
): ReactCleanupRefCallback<T> {
  return (el: T | null) => {
    if (!el) return () => {};
    const inst = LiquidGlass.createDropdownMenu(el, options);
    return () => inst.destroy();
  };
}

/** React 19 ref callback mounting a LiquidGlassPopoverMenu into the host node */
export function liquidGlassPopoverMenuRef<T extends HTMLElement = HTMLDivElement>(
  options: PopoverMenuOptions = {}
): ReactCleanupRefCallback<T> {
  return (el: T | null) => {
    if (!el) return () => {};
    const inst = LiquidGlass.createPopoverMenu(el, options);
    return () => inst.destroy();
  };
}

/** React 19 ref callback mounting a LiquidGlassExpandableCard into the host node */
export function liquidGlassExpandableCardRef<T extends HTMLElement = HTMLDivElement>(
  options: ExpandableCardOptions = {}
): ReactCleanupRefCallback<T> {
  return (el: T | null) => {
    if (!el) return () => {};
    const inst = LiquidGlass.createExpandableCard(el, options);
    return () => inst.destroy();
  };
}

/** React 19 ref callback mounting a LiquidGlassMetaballCluster into the host node */
export function liquidGlassMetaballsRef<T extends HTMLElement = HTMLDivElement>(
  options: MetaballClusterOptions = {}
): ReactCleanupRefCallback<T> {
  return (el: T | null) => {
    if (!el) return () => {};
    const inst = LiquidGlass.createMetaballCluster(el, options);
    return () => inst.destroy();
  };
}

/**
 * Create a full suite of typed React hooks (`useLiquidGlass`, `useLiquidGlassCard`,
 * `useLiquidGlassSlider`, `useLiquidGlassMetaballs`, etc.)
 * bound to your app's React runtime.
 */
export function createLiquidGlassHooks(react: ReactHooksApi) {
  return createLiquidGlassHooksWithRuntime(react, LiquidGlass);
}
