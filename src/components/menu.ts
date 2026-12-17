/**
 * LiquidGlassMenu
 *
 * Morphing popover / context menu: a compact refractive glass button that
 * expands smoothly into a refractive glass menu card using spring width, height,
 * and corner-radius morphing with staggered item reveal.
 */

import type {
  MenuItem,
  MenuOptions,
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync } from "./filters.ts";
import { Spring } from "../core/Spring.ts";

const SP_MORPH = [540, 42] as const;
const SP_REFR = [180, 14] as const;
const SP_PRESS = [1400, 72] as const;

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

interface InternalMenuConfig {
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
}

export class LiquidGlassMenu {
  private readonly cfg: InternalMenuConfig;
  private isOpen: boolean;
  private isDestroyed = false;
  private expandedHeight = 260;

  private spMorph: Spring;
  private spRefr: Spring;
  private spPress: Spring;

  private shell!: HTMLElement;
  private lensEl!: HTMLElement;
  private rimEl!: HTMLElement;
  private triggerBtn!: HTMLButtonElement;
  private chevronEl!: HTMLElement;
  private listEl!: HTMLElement;
  private itemBtns: HTMLButtonElement[] = [];

  private filter?: FilterCacheResult;
  private filterBuildToken = 0;
  private lastFilterW = 0;
  private lastFilterH = 0;
  private rafId: number | null = null;
  private readonly onDocPointerDownBound: (e: PointerEvent) => void;

