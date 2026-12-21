/**
 * Auto-hydrating Custom HTML Elements for all 26 Liquid Glass controls and
 * declarative `[data-lg]` MutationObserver hydration.
 */

import type {
  BottomSheetOptions,
  ButtonOptions,
  ButtonSize,
  ButtonVariant,
  DockItem,
  DockOptions,
  DropdownMenuItem,
  DropdownMenuOptions,
  ExpandableCardOptions,
  GlassShape,
  InputOptions,
  KnobOptions,
  MenuItem,
  MenuOptions,
  MetaballClusterOptions,
  ModalOptions,
  ModalSize,
  NavbarLinkItem,
  NavbarOptions,
  PopoverMenuItem,
  PopoverMenuOptions,
  SegmentedItem,
  SegmentedOptions,
  SelectMenuOption,
  SelectMenuOptions,
  SlideConfirmOptions,
  SliderOptions,
  SplitActionOptions,
  SwitchOptions,
  TabItem,
  TabsOptions,
  TabsVariant,
  ToastItemOptions,
  ToastOptions,
  ToastPosition,
  ToolbarActionItem,
  ToolbarOptions,
  TooltipOptions,
} from "../types/Types.ts";
import type { MetaballMotionMode } from "../core/MetaballUtils.ts";
import type { TooltipPlacement } from "../core/PrimitivesUtils.ts";
import type { SpringPresetName } from "../core/Spring.ts";
import { LiquidGlass } from "../api/api.ts";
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
import type { LiquidGlassSwitch } from "../components/switch.ts";
import type { LiquidGlassTabs } from "../components/tabs.ts";
import type { LiquidGlassToast } from "../components/toast.ts";
import type { LiquidGlassToolbar } from "../components/toolbar.ts";
import type { LiquidGlassTooltip } from "../components/tooltip.ts";
import type { LiquidGlassMetaballCluster } from "../effects/MetaballCluster.ts";

import {
  parseBoolAttr,
  parseNumAttr,
  parseSurfaceAttributes,
} from "./attributes.ts";

