/**
 * LiquidGlassTabs — Accessible tabbed container with spring-gliding indicator,
 * pill & underline variants, keyboard navigation, and directional panel reveals.
 */

import type { LiquidGlassOptions, TabItem, TabsOptions } from "../types/Types.ts";
import { isReducedMotionActive } from "../core/PerformanceUtils.ts";
import { boundaryTabIndex, stepTabIndex } from "../core/PrimitivesUtils.ts";
import { resolveSpringPreset, Spring } from "../core/Spring.ts";
import { LiquidGlassSurface } from "./surface.ts";

let _tabsSeq = 0;

export class LiquidGlassTabs {
  readonly container: HTMLElement;
  readonly el: HTMLDivElement;
  private readonly listWrapEl: HTMLDivElement;
  private readonly listEl: HTMLDivElement;
  private readonly indicatorEl: HTMLDivElement;
  private readonly panelsEl: HTMLDivElement;
  private readonly uid: string;
  private surface: LiquidGlassSurface;
  private opts: TabsOptions;
  private buttons: HTMLButtonElement[] = [];
  private panels: Map<string, HTMLDivElement> = new Map();
  private activeId = "";
  private indicatorX: Spring;
  private indicatorW: Spring;
  private rafId: number | null = null;
  private lastTs = 0;
  private resizeObserver: ResizeObserver | null = null;
  private destroyed = false;

