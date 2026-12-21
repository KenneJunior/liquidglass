import type {
  BottomSheetOptions,
  ButtonOptions,
  CardOptions,
  CircleOptions,
  DockOptions,
  DropdownMenuOptions,
  ExpandableCardOptions,
  InputOptions,
  KnobOptions,
  LiquidGlassOptions,
  MenuOptions,
  MetaballClusterOptions,
  ModalOptions,
  NavbarOptions,
  PillOptions,
  PopoverMenuOptions,
  SegmentedOptions,
  SelectMenuOptions,
  SlideConfirmOptions,
  SliderOptions,
  SplitActionOptions,
  SwitchOptions,
  TabsOptions,
  ToastOptions,
  ToolbarOptions,
  TooltipOptions,
} from "../types/Types.ts";
import type { LiquidGlassBottomSheet } from "../components/bottomSheet.ts";
import type { LiquidGlassButton } from "../components/button.ts";
import type { LiquidGlassDock } from "../components/dock.ts";
import type { LiquidGlassDropdownMenu } from "../components/dropdownMenu.ts";
import type { LiquidGlassExpandableCard } from "../components/expandableCard.ts";
import type { LiquidGlassInput } from "../components/input.ts";
import type { LiquidGlassKnob } from "../components/knob.ts";
import type { LiquidGlassMenu } from "../components/menu.ts";
import type { LiquidGlassModal } from "../components/modal.ts";
import type { LiquidGlassNavbar } from "../components/navbar.ts";
import type { LiquidGlassPopoverMenu } from "../components/popoverMenu.ts";
import type { LiquidGlassSegmented } from "../components/segmented.ts";
import type { LiquidGlassSelectMenu } from "../components/selectMenu.ts";
import type { LiquidGlassSlideConfirm } from "../components/slideConfirm.ts";
import type { LiquidGlassSlider } from "../components/slider.ts";
import type { LiquidGlassSplitAction } from "../components/splitAction.ts";
import type { LiquidGlassSurface } from "../components/surface.ts";
import type { LiquidGlassSwitch } from "../components/switch.ts";
import type { LiquidGlassTabs } from "../components/tabs.ts";
import type { LiquidGlassToast } from "../components/toast.ts";
import type { LiquidGlassToolbar } from "../components/toolbar.ts";
import type { LiquidGlassTooltip } from "../components/tooltip.ts";
import type { LiquidGlassMetaballCluster } from "../effects/MetaballCluster.ts";

/** Structural subset of React hooks API needed by createLiquidGlassHooks(React) */
export interface ReactHooksApi {
  useRef<T>(initialValue: T): { current: T };
  useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
  useState<S>(
    initialState: S | (() => S)
  ): [S, (next: S | ((prev: S) => S)) => void];
}

export type ReactCleanupRefCallback<T extends HTMLElement = HTMLElement> = (
  el: T | null
) => () => void;

export interface LiquidGlassRuntimeAdapter {
  instances: Map<HTMLElement, LiquidGlassSurface>;
  init(el: HTMLElement, options?: LiquidGlassOptions): void;
  initCard(el: HTMLElement, options?: CardOptions): void;
  initPill(el: HTMLElement, options?: PillOptions): void;
  initCircle(el: HTMLElement, options?: CircleOptions): void;
  destroy(el: HTMLElement): void;
  createSlider(el: HTMLElement, options?: SliderOptions): LiquidGlassSlider;
  createSwitch(el: HTMLElement, options: SwitchOptions): LiquidGlassSwitch;
  createSegmented(el: HTMLElement, options: SegmentedOptions): LiquidGlassSegmented;
  createDock(el: HTMLElement, options: DockOptions): LiquidGlassDock;
  createMenu(el: HTMLElement, options: MenuOptions): LiquidGlassMenu;
  createInput(el: HTMLElement, options?: InputOptions): LiquidGlassInput;
  createKnob(el: HTMLElement, options?: KnobOptions): LiquidGlassKnob;
  createButton(el: HTMLElement, options?: ButtonOptions): LiquidGlassButton;
  createSplitAction(
    el: HTMLElement,
    options?: SplitActionOptions
  ): LiquidGlassSplitAction;
  createSlideConfirm(
    el: HTMLElement,
    options?: SlideConfirmOptions
  ): LiquidGlassSlideConfirm;
  createSelectMenu(
    el: HTMLElement,
    options: SelectMenuOptions
  ): LiquidGlassSelectMenu;
  createDropdownMenu(
    el: HTMLElement,
    options: DropdownMenuOptions
  ): LiquidGlassDropdownMenu;
  createPopoverMenu(
    el: HTMLElement,
    options?: PopoverMenuOptions
  ): LiquidGlassPopoverMenu;
  createExpandableCard(
    el: HTMLElement,
    options?: ExpandableCardOptions
  ): LiquidGlassExpandableCard;
  createToast(el: HTMLElement, options?: ToastOptions): LiquidGlassToast;
  createModal(el: HTMLElement, options?: ModalOptions): LiquidGlassModal;
  createMetaballCluster(
    el: HTMLElement,
    options?: MetaballClusterOptions
  ): LiquidGlassMetaballCluster;
  createNavbar(el: HTMLElement, options?: NavbarOptions): LiquidGlassNavbar;
  createToolbar(el: HTMLElement, options: ToolbarOptions): LiquidGlassToolbar;
  createBottomSheet(
    el: HTMLElement,
    options?: BottomSheetOptions
  ): LiquidGlassBottomSheet;
  createTooltip(el: HTMLElement, options: TooltipOptions): LiquidGlassTooltip;
  createTabs(el: HTMLElement, options: TabsOptions): LiquidGlassTabs;
}

