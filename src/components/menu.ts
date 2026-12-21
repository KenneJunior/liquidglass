/**
 * LiquidGlassMenu
 *
 * Morphing popover / context menu: a compact refractive glass pill that expands
 * smoothly into a refractive glass menu card using asymmetric underdamped open /
 * decelerating close spring morphing, velocity-coupled elastic stretch & cushion
 * squish, 3D tilt, magnetic pointer tracking, dynamic RGB chromatic dispersion,
 * a spring-gliding glass item highlight capsule, and staggered item reveals.
 */

import type {
  MenuItem,
  MenuOptions,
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

export class LiquidGlassMenu {
  private readonly cfg: {
    triggerLabel: string;
    triggerIcon: string;
    items: MenuItem[];
    open: boolean;
    triggerWidth: number;
    triggerHeight: number;
    menuWidth: number;
    triggerRadius: number;
    menuRadius: number;
    staggerMs: number;
    align: "left" | "center" | "right";
    accentColor: string;
    refractiveIndex: number;
    glassThickness: number;
    bezelWidth: number;
    refractionScale: number;
    specularAlpha: number;
    aberration: number;
    ariaLabel: string;
    onSelect: (item: MenuItem, index: number) => void;
    onOpenChange: (open: boolean) => void;
  };
  private isOpen: boolean;
  private isHovered = false;
  private isTriggerPressed = false;
  private isDestroyed = false;
  private reducedMotion = false;
  private expandedHeight = 260;
  private activeItemIdx: number | null = null;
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
  private spHighlightDanger: Spring;
  private spHighlightStretch: Spring;

  private shell!: HTMLElement;
  private lensEl!: HTMLElement;
  private rimEl!: HTMLElement;
  private contentEl!: HTMLElement;
  private triggerBtn!: HTMLButtonElement;
  private triggerIconEl: HTMLElement | null = null;
  private chevronEl!: HTMLElement;
  private dividerEl!: HTMLElement;
  private listEl!: HTMLElement;
  private highlightEl!: HTMLElement;
  private itemBtns: HTMLButtonElement[] = [];

  private filter?: FilterCacheResult;
  private filterBuildToken = 0;
  private lastFilterW = 0;
  private lastFilterH = 0;
  private rafId: number | null = null;
  private globalEventsBound = false;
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
    if (document.getElementById("lg-menu-base-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-menu-base-styles";
    style.textContent = `
      .lg-menu-trigger:focus-visible,
      .lg-menu-item:focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.82);
        outline-offset: -2px;
      }
      .lg-menu-trigger {
        appearance: none;
        border: none;
        background: transparent;
        color: #FFFFFF;
        font: 600 13.5px/1 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.36);
        cursor: pointer;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        width: 100%;
        padding: 0 18px;
        box-sizing: border-box;
      }
      .lg-menu-item {
        position: relative;
        z-index: 1;
        appearance: none;
        border: none;
        background: transparent;
        color: rgba(255, 255, 255, 0.9);
        text-shadow: 0 1px 5px rgba(0, 0, 0, 0.34);
        font: 500 13px/1.2 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        width: 100%;
        padding: 10px 12px;
        border-radius: 11px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        text-align: left;
        transition:
          color 0.16s ease,
          opacity 0.24s cubic-bezier(0.16, 1, 0.3, 1),
          transform 0.32s cubic-bezier(0.22, 1.32, 0.36, 1);
      }
      .lg-menu-item:hover,
      .lg-menu-item:focus-visible {
        color: #FFFFFF;
      }
      .lg-menu-item:active {
        transform: scale(0.975) !important;
      }
      .lg-menu-item-ico {
        transition: transform 0.22s cubic-bezier(0.22, 1.32, 0.36, 1), opacity 0.16s ease;
      }
      .lg-menu-item:hover .lg-menu-item-ico,
      .lg-menu-item:focus-visible .lg-menu-item-ico {
        transform: scale(1.12);
        opacity: 1 !important;
      }
      .lg-menu-item.danger {
        color: #FCA5A5;
      }
      .lg-menu-item.danger:hover,
      .lg-menu-item.danger:focus-visible {
        color: #FEE2E2;
      }
      .lg-menu-item svg,
      .lg-menu-trigger svg {
        width: 1em;
        height: 1em;
        display: block;
      }
      body[data-stage-backdrop="light"] .lg-menu-trigger,
      body[data-stage-backdrop="light"] .lg-menu-item {
        color: #0f172a;
        text-shadow: none;
      }
      body[data-stage-backdrop="light"] .lg-menu-item:hover,
      body[data-stage-backdrop="light"] .lg-menu-item:focus-visible {
        color: #020617;
      }
      body[data-stage-backdrop="light"] .lg-menu-item.danger {
        color: #b91c1c;
      }
      body[data-stage-backdrop="light"] .lg-menu-item.danger:hover,
      body[data-stage-backdrop="light"] .lg-menu-item.danger:focus-visible {
        color: #991b1b;
      }
      body[data-stage-backdrop="light"] .lg-menu-trigger > span:last-child {
        color: rgba(15, 23, 42, 0.7) !important;
      }
      body[data-stage-backdrop="light"] .lg-menu-trigger:focus-visible,
      body[data-stage-backdrop="light"] .lg-menu-item:focus-visible {
        outline-color: rgba(79, 70, 229, 0.78);
      }
    `;
    document.head.appendChild(style);
  }

  constructor(private readonly container: HTMLElement, options: MenuOptions) {
    const items = options.items?.length
      ? options.items
      : [
          {
            id: "duplicate",
            label: "Duplicate Preset",
            icon: '<i class="fa-regular fa-clone"></i>',
            shortcut: "⌘D",
          },
          {
            id: "refraction",
            label: "Boost Refraction",
            icon: '<i class="fa-solid fa-droplet"></i>',
            shortcut: "⌘B",
          },
          {
            id: "export",
            label: "Export Snapshot",
            icon: '<i class="fa-solid fa-arrow-up-from-bracket"></i>',
            shortcut: "⌘E",
          },
          {
            id: "reset",
            label: "Reset Optics",
            icon: '<i class="fa-solid fa-rotate-left"></i>',
            dividerBefore: true,
            danger: true,
          },
        ];

    this.cfg = {
      triggerLabel: options.triggerLabel ?? "Actions",
      triggerIcon:
        options.triggerIcon ?? '<i class="fa-solid fa-sparkles"></i>',
      items,
      open: options.open ?? false,
      triggerWidth: options.triggerWidth ?? 152,
      triggerHeight: options.triggerHeight ?? 46,
      menuWidth: options.menuWidth ?? 252,
      triggerRadius: options.triggerRadius ?? 23,
      menuRadius: options.menuRadius ?? 20,
      staggerMs: options.staggerMs ?? 32,
      align: options.align ?? "center",
      accentColor: options.accentColor ?? "#818cf8",
      refractiveIndex: options.refractiveIndex ?? 1.65,
      glassThickness: options.glassThickness ?? 90,
      bezelWidth: options.bezelWidth ?? 24,
      refractionScale: options.refractionScale ?? 1.35,
      specularAlpha: options.specularAlpha ?? 0.65,
      aberration: options.aberration ?? 0.45,
      ariaLabel: options.ariaLabel ?? options.triggerLabel ?? "Actions menu",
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
    this.spChevron = new Spring(
      this.isOpen ? 180 : 0,
      MENU_LIQUID_SPRINGS.chevron[0] / motionDiv,
      MENU_LIQUID_SPRINGS.chevron[1]
    );
    this.spHighlightY = new Spring(
      4,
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

    LiquidGlassMenu._injectStyles();
    this._buildDOM();
    this._measureExpandedHeight();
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
      4,
      36,
      0,
      0,
      1
    );
    this._buildFilter();
    this._bindEvents();
  }

  private _buildDOM(): void {
    const {
      triggerLabel,
      triggerIcon,
      triggerWidth,
      triggerHeight,
      triggerRadius,
      menuWidth,
      align,
      items,
      ariaLabel,
    } = this.cfg;

    css(this.container, {
      position: "relative",
      display: "inline-block",
      width: `${triggerWidth}px`,
      height: `${triggerHeight}px`,
      boxSizing: "content-box",
    });

    this.container.innerHTML = "";
    this.itemBtns = [];
    this.triggerIconEl = null;

    const shell = document.createElement("div");
    shell.className = "lg-menu-shell";

    const alignStyles: Partial<CSSStyleDeclaration> =
      align === "left"
        ? { left: "0", transformOrigin: "top left" }
        : align === "right"
          ? { right: "0", transformOrigin: "top right" }
          : { left: "50%", transformOrigin: "top center" };

    css(shell, {
      position: "absolute",
      top: "0",
      width: `${triggerWidth}px`,
      height: `${triggerHeight}px`,
      borderRadius: `${triggerRadius}px`,
      overflow: "hidden",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(14,16,30,0.34) 100%)",
      boxShadow:
        "0 20px 46px rgba(0, 0, 0, 0.42), inset 0 1px 1.5px rgba(255, 255, 255, 0.56), inset 0 -1px 1px rgba(0, 0, 0, 0.22)",
      zIndex: "40",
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
    if (!LiquidGlassMenu.useBackdrop) {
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
      alignItems:
        align === "left"
          ? "flex-start"
          : align === "right"
            ? "flex-end"
            : "center",
    });

    const triggerBtn = document.createElement("button");
    triggerBtn.type = "button";
    triggerBtn.className = "lg-menu-trigger";
    triggerBtn.setAttribute("aria-haspopup", "menu");
    triggerBtn.setAttribute("aria-expanded", String(this.isOpen));
    triggerBtn.setAttribute("aria-label", ariaLabel);
    css(triggerBtn, {
      height: `${triggerHeight}px`,
      flexShrink: "0",
    });

    const leftGroup = document.createElement("span");
    css(leftGroup, {
      display: "inline-flex",
      alignItems: "center",
      gap: "9px",
      minWidth: "0",
    });
    if (triggerIcon) {
      const ico = document.createElement("span");
      ico.setAttribute("aria-hidden", "true");
      ico.style.display = "inline-flex";
      ico.style.color = this.cfg.accentColor;
      ico.innerHTML = triggerIcon;
      leftGroup.appendChild(ico);
      this.triggerIconEl = ico;
    }
    const lbl = document.createElement("span");
    lbl.textContent = triggerLabel;
    leftGroup.appendChild(lbl);

    const chevron = document.createElement("span");
    chevron.setAttribute("aria-hidden", "true");
    chevron.innerHTML =
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 6 8 10 12 6"/></svg>';
    css(chevron, {
      display: "inline-flex",
      opacity: this.isOpen ? "0.95" : "0.75",
      transform: this.isOpen ? "rotate(180deg)" : "rotate(0deg)",
      willChange: "transform, opacity",
    });

    triggerBtn.append(leftGroup, chevron);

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
    listEl.className = "lg-menu-list";
    listEl.setAttribute("role", "menu");
    css(listEl, {
      position: "relative",
      width: `${menuWidth}px`,
      padding: "6px 8px 10px",
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      boxSizing: "border-box",
      pointerEvents: this.isOpen ? "auto" : "none",
    });

    const highlightEl = document.createElement("div");
    highlightEl.className = "lg-menu-highlight";
    highlightEl.setAttribute("aria-hidden", "true");
    css(highlightEl, {
      position: "absolute",
      left: "8px",
      right: "8px",
      top: "0",
      height: "36px",
      borderRadius: "11px",
      pointerEvents: "none",
      zIndex: "0",
      opacity: "0",
      willChange: "transform, height, opacity",
    });
    listEl.appendChild(highlightEl);

    items.forEach((item, idx) => {
      if (item.dividerBefore) {
        const div = document.createElement("div");
        css(div, {
          height: "1px",
          margin: "4px 6px",
          background:
            "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.14) 18%, rgba(255,255,255,0.14) 82%, transparent 100%)",
        });
        listEl.appendChild(div);
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `lg-menu-item${item.danger ? " danger" : ""}`;
      btn.setAttribute("role", "menuitem");
      btn.dataset.id = item.id;
      btn.tabIndex = this.isOpen ? 0 : -1;

      const delay = this.isOpen ? idx * this.cfg.staggerMs : 0;
      css(btn, {
        opacity: this.isOpen ? "1" : "0",
        transform: this.isOpen
          ? "translateY(0) scale(1)"
          : "translateY(9px) scale(0.96)",
        transitionDelay: `${delay}ms`,
      });

      const left = document.createElement("span");
      css(left, {
        display: "inline-flex",
        alignItems: "center",
        gap: "9px",
        minWidth: "0",
      });
      if (item.icon) {
        const ico = document.createElement("span");
        ico.className = "lg-menu-item-ico";
        ico.setAttribute("aria-hidden", "true");
        ico.style.display = "inline-flex";
        ico.style.opacity = "0.86";
        ico.innerHTML = item.icon;
        left.appendChild(ico);
      }
      const txt = document.createElement("span");
      txt.textContent = item.label;
      left.appendChild(txt);
      btn.appendChild(left);

      if (item.shortcut) {
        const kbd = document.createElement("span");
        kbd.textContent = item.shortcut;
        css(kbd, {
          font: "500 11px/1 'JetBrains Mono', ui-monospace, monospace",
          opacity: "0.54",
          letterSpacing: "0.02em",
          flexShrink: "0",
        });
        btn.appendChild(kbd);
      }

      listEl.appendChild(btn);
      this.itemBtns.push(btn);
    });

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

    content.append(triggerBtn, dividerEl, listEl);
    shell.append(lensEl, rimEl, content, placeholderSvg);
    this.container.appendChild(shell);

    this.shell = shell;
    this.lensEl = lensEl;
    this.rimEl = rimEl;
    this.contentEl = content;
    this.triggerBtn = triggerBtn;
    this.chevronEl = chevron;
    this.dividerEl = dividerEl;
    this.listEl = listEl;
    this.highlightEl = highlightEl;
  }

  private _measureExpandedHeight(): void {
    const listH = this.listEl.scrollHeight || this.cfg.items.length * 40 + 18;
    this.expandedHeight = this.cfg.triggerHeight + 1 + listH;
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
      backdrop: { blur: 2.2, saturation: 1.88, brightness: 1.04 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeEl = document.createElement("div");
    fakeEl.style.borderRadius = `${this.cfg.menuRadius}px`;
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

    if (LiquidGlassMenu.useBackdrop) {
      const ref = `url(#${result.id})`;
      this.lensEl.style.backdropFilter = ref;
      (this.lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        ref;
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
    chevDeg: number,
    hiY: number,
    hiH: number,
    hiAlpha: number,
    hiDanger: number,
    hiStretchY = 1
  ): void {
    const geom = computeMenuMorphGeometry({
      morphProgress: p,
      morphVelocity: morphVel,
      triggerWidth: this.cfg.triggerWidth,
      triggerHeight: this.cfg.triggerHeight,
      menuWidth: this.cfg.menuWidth,
      expandedHeight: this.expandedHeight,
      triggerRadius: this.cfg.triggerRadius,
      menuRadius: this.cfg.menuRadius,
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
        ? `rotate(${angleDeg.toFixed(2)}deg) scale(${dragMajor.toFixed(4)}, ${dragMinor.toFixed(
            4
          )}) rotate(${(-angleDeg).toFixed(2)}deg)`
        : `scale(${dragMajor.toFixed(4)}, ${dragMinor.toFixed(4)})`;

    const centerPrefix =
      this.cfg.align === "center" ? "translateX(-50%) " : "";
    this.shell.style.transform =
      `${centerPrefix}perspective(1000px) translate3d(${tx.toFixed(2)}px, ${ty.toFixed(
        2
      )}px, 0) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(
        2
      )}deg) ${elasticTransform} scale(${pressSx.toFixed(4)}, ${pressSy.toFixed(4)})`;

    const clampedOpen = Math.max(0, Math.min(1, p));
    this.dividerEl.style.opacity = Math.min(1, geom.dividerOpacity * 6.5).toFixed(3);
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
    const dangerPct = Math.round(Math.max(0, Math.min(1, hiDanger)) * 100);
    const safeHiSy = Math.max(0.88, Math.min(1.22, hiStretchY));
    const safeHiSx = 1 - (safeHiSy - 1) * 0.25;
    this.highlightEl.style.transform = `translate3d(0, ${hiY.toFixed(2)}px, 0) scale(${safeHiSx.toFixed(
      4
    )}, ${safeHiSy.toFixed(4)})`;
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
    this.activeItemIdx = idx;
    if (idx === null || !this.isOpen) {
      this.spHighlightAlpha.setTarget(0);
      this._kick();
      return;
    }
    const btn = this.itemBtns[idx];
    const item = this.cfg.items[idx];
    if (!btn || !item) return;

    const top = btn.offsetTop;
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
      btn.style.transitionDelay = open
        ? `${idx * this.cfg.staggerMs}ms`
        : "0ms";
      btn.style.opacity = open ? "1" : "0";
      btn.style.transform = open
        ? "translateY(0) scale(1)"
        : "translateY(7px) scale(0.96)";
    });
  }

  private _kick(): void {
    if (!this.rafId && !this.isDestroyed) {
      this.rafId = requestAnimationFrame(() => this._loop());
    }
  }

  private _loop(): void {
    const dt = Math.min(0.032, 1 / 60);
    const p = this.spMorph.update(dt);
    const morphVel = this.spMorph.getVelocity();
    const refr = this.spRefr.update(dt);
    const pressSquish = this.spPressSquish.update(dt);
    const stretchX = this.spStretchX.update(dt);
    const stretchY = this.spStretchY.update(dt);
    const tiltX = this.spTiltX.update(dt);
    const tiltY = this.spTiltY.update(dt);
    const tx = this.spTransX.update(dt);
    const ty = this.spTransY.update(dt);
    const hoverGlow = this.spHoverGlow.update(dt);
    const chevDeg = this.spChevron.update(dt);
    const hiY = this.spHighlightY.update(dt);
    const hiVel = this.spHighlightY.getVelocity();
    const { scaleY: hiTargetSy } = computeMenuHighlightStretch(hiVel);
    this.spHighlightStretch.setTarget(hiTargetSy);
    const hiStretchY = this.spHighlightStretch.update(dt);
    const hiH = this.spHighlightH.update(dt);
    const hiAlpha = this.spHighlightAlpha.update(dt);
    const hiDanger = this.spHighlightDanger.update(dt);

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
      this.spChevron.isSettled() &&
      this.spHighlightY.isSettled() &&
      this.spHighlightH.isSettled() &&
      this.spHighlightAlpha.isSettled() &&
      this.spHighlightDanger.isSettled() &&
      this.spHighlightStretch.isSettled();

    this.rafId =
      settled || this.isDestroyed
        ? null
        : requestAnimationFrame(() => this._loop());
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
      this.toggle();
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
      btn.addEventListener("pointerenter", () => {
        if (this.isDestroyed || !this.isOpen) return;
        this._focusHighlightOnItem(idx, false);
      });
      btn.addEventListener("focus", () => {
        if (this.isDestroyed || !this.isOpen) return;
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
        if (this.isDestroyed) return;
        const item = this.cfg.items[idx];
        if (!item) return;
        this.spPressSquish.setValue(0.36);
        this.spPressSquish.setTarget(0);
        this.cfg.onSelect(item, idx);
        this.close();
      });
    });

    this.shell.addEventListener("keydown", (e: KeyboardEvent) => {
      if (this.isDestroyed || !this.isOpen) return;
      const activeIdx = this.itemBtns.indexOf(
        document.activeElement as HTMLButtonElement
      );
      if (e.key === "Escape") {
        e.preventDefault();
        this.close();
        this.triggerBtn.focus({ preventScroll: true });
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        const next = (activeIdx + 1) % this.itemBtns.length;
        this.itemBtns[next]?.focus({ preventScroll: true });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const prev =
          (activeIdx - 1 + this.itemBtns.length) % this.itemBtns.length;
        this.itemBtns[prev]?.focus({ preventScroll: true });
      } else if (e.key === "Home") {
        e.preventDefault();
        this.itemBtns[0]?.focus({ preventScroll: true });
      } else if (e.key === "End") {
        e.preventDefault();
        this.itemBtns[this.itemBtns.length - 1]?.focus({ preventScroll: true });
      }
    });

    if (!this.globalEventsBound) {
      document.addEventListener("pointerdown", this.onDocPointerDownBound);
      window.addEventListener("pointerup", this.onWinPointerUpBound);
      window.addEventListener("pointercancel", this.onWinPointerUpBound);
      this.globalEventsBound = true;
    }
  }

  open(): void {
    if (this.isDestroyed || this.isOpen) return;
    this._measureExpandedHeight();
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
    this._syncItemsReveal(true);
    this.cfg.onOpenChange(true);
    this._kick();
  }

  close(): void {
    if (this.isDestroyed || !this.isOpen) return;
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
    this._syncItemsReveal(false);
    this.cfg.onOpenChange(false);
    this._kick();
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  isMenuOpen(): boolean {
    return this.isOpen;
  }

  updateOptions(partial: Partial<MenuOptions>): void {
    if (this.isDestroyed) return;
    let rebuildDom = false;
    let rebuildFilter = false;

    if (partial.items) {
      this.cfg.items = partial.items;
      rebuildDom = true;
      rebuildFilter = true;
    }
    if (
      partial.triggerLabel !== undefined &&
      partial.triggerLabel !== this.cfg.triggerLabel
    ) {
      this.cfg.triggerLabel = partial.triggerLabel;
      rebuildDom = true;
    }
    if (
      partial.triggerIcon !== undefined &&
      partial.triggerIcon !== this.cfg.triggerIcon
    ) {
      this.cfg.triggerIcon = partial.triggerIcon;
      rebuildDom = true;
    }
    if (
      partial.triggerWidth !== undefined &&
      partial.triggerWidth !== this.cfg.triggerWidth
    ) {
      this.cfg.triggerWidth = partial.triggerWidth;
      this.container.style.width = `${partial.triggerWidth}px`;
    }
    if (
      partial.triggerHeight !== undefined &&
      partial.triggerHeight !== this.cfg.triggerHeight
    ) {
      this.cfg.triggerHeight = partial.triggerHeight;
      this.container.style.height = `${partial.triggerHeight}px`;
      this.triggerBtn.style.height = `${partial.triggerHeight}px`;
      this._measureExpandedHeight();
    }
    if (
      partial.menuWidth !== undefined &&
      partial.menuWidth !== this.cfg.menuWidth
    ) {
      this.cfg.menuWidth = partial.menuWidth;
      this.listEl.style.width = `${partial.menuWidth}px`;
      rebuildFilter = true;
    }
    if (partial.triggerRadius !== undefined)
      this.cfg.triggerRadius = partial.triggerRadius;
    if (partial.menuRadius !== undefined) {
      this.cfg.menuRadius = partial.menuRadius;
      rebuildFilter = true;
    }
    if (partial.staggerMs !== undefined) this.cfg.staggerMs = partial.staggerMs;
    if (partial.align !== undefined && partial.align !== this.cfg.align) {
      this.cfg.align = partial.align;
      rebuildDom = true;
    }
    if (partial.accentColor !== undefined) {
      this.cfg.accentColor = partial.accentColor;
      if (this.triggerIconEl) {
        this.triggerIconEl.style.color = partial.accentColor;
      }
    }
    if (partial.onSelect !== undefined) this.cfg.onSelect = partial.onSelect;
    if (partial.onOpenChange !== undefined)
      this.cfg.onOpenChange = partial.onOpenChange;

    const opticsChanged =
      (partial.refractiveIndex !== undefined &&
        partial.refractiveIndex !== this.cfg.refractiveIndex) ||
      (partial.glassThickness !== undefined &&
        partial.glassThickness !== this.cfg.glassThickness) ||
      (partial.bezelWidth !== undefined &&
        partial.bezelWidth !== this.cfg.bezelWidth) ||
      (partial.aberration !== undefined &&
        partial.aberration !== this.cfg.aberration);

    if (partial.refractiveIndex !== undefined)
      this.cfg.refractiveIndex = partial.refractiveIndex;
    if (partial.glassThickness !== undefined)
      this.cfg.glassThickness = partial.glassThickness;
    if (partial.bezelWidth !== undefined) this.cfg.bezelWidth = partial.bezelWidth;
    if (partial.refractionScale !== undefined)
      this.cfg.refractionScale = partial.refractionScale;
    if (partial.specularAlpha !== undefined) {
      this.cfg.specularAlpha = partial.specularAlpha;
      this.filter?.setSpecularAlpha(partial.specularAlpha);
    }
    if (partial.aberration !== undefined) this.cfg.aberration = partial.aberration;
    if (opticsChanged) rebuildFilter = true;

    if (rebuildDom) {
      this._buildDOM();
      this._measureExpandedHeight();
      this._focusHighlightOnItem(null);
      this._bindEvents();
      rebuildFilter = true;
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
      this.spHighlightDanger.getValue(),
      this.spHighlightStretch.getValue()
    );

    if (partial.open !== undefined) {
      if (partial.open) this.open();
      else this.close();
    }
    if (rebuildFilter) this._buildFilter();
    this._kick();
  }

  destroy(): void {
    this.isDestroyed = true;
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