  constructor(container: HTMLElement, options: TabsOptions) {
    this.container = container;
    this.opts = {
      variant: "pill",
      fitted: false,
      springPreset: "snappy",
      accentColor: "#818cf8",
      ariaLabel: "Tabs",
      showPanels: true,
      glassThickness: 62,
      bezelWidth: 14,
      refractiveIndex: 1.52,
      refractionScale: 0.92,
      specularAlpha: 0.42,
      aberration: 0.14,
      hoverGlow: 0.2,
      caustics: 0.18,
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

    const spec = resolveSpringPreset(this.opts.springPreset, "snappy");
    this.indicatorX = new Spring(0, spec.stiffness, spec.damping);
    this.indicatorW = new Spring(60, spec.stiffness, spec.damping);

    _tabsSeq += 1;
    this.uid = `lg-tabs-${_tabsSeq}`;

    this.el = document.createElement("div");
    this.el.className = `lg-tabs is-${this.opts.variant}`;
    this.el.setAttribute("data-lg-tabs", "");
    if (this.opts.fitted) this.el.classList.add("is-fitted");

    this.listWrapEl = document.createElement("div");
    this.listWrapEl.className = "lg-tabs-bar liquid-glass";

    this.listEl = document.createElement("div");
    this.listEl.className = "lg-tabs-list";
    this.listEl.setAttribute("role", "tablist");
    this.listEl.setAttribute("aria-label", this.opts.ariaLabel ?? "Tabs");

    this.indicatorEl = document.createElement("div");
    this.indicatorEl.className = "lg-tabs-indicator";
    this.indicatorEl.setAttribute("aria-hidden", "true");
    this.listEl.appendChild(this.indicatorEl);

    this.listWrapEl.appendChild(this.listEl);

    this.panelsEl = document.createElement("div");
    this.panelsEl.className = "lg-tabs-panels";

    this.el.appendChild(this.listWrapEl);
    this.el.appendChild(this.panelsEl);

    this._applyVisualOptions();
    this.container.appendChild(this.el);

    this.surface = new LiquidGlassSurface(this.listWrapEl, this._toSurfaceOptions());

    this._renderItems(this.opts.items, this.opts.value);

    this.listEl.addEventListener("keydown", this._onKeyDown);

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.destroyed) {
          this._moveIndicatorToActive(true);
          this.surface.refreshLiveVars();
        }
      });
      this.resizeObserver.observe(this.listWrapEl);
    }
    requestAnimationFrame(() => {
      if (!this.destroyed) this._moveIndicatorToActive(true);
    });
  }

  private _toSurfaceOptions(): LiquidGlassOptions {
    return {
      shape: this.opts.variant === "underline" ? "card" : "pill",
      maxTilt: this.opts.maxTilt ?? 0,
      magneticPull: this.opts.magneticPull ?? 0,
      glassThickness: this.opts.glassThickness ?? 62,
      bezelWidth: this.opts.bezelWidth ?? 14,
      refractiveIndex: this.opts.refractiveIndex ?? 1.52,
      refractionScale: this.opts.refractionScale ?? 0.92,
      specularAlpha: this.opts.specularAlpha ?? 0.42,
      aberration: this.opts.aberration ?? 0.14,
      hoverGlow: this.opts.hoverGlow ?? 0.2,
      caustics: this.opts.caustics ?? 0.18,
      backdrop: {
        blur: this.opts.backdrop?.blur ?? 16,
        saturation: this.opts.backdrop?.saturation ?? 1.55,
        brightness: this.opts.backdrop?.brightness ?? 0.96,
        grain: this.opts.backdrop?.grain ?? 0,
      },
    };
  }

  private _applyVisualOptions(): void {
    const spec = resolveSpringPreset(this.opts.springPreset, "snappy");
    this.indicatorX.setPhysics(spec.stiffness, spec.damping);
    this.indicatorW.setPhysics(spec.stiffness, spec.damping);

    const s = this.el.style;
    s.setProperty("--lg-tabs-accent", this.opts.accentColor ?? "#818cf8");
    s.setProperty("--lg-tabs-duration", isReducedMotionActive() ? "0ms" : `${spec.durationMs}ms`);
    s.setProperty("--lg-tabs-ease", spec.cssEasing);

    const ls = this.listWrapEl.style;
    ls.borderRadius = this.opts.variant === "underline" ? "14px" : "9999px";
    if (this.opts.glassThickness !== undefined) {
      ls.setProperty("--lg-glass-thickness", String(this.opts.glassThickness));
    }
    if (this.opts.bezelWidth !== undefined) {
      ls.setProperty("--lg-bezel-width", String(this.opts.bezelWidth));
    }
    if (this.opts.refractiveIndex !== undefined) {
      ls.setProperty("--lg-refractive-index", String(this.opts.refractiveIndex));
    }
    if (this.opts.refractionScale !== undefined) {
      ls.setProperty("--lg-refraction-scale", String(this.opts.refractionScale));
    }
    if (this.opts.specularAlpha !== undefined) {
      ls.setProperty("--lg-specular-alpha", String(this.opts.specularAlpha));
    }
    if (this.opts.aberration !== undefined) {
      ls.setProperty("--lg-aberration", String(this.opts.aberration));
    }
    if (this.opts.hoverGlow !== undefined) {
      ls.setProperty("--lg-hover-glow", String(this.opts.hoverGlow));
    }
    if (this.opts.caustics !== undefined) {
      ls.setProperty("--lg-caustics", String(this.opts.caustics));
    }
    if (this.opts.backdrop?.blur !== undefined) {
      ls.setProperty("--lg-blur", String(this.opts.backdrop.blur));
    }
    if (this.opts.backdrop?.saturation !== undefined) {
      ls.setProperty("--lg-saturation", String(this.opts.backdrop.saturation));
    }
    if (this.opts.backdrop?.brightness !== undefined) {
      ls.setProperty("--lg-brightness", String(this.opts.backdrop.brightness));
    }
  }

  private _renderItems(items: TabItem[], preferredId?: string): void {
    this.buttons.forEach((b) => b.remove());
    this.buttons = [];
    this.panelsEl.innerHTML = "";
    this.panels.clear();

    const firstEnabled = items.find((item) => !item.disabled);
    const desired = items.find((item) => item.id === preferredId && !item.disabled);
    this.activeId = desired?.id ?? firstEnabled?.id ?? "";

    let hasAnyPanel = false;

    items.forEach((item) => {
      const tabId = `${this.uid}-tab-${item.id}`;
      const panelId = `${this.uid}-panel-${item.id}`;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = tabId;
      btn.className = "lg-tab-btn";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-controls", panelId);
      btn.dataset.tabId = item.id;
      btn.disabled = Boolean(item.disabled);

      if (item.icon) {
        const ic = document.createElement("span");
        ic.className = "lg-tab-icon";
        ic.setAttribute("aria-hidden", "true");
        ic.innerHTML = item.icon;
        btn.appendChild(ic);
      }

      const label = document.createElement("span");
      label.className = "lg-tab-label";
      label.textContent = item.label;
      btn.appendChild(label);

      if (item.badge) {
        const badge = document.createElement("span");
        badge.className = "lg-tab-badge";
        badge.textContent = item.badge;
        btn.appendChild(badge);
      }

      btn.addEventListener("click", () => {
        if (!item.disabled) this.setActive(item.id);
      });

      this.listEl.appendChild(btn);
      this.buttons.push(btn);

      if (item.content !== undefined && this.opts.showPanels !== false) {
        hasAnyPanel = true;
        const panel = document.createElement("div");
        panel.id = panelId;
        panel.className = "lg-tab-panel";
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("aria-labelledby", tabId);
        if (typeof item.content === "string") {
          panel.innerHTML = item.content;
        } else {
          panel.appendChild(item.content);
        }
        this.panelsEl.appendChild(panel);
        this.panels.set(item.id, panel);
      }
    });

    this.panelsEl.hidden = !hasAnyPanel;
    this._syncAriaAndPanels(0);
    this._moveIndicatorToActive(true);
  }

  private _syncAriaAndPanels(direction: number): void {
    this.buttons.forEach((btn) => {
      const isActive = btn.dataset.tabId === this.activeId;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-selected", isActive ? "true" : "false");
      btn.tabIndex = isActive ? 0 : -1;
    });

    this.panels.forEach((panel, id) => {
      const isActive = id === this.activeId;
      panel.hidden = !isActive;
      panel.classList.toggle("is-active", isActive);
      if (isActive && direction !== 0 && !isReducedMotionActive()) {
        panel.style.setProperty("--lg-tab-shift", `${direction > 0 ? 14 : -14}px`);
        // Restart panel entrance animation cleanly
        panel.classList.remove("is-entering");
        void panel.offsetWidth;
        panel.classList.add("is-entering");
      } else if (!isActive) {
        panel.classList.remove("is-entering");
      }
    });
  }

  private _moveIndicatorToActive(instant = false): void {
    const activeBtn = this.buttons.find((b) => b.dataset.tabId === this.activeId);
    if (!activeBtn) {
      this.indicatorEl.style.opacity = "0";
      return;
    }
    const x = activeBtn.offsetLeft;
    const w = activeBtn.offsetWidth || 48;
    this.indicatorEl.style.opacity = "1";

    if (instant || isReducedMotionActive()) {
      this.indicatorX.setValue(x);
      this.indicatorW.setValue(w);
      this.indicatorX.setTarget(x);
      this.indicatorW.setTarget(w);
      this.indicatorEl.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
      this.indicatorEl.style.width = `${w.toFixed(1)}px`;
      return;
    }

    this.indicatorX.setTarget(x);
    this.indicatorW.setTarget(w);
    this._kick();
  }

  private _kick(): void {
    if (this.rafId !== null || this.destroyed) return;
    this.lastTs = performance.now();
    const tick = (ts: number) => {
      if (this.destroyed) {
        this.rafId = null;
        return;
      }
      const dt = Math.min((ts - this.lastTs) / 1000, 0.032);
      this.lastTs = ts;
      const x = this.indicatorX.update(dt);
      const w = this.indicatorW.update(dt);
      this.indicatorEl.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
      this.indicatorEl.style.width = `${Math.max(16, w).toFixed(1)}px`;
      if (!this.indicatorX.isSettled() || !this.indicatorW.isSettled()) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private _onKeyDown = (e: KeyboardEvent): void => {
    const disabledFlags = this.opts.items.map((item) => Boolean(item.disabled));
    const currentIdx = this.buttons.findIndex((b) => b === document.activeElement);
    const activeIdx = this.opts.items.findIndex((item) => item.id === this.activeId);
    const baseIdx = currentIdx >= 0 ? currentIdx : activeIdx;

    let nextIdx = -1;
    if (e.key === "ArrowRight") {
      nextIdx = stepTabIndex(baseIdx, 1, disabledFlags);
    } else if (e.key === "ArrowLeft") {
      nextIdx = stepTabIndex(baseIdx, -1, disabledFlags);
    } else if (e.key === "Home") {
      nextIdx = boundaryTabIndex("first", disabledFlags);
    } else if (e.key === "End") {
      nextIdx = boundaryTabIndex("last", disabledFlags);
    }
    if (nextIdx >= 0) {
      e.preventDefault();
      const targetBtn = this.buttons[nextIdx];
      const targetItem = this.opts.items[nextIdx];
      targetBtn?.focus();
      if (targetItem) this.setActive(targetItem.id);
    }
  };

  setActive(id: string): void {
    if (this.destroyed || id === this.activeId) return;
    const prevIdx = this.opts.items.findIndex((item) => item.id === this.activeId);
    const nextIdx = this.opts.items.findIndex((item) => item.id === id);
    if (nextIdx < 0) return;
    const item = this.opts.items[nextIdx];
    if (item.disabled) return;

    const direction = nextIdx >= prevIdx ? 1 : -1;
    this.activeId = id;
    this._syncAriaAndPanels(direction);
    this._moveIndicatorToActive(false);

    // Ensure selected tab scrolls into view on narrow mobile containers
    const activeBtn = this.buttons[nextIdx];
    if (activeBtn && this.listEl.scrollWidth > this.listEl.clientWidth + 2) {
      activeBtn.scrollIntoView({
        inline: "nearest",
        block: "nearest",
        behavior: isReducedMotionActive() ? "auto" : "smooth",
      });
    }

    this.opts.onChange?.(id, item, nextIdx);
  }

  getActive(): string {
    return this.activeId;
  }

  updateOptions(next: Partial<TabsOptions>): void {
    if (this.destroyed) return;
    const variantChanged = next.variant !== undefined && next.variant !== this.opts.variant;
    this.opts = {
      ...this.opts,
      ...next,
      backdrop: next.backdrop
        ? { ...this.opts.backdrop, ...next.backdrop }
        : this.opts.backdrop,
    };

    this.el.classList.remove("is-pill", "is-underline");
    this.el.classList.add(`is-${this.opts.variant ?? "pill"}`);
    this.el.classList.toggle("is-fitted", Boolean(this.opts.fitted));

    if (next.ariaLabel !== undefined) {
      this.listEl.setAttribute("aria-label", next.ariaLabel);
    }

    this._applyVisualOptions();

    if (next.items || next.showPanels !== undefined) {
      this._renderItems(this.opts.items, next.value ?? this.activeId);
    } else if (next.value !== undefined) {
      this.setActive(next.value);
    } else if (variantChanged || next.fitted !== undefined) {
      requestAnimationFrame(() => {
        if (!this.destroyed) this._moveIndicatorToActive(true);
      });
    }

    this.surface.updateOptions(this._toSurfaceOptions());
  }

  getElement(): HTMLDivElement {
    return this.el;
  }

  getSurface(): LiquidGlassSurface {
    return this.surface;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.listEl.removeEventListener("keydown", this._onKeyDown);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.surface.destroy();
    this.el.remove();
  }
}
