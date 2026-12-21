/**
 * LiquidGlassToolbar — Floating refractive glass action toolbar with spring-tracked
 * magnetic hover highlight, active selection state, dividers, and keyboard navigation.
 */

import type { ToolbarActionItem, ToolbarOptions } from "../types/Types.ts";
import { resolveToolbarPlacement, stepToolbarFocusIndex } from "../core/ChromeUtils.ts";
import { Spring, SPRING_PRESETS } from "../core/Spring.ts";
import { LiquidGlassSurface } from "./surface.ts";

export class LiquidGlassToolbar {
  readonly container: HTMLElement;
  readonly el: HTMLElement;
  private readonly surface: LiquidGlassSurface;
  private readonly highlightEl: HTMLDivElement;
  private readonly itemsWrap: HTMLDivElement;
  private options: ToolbarOptions;
  private buttons: HTMLButtonElement[] = [];
  private activeId: string;
  private highlightX = new Spring(0, SPRING_PRESETS.snappy.stiffness, SPRING_PRESETS.snappy.damping);
  private highlightW = new Spring(40, SPRING_PRESETS.snappy.stiffness, SPRING_PRESETS.snappy.damping);
  private highlightA = new Spring(0, SPRING_PRESETS.gentle.stiffness, SPRING_PRESETS.gentle.damping);
  private rafId: number | null = null;
  private lastTs = 0;
  private resizeObserver: ResizeObserver | null = null;
  private autoCompact = false;
  private naturalExpandedWidth = 0;
  private destroyed = false;

