/**
 * LiquidGlassNavbar — Sticky scroll-reactive glass navigation bar.
 * Smoothly tightens height, blur, tint opacity, specular rim, and elevation
 * as the user scrolls, while preserving live SVG Snell refraction.
 */

import type { NavbarLinkItem, NavbarOptions } from "../types/Types.ts";
import { computeNavbarScrollState } from "../core/ChromeUtils.ts";
import { LiquidGlassSurface } from "./surface.ts";

const DEFAULT_LINKS: NavbarLinkItem[] = [
  { id: "overview", label: "Overview" },
  { id: "optics", label: "Optics" },
  { id: "recipes", label: "Recipes" },
  { id: "docs", label: "Docs" },
];

export class LiquidGlassNavbar {
  readonly container: HTMLElement;
  readonly el: HTMLElement;
  private readonly surface: LiquidGlassSurface;
  private readonly brandEl: HTMLButtonElement;
  private readonly navEl: HTMLElement;
  private readonly ctaBtn: HTMLButtonElement | null;
  private options: NavbarOptions;
  private activeId: string;
  private scrollTarget: HTMLElement | Window | null = null;
  private rafId: number | null = null;
  private linkButtons = new Map<string, HTMLButtonElement>();
  private readonly onScrollBound: () => void;
  private destroyed = false;

  constructor(container: HTMLElement, options: NavbarOptions = {}) {
    this.container = container;
    this.options = {
      brand: "Liquid Glass",
      links: DEFAULT_LINKS,
      ctaLabel: "Try Studio",
      collapseDistance: 140,
      baseHeight: 68,
      compactHeight: 52,
      scrolledBlur: 14,
      scrolledTintAlpha: 0.34,
      sticky: true,
      refractiveIndex: 1.54,
      glassThickness: 72,
      bezelWidth: 18,
      refractionScale: 1.15,
      specularAlpha: 0.56,
      aberration: 0.3,
      maxTilt: 0,
      magneticPull: 0,
      caustics: 0.45,
      ...options,
    };

    const links = this.options.links ?? DEFAULT_LINKS;
    this.activeId = this.options.activeLinkId ?? links[0]?.id ?? "";

    const nav = document.createElement("header");
    nav.className = "lg-navbar";
    nav.setAttribute("data-lg-navbar", "");
    nav.style.cssText = [
      this.options.sticky !== false ? "position:sticky;top:12px;" : "position:relative;",
      "z-index:20",
      "display:flex",
      "align-items:center",
      "justify-content:space-between",
      "gap:20px",
      "width:100%",
      `height:${this.options.baseHeight}px`,
      "padding:0 20px",
      "border-radius:9999px",
      "box-sizing:border-box",
      "background:rgba(15,23,42,0.08)",
      "border:1px solid rgba(255,255,255,0.14)",
      "color:#f8fafc",
      "overflow:hidden",
      "transition:height 140ms ease,box-shadow 180ms ease,border-color 180ms ease,background-color 180ms ease",
    ].join(";");

    const brand = document.createElement("button");
    brand.type = "button";
    brand.className = "lg-navbar-brand";
    brand.textContent = this.options.brand ?? "Liquid Glass";
    brand.style.cssText = [
      "position:relative",
      "z-index:4",
      "border:0",
      "background:transparent",
      "color:inherit",
      "font:700 14px/1 'Inter',system-ui,sans-serif",
      "letter-spacing:-0.02em",
      "white-space:nowrap",
      "flex-shrink:0",
      "cursor:pointer",
      "padding:4px 0",
    ].join(";");
    brand.addEventListener("click", () => {
      if (links[0]) {
        this.setActive(links[0].id);
        this.options.onNavigate?.(links[0].id);
      }
    });
    this.brandEl = brand;

    const linksWrap = document.createElement("nav");
    linksWrap.className = "lg-navbar-links";
    linksWrap.setAttribute("aria-label", "Primary navigation");
    linksWrap.style.cssText = [
      "position:relative",
      "z-index:4",
      "display:flex",
      "align-items:center",
      "gap:18px",
      "min-width:0",
    ].join(";");
    this.navEl = linksWrap;

    nav.appendChild(brand);
    nav.appendChild(linksWrap);

    if (this.options.ctaLabel) {
      const cta = document.createElement("button");
      cta.type = "button";
      cta.className = "lg-navbar-cta";
      cta.textContent = this.options.ctaLabel;
      cta.style.cssText = [
        "position:relative",
        "z-index:4",
        "border:1px solid rgba(255,255,255,0.28)",
        "background:rgba(255,255,255,0.14)",
        "color:#f8fafc",
        "font:600 12px/1 'Inter',system-ui,sans-serif",
        "padding:8px 14px",
        "border-radius:9999px",
        "white-space:nowrap",
        "flex-shrink:0",
        "cursor:pointer",
        "transition:background-color 160ms ease,transform 160ms ease",
      ].join(";");
      cta.addEventListener("click", () => this.options.onCtaClick?.());
      nav.appendChild(cta);
      this.ctaBtn = cta;
    } else {
      this.ctaBtn = null;
    }

    this.renderLinks(links);
    this.el = nav;
    this.container.appendChild(nav);

    this.surface = new LiquidGlassSurface(nav, {
      shape: "pill",
      refractiveIndex: this.options.refractiveIndex,
      glassThickness: this.options.glassThickness,
      bezelWidth: this.options.bezelWidth,
      refractionScale: this.options.refractionScale,
      specularAlpha: this.options.specularAlpha,
      aberration: this.options.aberration,
      maxTilt: this.options.maxTilt ?? 0,
      magneticPull: this.options.magneticPull ?? 0,
      caustics: this.options.caustics ?? 0.45,
      backdrop: {
        blur: this.options.backdrop?.blur ?? 4,
        saturation: this.options.backdrop?.saturation ?? 1.5,
        brightness: this.options.backdrop?.brightness ?? 0.98,
        grain: this.options.backdrop?.grain ?? 0,
      },
    });

    this.onScrollBound = () => {
      if (this.destroyed || this.rafId !== null) return;
      this.rafId = requestAnimationFrame(() => {
        this.rafId = null;
        this.applyScrollState();
      });
    };

    this.attachScrollListener(this.options.scrollTarget ?? (typeof window !== "undefined" ? window : null));
    this.applyScrollState();
  }

