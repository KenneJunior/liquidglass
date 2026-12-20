/**
 * LiquidGlassExpandableCard — Accessible collapsible glass card primitive.
 *
 * Composes LiquidGlassCard with:
 * - Wall-clock requestAnimationFrame ease-out-expo accordion motion
 *   (safe under heavy SVG backdrop-filter compositing where CSS grid/height
 *   transitions can stall)
 * - Safety setTimeout completion guarantee
 * - Reduced-motion support honoring both OS prefers-reduced-motion and
 *   the runtime SDK override
 * - Full ARIA disclosure pattern (aria-expanded, aria-controls, role="region",
 *   Escape collapse, visibility: hidden when collapsed)
 * - Explicit element-level --lg-* overrides so global :root defaults never
 *   shadow per-card SDK configuration
 */

import type { CardOptions, ExpandableCardOptions } from "../types/Types.ts";
import { isReducedMotionActive } from "../core/PerformanceUtils.ts";
import { LiquidGlassCard } from "./card.ts";

let _expCardSeq = 0;

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export class LiquidGlassExpandableCard {
  readonly el: HTMLDivElement;
  private readonly triggerEl: HTMLButtonElement;
  private readonly titleEl: HTMLSpanElement;
  private readonly subtitleEl: HTMLSpanElement;
  private readonly badgeEl: HTMLSpanElement;
  private readonly summaryEl: HTMLDivElement;
  private readonly paneEl: HTMLDivElement;
  private readonly paneInnerEl: HTMLDivElement;
  private readonly bodyEl: HTMLDivElement;
  private readonly chevronEl: SVGSVGElement;
  private readonly paneId: string;
  private readonly triggerId: string;
  private surface: LiquidGlassCard;
  private opts: ExpandableCardOptions;
  private _expanded = false;
  private _rafId: number | null = null;
  private _safetyTimer: number | null = null;
  private _isDestroyed = false;

  constructor(container: HTMLElement, options: ExpandableCardOptions = {}) {
    this.opts = {
      title: "Metric Breakdown",
      expanded: false,
      duration: 320,
      autoScroll: false,
      closeOnEscape: true,
      borderRadius: 22,
      accentColor: "#818cf8",
      tintOpacity: 0.08,
      maxTilt: 0,
      magneticPull: 0,
      glassThickness: 96,
      bezelWidth: 22,
      refractiveIndex: 1.56,
      refractionScale: 1.15,
      specularAlpha: 0.62,
      aberration: 0.08,
      blur: 12,
      saturation: 1.35,
      brightness: 1.0,
      grain: 0,
      ...options,
    };

    _expCardSeq += 1;
    this.paneId = `lg-exp-pane-${_expCardSeq}`;
    this.triggerId = `lg-exp-trigger-${_expCardSeq}`;

    this.el = document.createElement("div");
    this.el.className = "lg-expandable-card liquid-glass";
    this.el.setAttribute("data-lg-expanded", this.opts.expanded ? "true" : "false");

    // Header trigger button
    this.triggerEl = document.createElement("button");
    this.triggerEl.type = "button";
    this.triggerEl.id = this.triggerId;
    this.triggerEl.className = "lg-exp-trigger";
    this.triggerEl.setAttribute("aria-controls", this.paneId);
    this.triggerEl.setAttribute("aria-expanded", this.opts.expanded ? "true" : "false");
    if (this.opts.ariaLabel) {
      this.triggerEl.setAttribute("aria-label", this.opts.ariaLabel);
    }

    const headMain = document.createElement("div");
    headMain.className = "lg-exp-head-main";

    const titleRow = document.createElement("div");
    titleRow.className = "lg-exp-title-row";

    this.titleEl = document.createElement("span");
    this.titleEl.className = "lg-exp-title";
    this.titleEl.textContent = this.opts.title ?? "";

    this.badgeEl = document.createElement("span");
    this.badgeEl.className = "lg-exp-badge";
    if (this.opts.badge) {
      this.badgeEl.textContent = this.opts.badge;
    } else {
      this.badgeEl.hidden = true;
    }

    titleRow.appendChild(this.titleEl);
    titleRow.appendChild(this.badgeEl);

    this.subtitleEl = document.createElement("span");
    this.subtitleEl.className = "lg-exp-subtitle";
    if (this.opts.subtitle) {
      this.subtitleEl.textContent = this.opts.subtitle;
    } else {
      this.subtitleEl.hidden = true;
    }

    headMain.appendChild(titleRow);
    headMain.appendChild(this.subtitleEl);

    const headRight = document.createElement("div");
    headRight.className = "lg-exp-head-right";

    this.summaryEl = document.createElement("div");
    this.summaryEl.className = "lg-exp-summary";
    this._renderSlot(this.summaryEl, this.opts.summary);

    const chevWrap = document.createElement("span");
    chevWrap.className = "lg-exp-chevron-wrap";
    chevWrap.setAttribute("aria-hidden", "true");
    const svgNS = "http://www.w3.org/2000/svg";
    this.chevronEl = document.createElementNS(svgNS, "svg");
    this.chevronEl.setAttribute("viewBox", "0 0 16 16");
    this.chevronEl.setAttribute("width", "16");
    this.chevronEl.setAttribute("height", "16");
    this.chevronEl.setAttribute("fill", "none");
    this.chevronEl.classList.add("lg-exp-chevron");
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", "M4 6l4 4 4-4");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.75");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    this.chevronEl.appendChild(path);
    chevWrap.appendChild(this.chevronEl);

    headRight.appendChild(this.summaryEl);
    headRight.appendChild(chevWrap);

    this.triggerEl.appendChild(headMain);
    this.triggerEl.appendChild(headRight);

    // Collapsible content pane
    this.paneEl = document.createElement("div");
    this.paneEl.id = this.paneId;
    this.paneEl.className = "lg-exp-pane";
    this.paneEl.setAttribute("role", "region");
    this.paneEl.setAttribute("aria-labelledby", this.triggerId);
    this.paneEl.setAttribute("aria-hidden", this.opts.expanded ? "false" : "true");

    this.paneInnerEl = document.createElement("div");
    this.paneInnerEl.className = "lg-exp-pane-inner";

    this.bodyEl = document.createElement("div");
    this.bodyEl.className = "lg-exp-body";
    this._renderSlot(this.bodyEl, this.opts.content);

    this.paneInnerEl.appendChild(this.bodyEl);
    this.paneEl.appendChild(this.paneInnerEl);

    this.el.appendChild(this.triggerEl);
    this.el.appendChild(this.paneEl);

    this._applyVisualOptions();

    container.appendChild(this.el);

    this.surface = new LiquidGlassCard(this.el, this._toCardOptions());

    // Set initial collapse/expand state synchronously without animation
    this._expanded = Boolean(this.opts.expanded);
    this._syncExpandedStateImmediate(this._expanded);

    this.triggerEl.addEventListener("click", this._onTriggerClick);
    this.el.addEventListener("keydown", this._onKeyDown);
  }

  private _onTriggerClick = (): void => {
    this.toggle();
  };

  private _onKeyDown = (e: KeyboardEvent): void => {
    if (
      e.key === "Escape" &&
      this._expanded &&
      this.opts.closeOnEscape !== false
    ) {
      e.stopPropagation();
      this.collapse();
      this.triggerEl.focus();
    }
  };

  private _renderSlot(target: HTMLElement, content?: string | HTMLElement): void {
    target.innerHTML = "";
    if (content === undefined || content === null || content === "") return;
    if (typeof content === "string") {
      target.innerHTML = content;
    } else if (content instanceof HTMLElement) {
      target.appendChild(content);
    }
  }

  private _toCardOptions(): CardOptions {
    return {
      borderRadius: this.opts.borderRadius ?? 22,
      maxTilt: this.opts.maxTilt ?? 0,
      magneticPull: this.opts.magneticPull ?? 0,
      glassThickness: this.opts.glassThickness ?? 96,
      bezelWidth: this.opts.bezelWidth ?? 22,
      refractiveIndex: this.opts.refractiveIndex ?? 1.56,
      refractionScale: this.opts.refractionScale ?? 1.15,
      specularAlpha: this.opts.specularAlpha ?? 0.62,
      aberration: this.opts.aberration ?? 0.08,
      backdrop: {
        blur: this.opts.blur ?? 12,
        saturation: this.opts.saturation ?? 1.35,
        brightness: this.opts.brightness ?? 1.0,
        grain: this.opts.grain ?? 0,
      },
    };
  }

  private _applyVisualOptions(): void {
    const s = this.el.style;
    const radius = Math.max(0, this.opts.borderRadius ?? 22);
    s.borderRadius = `${radius}px`;
    if (typeof this.opts.width === "number") {
      s.width = `${this.opts.width}px`;
    } else if (typeof this.opts.width === "string") {
      s.width = this.opts.width;
    } else {
      s.width = "";
    }
    const accent = this.opts.accentColor ?? "#818cf8";
    const tint = Math.max(0, Math.min(0.45, this.opts.tintOpacity ?? 0.08));
    s.setProperty("--lg-exp-accent", accent);
    s.setProperty("--lg-exp-tint", tint.toFixed(3));

    // Explicit element-level --lg-* overrides so :root playground defaults never shadow SDK props
    if (this.opts.maxTilt !== undefined) {
      s.setProperty("--lg-max-tilt", String(this.opts.maxTilt));
    }
    if (this.opts.magneticPull !== undefined) {
      s.setProperty("--lg-magnetic-pull", String(this.opts.magneticPull));
    }
    if (this.opts.glassThickness !== undefined) {
      s.setProperty("--lg-glass-thickness", String(this.opts.glassThickness));
    }
    if (this.opts.bezelWidth !== undefined) {
      s.setProperty("--lg-bezel-width", String(this.opts.bezelWidth));
    }
    if (this.opts.refractiveIndex !== undefined) {
      s.setProperty("--lg-refractive-index", String(this.opts.refractiveIndex));
    }
    if (this.opts.refractionScale !== undefined) {
      s.setProperty("--lg-refraction-scale", String(this.opts.refractionScale));
    }
    if (this.opts.specularAlpha !== undefined) {
      s.setProperty("--lg-specular-alpha", String(this.opts.specularAlpha));
    }
    if (this.opts.aberration !== undefined) {
      s.setProperty("--lg-aberration", String(this.opts.aberration));
    }
    if (this.opts.blur !== undefined) {
      s.setProperty("--lg-blur", String(this.opts.blur));
    }
    if (this.opts.saturation !== undefined) {
      s.setProperty("--lg-saturation", String(this.opts.saturation));
    }
    if (this.opts.brightness !== undefined) {
      s.setProperty("--lg-brightness", String(this.opts.brightness));
    }
    if (this.opts.grain !== undefined) {
      s.setProperty("--lg-grain", String(this.opts.grain));
    }
  }

  private _clearPendingAnim(): void {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._safetyTimer !== null) {
      clearTimeout(this._safetyTimer);
      this._safetyTimer = null;
    }
  }

  private _syncExpandedStateImmediate(open: boolean): void {
    this._clearPendingAnim();
    this.el.classList.toggle("is-expanded", open);
    this.el.setAttribute("data-lg-expanded", open ? "true" : "false");
    this.triggerEl.setAttribute("aria-expanded", open ? "true" : "false");
    this.paneEl.setAttribute("aria-hidden", open ? "false" : "true");

    if (open) {
      this.paneEl.style.visibility = "visible";
      this.paneEl.style.height = "auto";
      this.paneEl.style.opacity = "1";
    } else {
      this.paneEl.style.height = "0px";
      this.paneEl.style.opacity = "0";
      this.paneEl.style.visibility = "hidden";
    }
  }

  expand(immediate = false): void {
    this.setExpanded(true, immediate);
  }

  collapse(immediate = false): void {
    this.setExpanded(false, immediate);
  }

  toggle(immediate = false): void {
    this.setExpanded(!this._expanded, immediate);
  }

  isExpanded(): boolean {
    return this._expanded;
  }

  setExpanded(open: boolean, immediate = false): void {
    if (this._isDestroyed || open === this._expanded) return;

    // Capture current rendered height BEFORE mutating classes or inline height
    const startH = this.paneEl.getBoundingClientRect().height;
    const startOpacity = parseFloat(getComputedStyle(this.paneEl).opacity) || (this._expanded ? 1 : 0);

    this._expanded = open;
    this.el.classList.toggle("is-expanded", open);
    this.el.setAttribute("data-lg-expanded", open ? "true" : "false");
    this.triggerEl.setAttribute("aria-expanded", open ? "true" : "false");
    this.paneEl.setAttribute("aria-hidden", open ? "false" : "true");

    this.opts.onToggle?.(open);

    const duration = Math.max(0, this.opts.duration ?? 320);
    if (immediate || duration <= 0 || isReducedMotionActive()) {
      this._syncExpandedStateImmediate(open);
      this.surface.refreshLiveVars();
      if (open && this.opts.autoScroll) {
        this.el.scrollIntoView({ behavior: "auto", block: "nearest" });
      }
      this.opts.onComplete?.(open);
      return;
    }

    this._clearPendingAnim();

    let targetH = 0;
    if (open) {
      this.paneEl.style.visibility = "visible";
      this.paneEl.style.height = "auto";
      targetH = this.paneEl.scrollHeight;
      this.paneEl.style.height = `${startH}px`;
      // Force layout read so transition starts from the measured height
      void this.paneEl.offsetHeight;
    }

    const startTime = performance.now();
    let finished = false;

    const finish = () => {
      if (finished || this._isDestroyed) return;
      finished = true;
      this._clearPendingAnim();
      if (this._expanded) {
        this.paneEl.style.height = "auto";
        this.paneEl.style.opacity = "1";
        this.paneEl.style.visibility = "visible";
        if (this.opts.autoScroll) {
          this.el.scrollIntoView({
            behavior: isReducedMotionActive() ? "auto" : "smooth",
            block: "nearest",
          });
        }
      } else {
        this.paneEl.style.height = "0px";
        this.paneEl.style.opacity = "0";
        this.paneEl.style.visibility = "hidden";
      }
      this.surface.refreshLiveVars();
      this.opts.onComplete?.(this._expanded);
    };

    const tick = (now: number) => {
      if (finished || this._isDestroyed) return;
      const elapsed = Math.max(0, now - startTime);
      const t = Math.min(1, elapsed / duration);
      const e = easeOutExpo(t);
      const curH = startH + (targetH - startH) * e;
      const curOpacity = startOpacity + ((open ? 1 : 0) - startOpacity) * e;
      this.paneEl.style.height = `${Math.max(0, curH).toFixed(2)}px`;
      this.paneEl.style.opacity = curOpacity.toFixed(3);
      if (t >= 1) {
        finish();
      } else {
        this._rafId = requestAnimationFrame(tick);
      }
    };

    this._rafId = requestAnimationFrame(tick);
    this._safetyTimer = window.setTimeout(finish, duration + 60);
  }

  setContent(content: string | HTMLElement): void {
    this.opts.content = content;
    this._renderSlot(this.bodyEl, content);
    if (this._expanded) {
      this.paneEl.style.height = "auto";
      this.surface.refreshLiveVars();
    }
  }

  setSummary(summary: string | HTMLElement): void {
    this.opts.summary = summary;
    this._renderSlot(this.summaryEl, summary);
  }

  updateOptions(next: Partial<ExpandableCardOptions>): void {
    if (this._isDestroyed) return;
    const prevExpanded = this._expanded;
    this.opts = { ...this.opts, ...next };

    if (next.title !== undefined) {
      this.titleEl.textContent = next.title;
    }
    if (next.subtitle !== undefined) {
      this.subtitleEl.textContent = next.subtitle;
      this.subtitleEl.hidden = !next.subtitle;
    }
    if (next.badge !== undefined) {
      this.badgeEl.textContent = next.badge;
      this.badgeEl.hidden = !next.badge;
    }
    if (next.summary !== undefined) {
      this._renderSlot(this.summaryEl, next.summary);
    }
    if (next.content !== undefined) {
      this._renderSlot(this.bodyEl, next.content);
    }
    if (next.ariaLabel !== undefined) {
      if (next.ariaLabel) {
        this.triggerEl.setAttribute("aria-label", next.ariaLabel);
      } else {
        this.triggerEl.removeAttribute("aria-label");
      }
    }

    this._applyVisualOptions();
    this.surface.updateOptions(this._toCardOptions());

    if (next.expanded !== undefined && next.expanded !== prevExpanded) {
      this.setExpanded(Boolean(next.expanded));
    }
  }

  getElement(): HTMLDivElement {
    return this.el;
  }

  getSurface(): LiquidGlassCard {
    return this.surface;
  }

  destroy(): void {
    if (this._isDestroyed) return;
    this._isDestroyed = true;
    this._clearPendingAnim();
    this.triggerEl.removeEventListener("click", this._onTriggerClick);
    this.el.removeEventListener("keydown", this._onKeyDown);
    this.surface.destroy();
    this.el.remove();
  }
}
