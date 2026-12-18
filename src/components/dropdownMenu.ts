/**
 * LiquidGlassDropdownMenu
 *
 * Detached refractive glass dropdown menu. Unlike LiquidGlassMenu (which morphs a
 * single shell in place), DropdownMenu keeps the glass trigger pill anchored and
 * reveals a layered floating refractive dropdown sheet below with grouped
 * sections, icons, keyboard shortcuts, danger tinting, and a velocity-stretching
 * highlight capsule.
 */

import type {
  DropdownMenuItem,
  DropdownMenuOptions,
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync } from "./filters.ts";
import {
  POPOVER_LIQUID_SPRINGS,
  computeFloatingMenuPlacement,
  computeMenuHighlightStretch,
} from "../core/ComponentUtils.ts";
import {
  computeChromaticScales,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { Spring } from "../core/Spring.ts";

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

const CHEVRON_SVG =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>';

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
  private focusedIndex = 0;
  private isDestroyed = false;

  private spOpen: Spring;
  private spChevron: Spring;
  private spHighlightY: Spring;
  private spHighlightH: Spring;
  private spHighlightAlpha: Spring;
  private spRefr: Spring;

  private rootEl!: HTMLElement;
  private triggerBtn!: HTMLButtonElement;
  private chevronEl!: HTMLElement;
  private panelEl!: HTMLElement;
  private highlightEl!: HTMLElement;
  private itemBtns: HTMLButtonElement[] = [];

  private triggerFilter?: FilterCacheResult;
  private panelFilter?: FilterCacheResult;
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
    if (document.getElementById("lg-dropdown-menu-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-dropdown-menu-styles";
    style.textContent = `
      .lg-dd-root {
        position: relative;
        display: inline-block;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      }
      .lg-dd-trigger {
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
      .lg-dd-trigger:focus-visible,
      .lg-dd-item:focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.85);
        outline-offset: -2px;
      }
      .lg-dd-section-label {
        padding: 6px 12px 4px;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: rgba(255, 255, 255, 0.46);
      }
      .lg-dd-divider {
        height: 1px;
        margin: 4px 8px;
        background: rgba(255, 255, 255, 0.14);
      }
      .lg-dd-item {
        position: relative;
        z-index: 1;
        appearance: none;
        border: none;
        background: transparent;
        width: 100%;
        padding: 9px 11px;
        border-radius: 10px;
        color: rgba(255, 255, 255, 0.9);
        font: 500 13px/1.2 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        text-align: left;
        cursor: pointer;
        transition: color 0.14s ease;
      }
      .lg-dd-item.danger {
        color: #FCA5A5;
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
          { id: "new-preset", label: "New Glass Layer", icon: '<i class="fa-solid fa-plus"></i>', shortcut: "⌘N", section: "Workspace" },
          { id: "duplicate", label: "Duplicate Surface", icon: '<i class="fa-regular fa-clone"></i>', shortcut: "⌘D" },
          { id: "share", label: "Share Snapshot", icon: '<i class="fa-solid fa-share-nodes"></i>', shortcut: "⇧⌘S" },
          { id: "delete", label: "Delete Layer", icon: '<i class="fa-regular fa-trash-can"></i>', dividerBefore: true, danger: true },
        ];

    this.cfg = {
      triggerLabel: options.triggerLabel ?? "Options",
      triggerIcon: options.triggerIcon ?? '<i class="fa-solid fa-sliders"></i>',
      items,
      open: options.open ?? false,
      align: options.align ?? "left",
      menuWidth: Math.max(185, Math.min(360, options.menuWidth ?? 236)),
      accentColor: options.accentColor ?? "#818cf8",
      refractiveIndex: options.refractiveIndex ?? 1.68,
      glassThickness: options.glassThickness ?? 94,
      bezelWidth: options.bezelWidth ?? 22,
      refractionScale: options.refractionScale ?? 1.35,
      specularAlpha: options.specularAlpha ?? 0.64,
      aberration: options.aberration ?? 0.45,
      ariaLabel: options.ariaLabel ?? options.triggerLabel ?? "Dropdown menu",
      onSelect: options.onSelect ?? (() => {}),
      onOpenChange: options.onOpenChange ?? (() => {}),
    };

    this.isOpen = this.cfg.open;
    const init = this.isOpen ? 1 : 0;
    this.spOpen = new Spring(init, ...POPOVER_LIQUID_SPRINGS.openEnter);
    this.spChevron = new Spring(init, ...POPOVER_LIQUID_SPRINGS.chevron);
    this.spHighlightY = new Spring(8, ...POPOVER_LIQUID_SPRINGS.highlightY);
    this.spHighlightH = new Spring(34, ...POPOVER_LIQUID_SPRINGS.highlightH);
    this.spHighlightAlpha = new Spring(0, ...POPOVER_LIQUID_SPRINGS.highlightAlpha);
    this.spRefr = new Spring(0.95, ...POPOVER_LIQUID_SPRINGS.refr);

    this.onDocPointerDownBound = (e: PointerEvent) => {
      if (!this.isOpen || this.isDestroyed) return;
      if (!this.rootEl.contains(e.target as Node)) {
        this.close();
      }
    };

    LiquidGlassDropdownMenu._injectStyles();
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

    const { triggerLabel, triggerIcon, menuWidth, accentColor } = this.cfg;
    const root = document.createElement("div");
    root.className = "lg-dd-root";

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "lg-dd-trigger";
    trigger.setAttribute("aria-haspopup", "menu");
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

    const labelSpan = document.createElement("span");
    labelSpan.textContent = triggerLabel;
    css(labelSpan, { pointerEvents: "none" });
    trigger.appendChild(labelSpan);

    const chev = document.createElement("span");
    chev.innerHTML = CHEVRON_SVG;
    css(chev, {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      color: "rgba(255,255,255,0.78)",
      fontSize: "13px",
      pointerEvents: "none",
    });
    trigger.appendChild(chev);

    const panel = document.createElement("div");
    panel.setAttribute("role", "menu");
    css(panel, {
      position: "absolute",
      top: "56px",
      left: "0",
      width: `${menuWidth}px`,
      padding: "6px",
      borderRadius: "18px",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(16,20,36,0.46) 100%)",
      border: "1px solid rgba(255, 255, 255, 0.28)",
      boxShadow:
        "0 24px 52px rgba(0,0,0,0.44), inset 0 1.5px 0 rgba(255,255,255,0.45), inset 0 -1px 0 rgba(255,255,255,0.14)",
      zIndex: "65",
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      transformOrigin: "top left",
    });

    const highlight = document.createElement("div");
    highlight.setAttribute("aria-hidden", "true");
    css(highlight, {
      position: "absolute",
      left: "6px",
      right: "6px",
      top: "0",
      height: "34px",
      borderRadius: "10px",
      pointerEvents: "none",
      opacity: "0",
      zIndex: "0",
      background: `linear-gradient(180deg, color-mix(in srgb, ${accentColor} 32%, rgba(255,255,255,0.14)) 0%, color-mix(in srgb, ${accentColor} 18%, rgba(255,255,255,0.05)) 100%)`,
      border: `1px solid color-mix(in srgb, ${accentColor} 46%, rgba(255,255,255,0.22))`,
    });
    panel.appendChild(highlight);

    this.itemBtns = [];
    this.cfg.items.forEach((item, idx) => {
      if (item.dividerBefore) {
        const div = document.createElement("div");
        div.className = "lg-dd-divider";
        panel.appendChild(div);
      }
      if (item.section) {
        const sec = document.createElement("div");
        sec.className = "lg-dd-section-label";
        sec.textContent = item.section;
        panel.appendChild(sec);
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `lg-dd-item${item.danger ? " danger" : ""}`;
      btn.setAttribute("role", "menuitem");
      btn.disabled = Boolean(item.disabled);
      btn.dataset.index = String(idx);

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
          opacity: "0.9",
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
          fontSize: "11px",
          fontFamily: "'JetBrains Mono', monospace",
          opacity: "0.52",
          pointerEvents: "none",
        });
        btn.appendChild(sc);
      }

      panel.appendChild(btn);
      this.itemBtns.push(btn);
    });

    root.append(trigger, panel);
    this.container.appendChild(root);

    this.rootEl = root;
    this.triggerBtn = trigger;
    this.chevronEl = chev;
    this.panelEl = panel;
    this.highlightEl = highlight;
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
        cornerSmoothing: 2.6,
        glassThickness: this.cfg.glassThickness,
        bezelWidth: Math.min(this.cfg.bezelWidth, Math.floor(Math.min(w, h) * 0.45)),
        refractiveIndex: this.cfg.refractiveIndex,
        refractionScale: this.cfg.refractionScale,
        specularAlpha: this.cfg.specularAlpha,
        backdrop: { blur: 0.85, saturation: 1.7, brightness: 1.06 },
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

      if (LiquidGlassDropdownMenu.useBackdrop) {
        const ref = `url(#${res.id})`;
        el.style.backdropFilter = ref;
        (el.style as unknown as Record<string, string>).webkitBackdropFilter = ref;
      } else {
        const fb = "blur(14px) saturate(165%) brightness(1.06)";
        el.style.backdropFilter = fb;
        (el.style as unknown as Record<string, string>).webkitBackdropFilter = fb;
      }
    };

    const trigW = Math.max(120, Math.round(this.triggerBtn.getBoundingClientRect().width || 156));
    attach(this.triggerBtn, trigW, 46, 23, "pill", (res) => {
      this.triggerFilter?.svg.remove();
      this.triggerFilter = res;
    });

    const estH = Math.max(110, this.cfg.items.length * 40 + 24);
    attach(this.panelEl, this.cfg.menuWidth, estH, 18, "card", (res) => {
      this.panelFilter?.svg.remove();
      this.panelFilter = res;
    });
  }

  private _bindEvents(): void {
    this.triggerBtn.addEventListener("click", () => {
      if (this.isOpen) this.close();
      else this.open();
    });

    this.triggerBtn.addEventListener("keydown", (e: KeyboardEvent) => {
      if ((e.key === "ArrowDown" || e.key === "Enter") && !this.isOpen) {
        e.preventDefault();
        this.open();
      } else if (e.key === "Escape" && this.isOpen) {
        e.preventDefault();
        this.close();
      }
    });

    this.panelEl.addEventListener("keydown", (e: KeyboardEvent) => {
      if (!this.isOpen) return;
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
      }
    });

    this.itemBtns.forEach((btn, idx) => {
      btn.addEventListener("pointerenter", () => {
        if (!this.cfg.items[idx]?.disabled) {
          this._highlightItem(idx);
        }
      });
      btn.addEventListener("focus", () => {
        this.focusedIndex = idx;
        this._highlightItem(idx);
      });
      btn.addEventListener("click", () => {
        const item = this.cfg.items[idx];
        if (!item || item.disabled) return;
        this.close();
        this.cfg.onSelect(item, idx);
      });
    });

    this.panelEl.addEventListener("pointerleave", () => {
      this.spHighlightAlpha.setTarget(0);
      this._kick();
    });

    document.addEventListener("pointerdown", this.onDocPointerDownBound);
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
    this.focusedIndex = next;
    this.itemBtns[next]?.focus({ preventScroll: true });
  }

  private _highlightItem(idx: number): void {
    const btn = this.itemBtns[idx];
    if (!btn) return;
    const item = this.cfg.items[idx];
    const isDanger = Boolean(item?.danger);
    this.highlightEl.style.background = isDanger
      ? "linear-gradient(180deg, rgba(248,113,113,0.28) 0%, rgba(185,28,28,0.22) 100%)"
      : `linear-gradient(180deg, color-mix(in srgb, ${this.cfg.accentColor} 32%, rgba(255,255,255,0.14)) 0%, color-mix(in srgb, ${this.cfg.accentColor} 18%, rgba(255,255,255,0.05)) 100%)`;
    this.highlightEl.style.borderColor = isDanger
      ? "rgba(252,165,165,0.45)"
      : `color-mix(in srgb, ${this.cfg.accentColor} 46%, rgba(255,255,255,0.22))`;

    this.spHighlightY.setTarget(btn.offsetTop || 6 + idx * 36);
    this.spHighlightH.setTarget(btn.offsetHeight || 34);
    this.spHighlightAlpha.setTarget(1);
    this._kick();
  }

  public open(): void {
    if (this.isOpen || this.isDestroyed) return;
    this.isOpen = true;
    this.triggerBtn.setAttribute("aria-expanded", "true");
    this.spOpen.setPhysics(...POPOVER_LIQUID_SPRINGS.openEnter);
    this.spOpen.setTarget(1);
    this.spChevron.setTarget(1);
    this.spRefr.setTarget(1.24);

    const rect = this.triggerBtn.getBoundingClientRect();
    const estH = Math.max(120, this.panelEl.scrollHeight || this.cfg.items.length * 40 + 20);
    const placement = computeFloatingMenuPlacement({
      triggerWidth: rect.width || 156,
      menuWidth: this.cfg.menuWidth,
      align: this.cfg.align,
      preferredSide: "bottom",
      spaceBelow: window.innerHeight - rect.bottom - 16,
      spaceAbove: rect.top - 16,
      menuHeight: estH,
      gap: 10,
    });

    this.panelEl.style.left = `${placement.offsetX.toFixed(1)}px`;
    if (placement.side === "top") {
      this.panelEl.style.top = "auto";
      this.panelEl.style.bottom = `${46 + placement.offsetY}px`;
      this.panelEl.style.transformOrigin = `bottom ${this.cfg.align}`;
    } else {
      this.panelEl.style.bottom = "auto";
      this.panelEl.style.top = `${46 + placement.offsetY}px`;
      this.panelEl.style.transformOrigin = `top ${this.cfg.align}`;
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
    this.spChevron.setTarget(0);
    this.spHighlightAlpha.setTarget(0);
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
    this.spChevron.update(dt);
    this.spHighlightY.update(dt);
    this.spHighlightH.update(dt);
    this.spHighlightAlpha.update(dt);
    this.spRefr.update(dt);

    const moving =
      !this.spOpen.isSettled() ||
      !this.spChevron.isSettled() ||
      !this.spHighlightY.isSettled() ||
      !this.spHighlightH.isSettled() ||
      !this.spHighlightAlpha.isSettled() ||
      !this.spRefr.isSettled();

    this._applyOpenFrame(this.spOpen.getValue());
    this.chevronEl.style.transform = `rotate(${(this.spChevron.getValue() * 180).toFixed(1)}deg)`;

    const hy = this.spHighlightY.getValue();
    const hh = this.spHighlightH.getValue();
    const ha = this.spHighlightAlpha.getValue();
    const { scaleX, scaleY } = computeMenuHighlightStretch(
      this.spHighlightY.getVelocity()
    );
    this.highlightEl.style.height = `${hh.toFixed(1)}px`;
    this.highlightEl.style.opacity = Math.max(0, Math.min(1, ha)).toFixed(3);
    this.highlightEl.style.transform = `translate3d(0, ${hy.toFixed(
      1
    )}px, 0) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;

    const refr = this.spRefr.getValue();
    for (const res of [this.triggerFilter, this.panelFilter]) {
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
    const opacity = Math.max(0, Math.min(1, clamped * 1.15));
    const scaleY = 0.84 + clamped * 0.16;
    const scaleX = 0.94 + clamped * 0.06;
    const isTop = this.panelEl.style.transformOrigin.startsWith("bottom");
    const slideY = (1 - clamped) * (isTop ? 12 : -12);

    this.panelEl.style.opacity = opacity.toFixed(3);
    this.panelEl.style.transform = `translate3d(0, ${slideY.toFixed(
      2
    )}px, 0) scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`;
    const visible = clamped > 0.02;
    this.panelEl.style.pointerEvents = visible && this.isOpen ? "auto" : "none";
    this.panelEl.style.visibility = visible ? "visible" : "hidden";
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    document.removeEventListener("pointerdown", this.onDocPointerDownBound);
    this.triggerFilter?.svg.remove();
    this.panelFilter?.svg.remove();
    this.container.innerHTML = "";
  }
}