  private renderLinks(links: NavbarLinkItem[]): void {
    this.navEl.innerHTML = "";
    this.linkButtons.clear();
    links.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lg-navbar-link";
      btn.dataset.navId = item.id;
      btn.textContent = item.label;
      btn.style.cssText = [
        "border:0",
        "background:transparent",
        "font:500 12.5px/1 'Inter',system-ui,sans-serif",
        "padding:6px 2px",
        "cursor:pointer",
        "white-space:nowrap",
        "flex-shrink:0",
        "transition:color 160ms ease,opacity 160ms ease",
      ].join(";");
      btn.addEventListener("click", () => {
        this.setActive(item.id);
        this.options.onNavigate?.(item.id);
      });
      this.navEl.appendChild(btn);
      this.linkButtons.set(item.id, btn);
    });
    this.syncActiveStyles();
  }

  private syncActiveStyles(): void {
    this.linkButtons.forEach((btn, id) => {
      const active = id === this.activeId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-current", active ? "page" : "false");
      btn.style.color = active ? "#ffffff" : "rgba(226,232,240,0.72)";
      btn.style.textDecoration = active ? "underline" : "none";
      btn.style.textUnderlineOffset = "6px";
    });
  }

  private attachScrollListener(target: HTMLElement | Window | null): void {
    if (this.scrollTarget) {
      this.scrollTarget.removeEventListener("scroll", this.onScrollBound);
    }
    this.scrollTarget = target;
    if (target) {
      target.addEventListener("scroll", this.onScrollBound, { passive: true });
    }
  }

  private readScrollY(): number {
    if (!this.scrollTarget) return 0;
    if (typeof Window !== "undefined" && this.scrollTarget instanceof Window) {
      return this.scrollTarget.scrollY || 0;
    }
    return (this.scrollTarget as HTMLElement).scrollTop || 0;
  }

  /** Recompute optical tightening and height from current scroll offset. */
  applyScrollState(explicitScrollY?: number): void {
    if (this.destroyed) return;
    const scrollY = explicitScrollY ?? this.readScrollY();
    const st = computeNavbarScrollState({
      scrollY,
      collapseDistance: this.options.collapseDistance,
      baseHeight: this.options.baseHeight,
      compactHeight: this.options.compactHeight,
      baseBlur: this.options.backdrop?.blur ?? 4,
      scrolledBlur: this.options.scrolledBlur ?? 14,
      baseTintAlpha: 0.08,
      scrolledTintAlpha: this.options.scrolledTintAlpha ?? 0.34,
      baseSpecularAlpha: Math.min(0.65, this.options.specularAlpha ?? 0.56),
      scrolledSpecularAlpha: Math.min(1, (this.options.specularAlpha ?? 0.56) + 0.28),
    });

    this.el.style.height = `${st.heightPx}px`;
    this.el.style.background = `rgba(12, 18, 32, ${st.tintAlpha})`;
    this.el.style.borderColor = `rgba(255, 255, 255, ${st.borderAlpha})`;
    this.el.style.boxShadow = `0 12px ${st.shadowBlurPx}px rgba(0, 0, 0, ${st.shadowAlpha}), inset 0 1px 0 rgba(255, 255, 255, ${(0.22 + st.progress * 0.24).toFixed(3)})`;
    this.el.style.setProperty("--lg-blur", String(st.blur));
    this.el.style.setProperty("--lg-specular-alpha", String(st.specularAlpha));
    this.el.setAttribute("data-lg-scrolled", st.isScrolled ? "true" : "false");
    this.el.setAttribute("data-lg-scroll-progress", st.progress.toFixed(2));
    this.surface.refreshLiveVars();
  }

  setActive(id: string): void {
    this.activeId = id;
    this.syncActiveStyles();
  }

  getActive(): string {
    return this.activeId;
  }

  getSurface(): LiquidGlassSurface {
    return this.surface;
  }

  updateOptions(next: Partial<NavbarOptions>): void {
    if (this.destroyed) return;
    this.options = { ...this.options, ...next };
    if (next.brand !== undefined) this.brandEl.textContent = next.brand;
    if (next.ctaLabel !== undefined && this.ctaBtn) this.ctaBtn.textContent = next.ctaLabel;
    if (next.links) this.renderLinks(next.links);
    if (next.activeLinkId !== undefined) this.setActive(next.activeLinkId);
    if (next.scrollTarget !== undefined) this.attachScrollListener(next.scrollTarget);
    this.surface.updateOptions({
      refractiveIndex: this.options.refractiveIndex,
      glassThickness: this.options.glassThickness,
      bezelWidth: this.options.bezelWidth,
      refractionScale: this.options.refractionScale,
      specularAlpha: this.options.specularAlpha,
      aberration: this.options.aberration,
      caustics: this.options.caustics,
    });
    this.applyScrollState();
  }

  destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.attachScrollListener(null);
    this.surface.destroy();
    this.el.remove();
  }
}
