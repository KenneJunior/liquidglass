/**
 * LiquidGlassTooltip — Accessible refractive glass tooltip with automatic
 * edge-flip, viewport clamping, shortcut badge, and unified spring motion.
 */

import type { LiquidGlassOptions, TooltipOptions } from "../types/Types.ts";
import { isReducedMotionActive } from "../core/PerformanceUtils.ts";
import { computeTooltipPosition } from "../core/PrimitivesUtils.ts";
import { resolveSpringPreset } from "../core/Spring.ts";
import { LiquidGlassSurface } from "./surface.ts";

let _tipSeq = 0;

export class LiquidGlassTooltip {
  readonly container: HTMLElement;
  readonly el: HTMLDivElement;
  private readonly surfaceEl: HTMLDivElement;
  private readonly triggerEl: HTMLElement;
  private readonly ownsTrigger: boolean;
  private readonly titleEl: HTMLDivElement;
  private readonly bodyEl: HTMLDivElement;
  private readonly shortcutEl: HTMLElement;
  private readonly arrowEl: HTMLSpanElement;
  private readonly tipId: string;
  private surface: LiquidGlassSurface;
  private opts: TooltipOptions;
  private _visible = false;
  private _showTimer: number | null = null;
  private _hideTimer: number | null = null;
  private _destroyed = false;

  constructor(container: HTMLElement, options: TooltipOptions) {
    this.container = container;
    this.opts = {
      placement: "top",
      offset: 10,
      delay: 160,
      hideDelay: 80,
      maxWidth: 240,
      showArrow: true,
      interactive: false,
      positioning: "fixed",
      springPreset: "snappy",
      accentColor: "#818cf8",
      glassThickness: 58,
      bezelWidth: 14,
      refractiveIndex: 1.52,
      refractionScale: 0.9,
      specularAlpha: 0.44,
      aberration: 0.16,
      hoverGlow: 0.16,
      caustics: 0.16,
      maxTilt: 0,
      magneticPull: 0,
      backdrop: {
        blur: 16,
        saturation: 1.55,
        brightness: 0.96,
        grain: 0,
      },
      ...options,
    };

    _tipSeq += 1;
    this.tipId = `lg-tooltip-${_tipSeq}`;

    if (this.opts.target) {
      this.triggerEl = this.opts.target;
      this.ownsTrigger = false;
    } else {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lg-tooltip-trigger";
      btn.textContent = this.opts.triggerLabel ?? "Hover info";
      this.container.appendChild(btn);
      this.triggerEl = btn;
      this.ownsTrigger = true;
    }

    this.el = document.createElement("div");
    this.el.id = this.tipId;
    this.el.className = `lg-tooltip is-${this.opts.positioning}`;
    this.el.setAttribute("role", "tooltip");
    this.el.setAttribute("data-lg-tooltip", "");
    this.el.setAttribute("data-placement", this.opts.placement ?? "top");
    this.el.setAttribute("aria-hidden", "true");

    const inner = document.createElement("div");
    inner.className = "lg-tooltip-inner";

    const textCol = document.createElement("div");
    textCol.className = "lg-tooltip-copy";

    this.titleEl = document.createElement("div");
    this.titleEl.className = "lg-tooltip-title";
    if (this.opts.title) {
      this.titleEl.textContent = this.opts.title;
    } else {
      this.titleEl.hidden = true;
    }

    this.bodyEl = document.createElement("div");
    this.bodyEl.className = "lg-tooltip-body";
    this._renderContent(this.opts.content);

    textCol.appendChild(this.titleEl);
    textCol.appendChild(this.bodyEl);

    this.shortcutEl = document.createElement("kbd");
    this.shortcutEl.className = "lg-tooltip-shortcut";
    if (this.opts.shortcut) {
      this.shortcutEl.textContent = this.opts.shortcut;
    } else {
      this.shortcutEl.hidden = true;
    }

    inner.appendChild(textCol);
    inner.appendChild(this.shortcutEl);

    this.arrowEl = document.createElement("span");
    this.arrowEl.className = "lg-tooltip-arrow";
    this.arrowEl.setAttribute("aria-hidden", "true");
    this.arrowEl.hidden = this.opts.showArrow === false;

    this.surfaceEl = document.createElement("div");
    this.surfaceEl.className = "lg-tooltip-surface";
    this.surfaceEl.appendChild(inner);

    this.el.appendChild(this.surfaceEl);
    this.el.appendChild(this.arrowEl);

    this._applyVisualOptions();

    const mountRoot =
      this.opts.positioning === "contained" ? this.container : document.body;
    mountRoot.appendChild(this.el);

    this.surface = new LiquidGlassSurface(this.surfaceEl, this._toSurfaceOptions());

    this.triggerEl.addEventListener("pointerenter", this._onTriggerEnter);
    this.triggerEl.addEventListener("pointerleave", this._onTriggerLeave);
    this.triggerEl.addEventListener("focus", this._onTriggerFocus);
    this.triggerEl.addEventListener("blur", this._onTriggerBlur);
    this.triggerEl.addEventListener("keydown", this._onTriggerKeyDown);
    if (this.opts.interactive) {
      this.el.addEventListener("pointerenter", this._onTipEnter);
      this.el.addEventListener("pointerleave", this._onTriggerLeave);
    }
    window.addEventListener("scroll", this._onViewportChange, true);
    window.addEventListener("resize", this._onViewportChange);
  }

