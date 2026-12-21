/**
 * LiquidGlassDock
 *
 * Magnifying glass dock / navigation bar housing icon slots with proximity
 * wave magnification + neighbor parting, a refractive Snell glass dock tray,
 * and an overarching floating liquid glass lens with velocity stretch,
 * inertial gel skew, press squish, chromatic dispersion, and spring-tracked
 * glass tooltips.
 */

import type {
  DockItem,
  DockOptions,
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync, releaseFilterResult } from "./filters.ts";
import {
  DOCK_LIQUID_SPRINGS,
  computeDockPressImpulse,
} from "../core/ComponentUtils.ts";
import {
  computeCardHoverGlow,
  computeChromaticOffsetShift,
  computeChromaticScales,
  computeDockWaveTargets,
  computeGelVelocitySkew,
  computeSegmentedOpticsBounds,
  computeSquishTransform,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { isReducedMotionActive } from "../core/PerformanceUtils.ts";
import { Spring } from "../core/Spring.ts";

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
  private pressedIndex: number | null = null;
  private pointerX: number | null = null;
  private pointerNy = 0;
  private isHovered = false;
  private isPressed = false;
  private isDestroyed = false;
  private reducedMotion = false;

  private spLensX: Spring;
  private spLensScale: Spring;
  private spLensPress: Spring;
  private spLensStretch: Spring;
  private spLensSkew: Spring;
  private spDragBias: Spring;
  private spRefr: Spring;
  private spHoverGlow: Spring;
  private spTrayTiltX: Spring;
  private spTrayTiltY: Spring;
  private spTrayLift: Spring;
  private spTooltipX: Spring;
  private spTooltipPop: Spring;

  private itemScaleSprings: Spring[] = [];
  private itemLiftSprings: Spring[] = [];
  private itemShiftXSprings: Spring[] = [];

  private root!: HTMLElement;
  private trayGlass!: HTMLElement;
  private trayLens!: HTMLElement;
  private trayRim!: HTMLElement;
  private lens!: HTMLElement;
  private lensInner!: HTMLElement;
  private lensRim!: HTMLElement;
  private tooltipEl!: HTMLElement;
  private itemButtons: HTMLButtonElement[] = [];
  private dotEls: HTMLElement[] = [];

  private lensFilter?: FilterCacheResult;
  private trayFilter?: FilterCacheResult;
  private filterBuildToken = 0;
  private rafId: number | null = null;
  private resizeObserver?: ResizeObserver;
  private lastTrayW = 0;
  private lastTrayH = 0;
  private readonly onWinPointerUpBound: () => void;

  private static _useBackdrop: boolean | null = null;
  private static get useBackdrop(): boolean {
    if (this._useBackdrop === null) {
      this._useBackdrop = supportsSvgBackdropFilter();
    }
    return this._useBackdrop;
  }

  private static _injectStyles(): void {
    if (document.getElementById("lg-dock-base-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-dock-base-styles";
    style.textContent = `
      .lg-dock-root {
        box-shadow:
          0 22px 48px rgba(0, 0, 0, 0.44),
          0 6px 16px rgba(0, 0, 0, 0.24),
          inset 0 1px 0.5px rgba(255, 255, 255, 0.46),
          inset 0 -1px 0 rgba(255, 255, 255, 0.12);
      }
      .lg-dock-tray {
        background:
          linear-gradient(180deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.04) 46%, rgba(8, 12, 24, 0.22) 100%),
          rgba(12, 16, 30, 0.34);
      }
      .lg-dock-tray-rim {
        border: 1px solid rgba(255, 255, 255, 0.28);
        background: radial-gradient(
          ellipse 68% 105% at var(--lg-dock-px, 50%) var(--lg-dock-py, 26%),
          rgba(255, 255, 255, calc(0.22 + var(--lg-dock-hg, 0) * 0.18)) 0%,
          rgba(255, 255, 255, 0.04) 48%,
          transparent 78%
        );
        box-shadow:
          inset 1.5px 0 6px rgba(56, 189, 248, var(--lg-dock-prism, 0.10)),
          inset -1.5px 0 6px rgba(192, 132, 252, var(--lg-dock-prism, 0.10)),
          inset 0 1px 1px rgba(255, 255, 255, calc(0.36 + var(--lg-dock-hg, 0) * 0.20)),
          inset 0 -1px 1px rgba(0, 0, 0, 0.20);
      }
      .lg-dock-lens {
        background:
          radial-gradient(ellipse 82% 36% at 50% 4%, rgba(255, 255, 255, 0.28) 0%, transparent 56%),
          radial-gradient(ellipse 90% 46% at 50% 100%, color-mix(in srgb, var(--lg-dock-accent, #818cf8) 26%, transparent) 0%, transparent 64%),
          color-mix(in srgb, var(--lg-dock-accent, #818cf8) 14%, rgba(16, 20, 38, 0.24));
        box-shadow:
          0 10px 24px rgba(0, 0, 0, 0.42),
          0 4px 12px color-mix(in srgb, var(--lg-dock-accent, #818cf8) 24%, transparent),
          inset 0 1px 0.8px rgba(255, 255, 255, 0.72),
          inset 0 -1px 0.8px rgba(255, 255, 255, 0.14);
      }
      .lg-dock-lens-rim {
        border: 1px solid color-mix(in srgb, var(--lg-dock-accent, #818cf8) 52%, rgba(255, 255, 255, 0.42));
        background: radial-gradient(
          ellipse 66% 38% at var(--lg-dock-lx, 50%) 6%,
          rgba(255, 255, 255, calc(0.24 + var(--lg-dock-hg, 0) * 0.16)) 0%,
          rgba(255, 255, 255, 0.02) 54%,
          transparent 78%
        );
        box-shadow:
          inset 0 0 14px color-mix(in srgb, var(--lg-dock-accent, #818cf8) 18%, transparent),
          inset 1.5px 0 6px rgba(56, 189, 248, var(--lg-dock-prism, 0.12)),
          inset -1.5px 0 6px rgba(192, 132, 252, var(--lg-dock-prism, 0.12));
      }
      .lg-dock-item:hover {
        color: #FFFFFF !important;
      }
      .lg-dock-item:focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.84);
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
        z-index: 3;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: rgba(255, 255, 255, 0.82);
        transition: color 0.16s ease;
        transform-origin: center bottom;
        will-change: transform;
      }
      .lg-dock-item svg {
        width: 1.15em;
        height: 1.15em;
        display: block;
      }
      body[data-stage-backdrop="light"] .lg-dock-root {
        box-shadow:
          0 18px 42px rgba(15, 23, 42, 0.16),
          0 4px 12px rgba(15, 23, 42, 0.08),
          inset 0 1.5px 0 rgba(255, 255, 255, 0.95),
          inset 0 -1px 0 rgba(15, 23, 42, 0.12);
      }
      body[data-stage-backdrop="light"] .lg-dock-tray {
        background:
          linear-gradient(180deg, rgba(255, 255, 255, 0.64) 0%, rgba(241, 245, 249, 0.36) 54%, rgba(226, 232, 240, 0.46) 100%),
          rgba(241, 245, 249, 0.56);
      }
      body[data-stage-backdrop="light"] .lg-dock-tray-rim {
        border-color: rgba(15, 23, 42, 0.18);
        background: radial-gradient(
          ellipse 68% 105% at var(--lg-dock-px, 50%) var(--lg-dock-py, 26%),
          rgba(255, 255, 255, calc(0.28 + var(--lg-dock-hg, 0) * 0.22)) 0%,
          rgba(255, 255, 255, 0) 68%
        );
        box-shadow:
          inset 0 0 0 0.5px rgba(255, 255, 255, 0.72),
          inset 1.5px 0 5px rgba(56, 189, 248, 0.18),
          inset -1.5px 0 5px rgba(168, 85, 247, 0.16);
      }
      body[data-stage-backdrop="light"] .lg-dock-lens {
        background:
          radial-gradient(ellipse 82% 36% at 50% 4%, rgba(255, 255, 255, 0.36) 0%, transparent 56%),
          color-mix(in srgb, var(--lg-dock-accent, #4f46e5) 12%, rgba(255, 255, 255, 0.14));
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 0.92),
          inset 0 -1px 0 rgba(15, 23, 42, 0.08),
          0 6px 16px color-mix(in srgb, var(--lg-dock-accent, #4f46e5) 18%, rgba(15, 23, 42, 0.08));
      }
      body[data-stage-backdrop="light"] .lg-dock-lens-rim {
        border-color: color-mix(in srgb, var(--lg-dock-accent, #4f46e5) 48%, rgba(15, 23, 42, 0.18));
        background: radial-gradient(
          ellipse 66% 38% at var(--lg-dock-lx, 50%) 6%,
          rgba(255, 255, 255, calc(0.22 + var(--lg-dock-hg, 0) * 0.12)) 0%,
          rgba(255, 255, 255, 0) 64%
        );
        box-shadow:
          inset 0 0 10px color-mix(in srgb, var(--lg-dock-accent, #4f46e5) 12%, transparent),
          inset 1.5px 0 4px rgba(56, 189, 248, 0.16),
          inset -1.5px 0 4px rgba(168, 85, 247, 0.14);
      }
      body[data-stage-backdrop="light"] .lg-dock-item {
        color: #334155 !important;
      }
      body[data-stage-backdrop="light"] .lg-dock-item:hover,
      body[data-stage-backdrop="light"] .lg-dock-item[aria-pressed="true"] {
        color: color-mix(in srgb, var(--lg-dock-accent, #4f46e5) 64%, #0f172a) !important;
      }
      body[data-stage-backdrop="light"] .lg-dock-tooltip {
        background: linear-gradient(180deg, rgba(255, 255, 255, 0.92) 0%, rgba(241, 245, 249, 0.88) 100%) !important;
        border-color: rgba(15, 23, 42, 0.16) !important;
        color: #0f172a !important;
        box-shadow: 0 10px 24px rgba(15, 23, 42, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.95) !important;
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
      refractiveIndex: options.refractiveIndex ?? 1.65,
      glassThickness: options.glassThickness ?? 82,
      bezelWidth: options.bezelWidth ?? 20,
      refractionScale: options.refractionScale ?? 1.45,
      specularAlpha: options.specularAlpha ?? 0.65,
      aberration: options.aberration ?? 0.55,
      ariaLabel: options.ariaLabel ?? "Glass dock",
      onSelect: options.onSelect ?? (() => {}),
    };

    this.reducedMotion = isReducedMotionActive();

    this.activeIndex = initialIdx;
    const x0 = this._slotX(initialIdx);
    const motionDiv = this.reducedMotion ? 40 : 1;
    this.spLensX = new Spring(x0, DOCK_LIQUID_SPRINGS.lensX[0] / motionDiv, DOCK_LIQUID_SPRINGS.lensX[1]);
    this.spLensScale = new Spring(1, DOCK_LIQUID_SPRINGS.lensScale[0] / motionDiv, DOCK_LIQUID_SPRINGS.lensScale[1]);
    this.spLensPress = new Spring(1, DOCK_LIQUID_SPRINGS.lensPress[0] / motionDiv, DOCK_LIQUID_SPRINGS.lensPress[1]);
    this.spLensStretch = new Spring(0, DOCK_LIQUID_SPRINGS.lensStretch[0] / motionDiv, DOCK_LIQUID_SPRINGS.lensStretch[1]);
    this.spLensSkew = new Spring(0, DOCK_LIQUID_SPRINGS.lensSkew[0] / motionDiv, DOCK_LIQUID_SPRINGS.lensSkew[1]);
    this.spDragBias = new Spring(0, DOCK_LIQUID_SPRINGS.dragBias[0] / motionDiv, DOCK_LIQUID_SPRINGS.dragBias[1]);
    this.spRefr = new Spring(0.85, DOCK_LIQUID_SPRINGS.refr[0] / motionDiv, DOCK_LIQUID_SPRINGS.refr[1]);
    this.spHoverGlow = new Spring(0, DOCK_LIQUID_SPRINGS.glow[0] / motionDiv, DOCK_LIQUID_SPRINGS.glow[1]);
    this.spTrayTiltX = new Spring(0, DOCK_LIQUID_SPRINGS.trayTilt[0] / motionDiv, DOCK_LIQUID_SPRINGS.trayTilt[1]);
    this.spTrayTiltY = new Spring(0, DOCK_LIQUID_SPRINGS.trayTilt[0] / motionDiv, DOCK_LIQUID_SPRINGS.trayTilt[1]);
    this.spTrayLift = new Spring(0, DOCK_LIQUID_SPRINGS.trayLift[0] / motionDiv, DOCK_LIQUID_SPRINGS.trayLift[1]);
    this.spTooltipX = new Spring(
      x0 + this.cfg.itemSize / 2,
      DOCK_LIQUID_SPRINGS.tooltipX[0] / motionDiv,
      DOCK_LIQUID_SPRINGS.tooltipX[1]
    );
    this.spTooltipPop = new Spring(0, DOCK_LIQUID_SPRINGS.tooltipPop[0] / motionDiv, DOCK_LIQUID_SPRINGS.tooltipPop[1]);

    this.onWinPointerUpBound = () => {
      if (!this.isPressed || this.isDestroyed) return;
      this.isPressed = false;
      this.pressedIndex = null;
      this.spLensPress.setTarget(1);
      this.spRefr.setTarget(this.isHovered ? 1.22 : 0.85);
      this._updateTargetsFromPointer();
      this._kick();
    };

    LiquidGlassDock._injectStyles();
    this._buildDOM();
    this._buildFilters();
    this._bindEvents();
    this._applyPositions(0, 0, 1, 0, 0, 0);
  }

  private _slotX(index: number): number {
    return this.cfg.padding + index * (this.cfg.itemSize + this.cfg.gap);
  }

  private _slotCenter(index: number): number {
    return this._slotX(index) + this.cfg.itemSize / 2;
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
    const motionDiv = this.reducedMotion ? 40 : 1;
    this.itemScaleSprings = items.map(
      () => new Spring(1, DOCK_LIQUID_SPRINGS.itemScale[0] / motionDiv, DOCK_LIQUID_SPRINGS.itemScale[1])
    );
    this.itemLiftSprings = items.map(
      () => new Spring(0, DOCK_LIQUID_SPRINGS.itemLift[0] / motionDiv, DOCK_LIQUID_SPRINGS.itemLift[1])
    );
    this.itemShiftXSprings = items.map(
      () => new Spring(0, DOCK_LIQUID_SPRINGS.itemShift[0] / motionDiv, DOCK_LIQUID_SPRINGS.itemShift[1])
    );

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
      boxSizing: "border-box",
      userSelect: "none",
      overflow: "visible",
      transformStyle: "flat",
      willChange: "transform, box-shadow",
    });
    root.style.setProperty("--lg-dock-accent", accentColor);
    root.style.setProperty(
      "--lg-dock-prism",
      Math.min(0.28, Math.max(0, this.cfg.aberration) * 0.24).toFixed(3)
    );

    // Clipped refractive glass tray shell behind dock icons & floating lens
    const trayGlass = document.createElement("div");
    trayGlass.className = "lg-dock-tray";
    trayGlass.setAttribute("aria-hidden", "true");
    css(trayGlass, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      overflow: "hidden",
      pointerEvents: "none",
      zIndex: "0",
      isolation: "isolate",
    });

    const trayLens = document.createElement("div");
    css(trayLens, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "1",
    });
    if (!LiquidGlassDock.useBackdrop) {
      trayLens.style.backdropFilter = "blur(14px) saturate(165%) brightness(1.06)";
      (trayLens.style as unknown as Record<string, string>).webkitBackdropFilter =
        "blur(14px) saturate(165%) brightness(1.06)";
    }

    const trayRim = document.createElement("div");
    trayRim.className = "lg-dock-tray-rim";
    css(trayRim, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
    });

    const traySvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    traySvg.setAttribute("aria-hidden", "true");
    css(traySvg as unknown as HTMLElement, {
      position: "absolute",
      width: "0",
      height: "0",
      overflow: "hidden",
    });

    trayGlass.append(trayLens, trayRim, traySvg);
    root.appendChild(trayGlass);

    // Floating magnetic liquid glass lens riding over icons to refract & magnify
    const lensInset = 5;
    const lensSize = itemSize + lensInset * 2;
    const lens = document.createElement("div");
    lens.className = "lg-dock-lens";
    lens.setAttribute("aria-hidden", "true");
    css(lens, {
      position: "absolute",
      top: `${padding - lensInset}px`,
      left: "0",
      width: `${lensSize}px`,
      height: `${lensSize}px`,
      borderRadius: `${Math.round(lensSize * 0.38)}px`,
      pointerEvents: "none",
      zIndex: "2",
      transformOrigin: "center bottom",
      overflow: "hidden",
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
      lensInner.style.backdropFilter = "blur(4px) saturate(175%) brightness(1.16)";
      (lensInner.style as unknown as Record<string, string>).webkitBackdropFilter =
        "blur(4px) saturate(175%) brightness(1.16)";
    }

    const lensRim = document.createElement("div");
    lensRim.className = "lg-dock-lens-rim";
    css(lensRim, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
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

    // Spring-tracked floating glass tooltip above dock
    const tooltip = document.createElement("div");
    tooltip.className = "lg-dock-tooltip";
    tooltip.setAttribute("aria-hidden", "true");
    css(tooltip, {
      position: "absolute",
      bottom: `calc(100% + 14px)`,
      left: "0",
      transform: "translate3d(-50%, 8px, 0) scale(0.92)",
      padding: "6px 12px",
      borderRadius: "11px",
      background:
        "linear-gradient(180deg, rgba(24, 28, 46, 0.84) 0%, rgba(10, 12, 24, 0.78) 100%)",
      border: "1px solid rgba(255, 255, 255, 0.24)",
      backdropFilter: "blur(14px) saturate(160%)",
      color: "#FFFFFF",
      font: "600 12px/1 'Inter', -apple-system, sans-serif",
      whiteSpace: "nowrap",
      pointerEvents: "none",
      opacity: "0",
      boxShadow:
        "0 10px 24px rgba(0, 0, 0, 0.42), inset 0 1px 0.5px rgba(255, 255, 255, 0.36)",
      zIndex: "20",
      willChange: "transform, opacity",
    });
    (tooltip.style as unknown as Record<string, string>).webkitBackdropFilter =
      "blur(14px) saturate(160%)";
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
        textShadow:
          idx === this.activeIndex
            ? "0 1px 10px rgba(255, 255, 255, 0.32)"
            : "0 1px 3px rgba(0, 0, 0, 0.35)",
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
        boxShadow: `0 0 10px ${accentColor}`,
        transform: `translateX(-50%) scale(${idx === this.activeIndex ? 1 : 0})`,
        opacity: idx === this.activeIndex ? "1" : "0",
        transition: "transform 0.28s cubic-bezier(0.22, 1.32, 0.36, 1), opacity 0.2s ease",
        pointerEvents: "none",
      });
      btn.appendChild(dot);

      root.appendChild(btn);
      this.itemButtons.push(btn);
      this.dotEls.push(dot);
    });

    this.container.appendChild(root);
    this.root = root;
    this.trayGlass = trayGlass;
    this.trayLens = trayLens;
    this.trayRim = trayRim;
    this.lens = lens;
    this.lensInner = lensInner;
    this.lensRim = lensRim;
    this.tooltipEl = tooltip;
  }

  private async _buildFilters(): Promise<void> {
    const token = ++this.filterBuildToken;
    const lensSize = Math.max(40, Math.round(this.cfg.itemSize + 10));
    const lensRadius = Math.round(lensSize * 0.38);
    const { effectiveBezel } = computeSegmentedOpticsBounds(
      lensSize,
      this.cfg.bezelWidth
    );

    const lensOpts: ResolvedSurfaceFilterOptions = {
      shape: "card",
      cornerSmoothing: 2.0,
      domeCurvature: 2.35,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: effectiveBezel,
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 0.2, saturation: 1.9, brightness: 1.15 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeLensEl = document.createElement("div");
    fakeLensEl.style.borderRadius = `${lensRadius}px`;
    Object.defineProperty(fakeLensEl, "getBoundingClientRect", {
      value: () => ({
        width: lensSize,
        height: lensSize,
        top: 0,
        left: 0,
        right: lensSize,
        bottom: lensSize,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }),
    });

    // Tray capsule filter
    const trayRect = this.root.getBoundingClientRect();
    const trayW = Math.max(120, Math.round(this.root.offsetWidth || trayRect.width || 320));
    const trayH = Math.max(
      48,
      Math.round(this.root.offsetHeight || trayRect.height || this.cfg.itemSize + this.cfg.padding * 2)
    );
    const trayRadius = Math.round(trayH / 2);
    this.lastTrayW = trayW;
    this.lastTrayH = trayH;

    const trayOpts: ResolvedSurfaceFilterOptions = {
      shape: "pill",
      domeCurvature: 2.8,
      cornerSmoothing: 2.8,
      glassThickness: Math.max(36, Math.round(this.cfg.glassThickness * 0.85)),
      bezelWidth: Math.min(24, Math.max(8, this.cfg.bezelWidth)),
      refractiveIndex: Math.max(1.15, this.cfg.refractiveIndex * 0.92),
      refractionScale: this.cfg.refractionScale * 0.9,
      specularAlpha: this.cfg.specularAlpha * 0.85,
      backdrop: { blur: 1.4, saturation: 1.65, brightness: 1.04 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration * 0.65,
      magneticPull: 0,
    };

    const fakeTrayEl = document.createElement("div");
    fakeTrayEl.style.borderRadius = `${trayRadius}px`;
    Object.defineProperty(fakeTrayEl, "getBoundingClientRect", {
      value: () => ({
        width: trayW,
        height: trayH,
        top: 0,
        left: 0,
        right: trayW,
        bottom: trayH,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }),
    });

    const [lensRes, trayRes] = await Promise.all([
      buildGlassFilterAsync(fakeLensEl, lensOpts),
      buildGlassFilterAsync(fakeTrayEl, trayOpts),
    ]);

    if (this.isDestroyed || token !== this.filterBuildToken) {
      releaseFilterResult(lensRes);
      releaseFilterResult(trayRes);
      return;
    }

    releaseFilterResult(this.lensFilter);
    this.lensFilter = lensRes;
    const lensPlaceholder = this.lens.querySelector("svg");
    if (lensPlaceholder) lensPlaceholder.replaceWith(lensRes.svg);
    else this.lens.appendChild(lensRes.svg);

    releaseFilterResult(this.trayFilter);
    this.trayFilter = trayRes;
    const trayPlaceholder = this.trayGlass.querySelector("svg");
    if (trayPlaceholder) trayPlaceholder.replaceWith(trayRes.svg);
    else this.trayGlass.appendChild(trayRes.svg);

    if (LiquidGlassDock.useBackdrop) {
      const lensRef = `url(#${lensRes.id})`;
      this.lensInner.style.backdropFilter = lensRef;
      (this.lensInner.style as unknown as Record<string, string>).webkitBackdropFilter =
        lensRef;

      const trayRef = `url(#${trayRes.id})`;
      this.trayLens.style.backdropFilter = trayRef;
      (this.trayLens.style as unknown as Record<string, string>).webkitBackdropFilter =
        trayRef;
    }
    this._kick();
  }

  private _emitLensShockwave(): void {
    if (this.reducedMotion) return;
    const wave = document.createElement("div");
    wave.setAttribute("aria-hidden", "true");
    css(wave, {
      position: "absolute",
      inset: "-10%",
      borderRadius: "50%",
      pointerEvents: "none",
      zIndex: "3",
      mixBlendMode: "screen",
      background:
        "radial-gradient(circle, rgba(255,255,255,0.55) 0%, rgba(165,180,252,0.32) 45%, transparent 72%)",
    });
    this.lens.appendChild(wave);
    const anim = wave.animate(
      [
        { transform: "scale(0.25)", opacity: 0.95 },
        { transform: "scale(1.45)", opacity: 0 },
      ],
      {
        duration: 460,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards",
      }
    );
    anim.onfinish = () => wave.remove();
  }

  private _updateTargetsFromPointer(): void {
    const { itemSize, magnification, magnifyRadius, magneticSnap, items } = this.cfg;

    if (this.pointerX === null) {
      this.hoveredIndex = null;
      this.isHovered = false;
      this.itemScaleSprings.forEach((sp) => sp.setTarget(1));
      this.itemLiftSprings.forEach((sp) => sp.setTarget(0));
      this.itemShiftXSprings.forEach((sp) => sp.setTarget(0));
      this.spLensX.setTarget(this._slotX(this.activeIndex));
      this.spLensScale.setTarget(1);
      this.spDragBias.setTarget(0);
      this.spRefr.setTarget(0.85);
      this.spHoverGlow.setTarget(0);
      this.spTrayTiltX.setTarget(0);
      this.spTrayTiltY.setTarget(0);
      this.spTrayLift.setTarget(0);
      this.spTooltipPop.setTarget(0);
      return;
    }

    const prevHovered = this.hoveredIndex;
    const centers = items.map((_, i) => this._slotCenter(i));
    const { nearestIdx, slots } = computeDockWaveTargets(
      this.pointerX,
      centers,
      itemSize,
      magnification,
      magnifyRadius
    );

    for (let i = 0; i < slots.length; i++) {
      const pressedOnThis = this.isPressed && this.pressedIndex === i;
      this.itemScaleSprings[i].setTarget(
        pressedOnThis ? Math.max(0.88, slots[i].scale * 0.9) : slots[i].scale
      );
      this.itemLiftSprings[i].setTarget(
        pressedOnThis ? slots[i].liftY + 2.6 : slots[i].liftY
      );
      this.itemShiftXSprings[i].setTarget(slots[i].shiftX);
    }

    this.hoveredIndex = nearestIdx;
    this.isHovered = true;
    const targetIdx = magneticSnap ? nearestIdx : this.activeIndex;
    const targetSlot = slots[targetIdx] ?? { scale: 1, liftY: 0, shiftX: 0 };

    // Magnetic bias pulls the floating glass droplet subtly toward the pointer inside the hovered slot
    const hoveredCenter = centers[targetIdx] ?? 0;
    const pointerOffset = Math.max(-12, Math.min(12, (this.pointerX - hoveredCenter) * 0.28));
    this.spDragBias.setTarget(magneticSnap ? pointerOffset + targetSlot.shiftX : 0);

    this.spLensX.setTarget(this._slotX(targetIdx));
    this.spLensScale.setTarget(targetSlot.scale);
    if (!this.isPressed) this.spRefr.setTarget(1.22);
    this.spHoverGlow.setTarget(1);

    // Subtle 3D tray tilt following pointer (with cushioned depression while pressed)
    const rootW = Math.max(1, this.root.offsetWidth);
    const nx = Math.max(-1, Math.min(1, (this.pointerX / rootW - 0.5) * 2));
    const ny = Math.max(-1, Math.min(1, this.pointerNy));
    this.spTrayTiltX.setTarget(ny * -2.2 + (this.isPressed ? -1.4 : 0));
    this.spTrayTiltY.setTarget(nx * 2.4);
    this.spTrayLift.setTarget(this.isPressed ? 1.2 : -2.5);

    if (this.cfg.showLabels && items[nearestIdx]) {
      const center = hoveredCenter + (slots[nearestIdx]?.shiftX ?? 0);
      if (prevHovered !== nearestIdx) {
        this.spTooltipPop.setValue(Math.max(0.84, Math.min(0.92, this.spTooltipPop.getValue())));
      }
      this.tooltipEl.textContent = items[nearestIdx].label;
      this.spTooltipX.setTarget(center);
      this.spTooltipPop.setTarget(1);
    } else {
      this.spTooltipPop.setTarget(0);
    }
  }

  private _applyPositions(
    stretch: number,
    pressScale: number,
    dragBias: number,
    skewDeg: number,
    tiltX: number,
    tiltY: number
  ): void {
    const lensX = this.spLensX.getValue();
    const lensScale = this.spLensScale.getValue();
    const lensLift = -(lensScale - 1) * (this.cfg.itemSize * 0.3);
    const { sx, sy } = computeSquishTransform(pressScale, stretch);

    this.lens.style.transform = `translate3d(${(lensX + dragBias - 5).toFixed(
      2
    )}px, ${lensLift.toFixed(2)}px, 0) scale(${(lensScale * sx).toFixed(4)}, ${(
      lensScale * sy
    ).toFixed(4)}) skewX(${skewDeg.toFixed(2)}deg)`;

    for (let i = 0; i < this.itemButtons.length; i++) {
      const sc = this.itemScaleSprings[i].getValue();
      const lift = this.itemLiftSprings[i].getValue();
      const shiftX = this.itemShiftXSprings[i].getValue();
      this.itemButtons[i].style.transform = `translate3d(${shiftX.toFixed(
        2
      )}px, ${lift.toFixed(2)}px, 0) scale(${sc.toFixed(4)})`;
    }

    // Dock tray 3D tilt, lift, and hover glow
    const trayLift = this.spTrayLift.getValue();
    const hg = this.spHoverGlow.getValue();
    const glow = computeCardHoverGlow(
      hg,
      14 - trayLift,
      28 + hg * 14,
      0.34 + hg * 0.08,
      this.cfg.specularAlpha,
      1
    );
    this.root.style.transform = `perspective(1000px) translate3d(0, ${trayLift.toFixed(
      2
    )}px, 0) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg)`;
    this.root.style.boxShadow = glow.boxShadow;

    // Tooltip spring position & pop
    const tipX = this.spTooltipX.getValue();
    const tipPop = Math.max(0, Math.min(1.12, this.spTooltipPop.getValue()));
    const tipAlpha = Math.max(0, Math.min(1, tipPop));
    const tipY = (1 - tipPop) * 8 - Math.max(0, lensScale - 1) * (this.cfg.itemSize * 0.34);
    const tipScale = 0.88 + 0.12 * tipPop;
    this.tooltipEl.style.left = `${tipX.toFixed(1)}px`;
    this.tooltipEl.style.opacity = tipAlpha.toFixed(3);
    this.tooltipEl.style.transform = `translate3d(-50%, ${tipY.toFixed(
      2
    )}px, 0) scale(${tipScale.toFixed(3)})`;

    const rootW = Math.max(1, this.root.offsetWidth);
    const lx = ((lensX + dragBias + this.cfg.itemSize / 2) / rootW - 0.5) * 1.6;
    const pct = Math.max(12, Math.min(88, ((lensX + dragBias + this.cfg.itemSize / 2) / rootW) * 100));
    const prismAlpha = Math.min(0.28, Math.max(0, this.cfg.aberration) * 0.24);

    // Update GPU-composited optical CSS custom properties so Dark & Light themes stay synced
    this.root.style.setProperty("--lg-dock-px", `${pct.toFixed(1)}%`);
    this.root.style.setProperty("--lg-dock-py", `${(50 + this.pointerNy * 28).toFixed(1)}%`);
    this.root.style.setProperty("--lg-dock-lx", `${(50 + lx * 24).toFixed(1)}%`);
    this.root.style.setProperty("--lg-dock-hg", hg.toFixed(3));
    this.root.style.setProperty("--lg-dock-prism", prismAlpha.toFixed(3));
    this.root.style.setProperty("--lg-dock-accent", this.cfg.accentColor);

    if (this.lensFilter) {
      this.lensFilter.setSpecularLight(lx, -0.72 + this.pointerNy * 0.25);
      this.lensFilter.setSpecularAlpha(glow.specularAlpha);
    }
    if (this.trayFilter) {
      this.trayFilter.setSpecularLight(lx * 0.85, -0.68 + this.pointerNy * 0.25);
      this.trayFilter.setSpecularAlpha(glow.specularAlpha * 0.85);
    }
  }

  private _kick(): void {
    if (!this.rafId && !this.isDestroyed) {
      this.rafId = requestAnimationFrame(() => this._loop());
    }
  }

  private _loop(): void {
    const dt = Math.min(0.032, 1 / 60);
    const prevX = this.spLensX.getValue();
    const x = this.spLensX.update(dt);
    this.spLensScale.update(dt);
    const pressScale = this.spLensPress.update(dt);
    const dragBias = this.spDragBias.update(dt);
    const refr = this.spRefr.update(dt);
    this.spHoverGlow.update(dt);
    const tiltX = this.spTrayTiltX.update(dt);
    const tiltY = this.spTrayTiltY.update(dt);
    this.spTrayLift.update(dt);
    this.spTooltipX.update(dt);
    this.spTooltipPop.update(dt);

    const vx = (x - prevX) / dt;
    const speed = Math.abs(vx);
    this.spLensStretch.setTarget(Math.min(0.38, speed / 720));
    const stretch = this.spLensStretch.update(dt);

    this.spLensSkew.setTarget(computeGelVelocitySkew(vx, dragBias));
    const skewDeg = this.spLensSkew.update(dt);

    let allSettled =
      this.spLensX.isSettled() &&
      this.spLensScale.isSettled() &&
      this.spLensPress.isSettled() &&
      this.spLensStretch.isSettled() &&
      this.spLensSkew.isSettled() &&
      this.spDragBias.isSettled() &&
      this.spRefr.isSettled() &&
      this.spHoverGlow.isSettled() &&
      this.spTrayTiltX.isSettled() &&
      this.spTrayTiltY.isSettled() &&
      this.spTrayLift.isSettled() &&
      this.spTooltipX.isSettled() &&
      this.spTooltipPop.isSettled();

    for (let i = 0; i < this.itemScaleSprings.length; i++) {
      this.itemScaleSprings[i].update(dt);
      this.itemLiftSprings[i].update(dt);
      this.itemShiftXSprings[i].update(dt);
      if (
        !this.itemScaleSprings[i].isSettled() ||
        !this.itemLiftSprings[i].isSettled() ||
        !this.itemShiftXSprings[i].isSettled()
      ) {
        allSettled = false;
      }
    }

    this._applyPositions(stretch, pressScale, dragBias, skewDeg, tiltX, tiltY);

    const aimX = Math.max(-1.2, Math.min(1.2, vx / 500 + dragBias * 0.05));
    const aimY = this.pointerNy * 0.6;
    const { dx, dy } = computeChromaticOffsetShift(aimX, aimY, this.cfg.aberration);

    if (this.lensFilter) {
      const dispSpread = this.lensFilter.isChromatic
        ? Math.min(0.34, this.cfg.aberration * 0.14)
        : 0;
      const lensSize = Math.max(40, Math.round(this.cfg.itemSize + 10));
      const { maxSafeScale } = computeSegmentedOpticsBounds(
        lensSize,
        this.cfg.bezelWidth
      );
      const { scaleR, scaleG, scaleB } = computeChromaticScales(
        this.lensFilter.maxDisp * this.cfg.refractionScale * refr,
        maxSafeScale,
        dispSpread
      );
      this.lensFilter.mapElG?.setAttribute("scale", scaleG.toFixed(3));
      if (this.lensFilter.isChromatic) {
        this.lensFilter.mapElR?.setAttribute("scale", scaleR.toFixed(3));
        this.lensFilter.mapElB?.setAttribute("scale", scaleB.toFixed(3));
        this.lensFilter.offsetR?.setAttribute("dx", (-dx).toFixed(2));
        this.lensFilter.offsetR?.setAttribute("dy", (-dy).toFixed(2));
        this.lensFilter.offsetB?.setAttribute("dx", dx.toFixed(2));
        this.lensFilter.offsetB?.setAttribute("dy", dy.toFixed(2));
      }
    }

    if (this.trayFilter) {
      const dispSpread = this.trayFilter.isChromatic
        ? Math.min(0.24, this.cfg.aberration * 0.1)
        : 0;
      const { scaleR, scaleG, scaleB } = computeChromaticScales(
        this.trayFilter.maxDisp * this.cfg.refractionScale * (0.85 + (refr - 0.85) * 0.45),
        this.trayFilter.maxSafeScale,
        dispSpread
      );
      this.trayFilter.mapElG?.setAttribute("scale", scaleG.toFixed(3));
      if (this.trayFilter.isChromatic) {
        this.trayFilter.mapElR?.setAttribute("scale", scaleR.toFixed(3));
        this.trayFilter.mapElB?.setAttribute("scale", scaleB.toFixed(3));
        this.trayFilter.offsetR?.setAttribute("dx", (-dx * 0.65).toFixed(2));
        this.trayFilter.offsetR?.setAttribute("dy", (-dy * 0.65).toFixed(2));
        this.trayFilter.offsetB?.setAttribute("dx", (dx * 0.65).toFixed(2));
        this.trayFilter.offsetB?.setAttribute("dy", (dy * 0.65).toFixed(2));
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
      btn.style.textShadow = active
        ? "0 1px 10px rgba(255, 255, 255, 0.32)"
        : "0 1px 3px rgba(0, 0, 0, 0.35)";
      const dot = this.dotEls[i];
      if (dot) {
        dot.style.opacity = active ? "1" : "0";
        dot.style.transform = `translateX(-50%) scale(${active ? 1 : 0})`;
      }
    });

    this.spLensX.setTarget(this._slotX(idx));
    this.spLensPress.setValue(0.74);
    this.spLensPress.setTarget(1);
    this.spRefr.setValue(1.56);
    this.spRefr.setTarget(this.hoveredIndex !== null ? 1.22 : 0.85);
    if (!this.reducedMotion && this.itemScaleSprings[idx] && this.itemLiftSprings[idx]) {
      const bounceScale = Math.max(1.1, this.cfg.magnification * 0.94);
      this.itemScaleSprings[idx].setValue(bounceScale);
      this.itemLiftSprings[idx].setValue(-Math.max(6, this.cfg.itemSize * 0.16));
    }
    this._emitLensShockwave();
    if (emit) this.cfg.onSelect(this.cfg.activeId, idx);
    this._kick();
  }

  private _bindEvents(): void {
    this.root.addEventListener("pointermove", (e: PointerEvent) => {
      if (this.isDestroyed) return;
      const rect = this.root.getBoundingClientRect();
      this.pointerX = e.clientX - rect.left;
      this.pointerNy =
        rect.height > 0
          ? Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2))
          : 0;
      this._updateTargetsFromPointer();
      this._kick();
    });

    this.root.addEventListener("pointerleave", () => {
      if (this.isDestroyed) return;
      this.pointerX = null;
      this.pointerNy = 0;
      this.isPressed = false;
      this.pressedIndex = null;
      this.spLensPress.setTarget(1);
      this._updateTargetsFromPointer();
      this._kick();
    });

    this.root.addEventListener("pointerdown", (e: PointerEvent) => {
      if (this.isDestroyed || e.button !== 0) return;
      this.isPressed = true;
      const btn = (e.target as HTMLElement | null)?.closest(".lg-dock-item") as HTMLElement | null;
      const idx = btn?.dataset.index !== undefined ? Number(btn.dataset.index) : this.hoveredIndex;
      this.pressedIndex = Number.isInteger(idx) ? (idx as number) : null;

      const rect = this.root.getBoundingClientRect();
      const offsetFromCenter = e.clientX - (rect.left + rect.width * 0.5);
      const impulse = computeDockPressImpulse(offsetFromCenter, rect.width || 300);

      this.spLensPress.setTarget(0.79);
      this.spRefr.setTarget(1.38);
      this.spTrayLift.setTarget(impulse.trayLiftTarget);
      this.spTrayTiltY.setTarget(impulse.trayTiltY);
      if (this.pressedIndex !== null && this.itemScaleSprings[this.pressedIndex]) {
        this.itemScaleSprings[this.pressedIndex].setTarget(impulse.iconScaleTarget);
        this.itemLiftSprings[this.pressedIndex].setTarget(impulse.iconLiftTarget);
      }
      this._kick();
    });

    window.removeEventListener("pointerup", this.onWinPointerUpBound);
    window.removeEventListener("pointercancel", this.onWinPointerUpBound);
    window.addEventListener("pointerup", this.onWinPointerUpBound);
    window.addEventListener("pointercancel", this.onWinPointerUpBound);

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

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.isDestroyed) return;
        const rw = Math.round(this.root.offsetWidth);
        const rh = Math.round(this.root.offsetHeight);
        if (
          rw > 0 &&
          rh > 0 &&
          (Math.abs(rw - this.lastTrayW) >= 2 || Math.abs(rh - this.lastTrayH) >= 2)
        ) {
          this.lastTrayW = rw;
          this.lastTrayH = rh;
          this.trayFilter?.syncBounds(rw, rh);
        }
      });
      this.resizeObserver.observe(this.root);
    }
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
      rebuildFilter = true;
    }
    if (partial.itemSize !== undefined && partial.itemSize !== this.cfg.itemSize) {
      this.cfg.itemSize = partial.itemSize;
      rebuildDom = true;
      rebuildFilter = true;
    }
    if (partial.gap !== undefined && partial.gap !== this.cfg.gap) {
      this.cfg.gap = partial.gap;
      this.root.style.gap = `${partial.gap}px`;
      rebuildFilter = true;
    }
    if (partial.padding !== undefined && partial.padding !== this.cfg.padding) {
      this.cfg.padding = partial.padding;
      rebuildDom = true;
      rebuildFilter = true;
    }
    if (partial.magnification !== undefined)
      this.cfg.magnification = partial.magnification;
    if (partial.magnifyRadius !== undefined)
      this.cfg.magnifyRadius = partial.magnifyRadius;
    if (partial.magneticSnap !== undefined)
      this.cfg.magneticSnap = partial.magneticSnap;
    if (partial.showLabels !== undefined) {
      this.cfg.showLabels = partial.showLabels;
      if (!partial.showLabels) this.spTooltipPop.setTarget(0);
    }
    if (partial.accentColor !== undefined) {
      this.cfg.accentColor = partial.accentColor;
      this.dotEls.forEach((dot) => {
        dot.style.background = partial.accentColor!;
        dot.style.boxShadow = `0 0 10px ${partial.accentColor}`;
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
      this.lensFilter?.setSpecularAlpha(partial.specularAlpha);
      this.trayFilter?.setSpecularAlpha(partial.specularAlpha * 0.85);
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
      this.resizeObserver?.disconnect();
      this._buildDOM();
      this._bindEvents();
      this._applyPositions(0, 1, 0, 0, 0, 0);
    } else if (partial.activeId !== undefined) {
      this.setActive(partial.activeId);
    } else {
      this._updateTargetsFromPointer();
    }

    if (rebuildFilter) this._buildFilters();
    this._kick();
  }

  destroy(): void {
    this.isDestroyed = true;
    window.removeEventListener("pointerup", this.onWinPointerUpBound);
    window.removeEventListener("pointercancel", this.onWinPointerUpBound);
    this.resizeObserver?.disconnect();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    releaseFilterResult(this.lensFilter);
    releaseFilterResult(this.trayFilter);
    this.container.innerHTML = "";
  }
}
