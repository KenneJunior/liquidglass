/**
 * LiquidGlassDock
 *
 * Magnifying glass dock / navigation bar housing icon slots with proximity
 * magnification and a floating refractive glass lens pill that magnetically
 * snaps to the hovered or active item.
 */

import type {
  DockItem,
  DockOptions,
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync } from "./filters.ts";
import { Spring } from "../core/Spring.ts";

const SP_LENS_X = [680, 48] as const;
const SP_LENS_SCALE = [900, 52] as const;
const SP_REFR = [180, 14] as const;

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

interface InternalDockConfig {
  items: DockItem[];
  activeId: string;
  itemSize: number;
  gap: number;
  padding: number;
  magnification: number;
  magnifyRadius: number;
  magneticSnap: boolean;
  showLabels: boolean;
  accentColor: string;
  refractiveIndex: number;
  glassThickness: number;
  bezelWidth: number;
  refractionScale: number;
  specularAlpha: number;
  aberration: number;
  ariaLabel: string;
  onSelect: (id: string, index: number) => void;
}

export class LiquidGlassDock {
  private readonly cfg: InternalDockConfig;
  private activeIndex = 0;
  private hoveredIndex: number | null = null;
  private pointerX: number | null = null;
  private isDestroyed = false;

  private spLensX: Spring;
  private spLensScale: Spring;
  private spRefr: Spring;
  private itemScaleSprings: Spring[] = [];
  private itemLiftSprings: Spring[] = [];

  private root!: HTMLElement;
  private lens!: HTMLElement;
  private lensInner!: HTMLElement;
  private lensRim!: HTMLElement;
  private tooltipEl!: HTMLElement;
  private itemButtons: HTMLButtonElement[] = [];
  private dotEls: HTMLElement[] = [];