export function createSurfaceCleanupRef<
  TOpts extends LiquidGlassOptions,
  T extends HTMLElement
>(
  runtime: Pick<LiquidGlassRuntimeAdapter, "destroy">,
  initFn: (el: HTMLElement, opts: TOpts) => void,
  options: TOpts
): ReactCleanupRefCallback<T> {
  return (el: T | null) => {
    if (!el) return () => {};
    initFn(el, options);
    return () => {
      runtime.destroy(el);
    };
  };
}

export function createLiquidGlassHooksWithRuntime(
  react: ReactHooksApi,
  runtime: LiquidGlassRuntimeAdapter
) {
  function useSurfaceHook<T extends HTMLElement, TOpts extends LiquidGlassOptions>(
    initFn: (el: HTMLElement, opts: TOpts) => void,
    options: TOpts,
    deps: readonly unknown[] = []
  ) {
    const ref = react.useRef<T | null>(null);
    const [surface, setSurface] = react.useState<LiquidGlassSurface | null>(null);
    const latestOpts = react.useRef(options);
    latestOpts.current = options;

    react.useEffect(() => {
      const el = ref.current;
      if (!el) return;
      initFn(el, latestOpts.current);
      setSurface(runtime.instances.get(el) ?? null);
      return () => {
        runtime.destroy(el);
        setSurface(null);
      };
    }, []);

    react.useEffect(() => {
      const el = ref.current;
      if (!el) return;
      runtime.instances.get(el)?.updateOptions(options);
    }, deps);

    return { ref, surface };
  }

  function useWidgetHook<
    TInstance extends { destroy(): void; updateOptions?(opts: TOpts): void },
    TOpts,
    T extends HTMLElement = HTMLDivElement
  >(
    factory: (el: HTMLElement, opts: TOpts) => TInstance,
    options: TOpts,
    deps: readonly unknown[] = []
  ) {
    const ref = react.useRef<T | null>(null);
    const [instance, setInstance] = react.useState<TInstance | null>(null);
    const latestOpts = react.useRef(options);
    latestOpts.current = options;

    react.useEffect(() => {
      const el = ref.current;
      if (!el) return;
      const created = factory(el, latestOpts.current);
      setInstance(created);
      return () => {
        created.destroy();
        setInstance(null);
      };
    }, []);

    react.useEffect(() => {
      if (instance && typeof instance.updateOptions === "function") {
        instance.updateOptions(options);
      }
    }, deps);

    return { ref, instance };
  }

  return {
    useLiquidGlass: <T extends HTMLElement = HTMLDivElement>(
      options: LiquidGlassOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useSurfaceHook<T, LiquidGlassOptions>(
        (el, o) => runtime.init(el, o),
        options,
        deps
      ),

    useLiquidGlassCard: <T extends HTMLElement = HTMLDivElement>(
      options: CardOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useSurfaceHook<T, CardOptions>(
        (el, o) => runtime.initCard(el, o),
        options,
        deps
      ),

    useLiquidGlassPill: <T extends HTMLElement = HTMLDivElement>(
      options: PillOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useSurfaceHook<T, PillOptions>(
        (el, o) => runtime.initPill(el, o),
        options,
        deps
      ),

    useLiquidGlassCircle: <T extends HTMLElement = HTMLDivElement>(
      options: CircleOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useSurfaceHook<T, CircleOptions>(
        (el, o) => runtime.initCircle(el, o),
        options,
        deps
      ),

    useLiquidGlassSlider: <T extends HTMLElement = HTMLDivElement>(
      options: SliderOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassSlider, SliderOptions, T>(
        (el, o) => runtime.createSlider(el, o),
        options,
        deps
      ),

    useLiquidGlassSwitch: <T extends HTMLElement = HTMLDivElement>(
      options: SwitchOptions,
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassSwitch, SwitchOptions, T>(
        (el, o) => runtime.createSwitch(el, o),
        options,
        deps
      ),

    useLiquidGlassSegmented: <T extends HTMLElement = HTMLDivElement>(
      options: SegmentedOptions,
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassSegmented, SegmentedOptions, T>(
        (el, o) => runtime.createSegmented(el, o),
        options,
        deps
      ),

    useLiquidGlassDock: <T extends HTMLElement = HTMLDivElement>(
      options: DockOptions,
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassDock, DockOptions, T>(
        (el, o) => runtime.createDock(el, o),
        options,
        deps
      ),

    useLiquidGlassMenu: <T extends HTMLElement = HTMLDivElement>(
      options: MenuOptions,
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassMenu, MenuOptions, T>(
        (el, o) => runtime.createMenu(el, o),
        options,
        deps
      ),

    useLiquidGlassInput: <T extends HTMLElement = HTMLDivElement>(
      options: InputOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassInput, InputOptions, T>(
        (el, o) => runtime.createInput(el, o),
        options,
        deps
      ),

    useLiquidGlassKnob: <T extends HTMLElement = HTMLDivElement>(
      options: KnobOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassKnob, KnobOptions, T>(
        (el, o) => runtime.createKnob(el, o),
        options,
        deps
      ),

    useLiquidGlassButton: <T extends HTMLElement = HTMLDivElement>(
      options: ButtonOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassButton, ButtonOptions, T>(
        (el, o) => runtime.createButton(el, o),
        options,
        deps
      ),

    useLiquidGlassSplitAction: <T extends HTMLElement = HTMLDivElement>(
      options: SplitActionOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassSplitAction, SplitActionOptions, T>(
        (el, o) => runtime.createSplitAction(el, o),
        options,
        deps
      ),

    useLiquidGlassSlideConfirm: <T extends HTMLElement = HTMLDivElement>(
      options: SlideConfirmOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassSlideConfirm, SlideConfirmOptions, T>(
        (el, o) => runtime.createSlideConfirm(el, o),
        options,
        deps
      ),

    useLiquidGlassSelectMenu: <T extends HTMLElement = HTMLDivElement>(
      options: SelectMenuOptions,
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassSelectMenu, SelectMenuOptions, T>(
        (el, o) => runtime.createSelectMenu(el, o),
        options,
        deps
      ),

    useLiquidGlassDropdownMenu: <T extends HTMLElement = HTMLDivElement>(
      options: DropdownMenuOptions,
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassDropdownMenu, DropdownMenuOptions, T>(
        (el, o) => runtime.createDropdownMenu(el, o),
        options,
        deps
      ),

    useLiquidGlassPopoverMenu: <T extends HTMLElement = HTMLDivElement>(
      options: PopoverMenuOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassPopoverMenu, PopoverMenuOptions, T>(
        (el, o) => runtime.createPopoverMenu(el, o),
        options,
        deps
      ),

    useLiquidGlassExpandableCard: <T extends HTMLElement = HTMLDivElement>(
      options: ExpandableCardOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassExpandableCard, ExpandableCardOptions, T>(
        (el, o) => runtime.createExpandableCard(el, o),
        options,
        deps
      ),

    useLiquidGlassToast: <T extends HTMLElement = HTMLDivElement>(
      options: ToastOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassToast, ToastOptions, T>(
        (el, o) => runtime.createToast(el, o),
        options,
        deps
      ),

    useLiquidGlassModal: <T extends HTMLElement = HTMLDivElement>(
      options: ModalOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassModal, ModalOptions, T>(
        (el, o) => runtime.createModal(el, o),
        options,
        deps
      ),

    useLiquidGlassMetaballs: <T extends HTMLElement = HTMLDivElement>(
      options: MetaballClusterOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassMetaballCluster, MetaballClusterOptions, T>(
        (el, o) => runtime.createMetaballCluster(el, o),
        options,
        deps
      ),

    useLiquidGlassNavbar: <T extends HTMLElement = HTMLDivElement>(
      options: NavbarOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassNavbar, NavbarOptions, T>(
        (el, o) => runtime.createNavbar(el, o),
        options,
        deps
      ),

    useLiquidGlassToolbar: <T extends HTMLElement = HTMLDivElement>(
      options: ToolbarOptions,
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassToolbar, ToolbarOptions, T>(
        (el, o) => runtime.createToolbar(el, o),
        options,
        deps
      ),

    useLiquidGlassBottomSheet: <T extends HTMLElement = HTMLDivElement>(
      options: BottomSheetOptions = {},
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassBottomSheet, BottomSheetOptions, T>(
        (el, o) => runtime.createBottomSheet(el, o),
        options,
        deps
      ),

    useLiquidGlassTooltip: <T extends HTMLElement = HTMLDivElement>(
      options: TooltipOptions,
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassTooltip, TooltipOptions, T>(
        (el, o) => runtime.createTooltip(el, o),
        options,
        deps
      ),

    useLiquidGlassTabs: <T extends HTMLElement = HTMLDivElement>(
      options: TabsOptions,
      deps: readonly unknown[] = []
    ) =>
      useWidgetHook<LiquidGlassTabs, TabsOptions, T>(
        (el, o) => runtime.createTabs(el, o),
        options,
        deps
      ),
  };
}