  private _renderContent(content: string | HTMLElement): void {
    this.bodyEl.innerHTML = "";
    if (typeof content === "string") {
      this.bodyEl.innerHTML = content;
    } else if (content instanceof HTMLElement) {
      this.bodyEl.appendChild(content);
    }
  }

  private _toSurfaceOptions(): LiquidGlassOptions {
    return {
      shape: "card",
      maxTilt: this.opts.maxTilt ?? 0,
      magneticPull: this.opts.magneticPull ?? 0,
      glassThickness: this.opts.glassThickness ?? 58,
      bezelWidth: this.opts.bezelWidth ?? 14,
      refractiveIndex: this.opts.refractiveIndex ?? 1.52,
      refractionScale: this.opts.refractionScale ?? 0.9,
      specularAlpha: this.opts.specularAlpha ?? 0.44,
      aberration: this.opts.aberration ?? 0.16,
      hoverGlow: this.opts.hoverGlow ?? 0.16,
      caustics: this.opts.caustics ?? 0.16,
      backdrop: {
        blur: this.opts.backdrop?.blur ?? 16,
        saturation: this.opts.backdrop?.saturation ?? 1.55,
        brightness: this.opts.backdrop?.brightness ?? 0.96,
        grain: this.opts.backdrop?.grain ?? 0,
      },
    };
  }

  private _applyVisualOptions(): void {
    const s = this.el.style;
    const ss = this.surfaceEl.style;
    const spec = resolveSpringPreset(this.opts.springPreset, "snappy");
    s.maxWidth = `${Math.max(120, this.opts.maxWidth ?? 240)}px`;
    s.setProperty("--lg-tip-accent", this.opts.accentColor ?? "#818cf8");
    s.setProperty("--lg-tip-duration", isReducedMotionActive() ? "0ms" : `${spec.durationMs}ms`);
    s.setProperty("--lg-tip-ease", spec.cssEasing);

    if (this.opts.glassThickness !== undefined) {
      ss.setProperty("--lg-glass-thickness", String(this.opts.glassThickness));
    }
    if (this.opts.bezelWidth !== undefined) {
      ss.setProperty("--lg-bezel-width", String(this.opts.bezelWidth));
    }
    if (this.opts.refractiveIndex !== undefined) {
      ss.setProperty("--lg-refractive-index", String(this.opts.refractiveIndex));
    }
    if (this.opts.refractionScale !== undefined) {
      ss.setProperty("--lg-refraction-scale", String(this.opts.refractionScale));
    }
    if (this.opts.specularAlpha !== undefined) {
      ss.setProperty("--lg-specular-alpha", String(this.opts.specularAlpha));
    }
    if (this.opts.aberration !== undefined) {
      ss.setProperty("--lg-aberration", String(this.opts.aberration));
    }
    if (this.opts.hoverGlow !== undefined) {
      ss.setProperty("--lg-hover-glow", String(this.opts.hoverGlow));
    }
    if (this.opts.caustics !== undefined) {
      ss.setProperty("--lg-caustics", String(this.opts.caustics));
    }
    if (this.opts.backdrop?.blur !== undefined) {
      ss.setProperty("--lg-blur", String(this.opts.backdrop.blur));
    }
    if (this.opts.backdrop?.saturation !== undefined) {
      ss.setProperty("--lg-saturation", String(this.opts.backdrop.saturation));
    }
    if (this.opts.backdrop?.brightness !== undefined) {
      ss.setProperty("--lg-brightness", String(this.opts.backdrop.brightness));
    }
  }

  private _clearTimers(): void {
    if (this._showTimer !== null) {
      clearTimeout(this._showTimer);
      this._showTimer = null;
    }
    if (this._hideTimer !== null) {
      clearTimeout(this._hideTimer);
      this._hideTimer = null;
    }
  }

  private _onTriggerEnter = (): void => {
    this._clearTimers();
    const delay = Math.max(0, this.opts.delay ?? 160);
    if (delay === 0) {
      this.show();
    } else {
      this._showTimer = window.setTimeout(() => this.show(), delay);
    }
  };

  private _onTriggerLeave = (): void => {
    this._clearTimers();
    const hideDelay = Math.max(0, this.opts.hideDelay ?? 80);
    if (hideDelay === 0) {
      this.hide();
    } else {
      this._hideTimer = window.setTimeout(() => this.hide(), hideDelay);
    }
  };

  private _onTipEnter = (): void => {
    this._clearTimers();
  };

  private _onTriggerFocus = (): void => {
    this._clearTimers();
    this.show();
  };

  private _onTriggerBlur = (): void => {
    this._clearTimers();
    this.hide();
  };