  private filter?: FilterCacheResult;
  private filterBuildToken = 0;
  private rafId: number | null = null;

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
    if (document.getElementById("lg-dock-base-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-dock-base-styles";
    style.textContent = `
      .lg-dock-item:focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.8);
        outline-offset: 3px;
      }
      .lg-dock-item {
        appearance: none;
        background: transparent;
        border: none;
        margin: 0;
        padding: 0;
        cursor: pointer;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
        position: relative;
        z-index: 2;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: rgba(255, 255, 255, 0.78);
        transition: color 0.18s ease;
        transform-origin: center bottom;
        will-change: transform;
      }
      .lg-dock-item svg {
        width: 1.15em;
        height: 1.15em;
        display: block;
      }
    `;
    document.head.appendChild(style);
  }

  constructor(private readonly container: HTMLElement, options: DockOptions) {
    const items = options.items?.length
      ? options.items
      : [
          { id: "home", label: "Home", icon: '<i class="fa-solid fa-house"></i>' },
          { id: "search", label: "Discover", icon: '<i class="fa-solid fa-compass"></i>' },
          { id: "layers", label: "Layers", icon: '<i class="fa-solid fa-layer-group"></i>' },
          { id: "palette", label: "Optics", icon: '<i class="fa-solid fa-wand-magic-sparkles"></i>' },
          { id: "settings", label: "Settings", icon: '<i class="fa-solid fa-sliders"></i>' },
        ];
    const initialIdx = Math.max(
      0,
      items.findIndex((it) => it.id === options.activeId)
    );

    this.cfg = {
      items,
      activeId: items[initialIdx].id,
      itemSize: options.itemSize ?? 52,
      gap: options.gap ?? 10,
      padding: options.padding ?? 10,
      magnification: options.magnification ?? 1.34,
      magnifyRadius: options.magnifyRadius ?? 110,
      magneticSnap: options.magneticSnap ?? true,
      showLabels: options.showLabels ?? true,
      accentColor: options.accentColor ?? "#818cf8",
      refractiveIndex: options.refractiveIndex ?? 1.6,
      glassThickness: options.glassThickness ?? 72,
      bezelWidth: options.bezelWidth ?? 18,
      refractionScale: options.refractionScale ?? 1.4,
      specularAlpha: options.specularAlpha ?? 0.6,
      aberration: options.aberration ?? 0.5,
      ariaLabel: options.ariaLabel ?? "Glass dock",
      onSelect: options.onSelect ?? (() => {}),
    };

    this.activeIndex = initialIdx;
    this.spLensX = new Spring(this._slotX(initialIdx), ...SP_LENS_X);
    this.spLensScale = new Spring(1, ...SP_LENS_SCALE);
    this.spRefr = new Spring(0.78, ...SP_REFR);

    LiquidGlassDock._injectStyles();
    this._buildDOM();
    this._buildFilter();
    this._bindEvents();
    this._applyPositions();
  }

  private _slotX(index: number): number {
    return this.cfg.padding + index * (this.cfg.itemSize + this.cfg.gap);
  }

  private _buildDOM(): void {
    const { items, itemSize, gap, padding, ariaLabel, accentColor } = this.cfg;
    const dockRadius = Math.round((itemSize + padding * 2) / 2);

    css(this.container, {
      position: "relative",
      display: "inline-block",
      boxSizing: "content-box",
    });

    this.container.innerHTML = "";
    this.itemButtons = [];
    this.dotEls = [];
    this.itemScaleSprings = items.map(() => new Spring(1, 520, 34));
    this.itemLiftSprings = items.map(() => new Spring(0, 520, 34));

    const root = document.createElement("div");
    root.className = "lg-dock-root";
    root.setAttribute("role", "toolbar");
    root.setAttribute("aria-label", ariaLabel);
    css(root, {
      position: "relative",
      display: "inline-flex",
      alignItems: "center",
      gap: `${gap}px`,
      padding: `${padding}px`,
      borderRadius: `${dockRadius}px`,
      background: "rgba(12, 14, 24, 0.46)",
      border: "1px solid rgba(255, 255, 255, 0.14)",
      boxShadow:
        "0 20px 44px rgba(0, 0, 0, 0.42), inset 0 1px 1px rgba(255, 255, 255, 0.16), inset 0 -1px 1px rgba(0, 0, 0, 0.25)",
      backdropFilter: "blur(18px) saturate(150%)",
      boxSizing: "border-box",
      userSelect: "none",
      overflow: "visible",
    });
    (root.style as any).webkitBackdropFilter = "blur(18px) saturate(150%)";

    // Floating magnetic lens that glides behind/over the active/hovered slot
    const lensSize = itemSize + 6;
    const lens = document.createElement("div");
    lens.className = "lg-dock-lens";
    lens.setAttribute("aria-hidden", "true");
    css(lens, {
      position: "absolute",
      top: `${padding - 3}px`,
      left: "0",
      width: `${lensSize}px`,
      height: `${lensSize}px`,
      borderRadius: `${Math.round(lensSize * 0.38)}px`,
      pointerEvents: "none",
      zIndex: "1",
      transformOrigin: "center bottom",
      overflow: "hidden",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.05) 100%)",
      boxShadow:
        "0 8px 22px rgba(0, 0, 0, 0.32), inset 0 1px 1px rgba(255, 255, 255, 0.6), inset 0 -1px 1px rgba(0, 0, 0, 0.18)",
      willChange: "transform",
      isolation: "isolate",
    });

