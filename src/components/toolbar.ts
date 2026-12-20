/**
 * LiquidGlassToolbar — Floating refractive glass action toolbar with spring-tracked
 * magnetic hover highlight, active selection state, dividers, and keyboard navigation.
 */

import type { ToolbarActionItem, ToolbarOptions } from "../types/Types.ts";
import { resolveToolbarPlacement, stepToolbarFocusIndex } from "../core/ChromeUtils.ts";
import { Spring } from "../core/Spring.ts";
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
  private highlightX = new Spring(0, 420, 28);
  private highlightW = new Spring(40, 420, 28);
  private highlightA = new Spring(0, 320, 24);
  private rafId: number | null = null;
  private lastTs = 0;
  private destroyed = false;

  constructor(container: HTMLElement, options: ToolbarOptions) {
    this.container = container;
    this.options = {
      compact: false,
      position: "floating",
      accentColor: "#818cf8",
      refractiveIndex: 1.56,
      glassThickness: 78,
      bezelWidth: 18,
      refractionScale: 1.25,
      specularAlpha: 0.62,
      aberration: 0.35,
      maxTilt: 2,
      magneticPull: 3,
      caustics: 0.55,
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
      "border-radius:9999px",
      this.options.compact ? "padding:4px 6px;" : "padding:6px 8px;",
      "background:rgba(15,23,42,0.28)",
      "border:1px solid rgba(255,255,255,0.2)",
      "box-shadow:0 16px 40px rgba(0,0,0,0.34),inset 0 1px 0 rgba(255,255,255,0.28)",
      "overflow:hidden",
      "user-select:none",
    ].join(";");

    const wrap = document.createElement("div");
    wrap.className = "lg-toolbar-items";
    wrap.style.cssText = [
      "position:relative",
      "z-index:4",
      "display:inline-flex",
      "align-items:center",
      "gap:4px",
    ].join(";");
    this.itemsWrap = wrap;

    const hl = document.createElement("div");
    hl.className = "lg-toolbar-highlight";
    hl.setAttribute("aria-hidden", "true");
    hl.style.cssText = [
      "position:absolute",
      "top:0",
      "bottom:0",
      "left:0",
      "border-radius:9999px",
      "pointer-events:none",
      "opacity:0",
      `background:color-mix(in srgb, ${this.options.accentColor} 32%, rgba(255,255,255,0.16))`,
      "border:1px solid rgba(255,255,255,0.24)",
      "box-shadow:inset 0 1px 0 rgba(255,255,255,0.34)",
      "will-change:transform,width,opacity",
    ].join(";");
    wrap.appendChild(hl);
    this.highlightEl = hl;

    bar.appendChild(wrap);
    this.el = bar;
    this.container.appendChild(bar);

    this.renderItems(this.options.items);

    wrap.addEventListener("pointerleave", () => {
      const activeBtn = this.buttons.find((b) => b.dataset.actionId === this.activeId);
      if (activeBtn) {
        this.targetHighlight(activeBtn, 0.72);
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
      this.targetHighlight(enabled[nextIdx], 0.9);
    });

    this.surface = new LiquidGlassSurface(bar, {
      shape: "pill",
      refractiveIndex: this.options.refractiveIndex,
      glassThickness: this.options.glassThickness,
      bezelWidth: this.options.bezelWidth,
      refractionScale: this.options.refractionScale,
      specularAlpha: this.options.specularAlpha,
      aberration: this.options.aberration,
      maxTilt: this.options.maxTilt ?? 2,
      magneticPull: this.options.magneticPull ?? 3,
      caustics: this.options.caustics ?? 0.55,
      backdrop: {
        blur: this.options.backdrop?.blur ?? 10,
        saturation: this.options.backdrop?.saturation ?? 1.55,
        brightness: this.options.backdrop?.brightness ?? 1.0,
        grain: this.options.backdrop?.grain ?? 0,
      },
    });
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
      btn.disabled = Boolean(item.disabled);
      btn.setAttribute("aria-label", item.label);
      btn.style.cssText = [
        "position:relative",
        "z-index:2",
        "display:inline-flex",
        "align-items:center",
        "gap:7px",
        "border:0",
        "background:transparent",
        "color:rgba(248,250,252,0.88)",
        "font:600 12px/1 'Inter',system-ui,sans-serif",
        this.options.compact ? "padding:7px 10px;" : "padding:9px 14px;",
        "border-radius:9999px",
        "cursor:pointer",
        "white-space:nowrap",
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
      if (!this.options.compact || !item.iconClass) {
        const lbl = document.createElement("span");
        lbl.textContent = item.label;
        btn.appendChild(lbl);
      }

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
    this.options = { ...this.options, ...next };
    if (next.accentColor) {
      this.highlightEl.style.background = `color-mix(in srgb, ${next.accentColor} 32%, rgba(255,255,255,0.16))`;
    }
    if (next.compact !== undefined && next.compact !== prevCompact) {
      this.el.style.padding = next.compact ? "4px 6px" : "6px 8px";
      this.renderItems(this.options.items);
    } else if (next.items) {
      this.renderItems(next.items);
    }
    if (next.activeId !== undefined) {
      this.setActive(next.activeId);
    }
    this.surface.updateOptions({
      refractiveIndex: this.options.refractiveIndex,
      glassThickness: this.options.glassThickness,
      bezelWidth: this.options.bezelWidth,
      refractionScale: this.options.refractionScale,
      specularAlpha: this.options.specularAlpha,
      aberration: this.options.aberration,
      caustics: this.options.caustics,
    });
  }

  destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.surface.destroy();
    this.el.remove();
  }
}
