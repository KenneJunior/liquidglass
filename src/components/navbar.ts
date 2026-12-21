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

let _navbarSeq = 0;

export class LiquidGlassNavbar {
  readonly container: HTMLElement;
  readonly el: HTMLElement;
  private readonly rootEl: HTMLDivElement;
  private readonly surface: LiquidGlassSurface;
  private readonly brandEl: HTMLButtonElement;
  private readonly brandLabelEl: HTMLSpanElement;
  private readonly navEl: HTMLElement;
  private readonly actionsEl: HTMLDivElement;
  private readonly ctaBtn: HTMLButtonElement | null;
  private readonly menuBtn: HTMLButtonElement;
  private readonly drawerEl: HTMLDivElement;
  private readonly drawerId: string;
  private options: NavbarOptions;
  private activeId: string;
  private scrollTarget: HTMLElement | Window | null = null;
  private rafId: number | null = null;
  private linkButtons = new Map<string, HTMLButtonElement>();
  private drawerButtons = new Map<string, HTMLButtonElement>();
  private readonly onScrollBound: () => void;
  private readonly onDocumentClickBound: (e: MouseEvent) => void;
  private readonly onDocumentKeyDownBound: (e: KeyboardEvent) => void;
  private resizeObserver: ResizeObserver | null = null;
  private menuOpen = false;
  private isCompact = false;
  private naturalExpandedWidth = 0;
  private destroyed = false;

