/**
 * LiquidGlassSelectMenu
 *
 * Single-value refractive glass select control. Renders a crystal glass trigger
 * displaying the active option + animated chevron, opening an anchored Snell
 * refractive listbox with sliding hover highlight, checkmark indicator, full
 * keyboard navigation, and click-outside/Escape dismissal.
 */

import type {
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
  SelectMenuOption,
  SelectMenuOptions,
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

const CHECK_SVG =
  '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5l3.2 3.2L14 5.5"/></svg>';

const CHEVRON_SVG =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>';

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
  private selectedIndex = 0;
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
  private triggerIconEl!: HTMLElement;
  private triggerLabelEl!: HTMLElement;
  private chevronEl!: HTMLElement;
  private panelEl!: HTMLElement;
  private highlightEl!: HTMLElement;
  private optionEls: HTMLButtonElement[] = [];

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
    if (document.getElementById("lg-select-menu-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-select-menu-styles";
    style.textContent = `
      .lg-select-root {
        position: relative;
        display: inline-block;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      }
      .lg-select-trigger {
        appearance: none;
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 0 16px;
        cursor: pointer;
        color: #FFFFFF;
        font: 600 13.5px/1 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        text-shadow: 0 1px 5px rgba(0, 0, 0, 0.34);
        user-select: none;
        -webkit-tap-highlight-color: transparent;
        box-sizing: border-box;
      }
      .lg-select-trigger:focus-visible,
      .lg-select-option:focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.84);
        outline-offset: -2px;
      }
      .lg-select-option {
        position: relative;
        z-index: 1;
        appearance: none;
        border: none;
        background: transparent;
        width: 100%;
        padding: 9px 11px;
        border-radius: 10px;
        color: rgba(255, 255, 255, 0.88);
        font: 500 13px/1.25 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        text-align: left;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        transition: color 0.14s ease;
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
          { value: "crown", label: "Crown Glass", description: "η 1.52 · Crisp daylight" },
          { value: "sapphire", label: "Sapphire", description: "η 1.77 · Deep prism" },
          { value: "diamond", label: "Diamond", description: "η 2.42 · Maximum bend" },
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
      width: Math.max(170, Math.min(420, options.width ?? 248)),
      height: Math.max(40, Math.min(64, options.height ?? 46)),
      maxHeight: Math.max(120, Math.min(400, options.maxHeight ?? 240)),
      open: options.open ?? false,
      accentColor: options.accentColor ?? "#818cf8",
      refractiveIndex: options.refractiveIndex ?? 1.68,
      glassThickness: options.glassThickness ?? 92,
      bezelWidth: options.bezelWidth ?? 22,
      refractionScale: options.refractionScale ?? 1.35,
      specularAlpha: options.specularAlpha ?? 0.62,
      aberration: options.aberration ?? 0.45,
      ariaLabel: options.ariaLabel ?? "Select option",
      onChange: options.onChange ?? (() => {}),
      onOpenChange: options.onOpenChange ?? (() => {}),
    };

    this.isOpen = this.cfg.open;
    const init = this.isOpen ? 1 : 0;
    this.spOpen = new Spring(init, ...POPOVER_LIQUID_SPRINGS.openEnter);
    this.spChevron = new Spring(init, ...POPOVER_LIQUID_SPRINGS.chevron);
    this.spHighlightY = new Spring(6, ...POPOVER_LIQUID_SPRINGS.highlightY);
    this.spHighlightH = new Spring(36, ...POPOVER_LIQUID_SPRINGS.highlightH);
    this.spHighlightAlpha = new Spring(0, ...POPOVER_LIQUID_SPRINGS.highlightAlpha);
    this.spRefr = new Spring(0.95, ...POPOVER_LIQUID_SPRINGS.refr);

    this.onDocPointerDownBound = (e: PointerEvent) => {
      if (!this.isOpen || this.isDestroyed) return;
      if (!this.rootEl.contains(e.target as Node)) {
        this.close();
      }
    };

    LiquidGlassSelectMenu._injectStyles();
    this._buildDOM();
    this._bindEvents();
    this._syncSelectionUI();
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

    const { width, height, maxHeight, accentColor } = this.cfg;
    const root = document.createElement("div");
    root.className = "lg-select-root";
    css(root, { width: `${width}px`, maxWidth: "100%" });

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "lg-select-trigger";
    trigger.setAttribute("role", "combobox");
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", String(this.isOpen));
    trigger.setAttribute("aria-label", this.cfg.ariaLabel);
    css(trigger, {
      height: `${height}px`,
      borderRadius: `${height / 2}px`,
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.05) 55%, rgba(255,255,255,0.09) 100%)",
      border: "1px solid rgba(255, 255, 255, 0.28)",
      boxShadow:
        "0 12px 28px rgba(0,0,0,0.28), inset 0 1.5px 0 rgba(255,255,255,0.44), inset 0 -1px 0 rgba(255,255,255,0.12)",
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
    chev.innerHTML = CHEVRON_SVG;
    css(chev, {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: "14px",
      color: "rgba(255, 255, 255, 0.78)",
      flexShrink: "0",
      pointerEvents: "none",
    });

    trigger.append(left, chev);

    // Floating listbox panel
    const panel = document.createElement("div");
    panel.setAttribute("role", "listbox");
    panel.setAttribute("aria-label", `${this.cfg.ariaLabel} options`);
    css(panel, {
      position: "absolute",
      left: "0",
      top: `${height + 10}px`,
      width: `${width}px`,
      maxHeight: `${maxHeight}px`,
      overflowY: "auto",
      padding: "6px",
      borderRadius: "18px",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(18,22,38,0.44) 100%)",
      border: "1px solid rgba(255, 255, 255, 0.28)",
      boxShadow:
        "0 24px 52px rgba(0,0,0,0.42), inset 0 1.5px 0 rgba(255,255,255,0.45), inset 0 -1px 0 rgba(255,255,255,0.14)",
      zIndex: "60",
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      transformOrigin: "top center",
    });

    const highlight = document.createElement("div");
    highlight.setAttribute("aria-hidden", "true");
    css(highlight, {
      position: "absolute",
      left: "6px",
      right: "6px",
      top: "0",
      height: "36px",
      borderRadius: "10px",
      pointerEvents: "none",
      opacity: "0",
      zIndex: "0",
      background: `linear-gradient(180deg, color-mix(in srgb, ${accentColor} 34%, rgba(255,255,255,0.14)) 0%, color-mix(in srgb, ${accentColor} 20%, rgba(255,255,255,0.05)) 100%)`,
      border: `1px solid color-mix(in srgb, ${accentColor} 48%, rgba(255,255,255,0.22))`,
    });
    panel.appendChild(highlight);

    this.optionEls = this.cfg.options.map((opt, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lg-select-option";
      btn.setAttribute("role", "option");
      btn.disabled = Boolean(opt.disabled);
      btn.dataset.index = String(idx);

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
          color: "rgba(255, 255, 255, 0.56)",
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
      panel.appendChild(btn);
      return btn;
    });

    root.append(trigger, panel);
    this.container.appendChild(root);

    this.rootEl = root;
    this.triggerBtn = trigger;
    this.triggerIconEl = ico;
    this.triggerLabelEl = label;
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

      if (LiquidGlassSelectMenu.useBackdrop) {
        const ref = `url(#${res.id})`;
        el.style.backdropFilter = ref;
        (el.style as unknown as Record<string, string>).webkitBackdropFilter = ref;
      } else {
        const fb = "blur(14px) saturate(165%) brightness(1.06)";
        el.style.backdropFilter = fb;
        (el.style as unknown as Record<string, string>).webkitBackdropFilter = fb;
      }
    };

    attach(
      this.triggerBtn,
      this.cfg.width,
      this.cfg.height,
      this.cfg.height / 2,
      "pill",
      (res) => {
        this.triggerFilter?.svg.remove();
        this.triggerFilter = res;
      }
    );

    const panelH = Math.min(
      this.cfg.maxHeight,
      Math.max(88, this.cfg.options.length * 42 + 16)
    );
    attach(this.panelEl, this.cfg.width, panelH, 18, "card", (res) => {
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
      } else if (e.key === "Home") {
        e.preventDefault();
        this._focusOption(0);
      } else if (e.key === "End") {
        e.preventDefault();
        this._focusOption(this.optionEls.length - 1);
      }
    });

    this.optionEls.forEach((btn, idx) => {
      btn.addEventListener("pointerenter", () => {
        if (!this.cfg.options[idx]?.disabled) {
          this._moveHighlightTo(idx);
        }
      });
      btn.addEventListener("focus", () => {
        this.focusedIndex = idx;
        this._moveHighlightTo(idx);
      });
      btn.addEventListener("click", () => {
        if (this.cfg.options[idx]?.disabled) return;
        this.selectIndex(idx);
      });
    });

    this.panelEl.addEventListener("pointerleave", () => {
      this._moveHighlightTo(this.selectedIndex);
    });

    document.addEventListener("pointerdown", this.onDocPointerDownBound);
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
    this._moveHighlightTo(idx);
  }

  private _moveHighlightTo(idx: number): void {
    const btn = this.optionEls[idx];
    if (!btn) return;
    const top = btn.offsetTop || 6 + idx * 38;
    const h = btn.offsetHeight || 36;
    this.spHighlightY.setTarget(top);
    this.spHighlightH.setTarget(h);
    this.spHighlightAlpha.setTarget(1);
    this._kick();
  }

  private _syncSelectionUI(): void {
    const active = this.cfg.options[this.selectedIndex];
    if (active) {
      this.triggerLabelEl.textContent = active.label;
      this.triggerIconEl.innerHTML = active.icon ?? '<i class="fa-solid fa-layer-group"></i>';
    } else {
      this.triggerLabelEl.textContent = this.cfg.placeholder;
      this.triggerIconEl.innerHTML = '<i class="fa-solid fa-layer-group"></i>';
    }

    this.optionEls.forEach((btn, idx) => {
      const selected = idx === this.selectedIndex;
      btn.setAttribute("aria-selected", String(selected));
      btn.style.color = selected ? "#FFFFFF" : "rgba(255, 255, 255, 0.85)";
      const check = btn.querySelector<HTMLElement>(".lg-select-check");
      if (check) check.style.opacity = selected ? "1" : "0";
    });
  }

  public open(): void {
    if (this.isOpen || this.isDestroyed) return;
    this.isOpen = true;
    this.triggerBtn.setAttribute("aria-expanded", "true");
    this.spOpen.setPhysics(...POPOVER_LIQUID_SPRINGS.openEnter);
    this.spOpen.setTarget(1);
    this.spChevron.setTarget(1);
    this.spRefr.setTarget(1.22);

    // Check viewport space to flip above or below trigger smoothly
    const rect = this.triggerBtn.getBoundingClientRect();
    const estH = Math.min(this.cfg.maxHeight, this.cfg.options.length * 44 + 16);
    const placement = computeFloatingMenuPlacement({
      triggerWidth: rect.width || this.cfg.width,
      menuWidth: this.cfg.width,
      align: "left",
      preferredSide: "bottom",
      spaceBelow: window.innerHeight - rect.bottom - 16,
      spaceAbove: rect.top - 16,
      menuHeight: estH,
      gap: 10,
    });
    if (placement.side === "top") {
      this.panelEl.style.top = "auto";
      this.panelEl.style.bottom = `${this.cfg.height + placement.offsetY}px`;
      this.panelEl.style.transformOrigin = "bottom center";
    } else {
      this.panelEl.style.bottom = "auto";
      this.panelEl.style.top = `${this.cfg.height + placement.offsetY}px`;
      this.panelEl.style.transformOrigin = "top center";
    }

    this._moveHighlightTo(this.selectedIndex);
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
    const scale = 0.88 + clamped * 0.12;
    const isTop = this.panelEl.style.transformOrigin.startsWith("bottom");
    const slideY = (1 - clamped) * (isTop ? 10 : -10);

    this.panelEl.style.opacity = opacity.toFixed(3);
    this.panelEl.style.transform = `translate3d(0, ${slideY.toFixed(
      2
    )}px, 0) scale(${scale.toFixed(4)})`;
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
