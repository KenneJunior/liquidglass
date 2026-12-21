/**
 * LiquidGlassExpandableCard — Accessible collapsible glass card primitive.
 *
 * Composes LiquidGlassCard with:
 * - Wall-clock requestAnimationFrame damped spring accordion motion
 *   paired with staggered child element spring reveals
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
import { sampleDampedSpring, SPRING_PRESETS } from "../core/Spring.ts";
import { LiquidGlassCard } from "./card.ts";

let _expCardSeq = 0;

const EXPAND_STAGGER_STEP_MS = 40;
const EXPAND_STAGGER_MAX_DELAY_MS = 260;
const EXPAND_STAGGER_OFFSET_PX = 14;
const EXPAND_STAGGER_SCALE = 0.972;
const EXPAND_MAX_STAGGER_ITEMS = 14;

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
  private _staggerItems: HTMLElement[] = [];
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
      tintOpacity: 0.14,
      maxTilt: 0,
      magneticPull: 0,
      glassThickness: 84,
      bezelWidth: 18,
      refractiveIndex: 1.52,
      refractionScale: 0.95,
      specularAlpha: 0.42,
      aberration: 0.08,
      hoverGlow: 0.24,
      caustics: 0.18,
      blur: 14,
      saturation: 1.45,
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
    if (content !== undefined && content !== null && content !== "") {
      if (typeof content === "string") {
        target.innerHTML = content;
      } else if (content instanceof HTMLElement) {
        target.appendChild(content);
      }
    }
    if (target === this.bodyEl) {
      this._indexStaggerItems();
    }
  }

  private _indexStaggerItems(): void {
    const items: HTMLElement[] = [];
    for (const child of Array.from(this.bodyEl.children)) {
      if (!(child instanceof HTMLElement)) continue;
      if (
        (child.classList.contains("exp-kpi-grid") ||
          child.classList.contains("exp-dist-list")) &&
        child.children.length > 0
      ) {
        if (child.classList.contains("exp-kpi-grid")) {
          items.push(child);
        }
        for (const nested of Array.from(child.children)) {
          if (nested instanceof HTMLElement) items.push(nested);
        }
      } else {
        items.push(child);
      }
    }
    this._staggerItems = items.slice(0, EXPAND_MAX_STAGGER_ITEMS);
    this._staggerItems.forEach((item, idx) => {
      item.classList.add("lg-exp-stagger-item");
      item.style.setProperty("--lg-exp-stagger-i", String(idx));
    });
  }

  private _applyStaggerFinalState(open: boolean): void {
    for (const item of this._staggerItems) {
      item.style.opacity = open ? "1" : "0";
      item.style.transform = open
        ? ""
        : `translate3d(0, ${EXPAND_STAGGER_OFFSET_PX}px, 0) scale(${EXPAND_STAGGER_SCALE})`;
      item.style.willChange = "";
    }
  }

  private _applyStaggerFrame(
    elapsedMs: number,
    open: boolean,
    itemDurationMs: number,
    collapseDurationMs: number
  ): void {
    const total = this._staggerItems.length;
    if (total === 0) return;

    for (let i = 0; i < total; i++) {
      const item = this._staggerItems[i];
      if (open) {
        const delay = Math.min(i * EXPAND_STAGGER_STEP_MS, EXPAND_STAGGER_MAX_DELAY_MS);
        const localT = Math.max(0, Math.min(1, (elapsedMs - delay) / itemDurationMs));
        const springP = sampleDampedSpring(
          localT,
          SPRING_PRESETS.bouncy.dampingRatio,
          SPRING_PRESETS.bouncy.naturalFreq
        );
        const opacityP = Math.max(
          0,
          Math.min(
            1,
            sampleDampedSpring(
              localT,
              SPRING_PRESETS.crisp.dampingRatio,
              SPRING_PRESETS.crisp.naturalFreq
            )
          )
        );
        const y = (1 - springP) * EXPAND_STAGGER_OFFSET_PX;
        const scale = EXPAND_STAGGER_SCALE + (1 - EXPAND_STAGGER_SCALE) * springP;
        item.style.opacity = opacityP.toFixed(3);
        item.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      } else {
        const reverseIdx = total - 1 - i;
        const delay = Math.min(reverseIdx * 18, 80);
        const localT = Math.max(0, Math.min(1, (elapsedMs - delay) / Math.max(120, collapseDurationMs * 0.72)));
        const p = sampleDampedSpring(
          localT,
          SPRING_PRESETS.crisp.dampingRatio,
          SPRING_PRESETS.crisp.naturalFreq
        );
        const y = p * (EXPAND_STAGGER_OFFSET_PX * 0.65);
        const scale = 1 - (1 - EXPAND_STAGGER_SCALE) * 0.65 * p;
        item.style.opacity = Math.max(0, 1 - p).toFixed(3);
        item.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      }
    }
  }

  private _toCardOptions(): CardOptions {
    return {
      borderRadius: this.opts.borderRadius ?? 22,
      maxTilt: this.opts.maxTilt ?? 0,
      magneticPull: this.opts.magneticPull ?? 0,
      glassThickness: this.opts.glassThickness ?? 84,
      bezelWidth: this.opts.bezelWidth ?? 18,
      refractiveIndex: this.opts.refractiveIndex ?? 1.52,
      refractionScale: this.opts.refractionScale ?? 0.95,
      specularAlpha: this.opts.specularAlpha ?? 0.42,
      aberration: this.opts.aberration ?? 0.08,
      hoverGlow: this.opts.hoverGlow ?? 0.24,
      caustics: this.opts.caustics ?? 0.18,
      backdrop: {
        blur: this.opts.blur ?? 14,
        saturation: this.opts.saturation ?? 1.45,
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
    const tint = Math.max(0, Math.min(0.45, this.opts.tintOpacity ?? 0.14));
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
    if (this.opts.hoverGlow !== undefined) {
      s.setProperty("--lg-hover-glow", String(this.opts.hoverGlow));
    }
    if (this.opts.caustics !== undefined) {
      s.setProperty("--lg-caustics", String(this.opts.caustics));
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
      this._applyStaggerFinalState(true);
    } else {
      this.paneEl.style.height = "0px";
      this.paneEl.style.opacity = "0";
      this.paneEl.style.visibility = "hidden";
      this._applyStaggerFinalState(false);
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

    const itemCount = this._staggerItems.length;
    for (const item of this._staggerItems) {
      item.style.willChange = "transform, opacity";
    }

    const paneDuration = open ? Math.max(duration, 360) : duration;
    const itemDuration = Math.max(260, paneDuration * 1.12);
    const maxStaggerDelay =
      open && itemCount > 1
        ? Math.min((itemCount - 1) * EXPAND_STAGGER_STEP_MS, EXPAND_STAGGER_MAX_DELAY_MS)
        : 0;
    const totalDuration = open
      ? Math.max(paneDuration, maxStaggerDelay + itemDuration)
      : paneDuration;

    // Prime initial stagger positions immediately before first paint when opening from closed
    if (open && startH <= 1) {
      this._applyStaggerFrame(0, true, itemDuration, paneDuration);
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
        this._applyStaggerFinalState(true);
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
        this._applyStaggerFinalState(false);
      }
      this.surface.refreshLiveVars();
      this.opts.onComplete?.(this._expanded);
    };

    const tick = (now: number) => {
      if (finished || this._isDestroyed) return;
      const elapsed = Math.max(0, now - startTime);
      const paneT = Math.min(1, elapsed / paneDuration);
      const totalT = Math.min(1, elapsed / totalDuration);

      const heightProgress = open
        ? sampleDampedSpring(
            paneT,
            SPRING_PRESETS.sheet.dampingRatio,
            SPRING_PRESETS.sheet.naturalFreq
          )
        : sampleDampedSpring(
            paneT,
            SPRING_PRESETS.crisp.dampingRatio,
            SPRING_PRESETS.crisp.naturalFreq
          );
      const opacityProgress = Math.max(
        0,
        Math.min(
          1,
          sampleDampedSpring(
            paneT,
            SPRING_PRESETS.crisp.dampingRatio,
            SPRING_PRESETS.crisp.naturalFreq
          )
        )
      );

      const curH = startH + (targetH - startH) * heightProgress;
      const curOpacity = startOpacity + ((open ? 1 : 0) - startOpacity) * opacityProgress;
      this.paneEl.style.height = `${Math.max(0, curH).toFixed(2)}px`;
      this.paneEl.style.opacity = curOpacity.toFixed(3);

      this._applyStaggerFrame(elapsed, open, itemDuration, paneDuration);

      if (totalT >= 1) {
        finish();
      } else {
        this._rafId = requestAnimationFrame(tick);
      }
    };

    this._rafId = requestAnimationFrame(tick);
    this._safetyTimer = window.setTimeout(finish, totalDuration + 80);
  }

  setContent(content: string | HTMLElement): void {
    this.opts.content = content;
    this._renderSlot(this.bodyEl, content);
    this._applyStaggerFinalState(this._expanded);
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
      this._applyStaggerFinalState(this._expanded);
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
