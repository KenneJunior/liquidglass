/**
 * LiquidGlassSelectMenu
 *
 * Single-value refractive glass select control powered by the same liquid
 * droplet morphing engine as LiquidGlassMenu: clicking the compact trigger pill
 * morphs a single isolated glass shell cleanly into an expanded refractive
 * listbox with underdamped overshoot, velocity-coupled elastic stretch & squish,
 * 3D tilt, magnetic pointer tracking, RGB chromatic dispersion, gliding highlight
 * capsule, and staggered option reveals.
 */

import type {
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
  SelectMenuOption,
  SelectMenuOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync, releaseFilterResult } from "./filters.ts";
import {
  MENU_LIQUID_SPRINGS,
  computeMenuHighlightStretch,
  computeMenuMorphGeometry,
} from "../core/ComponentUtils.ts";
import {
  computeCardHoverGlow,
  computeChromaticOffsetShift,
  computeChromaticScales,
  computeFluidElasticDeform,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { Spring } from "../core/Spring.ts";

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

const CHECK_SVG =
  '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5l3.2 3.2L14 5.5"/></svg>';

const CHEVRON_SVG =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 6 8 10 12 6"/></svg>';

interface InternalSelectConfig {
  options: SelectMenuOption[];
  value: string;
  placeholder: string;
  width: number;
  height: number;
  maxHeight: number;
  open: boolean;
  accentColor: string;
  refractiveIndex: number;
  glassThickness: number;
  bezelWidth: number;
  refractionScale: number;
  specularAlpha: number;
  aberration: number;
  ariaLabel: string;
  onChange: (option: SelectMenuOption, index: number) => void;
  onOpenChange: (open: boolean) => void;
}

export class LiquidGlassSelectMenu {
  private readonly cfg: InternalSelectConfig;
  private isOpen: boolean;
  private isHovered = false;
  private isTriggerPressed = false;
  private isDestroyed = false;
  private reducedMotion = false;
  private selectedIndex = 0;
  private focusedIndex = 0;
  private expandedHeight = 220;
  private aimNx = 0;
  private aimNy = -0.25;

  private spMorph: Spring;
  private spRefr: Spring;
  private spPressSquish: Spring;
  private spStretchX: Spring;
  private spStretchY: Spring;
  private spTiltX: Spring;
  private spTiltY: Spring;
  private spTransX: Spring;
  private spTransY: Spring;
  private spHoverGlow: Spring;
  private spChevron: Spring;
  private spHighlightY: Spring;
  private spHighlightH: Spring;
  private spHighlightAlpha: Spring;
  private spHighlightStretch: Spring;

  private shell!: HTMLElement;
  private lensEl!: HTMLElement;
  private rimEl!: HTMLElement;
  private contentEl!: HTMLElement;
  private triggerBtn!: HTMLButtonElement;
  private triggerIconEl!: HTMLElement;
  private triggerLabelEl!: HTMLElement;
  private chevronEl!: HTMLElement;
  private dividerEl!: HTMLElement;
  private listEl!: HTMLElement;
  private highlightEl!: HTMLElement;
  private optionEls: HTMLButtonElement[] = [];

  private filter?: FilterCacheResult;
  private filterBuildToken = 0;
  private lastFilterW = 0;
  private lastFilterH = 0;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private resizeObserver?: ResizeObserver;
  private readonly onDocPointerDownBound: (e: PointerEvent) => void;
  private readonly onWinPointerUpBound: () => void;

  private static _useBackdrop: boolean | null = null;
  private static get useBackdrop(): boolean {
    if (this._useBackdrop === null) {
      this._useBackdrop = supportsSvgBackdropFilter();
    }
    return this._useBackdrop;
  }

  private static _injectStyles(): void {
    if (document.getElementById("lg-select-menu-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-select-menu-styles";
    style.textContent = `
      .lg-select-trigger:focus-visible,
      .lg-select-option:focus-visible {
        outline: 2px solid #818cf8;
        outline-offset: -2px;
        box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.72);
      }
      .lg-select-trigger {
        appearance: none;
        border: none;
        background: transparent;
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 0 16px;
        cursor: pointer;
        color: #FFFFFF;
        font: 600 13.5px/1 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.36);
        user-select: none;
        -webkit-tap-highlight-color: transparent;
        box-sizing: border-box;
      }
      .lg-select-list::-webkit-scrollbar {
        width: 4px;
      }
      .lg-select-list::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.22);
        border-radius: 999px;
      }
      .lg-select-option {
        position: relative;
        z-index: 1;
        appearance: none;
        border: none;
        background: transparent;
        width: 100%;
        padding: 9px 11px;
        border-radius: 11px;
        color: rgba(255, 255, 255, 0.9);
        font: 500 13px/1.22 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        text-shadow: 0 1px 5px rgba(0, 0, 0, 0.34);
        text-align: left;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        transition:
          color 0.16s ease,
          opacity 0.24s cubic-bezier(0.16, 1, 0.3, 1),
          transform 0.32s cubic-bezier(0.22, 1.32, 0.36, 1);
      }
      .lg-select-option:hover,
      .lg-select-option:focus-visible {
        color: #FFFFFF;
      }
      .lg-select-option:active {
        transform: scale(0.975) !important;
      }
      .lg-select-option:disabled {
        opacity: 0.42;
        cursor: not-allowed;
      }
      .lg-select-option svg,
      .lg-select-trigger svg {
        width: 1em;
        height: 1em;
        display: block;
      }
      body[data-stage-backdrop="light"] .lg-select-trigger,
      body[data-stage-backdrop="light"] .lg-select-option {
        color: #0f172a;
        text-shadow: none;
      }
      body[data-stage-backdrop="light"] .lg-select-option:hover,
      body[data-stage-backdrop="light"] .lg-select-option:focus-visible {
        color: #020617;
      }
      body[data-stage-backdrop="light"] .lg-select-list::-webkit-scrollbar-thumb {
        background: rgba(15, 23, 42, 0.25);
      }
    `;
    document.head.appendChild(style);
  }

  constructor(
    private readonly container: HTMLElement,
    options: SelectMenuOptions
  ) {
    const opts = options.options?.length
      ? options.options
      : [
          {
            value: "crown",
            label: "Crown Glass",
            description: "η 1.52 · Crisp daylight",
          },
          {
            value: "sapphire",
            label: "Sapphire",
            description: "η 1.77 · Deep prism",
          },
          {
            value: "diamond",
            label: "Diamond",
            description: "η 2.42 · Maximum bend",
          },
        ];

    const idx = options.value
      ? opts.findIndex((o) => o.value === options.value)
      : 0;
    this.selectedIndex = idx >= 0 ? idx : 0;
    this.focusedIndex = this.selectedIndex;

    this.cfg = {
      options: opts,
      value: opts[this.selectedIndex]?.value ?? "",
      placeholder: options.placeholder ?? "Select option…",
      width: Math.max(180, Math.min(420, options.width ?? 252)),
      height: Math.max(40, Math.min(64, options.height ?? 46)),
      maxHeight: Math.max(120, Math.min(400, options.maxHeight ?? 252)),
      open: options.open ?? false,
      accentColor: options.accentColor ?? "#818cf8",
      refractiveIndex: options.refractiveIndex ?? 1.68,
      glassThickness: options.glassThickness ?? 92,
      bezelWidth: options.bezelWidth ?? 24,
      refractionScale: options.refractionScale ?? 1.38,
      specularAlpha: options.specularAlpha ?? 0.65,
      aberration: options.aberration ?? 0.45,
      ariaLabel: options.ariaLabel ?? "Select option",
      onChange: options.onChange ?? (() => {}),
      onOpenChange: options.onOpenChange ?? (() => {}),
    };

    this.reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const motionDiv = this.reducedMotion ? 40 : 1;

    this.isOpen = this.cfg.open;
    const p0 = this.isOpen ? 1 : 0;

    this.spMorph = new Spring(
      p0,
      MENU_LIQUID_SPRINGS.morphOpen[0] / motionDiv,
      MENU_LIQUID_SPRINGS.morphOpen[1]
    );
    this.spRefr = new Spring(
      0.92,
      MENU_LIQUID_SPRINGS.refr[0] / motionDiv,
      MENU_LIQUID_SPRINGS.refr[1]
    );
    this.spPressSquish = new Spring(
      0,
      MENU_LIQUID_SPRINGS.pressSquish[0] / motionDiv,
      MENU_LIQUID_SPRINGS.pressSquish[1]
    );
    this.spStretchX = new Spring(
      0,
      MENU_LIQUID_SPRINGS.stretch[0] / motionDiv,
      MENU_LIQUID_SPRINGS.stretch[1]
    );
    this.spStretchY = new Spring(
      0,
      MENU_LIQUID_SPRINGS.stretch[0] / motionDiv,
      MENU_LIQUID_SPRINGS.stretch[1]
    );
    this.spTiltX = new Spring(
      0,
      MENU_LIQUID_SPRINGS.tilt[0] / motionDiv,
      MENU_LIQUID_SPRINGS.tilt[1]
    );
    this.spTiltY = new Spring(
      0,
      MENU_LIQUID_SPRINGS.tilt[0] / motionDiv,
      MENU_LIQUID_SPRINGS.tilt[1]
    );
    this.spTransX = new Spring(
      0,
      MENU_LIQUID_SPRINGS.trans[0] / motionDiv,
      MENU_LIQUID_SPRINGS.trans[1]
    );
    this.spTransY = new Spring(
      0,
      MENU_LIQUID_SPRINGS.trans[0] / motionDiv,
      MENU_LIQUID_SPRINGS.trans[1]
    );
    this.spHoverGlow = new Spring(
      0,
      MENU_LIQUID_SPRINGS.glow[0] / motionDiv,
      MENU_LIQUID_SPRINGS.glow[1]
    );
    this.spChevron = new Spring(
      this.isOpen ? 180 : 0,
      MENU_LIQUID_SPRINGS.chevron[0] / motionDiv,
      MENU_LIQUID_SPRINGS.chevron[1]
    );
    this.spHighlightY = new Spring(
      6,
      MENU_LIQUID_SPRINGS.highlightY[0] / motionDiv,
      MENU_LIQUID_SPRINGS.highlightY[1]
    );
    this.spHighlightH = new Spring(
      38,
      MENU_LIQUID_SPRINGS.highlightH[0] / motionDiv,
      MENU_LIQUID_SPRINGS.highlightH[1]
    );
    this.spHighlightAlpha = new Spring(
      0,
      MENU_LIQUID_SPRINGS.highlightAlpha[0] / motionDiv,
      MENU_LIQUID_SPRINGS.highlightAlpha[1]
    );
    this.spHighlightStretch = new Spring(
      1,
      MENU_LIQUID_SPRINGS.highlightStretch[0] / motionDiv,
      MENU_LIQUID_SPRINGS.highlightStretch[1]
    );

    this.onDocPointerDownBound = (e: PointerEvent) => {
      if (this.isDestroyed || !this.isOpen) return;
      if (!this.shell.contains(e.target as Node)) {
        this.close();
      }
    };

    this.onWinPointerUpBound = () => {
      if (!this.isTriggerPressed || this.isDestroyed) return;
      this.isTriggerPressed = false;
      this.spPressSquish.setTarget(0);
      this.spRefr.setTarget(this.isHovered ? 1.08 : 0.92);
      this._kick();
    };

    LiquidGlassSelectMenu._injectStyles();
    this._buildDOM();
    this._measureExpandedHeight();
    this._syncSelectionUI();
    this._applyVisuals(
      p0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      this.isOpen ? 180 : 0,
      6,
      38,
      0,
      1
    );
    this._buildFilter();
    this._bindEvents();
  }

  private _buildDOM(): void {
    const { width, height, maxHeight, accentColor } = this.cfg;

    css(this.container, {
      position: "relative",
      display: "inline-block",
      width: `${width}px`,
      height: `${height}px`,
      maxWidth: "100%",
      boxSizing: "content-box",
    });
    this.container.innerHTML = "";
    this.optionEls = [];

    const shell = document.createElement("div");
    shell.className = "lg-select-shell";
    css(shell, {
      position: "absolute",
      top: "0",
      left: "50%",
      transformOrigin: "top center",
      width: `${width}px`,
      height: `${height}px`,
      borderRadius: `${height / 2}px`,
      overflow: "hidden",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(14,16,30,0.34) 100%)",
      boxShadow:
        "0 20px 46px rgba(0, 0, 0, 0.42), inset 0 1px 1.5px rgba(255, 255, 255, 0.56), inset 0 -1px 1px rgba(0, 0, 0, 0.22)",
      zIndex: "45",
      isolation: "isolate",
      transformStyle: "flat",
      willChange: "width, height, border-radius, transform, box-shadow",
    });

    const lensEl = document.createElement("div");
    lensEl.setAttribute("aria-hidden", "true");
    css(lensEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "1",
    });
    if (!LiquidGlassSelectMenu.useBackdrop) {
      lensEl.style.backdropFilter = "blur(14px) saturate(180%) brightness(1.06)";
      (lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        "blur(14px) saturate(180%) brightness(1.06)";
    }

    const rimEl = document.createElement("div");
    rimEl.setAttribute("aria-hidden", "true");
    css(rimEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
      border: "1px solid rgba(255, 255, 255, 0.16)",
      background:
        "radial-gradient(circle at 50% 0%, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.03) 48%, transparent 78%)",
    });

    const content = document.createElement("div");
    css(content, {
      position: "relative",
      zIndex: "3",
      width: "100%",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
    });

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "lg-select-trigger";
    trigger.setAttribute("role", "combobox");
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", String(this.isOpen));
    trigger.setAttribute("aria-label", this.cfg.ariaLabel);
    css(trigger, {
      height: `${height}px`,
      flexShrink: "0",
    });

    const left = document.createElement("span");
    css(left, {
      display: "inline-flex",
      alignItems: "center",
      gap: "9px",
      minWidth: "0",
      flex: "1",
      pointerEvents: "none",
    });

    const ico = document.createElement("span");
    css(ico, {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      color: accentColor,
      fontSize: "14px",
      flexShrink: "0",
    });

    const label = document.createElement("span");
    css(label, {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    });
    left.append(ico, label);

    const chev = document.createElement("span");
    chev.setAttribute("aria-hidden", "true");
    chev.innerHTML = CHEVRON_SVG;
    css(chev, {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: "14px",
      color: "rgba(255, 255, 255, 0.8)",
      flexShrink: "0",
      pointerEvents: "none",
      opacity: this.isOpen ? "0.95" : "0.75",
      transform: this.isOpen ? "rotate(180deg)" : "rotate(0deg)",
      willChange: "transform, opacity",
    });
    trigger.append(left, chev);

    const dividerEl = document.createElement("div");
    dividerEl.setAttribute("aria-hidden", "true");
    css(dividerEl, {
      width: "calc(100% - 20px)",
      height: "1px",
      flexShrink: "0",
      opacity: this.isOpen ? "1" : "0",
      background:
        "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.26) 22%, rgba(255,255,255,0.26) 78%, transparent 100%)",
      pointerEvents: "none",
    });

    const listEl = document.createElement("div");
    listEl.className = "lg-select-list";
    listEl.setAttribute("role", "listbox");
    listEl.setAttribute("aria-label", `${this.cfg.ariaLabel} options`);
    css(listEl, {
      position: "relative",
      width: `${width}px`,
      maxHeight: `${maxHeight}px`,
      overflowY: "auto",
      padding: "6px 8px 10px",
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      boxSizing: "border-box",
      pointerEvents: this.isOpen ? "auto" : "none",
    });

    const highlightEl = document.createElement("div");
    highlightEl.setAttribute("aria-hidden", "true");
    css(highlightEl, {
      position: "absolute",
      left: "8px",
      right: "8px",
      top: "0",
      height: "38px",
      borderRadius: "11px",
      pointerEvents: "none",
      zIndex: "0",
      opacity: "0",
      willChange: "transform, height, opacity",
      background: `color-mix(in srgb, ${accentColor} 24%, rgba(255, 255, 255, 0.12))`,
      boxShadow: `inset 0 1px 0 rgba(255,255,255,0.34), 0 0 16px color-mix(in srgb, ${accentColor} 22%, transparent)`,
    });
    listEl.appendChild(highlightEl);
    this.listEl = listEl;
    this.highlightEl = highlightEl;
    this._rebuildOptionRows(false);

    const placeholderSvg = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg"
    );
    placeholderSvg.setAttribute("aria-hidden", "true");
    css(placeholderSvg as unknown as HTMLElement, {
      position: "absolute",
      width: "0",
      height: "0",
      overflow: "hidden",
    });

    content.append(trigger, dividerEl, listEl);
    shell.append(lensEl, rimEl, content, placeholderSvg);
    this.container.appendChild(shell);

    this.shell = shell;
    this.lensEl = lensEl;
    this.rimEl = rimEl;
    this.contentEl = content;
    this.triggerBtn = trigger;
    this.triggerIconEl = ico;
    this.triggerLabelEl = label;
    this.chevronEl = chev;
    this.dividerEl = dividerEl;
    this.listEl = listEl;
    this.highlightEl = highlightEl;
  }

  private _rebuildOptionRows(bindEvents: boolean): void {
    this.optionEls.forEach((btn) => btn.remove());
    const { accentColor } = this.cfg;

    this.optionEls = this.cfg.options.map((opt, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lg-select-option";
      btn.setAttribute("role", "option");
      btn.disabled = Boolean(opt.disabled);
      btn.dataset.index = String(idx);
      btn.tabIndex = this.isOpen ? 0 : -1;

      const delay = this.isOpen ? idx * 28 : 0;
      css(btn, {
        opacity: this.isOpen ? "1" : "0",
        transform: this.isOpen
          ? "translateY(0) scale(1)"
          : "translateY(8px) scale(0.96)",
        transitionDelay: `${delay}ms`,
      });

      const textGroup = document.createElement("span");
      css(textGroup, {
        display: "flex",
        alignItems: "center",
        gap: "9px",
        minWidth: "0",
        flex: "1",
        pointerEvents: "none",
      });

      if (opt.icon) {
        const optIco = document.createElement("span");
        optIco.innerHTML = opt.icon;
        css(optIco, {
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "13px",
          opacity: "0.9",
          flexShrink: "0",
        });
        textGroup.appendChild(optIco);
      }

      const labels = document.createElement("span");
      css(labels, {
        display: "flex",
        flexDirection: "column",
        minWidth: "0",
      });

      const primary = document.createElement("span");
      primary.textContent = opt.label;
      css(primary, {
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      });
      labels.appendChild(primary);

      if (opt.description) {
        const sub = document.createElement("span");
        sub.textContent = opt.description;
        css(sub, {
          fontSize: "11px",
          color: "rgba(255, 255, 255, 0.58)",
          marginTop: "2px",
        });
        labels.appendChild(sub);
      }

      textGroup.appendChild(labels);

      const check = document.createElement("span");
      check.className = "lg-select-check";
      check.innerHTML = CHECK_SVG;
      css(check, {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: "14px",
        color: accentColor,
        opacity: "0",
        flexShrink: "0",
        pointerEvents: "none",
      });

      btn.append(textGroup, check);
      this.listEl.appendChild(btn);
      if (bindEvents) this._bindOptionEvents(btn, idx);
      return btn;
    });
  }

  private _bindOptionEvents(btn: HTMLButtonElement, idx: number): void {
    btn.addEventListener("pointerenter", () => {
      if (this.isDestroyed || !this.isOpen) return;
      if (!this.cfg.options[idx]?.disabled) {
        this._focusHighlightOnOption(idx, false);
      }
    });
    btn.addEventListener("focus", () => {
      if (this.isDestroyed || !this.isOpen) return;
      this.focusedIndex = idx;
      const isKeyboardFocus = btn.matches?.(":focus-visible") ?? true;
      this._focusHighlightOnOption(idx, isKeyboardFocus);
    });
    btn.addEventListener("pointerdown", () => {
      if (this.isDestroyed || !this.isOpen) return;
      this.spPressSquish.setTarget(0.32);
      this.spRefr.setTarget(1.28);
      this._kick();
    });
    btn.addEventListener("click", () => {
      if (this.isDestroyed || this.cfg.options[idx]?.disabled) return;
      this.spPressSquish.setValue(0.36);
      this.spPressSquish.setTarget(0);
      this.selectIndex(idx);
    });
  }

  private _measureExpandedHeight(): void {
    const fallbackListH =
      this.cfg.options.reduce(
        (sum, opt) => sum + (opt.description ? 50 : 38),
        0
      ) +
      Math.max(0, this.cfg.options.length - 1) * 2 +
      16;
    const rawListH =
      this.listEl.scrollHeight > 16 ? this.listEl.scrollHeight : fallbackListH;
    const cappedListH = Math.min(this.cfg.maxHeight, rawListH);
    this.expandedHeight = this.cfg.height + 1 + cappedListH;
  }

  private async _buildFilter(): Promise<void> {
    const token = ++this.filterBuildToken;
    const W = Math.max(80, Math.round(this.cfg.width));
    const H = Math.max(40, Math.round(this.expandedHeight));

    const opts: ResolvedSurfaceFilterOptions = {
      shape: "card",
      cornerSmoothing: 2.0,
      domeCurvature: 3.4,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: this.cfg.bezelWidth,
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 2.2, saturation: 1.88, brightness: 1.04 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeEl = document.createElement("div");
    fakeEl.style.borderRadius = "20px";
    Object.defineProperty(fakeEl, "getBoundingClientRect", {
      value: () => ({
        width: W,
        height: H,
        top: 0,
        left: 0,
        right: W,
        bottom: H,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }),
    });

    const result = await buildGlassFilterAsync(fakeEl, opts);
    if (this.isDestroyed || token !== this.filterBuildToken) {
      releaseFilterResult(result);
      return;
    }

    releaseFilterResult(this.filter);
    this.filter = result;

    const placeholder = this.shell.querySelector("svg:last-child");
    if (placeholder) placeholder.replaceWith(result.svg);
    else this.shell.appendChild(result.svg);

    if (LiquidGlassSelectMenu.useBackdrop) {
      const ref = `url(#${result.id})`;
      this.lensEl.style.backdropFilter = ref;
      (this.lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        ref;
    }

    this.lastFilterW = 0;
    this.lastFilterH = 0;
    this._applyVisuals(
      this.spMorph.getValue(),
      this.spMorph.getVelocity(),
      this.spPressSquish.getValue(),
      this.spStretchX.getValue(),
      this.spStretchY.getValue(),
      this.spTiltX.getValue(),
      this.spTiltY.getValue(),
      this.spTransX.getValue(),
      this.spTransY.getValue(),
      this.spHoverGlow.getValue(),
      this.spChevron.getValue(),
      this.spHighlightY.getValue(),
      this.spHighlightH.getValue(),
      this.spHighlightAlpha.getValue(),
      this.spHighlightStretch.getValue()
    );
    this._kick();
  }

  private _applyVisuals(
    p: number,
    morphVel: number,
    pressSquish: number,
    stretchX: number,
    stretchY: number,
    tiltX: number,
    tiltY: number,
    tx: number,
    ty: number,
    hoverGlow: number,
    chevDeg: number,
    hiY: number,
    hiH: number,
    hiAlpha: number,
    hiStretchY = 1
  ): void {
    const geom = computeMenuMorphGeometry({
      morphProgress: p,
      morphVelocity: morphVel,
      triggerWidth: this.cfg.width,
      triggerHeight: this.cfg.height,
      menuWidth: this.cfg.width,
      expandedHeight: this.expandedHeight,
      triggerRadius: this.cfg.height / 2,
      menuRadius: 20,
    });

    this.shell.style.width = `${geom.width.toFixed(2)}px`;
    this.shell.style.height = `${geom.height.toFixed(2)}px`;
    this.shell.style.borderRadius = `${geom.borderRadius.toFixed(2)}px`;

    const { pressSx, pressSy, dragMajor, dragMinor, angleDeg } =
      computeFluidElasticDeform({
        baseScale: 1,
        pressDepth: pressSquish,
        stretchX: stretchX + geom.morphStretchX,
        stretchY: stretchY + geom.morphStretchY,
        elasticity: 1,
      });

    const elasticTransform =
      Math.abs(dragMajor - dragMinor) > 0.0005 && Math.abs(angleDeg) > 0.01
        ? `rotate(${angleDeg.toFixed(2)}deg) scale(${dragMajor.toFixed(
            4
          )}, ${dragMinor.toFixed(4)}) rotate(${(-angleDeg).toFixed(2)}deg)`
        : `scale(${dragMajor.toFixed(4)}, ${dragMinor.toFixed(4)})`;

    this.shell.style.transform = `translateX(-50%) perspective(1000px) translate3d(${tx.toFixed(
      2
    )}px, ${ty.toFixed(2)}px, 0) rotateX(${tiltX.toFixed(
      2
    )}deg) rotateY(${tiltY.toFixed(2)}deg) ${elasticTransform} scale(${pressSx.toFixed(
      4
    )}, ${pressSy.toFixed(4)})`;

    const clampedOpen = Math.max(0, Math.min(1, p));
    this.dividerEl.style.opacity = Math.min(1, geom.dividerOpacity * 6.5).toFixed(
      3
    );
    this.chevronEl.style.transform = `rotate(${chevDeg.toFixed(2)}deg)`;
    this.chevronEl.style.opacity = (0.74 + clampedOpen * 0.24).toFixed(3);

    const glow = computeCardHoverGlow(
      Math.max(hoverGlow, clampedOpen * 0.35),
      20 - Math.min(4, ty * 0.35),
      44 + hoverGlow * 14 + clampedOpen * 8,
      0.38 + hoverGlow * 0.06,
      this.cfg.specularAlpha,
      1
    );
    const prismAlpha = Math.min(0.28, Math.max(0, this.cfg.aberration) * 0.16);
    this.shell.style.boxShadow =
      prismAlpha > 0.005
        ? `${glow.boxShadow}, inset 1.2px 0 7px rgba(56, 189, 248, ${prismAlpha.toFixed(
            3
          )}), inset -1.2px 0 7px rgba(192, 132, 252, ${prismAlpha.toFixed(3)})`
        : glow.boxShadow;

    const rimOpacity = (0.26 + glow.innerOpacityBoost * 0.2).toFixed(3);
    const spotX = (50 + this.aimNx * 34).toFixed(1);
    const spotY = (14 + (this.aimNy + 0.5) * 32).toFixed(1);
    this.rimEl.style.background = `radial-gradient(circle at ${spotX}% ${spotY}%, rgba(255,255,255,${rimOpacity}) 0%, rgba(255,255,255,0.04) 48%, transparent 78%)`;

    const safeHiAlpha = Math.max(0, Math.min(1, hiAlpha)) * clampedOpen;
    const safeHiSy = Math.max(0.88, Math.min(1.22, hiStretchY));
    const safeHiSx = 1 - (safeHiSy - 1) * 0.25;
    this.highlightEl.style.transform = `translate3d(0, ${hiY.toFixed(
      2
    )}px, 0) scale(${safeHiSx.toFixed(4)}, ${safeHiSy.toFixed(4)})`;
    this.highlightEl.style.height = `${Math.max(24, hiH).toFixed(2)}px`;
    this.highlightEl.style.opacity = safeHiAlpha.toFixed(3);

    if (this.filter) {
      this.filter.setSpecularLight(this.aimNx * 0.85, this.aimNy * 0.75 - 0.25);
      this.filter.setSpecularAlpha(glow.specularAlpha);

      const rw = Math.round(geom.width);
      const rh = Math.round(geom.height);
      if (
        Math.abs(rw - this.lastFilterW) >= 1 ||
        Math.abs(rh - this.lastFilterH) >= 1
      ) {
        this.filter.syncBounds(rw, rh);
        this.lastFilterW = rw;
        this.lastFilterH = rh;
      }
    }
  }

  private _focusHighlightOnOption(idx: number | null, fromKeyboard = false): void {
    if (idx === null || !this.isOpen) {
      this.spHighlightAlpha.setTarget(0);
      this._kick();
      return;
    }
    const btn = this.optionEls[idx];
    if (!btn) return;

    const top = btn.offsetTop || 6 + idx * 46;
    const height = btn.offsetHeight || 38;
    if (this.spHighlightAlpha.getValue() < 0.06) {
      this.spHighlightY.setValue(top);
      this.spHighlightH.setValue(height);
    } else if (!this.reducedMotion) {
      this.spHighlightStretch.setValue(1.08);
    }
    this.spHighlightY.setTarget(top);
    this.spHighlightH.setTarget(height);
    this.spHighlightAlpha.setTarget(1);

    if (fromKeyboard && !this.reducedMotion) {
      const ny =
        this.cfg.options.length > 1
          ? (idx / (this.cfg.options.length - 1)) * 1.4 - 0.5
          : 0;
      this.aimNx = 0;
      this.aimNy = Math.max(-0.85, Math.min(0.85, ny));
      this.spTiltX.setTarget(this.aimNy * -2.6);
      this.spTiltY.setTarget(0);
      this.spTransY.setTarget(this.aimNy * 2.2);
      this.spRefr.setValue(1.18);
      this.spRefr.setTarget(1.04);
    }
    this._kick();
  }

  private _syncOptionsReveal(open: boolean): void {
    this.triggerBtn.setAttribute("aria-expanded", String(open));
    this.listEl.style.pointerEvents = open ? "auto" : "none";
    if (!open) {
      this._focusHighlightOnOption(null);
    }

    this.optionEls.forEach((btn, idx) => {
      btn.tabIndex = open ? 0 : -1;
      btn.style.transitionDuration = open
        ? "0.16s, 0.24s, 0.32s"
        : "0.12s, 0.13s, 0.14s";
      btn.style.transitionDelay = open ? `${idx * 28}ms` : "0ms";
      btn.style.opacity = open ? "1" : "0";
      btn.style.transform = open
        ? "translateY(0) scale(1)"
        : "translateY(7px) scale(0.96)";
    });
  }

  private _syncSelectionUI(): void {
    const active = this.cfg.options[this.selectedIndex];
    if (active) {
      this.triggerLabelEl.textContent = active.label;
      this.triggerIconEl.innerHTML =
        active.icon ?? '<i class="fa-solid fa-layer-group"></i>';
    } else {
      this.triggerLabelEl.textContent = this.cfg.placeholder;
      this.triggerIconEl.innerHTML =
        '<i class="fa-solid fa-layer-group"></i>';
    }

    this.optionEls.forEach((btn, idx) => {
      const selected = idx === this.selectedIndex;
      btn.setAttribute("aria-selected", String(selected));
      btn.style.color = selected ? "#FFFFFF" : "rgba(255, 255, 255, 0.86)";
      const check = btn.querySelector<HTMLElement>(".lg-select-check");
      if (check) check.style.opacity = selected ? "1" : "0";
    });
  }

  private _bindEvents(): void {
    this.triggerBtn.addEventListener("pointerdown", (e: PointerEvent) => {
      if (this.isDestroyed || e.button !== 0) return;
      this.isTriggerPressed = true;
      this.spPressSquish.setTarget(0.65);
      this.spRefr.setTarget(1.36);
      this._kick();
    });

    this.triggerBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.isTriggerPressed = false;
      this.spPressSquish.setTarget(0);
      if (this.isOpen) this.close();
      else this.open();
    });

    this.triggerBtn.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        if (!this.isOpen) {
          e.preventDefault();
          this.open();
        }
      } else if (e.key === "Escape" && this.isOpen) {
        e.preventDefault();
        this.close();
      }
    });

    this.shell.addEventListener("pointerenter", () => {
      if (this.isDestroyed) return;
      this.isHovered = true;
      this.spHoverGlow.setTarget(1);
      if (!this.isTriggerPressed) this.spRefr.setTarget(1.08);
      this._kick();
    });

    this.shell.addEventListener("pointermove", (e: PointerEvent) => {
      if (this.isDestroyed) return;
      const rect = this.shell.getBoundingClientRect();
      const nx = Math.max(
        -1,
        Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2)
      );
      const ny = Math.max(
        -1,
        Math.min(1, ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2)
      );
      this.aimNx = nx;
      this.aimNy = ny;

      if (!this.reducedMotion) {
        this.spTiltX.setTarget(ny * -3.4);
        this.spTiltY.setTarget(nx * 3.4);
        this.spTransX.setTarget(nx * 3.8);
        this.spTransY.setTarget(ny * 3.0);
        this.spStretchX.setTarget(nx * 0.22);
        this.spStretchY.setTarget(ny * 0.22);
      }
      this._kick();
    });

    this.shell.addEventListener("pointerleave", () => {
      if (this.isDestroyed) return;
      this.isHovered = false;
      this.aimNx = 0;
      this.aimNy = -0.25;
      this.spTiltX.setTarget(0);
      this.spTiltY.setTarget(0);
      this.spTransX.setTarget(0);
      this.spTransY.setTarget(0);
      this.spStretchX.setTarget(0);
      this.spStretchY.setTarget(0);
      this.spHoverGlow.setTarget(0);
      if (!this.isTriggerPressed) this.spRefr.setTarget(0.92);
      this._focusHighlightOnOption(this.isOpen ? this.selectedIndex : null);
      this._kick();
    });

    this.listEl.addEventListener("pointerleave", () => {
      if (this.isOpen && !this.listEl.contains(document.activeElement)) {
        this._focusHighlightOnOption(this.selectedIndex);
      }
    });

    this.optionEls.forEach((btn, idx) => {
      this._bindOptionEvents(btn, idx);
    });

    this.shell.addEventListener("keydown", (e: KeyboardEvent) => {
      if (this.isDestroyed || !this.isOpen) return;
      if (e.key === "Escape") {
        e.preventDefault();
        this.close();
        this.triggerBtn.focus({ preventScroll: true });
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        this._moveFocus(1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        this._moveFocus(-1);
      } else if (e.key === "Home") {
        e.preventDefault();
        this._focusOption(0);
      } else if (e.key === "End") {
        e.preventDefault();
        this._focusOption(this.optionEls.length - 1);
      }
    });

    document.addEventListener("pointerdown", this.onDocPointerDownBound);
    window.addEventListener("pointerup", this.onWinPointerUpBound);
    window.addEventListener("pointercancel", this.onWinPointerUpBound);

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.isDestroyed) return;
        const prevH = this.expandedHeight;
        this._measureExpandedHeight();
        if (Math.abs(this.expandedHeight - prevH) > 2) {
          this._buildFilter();
        }
      });
      this.resizeObserver.observe(this.container);
      this.resizeObserver.observe(this.listEl);
    }
  }

  private _moveFocus(delta: number): void {
    const count = this.optionEls.length;
    if (!count) return;
    let next = (this.focusedIndex + delta + count) % count;
    let tries = 0;
    while (this.cfg.options[next]?.disabled && tries < count) {
      next = (next + delta + count) % count;
      tries++;
    }
    this._focusOption(next);
  }

  private _focusOption(idx: number): void {
    const btn = this.optionEls[idx];
    if (!btn || btn.disabled) return;
    this.focusedIndex = idx;
    btn.focus({ preventScroll: true });
    this._focusHighlightOnOption(idx, true);
  }

  public open(): void {
    if (this.isOpen || this.isDestroyed) return;
    const prevH = this.expandedHeight;
    this._measureExpandedHeight();
    if (Math.abs(this.expandedHeight - prevH) > 2) {
      this._buildFilter();
    }

    this.isOpen = true;
    this.cfg.open = true;
    const motionDiv = this.reducedMotion ? 40 : 1;
    this.spMorph.setPhysics(
      MENU_LIQUID_SPRINGS.morphOpen[0] / motionDiv,
      MENU_LIQUID_SPRINGS.morphOpen[1]
    );
    this.spMorph.setTarget(1);
    this.spChevron.setTarget(180);
    this.spPressSquish.setValue(-0.22);
    this.spPressSquish.setTarget(0);
    this.spRefr.setValue(1.48);
    this.spRefr.setTarget(this.isHovered ? 1.08 : 0.92);
    this._syncOptionsReveal(true);
    this._focusHighlightOnOption(this.selectedIndex, false);
    this.cfg.onOpenChange(true);
    this._kick();
  }

  public close(): void {
    if (!this.isOpen || this.isDestroyed) return;
    this.isOpen = false;
    this.cfg.open = false;
    const motionDiv = this.reducedMotion ? 40 : 1;
    this.spMorph.setPhysics(
      MENU_LIQUID_SPRINGS.morphClose[0] / motionDiv,
      MENU_LIQUID_SPRINGS.morphClose[1]
    );
    this.spMorph.setTarget(0);
    this.spChevron.setTarget(0);
    this.spPressSquish.setValue(0.14);
    this.spPressSquish.setTarget(0);
    this.spRefr.setValue(1.26);
    this.spRefr.setTarget(this.isHovered ? 1.08 : 0.92);
    this._syncOptionsReveal(false);
    this.cfg.onOpenChange(false);
    this._kick();
  }

  public selectIndex(idx: number): void {
    const opt = this.cfg.options[idx];
    if (!opt || opt.disabled) return;
    const changed = idx !== this.selectedIndex;
    this.selectedIndex = idx;
    this.focusedIndex = idx;
    this._syncSelectionUI();
    this.close();
    if (changed) {
      this.cfg.onChange(opt, idx);
    }
  }

  public getValue(): string {
    return this.cfg.options[this.selectedIndex]?.value ?? "";
  }

  private _kick(): void {
    if (this.rafId === null && !this.isDestroyed) {
      this.lastFrameTime = performance.now();
      this.rafId = requestAnimationFrame((now) => this._loop(now));
    }
  }

  private _loop(now = performance.now()): void {
    if (this.isDestroyed) return;
    const rawDt = Math.max(
      0.004,
      Math.min(0.12, (now - this.lastFrameTime) / 1000 || 0.016)
    );
    this.lastFrameTime = now;
    const subSteps = Math.max(1, Math.ceil(rawDt / 0.016));
    const dt = rawDt / subSteps;

    let p = this.spMorph.getValue();
    let morphVel = this.spMorph.getVelocity();
    let refr = this.spRefr.getValue();
    let pressSquish = this.spPressSquish.getValue();
    let stretchX = this.spStretchX.getValue();
    let stretchY = this.spStretchY.getValue();
    let tiltX = this.spTiltX.getValue();
    let tiltY = this.spTiltY.getValue();
    let tx = this.spTransX.getValue();
    let ty = this.spTransY.getValue();
    let hoverGlow = this.spHoverGlow.getValue();
    let chevDeg = this.spChevron.getValue();
    let hiY = this.spHighlightY.getValue();
    let hiStretchY = this.spHighlightStretch.getValue();
    let hiH = this.spHighlightH.getValue();
    let hiAlpha = this.spHighlightAlpha.getValue();

    for (let i = 0; i < subSteps; i++) {
      p = this.spMorph.update(dt);
      morphVel = this.spMorph.getVelocity();
      refr = this.spRefr.update(dt);
      pressSquish = this.spPressSquish.update(dt);
      stretchX = this.spStretchX.update(dt);
      stretchY = this.spStretchY.update(dt);
      tiltX = this.spTiltX.update(dt);
      tiltY = this.spTiltY.update(dt);
      tx = this.spTransX.update(dt);
      ty = this.spTransY.update(dt);
      hoverGlow = this.spHoverGlow.update(dt);
      chevDeg = this.spChevron.update(dt);
      hiY = this.spHighlightY.update(dt);
      const hiVel = this.spHighlightY.getVelocity();
      const { scaleY: hiTargetSy } = computeMenuHighlightStretch(hiVel);
      this.spHighlightStretch.setTarget(hiTargetSy);
      hiStretchY = this.spHighlightStretch.update(dt);
      hiH = this.spHighlightH.update(dt);
      hiAlpha = this.spHighlightAlpha.update(dt);
    }

    this._applyVisuals(
      p,
      morphVel,
      pressSquish,
      stretchX,
      stretchY,
      tiltX,
      tiltY,
      tx,
      ty,
      hoverGlow,
      chevDeg,
      hiY,
      hiH,
      hiAlpha,
      hiStretchY
    );

    if (this.filter) {
      const dispSpread = this.filter.isChromatic
        ? Math.min(0.36, this.cfg.aberration * 0.14)
        : 0;
      const { scaleR, scaleG, scaleB } = computeChromaticScales(
        this.filter.maxDisp * this.cfg.refractionScale * refr,
        this.filter.maxSafeScale,
        dispSpread
      );
      this.filter.mapElG?.setAttribute("scale", scaleG.toFixed(3));
      if (this.filter.isChromatic) {
        this.filter.mapElR?.setAttribute("scale", scaleR.toFixed(3));
        this.filter.mapElB?.setAttribute("scale", scaleB.toFixed(3));
        const { dx, dy } = computeChromaticOffsetShift(
          this.aimNx * 0.85,
          this.aimNy * 0.75 + morphVel * 0.12,
          this.cfg.aberration
        );
        this.filter.offsetR?.setAttribute("dx", (-dx).toFixed(2));
        this.filter.offsetR?.setAttribute("dy", (-dy).toFixed(2));
        this.filter.offsetB?.setAttribute("dx", dx.toFixed(2));
        this.filter.offsetB?.setAttribute("dy", dy.toFixed(2));
      }
    }

    const settled =
      this.spMorph.isSettled() &&
      this.spRefr.isSettled() &&
      this.spPressSquish.isSettled() &&
      this.spStretchX.isSettled() &&
      this.spStretchY.isSettled() &&
      this.spTiltX.isSettled() &&
      this.spTiltY.isSettled() &&
      this.spTransX.isSettled() &&
      this.spTransY.isSettled() &&
      this.spHoverGlow.isSettled() &&
      this.spChevron.isSettled() &&
      this.spHighlightY.isSettled() &&
      this.spHighlightH.isSettled() &&
      this.spHighlightAlpha.isSettled() &&
      this.spHighlightStretch.isSettled();

    this.rafId =
      settled || this.isDestroyed
        ? null
        : requestAnimationFrame((t) => this._loop(t));
  }

  public updateOptions(partial: Partial<SelectMenuOptions>): void {
    if (this.isDestroyed) return;

    const prevW = this.cfg.width;
    const prevH = this.cfg.height;
    const prevMaxH = this.cfg.maxHeight;
    const prevOptics = `${this.cfg.refractiveIndex}|${this.cfg.glassThickness}|${this.cfg.bezelWidth}|${this.cfg.refractionScale}|${this.cfg.specularAlpha}|${this.cfg.aberration}`;

    let optionsChanged = false;
    if (partial.options !== undefined && partial.options.length > 0) {
      this.cfg.options = partial.options.map((o) => ({ ...o }));
      optionsChanged = true;
    }
    if (partial.placeholder !== undefined) this.cfg.placeholder = partial.placeholder;
    if (partial.width !== undefined) {
      this.cfg.width = Math.max(180, Math.min(420, partial.width));
    }
    if (partial.height !== undefined) {
      this.cfg.height = Math.max(40, Math.min(64, partial.height));
    }
    if (partial.maxHeight !== undefined) {
      this.cfg.maxHeight = Math.max(120, Math.min(400, partial.maxHeight));
    }
    if (partial.accentColor !== undefined) {
      this.cfg.accentColor = partial.accentColor;
    }
    if (partial.refractiveIndex !== undefined) {
      this.cfg.refractiveIndex = partial.refractiveIndex;
    }
    if (partial.glassThickness !== undefined) {
      this.cfg.glassThickness = partial.glassThickness;
    }
    if (partial.bezelWidth !== undefined) {
      this.cfg.bezelWidth = partial.bezelWidth;
    }
    if (partial.refractionScale !== undefined) {
      this.cfg.refractionScale = partial.refractionScale;
    }
    if (partial.specularAlpha !== undefined) {
      this.cfg.specularAlpha = partial.specularAlpha;
    }
    if (partial.aberration !== undefined) {
      this.cfg.aberration = partial.aberration;
    }
    if (partial.ariaLabel !== undefined) this.cfg.ariaLabel = partial.ariaLabel;
    if (partial.onChange !== undefined) this.cfg.onChange = partial.onChange;
    if (partial.onOpenChange !== undefined) {
      this.cfg.onOpenChange = partial.onOpenChange;
    }

    if (partial.value !== undefined) {
      const idx = this.cfg.options.findIndex((o) => o.value === partial.value);
      this.selectedIndex = idx >= 0 ? idx : 0;
      this.focusedIndex = this.selectedIndex;
      this.cfg.value = this.cfg.options[this.selectedIndex]?.value ?? "";
    } else if (optionsChanged) {
      const idx = this.cfg.options.findIndex((o) => o.value === this.cfg.value);
      this.selectedIndex = idx >= 0 ? idx : 0;
      this.focusedIndex = this.selectedIndex;
      this.cfg.value = this.cfg.options[this.selectedIndex]?.value ?? "";
    }

    const { width, height, maxHeight, accentColor } = this.cfg;
    css(this.container, { width: `${width}px`, height: `${height}px` });
    css(this.triggerBtn, { height: `${height}px` });
    this.triggerBtn.setAttribute("aria-label", this.cfg.ariaLabel);
    this.triggerIconEl.style.color = accentColor;
    css(this.listEl, { width: `${width}px`, maxHeight: `${maxHeight}px` });
    this.listEl.setAttribute("aria-label", `${this.cfg.ariaLabel} options`);
    css(this.highlightEl, {
      background: `color-mix(in srgb, ${accentColor} 24%, rgba(255, 255, 255, 0.12))`,
      boxShadow: `inset 0 1px 0 rgba(255,255,255,0.34), 0 0 16px color-mix(in srgb, ${accentColor} 22%, transparent)`,
    });

    if (optionsChanged) {
      this._rebuildOptionRows(true);
    } else {
      this.optionEls.forEach((btn) => {
        const check = btn.querySelector<HTMLElement>(".lg-select-check");
        if (check) check.style.color = accentColor;
      });
    }

    this._measureExpandedHeight();
    this._syncSelectionUI();

    if (partial.open !== undefined && partial.open !== this.isOpen) {
      if (partial.open) this.open();
      else this.close();
    }

    const nextOptics = `${this.cfg.refractiveIndex}|${this.cfg.glassThickness}|${this.cfg.bezelWidth}|${this.cfg.refractionScale}|${this.cfg.specularAlpha}|${this.cfg.aberration}`;
    if (
      optionsChanged ||
      prevW !== width ||
      prevH !== height ||
      prevMaxH !== maxHeight ||
      prevOptics !== nextOptics
    ) {
      this._buildFilter();
    }

    this._applyVisuals(
      this.spMorph.getValue(),
      this.spMorph.getVelocity(),
      this.spPressSquish.getValue(),
      this.spStretchX.getValue(),
      this.spStretchY.getValue(),
      this.spTiltX.getValue(),
      this.spTiltY.getValue(),
      this.spTransX.getValue(),
      this.spTransY.getValue(),
      this.spHoverGlow.getValue(),
      this.spChevron.getValue(),
      this.spHighlightY.getValue(),
      this.spHighlightH.getValue(),
      this.spHighlightAlpha.getValue(),
      this.spHighlightStretch.getValue()
    );
    this._kick();
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.resizeObserver?.disconnect();
    document.removeEventListener("pointerdown", this.onDocPointerDownBound);
    window.removeEventListener("pointerup", this.onWinPointerUpBound);
    window.removeEventListener("pointercancel", this.onWinPointerUpBound);
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    releaseFilterResult(this.filter);
    this.container.innerHTML = "";
  }
}