  private _onTriggerKeyDown = (e: KeyboardEvent): void => {
    if (e.key === "Escape" && this._visible) {
      e.stopPropagation();
      this.hide();
    }
  };

  private _onViewportChange = (): void => {
    if (this._visible) {
      this.updatePosition();
    }
  };

  updatePosition(): void {
    if (this._destroyed) return;
    const anchorRect = this.triggerEl.getBoundingClientRect();
    const boundsRect =
      this.opts.positioning === "contained"
        ? this.container.getBoundingClientRect()
        : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };

    const tipW = this.el.offsetWidth || 160;
    const tipH = this.el.offsetHeight || 40;

    const result = computeTooltipPosition(
      {
        left: anchorRect.left - boundsRect.left,
        top: anchorRect.top - boundsRect.top,
        width: anchorRect.width,
        height: anchorRect.height,
      },
      { width: tipW, height: tipH },
      { left: 0, top: 0, width: boundsRect.width, height: boundsRect.height },
      this.opts.placement ?? "top",
      this.opts.offset ?? 10,
      8
    );

    this.el.setAttribute("data-placement", result.placement);
    this.el.style.left = `${result.x}px`;
    this.el.style.top = `${result.y}px`;
    this.el.style.setProperty("--lg-tip-arrow", `${result.arrowOffset}px`);
  }

  show(): void {
    if (this._destroyed || this._visible) return;
    this._clearTimers();
    this._visible = true;
    this._applyVisualOptions();
    this.el.setAttribute("aria-hidden", "false");
    this.triggerEl.setAttribute("aria-describedby", this.tipId);
    // Measure and position before transitioning in
    this.el.style.visibility = "visible";
    this.updatePosition();
    this.el.classList.add("is-visible");
    this.surface.refreshLiveVars();
    this.opts.onOpenChange?.(true);
  }

  hide(): void {
    if (this._destroyed || !this._visible) return;
    this._clearTimers();
    this._visible = false;
    this.el.classList.remove("is-visible");
    this.el.setAttribute("aria-hidden", "true");
    if (this.triggerEl.getAttribute("aria-describedby") === this.tipId) {
      this.triggerEl.removeAttribute("aria-describedby");
    }
    this.opts.onOpenChange?.(false);
  }

  toggle(): void {
    if (this._visible) this.hide();
    else this.show();
  }

  isVisible(): boolean {
    return this._visible;
  }

  setContent(content: string | HTMLElement, title?: string, shortcut?: string): void {
    this.opts.content = content;
    this._renderContent(content);
    if (title !== undefined) {
      this.opts.title = title;
      this.titleEl.textContent = title;
      this.titleEl.hidden = !title;
    }
    if (shortcut !== undefined) {
      this.opts.shortcut = shortcut;
      this.shortcutEl.textContent = shortcut;
      this.shortcutEl.hidden = !shortcut;
    }
    if (this._visible) this.updatePosition();
  }

  updateOptions(next: Partial<TooltipOptions>): void {
    if (this._destroyed) return;
    this.opts = {
      ...this.opts,
      ...next,
      backdrop: next.backdrop
        ? { ...this.opts.backdrop, ...next.backdrop }
        : this.opts.backdrop,
    };
    if (next.content !== undefined) this._renderContent(next.content);
    if (next.title !== undefined) {
      this.titleEl.textContent = next.title;
      this.titleEl.hidden = !next.title;
    }
    if (next.shortcut !== undefined) {
      this.shortcutEl.textContent = next.shortcut;
      this.shortcutEl.hidden = !next.shortcut;
    }
    if (next.showArrow !== undefined) this.arrowEl.hidden = !next.showArrow;
    if (next.triggerLabel !== undefined && this.ownsTrigger) {
      this.triggerEl.textContent = next.triggerLabel;
    }
    this._applyVisualOptions();
    this.surface.updateOptions(this._toSurfaceOptions());
    if (this._visible) this.updatePosition();
  }

  getElement(): HTMLDivElement {
    return this.el;
  }

  getSurface(): LiquidGlassSurface {
    return this.surface;
  }

  destroy(): void {
    if (this._destroyed) return;
    this._destroyed = true;
    this._clearTimers();
    this.triggerEl.removeEventListener("pointerenter", this._onTriggerEnter);
    this.triggerEl.removeEventListener("pointerleave", this._onTriggerLeave);
    this.triggerEl.removeEventListener("focus", this._onTriggerFocus);
    this.triggerEl.removeEventListener("blur", this._onTriggerBlur);
    this.triggerEl.removeEventListener("keydown", this._onTriggerKeyDown);
    this.el.removeEventListener("pointerenter", this._onTipEnter);
    this.el.removeEventListener("pointerleave", this._onTriggerLeave);
    window.removeEventListener("scroll", this._onViewportChange, true);
    window.removeEventListener("resize", this._onViewportChange);
    if (this.triggerEl.getAttribute("aria-describedby") === this.tipId) {
      this.triggerEl.removeAttribute("aria-describedby");
    }
    this.surface.destroy();
    this.el.remove();
    if (this.ownsTrigger) {
      this.triggerEl.remove();
    }
  }
}
