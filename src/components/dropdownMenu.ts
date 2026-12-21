/**
 * LiquidGlassDropdownMenu
 *
 * Liquid-droplet morphing dropdown menu: rests as a compact refractive glass
 * trigger pill and morphs cleanly with underdamped liquid droplet physics
 * into a rounded glass rectangle displaying ONLY the list of items (with zero
 * heading row or section labels). Shares full squash-and-stretch, 3D tilt,
 * chromatic aberration shifting, radial specular tracking, gliding highlight
 * capsule, and staggered reveals with LiquidGlassMenu.
 */

import type {
  DropdownMenuItem,
  DropdownMenuOptions,
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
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
import { isReducedMotionActive } from "../core/PerformanceUtils.ts";
import { Spring } from "../core/Spring.ts";

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

const CHEVRON_SVG =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 6 8 10 12 6"/></svg>';

interface InternalDropdownConfig {
  triggerLabel: string;
  triggerIcon: string;
  items: DropdownMenuItem[];
  open: boolean;
  align: "left" | "center" | "right";
  menuWidth: number;
  accentColor: string;
  refractiveIndex: number;
  glassThickness: number;
  bezelWidth: number;
  refractionScale: number;
  specularAlpha: number;
  aberration: number;
  ariaLabel: string;
  onSelect: (item: DropdownMenuItem, index: number) => void;
  onOpenChange: (open: boolean) => void;
}

export class LiquidGlassDropdownMenu {
  private readonly cfg: InternalDropdownConfig;
  private isOpen: boolean;
  private isHovered = false;
  private isTriggerPressed = false;
  private isDestroyed = false;
  private reducedMotion = false;
  private focusedIndex = 0;
  private triggerWidth = 156;
  private readonly triggerHeight = 46;
  private expandedHeight = 190;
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
  private spHighlightY: Spring;
  private spHighlightH: Spring;
  private spHighlightAlpha: Spring;
  private spHighlightDanger: Spring;
  private spHighlightStretch: Spring;

  private shell!: HTMLElement;
  private lensEl!: HTMLElement;
  private rimEl!: HTMLElement;
  private triggerBtn!: HTMLButtonElement;
  private triggerLeftGroupEl!: HTMLElement;
  private triggerIconEl: HTMLElement | null = null;
  private triggerLabelEl!: HTMLElement;
  private chevronEl!: HTMLElement;
  private listEl!: HTMLElement;
  private highlightEl!: HTMLElement;
  private itemBtns: HTMLButtonElement[] = [];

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
    if (document.getElementById("lg-dropdown-menu-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-dropdown-menu-styles";
    style.textContent = `
      .lg-dd-trigger:focus-visible,
      .lg-dd-item:focus-visible {
        outline: 2px solid #818cf8;
        outline-offset: -2px;
        box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.72);
      }
      .lg-dd-trigger {
        appearance: none;
        border: none;
        background: transparent;
        display: inline-flex;
        align-items: center;
        justify-content: space-between;
        gap: 9px;
        width: 100%;
        height: 46px;
        padding: 0 18px;
        color: #FFFFFF;
        font: 600 13.5px/1 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.36);
        cursor: pointer;
        user-select: none;
        white-space: nowrap;
        -webkit-tap-highlight-color: transparent;
        box-sizing: border-box;
      }
      .lg-dd-divider {
        height: 1px;
        margin: 4px 6px;
        background: linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.16) 18%, rgba(255,255,255,0.16) 82%, transparent 100%);
      }
      .lg-dd-item {
        position: relative;
        z-index: 1;
        appearance: none;
        border: none;
        background: transparent;
        width: 100%;
        padding: 10px 12px;
        border-radius: 10px;
        color: rgba(255, 255, 255, 0.9);
        text-shadow: 0 1px 5px rgba(0, 0, 0, 0.34);
        font: 500 13px/1.2 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        text-align: left;
        cursor: pointer;
        transition:
          color 0.16s ease,
          opacity 0.24s cubic-bezier(0.16, 1, 0.3, 1),
          transform 0.32s cubic-bezier(0.22, 1.32, 0.36, 1);
      }
      .lg-dd-item:hover,
      .lg-dd-item:focus-visible {
        color: #FFFFFF;
      }
      .lg-dd-item:active {
        transform: scale(0.975) !important;
      }
      .lg-dd-item.danger {
        color: #FCA5A5;
      }
      .lg-dd-item.danger:hover,
      .lg-dd-item.danger:focus-visible {
        color: #FEE2E2;
      }
      .lg-dd-item:disabled {
        opacity: 0.42;
        cursor: not-allowed;
      }
      .lg-dd-item svg,
      .lg-dd-trigger svg {
        width: 1em;
        height: 1em;
        display: block;
      }
      body[data-stage-backdrop="light"] .lg-dd-trigger,
      body[data-stage-backdrop="light"] .lg-dd-item {
        color: #0f172a;
        text-shadow: none;
      }
      body[data-stage-backdrop="light"] .lg-dd-trigger > span:last-child {
        color: rgba(15, 23, 42, 0.72) !important;
      }
      body[data-stage-backdrop="light"] .lg-dd-item.danger {
        color: #b91c1c;
      }
      body[data-stage-backdrop="light"] .lg-dd-divider {
        background: linear-gradient(90deg, transparent 0%, rgba(15, 23, 42, 0.16) 18%, rgba(15, 23, 42, 0.16) 82%, transparent 100%);
      }
    `;
    document.head.appendChild(style);
  }

  constructor(
    private readonly container: HTMLElement,
    options: DropdownMenuOptions
  ) {
    const items = options.items?.length
      ? options.items
      : [
          {
            id: "new-preset",
            label: "New Glass Layer",
            icon: '<i class="fa-solid fa-plus"></i>',
            shortcut: "⌘N",
          },
          {
            id: "duplicate",
            label: "Duplicate Surface",
            icon: '<i class="fa-regular fa-clone"></i>',
            shortcut: "⌘D",
          },
          {
            id: "share",
            label: "Share Snapshot",
            icon: '<i class="fa-solid fa-share-nodes"></i>',
            shortcut: "⇧⌘S",
          },
          {
            id: "delete",
            label: "Delete Layer",
            icon: '<i class="fa-regular fa-trash-can"></i>',
            dividerBefore: true,
            danger: true,
          },
        ];

    this.cfg = {
      triggerLabel: options.triggerLabel ?? "Options",
      triggerIcon: options.triggerIcon ?? '<i class="fa-solid fa-sliders"></i>',
      items,
      open: options.open ?? false,
      align: options.align ?? "center",
      menuWidth: Math.max(190, Math.min(360, options.menuWidth ?? 238)),
      accentColor: options.accentColor ?? "#818cf8",
      refractiveIndex: options.refractiveIndex ?? 1.68,
      glassThickness: options.glassThickness ?? 94,
      bezelWidth: options.bezelWidth ?? 24,
      refractionScale: options.refractionScale ?? 1.38,
      specularAlpha: options.specularAlpha ?? 0.65,
      aberration: options.aberration ?? 0.45,
      ariaLabel: options.ariaLabel ?? options.triggerLabel ?? "Dropdown menu",
      onSelect: options.onSelect ?? (() => {}),
      onOpenChange: options.onOpenChange ?? (() => {}),
    };

    this.reducedMotion = isReducedMotionActive();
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
    this.spHighlightY = new Spring(
      8,
      MENU_LIQUID_SPRINGS.highlightY[0] / motionDiv,
      MENU_LIQUID_SPRINGS.highlightY[1]
    );
    this.spHighlightH = new Spring(
      36,
      MENU_LIQUID_SPRINGS.highlightH[0] / motionDiv,
      MENU_LIQUID_SPRINGS.highlightH[1]
    );
    this.spHighlightAlpha = new Spring(
      0,
      MENU_LIQUID_SPRINGS.highlightAlpha[0] / motionDiv,
      MENU_LIQUID_SPRINGS.highlightAlpha[1]
    );
    this.spHighlightDanger = new Spring(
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

    LiquidGlassDropdownMenu._injectStyles();
    this._buildDOM();
    this._measureDimensions();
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
      8,
      36,
      0,
      0,
      1
    );
    this._buildFilter();
    this._bindEvents();
  }

  private _buildDOM(): void {
    const { triggerLabel, triggerIcon, menuWidth, align, accentColor } = this.cfg;
    const estTrigW = Math.max(146, triggerLabel.length * 8 + 72);
    this.triggerWidth = estTrigW;

    css(this.container, {
      position: "relative",
      display: "inline-block",
      width: `${estTrigW}px`,
      height: `${this.triggerHeight}px`,
      boxSizing: "content-box",
    });
    this.container.innerHTML = "";
    this.itemBtns = [];

    const alignStyles: Partial<CSSStyleDeclaration> =
      align === "left"
        ? { left: "0", transformOrigin: "top left" }
        : align === "right"
          ? { right: "0", transformOrigin: "top right" }
          : { left: "50%", transformOrigin: "top center" };

    const shell = document.createElement("div");
    shell.className = "lg-dd-shell";
    css(shell, {
      position: "absolute",
      top: "0",
      width: `${estTrigW}px`,
      height: `${this.triggerHeight}px`,
      borderRadius: `${this.triggerHeight / 2}px`,
      overflow: "hidden",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(14,16,30,0.34) 100%)",
      boxShadow:
        "0 20px 46px rgba(0, 0, 0, 0.42), inset 0 1px 1.5px rgba(255, 255, 255, 0.56), inset 0 -1px 1px rgba(0, 0, 0, 0.22)",
      zIndex: "45",
      isolation: "isolate",
      transformStyle: "flat",
      willChange: "width, height, border-radius, transform, box-shadow",
      ...alignStyles,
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
    if (!LiquidGlassDropdownMenu.useBackdrop) {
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

    // Trigger overlay fades upward on open so ONLY the list of items appears inside the rectangle (no heading!)
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "lg-dd-trigger";
    trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute("aria-expanded", String(this.isOpen));
    trigger.setAttribute("aria-label", this.cfg.ariaLabel);
    css(trigger, {
      position: "absolute",
      top: "0",
      left: "0",
      right: "0",
      zIndex: "4",
      opacity: this.isOpen ? "0" : "1",
      pointerEvents: this.isOpen ? "none" : "auto",
    });

    const leftGroup = document.createElement("span");
    css(leftGroup, {
      display: "inline-flex",
      alignItems: "center",
      gap: "9px",
      minWidth: "0",
      pointerEvents: "none",
    });
    this.triggerIconEl = null;
    if (triggerIcon) {
      const ico = document.createElement("span");
      ico.innerHTML = triggerIcon;
      css(ico, {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        color: accentColor,
        fontSize: "14px",
      });
      leftGroup.appendChild(ico);
      this.triggerIconEl = ico;
    }
    const labelSpan = document.createElement("span");
    labelSpan.textContent = triggerLabel;
    leftGroup.appendChild(labelSpan);
    this.triggerLeftGroupEl = leftGroup;
    this.triggerLabelEl = labelSpan;

    const chev = document.createElement("span");
    chev.setAttribute("aria-hidden", "true");
    chev.innerHTML = CHEVRON_SVG;
    css(chev, {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      color: "rgba(255,255,255,0.78)",
      fontSize: "14px",
      pointerEvents: "none",
    });
    trigger.append(leftGroup, chev);

    // Rectangle list container sitting flush at top (no heading row, no section headers)
    const listEl = document.createElement("div");
    listEl.className = "lg-dd-list";
    listEl.setAttribute("role", "menu");
    css(listEl, {
      position: "relative",
      zIndex: "3",
      width: `${menuWidth}px`,
      padding: "8px",
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      boxSizing: "border-box",
      opacity: this.isOpen ? "1" : "0",
      pointerEvents: this.isOpen ? "auto" : "none",
    });

    const highlight = document.createElement("div");
    highlight.setAttribute("aria-hidden", "true");
    css(highlight, {
      position: "absolute",
      left: "8px",
      right: "8px",
      top: "0",
      height: "36px",
      borderRadius: "10px",
      pointerEvents: "none",
      opacity: "0",
      zIndex: "0",
      willChange: "transform, height, opacity",
    });
    listEl.appendChild(highlight);
    this.listEl = listEl;
    this.highlightEl = highlight;
    this._rebuildItemRows(false);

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

    shell.append(lensEl, rimEl, listEl, trigger, placeholderSvg);
    this.container.appendChild(shell);

    this.shell = shell;
    this.lensEl = lensEl;
    this.rimEl = rimEl;
    this.triggerBtn = trigger;
    this.chevronEl = chev;
    this.listEl = listEl;
    this.highlightEl = highlight;
  }

  private _rebuildItemRows(bindEvents: boolean): void {
    this.listEl.querySelectorAll(".lg-dd-divider, .lg-dd-item").forEach((el) => el.remove());
    this.itemBtns = [];

    this.cfg.items.forEach((item, idx) => {
      if (item.dividerBefore) {
        const div = document.createElement("div");
        div.className = "lg-dd-divider";
        this.listEl.appendChild(div);
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `lg-dd-item${item.danger ? " danger" : ""}`;
      btn.setAttribute("role", "menuitem");
      btn.disabled = Boolean(item.disabled);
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

      const left = document.createElement("span");
      css(left, {
        display: "inline-flex",
        alignItems: "center",
        gap: "9px",
        minWidth: "0",
        pointerEvents: "none",
      });

      if (item.icon) {
        const iEl = document.createElement("span");
        iEl.innerHTML = item.icon;
        css(iEl, {
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "13px",
          opacity: "0.88",
        });
        left.appendChild(iEl);
      }

      const txt = document.createElement("span");
      txt.textContent = item.label;
      left.appendChild(txt);
      btn.appendChild(left);

      if (item.shortcut) {
        const sc = document.createElement("span");
        sc.textContent = item.shortcut;
        css(sc, {
          font: "500 11px/1 'JetBrains Mono', ui-monospace, monospace",
          opacity: "0.54",
          letterSpacing: "0.02em",
          pointerEvents: "none",
        });
        btn.appendChild(sc);
      }

      this.listEl.appendChild(btn);
      this.itemBtns.push(btn);
      if (bindEvents) this._bindItemEvents(btn, idx);
    });
  }

  private _bindItemEvents(btn: HTMLButtonElement, idx: number): void {
    btn.addEventListener("pointerenter", () => {
      if (this.isDestroyed || !this.isOpen) return;
      if (!this.cfg.items[idx]?.disabled) {
        this._focusHighlightOnOptionSafe(idx, false);
      }
    });
    btn.addEventListener("focus", () => {
      if (this.isDestroyed || !this.isOpen) return;
      this.focusedIndex = idx;
      const isKeyboardFocus = btn.matches?.(":focus-visible") ?? true;
      this._focusHighlightOnItem(idx, isKeyboardFocus);
    });
    btn.addEventListener("pointerdown", () => {
      if (this.isDestroyed || !this.isOpen) return;
      this.spPressSquish.setTarget(0.32);
      this.spRefr.setTarget(1.28);
      this._kick();
    });
    btn.addEventListener("click", () => {
      const item = this.cfg.items[idx];
      if (!item || item.disabled || this.isDestroyed) return;
      this.spPressSquish.setValue(0.36);
      this.spPressSquish.setTarget(0);
      this.cfg.onSelect(item, idx);
      this.close();
    });
  }

  private _measureDimensions(): void {
    const dividers = this.cfg.items.filter((it) => it.dividerBefore).length;
    const fallbackListH =
      this.cfg.items.length * 36 +
      Math.max(0, this.cfg.items.length - 1) * 2 +
      dividers * 9 +
      16;
    const listH =
      this.listEl.scrollHeight > 16 ? this.listEl.scrollHeight : fallbackListH;
    this.expandedHeight = Math.max(this.triggerHeight + 48, listH);

    const trigScrollW = this.triggerBtn.scrollWidth;
    if (trigScrollW > 60) {
      this.triggerWidth = Math.max(138, Math.ceil(trigScrollW));
      this.container.style.width = `${this.triggerWidth}px`;
    }
  }

  private async _buildFilter(): Promise<void> {
    const token = ++this.filterBuildToken;
    const W = Math.max(80, Math.round(this.cfg.menuWidth));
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
      backdrop: { blur: 2.4, saturation: 1.88, brightness: 1.04 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeEl = document.createElement("div");
    fakeEl.style.borderRadius = "14px";
    fakeEl.getBoundingClientRect = () => ({
      width: W,
      height: H,
      top: 0,
      left: 0,
      right: W,
      bottom: H,
      x: 0,
      y: 0,
      toJSON: () => ({}),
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

    if (LiquidGlassDropdownMenu.useBackdrop) {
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
      this.spHighlightY.getValue(),
      this.spHighlightH.getValue(),
      this.spHighlightAlpha.getValue(),
      this.spHighlightDanger.getValue(),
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
    hiY: number,
    hiH: number,
    hiAlpha: number,
    hiDanger: number,
    hiStretchY = 1
  ): void {
    const geom = computeMenuMorphGeometry({
      morphProgress: p,
      morphVelocity: morphVel,
      triggerWidth: this.triggerWidth,
      triggerHeight: this.triggerHeight,
      menuWidth: this.cfg.menuWidth,
      expandedHeight: this.expandedHeight,
      triggerRadius: this.triggerHeight / 2,
      menuRadius: 14,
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

    const centerPrefix =
      this.cfg.align === "center" ? "translateX(-50%) " : "";
    this.shell.style.transform = `${centerPrefix}perspective(1000px) translate3d(${tx.toFixed(
      2
    )}px, ${ty.toFixed(2)}px, 0) rotateX(${tiltX.toFixed(
      2
    )}deg) rotateY(${tiltY.toFixed(2)}deg) ${elasticTransform} scale(${pressSx.toFixed(
      4
    )}, ${pressSy.toFixed(4)})`;

    const clampedOpen = Math.max(0, Math.min(1, p));

    // Trigger pill fades quickly out when opening so ONLY the list rectangle shows
    const trigOpacity = Math.max(0, 1 - clampedOpen * 3.5);
    this.triggerBtn.style.opacity = trigOpacity.toFixed(3);
    this.triggerBtn.style.transform = `translate3d(0, ${(
      -clampedOpen * 10
    ).toFixed(2)}px, 0) scale(${(1 - clampedOpen * 0.06).toFixed(4)})`;
    this.triggerBtn.style.pointerEvents = this.isOpen ? "none" : "auto";

    // Items container fades in smoothly inside rectangle without header
    const listOpacity = Math.max(0, Math.min(1, (clampedOpen - 0.1) / 0.52));
    this.listEl.style.opacity = listOpacity.toFixed(3);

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
    const dangerPct = Math.round(Math.max(0, Math.min(1, hiDanger)) * 100);
    const safeHiSy = Math.max(0.88, Math.min(1.22, hiStretchY));
    const safeHiSx = 1 - (safeHiSy - 1) * 0.25;
    this.highlightEl.style.transform = `translate3d(0, ${hiY.toFixed(
      2
    )}px, 0) scale(${safeHiSx.toFixed(4)}, ${safeHiSy.toFixed(4)})`;
    this.highlightEl.style.height = `${Math.max(24, hiH).toFixed(2)}px`;
    this.highlightEl.style.opacity = safeHiAlpha.toFixed(3);
    this.highlightEl.style.background = `color-mix(in srgb, rgba(248, 113, 113, 0.24) ${dangerPct}%, color-mix(in srgb, ${this.cfg.accentColor} 22%, rgba(255, 255, 255, 0.12)))`;
    this.highlightEl.style.boxShadow = `inset 0 1px 0 rgba(255,255,255,0.34), 0 0 16px color-mix(in srgb, rgba(248,113,113,0.22) ${dangerPct}%, color-mix(in srgb, ${this.cfg.accentColor} 22%, transparent))`;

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

  private _focusHighlightOnItem(idx: number | null, fromKeyboard = false): void {
    if (idx === null || !this.isOpen) {
      this.spHighlightAlpha.setTarget(0);
      this._kick();
      return;
    }
    const btn = this.itemBtns[idx];
    const item = this.cfg.items[idx];
    if (!btn || !item) return;

    const top = btn.offsetTop || 8 + idx * 38;
    const height = btn.offsetHeight || 36;
    if (this.spHighlightAlpha.getValue() < 0.06) {
      this.spHighlightY.setValue(top);
      this.spHighlightH.setValue(height);
    } else if (!this.reducedMotion) {
      this.spHighlightStretch.setValue(1.08);
    }
    this.spHighlightY.setTarget(top);
    this.spHighlightH.setTarget(height);
    this.spHighlightAlpha.setTarget(1);
    this.spHighlightDanger.setTarget(item.danger ? 1 : 0);

    if (fromKeyboard && !this.reducedMotion) {
      const ny =
        this.cfg.items.length > 1
          ? (idx / (this.cfg.items.length - 1)) * 1.4 - 0.5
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

  private _syncItemsReveal(open: boolean): void {
    this.triggerBtn.setAttribute("aria-expanded", String(open));
    this.listEl.style.pointerEvents = open ? "auto" : "none";
    if (!open) {
      this._focusHighlightOnItem(null);
    }

    this.itemBtns.forEach((btn, idx) => {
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
      if ((e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") && !this.isOpen) {
        e.preventDefault();
        this.open();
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
      this._focusHighlightOnItem(null);
      this._kick();
    });

    this.listEl.addEventListener("pointerleave", () => {
      if (!this.listEl.contains(document.activeElement)) {
        this._focusHighlightOnItem(null);
      }
    });

    this.itemBtns.forEach((btn, idx) => {
      this._bindItemEvents(btn, idx);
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
        this._focusItem(0);
      } else if (e.key === "End") {
        e.preventDefault();
        this._focusItem(this.itemBtns.length - 1);
      }
    });

    document.addEventListener("pointerdown", this.onDocPointerDownBound);
    window.addEventListener("pointerup", this.onWinPointerUpBound);
    window.addEventListener("pointercancel", this.onWinPointerUpBound);

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.isDestroyed) return;
        const prevW = this.triggerWidth;
        const prevH = this.expandedHeight;
        this._measureDimensions();
        if (
          Math.abs(this.triggerWidth - prevW) > 2 ||
          Math.abs(this.expandedHeight - prevH) > 2
        ) {
          this._buildFilter();
        }
      });
      this.resizeObserver.observe(this.container);
      this.resizeObserver.observe(this.listEl);
    }
  }

  private _focusHighlightOnOptionSafe(idx: number, fromKeyboard: boolean): void {
    this._focusHighlightOnItem(idx, fromKeyboard);
  }

  private _moveFocus(delta: number): void {
    const count = this.itemBtns.length;
    if (!count) return;
    let next = (this.focusedIndex + delta + count) % count;
    let tries = 0;
    while (this.cfg.items[next]?.disabled && tries < count) {
      next = (next + delta + count) % count;
      tries++;
    }
    this._focusItem(next);
  }

  private _focusItem(idx: number): void {
    const btn = this.itemBtns[idx];
    if (!btn || btn.disabled) return;
    this.focusedIndex = idx;
    btn.focus({ preventScroll: true });
    this._focusHighlightOnItem(idx, true);
  }

  public open(): void {
    if (this.isOpen || this.isDestroyed) return;
    const prevH = this.expandedHeight;
    this._measureDimensions();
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
    this.spPressSquish.setValue(-0.22);
    this.spPressSquish.setTarget(0);
    this.spRefr.setValue(1.48);
    this.spRefr.setTarget(this.isHovered ? 1.08 : 0.92);
    this._syncItemsReveal(true);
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
    this.spPressSquish.setValue(0.14);
    this.spPressSquish.setTarget(0);
    this.spRefr.setValue(1.26);
    this.spRefr.setTarget(this.isHovered ? 1.08 : 0.92);
    this._syncItemsReveal(false);
    this.cfg.onOpenChange(false);
    this._kick();
  }

  public toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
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
    let hiY = this.spHighlightY.getValue();
    let hiStretchY = this.spHighlightStretch.getValue();
    let hiH = this.spHighlightH.getValue();
    let hiAlpha = this.spHighlightAlpha.getValue();
    let hiDanger = this.spHighlightDanger.getValue();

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
      hiY = this.spHighlightY.update(dt);
      const hiVel = this.spHighlightY.getVelocity();
      const { scaleY: hiTargetSy } = computeMenuHighlightStretch(hiVel);
      this.spHighlightStretch.setTarget(hiTargetSy);
      hiStretchY = this.spHighlightStretch.update(dt);
      hiH = this.spHighlightH.update(dt);
      hiAlpha = this.spHighlightAlpha.update(dt);
      hiDanger = this.spHighlightDanger.update(dt);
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
      hiY,
      hiH,
      hiAlpha,
      hiDanger,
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
      this.spHighlightY.isSettled() &&
      this.spHighlightH.isSettled() &&
      this.spHighlightAlpha.isSettled() &&
      this.spHighlightDanger.isSettled() &&
      this.spHighlightStretch.isSettled();

    this.rafId =
      settled || this.isDestroyed
        ? null
        : requestAnimationFrame((t) => this._loop(t));
  }

  public updateOptions(partial: Partial<DropdownMenuOptions>): void {
    if (this.isDestroyed) return;

    const prevMenuW = this.cfg.menuWidth;
    const prevOptics = `${this.cfg.refractiveIndex}|${this.cfg.glassThickness}|${this.cfg.bezelWidth}|${this.cfg.refractionScale}|${this.cfg.specularAlpha}|${this.cfg.aberration}`;

    let itemsChanged = false;
    let triggerChanged = false;

    if (partial.triggerLabel !== undefined && partial.triggerLabel !== this.cfg.triggerLabel) {
      this.cfg.triggerLabel = partial.triggerLabel;
      triggerChanged = true;
    }
    if (partial.triggerIcon !== undefined && partial.triggerIcon !== this.cfg.triggerIcon) {
      this.cfg.triggerIcon = partial.triggerIcon;
      triggerChanged = true;
    }
    if (partial.items !== undefined && partial.items.length > 0) {
      this.cfg.items = partial.items.map((it) => ({ ...it }));
      itemsChanged = true;
    }
    if (partial.align !== undefined) this.cfg.align = partial.align;
    if (partial.menuWidth !== undefined) {
      this.cfg.menuWidth = Math.max(190, Math.min(360, partial.menuWidth));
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
    if (partial.onSelect !== undefined) this.cfg.onSelect = partial.onSelect;
    if (partial.onOpenChange !== undefined) {
      this.cfg.onOpenChange = partial.onOpenChange;
    }

    const alignStyles: Partial<CSSStyleDeclaration> =
      this.cfg.align === "left"
        ? { left: "0", right: "auto", transformOrigin: "top left" }
        : this.cfg.align === "right"
          ? { left: "auto", right: "0", transformOrigin: "top right" }
          : { left: "50%", right: "auto", transformOrigin: "top center" };
    css(this.shell, alignStyles);

    this.triggerBtn.setAttribute("aria-label", this.cfg.ariaLabel);
    this.triggerLabelEl.textContent = this.cfg.triggerLabel;

    if (this.cfg.triggerIcon) {
      if (!this.triggerIconEl) {
        const ico = document.createElement("span");
        css(ico, {
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "14px",
        });
        this.triggerLeftGroupEl.insertBefore(ico, this.triggerLabelEl);
        this.triggerIconEl = ico;
      }
      this.triggerIconEl.innerHTML = this.cfg.triggerIcon;
      this.triggerIconEl.style.color = this.cfg.accentColor;
    } else if (this.triggerIconEl) {
      this.triggerIconEl.remove();
      this.triggerIconEl = null;
    }

    this.listEl.style.width = `${this.cfg.menuWidth}px`;
    if (itemsChanged) {
      this._rebuildItemRows(true);
    }

    this._measureDimensions();

    if (partial.open !== undefined && partial.open !== this.isOpen) {
      if (partial.open) this.open();
      else this.close();
    }

    const nextOptics = `${this.cfg.refractiveIndex}|${this.cfg.glassThickness}|${this.cfg.bezelWidth}|${this.cfg.refractionScale}|${this.cfg.specularAlpha}|${this.cfg.aberration}`;
    if (
      itemsChanged ||
      triggerChanged ||
      prevMenuW !== this.cfg.menuWidth ||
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
      this.spHighlightY.getValue(),
      this.spHighlightH.getValue(),
      this.spHighlightAlpha.getValue(),
      this.spHighlightDanger.getValue(),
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
