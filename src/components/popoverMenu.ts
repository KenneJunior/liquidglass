/**
 * LiquidGlassPopoverMenu
 *
 * Apple-style shared-element morphing glass popover:
 * At rest, renders as a compact refractive Liquid Glass button pill. Clicking
 * the button seamlessly morphs and expands that exact same glass shell outward
 * into a small floating glass modal (the button label gently departs as the
 * modal content blooms inside the expanding shell with elastic spring overshoot,
 * 3D tilt, radial specular tracking, and RGB chromatic dispersion). Clicking
 * outside, pressing Escape, clicking the close button, or choosing an action
 * compresses the modal smoothly right back into the original button pill.
 */

import type {
  FilterCacheResult,
  PopoverMenuItem,
  PopoverMenuOptions,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync, releaseFilterResult } from "./filters.ts";
import {
  MENU_LIQUID_SPRINGS,
  computeFloatingMenuPlacement,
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

const CLOSE_SVG =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>';

interface InternalPopoverConfig {
  triggerLabel: string;
  triggerIcon: string;
  title: string;
  subtitle: string;
  description: string;
  items: PopoverMenuItem[];
  placement: "bottom" | "top";
  open: boolean;
  width: number;
  accentColor: string;
  refractiveIndex: number;
  glassThickness: number;
  bezelWidth: number;
  refractionScale: number;
  specularAlpha: number;
  aberration: number;
  ariaLabel: string;
  onSelect: (item: PopoverMenuItem, index: number) => void;
  onOpenChange: (open: boolean) => void;
}

export class LiquidGlassPopoverMenu {
  private readonly cfg: InternalPopoverConfig;
  private isOpen: boolean;
  private isHovered = false;
  private isPressedTrigger = false;
  private isDestroyed = false;
  private reducedMotion = false;
  private triggerWidth = 148;
  private readonly triggerHeight = 46;
  private popHeight = 168;
  private effectiveSide: "bottom" | "top" = "bottom";
  private offsetX = 0;
  private aimNx = 0;
  private aimNy = -0.25;

  // Shared-element morphing springs
  private spMorph: Spring;
  private spTrigger: Spring;
  private spModal: Spring;
  private spSquish: Spring;
  private spRefr: Spring;
  private spTiltX: Spring;
  private spTiltY: Spring;
  private spTransX: Spring;
  private spTransY: Spring;
  private spStretchX: Spring;
  private spStretchY: Spring;
  private spHoverGlow: Spring;

  private shell!: HTMLElement;
  private lensEl!: HTMLElement;
  private frostEl!: HTMLElement;
  private rimEl!: HTMLElement;
  private filterSvg!: SVGSVGElement;
  private triggerBtn!: HTMLButtonElement;
  private triggerIconEl: HTMLElement | null = null;
  private triggerLabelEl!: HTMLElement;
  private modalContentEl!: HTMLElement;
  private rowBtns: HTMLButtonElement[] = [];

  private filter?: FilterCacheResult;
  private filterBuildToken = 0;
  private lastFilterW = 0;
  private lastFilterH = 0;
  private lastBuiltW = 0;
  private lastBuiltH = 0;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private resizeObserver?: ResizeObserver;
  private readonly onDocPointerDownBound: (e: PointerEvent) => void;
  private readonly onDocKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onWinPointerUpBound: () => void;

  private static _useBackdrop: boolean | null = null;
  private static get useBackdrop(): boolean {
    if (this._useBackdrop === null) {
      this._useBackdrop = supportsSvgBackdropFilter();
    }
    return this._useBackdrop;
  }

  private static _injectStyles(): void {
    if (document.getElementById("lg-popover-menu-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-popover-menu-styles";
    style.textContent = `
      .lg-pop-shell {
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      }
      .lg-pop-trigger {
        appearance: none;
        border: none;
        background: transparent;
        position: absolute;
        inset: 0;
        z-index: 4;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 9px;
        width: 100%;
        height: 100%;
        padding: 0 18px;
        color: #FFFFFF;
        font: 600 13.5px/1 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.36);
        cursor: pointer;
        user-select: none;
        white-space: nowrap;
        box-sizing: border-box;
        -webkit-tap-highlight-color: transparent;
        will-change: transform, opacity;
      }
      .lg-pop-trigger:focus-visible,
      .lg-pop-close:focus-visible,
      .lg-pop-row:focus-visible {
        outline: 2px solid #818cf8;
        outline-offset: -2px;
        box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.72);
      }
      .lg-pop-close {
        appearance: none;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(255, 255, 255, 0.08);
        color: rgba(255, 255, 255, 0.78);
        width: 24px;
        height: 24px;
        border-radius: 999px;
        padding: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        margin-left: auto;
        cursor: pointer;
        transition: background-color 0.16s ease, color 0.16s ease, transform 0.18s cubic-bezier(0.22, 1.32, 0.36, 1);
      }
      .lg-pop-close:hover {
        background: rgba(255, 255, 255, 0.18);
        color: #FFFFFF;
        transform: scale(1.06);
      }
      .lg-pop-close:active {
        transform: scale(0.92);
      }
      .lg-pop-close svg {
        width: 12px;
        height: 12px;
        display: block;
      }
      .lg-pop-title {
        font-size: 13.5px;
        font-weight: 700;
        color: #FFFFFF;
        letter-spacing: -0.01em;
        text-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
      }
      .lg-pop-subtitle {
        font-size: 11px;
        color: rgba(255, 255, 255, 0.62);
      }
      .lg-pop-desc {
        margin: 0;
        font-size: 12px;
        line-height: 1.48;
        color: rgba(255, 255, 255, 0.82);
        text-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
      }
      .lg-pop-list {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin-top: 2px;
        padding-top: 8px;
        border-top: 1px solid rgba(255, 255, 255, 0.14);
      }
      .lg-pop-row {
        appearance: none;
        border: 1px solid rgba(255, 255, 255, 0.1);
        background: rgba(255, 255, 255, 0.06);
        width: 100%;
        padding: 8px 10px;
        border-radius: 11px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        color: rgba(255, 255, 255, 0.92);
        text-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
        text-align: left;
        cursor: pointer;
        transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.18s cubic-bezier(0.22, 1.32, 0.36, 1);
      }
      .lg-pop-row:hover {
        background: rgba(255, 255, 255, 0.14);
        border-color: rgba(255, 255, 255, 0.24);
      }
      .lg-pop-row:active {
        transform: scale(0.975);
      }
      .lg-pop-row.danger:hover {
        background: rgba(248, 113, 113, 0.2);
        border-color: rgba(252, 165, 165, 0.36);
      }
      .lg-pop-row-label {
        font-size: 12px;
        font-weight: 600;
        color: #FFFFFF;
      }
      .lg-pop-row.danger .lg-pop-row-label {
        color: #FECACA;
      }
      .lg-pop-row-desc {
        font-size: 10.5px;
        color: rgba(255, 255, 255, 0.58);
        margin-top: 1px;
      }
      .lg-pop-switch {
        width: 32px;
        height: 18px;
        border-radius: 999px;
        position: relative;
        flex-shrink: 0;
        transition: background-color 0.2s ease, border-color 0.2s ease;
      }
      .lg-pop-switch-dot {
        position: absolute;
        top: 2px;
        left: 2px;
        width: 12px;
        height: 12px;
        border-radius: 50%;
        background: #FFFFFF;
        box-shadow: 0 2px 5px rgba(0, 0, 0, 0.3);
        transition: transform 0.24s cubic-bezier(0.22, 1.32, 0.36, 1);
      }
      .lg-pop-row svg,
      .lg-pop-trigger svg {
        width: 1em;
        height: 1em;
        display: block;
      }
      body[data-stage-backdrop="light"] .lg-pop-trigger,
      body[data-stage-backdrop="light"] .lg-pop-title,
      body[data-stage-backdrop="light"] .lg-pop-row,
      body[data-stage-backdrop="light"] .lg-pop-row-label {
        color: #0f172a;
        text-shadow: none;
      }
      body[data-stage-backdrop="light"] .lg-pop-subtitle,
      body[data-stage-backdrop="light"] .lg-pop-desc,
      body[data-stage-backdrop="light"] .lg-pop-row-desc {
        color: rgba(15, 23, 42, 0.72);
        text-shadow: none;
      }
      body[data-stage-backdrop="light"] .lg-pop-list {
        border-top-color: rgba(15, 23, 42, 0.12);
      }
      body[data-stage-backdrop="light"] .lg-pop-close {
        border-color: rgba(15, 23, 42, 0.14);
        background: rgba(15, 23, 42, 0.06);
        color: #334155;
      }
      body[data-stage-backdrop="light"] .lg-pop-close:hover {
        background: rgba(15, 23, 42, 0.14);
        color: #0f172a;
      }
      body[data-stage-backdrop="light"] .lg-pop-row {
        border-color: rgba(15, 23, 42, 0.12);
        background: rgba(15, 23, 42, 0.05);
      }
      body[data-stage-backdrop="light"] .lg-pop-row:hover {
        background: rgba(15, 23, 42, 0.1);
        border-color: rgba(15, 23, 42, 0.2);
      }
      .lg-pop-frost {
        position: absolute;
        inset: 0;
        border-radius: inherit;
        pointer-events: none;
        z-index: 1;
        background: linear-gradient(180deg, rgba(16, 18, 34, 0.52) 0%, rgba(10, 12, 24, 0.68) 100%);
        opacity: 0;
      }
      body[data-stage-backdrop="light"] .lg-pop-frost {
        background: linear-gradient(180deg, rgba(255, 255, 255, 0.58) 0%, rgba(241, 245, 255, 0.72) 100%);
      }
      body[data-stage-backdrop="light"] .lg-pop-row.danger .lg-pop-row-label {
        color: #b91c1c;
      }
      @media (prefers-reduced-motion: reduce) {
        .lg-pop-close,
        .lg-pop-row,
        .lg-pop-switch,
        .lg-pop-switch-dot {
          transition-duration: 0.01ms !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  constructor(
    private readonly container: HTMLElement,
    options: PopoverMenuOptions = {}
  ) {
    const items = options.items
      ? options.items.map((it) => ({ ...it }))
      : [
          {
            id: "chromatic",
            label: "Edge Dispersion",
            icon: '<i class="fa-solid fa-rainbow"></i>',
            toggleable: true,
            checked: true,
          },
        ];

    this.cfg = {
      triggerLabel: options.triggerLabel ?? "Optics Info",
      triggerIcon:
        options.triggerIcon ?? '<i class="fa-solid fa-wand-magic-sparkles"></i>',
      title: options.title ?? "Snell Optical Lens",
      subtitle: options.subtitle ?? "",
      description:
        options.description ??
        "Real-time 2D Snell refraction bends background light across a curved bezel with RGB dispersion.",
      items,
      placement: options.placement ?? "bottom",
      open: options.open ?? false,
      width: Math.max(220, Math.min(360, options.width ?? 258)),
      accentColor: options.accentColor ?? "#818cf8",
      refractiveIndex: options.refractiveIndex ?? 1.72,
      glassThickness: options.glassThickness ?? 96,
      bezelWidth: options.bezelWidth ?? 24,
      refractionScale: options.refractionScale ?? 1.42,
      specularAlpha: options.specularAlpha ?? 0.68,
      aberration: options.aberration ?? 0.48,
      ariaLabel: options.ariaLabel ?? options.triggerLabel ?? "Popover info",
      onSelect: options.onSelect ?? (() => {}),
      onOpenChange: options.onOpenChange ?? (() => {}),
    };

    this.reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const motionDiv = this.reducedMotion ? 40 : 1;

    this.isOpen = this.cfg.open;
    this.effectiveSide = this.cfg.placement;
    const init = this.isOpen ? 1 : 0;

    this.spMorph = new Spring(
      init,
      215 / motionDiv,
      17.5
    );
    this.spTrigger = new Spring(
      init,
      280 / motionDiv,
      26.0
    );
    this.spModal = new Spring(
      init,
      230 / motionDiv,
      17.0
    );
    this.spSquish = new Spring(
      0,
      MENU_LIQUID_SPRINGS.pressSquish[0] / motionDiv,
      MENU_LIQUID_SPRINGS.pressSquish[1]
    );
    this.spRefr = new Spring(
      0.92,
      MENU_LIQUID_SPRINGS.refr[0] / motionDiv,
      MENU_LIQUID_SPRINGS.refr[1]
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
    this.spHoverGlow = new Spring(
      0,
      MENU_LIQUID_SPRINGS.glow[0] / motionDiv,
      MENU_LIQUID_SPRINGS.glow[1]
    );

    this.onDocPointerDownBound = (e: PointerEvent) => {
      if (!this.isOpen || this.isDestroyed) return;
      if (!this.shell.contains(e.target as Node)) {
        this.close();
      }
    };

    this.onDocKeyDownBound = (e: KeyboardEvent) => {
      if (e.key === "Escape" && this.isOpen && !this.isDestroyed) {
        e.preventDefault();
        this.close();
        this.triggerBtn.focus({ preventScroll: true });
      }
    };

    this.onWinPointerUpBound = () => {
      if (!this.isPressedTrigger || this.isDestroyed) return;
      this.isPressedTrigger = false;
      this.spSquish.setTarget(0);
      this.spRefr.setTarget(this.isHovered ? 1.1 : 0.92);
      this._kick();
    };

    LiquidGlassPopoverMenu._injectStyles();
    this._buildDOM();
    this._measureDimensions();
    this._syncShellAnchor();
    this._bindEvents();
    this._applyVisuals(init, 0, 0, 0, 0, 0, 0, 0, 0, 0, init, init);
    this._buildFilter();
  }

  private _buildDOM(): void {
    const { triggerLabel, triggerIcon, title, width, accentColor } = this.cfg;
    const estTrigW = Math.max(136, triggerLabel.length * 8 + 60);
    this.triggerWidth = estTrigW;

    // Reserve exact button footprint so surrounding content never shifts on expand
    css(this.container, {
      position: "relative",
      display: "inline-block",
      width: `${estTrigW}px`,
      height: `${this.triggerHeight}px`,
      maxWidth: "100%",
      boxSizing: "content-box",
    });
    this.container.innerHTML = "";
    this.rowBtns = [];

    // Single unified morphing glass shell: button capsule at p=0 -> compact modal at p=1
    const shell = document.createElement("div");
    shell.className = "lg-pop-shell";
    shell.setAttribute("role", this.isOpen ? "dialog" : "group");
    if (this.isOpen) shell.setAttribute("aria-label", title);
    css(shell, {
      position: "absolute",
      top: this.cfg.placement === "top" ? "auto" : "0",
      bottom: this.cfg.placement === "top" ? "0" : "auto",
      left: "50%",
      width: `${estTrigW}px`,
      height: `${this.triggerHeight}px`,
      borderRadius: `${this.triggerHeight / 2}px`,
      overflow: "hidden",
      isolation: "isolate",
      transformStyle: "flat",
      transformOrigin:
        this.cfg.placement === "top" ? "bottom center" : "top center",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(14,16,30,0.38) 100%)",
      boxShadow:
        "0 16px 38px rgba(0, 0, 0, 0.36), inset 0 1px 1.5px rgba(255, 255, 255, 0.56), inset 0 -1px 1px rgba(0, 0, 0, 0.22)",
      zIndex: this.isOpen ? "85" : "40",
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
    if (!LiquidGlassPopoverMenu.useBackdrop) {
      lensEl.style.backdropFilter = "blur(14px) saturate(180%) brightness(1.06)";
      (lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        "blur(14px) saturate(180%) brightness(1.06)";
    }

    const frostEl = document.createElement("div");
    frostEl.className = "lg-pop-frost";
    frostEl.setAttribute("aria-hidden", "true");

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

    // Trigger pill face (smoothly departs as the shell opens into the modal)
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "lg-pop-trigger";
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-expanded", String(this.isOpen));
    trigger.setAttribute("aria-label", this.cfg.ariaLabel);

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
        pointerEvents: "none",
      });
      trigger.appendChild(ico);
      this.triggerIconEl = ico;
    }

    const tLabel = document.createElement("span");
    tLabel.textContent = triggerLabel;
    css(tLabel, { pointerEvents: "none" });
    trigger.appendChild(tLabel);
    this.triggerLabelEl = tLabel;

    // Modal content anchored at fixed target width inside clipping shell (zero text reflow!)
    const modalContent = document.createElement("div");
    modalContent.className = "lg-pop-modal-content";
    modalContent.setAttribute("aria-hidden", String(!this.isOpen));
    css(modalContent, {
      position: "absolute",
      top: "0",
      left: "50%",
      width: `${width}px`,
      padding: "15px 15px 14px",
      display: "flex",
      flexDirection: "column",
      gap: "9px",
      boxSizing: "border-box",
      zIndex: "3",
      transformOrigin: "center top",
      willChange: "transform, opacity",
      opacity: this.isOpen ? "1" : "0",
      pointerEvents: this.isOpen ? "auto" : "none",
      visibility: this.isOpen ? "visible" : "hidden",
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

    shell.append(lensEl, frostEl, rimEl, modalContent, trigger, placeholderSvg);
    this.container.appendChild(shell);

    this.shell = shell;
    this.lensEl = lensEl;
    this.frostEl = frostEl;
    this.rimEl = rimEl;
    this.filterSvg = placeholderSvg;
    this.triggerBtn = trigger;
    this.modalContentEl = modalContent;

    this._renderPopoverContent(false);
  }

  private _renderPopoverContent(bindEvents: boolean): void {
    const { triggerIcon, title, subtitle, description, accentColor } = this.cfg;
    this.modalContentEl.innerHTML = "";
    this.rowBtns = [];

    const headerRow = document.createElement("div");
    css(headerRow, {
      display: "flex",
      alignItems: "center",
      gap: "9px",
    });

    if (triggerIcon) {
      const badgeDot = document.createElement("span");
      badgeDot.setAttribute("aria-hidden", "true");
      badgeDot.innerHTML = triggerIcon;
      css(badgeDot, {
        width: "28px",
        height: "28px",
        borderRadius: "9px",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: "12px",
        color: "#FFFFFF",
        flexShrink: "0",
        background: `color-mix(in srgb, ${accentColor} 38%, rgba(255,255,255,0.12))`,
        border: `1px solid color-mix(in srgb, ${accentColor} 56%, rgba(255,255,255,0.22))`,
      });
      headerRow.appendChild(badgeDot);
    }

    const titleCol = document.createElement("div");
    css(titleCol, {
      display: "flex",
      flexDirection: "column",
      minWidth: "0",
      flex: "1",
    });

    const titleEl = document.createElement("div");
    titleEl.className = "lg-pop-title";
    titleEl.textContent = title;
    titleCol.appendChild(titleEl);

    if (subtitle) {
      const subEl = document.createElement("div");
      subEl.className = "lg-pop-subtitle";
      subEl.textContent = subtitle;
      titleCol.appendChild(subEl);
    }

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "lg-pop-close";
    closeBtn.setAttribute("aria-label", "Close popover");
    closeBtn.tabIndex = this.isOpen ? 0 : -1;
    closeBtn.innerHTML = CLOSE_SVG;
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.close();
      this.triggerBtn.focus({ preventScroll: true });
    });

    headerRow.append(titleCol, closeBtn);
    this.modalContentEl.appendChild(headerRow);

    if (description) {
      const descEl = document.createElement("p");
      descEl.className = "lg-pop-desc";
      descEl.textContent = description;
      this.modalContentEl.appendChild(descEl);
    }

    if (this.cfg.items.length > 0) {
      const list = document.createElement("div");
      list.className = "lg-pop-list";

      this.rowBtns = this.cfg.items.map((item, idx) => {
        const row = document.createElement("button");
        row.type = "button";
        row.className = `lg-pop-row${item.danger ? " danger" : ""}`;
        row.tabIndex = this.isOpen ? 0 : -1;
        if (item.toggleable) {
          row.setAttribute("aria-pressed", String(Boolean(item.checked)));
        }
        row.dataset.index = String(idx);

        const left = document.createElement("span");
        css(left, {
          display: "flex",
          alignItems: "center",
          gap: "8px",
          minWidth: "0",
          flex: "1",
          pointerEvents: "none",
        });

        if (item.icon) {
          const icoWrap = document.createElement("span");
          icoWrap.innerHTML = item.icon;
          css(icoWrap, {
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "12px",
            color: item.danger ? "#FCA5A5" : accentColor,
            flexShrink: "0",
          });
          left.appendChild(icoWrap);
        }

        const txtCol = document.createElement("span");
        css(txtCol, {
          display: "flex",
          flexDirection: "column",
          minWidth: "0",
        });

        const lbl = document.createElement("span");
        lbl.className = "lg-pop-row-label";
        lbl.textContent = item.label;
        txtCol.appendChild(lbl);

        if (item.description) {
          const sub = document.createElement("span");
          sub.className = "lg-pop-row-desc";
          sub.textContent = item.description;
          txtCol.appendChild(sub);
        }

        left.appendChild(txtCol);
        row.appendChild(left);

        if (item.toggleable) {
          const sw = document.createElement("span");
          sw.className = "lg-pop-switch";
          css(sw, {
            background: item.checked ? accentColor : "rgba(255, 255, 255, 0.16)",
            border: "1px solid rgba(255, 255, 255, 0.24)",
            pointerEvents: "none",
          });
          const dot = document.createElement("span");
          dot.className = "lg-pop-switch-dot";
          dot.style.transform = item.checked ? "translateX(14px)" : "translateX(0)";
          sw.appendChild(dot);
          row.appendChild(sw);
        }

        list.appendChild(row);
        if (bindEvents) this._bindRowEvents(row, idx);
        return row;
      });
      this.modalContentEl.appendChild(list);
    }
  }

  private _bindRowEvents(row: HTMLButtonElement, idx: number): void {
    row.addEventListener("click", (e) => {
      e.stopPropagation();
      const item = this.cfg.items[idx];
      if (!item) return;
      this.spSquish.setValue(0.24);
      this.spSquish.setTarget(0);
      this.spRefr.setValue(1.26);
      this.spRefr.setTarget(this.isHovered ? 1.08 : 0.92);

      if (item.toggleable) {
        item.checked = !item.checked;
        row.setAttribute("aria-pressed", String(item.checked));
        const sw = row.querySelector<HTMLElement>(".lg-pop-switch");
        const dot = row.querySelector<HTMLElement>(".lg-pop-switch-dot");
        if (sw) {
          sw.style.background = item.checked
            ? this.cfg.accentColor
            : "rgba(255, 255, 255, 0.16)";
        }
        if (dot) {
          dot.style.transform = item.checked
            ? "translateX(14px)"
            : "translateX(0)";
        }
        this.cfg.onSelect({ ...item }, idx);
        this._kick();
      } else {
        this.close();
        this.cfg.onSelect({ ...item }, idx);
      }
    });
  }

  private _measureDimensions(): void {
    const iconPad = this.cfg.triggerIcon ? 24 : 0;
    const estTrigW = Math.max(
      128,
      Math.ceil(this.cfg.triggerLabel.length * 8.2 + 44 + iconPad)
    );
    const labelW = this.triggerBtn.scrollWidth;
    this.triggerWidth =
      !this.isOpen && labelW > 60 ? Math.max(128, Math.ceil(labelW)) : estTrigW;
    this.container.style.width = `${this.triggerWidth}px`;
    this.container.style.height = `${this.triggerHeight}px`;

    const measuredH = this.modalContentEl.scrollHeight;
    const estH =
      84 +
      (this.cfg.description ? 54 : 0) +
      this.cfg.items.length * 42;
    this.popHeight = Math.max(
      this.triggerHeight + 56,
      measuredH > 40 ? Math.ceil(measuredH) : estH
    );
  }

  private _syncShellAnchor(): void {
    const rect = this.container.getBoundingClientRect();
    const hasSpace =
      rect.width > 0 && typeof window !== "undefined";
    if (hasSpace) {
      const placement = computeFloatingMenuPlacement({
        triggerWidth: rect.width || this.triggerWidth,
        menuWidth: this.cfg.width,
        align: "center",
        preferredSide: this.cfg.placement,
        spaceBelow: window.innerHeight - rect.bottom - 16,
        spaceAbove: rect.top - 16,
        menuHeight: this.popHeight,
        gap: 0,
      });
      this.effectiveSide = placement.side;
      // Keep centered horizontally relative to button while clamping inside viewport
      const idealCenterOffset = (rect.width - this.cfg.width) / 2;
      this.offsetX = placement.offsetX - idealCenterOffset;
    } else {
      this.effectiveSide = this.cfg.placement;
      this.offsetX = 0;
    }

    if (this.effectiveSide === "top") {
      this.shell.style.top = "auto";
      this.shell.style.bottom = "0";
      this.shell.style.transformOrigin = "bottom center";
      this.modalContentEl.style.top = "auto";
      this.modalContentEl.style.bottom = "0";
      this.modalContentEl.style.transformOrigin = "center bottom";
    } else {
      this.shell.style.bottom = "auto";
      this.shell.style.top = "0";
      this.shell.style.transformOrigin = "top center";
      this.modalContentEl.style.bottom = "auto";
      this.modalContentEl.style.top = "0";
      this.modalContentEl.style.transformOrigin = "center top";
    }
  }

  private async _buildFilter(): Promise<void> {
    const token = ++this.filterBuildToken;
    const W = Math.max(80, Math.round(this.cfg.width));
    const H = Math.max(60, Math.round(this.popHeight));
    this.lastBuiltW = W;
    this.lastBuiltH = H;

    const opts: ResolvedSurfaceFilterOptions = {
      shape: "card",
      domeCurvature: 3.2,
      cornerSmoothing: 2.0,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: Math.min(this.cfg.bezelWidth, Math.floor(Math.min(W, H) * 0.44)),
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 3.4, saturation: 1.88, brightness: 1.05 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeEl = document.createElement("div");
    fakeEl.style.borderRadius = "22px";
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

    const res = await buildGlassFilterAsync(fakeEl, opts);
    if (this.isDestroyed || token !== this.filterBuildToken) {
      releaseFilterResult(res);
      return;
    }

    releaseFilterResult(this.filter);
    this.filter = res;
    if (this.filterSvg?.parentElement === this.shell) {
      this.filterSvg.replaceWith(res.svg);
    } else {
      this.shell.appendChild(res.svg);
    }
    this.filterSvg = res.svg;

    if (LiquidGlassPopoverMenu.useBackdrop) {
      const ref = `url(#${res.id})`;
      this.lensEl.style.backdropFilter = ref;
      (this.lensEl.style as unknown as Record<string, string>).webkitBackdropFilter = ref;
    }

    this.lastFilterW = 0;
    this.lastFilterH = 0;
    this._applyVisuals(
      this.spMorph.getValue(),
      this.spMorph.getVelocity(),
      this.spSquish.getValue(),
      this.spStretchX.getValue(),
      this.spStretchY.getValue(),
      this.spTiltX.getValue(),
      this.spTiltY.getValue(),
      this.spTransX.getValue(),
      this.spTransY.getValue(),
      this.spHoverGlow.getValue(),
      this.spTrigger.getValue(),
      this.spModal.getValue()
    );
    this._kick();
  }

  private _syncAccessibilityState(open: boolean): void {
    this.triggerBtn.setAttribute("aria-expanded", String(open));
    this.triggerBtn.tabIndex = open ? -1 : 0;
    this.modalContentEl.setAttribute("aria-hidden", String(!open));
    this.shell.setAttribute("role", open ? "dialog" : "group");
    if (open) {
      this.shell.setAttribute("aria-label", this.cfg.title);
      this.shell.style.zIndex = "85";
    } else {
      this.shell.removeAttribute("aria-label");
      this.shell.style.zIndex = "40";
    }

    const closeBtn = this.modalContentEl.querySelector<HTMLButtonElement>(".lg-pop-close");
    if (closeBtn) closeBtn.tabIndex = open ? 0 : -1;
    this.rowBtns.forEach((row) => {
      row.tabIndex = open ? 0 : -1;
    });
  }

  private _bindEvents(): void {
    this.triggerBtn.addEventListener("pointerdown", (e: PointerEvent) => {
      if (this.isDestroyed || this.isOpen || e.button !== 0) return;
      this.isPressedTrigger = true;
      this.spSquish.setTarget(0.55);
      this.spRefr.setTarget(1.38);
      this._kick();
    });

    this.triggerBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (this.isOpen) return;
      this.isPressedTrigger = false;
      this.open();
    });

    this.triggerBtn.addEventListener("keydown", (e: KeyboardEvent) => {
      if ((e.key === "Enter" || e.key === " " || e.key === "ArrowDown") && !this.isOpen) {
        e.preventDefault();
        this.open();
      }
    });

    this.shell.addEventListener("pointerenter", () => {
      if (this.isDestroyed) return;
      this.isHovered = true;
      this.spHoverGlow.setTarget(1);
      if (!this.isPressedTrigger) this.spRefr.setTarget(1.1);
      this._kick();
    });

    this.shell.addEventListener("pointermove", (e: PointerEvent) => {
      if (this.isDestroyed || !this.isOpen) return;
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
        this.spTiltX.setTarget(ny * -3.5);
        this.spTiltY.setTarget(nx * 3.5);
        this.spTransX.setTarget(nx * 3.8);
        this.spTransY.setTarget(ny * 3.0);
        this.spStretchX.setTarget(nx * 0.2);
        this.spStretchY.setTarget(ny * 0.2);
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
      if (!this.isPressedTrigger) this.spRefr.setTarget(0.92);
      this._kick();
    });

    this.rowBtns.forEach((row, idx) => {
      this._bindRowEvents(row, idx);
    });

    document.addEventListener("pointerdown", this.onDocPointerDownBound);
    document.addEventListener("keydown", this.onDocKeyDownBound);
    window.addEventListener("pointerup", this.onWinPointerUpBound);
    window.addEventListener("pointercancel", this.onWinPointerUpBound);

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.isDestroyed) return;
        const prevH = this.popHeight;
        this._measureDimensions();
        if (
          Math.abs(this.popHeight - prevH) > 3 &&
          Math.abs(this.popHeight - this.lastBuiltH) > 3
        ) {
          this._buildFilter();
        }
      });
      this.resizeObserver.observe(this.modalContentEl);
    }
  }

  public open(): void {
    if (this.isOpen || this.isDestroyed) return;
    this._measureDimensions();
    this._syncShellAnchor();

    if (
      Math.abs(this.cfg.width - this.lastBuiltW) > 2 ||
      Math.abs(this.popHeight - this.lastBuiltH) > 3
    ) {
      this._buildFilter();
    }

    this.isOpen = true;
    this.cfg.open = true;
    this._syncAccessibilityState(true);

    const motionDiv = this.reducedMotion ? 40 : 1;
    // Outward spring physics expansion into the frosted glass modal
    this.spMorph.setPhysics(215 / motionDiv, 17.5);
    this.spMorph.setTarget(1);
    // Dedicated smooth scale-down and fade-out for the departing trigger button
    this.spTrigger.setPhysics(280 / motionDiv, 26.0);
    this.spTrigger.setTarget(1);
    // Elastic spring scale-in and fade-in for the glass modal content
    this.spModal.setPhysics(230 / motionDiv, 17.0);
    this.spModal.setTarget(1);
    // Quick button-departure pop impulse -> modal expands into place
    this.spSquish.setValue(-0.18);
    this.spSquish.setTarget(0);
    this.spRefr.setValue(1.52);
    this.spRefr.setTarget(this.isHovered ? 1.08 : 0.92);

    this._kick();
    this.cfg.onOpenChange(true);
  }

  public close(): void {
    if (!this.isOpen || this.isDestroyed) return;
    this.isOpen = false;
    this.cfg.open = false;
    this._syncAccessibilityState(false);

    const motionDiv = this.reducedMotion ? 40 : 1;
    // Cushioned spring compression straight back into the button capsule
    this.spMorph.setPhysics(255 / motionDiv, 23.5);
    this.spMorph.setTarget(0);
    this.spTrigger.setPhysics(220 / motionDiv, 24.0);
    this.spTrigger.setTarget(0);
    // Crisp spring scale-down and fade-out for the glass modal content
    this.spModal.setPhysics(320 / motionDiv, 26.0);
    this.spModal.setTarget(0);
    this.spSquish.setValue(0.16);
    this.spSquish.setTarget(0);
    this.spTiltX.setTarget(0);
    this.spTiltY.setTarget(0);
    this.spTransX.setTarget(0);
    this.spTransY.setTarget(0);
    this.spStretchX.setTarget(0);
    this.spStretchY.setTarget(0);
    this.spRefr.setValue(1.3);
    this.spRefr.setTarget(this.isHovered ? 1.08 : 0.92);

    this._kick();
    this.cfg.onOpenChange(false);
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
      Math.min(0.06, (now - this.lastFrameTime) / 1000 || 0.016)
    );
    this.lastFrameTime = now;
    const subSteps = Math.max(1, Math.ceil(rawDt / 0.016));
    const dt = rawDt / subSteps;

    let p = this.spMorph.getValue();
    let morphVel = this.spMorph.getVelocity();
    let trigProg = this.spTrigger.getValue();
    let modalProg = this.spModal.getValue();
    let squish = this.spSquish.getValue();
    let refr = this.spRefr.getValue();
    let tiltX = this.spTiltX.getValue();
    let tiltY = this.spTiltY.getValue();
    let tx = this.spTransX.getValue();
    let ty = this.spTransY.getValue();
    let stretchX = this.spStretchX.getValue();
    let stretchY = this.spStretchY.getValue();
    let hoverGlow = this.spHoverGlow.getValue();

    for (let i = 0; i < subSteps; i++) {
      p = this.spMorph.update(dt);
      morphVel = this.spMorph.getVelocity();
      trigProg = this.spTrigger.update(dt);
      modalProg = this.spModal.update(dt);
      squish = this.spSquish.update(dt);
      refr = this.spRefr.update(dt);
      tiltX = this.spTiltX.update(dt);
      tiltY = this.spTiltY.update(dt);
      tx = this.spTransX.update(dt);
      ty = this.spTransY.update(dt);
      stretchX = this.spStretchX.update(dt);
      stretchY = this.spStretchY.update(dt);
      hoverGlow = this.spHoverGlow.update(dt);
    }

    this._applyVisuals(
      p,
      morphVel,
      squish,
      stretchX,
      stretchY,
      tiltX,
      tiltY,
      tx,
      ty,
      hoverGlow,
      trigProg,
      modalProg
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
          this.aimNy * 0.75 + morphVel * 0.14,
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
      this.spTrigger.isSettled() &&
      this.spModal.isSettled() &&
      this.spSquish.isSettled() &&
      this.spRefr.isSettled() &&
      this.spTiltX.isSettled() &&
      this.spTiltY.isSettled() &&
      this.spTransX.isSettled() &&
      this.spTransY.isSettled() &&
      this.spStretchX.isSettled() &&
      this.spStretchY.isSettled() &&
      this.spHoverGlow.isSettled();

    this.rafId =
      settled || this.isDestroyed
        ? null
        : requestAnimationFrame((t) => this._loop(t));
  }

  private _applyVisuals(
    p: number,
    morphVel: number,
    squish: number,
    stretchX: number,
    stretchY: number,
    tiltX: number,
    tiltY: number,
    tx: number,
    ty: number,
    hoverGlow: number,
    trigProg = Math.max(0, Math.min(1, p)),
    modalProg = Math.max(0, Math.min(1, p))
  ): void {
    // Allow subtle overshoot (>1) during expansion while keeping close clean (>=0)
    const geom = computeMenuMorphGeometry({
      morphProgress: p,
      morphVelocity: morphVel,
      triggerWidth: this.triggerWidth,
      triggerHeight: this.triggerHeight,
      menuWidth: this.cfg.width,
      expandedHeight: this.popHeight,
      triggerRadius: this.triggerHeight / 2,
      menuRadius: 22,
    });

    this.shell.style.width = `${geom.width.toFixed(2)}px`;
    this.shell.style.height = `${geom.height.toFixed(2)}px`;
    this.shell.style.borderRadius = `${geom.borderRadius.toFixed(2)}px`;

    const { pressSx, pressSy, dragMajor, dragMinor, angleDeg } =
      computeFluidElasticDeform({
        baseScale: 1,
        pressDepth: squish,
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

    const clamped = Math.max(0, Math.min(1, p));
    const liftY =
      this.effectiveSide === "top"
        ? -clamped * 6
        : clamped * 6;
    const shiftX = this.offsetX * clamped;

    this.shell.style.transform = `translateX(-50%) perspective(1000px) translate3d(${(
      tx + shiftX
    ).toFixed(2)}px, ${(ty + liftY).toFixed(2)}px, 0) rotateX(${tiltX.toFixed(
      2
    )}deg) rotateY(${tiltY.toFixed(2)}deg) ${elasticTransform} scale(${pressSx.toFixed(
      4
    )}, ${pressSy.toFixed(4)})`;

    // Trigger button smoothly scales down (1 -> 0.68) and fades out via its own spring
    const safeTrigProg = Math.max(0, Math.min(1, trigProg));
    const trigOpacity = Math.max(0, Math.min(1, 1 - safeTrigProg * 1.18));
    const trigScale = 1 - safeTrigProg * 0.32;
    this.triggerBtn.style.opacity = trigOpacity.toFixed(3);
    this.triggerBtn.style.transform = `scale(${trigScale.toFixed(4)})`;
    this.triggerBtn.style.pointerEvents =
      !this.isOpen && trigOpacity > 0.15 ? "auto" : "none";
    this.triggerBtn.style.visibility = trigOpacity > 0.01 ? "visible" : "hidden";

    // Modal content springs in/out with elastic scale (0.78 -> 1.0 + overshoot) and fade
    const modalOpacity = Math.max(0, Math.min(1, modalProg));
    const modalScale = 0.78 + modalProg * 0.22;
    const modalShiftY =
      (this.effectiveSide === "top" ? 12 : -12) * (1 - modalOpacity);

    this.frostEl.style.opacity = modalOpacity.toFixed(3);
    this.modalContentEl.style.opacity = modalOpacity.toFixed(3);
    this.modalContentEl.style.transform = `translate3d(-50%, ${modalShiftY.toFixed(
      2
    )}px, 0) scale(${modalScale.toFixed(4)})`;
    this.modalContentEl.style.pointerEvents =
      this.isOpen && modalOpacity > 0.35 ? "auto" : "none";
    this.modalContentEl.style.visibility =
      modalOpacity > 0.01 ? "visible" : "hidden";

    // Keep z-index elevated until fully compressed back into the button
    if (!this.isOpen && clamped < 0.03) {
      this.shell.style.zIndex = "40";
    } else if (clamped >= 0.03) {
      this.shell.style.zIndex = "85";
    }

    const glow = computeCardHoverGlow(
      Math.max(hoverGlow, clamped * 0.42),
      18 + clamped * 6 - Math.min(4, ty * 0.35),
      38 + hoverGlow * 14 + clamped * 16,
      0.36 + hoverGlow * 0.06 + clamped * 0.06,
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

    const rimOpacity = (0.28 + glow.innerOpacityBoost * 0.2).toFixed(3);
    const spotX = (50 + this.aimNx * 34).toFixed(1);
    const spotY = (14 + (this.aimNy + 0.5) * 32).toFixed(1);
    this.rimEl.style.background = `radial-gradient(circle at ${spotX}% ${spotY}%, rgba(255,255,255,${rimOpacity}) 0%, rgba(255,255,255,0.04) 48%, transparent 78%)`;

    if (this.filter) {
      this.filter.setSpecularLight(
        this.aimNx * 0.85,
        this.aimNy * 0.75 - 0.25
      );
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

  public updateOptions(partial: Partial<PopoverMenuOptions>): void {
    if (this.isDestroyed) return;

    const prevW = this.cfg.width;
    const prevOptics = `${this.cfg.refractiveIndex}|${this.cfg.glassThickness}|${this.cfg.bezelWidth}|${this.cfg.refractionScale}|${this.cfg.specularAlpha}|${this.cfg.aberration}`;
    let contentChanged = false;
    let triggerChanged = false;

    if (partial.triggerLabel !== undefined && partial.triggerLabel !== this.cfg.triggerLabel) {
      this.cfg.triggerLabel = partial.triggerLabel;
      triggerChanged = true;
    }
    if (partial.triggerIcon !== undefined && partial.triggerIcon !== this.cfg.triggerIcon) {
      this.cfg.triggerIcon = partial.triggerIcon;
      triggerChanged = true;
      contentChanged = true;
    }
    if (partial.title !== undefined && partial.title !== this.cfg.title) {
      this.cfg.title = partial.title;
      contentChanged = true;
    }
    if (partial.subtitle !== undefined && partial.subtitle !== this.cfg.subtitle) {
      this.cfg.subtitle = partial.subtitle;
      contentChanged = true;
    }
    if (partial.description !== undefined && partial.description !== this.cfg.description) {
      this.cfg.description = partial.description;
      contentChanged = true;
    }
    if (partial.items !== undefined) {
      this.cfg.items = partial.items.map((it) => ({ ...it }));
      contentChanged = true;
    }
    if (partial.placement !== undefined) this.cfg.placement = partial.placement;
    if (partial.width !== undefined) {
      this.cfg.width = Math.max(220, Math.min(360, partial.width));
    }
    if (partial.accentColor !== undefined && partial.accentColor !== this.cfg.accentColor) {
      this.cfg.accentColor = partial.accentColor;
      contentChanged = true;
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
          pointerEvents: "none",
        });
        this.triggerBtn.insertBefore(ico, this.triggerLabelEl);
        this.triggerIconEl = ico;
      }
      this.triggerIconEl.innerHTML = this.cfg.triggerIcon;
      this.triggerIconEl.style.color = this.cfg.accentColor;
    } else if (this.triggerIconEl) {
      this.triggerIconEl.remove();
      this.triggerIconEl = null;
    }

    this.modalContentEl.style.width = `${this.cfg.width}px`;
    if (this.isOpen) {
      this.shell.setAttribute("aria-label", this.cfg.title);
    }

    if (contentChanged) {
      this._renderPopoverContent(true);
    }

    this._measureDimensions();
    this._syncShellAnchor();

    if (partial.open !== undefined && partial.open !== this.isOpen) {
      if (partial.open) this.open();
      else this.close();
    }

    const nextOptics = `${this.cfg.refractiveIndex}|${this.cfg.glassThickness}|${this.cfg.bezelWidth}|${this.cfg.refractionScale}|${this.cfg.specularAlpha}|${this.cfg.aberration}`;
    if (
      triggerChanged ||
      contentChanged ||
      prevW !== this.cfg.width ||
      prevOptics !== nextOptics
    ) {
      this._buildFilter();
    }

    this._applyVisuals(
      this.spMorph.getValue(),
      this.spMorph.getVelocity(),
      this.spSquish.getValue(),
      this.spStretchX.getValue(),
      this.spStretchY.getValue(),
      this.spTiltX.getValue(),
      this.spTiltY.getValue(),
      this.spTransX.getValue(),
      this.spTransY.getValue(),
      this.spHoverGlow.getValue(),
      this.spTrigger.getValue(),
      this.spModal.getValue()
    );
    this._kick();
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.resizeObserver?.disconnect();
    document.removeEventListener("pointerdown", this.onDocPointerDownBound);
    document.removeEventListener("keydown", this.onDocKeyDownBound);
    window.removeEventListener("pointerup", this.onWinPointerUpBound);
    window.removeEventListener("pointercancel", this.onWinPointerUpBound);
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    releaseFilterResult(this.filter);
    this.filterSvg?.remove();
    this.container.innerHTML = "";
  }
}