  constructor(container: HTMLElement, options: NavbarOptions = {}) {
    this.container = container;
    this.options = {
      brand: "Liquid Glass",
      links: DEFAULT_LINKS,
      ctaLabel: "Try Studio",
      collapseDistance: 140,
      baseHeight: 62,
      compactHeight: 48,
      scrolledBlur: 18,
      scrolledTintAlpha: 0.44,
      sticky: true,
      refractiveIndex: 1.5,
      glassThickness: 58,
      bezelWidth: 15,
      refractionScale: 0.85,
      specularAlpha: 0.36,
      aberration: 0.12,
      maxTilt: 0,
      magneticPull: 0,
      hoverGlow: 0.18,
      caustics: 0.22,
      backdrop: {
        blur: 10,
        saturation: 1.55,
        brightness: 1.0,
        grain: 0,
      },
      ...options,
    };

    const links = this.options.links ?? DEFAULT_LINKS;
    this.activeId = this.options.activeLinkId ?? links[0]?.id ?? "";

    _navbarSeq += 1;
    this.drawerId = `lg-navbar-drawer-${_navbarSeq}`;

    const root = document.createElement("div");
    root.className = "lg-navbar-root";
    root.style.cssText = [
      this.options.sticky !== false ? "position:sticky;top:12px;" : "position:relative;",
      "z-index:25",
      "width:100%",
    ].join(";");
    this.rootEl = root;

    const nav = document.createElement("header");
    nav.className = "lg-navbar";
    nav.setAttribute("data-lg-navbar", "");
    nav.style.cssText = [
      "position:relative",
      "z-index:2",
      "display:flex",
      "align-items:center",
      "justify-content:space-between",
      "gap:16px",
      "width:100%",
      `height:${this.options.baseHeight}px`,
      "padding:0 12px 0 18px",
      "border-radius:9999px",
      "box-sizing:border-box",
      "background:rgba(12,18,32,0.22)",
      "border:1px solid rgba(255,255,255,0.18)",
      "color:#f8fafc",
      "overflow:hidden",
      "transition:height 160ms cubic-bezier(0.22,1,0.36,1),box-shadow 200ms ease,border-color 200ms ease,background-color 200ms ease",
    ].join(";");

    const brand = document.createElement("button");
    brand.type = "button";
    brand.className = "lg-navbar-brand";
    brand.style.cssText = [
      "position:relative",
      "z-index:5",
      "display:inline-flex",
      "align-items:center",
      "gap:9px",
      "border:0",
      "background:transparent",
      "color:#ffffff",
      "font:650 13.5px/1 'Inter',system-ui,sans-serif",
      "letter-spacing:-0.02em",
      "white-space:nowrap",
      "flex-shrink:0",
      "cursor:pointer",
      "padding:6px 4px",
      "text-shadow:0 1px 2px rgba(0,0,0,0.28)",
    ].join(";");

    const svgNS = "http://www.w3.org/2000/svg";
    const mark = document.createElementNS(svgNS, "svg");
    mark.setAttribute("viewBox", "0 0 18 18");
    mark.setAttribute("width", "18");
    mark.setAttribute("height", "18");
    mark.setAttribute("fill", "none");
    mark.setAttribute("aria-hidden", "true");
    mark.style.flexShrink = "0";
    const ring = document.createElementNS(svgNS, "circle");
    ring.setAttribute("cx", "9");
    ring.setAttribute("cy", "9");
    ring.setAttribute("r", "7");
    ring.setAttribute("stroke", "rgba(199,210,254,0.95)");
    ring.setAttribute("stroke-width", "1.6");
    const lens = document.createElementNS(svgNS, "path");
    lens.setAttribute("d", "M4.8 9 Q9 4.2 13.2 9 Q9 13.8 4.8 9Z");
    lens.setAttribute("fill", "rgba(165,180,252,0.42)");
    mark.appendChild(ring);
    mark.appendChild(lens);

    const label = document.createElement("span");
    label.textContent = this.options.brand ?? "Liquid Glass";
    brand.appendChild(mark);
    brand.appendChild(label);
    brand.addEventListener("click", () => {
      if (links[0]) {
        this.setActive(links[0].id);
        this.options.onNavigate?.(links[0].id);
      }
    });
    this.brandEl = brand;
    this.brandLabelEl = label;

    const linksWrap = document.createElement("nav");
    linksWrap.className = "lg-navbar-links";
    linksWrap.setAttribute("aria-label", "Primary navigation");
    linksWrap.style.cssText = [
      "position:relative",
      "z-index:5",
      "display:flex",
      "align-items:center",
      "gap:4px",
      "min-width:0",
      "padding:3px",
      "border-radius:9999px",
      "background:rgba(255,255,255,0.05)",
      "border:1px solid rgba(255,255,255,0.08)",
    ].join(";");
    this.navEl = linksWrap;

    nav.appendChild(brand);
    nav.appendChild(linksWrap);

    const actions = document.createElement("div");
    actions.className = "lg-navbar-actions";
    this.actionsEl = actions;

    if (this.options.ctaLabel) {
      const cta = document.createElement("button");
      cta.type = "button";
      cta.className = "lg-navbar-cta";
      cta.textContent = this.options.ctaLabel;
      cta.style.cssText = [
        "position:relative",
        "z-index:5",
        "border:1px solid rgba(255,255,255,0.34)",
        "background:linear-gradient(180deg, rgba(255,255,255,0.24) 0%, rgba(255,255,255,0.12) 100%)",
        "box-shadow:inset 0 1px 0 rgba(255,255,255,0.38),0 2px 8px rgba(0,0,0,0.22)",
        "color:#ffffff",
        "font:600 12px/1 'Inter',system-ui,sans-serif",
        "padding:8.5px 15px",
        "border-radius:9999px",
        "white-space:nowrap",
        "flex-shrink:0",
        "cursor:pointer",
        "transition:background 160ms ease,border-color 160ms ease,transform 160ms ease",
      ].join(";");
      cta.addEventListener("pointerenter", () => {
        cta.style.background =
          "linear-gradient(180deg, rgba(255,255,255,0.32) 0%, rgba(255,255,255,0.18) 100%)";
        cta.style.borderColor = "rgba(255,255,255,0.48)";
      });
      cta.addEventListener("pointerleave", () => {
        cta.style.background =
          "linear-gradient(180deg, rgba(255,255,255,0.24) 0%, rgba(255,255,255,0.12) 100%)";
        cta.style.borderColor = "rgba(255,255,255,0.34)";
      });
      cta.addEventListener("click", () => {
        this.setMenuOpen(false);
        this.options.onCtaClick?.();
      });
      actions.appendChild(cta);
      this.ctaBtn = cta;
    } else {
      this.ctaBtn = null;
    }

    const menuBtn = document.createElement("button");
    menuBtn.type = "button";
    menuBtn.className = "lg-navbar-menu-btn";
    menuBtn.setAttribute("aria-label", "Toggle navigation menu");
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.setAttribute("aria-controls", this.drawerId);
    menuBtn.innerHTML = this.renderMenuIcon(false);
    menuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.setMenuOpen(!this.menuOpen);
    });
    actions.appendChild(menuBtn);
    this.menuBtn = menuBtn;

    nav.appendChild(actions);

    const drawer = document.createElement("div");
    drawer.id = this.drawerId;
    drawer.className = "lg-navbar-drawer";
    drawer.setAttribute("role", "menu");
    drawer.setAttribute("aria-label", "Mobile navigation");
    drawer.hidden = true;
    this.drawerEl = drawer;

    this.el = nav;
    this.applyOpticalVars();
    root.appendChild(nav);
    root.appendChild(drawer);
    this.container.appendChild(root);

    this.renderLinks(links);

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
      hoverGlow: this.options.hoverGlow ?? 0.18,
      caustics: this.options.caustics ?? 0.22,
      backdrop: {
        blur: this.options.backdrop?.blur ?? 10,
        saturation: this.options.backdrop?.saturation ?? 1.55,
        brightness: this.options.backdrop?.brightness ?? 1.0,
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

    this.onDocumentClickBound = (e: MouseEvent) => {
      if (!this.menuOpen || this.destroyed) return;
      const target = e.target as Node | null;
      if (target && !this.rootEl.contains(target)) {
        this.setMenuOpen(false);
      }
    };

    this.onDocumentKeyDownBound = (e: KeyboardEvent) => {
      if (e.key === "Escape" && this.menuOpen && !this.destroyed) {
        this.setMenuOpen(false);
        this.menuBtn.focus();
      }
    };

    document.addEventListener("click", this.onDocumentClickBound);
    document.addEventListener("keydown", this.onDocumentKeyDownBound);

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.destroyed) this.updateResponsiveLayout();
      });
      this.resizeObserver.observe(this.rootEl);
    }

    this.attachScrollListener(this.options.scrollTarget ?? (typeof window !== "undefined" ? window : null));
    this.applyScrollState();
    this.updateResponsiveLayout();
    requestAnimationFrame(() => {
      if (!this.destroyed) this.updateResponsiveLayout(true);
    });
  }

  private renderMenuIcon(open: boolean): string {
    if (open) {
      return '<svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4.5 4.5l9 9M13.5 4.5l-9 9"/></svg>';
    }
    return '<svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3.5 5.25h11M3.5 9h11M3.5 12.75h11"/></svg>';
  }

  private setMenuOpen(open: boolean): void {
    const next = Boolean(open && this.isCompact);
    if (next === this.menuOpen) return;
    this.menuOpen = next;
    this.menuBtn.setAttribute("aria-expanded", next ? "true" : "false");
    this.menuBtn.innerHTML = this.renderMenuIcon(next);
    this.drawerEl.hidden = !next;
    this.rootEl.setAttribute("data-lg-menu-open", next ? "true" : "false");
  }

  private measureExpandedWidth(): number {
    const wasCompact = this.isCompact;
    if (wasCompact) {
      this.rootEl.removeAttribute("data-lg-compact");
    }
    const brandW = this.brandEl.scrollWidth || 0;
    const linksW = this.navEl.scrollWidth || 0;
    const ctaW = this.ctaBtn ? this.ctaBtn.scrollWidth || 0 : 0;
    if (wasCompact) {
      this.rootEl.setAttribute("data-lg-compact", "true");
    }
    // Include padding (30px) + two flex gaps (32px) + safety cushion (16px)
    return brandW + linksW + ctaW + 78;
  }

  private updateResponsiveLayout(remeasure = false): void {
    if (this.destroyed) return;
    const width = this.rootEl.getBoundingClientRect().width || this.container.clientWidth || 0;
    if (width <= 0) return;
    if (remeasure || this.naturalExpandedWidth <= 0) {
      this.naturalExpandedWidth = this.measureExpandedWidth();
    }
    const compact = width <= 600 || (this.naturalExpandedWidth > 0 && width < this.naturalExpandedWidth);
    const xs = width <= 390;
    if (compact !== this.isCompact) {
      this.isCompact = compact;
      this.rootEl.setAttribute("data-lg-compact", compact ? "true" : "false");
      if (!compact) {
        this.setMenuOpen(false);
      }
      this.surface.refreshLiveVars();
    }
    this.rootEl.setAttribute("data-lg-xs", xs ? "true" : "false");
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

  private renderLinks(links: NavbarLinkItem[]): void {
    this.navEl.innerHTML = "";
    this.drawerEl.innerHTML = "";
    this.linkButtons.clear();
    this.drawerButtons.clear();
    links.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lg-navbar-link";
      btn.dataset.navId = item.id;
      btn.textContent = item.label;
      btn.style.cssText = [
        "border:1px solid transparent",
        "background:transparent",
        "font:500 12.5px/1 'Inter',system-ui,sans-serif",
        "padding:7px 13px",
        "border-radius:9999px",
        "cursor:pointer",
        "white-space:nowrap",
        "flex-shrink:0",
        "transition:color 160ms ease,background-color 160ms ease,border-color 160ms ease,box-shadow 160ms ease",
      ].join(";");
      btn.addEventListener("pointerenter", () => {
        if (item.id !== this.activeId) {
          btn.style.color = "#ffffff";
          btn.style.background = "rgba(255,255,255,0.08)";
        }
      });
      btn.addEventListener("pointerleave", () => {
        if (item.id !== this.activeId) {
          btn.style.color = "rgba(226,232,240,0.78)";
          btn.style.background = "transparent";
        }
      });
      btn.addEventListener("click", () => {
        this.setActive(item.id);
        this.options.onNavigate?.(item.id);
      });
      this.navEl.appendChild(btn);
      this.linkButtons.set(item.id, btn);

      const dBtn = document.createElement("button");
      dBtn.type = "button";
      dBtn.className = "lg-navbar-drawer-link";
      dBtn.setAttribute("role", "menuitem");
      dBtn.dataset.navId = item.id;
      dBtn.textContent = item.label;
      dBtn.addEventListener("click", () => {
        this.setActive(item.id);
        this.setMenuOpen(false);
        this.options.onNavigate?.(item.id);
      });
      this.drawerEl.appendChild(dBtn);
      this.drawerButtons.set(item.id, dBtn);
    });
    this.syncActiveStyles();
    this.naturalExpandedWidth = 0;
  }

  private syncActiveStyles(): void {
    this.linkButtons.forEach((btn, id) => {
      const active = id === this.activeId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-current", active ? "page" : "false");
      btn.style.color = active ? "#ffffff" : "rgba(226,232,240,0.78)";
      btn.style.fontWeight = active ? "600" : "500";
      btn.style.background = active ? "rgba(255,255,255,0.16)" : "transparent";
      btn.style.borderColor = active ? "rgba(255,255,255,0.22)" : "transparent";
      btn.style.boxShadow = active
        ? "inset 0 1px 0 rgba(255,255,255,0.28),0 2px 6px rgba(0,0,0,0.18)"
        : "none";
      btn.style.textDecoration = "none";
    });
    this.drawerButtons.forEach((btn, id) => {
      const active = id === this.activeId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-current", active ? "page" : "false");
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
      baseBlur: this.options.backdrop?.blur ?? 10,
      scrolledBlur: this.options.scrolledBlur ?? 18,
      baseTintAlpha: 0.2,
      scrolledTintAlpha: this.options.scrolledTintAlpha ?? 0.44,
      baseSpecularAlpha: Math.min(0.45, this.options.specularAlpha ?? 0.36),
      scrolledSpecularAlpha: Math.min(0.75, (this.options.specularAlpha ?? 0.36) + 0.18),
    });

    this.el.style.height = `${st.heightPx}px`;
    this.el.style.background = `rgba(10, 15, 28, ${st.tintAlpha})`;
    this.el.style.borderColor = `rgba(255, 255, 255, ${(0.18 + st.progress * 0.12).toFixed(3)})`;
    this.el.style.boxShadow = `0 ${Math.round(8 + st.progress * 10)}px ${st.shadowBlurPx}px rgba(0, 0, 0, ${(0.22 + st.progress * 0.22).toFixed(3)}), inset 0 1px 0 rgba(255, 255, 255, ${(0.26 + st.progress * 0.16).toFixed(3)})`;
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
    this.options = {
      ...this.options,
      ...next,
      backdrop: next.backdrop
        ? { ...this.options.backdrop, ...next.backdrop }
        : this.options.backdrop,
    };
    if (next.brand !== undefined) this.brandLabelEl.textContent = next.brand;
    if (next.ctaLabel !== undefined && this.ctaBtn) this.ctaBtn.textContent = next.ctaLabel;
    if (next.links) this.renderLinks(next.links);
    if (next.activeLinkId !== undefined) this.setActive(next.activeLinkId);
    if (next.scrollTarget !== undefined) this.attachScrollListener(next.scrollTarget);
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
    this.applyScrollState();
    if (next.brand !== undefined || next.ctaLabel !== undefined || next.links) {
      this.updateResponsiveLayout(true);
    }
  }

  destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    document.removeEventListener("click", this.onDocumentClickBound);
    document.removeEventListener("keydown", this.onDocumentKeyDownBound);
    this.attachScrollListener(null);
    this.surface.destroy();
    this.rootEl.remove();
  }
}