  constructor(container: HTMLElement, options: ToolbarOptions) {
    this.container = container;
    this.options = {
      compact: false,
      position: "floating",
      accentColor: "#818cf8",
      refractiveIndex: 1.5,
      glassThickness: 62,
      bezelWidth: 14,
      refractionScale: 0.9,
      specularAlpha: 0.36,
      aberration: 0.14,
      maxTilt: 1.5,
      magneticPull: 2,
      hoverGlow: 0.2,
      caustics: 0.25,
      backdrop: {
        blur: 16,
        saturation: 1.55,
        brightness: 0.96,
        grain: 0,
      },
      ...options,
    };
    this.activeId = this.options.activeId ?? this.options.items.find((i) => i.active)?.id ?? "";

    const bar = document.createElement("div");
    bar.className = "lg-toolbar";
    bar.setAttribute("role", "toolbar");
    bar.setAttribute("aria-label", "Floating glass actions");
    bar.setAttribute("data-lg-toolbar", "");
    const placement = resolveToolbarPlacement(this.options.position);
    bar.style.cssText = [
      this.options.position === "floating" ? "position:relative;" : `position:absolute;${placement.positionCss}`,
      "z-index:20",
      "display:inline-flex",
      "align-items:center",
      "max-width:100%",
      "box-sizing:border-box",
      "border-radius:9999px",
      this.options.compact ? "padding:5px 7px;" : "padding:6px 9px;",
      "background:rgba(10,15,28,0.52)",
      "border:1px solid rgba(255,255,255,0.22)",
      "box-shadow:0 18px 42px rgba(0,0,0,0.44),inset 0 1px 0 rgba(255,255,255,0.32),inset 0 -1px 0 rgba(255,255,255,0.08)",
      "overflow:hidden",
      "user-select:none",
    ].join(";");
    bar.setAttribute("data-lg-compact", this.options.compact ? "true" : "false");

    const wrap = document.createElement("div");
    wrap.className = "lg-toolbar-items";
    wrap.style.cssText = [
      "position:relative",
      "z-index:5",
      "display:inline-flex",
      "align-items:center",
      "gap:3px",
      "max-width:100%",
    ].join(";");
    this.itemsWrap = wrap;

    const hl = document.createElement("div");
    hl.className = "lg-toolbar-highlight";
    hl.setAttribute("aria-hidden", "true");
    hl.style.cssText = [
      "position:absolute",
      "box-sizing:border-box",
      "top:1px",
      "bottom:1px",
      "left:0",
      "border-radius:9999px",
      "pointer-events:none",
      "opacity:0",
      `background:color-mix(in srgb, ${this.options.accentColor} 38%, rgba(255,255,255,0.16))`,
      "border:1px solid rgba(255,255,255,0.28)",
      "box-shadow:inset 0 1px 0 rgba(255,255,255,0.38),0 2px 10px rgba(0,0,0,0.24)",
      "will-change:transform,width,opacity",
    ].join(";");
    wrap.appendChild(hl);
    this.highlightEl = hl;

    bar.appendChild(wrap);
    this.el = bar;
    this.applyOpticalVars();
    this.container.appendChild(bar);

    this.renderItems(this.options.items);

    wrap.addEventListener("pointerleave", () => {
      const activeBtn = this.buttons.find((b) => b.dataset.actionId === this.activeId);
      if (activeBtn) {
        this.targetHighlight(activeBtn, 0.85);
      } else {
        this.highlightA.setTarget(0);
        this.kick();
      }
    });

    wrap.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const enabled = this.buttons.filter((b) => !b.disabled);
      if (!enabled.length) return;
      const cur = enabled.indexOf(document.activeElement as HTMLButtonElement);
      const nextIdx = stepToolbarFocusIndex(cur, e.key === "ArrowRight" ? 1 : -1, enabled.length);
      e.preventDefault();
      enabled[nextIdx].focus();
      this.targetHighlight(enabled[nextIdx], 0.95);
    });

    this.surface = new LiquidGlassSurface(bar, {
      shape: "pill",
      refractiveIndex: this.options.refractiveIndex,
      glassThickness: this.options.glassThickness,
      bezelWidth: this.options.bezelWidth,
      refractionScale: this.options.refractionScale,
      specularAlpha: this.options.specularAlpha,
      aberration: this.options.aberration,
      maxTilt: this.options.maxTilt ?? 1.5,
      magneticPull: this.options.magneticPull ?? 2,
      hoverGlow: this.options.hoverGlow ?? 0.2,
      caustics: this.options.caustics ?? 0.25,
      backdrop: {
        blur: this.options.backdrop?.blur ?? 16,
        saturation: this.options.backdrop?.saturation ?? 1.55,
        brightness: this.options.backdrop?.brightness ?? 0.96,
        grain: this.options.backdrop?.grain ?? 0,
      },
    });

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.destroyed) this.updateResponsiveLayout();
      });
      this.resizeObserver.observe(this.container);
    }
    this.updateResponsiveLayout(true);
    requestAnimationFrame(() => {
      if (!this.destroyed) this.updateResponsiveLayout(true);
    });
  }

  private isEffectiveCompact(): boolean {
    return Boolean(this.options.compact) || this.autoCompact;
  }

  private applyCompactAttribute(): void {
    const compact = this.isEffectiveCompact();
    this.el.setAttribute("data-lg-compact", compact ? "true" : "false");
    this.el.style.padding = compact ? "5px 7px" : "6px 9px";
    requestAnimationFrame(() => {
      if (this.destroyed) return;
      const activeBtn = this.buttons.find((b) => b.dataset.actionId === this.activeId);
      if (activeBtn) this.targetHighlight(activeBtn, 0.72, true);
      this.surface.refreshLiveVars();
    });
  }

  private measureNaturalWidth(): number {
    const prevAttr = this.el.getAttribute("data-lg-compact");
    this.el.setAttribute("data-lg-compact", "false");
    const w = this.itemsWrap.scrollWidth + 24;
    if (prevAttr !== null) {
      this.el.setAttribute("data-lg-compact", prevAttr);
    }
    return w;
  }

  private updateResponsiveLayout(remeasure = false): void {
    if (this.destroyed) return;
    const availW = this.container.clientWidth || this.container.getBoundingClientRect().width || 0;
    if (availW <= 0) return;
    const hasIcons = this.options.items.some((item) => Boolean(item.iconClass));
    if (remeasure || this.naturalExpandedWidth <= 0) {
      this.naturalExpandedWidth = this.measureNaturalWidth();
    }
    const nextAutoCompact =
      hasIcons &&
      !this.options.compact &&
      (availW < this.naturalExpandedWidth + 8 || availW <= 420);
    if (nextAutoCompact !== this.autoCompact) {
      this.autoCompact = nextAutoCompact;
      this.applyCompactAttribute();
    } else if (remeasure) {
      const activeBtn = this.buttons.find((b) => b.dataset.actionId === this.activeId);
      if (activeBtn) this.targetHighlight(activeBtn, 0.72, true);
    }
  }

  private applyOpticalVars(): void {
    const s = this.el.style;
    if (this.options.refractiveIndex !== undefined) {
      s.setProperty("--lg-refractive-index", String(this.options.refractiveIndex));
    }
    if (this.options.glassThickness !== undefined) {
      s.setProperty("--lg-glass-thickness", String(this.options.glassThickness));
    }
    if (this.options.bezelWidth !== undefined) {
      s.setProperty("--lg-bezel-width", String(this.options.bezelWidth));
    }
    if (this.options.refractionScale !== undefined) {
      s.setProperty("--lg-refraction-scale", String(this.options.refractionScale));
    }
    if (this.options.specularAlpha !== undefined) {
      s.setProperty("--lg-specular-alpha", String(this.options.specularAlpha));
    }
    if (this.options.aberration !== undefined) {
      s.setProperty("--lg-aberration", String(this.options.aberration));
    }
    if (this.options.maxTilt !== undefined) {
      s.setProperty("--lg-max-tilt", String(this.options.maxTilt));
    }
    if (this.options.magneticPull !== undefined) {
      s.setProperty("--lg-magnetic-pull", String(this.options.magneticPull));
    }
    if (this.options.hoverGlow !== undefined) {
      s.setProperty("--lg-hover-glow", String(this.options.hoverGlow));
    }
    if (this.options.caustics !== undefined) {
      s.setProperty("--lg-caustics", String(this.options.caustics));
    }
    if (this.options.backdrop?.blur !== undefined) {
      s.setProperty("--lg-blur", String(this.options.backdrop.blur));
    }
    if (this.options.backdrop?.saturation !== undefined) {
      s.setProperty("--lg-saturation", String(this.options.backdrop.saturation));
    }
    if (this.options.backdrop?.brightness !== undefined) {
      s.setProperty("--lg-brightness", String(this.options.backdrop.brightness));
    }
    if (this.options.backdrop?.grain !== undefined) {
      s.setProperty("--lg-grain", String(this.options.backdrop.grain));
    }
  }

  private renderItems(items: ToolbarActionItem[]): void {
    this.buttons.forEach((b) => b.remove());
    this.itemsWrap.querySelectorAll(".lg-toolbar-divider").forEach((d) => d.remove());
    this.buttons = [];

    items.forEach((item) => {
      if (item.dividerBefore) {
        const div = document.createElement("span");
        div.className = "lg-toolbar-divider";
        div.setAttribute("aria-hidden", "true");
        div.style.cssText =
          "width:1px;height:18px;margin:0 4px;background:rgba(255,255,255,0.18);flex-shrink:0;";
        this.itemsWrap.appendChild(div);
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lg-toolbar-btn";
      btn.dataset.actionId = item.id;
      btn.dataset.hasIcon = item.iconClass ? "true" : "false";
      btn.disabled = Boolean(item.disabled);
      btn.setAttribute("aria-label", item.label);
      btn.title = item.label;
      btn.style.cssText = [
        "position:relative",
        "z-index:2",
        "display:inline-flex",
        "align-items:center",
        "justify-content:center",
        "gap:7px",
        "border:0",
        "background:transparent",
        "color:rgba(248,250,252,0.88)",
        "font:600 12px/1 'Inter',system-ui,sans-serif",
        "padding:9px 14px",
        "border-radius:9999px",
        "cursor:pointer",
        "white-space:nowrap",
        "flex-shrink:0",
        "transition:color 150ms ease,opacity 150ms ease",
      ].join(";");
      if (item.disabled) {
        btn.style.opacity = "0.42";
        btn.style.cursor = "not-allowed";
      }

      if (item.iconClass) {
        const ic = document.createElement("i");
        ic.className = item.iconClass;
        ic.setAttribute("aria-hidden", "true");
        btn.appendChild(ic);
      }
      const lbl = document.createElement("span");
      lbl.className = "lg-toolbar-label";
      lbl.textContent = item.label;
      btn.appendChild(lbl);

      btn.addEventListener("pointerenter", () => {
        if (!btn.disabled) this.targetHighlight(btn, 0.92);
      });
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        this.setActive(item.id);
        this.options.onAction?.(item.id, item);
      });

      this.itemsWrap.appendChild(btn);
      this.buttons.push(btn);
    });

    this.naturalExpandedWidth = 0;
    this.syncActiveState();
    requestAnimationFrame(() => {
      const activeBtn = this.buttons.find((b) => b.dataset.actionId === this.activeId);
      if (activeBtn) this.targetHighlight(activeBtn, 0.72, true);
    });
  }

  private targetHighlight(btn: HTMLButtonElement, alpha: number, instant = false): void {
    const x = btn.offsetLeft;
    const w = btn.offsetWidth || 40;
    if (instant) {
      this.highlightX.setValue(x);
      this.highlightW.setValue(w);
      this.highlightA.setValue(alpha);
      this.highlightEl.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
      this.highlightEl.style.width = `${w.toFixed(1)}px`;
      this.highlightEl.style.opacity = alpha.toFixed(3);
      return;
    }
    this.highlightX.setTarget(x);
    this.highlightW.setTarget(w);
    this.highlightA.setTarget(alpha);
    this.kick();
  }

  private syncActiveState(): void {
    this.buttons.forEach((btn) => {
      const isActive = btn.dataset.actionId === this.activeId;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
      btn.style.color = isActive ? "#ffffff" : "rgba(226,232,240,0.82)";
    });
  }

  private kick(): void {
    if (this.rafId !== null || this.destroyed) return;
    this.lastTs = performance.now();
    const tick = (ts: number) => {
      if (this.destroyed) {
        this.rafId = null;
        return;
      }
      const dt = Math.min((ts - this.lastTs) / 1000, 0.032);
      this.lastTs = ts;
      const x = this.highlightX.update(dt);
      const w = this.highlightW.update(dt);
      const a = this.highlightA.update(dt);
      this.highlightEl.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
      this.highlightEl.style.width = `${Math.max(12, w).toFixed(1)}px`;
      this.highlightEl.style.opacity = Math.max(0, Math.min(1, a)).toFixed(3);

      if (
        !this.highlightX.isSettled() ||
        !this.highlightW.isSettled() ||
        !this.highlightA.isSettled()
      ) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  setActive(id: string): void {
    this.activeId = id;
    this.syncActiveState();
    const activeBtn = this.buttons.find((b) => b.dataset.actionId === id);
    if (activeBtn) this.targetHighlight(activeBtn, 0.78);
  }

  getActive(): string {
    return this.activeId;
  }

  getSurface(): LiquidGlassSurface {
    return this.surface;
  }

  updateOptions(next: Partial<ToolbarOptions>): void {
    if (this.destroyed) return;
    const prevCompact = this.options.compact;
    this.options = {
      ...this.options,
      ...next,
      backdrop: next.backdrop
        ? { ...this.options.backdrop, ...next.backdrop }
        : this.options.backdrop,
    };
    if (next.accentColor) {
      this.highlightEl.style.background = `color-mix(in srgb, ${next.accentColor} 38%, rgba(255,255,255,0.16))`;
    }
    if (next.items) {
      this.renderItems(this.options.items);
      this.updateResponsiveLayout(true);
    } else if (next.compact !== undefined && next.compact !== prevCompact) {
      this.autoCompact = false;
      this.applyCompactAttribute();
      if (!next.compact) {
        this.updateResponsiveLayout(true);
      }
    }
    if (next.activeId !== undefined) {
      this.setActive(next.activeId);
    }
    this.applyOpticalVars();
    this.surface.updateOptions({
      refractiveIndex: this.options.refractiveIndex,
      glassThickness: this.options.glassThickness,
      bezelWidth: this.options.bezelWidth,
      refractionScale: this.options.refractionScale,
      specularAlpha: this.options.specularAlpha,
      aberration: this.options.aberration,
      hoverGlow: this.options.hoverGlow,
      caustics: this.options.caustics,
      backdrop: this.options.backdrop,
    });
  }

  destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.surface.destroy();
    this.el.remove();
  }
}
