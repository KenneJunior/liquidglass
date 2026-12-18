/**
 * LiquidGlassPopoverMenu
 *
 * Floating anchored Liquid Glass popover menu with a translucent directional
 * caret/beak pointing back to the trigger, header context, toggleable or action
 * rows, automatic viewport-space flipping (top vs bottom), and spring motion.
 */

import type {
  FilterCacheResult,
  PopoverMenuItem,
  PopoverMenuOptions,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync } from "./filters.ts";
import {
  POPOVER_LIQUID_SPRINGS,
  computeFloatingMenuPlacement,
} from "../core/ComponentUtils.ts";
import {
  computeChromaticScales,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { Spring } from "../core/Spring.ts";

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

interface InternalPopoverConfig {
  triggerLabel: string;
  triggerIcon: string;
  title: string;
  subtitle: string;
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
  private isDestroyed = false;

  private spOpen: Spring;
  private spRefr: Spring;

  private rootEl!: HTMLElement;
  private triggerBtn!: HTMLButtonElement;
  private popoverEl!: HTMLElement;
  private caretEl!: HTMLElement;
  private rowBtns: HTMLButtonElement[] = [];

  private triggerFilter?: FilterCacheResult;
  private popoverFilter?: FilterCacheResult;
  private filterBuildToken = 0;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private readonly onDocPointerDownBound: (e: PointerEvent) => void;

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
      .lg-pop-root {
        position: relative;
        display: inline-block;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      }
      .lg-pop-trigger {
        appearance: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 9px;
        height: 46px;
        padding: 0 18px;
        border-radius: 23px;
        color: #FFFFFF;
        font: 600 13.5px/1 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        text-shadow: 0 1px 5px rgba(0,0,0,0.34);
        cursor: pointer;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
      }
      .lg-pop-trigger:focus-visible,
      .lg-pop-row:focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.85);
        outline-offset: -2px;
      }
      .lg-pop-row {
        appearance: none;
        border: 1px solid transparent;
        background: transparent;
        width: 100%;
        padding: 9px 10px;
        border-radius: 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        color: rgba(255, 255, 255, 0.92);
        text-align: left;
        cursor: pointer;
        transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
      }
      .lg-pop-row:hover {
        background: rgba(255, 255, 255, 0.1);
        border-color: rgba(255, 255, 255, 0.16);
      }
      .lg-pop-row:active {
        transform: scale(0.985);
      }
      .lg-pop-row.danger:hover {
        background: rgba(248, 113, 113, 0.18);
        border-color: rgba(252, 165, 165, 0.35);
      }
      .lg-pop-switch {
        width: 34px;
        height: 20px;
        border-radius: 999px;
        position: relative;
        flex-shrink: 0;
        transition: background-color 0.2s ease, border-color 0.2s ease;
      }
      .lg-pop-switch-dot {
        position: absolute;
        top: 2px;
        left: 2px;
        width: 14px;
        height: 14px;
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
    `;
    document.head.appendChild(style);
  }

  constructor(
    private readonly container: HTMLElement,
    options: PopoverMenuOptions = {}
  ) {
    const items = options.items?.length
      ? options.items
      : [
          {
            id: "chromatic",
            label: "Chromatic Dispersion",
            description: "Split RGB edge wavelength",
            icon: '<i class="fa-solid fa-rainbow"></i>',
            toggleable: true,
            checked: true,
          },
          {
            id: "magnetic",
            label: "Magnetic Rim Track",
            description: "Follow cursor specular gleam",
            icon: '<i class="fa-solid fa-magnet"></i>',
            toggleable: true,
            checked: false,
          },
          {
            id: "inspect",
            label: "Inspect Snell Grid",
            description: "Reveal ray displacement vectors",
            icon: '<i class="fa-solid fa-grid-2"></i>',
          },
          {
            id: "clear",
            label: "Reset Layer State",
            icon: '<i class="fa-solid fa-rotate-left"></i>',
            danger: true,
          },
        ];

    this.cfg = {
      triggerLabel: options.triggerLabel ?? "Quick Lens",
      triggerIcon: options.triggerIcon ?? '<i class="fa-solid fa-wand-magic-sparkles"></i>',
      title: options.title ?? "Surface Optics",
      subtitle: options.subtitle ?? "Live contextual lens controls",
      items: items.map((it) => ({ ...it })),
      placement: options.placement ?? "bottom",
      open: options.open ?? false,
      width: Math.max(210, Math.min(380, options.width ?? 276)),
      accentColor: options.accentColor ?? "#818cf8",
      refractiveIndex: options.refractiveIndex ?? 1.72,
      glassThickness: options.glassThickness ?? 96,
      bezelWidth: options.bezelWidth ?? 24,
      refractionScale: options.refractionScale ?? 1.4,
      specularAlpha: options.specularAlpha ?? 0.66,
      aberration: options.aberration ?? 0.48,
      ariaLabel: options.ariaLabel ?? options.triggerLabel ?? "Popover menu",
      onSelect: options.onSelect ?? (() => {}),
      onOpenChange: options.onOpenChange ?? (() => {}),
    };

    this.isOpen = this.cfg.open;
    const init = this.isOpen ? 1 : 0;
    this.spOpen = new Spring(init, ...POPOVER_LIQUID_SPRINGS.openEnter);
    this.spRefr = new Spring(0.95, ...POPOVER_LIQUID_SPRINGS.refr);

    this.onDocPointerDownBound = (e: PointerEvent) => {
      if (!this.isOpen || this.isDestroyed) return;
      if (!this.rootEl.contains(e.target as Node)) {
        this.close();
      }
    };

    LiquidGlassPopoverMenu._injectStyles();
    this._buildDOM();
    this._bindEvents();
    this._applyOpenFrame(init);
    this._buildFilters();
  }

  private _buildDOM(): void {
    css(this.container, {
      position: "relative",
      display: "inline-block",
      maxWidth: "100%",
    });
    this.container.innerHTML = "";

    const { triggerLabel, triggerIcon, title, subtitle, width, accentColor } =
      this.cfg;

    const root = document.createElement("div");
    root.className = "lg-pop-root";

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "lg-pop-trigger";
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-expanded", String(this.isOpen));
    trigger.setAttribute("aria-label", this.cfg.ariaLabel);
    css(trigger, {
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.05) 55%, rgba(255,255,255,0.09) 100%)",
      border: "1px solid rgba(255, 255, 255, 0.28)",
      boxShadow:
        "0 12px 28px rgba(0,0,0,0.28), inset 0 1.5px 0 rgba(255,255,255,0.44), inset 0 -1px 0 rgba(255,255,255,0.12)",
    });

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
    }

    const tLabel = document.createElement("span");
    tLabel.textContent = triggerLabel;
    css(tLabel, { pointerEvents: "none" });
    trigger.appendChild(tLabel);

    const popover = document.createElement("div");
    popover.setAttribute("role", "dialog");
    popover.setAttribute("aria-label", title);
    css(popover, {
      position: "absolute",
      top: "60px",
      left: "0",
      width: `${width}px`,
      padding: "12px",
      borderRadius: "20px",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.17) 0%, rgba(16,20,36,0.48) 100%)",
      border: "1px solid rgba(255, 255, 255, 0.3)",
      boxShadow:
        "0 26px 56px rgba(0,0,0,0.46), inset 0 1.5px 0 rgba(255,255,255,0.46), inset 0 -1px 0 rgba(255,255,255,0.14)",
      zIndex: "70",
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      gap: "8px",
      transformOrigin: "top center",
    });

    // Translucent directional glass caret anchored to trigger center
    const caret = document.createElement("div");
    caret.setAttribute("aria-hidden", "true");
    css(caret, {
      position: "absolute",
      width: "14px",
      height: "14px",
      top: "-8px",
      left: "50%",
      transform: "translateX(-50%) rotate(45deg)",
      background: "rgba(255, 255, 255, 0.16)",
      borderTop: "1px solid rgba(255, 255, 255, 0.36)",
      borderLeft: "1px solid rgba(255, 255, 255, 0.36)",
      backdropFilter: "blur(8px)",
      borderRadius: "3px 0 0 0",
      pointerEvents: "none",
    });
    popover.appendChild(caret);

    const header = document.createElement("div");
    css(header, {
      padding: "2px 6px 8px",
      borderBottom: "1px solid rgba(255, 255, 255, 0.12)",
      display: "flex",
      flexDirection: "column",
      gap: "2px",
    });

    const titleEl = document.createElement("div");
    titleEl.textContent = title;
    css(titleEl, {
      fontSize: "13.5px",
      fontWeight: "700",
      color: "#FFFFFF",
      letterSpacing: "-0.01em",
    });
    header.appendChild(titleEl);

    if (subtitle) {
      const subEl = document.createElement("div");
      subEl.textContent = subtitle;
      css(subEl, {
        fontSize: "11.5px",
        color: "rgba(255, 255, 255, 0.58)",
      });
      header.appendChild(subEl);
    }

    popover.appendChild(header);

    const list = document.createElement("div");
    css(list, {
      display: "flex",
      flexDirection: "column",
      gap: "4px",
    });

    this.rowBtns = this.cfg.items.map((item, idx) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = `lg-pop-row${item.danger ? " danger" : ""}`;
      if (item.toggleable) {
        row.setAttribute("aria-pressed", String(Boolean(item.checked)));
      }
      row.dataset.index = String(idx);

      const left = document.createElement("span");
      css(left, {
        display: "flex",
        alignItems: "center",
        gap: "10px",
        minWidth: "0",
        flex: "1",
        pointerEvents: "none",
      });

      if (item.icon) {
        const icoWrap = document.createElement("span");
        icoWrap.innerHTML = item.icon;
        css(icoWrap, {
          width: "28px",
          height: "28px",
          borderRadius: "9px",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "12.5px",
          flexShrink: "0",
          background: item.danger
            ? "rgba(248, 113, 113, 0.16)"
            : `color-mix(in srgb, ${accentColor} 20%, rgba(255,255,255,0.08))`,
          color: item.danger ? "#FCA5A5" : "#FFFFFF",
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
      lbl.textContent = item.label;
      css(lbl, {
        fontSize: "12.5px",
        fontWeight: "600",
        color: item.danger ? "#FECACA" : "#FFFFFF",
      });
      txtCol.appendChild(lbl);

      if (item.description) {
        const desc = document.createElement("span");
        desc.textContent = item.description;
        css(desc, {
          fontSize: "11px",
          color: "rgba(255, 255, 255, 0.56)",
          marginTop: "2px",
        });
        txtCol.appendChild(desc);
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
      return row;
    });

    popover.appendChild(list);
    root.append(trigger, popover);
    this.container.appendChild(root);

    this.rootEl = root;
    this.triggerBtn = trigger;
    this.popoverEl = popover;
    this.caretEl = caret;
  }

  private async _buildFilters(): Promise<void> {
    const token = ++this.filterBuildToken;
    const attach = async (
      el: HTMLElement,
      w: number,
      h: number,
      radius: number,
      shape: "pill" | "card",
      assign: (res: FilterCacheResult) => void
    ) => {
      const opts: ResolvedSurfaceFilterOptions = {
        shape,
        domeCurvature: shape === "pill" ? 2.4 : 3.2,
        cornerSmoothing: 2.8,
        glassThickness: this.cfg.glassThickness,
        bezelWidth: Math.min(this.cfg.bezelWidth, Math.floor(Math.min(w, h) * 0.44)),
        refractiveIndex: this.cfg.refractiveIndex,
        refractionScale: this.cfg.refractionScale,
        specularAlpha: this.cfg.specularAlpha,
        backdrop: { blur: 0.9, saturation: 1.72, brightness: 1.06 },
        maxTilt: 0,
        reducedMotion: false,
        aberration: this.cfg.aberration,
        magneticPull: 0,
      };

      const fakeEl = document.createElement("div");
      fakeEl.style.borderRadius = `${radius}px`;
      Object.defineProperty(fakeEl, "getBoundingClientRect", {
        value: () => ({
          width: w,
          height: h,
          top: 0,
          left: 0,
          right: w,
          bottom: h,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        }),
      });

      const res = await buildGlassFilterAsync(fakeEl, opts);
      if (this.isDestroyed || token !== this.filterBuildToken) {
        res.svg.remove();
        return;
      }
      assign(res);
      const prev = el.querySelector("svg[data-lg-filter]");
      if (prev) prev.replaceWith(res.svg);
      else el.appendChild(res.svg);
      res.svg.setAttribute("data-lg-filter", "1");

      if (LiquidGlassPopoverMenu.useBackdrop) {
        const ref = `url(#${res.id})`;
        el.style.backdropFilter = ref;
        (el.style as unknown as Record<string, string>).webkitBackdropFilter = ref;
      } else {
        const fb = "blur(14px) saturate(165%) brightness(1.06)";
        el.style.backdropFilter = fb;
        (el.style as unknown as Record<string, string>).webkitBackdropFilter = fb;
      }
    };

    const trigW = Math.max(120, Math.round(this.triggerBtn.getBoundingClientRect().width || 152));
    attach(this.triggerBtn, trigW, 46, 23, "pill", (res) => {
      this.triggerFilter?.svg.remove();
      this.triggerFilter = res;
    });

    const popH = Math.max(160, this.cfg.items.length * 48 + 72);
    attach(this.popoverEl, this.cfg.width, popH, 20, "card", (res) => {
      this.popoverFilter?.svg.remove();
      this.popoverFilter = res;
    });
  }

  private _bindEvents(): void {
    this.triggerBtn.addEventListener("click", () => {
      if (this.isOpen) this.close();
      else this.open();
    });

    this.triggerBtn.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Escape" && this.isOpen) {
        e.preventDefault();
        this.close();
      }
    });

    this.popoverEl.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Escape" && this.isOpen) {
        e.preventDefault();
        this.close();
        this.triggerBtn.focus({ preventScroll: true });
      }
    });

    this.rowBtns.forEach((row, idx) => {
      row.addEventListener("click", () => {
        const item = this.cfg.items[idx];
        if (!item) return;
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
        } else {
          this.close();
          this.cfg.onSelect({ ...item }, idx);
        }
      });
    });

    document.addEventListener("pointerdown", this.onDocPointerDownBound);
  }

  public open(): void {
    if (this.isOpen || this.isDestroyed) return;
    this.isOpen = true;
    this.triggerBtn.setAttribute("aria-expanded", "true");
    this.spOpen.setPhysics(...POPOVER_LIQUID_SPRINGS.openEnter);
    this.spOpen.setTarget(1);
    this.spRefr.setTarget(1.26);

    const rect = this.triggerBtn.getBoundingClientRect();
    const estH = Math.max(170, this.popoverEl.scrollHeight || 220);
    const placement = computeFloatingMenuPlacement({
      triggerWidth: rect.width || 152,
      menuWidth: this.cfg.width,
      align: "center",
      preferredSide: this.cfg.placement,
      spaceBelow: window.innerHeight - rect.bottom - 16,
      spaceAbove: rect.top - 16,
      menuHeight: estH,
      gap: 14,
    });

    this.popoverEl.style.left = `${placement.offsetX.toFixed(1)}px`;
    this.caretEl.style.left = `${placement.caretX.toFixed(1)}px`;

    if (placement.side === "top") {
      this.popoverEl.style.top = "auto";
      this.popoverEl.style.bottom = `${46 + placement.offsetY}px`;
      this.popoverEl.style.transformOrigin = `${placement.caretX.toFixed(0)}px bottom`;
      this.caretEl.style.top = "auto";
      this.caretEl.style.bottom = "-8px";
      this.caretEl.style.transform = "translateX(-50%) rotate(225deg)";
    } else {
      this.popoverEl.style.bottom = "auto";
      this.popoverEl.style.top = `${46 + placement.offsetY}px`;
      this.popoverEl.style.transformOrigin = `${placement.caretX.toFixed(0)}px top`;
      this.caretEl.style.bottom = "auto";
      this.caretEl.style.top = "-8px";
      this.caretEl.style.transform = "translateX(-50%) rotate(45deg)";
    }

    this._kick();
    this.cfg.onOpenChange(true);
  }

  public close(): void {
    if (!this.isOpen || this.isDestroyed) return;
    this.isOpen = false;
    this.triggerBtn.setAttribute("aria-expanded", "false");
    this.spOpen.setPhysics(...POPOVER_LIQUID_SPRINGS.openExit);
    this.spOpen.setTarget(0);
    this.spRefr.setTarget(0.95);
    this._kick();
    this.cfg.onOpenChange(false);
  }

  private _kick(): void {
    if (this.rafId === null && !this.isDestroyed) {
      this.lastFrameTime = performance.now();
      this.rafId = requestAnimationFrame((now) => this._loop(now));
    }
  }

  private _loop(now = performance.now()): void {
    if (this.isDestroyed) return;
    this.rafId = null;

    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.04) || 0.016;
    this.lastFrameTime = now;

    this.spOpen.update(dt);
    this.spRefr.update(dt);

    const moving = !this.spOpen.isSettled() || !this.spRefr.isSettled();

    this._applyOpenFrame(this.spOpen.getValue());

    const refr = this.spRefr.getValue();
    for (const res of [this.triggerFilter, this.popoverFilter]) {
      if (!res) continue;
      const { scaleR, scaleG, scaleB } = computeChromaticScales(
        res.maxDisp * this.cfg.refractionScale * refr,
        res.maxSafeScale,
        this.cfg.aberration
      );
      if (res.isChromatic && res.mapElR && res.mapElG && res.mapElB) {
        res.mapElR.setAttribute("scale", scaleR.toFixed(3));
        res.mapElG.setAttribute("scale", scaleG.toFixed(3));
        res.mapElB.setAttribute("scale", scaleB.toFixed(3));
      } else {
        res.mapElG?.setAttribute("scale", scaleG.toFixed(3));
      }
    }

    if (moving) this._kick();
  }

  private _applyOpenFrame(p: number): void {
    const clamped = Math.max(0, Math.min(1.06, p));
    const opacity = Math.max(0, Math.min(1, clamped * 1.18));
    const scale = 0.84 + clamped * 0.16;
    const isTop = this.popoverEl.style.transformOrigin.includes("bottom");
    const slideY = (1 - clamped) * (isTop ? 12 : -12);

    this.popoverEl.style.opacity = opacity.toFixed(3);
    this.popoverEl.style.transform = `translate3d(0, ${slideY.toFixed(
      2
    )}px, 0) scale(${scale.toFixed(4)})`;
    const visible = clamped > 0.02;
    this.popoverEl.style.pointerEvents =
      visible && this.isOpen ? "auto" : "none";
    this.popoverEl.style.visibility = visible ? "visible" : "hidden";
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    document.removeEventListener("pointerdown", this.onDocPointerDownBound);
    this.triggerFilter?.svg.remove();
    this.popoverFilter?.svg.remove();
    this.container.innerHTML = "";
  }
}