    const lensInner = document.createElement("div");
    css(lensInner, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "1",
    });
    if (!LiquidGlassDock.useBackdrop) {
      lensInner.style.backdropFilter = "blur(6px) saturate(170%) brightness(1.14)";
      (lensInner.style as any).webkitBackdropFilter =
        "blur(6px) saturate(170%) brightness(1.14)";
    }

    const lensRim = document.createElement("div");
    css(lensRim, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
      border: "1px solid rgba(255, 255, 255, 0.32)",
      background:
        "radial-gradient(circle at 50% 16%, rgba(255,255,255,0.36) 0%, rgba(255,255,255,0.06) 45%, transparent 76%)",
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

    lens.append(lensInner, lensRim, placeholderSvg);
    root.appendChild(lens);

    // Tooltip above dock
    const tooltip = document.createElement("div");
    tooltip.className = "lg-dock-tooltip";
    tooltip.setAttribute("aria-hidden", "true");
    css(tooltip, {
      position: "absolute",
      bottom: `calc(100% + 14px)`,
      left: "0",
      transform: "translateX(-50%) translateY(6px)",
      padding: "6px 11px",
      borderRadius: "10px",
      background: "rgba(10, 12, 22, 0.78)",
      border: "1px solid rgba(255, 255, 255, 0.16)",
      backdropFilter: "blur(12px)",
      color: "#FFFFFF",
      font: "600 12px/1 'Inter', -apple-system, sans-serif",
      whiteSpace: "nowrap",
      pointerEvents: "none",
      opacity: "0",
      boxShadow: "0 8px 20px rgba(0, 0, 0, 0.36)",
      transition: "opacity 0.16s ease, transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
      zIndex: "20",
    });
    root.appendChild(tooltip);

    items.forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lg-dock-item";
      btn.dataset.id = item.id;
      btn.dataset.index = String(idx);
      btn.setAttribute("aria-label", item.label);
      btn.setAttribute("aria-pressed", String(idx === this.activeIndex));
      btn.tabIndex = idx === this.activeIndex ? 0 : -1;
      css(btn, {
        width: `${itemSize}px`,
        height: `${itemSize}px`,
        borderRadius: `${Math.round(itemSize * 0.36)}px`,
        fontSize: `${Math.max(16, Math.round(itemSize * 0.38))}px`,
        color:
          idx === this.activeIndex ? "#FFFFFF" : "rgba(255, 255, 255, 0.72)",
      });

      const iconWrap = document.createElement("span");
      iconWrap.style.display = "inline-flex";
      iconWrap.style.alignItems = "center";
      iconWrap.style.justifyContent = "center";
      iconWrap.innerHTML = item.icon;
      btn.appendChild(iconWrap);

      const dot = document.createElement("span");
      dot.setAttribute("aria-hidden", "true");
      css(dot, {
        position: "absolute",
        bottom: "3px",
        left: "50%",
        width: "5px",
        height: "5px",
        borderRadius: "50%",
        background: accentColor,
        boxShadow: `0 0 8px ${accentColor}`,
        transform: `translateX(-50%) scale(${idx === this.activeIndex ? 1 : 0})`,
        opacity: idx === this.activeIndex ? "1" : "0",
        transition: "transform 0.24s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease",
        pointerEvents: "none",
      });
      btn.appendChild(dot);

      root.appendChild(btn);
      this.itemButtons.push(btn);
      this.dotEls.push(dot);
    });

    this.container.appendChild(root);
    this.root = root;
    this.lens = lens;
    this.lensInner = lensInner;
    this.lensRim = lensRim;
    this.tooltipEl = tooltip;
  }

  private async _buildFilter(): Promise<void> {
    const token = ++this.filterBuildToken;
    const size = Math.max(36, Math.round(this.cfg.itemSize + 6));
    const radius = Math.round(size * 0.38);

    const opts: ResolvedSurfaceFilterOptions = {
      shape: "card",
      cornerSmoothing: 2.8,
      domeCurvature: 2.4,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: this.cfg.bezelWidth,
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 0.4, saturation: 2.0, brightness: 1.15 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeEl = Object.assign(document.createElement("div"), {
      style: { borderRadius: `${radius}px` },
      getBoundingClientRect: () => ({
        width: size,
        height: size,
        top: 0,
        left: 0,
        right: size,
        bottom: size,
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

    const placeholder = this.lens.querySelector("svg");
    if (placeholder) placeholder.replaceWith(result.svg);
    else this.lens.appendChild(result.svg);

    if (LiquidGlassDock.useBackdrop) {
      const ref = `url(#${result.id})`;
      this.lensInner.style.backdropFilter = ref;
      (this.lensInner.style as any).webkitBackdropFilter = ref;
    }
    this._kick();
  }

  private _updateTargetsFromPointer(): void {
    const { itemSize, gap, padding, magnification, magnifyRadius, magneticSnap, items } =
      this.cfg;

    if (this.pointerX === null) {
      this.hoveredIndex = null;
      this.itemScaleSprings.forEach((sp) => sp.setTarget(1));
      this.itemLiftSprings.forEach((sp) => sp.setTarget(0));
      this.spLensX.setTarget(this._slotX(this.activeIndex));
      this.spLensScale.setTarget(1);
      this.spRefr.setTarget(0.78);
      this.tooltipEl.style.opacity = "0";
      this.tooltipEl.style.transform = "translateX(-50%) translateY(6px)";
      return;
    }

    let nearestIdx = 0;
    let nearestDist = Infinity;

    for (let i = 0; i < items.length; i++) {
      const center = padding + i * (itemSize + gap) + itemSize / 2;
      const dist = Math.abs(this.pointerX - center);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestIdx = i;
      }

      const norm = Math.max(0, 1 - dist / Math.max(24, magnifyRadius));
      const smooth = 0.5 - 0.5 * Math.cos(Math.PI * norm);
      const scale = 1 + (magnification - 1) * smooth;
      const lift = -(scale - 1) * (itemSize * 0.28);
      this.itemScaleSprings[i].setTarget(scale);
      this.itemLiftSprings[i].setTarget(lift);
    }

    this.hoveredIndex = nearestIdx;
    const targetIdx = magneticSnap ? nearestIdx : this.activeIndex;
    const targetScale = magneticSnap
      ? this.itemScaleSprings[nearestIdx].getTarget()
      : 1;

    this.spLensX.setTarget(this._slotX(targetIdx));
    this.spLensScale.setTarget(targetScale);
    this.spRefr.setTarget(1.12);

    if (this.cfg.showLabels && items[nearestIdx]) {
      const center = padding + nearestIdx * (itemSize + gap) + itemSize / 2;
      this.tooltipEl.textContent = items[nearestIdx].label;
      this.tooltipEl.style.left = `${center}px`;
      this.tooltipEl.style.opacity = "1";
      this.tooltipEl.style.transform = "translateX(-50%) translateY(0)";
    } else {
      this.tooltipEl.style.opacity = "0";
    }
  }

  private _applyPositions(): void {
    const lensX = this.spLensX.getValue();
    const lensScale = this.spLensScale.getValue();
    const lensLift = -(lensScale - 1) * (this.cfg.itemSize * 0.24);
    this.lens.style.transform = `translate3d(${(lensX - 3).toFixed(
      2
    )}px, ${lensLift.toFixed(2)}px, 0) scale(${lensScale.toFixed(4)})`;

    for (let i = 0; i < this.itemButtons.length; i++) {
      const sc = this.itemScaleSprings[i].getValue();
      const lift = this.itemLiftSprings[i].getValue();
      this.itemButtons[i].style.transform = `translate3d(0, ${lift.toFixed(
        2
      )}px, 0) scale(${sc.toFixed(4)})`;
    }

    if (this.filter) {
      const rootW = Math.max(1, this.root.offsetWidth);
      const lx = ((lensX + this.cfg.itemSize / 2) / rootW - 0.5) * 1.4;
      this.filter.setSpecularLight(lx, -0.7);
      this.lensRim.style.boxShadow = `inset 0 0 18px color-mix(in srgb, ${this.cfg.accentColor} 22%, transparent)`;
    }
  }

  private _kick(): void {
    if (!this.rafId && !this.isDestroyed) {
      this.rafId = requestAnimationFrame(() => this._loop());
    }
  }

  private _loop(): void {
    const dt = Math.min(0.032, 1 / 60);
    this.spLensX.update(dt);
    this.spLensScale.update(dt);
    const refr = this.spRefr.update(dt);

    let allSettled =
      this.spLensX.isSettled() &&
      this.spLensScale.isSettled() &&
      this.spRefr.isSettled();

    for (let i = 0; i < this.itemScaleSprings.length; i++) {
      this.itemScaleSprings[i].update(dt);
      this.itemLiftSprings[i].update(dt);
      if (
        !this.itemScaleSprings[i].isSettled() ||
        !this.itemLiftSprings[i].isSettled()
      ) {
        allSettled = false;
      }
    }

    this._applyPositions();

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

    this.rafId =
      allSettled || this.isDestroyed
        ? null
        : requestAnimationFrame(() => this._loop());
  }

  private _selectIndex(idx: number, emit = true): void {
    if (idx < 0 || idx >= this.cfg.items.length) return;
    this.activeIndex = idx;
    this.cfg.activeId = this.cfg.items[idx].id;

    this.itemButtons.forEach((btn, i) => {
      const active = i === idx;
      btn.setAttribute("aria-pressed", String(active));
      btn.tabIndex = active ? 0 : -1;
      btn.style.color = active ? "#FFFFFF" : "rgba(255, 255, 255, 0.72)";
      const dot = this.dotEls[i];
      if (dot) {
        dot.style.opacity = active ? "1" : "0";
        dot.style.transform = `translateX(-50%) scale(${active ? 1 : 0})`;
      }
    });

    this.spLensX.setTarget(this._slotX(idx));
    this.spLensScale.setValue(this.spLensScale.getValue() * 0.9);
    this.spRefr.setValue(1.45);
    this.spRefr.setTarget(this.hoveredIndex !== null ? 1.12 : 0.78);
    if (emit) this.cfg.onSelect(this.cfg.activeId, idx);
    this._kick();
  }

  private _bindEvents(): void {
    this.root.addEventListener("pointermove", (e: PointerEvent) => {
      if (this.isDestroyed) return;
      const rect = this.root.getBoundingClientRect();
      this.pointerX = e.clientX - rect.left;
      this._updateTargetsFromPointer();
      this._kick();
    });

    this.root.addEventListener("pointerleave", () => {
      if (this.isDestroyed) return;
      this.pointerX = null;
      this._updateTargetsFromPointer();
      this._kick();
    });

    this.itemButtons.forEach((btn, idx) => {
      btn.addEventListener("click", () => {
        if (this.isDestroyed) return;
        this._selectIndex(idx, true);
      });
    });

    this.root.addEventListener("keydown", (e: KeyboardEvent) => {
      if (this.isDestroyed) return;
      const len = this.cfg.items.length;
      if (!len) return;
      let next: number | null = null;
      if (e.key === "ArrowRight") next = (this.activeIndex + 1) % len;
      else if (e.key === "ArrowLeft") next = (this.activeIndex - 1 + len) % len;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = len - 1;

      if (next !== null) {
        e.preventDefault();
        this._selectIndex(next, true);
        this.itemButtons[next]?.focus({ preventScroll: true });
      }
    });
  }

  /** Programmatically set the active dock item id. */
  setActive(id: string): void {
    if (this.isDestroyed) return;
    const idx = this.cfg.items.findIndex((it) => it.id === id);
    if (idx !== -1) this._selectIndex(idx, true);
  }

  getActive(): string {
    return this.cfg.activeId;
  }

  updateOptions(partial: Partial<DockOptions>): void {
    if (this.isDestroyed) return;
    let rebuildDom = false;
    let rebuildFilter = false;

    if (partial.items) {
      this.cfg.items = partial.items;
      rebuildDom = true;
    }
    if (partial.itemSize !== undefined && partial.itemSize !== this.cfg.itemSize) {
      this.cfg.itemSize = partial.itemSize;
      rebuildDom = true;
      rebuildFilter = true;
    }
    if (partial.gap !== undefined && partial.gap !== this.cfg.gap) {
      this.cfg.gap = partial.gap;
      this.root.style.gap = `${partial.gap}px`;
    }
    if (partial.padding !== undefined && partial.padding !== this.cfg.padding) {
      this.cfg.padding = partial.padding;
      rebuildDom = true;
    }
    if (partial.magnification !== undefined)
      this.cfg.magnification = partial.magnification;
    if (partial.magnifyRadius !== undefined)
      this.cfg.magnifyRadius = partial.magnifyRadius;
    if (partial.magneticSnap !== undefined)
      this.cfg.magneticSnap = partial.magneticSnap;
    if (partial.showLabels !== undefined) {
      this.cfg.showLabels = partial.showLabels;
      if (!partial.showLabels) this.tooltipEl.style.opacity = "0";
    }
    if (partial.accentColor !== undefined) {
      this.cfg.accentColor = partial.accentColor;
      this.dotEls.forEach((dot) => {
        dot.style.background = partial.accentColor!;
        dot.style.boxShadow = `0 0 8px ${partial.accentColor}`;
      });
    }
    if (partial.ariaLabel !== undefined) {
      this.cfg.ariaLabel = partial.ariaLabel;
      this.root.setAttribute("aria-label", partial.ariaLabel);
    }
    if (partial.onSelect !== undefined) this.cfg.onSelect = partial.onSelect;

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
      const idx = Math.max(
        0,
        this.cfg.items.findIndex(
          (it) => it.id === (partial.activeId ?? this.cfg.activeId)
        )
      );
      this.activeIndex = idx;
      this.cfg.activeId = this.cfg.items[idx]?.id ?? "";
      this.spLensX.setValue(this._slotX(idx));
      this.spLensX.setTarget(this._slotX(idx));
      this._buildDOM();
      this._bindEvents();
      this._applyPositions();
    } else if (partial.activeId !== undefined) {
      this.setActive(partial.activeId);
    } else {
      this._updateTargetsFromPointer();
    }

    if (rebuildFilter) this._buildFilter();
    this._kick();
  }

  destroy(): void {
    this.isDestroyed = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.filter?.svg.remove();
    this.container.innerHTML = "";
  }
}