function parseJsonAttr<T>(el: Element, attr: string, fallback: T): T {
  const raw = el.getAttribute(attr);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readOpticalAttrs(el: Element) {
  return {
    refractiveIndex: parseNumAttr(el, "refractive-index"),
    glassThickness: parseNumAttr(el, "glass-thickness"),
    bezelWidth: parseNumAttr(el, "bezel-width"),
    refractionScale: parseNumAttr(el, "refraction-scale"),
    specularAlpha: parseNumAttr(el, "specular-alpha"),
    aberration: parseNumAttr(el, "aberration"),
  };
}

export { parseSurfaceAttributes };

const SURFACE_OBSERVED_ATTRIBUTES = [
  "shape",
  "refractive-index",
  "glass-thickness",
  "bezel-width",
  "refraction-scale",
  "specular-alpha",
  "aberration",
  "max-tilt",
  "tilt-stiffness",
  "tilt-damping",
  "magnetic-pull",
  "blur",
  "saturation",
  "brightness",
  "grain",
  "corner-smoothing",
  "dome-curvature",
  "elasticity",
  "hover-glow",
] as const;

const BaseHTMLElement: typeof HTMLElement =
  typeof HTMLElement !== "undefined"
    ? HTMLElement
    : (class {} as unknown as typeof HTMLElement);

export class LiquidGlassHostElement extends BaseHTMLElement {
  static get observedAttributes(): readonly string[] {
    return SURFACE_OBSERVED_ATTRIBUTES;
  }

  protected getDefaultShape(): GlassShape {
    return "auto";
  }

  protected applyDefaultHostStyles(): void {
    const shape = this.getDefaultShape();
    const s = this.style;
    if (!s.display && getComputedStyle(this).display === "inline") {
      s.display = shape === "card" ? "flex" : "inline-flex";
    }
    if (!s.alignItems) s.alignItems = "center";
    if (!s.justifyContent) s.justifyContent = "center";
    if (!s.position || getComputedStyle(this).position === "static") {
      s.position = "relative";
    }
    if (!s.borderRadius && getComputedStyle(this).borderRadius === "0px") {
      s.borderRadius =
        shape === "circle" ? "50%" : shape === "pill" ? "9999px" : "24px";
    }
    const bg = getComputedStyle(this).backgroundColor;
    if (!s.background && (!bg || bg === "rgba(0, 0, 0, 0)" || bg === "transparent")) {
      s.background = "rgba(255, 255, 255, 0.06)";
    }
    if (!s.border && getComputedStyle(this).borderTopWidth === "0px") {
      s.border = "1px solid rgba(255, 255, 255, 0.16)";
    }
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.applyDefaultHostStyles();
    const opts = parseSurfaceAttributes(this, this.getDefaultShape());
    const shape = opts.shape ?? this.getDefaultShape();
    if (shape === "circle") {
      LiquidGlass.initCircle(this, opts);
    } else if (shape === "pill") {
      LiquidGlass.initPill(this, opts);
    } else if (shape === "card") {
      LiquidGlass.initCard(this, opts);
    } else {
      LiquidGlass.init(this, opts);
    }
  }

  attributeChangedCallback(): void {
    if (!this.isConnected) return;
    const opts = parseSurfaceAttributes(this, this.getDefaultShape());
    LiquidGlass.instances.get(this)?.updateOptions(opts);
  }

  disconnectedCallback(): void {
    LiquidGlass.destroy(this);
  }
}

export class LiquidGlassCardElement extends LiquidGlassHostElement {
  protected override getDefaultShape(): GlassShape {
    return "card";
  }
}

export class LiquidGlassPillElement extends LiquidGlassHostElement {
  protected override getDefaultShape(): GlassShape {
    return "pill";
  }
}

export class LiquidGlassCircleElement extends LiquidGlassHostElement {
  protected override getDefaultShape(): GlassShape {
    return "circle";
  }
}

export class LiquidGlassButtonElement extends BaseHTMLElement {
  private _instance: LiquidGlassButton | null = null;
  private _mount: HTMLSpanElement | null = null;
  private _initialLabel = "";

  static get observedAttributes(): readonly string[] {
    return [
      "label",
      "variant",
      "size",
      "accent-color",
      "pill",
      "loading",
      "disabled",
      "refractive-index",
      "aberration",
    ];
  }

  private _readOptions(): ButtonOptions {
    const variantRaw = this.getAttribute("variant");
    const variant: ButtonVariant =
      variantRaw === "primary" ||
      variantRaw === "accent" ||
      variantRaw === "danger" ||
      variantRaw === "glass"
        ? variantRaw
        : "glass";
    const sizeRaw = this.getAttribute("size");
    const size: ButtonSize =
      sizeRaw === "sm" || sizeRaw === "lg" || sizeRaw === "md" ? sizeRaw : "md";

    return {
      label: this.getAttribute("label") ?? (this._initialLabel || "Refract"),
      variant,
      size,
      accentColor: this.getAttribute("accent-color") ?? undefined,
      pill: parseBoolAttr(this, "pill", true),
      loading: parseBoolAttr(this, "loading", false),
      disabled: parseBoolAttr(this, "disabled", false),
      refractiveIndex: parseNumAttr(this, "refractive-index"),
      aberration: parseNumAttr(this, "aberration"),
      onClick: (event) => {
        this.dispatchEvent(
          new CustomEvent("lg-click", { bubbles: true, detail: { event } })
        );
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    if (!this._initialLabel && !this.hasAttribute("label")) {
      this._initialLabel = (this.textContent ?? "").trim();
      this.textContent = "";
    }
    this.style.display = "inline-block";
    if (!this._mount) {
      this._mount = document.createElement("span");
      this._mount.style.display = "inline-block";
      this.appendChild(this._mount);
    }
    this._instance?.destroy();
    this._instance = LiquidGlass.createButton(this._mount, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassMetaballsElement extends BaseHTMLElement {
  private _instance: LiquidGlassMetaballCluster | null = null;

  static get observedAttributes(): readonly string[] {
    return [
      "width",
      "height",
      "smooth-k",
      "motion-mode",
      "cohesion",
      "refractive-index",
      "refraction-scale",
      "specular-alpha",
      "aberration",
    ];
  }

  private _readOptions(): MetaballClusterOptions {
    const modeRaw = this.getAttribute("motion-mode");
    const motionMode: MetaballMotionMode =
      modeRaw === "orbit" ||
      modeRaw === "coalesce" ||
      modeRaw === "scatter" ||
      modeRaw === "free"
        ? modeRaw
        : "free";
    return {
      width: parseNumAttr(this, "width") ?? 420,
      height: parseNumAttr(this, "height") ?? 220,
      smoothK: parseNumAttr(this, "smooth-k") ?? 34,
      motionMode,
      cohesion: parseNumAttr(this, "cohesion") ?? 0.4,
      refractiveIndex: parseNumAttr(this, "refractive-index") ?? 1.85,
      refractionScale: parseNumAttr(this, "refraction-scale") ?? 1.65,
      specularAlpha: parseNumAttr(this, "specular-alpha") ?? 0.8,
      aberration: parseNumAttr(this, "aberration") ?? 0.75,
      onMergeChange: (groups, total) => {
        this.dispatchEvent(
          new CustomEvent("lg-merge-change", {
            bubbles: true,
            detail: { groups, total },
          })
        );
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.style.display = "block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createMetaballCluster(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassSliderElement extends BaseHTMLElement {
  private _instance: LiquidGlassSlider | null = null;
  get instance(): LiquidGlassSlider | null { return this._instance; }

  static get observedAttributes(): readonly string[] {
    return [
      "min", "max", "step", "value", "track-width", "track-height",
      "thumb-color", "aria-label", "show-ticks", "label-position",
      "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha",
    ];
  }

  private _readOptions(): SliderOptions {
    const pos = this.getAttribute("label-position");
    const labelPosition =
      pos === "top" || pos === "bottom" || pos === "left" || pos === "right"
        ? pos
        : undefined;
    return {
      min: parseNumAttr(this, "min"),
      max: parseNumAttr(this, "max"),
      step: parseNumAttr(this, "step"),
      value: parseNumAttr(this, "value"),
      trackWidth: parseNumAttr(this, "track-width"),
      trackHeight: parseNumAttr(this, "track-height"),
      thumbColor: this.getAttribute("thumb-color") ?? undefined,
      ariaLabel: this.getAttribute("aria-label") ?? undefined,
      showTicks: parseBoolAttr(this, "show-ticks", false),
      labelPosition,
      ...readOpticalAttrs(this),
      onChange: (value) => {
        this.dispatchEvent(new CustomEvent("lg-change", { bubbles: true, detail: { value } }));
      },
      onCommit: (value) => {
        this.dispatchEvent(new CustomEvent("lg-commit", { bubbles: true, detail: { value } }));
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.style.display = "inline-block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createSlider(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassSwitchElement extends BaseHTMLElement {
  private _instance: LiquidGlassSwitch | null = null;
  get instance(): LiquidGlassSwitch | null { return this._instance; }

  static get observedAttributes(): readonly string[] {
    return [
      "checked", "track-width", "track-height", "thumb-color",
      "label-off", "label-on", "aria-label",
      "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha",
    ];
  }

  private _readOptions(): SwitchOptions {
    return {
      refractiveIndex: parseNumAttr(this, "refractive-index") ?? 1.5,
      glassThickness: parseNumAttr(this, "glass-thickness") ?? 47,
      bezelWidth: parseNumAttr(this, "bezel-width") ?? 19,
      refractionScale: parseNumAttr(this, "refraction-scale") ?? 1.2,
      specularAlpha: parseNumAttr(this, "specular-alpha") ?? 0.5,
      trackWidth: parseNumAttr(this, "track-width") ?? 160,
      trackHeight: parseNumAttr(this, "track-height") ?? 67,
      thumbWidth: 146,
      thumbHeight: 92,
      thumbRadius: 46,
      colorOff: [255, 255, 255, 0.05],
      colorOn: [139, 92, 246, 0.5],
      thumbColor: this.getAttribute("thumb-color") ?? undefined,
      checked: parseBoolAttr(this, "checked", false),
      iconOff: "",
      iconOn: "",
      iconColorOff: "#475569",
      iconColorOn: "#0F172A",
      iconSize: 20,
      trackLabelOff: this.getAttribute("label-off") ?? "",
      trackLabelOn: this.getAttribute("label-on") ?? "",
      ariaLabel: this.getAttribute("aria-label") ?? "Toggle switch",
      onChange: (checked) => {
        this.dispatchEvent(new CustomEvent("lg-change", { bubbles: true, detail: { checked } }));
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.style.display = "inline-block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createSwitch(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassSegmentedElement extends BaseHTMLElement {
  private _instance: LiquidGlassSegmented | null = null;
  private _itemsProp: SegmentedItem[] | null = null;
  get instance(): LiquidGlassSegmented | null { return this._instance; }
  set items(val: SegmentedItem[]) {
    this._itemsProp = val;
    this._instance?.updateOptions(this._readOptions());
  }

  static get observedAttributes(): readonly string[] {
    return [
      "items", "value", "height", "accent-color", "thumb-color", "aria-label",
      "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha", "aberration",
    ];
  }

  private _readOptions(): SegmentedOptions {
    const items =
      this._itemsProp ??
      parseJsonAttr<SegmentedItem[]>(this, "items", [
        { id: "a", label: "Overview" },
        { id: "b", label: "Optics" },
        { id: "c", label: "Physics" },
      ]);
    return {
      items,
      value: this.getAttribute("value") ?? undefined,
      height: parseNumAttr(this, "height"),
      accentColor: this.getAttribute("accent-color") ?? undefined,
      thumbColor: this.getAttribute("thumb-color") ?? undefined,
      ariaLabel: this.getAttribute("aria-label") ?? undefined,
      ...readOpticalAttrs(this),
      onChange: (value, index) => {
        this.dispatchEvent(
          new CustomEvent("lg-change", { bubbles: true, detail: { value, index } })
        );
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.style.display = "inline-block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createSegmented(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassDockElement extends BaseHTMLElement {
  private _instance: LiquidGlassDock | null = null;
  private _itemsProp: DockItem[] | null = null;
  get instance(): LiquidGlassDock | null { return this._instance; }
  set items(val: DockItem[]) {
    this._itemsProp = val;
    this._instance?.updateOptions(this._readOptions());
  }

  static get observedAttributes(): readonly string[] {
    return [
      "items", "active-id", "item-size", "gap", "magnification",
      "magnetic-snap", "show-labels", "accent-color", "aria-label",
      "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha", "aberration",
    ];
  }

  private _readOptions(): DockOptions {
    const items =
      this._itemsProp ??
      parseJsonAttr<DockItem[]>(this, "items", [
        { id: "home", label: "Home", icon: "H" },
        { id: "optics", label: "Optics", icon: "O" },
        { id: "layers", label: "Layers", icon: "L" },
      ]);
    return {
      items,
      activeId: this.getAttribute("active-id") ?? undefined,
      itemSize: parseNumAttr(this, "item-size"),
      gap: parseNumAttr(this, "gap"),
      magnification: parseNumAttr(this, "magnification"),
      magneticSnap: parseBoolAttr(this, "magnetic-snap", true),
      showLabels: parseBoolAttr(this, "show-labels", true),
      accentColor: this.getAttribute("accent-color") ?? undefined,
      ariaLabel: this.getAttribute("aria-label") ?? undefined,
      ...readOpticalAttrs(this),
      onSelect: (id, index) => {
        this.dispatchEvent(
          new CustomEvent("lg-select", { bubbles: true, detail: { id, index } })
        );
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.style.display = "inline-block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createDock(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassMenuElement extends BaseHTMLElement {
  private _instance: LiquidGlassMenu | null = null;
  private _itemsProp: MenuItem[] | null = null;
  get instance(): LiquidGlassMenu | null { return this._instance; }
  set items(val: MenuItem[]) {
    this._itemsProp = val;
    this._instance?.updateOptions(this._readOptions());
  }

  static get observedAttributes(): readonly string[] {
    return [
      "items", "trigger-label", "open", "menu-width", "align",
      "accent-color", "aria-label",
      "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha", "aberration",
    ];
  }

  private _readOptions(): MenuOptions {
    const alignRaw = this.getAttribute("align");
    const align = alignRaw === "left" || alignRaw === "right" ? alignRaw : "center";
    const items =
      this._itemsProp ??
      parseJsonAttr<MenuItem[]>(this, "items", [
        { id: "copy", label: "Copy Preset" },
        { id: "export", label: "Export JSON" },
      ]);
    return {
      triggerLabel: this.getAttribute("trigger-label") ?? undefined,
      items,
      open: this.hasAttribute("open") ? parseBoolAttr(this, "open", false) : undefined,
      menuWidth: parseNumAttr(this, "menu-width"),
      align,
      accentColor: this.getAttribute("accent-color") ?? undefined,
      ariaLabel: this.getAttribute("aria-label") ?? undefined,
      ...readOpticalAttrs(this),
      onSelect: (item, index) => {
        this.dispatchEvent(
          new CustomEvent("lg-select", { bubbles: true, detail: { item, index } })
        );
      },
      onOpenChange: (open) => {
        this.dispatchEvent(
          new CustomEvent("lg-open-change", { bubbles: true, detail: { open } })
        );
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.style.display = "inline-block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createMenu(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassInputElement extends BaseHTMLElement {
  private _instance: LiquidGlassInput | null = null;
  get instance(): LiquidGlassInput | null { return this._instance; }

  static get observedAttributes(): readonly string[] {
    return [
      "value", "placeholder", "width", "height", "clearable",
      "disabled", "shortcut-hint", "accent-color", "aria-label",
      "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha", "aberration",
    ];
  }

  private _readOptions(): InputOptions {
    return {
      value: this.getAttribute("value") ?? undefined,
      placeholder: this.getAttribute("placeholder") ?? undefined,
      width: parseNumAttr(this, "width"),
      height: parseNumAttr(this, "height"),
      clearable: parseBoolAttr(this, "clearable", true),
      disabled: parseBoolAttr(this, "disabled", false),
      shortcutHint: this.getAttribute("shortcut-hint") ?? undefined,
      accentColor: this.getAttribute("accent-color") ?? undefined,
      ariaLabel: this.getAttribute("aria-label") ?? undefined,
      ...readOpticalAttrs(this),
      onInput: (value) => {
        this.dispatchEvent(new CustomEvent("lg-input", { bubbles: true, detail: { value } }));
      },
      onSubmit: (value) => {
        this.dispatchEvent(new CustomEvent("lg-submit", { bubbles: true, detail: { value } }));
      },
      onClear: () => {
        this.dispatchEvent(new CustomEvent("lg-clear", { bubbles: true }));
      },
      onFocusChange: (focused) => {
        this.dispatchEvent(
          new CustomEvent("lg-focus-change", { bubbles: true, detail: { focused } })
        );
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.style.display = "inline-block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createInput(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassKnobElement extends BaseHTMLElement {
  private _instance: LiquidGlassKnob | null = null;
  get instance(): LiquidGlassKnob | null { return this._instance; }

  static get observedAttributes(): readonly string[] {
    return [
      "value", "min", "max", "step", "size", "unit", "label",
      "show-ticks", "show-value", "accent-color", "thumb-color", "aria-label",
      "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha", "aberration",
    ];
  }

  private _readOptions(): KnobOptions {
    return {
      value: parseNumAttr(this, "value"),
      min: parseNumAttr(this, "min"),
      max: parseNumAttr(this, "max"),
      step: parseNumAttr(this, "step"),
      size: parseNumAttr(this, "size"),
      unit: this.getAttribute("unit") ?? undefined,
      label: this.getAttribute("label") ?? undefined,
      showTicks: parseBoolAttr(this, "show-ticks", true),
      showValue: parseBoolAttr(this, "show-value", true),
      accentColor: this.getAttribute("accent-color") ?? undefined,
      thumbColor: this.getAttribute("thumb-color") ?? undefined,
      ariaLabel: this.getAttribute("aria-label") ?? undefined,
      ...readOpticalAttrs(this),
      onChange: (value) => {
        this.dispatchEvent(new CustomEvent("lg-change", { bubbles: true, detail: { value } }));
      },
      onCommit: (value) => {
        this.dispatchEvent(new CustomEvent("lg-commit", { bubbles: true, detail: { value } }));
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.style.display = "inline-block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createKnob(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassToastElement extends BaseHTMLElement {
  private _instance: LiquidGlassToast | null = null;
  get instance(): LiquidGlassToast | null { return this._instance; }

  static get observedAttributes(): readonly string[] {
    return [
      "position", "placement", "max-visible", "duration", "width",
      "pause-on-hover", "accent-color",
      "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha", "aberration",
    ];
  }

  private _readOptions(): ToastOptions {
    const posRaw = this.getAttribute("position");
    const position: ToastPosition =
      posRaw === "top-right" ||
      posRaw === "top-center" ||
      posRaw === "bottom-center" ||
      posRaw === "bottom-right"
        ? posRaw
        : "bottom-right";
    const placement =
      this.getAttribute("placement") === "fixed" ? "fixed" : "contained";
    return {
      position,
      placement,
      maxVisible: parseNumAttr(this, "max-visible"),
      duration: parseNumAttr(this, "duration"),
      width: parseNumAttr(this, "width"),
      pauseOnHover: parseBoolAttr(this, "pause-on-hover", true),
      accentColor: this.getAttribute("accent-color") ?? undefined,
      ...readOpticalAttrs(this),
    };
  }

  show(item: ToastItemOptions): string {
    return this._instance?.show(item) ?? "";
  }

  dismiss(id?: string): void {
    this._instance?.dismiss(id);
  }

  clear(): void {
    this._instance?.clear();
  }

  getCount(): number {
    return this._instance?.getCount() ?? 0;
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this._instance?.destroy();
    this._instance = LiquidGlass.createToast(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassModalElement extends BaseHTMLElement {
  private _instance: LiquidGlassModal | null = null;
  private _initialContent = "";
  get instance(): LiquidGlassModal | null { return this._instance; }

  static get observedAttributes(): readonly string[] {
    return [
      "title", "badge", "open", "size", "width", "border-radius",
      "placement", "scrim-opacity", "close-on-backdrop", "close-on-escape",
      "show-close-button", "confirm-label", "cancel-label", "accent-color",
      "aria-label", "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha", "aberration",
    ];
  }

  private _readOptions(): ModalOptions {
    const sizeRaw = this.getAttribute("size");
    const size: ModalSize =
      sizeRaw === "sm" || sizeRaw === "lg" || sizeRaw === "md" ? sizeRaw : "md";
    const placement =
      this.getAttribute("placement") === "contained" ? "contained" : "fixed";
    return {
      title: this.getAttribute("title") ?? undefined,
      badge: this.getAttribute("badge") ?? undefined,
      content: this._initialContent || undefined,
      open: parseBoolAttr(this, "open", false),
      size,
      width: parseNumAttr(this, "width"),
      borderRadius: parseNumAttr(this, "border-radius"),
      placement,
      scrimOpacity: parseNumAttr(this, "scrim-opacity"),
      closeOnBackdrop: parseBoolAttr(this, "close-on-backdrop", true),
      closeOnEscape: parseBoolAttr(this, "close-on-escape", true),
      showCloseButton: parseBoolAttr(this, "show-close-button", true),
      confirmLabel: this.getAttribute("confirm-label") ?? undefined,
      cancelLabel: this.getAttribute("cancel-label") ?? undefined,
      accentColor: this.getAttribute("accent-color") ?? undefined,
      ariaLabel: this.getAttribute("aria-label") ?? undefined,
      ...readOpticalAttrs(this),
      onConfirm: () => {
        this.dispatchEvent(new CustomEvent("lg-confirm", { bubbles: true }));
      },
      onCancel: () => {
        this.dispatchEvent(new CustomEvent("lg-cancel", { bubbles: true }));
      },
      onOpenChange: (open) => {
        this.dispatchEvent(
          new CustomEvent("lg-open-change", { bubbles: true, detail: { open } })
        );
      },
    };
  }

  openModal(): void { this._instance?.open(); }
  closeModal(): void { this._instance?.close(); }
  toggle(): void { this._instance?.toggle(); }
  isOpen(): boolean { return this._instance?.isOpen() ?? false; }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    if (!this._initialContent) {
      this._initialContent = (this.textContent ?? "").trim();
      if (this._initialContent) this.textContent = "";
    }
    this._instance?.destroy();
    this._instance = LiquidGlass.createModal(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassSplitActionElement extends BaseHTMLElement {
  private _instance: LiquidGlassSplitAction | null = null;
  get instance(): LiquidGlassSplitAction | null { return this._instance; }

  static get observedAttributes(): readonly string[] {
    return [
      "label", "merged-label", "merged", "gap", "height", "pill-width",
      "variant", "accent-color", "auto-reset-ms", "aria-label",
      "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha", "aberration",
    ];
  }

  private _readOptions(): SplitActionOptions {
    const varRaw = this.getAttribute("variant");
    const variant: ButtonVariant =
      varRaw === "primary" || varRaw === "accent" || varRaw === "danger"
        ? varRaw
        : "glass";
    return {
      label: this.getAttribute("label") ?? undefined,
      mergedLabel: this.getAttribute("merged-label") ?? undefined,
      merged: this.hasAttribute("merged") ? parseBoolAttr(this, "merged", false) : undefined,
      gap: parseNumAttr(this, "gap"),
      height: parseNumAttr(this, "height"),
      pillWidth: parseNumAttr(this, "pill-width"),
      variant,
      accentColor: this.getAttribute("accent-color") ?? undefined,
      autoResetMs: parseNumAttr(this, "auto-reset-ms"),
      ariaLabel: this.getAttribute("aria-label") ?? undefined,
      ...readOpticalAttrs(this),
      onAction: (source, merged) => {
        this.dispatchEvent(
          new CustomEvent("lg-action", { bubbles: true, detail: { source, merged } })
        );
      },
      onMergeChange: (merged) => {
        this.dispatchEvent(
          new CustomEvent("lg-merge-change", { bubbles: true, detail: { merged } })
        );
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.style.display = "inline-block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createSplitAction(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassSlideConfirmElement extends BaseHTMLElement {
  private _instance: LiquidGlassSlideConfirm | null = null;
  get instance(): LiquidGlassSlideConfirm | null { return this._instance; }

  static get observedAttributes(): readonly string[] {
    return [
      "label", "alarm-time", "confirmed-label", "width", "height",
      "threshold", "confirmed", "accent-color", "thumb-color",
      "confirm-color", "aria-label",
      "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha", "aberration",
    ];
  }

  private _readOptions(): SlideConfirmOptions {
    return {
      label: this.getAttribute("label") ?? undefined,
      alarmTime: this.getAttribute("alarm-time") ?? undefined,
      confirmedLabel: this.getAttribute("confirmed-label") ?? undefined,
      width: parseNumAttr(this, "width"),
      height: parseNumAttr(this, "height"),
      threshold: parseNumAttr(this, "threshold"),
      confirmed: this.hasAttribute("confirmed")
        ? parseBoolAttr(this, "confirmed", false)
        : undefined,
      accentColor: this.getAttribute("accent-color") ?? undefined,
      thumbColor: this.getAttribute("thumb-color") ?? undefined,
      confirmColor: this.getAttribute("confirm-color") ?? undefined,
      ariaLabel: this.getAttribute("aria-label") ?? undefined,
      ...readOpticalAttrs(this),
      onProgress: (progress) => {
        this.dispatchEvent(
          new CustomEvent("lg-progress", { bubbles: true, detail: { progress } })
        );
      },
      onConfirm: () => {
        this.dispatchEvent(new CustomEvent("lg-confirm", { bubbles: true }));
      },
      onReset: () => {
        this.dispatchEvent(new CustomEvent("lg-reset", { bubbles: true }));
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.style.display = "inline-block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createSlideConfirm(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassSelectMenuElement extends BaseHTMLElement {
  private _instance: LiquidGlassSelectMenu | null = null;
  private _optionsProp: SelectMenuOption[] | null = null;
  get instance(): LiquidGlassSelectMenu | null { return this._instance; }
  set options(val: SelectMenuOption[]) {
    this._optionsProp = val;
    this._instance?.updateOptions(this._readOptions());
  }

  static get observedAttributes(): readonly string[] {
    return [
      "options", "value", "placeholder", "width", "height",
      "max-height", "open", "accent-color", "aria-label",
      "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha", "aberration",
    ];
  }

  private _readOptions(): SelectMenuOptions {
    const options =
      this._optionsProp ??
      parseJsonAttr<SelectMenuOption[]>(this, "options", [
        { value: "crown", label: "Crown Glass" },
        { value: "flint", label: "Flint Glass" },
      ]);
    return {
      options,
      value: this.getAttribute("value") ?? undefined,
      placeholder: this.getAttribute("placeholder") ?? undefined,
      width: parseNumAttr(this, "width"),
      height: parseNumAttr(this, "height"),
      maxHeight: parseNumAttr(this, "max-height"),
      open: this.hasAttribute("open") ? parseBoolAttr(this, "open", false) : undefined,
      accentColor: this.getAttribute("accent-color") ?? undefined,
      ariaLabel: this.getAttribute("aria-label") ?? undefined,
      ...readOpticalAttrs(this),
      onChange: (option, index) => {
        this.dispatchEvent(
          new CustomEvent("lg-change", { bubbles: true, detail: { option, index } })
        );
      },
      onOpenChange: (open) => {
        this.dispatchEvent(
          new CustomEvent("lg-open-change", { bubbles: true, detail: { open } })
        );
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.style.display = "inline-block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createSelectMenu(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassDropdownMenuElement extends BaseHTMLElement {
  private _instance: LiquidGlassDropdownMenu | null = null;
  private _itemsProp: DropdownMenuItem[] | null = null;
  get instance(): LiquidGlassDropdownMenu | null { return this._instance; }
  set items(val: DropdownMenuItem[]) {
    this._itemsProp = val;
    this._instance?.updateOptions(this._readOptions());
  }

  static get observedAttributes(): readonly string[] {
    return [
      "items", "trigger-label", "open", "align", "menu-width",
      "accent-color", "aria-label",
      "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha", "aberration",
    ];
  }

  private _readOptions(): DropdownMenuOptions {
    const alignRaw = this.getAttribute("align");
    const align = alignRaw === "center" || alignRaw === "right" ? alignRaw : "left";
    const items =
      this._itemsProp ??
      parseJsonAttr<DropdownMenuItem[]>(this, "items", [
        { id: "duplicate", label: "Duplicate" },
        { id: "export", label: "Export" },
      ]);
    return {
      triggerLabel: this.getAttribute("trigger-label") ?? undefined,
      items,
      open: this.hasAttribute("open") ? parseBoolAttr(this, "open", false) : undefined,
      align,
      menuWidth: parseNumAttr(this, "menu-width"),
      accentColor: this.getAttribute("accent-color") ?? undefined,
      ariaLabel: this.getAttribute("aria-label") ?? undefined,
      ...readOpticalAttrs(this),
      onSelect: (item, index) => {
        this.dispatchEvent(
          new CustomEvent("lg-select", { bubbles: true, detail: { item, index } })
        );
      },
      onOpenChange: (open) => {
        this.dispatchEvent(
          new CustomEvent("lg-open-change", { bubbles: true, detail: { open } })
        );
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.style.display = "inline-block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createDropdownMenu(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassPopoverMenuElement extends BaseHTMLElement {
  private _instance: LiquidGlassPopoverMenu | null = null;
  private _itemsProp: PopoverMenuItem[] | null = null;
  get instance(): LiquidGlassPopoverMenu | null { return this._instance; }
  set items(val: PopoverMenuItem[]) {
    this._itemsProp = val;
    this._instance?.updateOptions(this._readOptions());
  }

  static get observedAttributes(): readonly string[] {
    return [
      "items", "trigger-label", "title", "subtitle", "description",
      "placement", "open", "width", "accent-color", "aria-label",
      "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha", "aberration",
    ];
  }

  private _readOptions(): PopoverMenuOptions {
    const placement = this.getAttribute("placement") === "top" ? "top" : "bottom";
    const items =
      this._itemsProp ??
      (this.hasAttribute("items")
        ? parseJsonAttr<PopoverMenuItem[]>(this, "items", [])
        : undefined);
    return {
      triggerLabel: this.getAttribute("trigger-label") ?? undefined,
      title: this.getAttribute("title") ?? undefined,
      subtitle: this.getAttribute("subtitle") ?? undefined,
      description: this.getAttribute("description") ?? undefined,
      items,
      placement,
      open: this.hasAttribute("open") ? parseBoolAttr(this, "open", false) : undefined,
      width: parseNumAttr(this, "width"),
      accentColor: this.getAttribute("accent-color") ?? undefined,
      ariaLabel: this.getAttribute("aria-label") ?? undefined,
      ...readOpticalAttrs(this),
      onSelect: (item, index) => {
        this.dispatchEvent(
          new CustomEvent("lg-select", { bubbles: true, detail: { item, index } })
        );
      },
      onOpenChange: (open) => {
        this.dispatchEvent(
          new CustomEvent("lg-open-change", { bubbles: true, detail: { open } })
        );
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.style.display = "inline-block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createPopoverMenu(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassExpandableCardElement extends BaseHTMLElement {
  private _instance: LiquidGlassExpandableCard | null = null;
  private _initialContent = "";
  get instance(): LiquidGlassExpandableCard | null { return this._instance; }

  static get observedAttributes(): readonly string[] {
    return [
      "title", "subtitle", "badge", "summary", "expanded",
      "duration", "border-radius", "width", "accent-color", "aria-label",
      "blur", "saturation", "brightness", "grain",
      "refractive-index", "glass-thickness", "bezel-width",
      "refraction-scale", "specular-alpha", "aberration",
    ];
  }

  private _readOptions(): ExpandableCardOptions {
    return {
      title: this.getAttribute("title") ?? undefined,
      subtitle: this.getAttribute("subtitle") ?? undefined,
      badge: this.getAttribute("badge") ?? undefined,
      summary: this.getAttribute("summary") ?? undefined,
      content: this._initialContent || undefined,
      expanded: this.hasAttribute("expanded")
        ? parseBoolAttr(this, "expanded", false)
        : undefined,
      duration: parseNumAttr(this, "duration"),
      borderRadius: parseNumAttr(this, "border-radius"),
      width: this.getAttribute("width") ?? undefined,
      accentColor: this.getAttribute("accent-color") ?? undefined,
      ariaLabel: this.getAttribute("aria-label") ?? undefined,
      blur: parseNumAttr(this, "blur"),
      saturation: parseNumAttr(this, "saturation"),
      brightness: parseNumAttr(this, "brightness"),
      grain: parseNumAttr(this, "grain"),
      ...readOpticalAttrs(this),
      onToggle: (expanded) => {
        this.dispatchEvent(
          new CustomEvent("lg-toggle", { bubbles: true, detail: { expanded } })
        );
      },
      onComplete: (expanded) => {
        this.dispatchEvent(
          new CustomEvent("lg-complete", { bubbles: true, detail: { expanded } })
        );
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    if (!this._initialContent) {
      this._initialContent = (this.textContent ?? "").trim();
      if (this._initialContent) this.textContent = "";
    }
    this.style.display = "block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createExpandableCard(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassNavbarElement extends BaseHTMLElement {
  private _instance: LiquidGlassNavbar | null = null;
  get instance(): LiquidGlassNavbar | null {
    return this._instance;
  }
  connectedCallback(): void {
    if (this._instance) return;
    const links = parseJsonAttr<NavbarLinkItem[]>(this, "links", [
      { id: "overview", label: "Overview" },
      { id: "optics", label: "Optics" },
      { id: "docs", label: "Docs" },
    ]);
    const opts: NavbarOptions = {
      brand: this.getAttribute("brand") ?? "Liquid Glass",
      ctaLabel: this.getAttribute("cta-label") ?? undefined,
      links,
      collapseDistance: parseNumAttr(this, "collapse-distance"),
      sticky: parseBoolAttr(this, "sticky") ?? true,
      ...readOpticalAttrs(this),
      onNavigate: (id) => {
        this.dispatchEvent(new CustomEvent("navigate", { detail: { id }, bubbles: true }));
      },
      onCtaClick: () => {
        this.dispatchEvent(new CustomEvent("cta", { bubbles: true }));
      },
    };
    this._instance = LiquidGlass.createNavbar(this as unknown as HTMLElement, opts);
  }
  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassToolbarElement extends BaseHTMLElement {
  private _instance: LiquidGlassToolbar | null = null;
  get instance(): LiquidGlassToolbar | null {
    return this._instance;
  }
  connectedCallback(): void {
    if (this._instance) return;
    const items = parseJsonAttr<ToolbarActionItem[]>(this, "items", [
      { id: "select", label: "Select", iconClass: "fa-solid fa-arrow-pointer" },
      { id: "lens", label: "Lens", iconClass: "fa-solid fa-magnifying-glass" },
      { id: "export", label: "Export", iconClass: "fa-solid fa-code", dividerBefore: true },
    ]);
    const opts: ToolbarOptions = {
      items,
      activeId: this.getAttribute("active-id") ?? items[0]?.id,
      compact: parseBoolAttr(this, "compact") ?? false,
      accentColor: this.getAttribute("accent-color") ?? undefined,
      ...readOpticalAttrs(this),
      onAction: (id, item) => {
        this.dispatchEvent(new CustomEvent("action", { detail: { id, item }, bubbles: true }));
      },
    };
    this._instance = LiquidGlass.createToolbar(this as unknown as HTMLElement, opts);
  }
  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassBottomSheetElement extends BaseHTMLElement {
  private _instance: LiquidGlassBottomSheet | null = null;
  get instance(): LiquidGlassBottomSheet | null {
    return this._instance;
  }
  connectedCallback(): void {
    if (this._instance) return;
    const snapPoints = parseJsonAttr<number[]>(this, "snap-points", [0.46, 0.84]);
    const opts: BottomSheetOptions = {
      title: this.getAttribute("title") ?? "Glass Sheet",
      subtitle: this.getAttribute("subtitle") ?? undefined,
      badge: this.getAttribute("badge") ?? undefined,
      open: parseBoolAttr(this, "open") ?? false,
      placement: (this.getAttribute("placement") as "fixed" | "contained") ?? "fixed",
      snapPoints,
      springPreset: (this.getAttribute("spring-preset") as SpringPresetName) ?? "sheet",
      accentColor: this.getAttribute("accent-color") ?? undefined,
      ...readOpticalAttrs(this),
      onOpenChange: (open) => {
        this.dispatchEvent(new CustomEvent("open-change", { detail: { open }, bubbles: true }));
      },
      onSnapChange: (index, ratio) => {
        this.dispatchEvent(
          new CustomEvent("snap-change", { detail: { index, ratio }, bubbles: true })
        );
      },
    };
    this._instance = LiquidGlass.createBottomSheet(this as unknown as HTMLElement, opts);
  }
  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassTooltipElement extends BaseHTMLElement {
  private _instance: LiquidGlassTooltip | null = null;
  get instance(): LiquidGlassTooltip | null {
    return this._instance;
  }
  connectedCallback(): void {
    if (this._instance) return;
    const opts: TooltipOptions = {
      content: this.getAttribute("content") ?? "Glass tooltip",
      title: this.getAttribute("title") ?? undefined,
      shortcut: this.getAttribute("shortcut") ?? undefined,
      triggerLabel: this.getAttribute("trigger-label") ?? "Hover info",
      placement: (this.getAttribute("placement") as TooltipPlacement) ?? "top",
      springPreset: (this.getAttribute("spring-preset") as SpringPresetName) ?? "snappy",
      positioning: (this.getAttribute("positioning") as "fixed" | "contained") ?? "fixed",
      accentColor: this.getAttribute("accent-color") ?? undefined,
      ...readOpticalAttrs(this),
      onOpenChange: (open) => {
        this.dispatchEvent(new CustomEvent("open-change", { detail: { open }, bubbles: true }));
      },
    };
    this._instance = LiquidGlass.createTooltip(this as unknown as HTMLElement, opts);
  }
  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassTabsElement extends BaseHTMLElement {
  private _instance: LiquidGlassTabs | null = null;
  get instance(): LiquidGlassTabs | null {
    return this._instance;
  }
  connectedCallback(): void {
    if (this._instance) return;
    const items = parseJsonAttr<TabItem[]>(this, "items", [
      { id: "optics", label: "Optics", content: "Refractive Snell bezel controls." },
      { id: "motion", label: "Motion", content: "Unified damped spring presets." },
    ]);
    const opts: TabsOptions = {
      items,
      value: this.getAttribute("value") ?? items[0]?.id,
      variant: (this.getAttribute("variant") as TabsVariant) ?? "pill",
      fitted: parseBoolAttr(this, "fitted") ?? false,
      springPreset: (this.getAttribute("spring-preset") as SpringPresetName) ?? "snappy",
      accentColor: this.getAttribute("accent-color") ?? undefined,
      ...readOpticalAttrs(this),
      onChange: (id, item, index) => {
        this.dispatchEvent(new CustomEvent("change", { detail: { id, item, index }, bubbles: true }));
      },
    };
    this._instance = LiquidGlass.createTabs(this as unknown as HTMLElement, opts);
  }
  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

let _elementsDefined = false;

/**
 * Register all 26 Liquid Glass Web Components. Safe to call multiple times.
 */
export function defineLiquidGlassElements(): void {
  if (_elementsDefined || typeof customElements === "undefined") return;
  _elementsDefined = true;

  const registry: Array<[string, CustomElementConstructor]> = [
    ["liquid-glass", LiquidGlassHostElement],
    ["liquid-glass-card", LiquidGlassCardElement],
    ["liquid-glass-pill", LiquidGlassPillElement],
    ["liquid-glass-circle", LiquidGlassCircleElement],
    ["liquid-glass-slider", LiquidGlassSliderElement],
    ["liquid-glass-switch", LiquidGlassSwitchElement],
    ["liquid-glass-segmented", LiquidGlassSegmentedElement],
    ["liquid-glass-dock", LiquidGlassDockElement],
    ["liquid-glass-menu", LiquidGlassMenuElement],
    ["liquid-glass-input", LiquidGlassInputElement],
    ["liquid-glass-knob", LiquidGlassKnobElement],
    ["liquid-glass-button", LiquidGlassButtonElement],
    ["liquid-glass-toast", LiquidGlassToastElement],
    ["liquid-glass-modal", LiquidGlassModalElement],
    ["liquid-glass-split-action", LiquidGlassSplitActionElement],
    ["liquid-glass-slide-confirm", LiquidGlassSlideConfirmElement],
    ["liquid-glass-select-menu", LiquidGlassSelectMenuElement],
    ["liquid-glass-dropdown-menu", LiquidGlassDropdownMenuElement],
    ["liquid-glass-popover-menu", LiquidGlassPopoverMenuElement],
    ["liquid-glass-expandable-card", LiquidGlassExpandableCardElement],
    ["liquid-glass-metaballs", LiquidGlassMetaballsElement],
    ["liquid-glass-navbar", LiquidGlassNavbarElement],
    ["liquid-glass-toolbar", LiquidGlassToolbarElement],
    ["liquid-glass-bottom-sheet", LiquidGlassBottomSheetElement],
    ["liquid-glass-tooltip", LiquidGlassTooltipElement],
    ["liquid-glass-tabs", LiquidGlassTabsElement],
  ];

  for (const [tag, ctor] of registry) {
    if (!customElements.get(tag)) {
      customElements.define(tag, ctor);
    }
  }
}

/**
 * Hydrate all declarative `[data-lg]` elements inside `root` immediately and watch
 * for dynamically added/removed nodes via MutationObserver.
 * Returns a cleanup callback to disconnect observation.
 */
export function enableAutoHydration(
  root: HTMLElement = typeof document !== "undefined"
    ? document.body
    : (null as unknown as HTMLElement)
): () => void {
  if (typeof document === "undefined" || !root) return () => {};

  defineLiquidGlassElements();

  const hydrateNode = (node: Element) => {
    if (!(node instanceof HTMLElement)) return;
    if (node.tagName.startsWith("LIQUID-GLASS")) return;
    if (!node.hasAttribute("data-lg")) return;
    const opts = parseSurfaceAttributes(node, "auto");
    const shape = opts.shape ?? "auto";
    if (shape === "circle") LiquidGlass.initCircle(node, opts);
    else if (shape === "pill") LiquidGlass.initPill(node, opts);
    else if (shape === "card") LiquidGlass.initCard(node, opts);
    else LiquidGlass.init(node, opts);
  };

  if (root.hasAttribute("data-lg")) hydrateNode(root);
  root.querySelectorAll("[data-lg]").forEach(hydrateNode);

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach((n) => {
        if (n instanceof Element) {
          hydrateNode(n);
          n.querySelectorAll("[data-lg]").forEach(hydrateNode);
        }
      });
      m.removedNodes.forEach((n) => {
        if (n instanceof HTMLElement) {
          if (LiquidGlass.instances.has(n)) LiquidGlass.destroy(n);
          n.querySelectorAll<HTMLElement>("[data-lg-surface]").forEach((child) => {
            if (LiquidGlass.instances.has(child)) LiquidGlass.destroy(child);
          });
        }
      });
    }
  });

  observer.observe(root, { childList: true, subtree: true });
  return () => observer.disconnect();
}