  private static _useBackdrop: boolean | null = null;
  private static get useBackdrop(): boolean {
    if (this._useBackdrop === null) {
      const t = document.createElement("div");
      t.style.backdropFilter = "url(#test)";
      this._useBackdrop =
        !!(window as any).chrome && t.style.backdropFilter.includes("url");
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
        outline: 2px solid rgba(255, 255, 255, 0.78);
        outline-offset: -2px;
      }
      .lg-menu-trigger {
        appearance: none;
        border: none;
        background: transparent;
        color: #FFFFFF;
        font: 600 13.5px/1 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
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
        appearance: none;
        border: none;
        background: transparent;
        color: rgba(255, 255, 255, 0.88);
        font: 500 13px/1.2 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        width: 100%;
        padding: 10px 12px;
        border-radius: 10px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        text-align: left;
        transition:
          background-color 0.16s ease,
          color 0.16s ease,
          opacity 0.24s cubic-bezier(0.16, 1, 0.3, 1),
          transform 0.28s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .lg-menu-item:hover,
      .lg-menu-item:focus-visible {
        background: rgba(255, 255, 255, 0.1);
        color: #FFFFFF;
      }
      .lg-menu-item.danger {
        color: #FCA5A5;
      }
      .lg-menu-item.danger:hover,
      .lg-menu-item.danger:focus-visible {
        background: rgba(248, 113, 113, 0.15);
        color: #FECACA;
      }
      .lg-menu-item svg,
      .lg-menu-trigger svg {
        width: 1em;
        height: 1em;
        display: block;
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

    this.isOpen = this.cfg.open;
    const p0 = this.isOpen ? 1 : 0;
    this.spMorph = new Spring(p0, ...SP_MORPH);
    this.spRefr = new Spring(0.85, ...SP_REFR);
    this.spPress = new Spring(1, ...SP_PRESS);

    this.onDocPointerDownBound = (e: PointerEvent) => {
      if (this.isDestroyed || !this.isOpen) return;
      if (!this.shell.contains(e.target as Node)) {
        this.close();
      }
    };

    LiquidGlassMenu._injectStyles();
    this._buildDOM();
    this._measureExpandedHeight();
    this._applyMorph(p0, 1);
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
        "linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(15,17,28,0.42) 100%)",
      boxShadow:
        "0 22px 48px rgba(0, 0, 0, 0.45), inset 0 1px 1px rgba(255, 255, 255, 0.5), inset 0 -1px 1px rgba(0, 0, 0, 0.24)",
      zIndex: "40",
      isolation: "isolate",
      willChange: "width, height, border-radius, transform",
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
      lensEl.style.backdropFilter = "blur(14px) saturate(165%) brightness(1.06)";
      (lensEl.style as any).webkitBackdropFilter =
        "blur(14px) saturate(165%) brightness(1.06)";
    }

    const rimEl = document.createElement("div");
    rimEl.setAttribute("aria-hidden", "true");
    css(rimEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
      border: "1px solid rgba(255, 255, 255, 0.24)",
      background:
        "radial-gradient(circle at 50% 0%, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.03) 45%, transparent 78%)",
    });

    const content = document.createElement("div");
    css(content, {
      position: "relative",
      zIndex: "3",
      width: "100%",
      display: "flex",
      flexDirection: "column",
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
      opacity: "0.75",
      transition: "transform 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
      transform: this.isOpen ? "rotate(180deg)" : "rotate(0deg)",
    });

    triggerBtn.append(leftGroup, chevron);

    const listEl = document.createElement("div");
    listEl.className = "lg-menu-list";
    listEl.setAttribute("role", "menu");
    css(listEl, {
      width: `${menuWidth}px`,
      padding: "4px 8px 10px",
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      boxSizing: "border-box",
      borderTop: "1px solid rgba(255, 255, 255, 0.1)",
      pointerEvents: this.isOpen ? "auto" : "none",
    });

    items.forEach((item, idx) => {
      if (item.dividerBefore) {
        const div = document.createElement("div");
        css(div, {
          height: "1px",
          margin: "4px 6px",
          background: "rgba(255, 255, 255, 0.1)",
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
        transform: this.isOpen ? "translateY(0)" : "translateY(8px)",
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
        ico.setAttribute("aria-hidden", "true");
        ico.style.display = "inline-flex";
        ico.style.opacity = "0.85";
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
          opacity: "0.48",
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

    content.append(triggerBtn, listEl);
    shell.append(lensEl, rimEl, content, placeholderSvg);
    this.container.appendChild(shell);

    this.shell = shell;
    this.lensEl = lensEl;
    this.rimEl = rimEl;
    this.triggerBtn = triggerBtn;
    this.chevronEl = chevron;
    this.listEl = listEl;
  }

  private _measureExpandedHeight(): void {
    const listH = this.listEl.scrollHeight || this.cfg.items.length * 40 + 18;
    this.expandedHeight = this.cfg.triggerHeight + listH;
  }

  private async _buildFilter(): Promise<void> {
    const token = ++this.filterBuildToken;
    const W = Math.max(80, Math.round(this.cfg.menuWidth));
    const H = Math.max(40, Math.round(this.expandedHeight));

    const opts: ResolvedSurfaceFilterOptions = {
      shape: "card",
      cornerSmoothing: 2.8,
      domeCurvature: 3.4,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: this.cfg.bezelWidth,
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 2.5, saturation: 1.85, brightness: 1.02 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeEl = Object.assign(document.createElement("div"), {
      style: { borderRadius: `${this.cfg.menuRadius}px` },
      getBoundingClientRect: () => ({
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
      getAttribute: () => null,
    }) as unknown as HTMLElement;

    const result = await buildGlassFilterAsync(fakeEl, opts);
    if (this.isDestroyed || token !== this.filterBuildToken) {
      result.svg.remove();
      return;
    }

    this.filter?.svg.remove();
    this.filter = result;

    const placeholder = this.shell.querySelector("svg");
    if (placeholder) placeholder.replaceWith(result.svg);
    else this.shell.appendChild(result.svg);

    if (LiquidGlassMenu.useBackdrop) {
      const ref = `url(#${result.id})`;
      this.lensEl.style.backdropFilter = ref;
      (this.lensEl.style as any).webkitBackdropFilter = ref;
    }
    this._applyMorph(this.spMorph.getValue(), this.spPress.getValue());
    this._kick();
  }

  private _applyMorph(p: number, pressScale: number): void {
    const clampedP = Math.max(0, Math.min(1.08, p));
    const {
      triggerWidth,
      triggerHeight,
      menuWidth,
      triggerRadius,
      menuRadius,
      align,
    } = this.cfg;

    const w = triggerWidth + (menuWidth - triggerWidth) * clampedP;
    const h = triggerHeight + (this.expandedHeight - triggerHeight) * clampedP;
    const r = Math.max(
      10,
      triggerRadius + (menuRadius - triggerRadius) * clampedP
    );

    this.shell.style.width = `${w.toFixed(2)}px`;
    this.shell.style.height = `${h.toFixed(2)}px`;
    this.shell.style.borderRadius = `${r.toFixed(2)}px`;
    this.shell.style.transform =
      align === "center"
        ? `translateX(-50%) scale(${pressScale.toFixed(4)})`
        : `scale(${pressScale.toFixed(4)})`;

    this.listEl.style.borderTopColor = `rgba(255, 255, 255, ${(
      0.11 * Math.max(0, Math.min(1, p))
    ).toFixed(3)})`;

    if (this.filter) {
      const rw = Math.round(w);
      const rh = Math.round(h);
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

  private _syncItemsReveal(open: boolean): void {
    this.triggerBtn.setAttribute("aria-expanded", String(open));
    this.chevronEl.style.transform = open ? "rotate(180deg)" : "rotate(0deg)";
    this.listEl.style.pointerEvents = open ? "auto" : "none";

    this.itemBtns.forEach((btn, idx) => {
      btn.tabIndex = open ? 0 : -1;
      btn.style.transitionDelay = open ? `${idx * this.cfg.staggerMs}ms` : "0ms";
      btn.style.opacity = open ? "1" : "0";
      btn.style.transform = open ? "translateY(0)" : "translateY(8px)";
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
    const refr = this.spRefr.update(dt);
    const pressScale = this.spPress.update(dt);

    this._applyMorph(p, pressScale);

    if (this.filter) {
      const maxSafe = this.filter.maxSafeScale;
      const softClamp = (raw: number) => maxSafe * Math.tanh(raw / maxSafe);
      const baseScale = softClamp(
        this.filter.maxDisp * this.cfg.refractionScale * refr
      );
      this.filter.mapElG?.setAttribute("scale", baseScale.toFixed(3));
      if (this.filter.isChromatic) {
        const dispSpread = Math.min(0.06, this.cfg.aberration * 0.03);
        this.filter.mapElR?.setAttribute(
          "scale",
          (baseScale * (1 - dispSpread)).toFixed(3)
        );
        this.filter.mapElB?.setAttribute(
          "scale",
          softClamp(baseScale * (1 + dispSpread)).toFixed(3)
        );
      }
    }

    const settled =
      this.spMorph.isSettled() &&
      this.spRefr.isSettled() &&
      this.spPress.isSettled();

    this.rafId =
      settled || this.isDestroyed
        ? null
        : requestAnimationFrame(() => this._loop());
  }

  private _bindEvents(): void {
    this.triggerBtn.addEventListener("pointerdown", () => {
      if (this.isDestroyed) return;
      this.spPress.setTarget(0.96);
      this._kick();
    });
    const releasePress = () => {
      if (this.isDestroyed) return;
      this.spPress.setTarget(1);
      this._kick();
    };
    this.triggerBtn.addEventListener("pointerup", releasePress);
    this.triggerBtn.addEventListener("pointerleave", releasePress);

    this.triggerBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.toggle();
    });

    this.shell.addEventListener("pointermove", (e: PointerEvent) => {
      if (!this.filter || this.isDestroyed) return;
      const rect = this.shell.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      this.filter.setSpecularLight(nx * 0.8, ny * 0.8 - 0.25);
    });

    this.itemBtns.forEach((btn, idx) => {
      btn.addEventListener("click", () => {
        if (this.isDestroyed) return;
        const item = this.cfg.items[idx];
        if (!item) return;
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

    document.addEventListener("pointerdown", this.onDocPointerDownBound);
  }

  open(): void {
    if (this.isDestroyed || this.isOpen) return;
    this._measureExpandedHeight();
    this.isOpen = true;
    this.cfg.open = true;
    this.spMorph.setTarget(1);
    this.spRefr.setValue(1.32);
    this.spRefr.setTarget(0.85);
    this._syncItemsReveal(true);
    this.cfg.onOpenChange(true);
    this._kick();
  }

  close(): void {
    if (this.isDestroyed || !this.isOpen) return;
    this.isOpen = false;
    this.cfg.open = false;
    this.spMorph.setTarget(0);
    this.spRefr.setValue(1.22);
    this.spRefr.setTarget(0.85);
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
    if (partial.accentColor !== undefined)
      this.cfg.accentColor = partial.accentColor;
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
      this._bindEvents();
      this._applyMorph(this.spMorph.getValue(), this.spPress.getValue());
    } else {
      this._applyMorph(this.spMorph.getValue(), this.spPress.getValue());
    }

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
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.filter?.svg.remove();
    this.container.innerHTML = "";
  }
}
