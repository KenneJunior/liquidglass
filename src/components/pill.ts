/**
 * LiquidGlassPill — Capsule / stadium glass primitive.
 *
 * Uses exact capsule spine SDF refraction with C¹-continuous normals between
 * the semicircular end-caps and straight waist, capsule dome curvature (default 2.5),
 * and aspect-aware tilt balancing across wide horizontal or vertical pills.
 */

import type { GlassShape, PillOptions } from "../types/Types.ts";
import { LiquidGlassSurface } from "./surface.ts";

export class LiquidGlassPill extends LiquidGlassSurface {
  constructor(el: HTMLElement, options: PillOptions = {}) {
    super(el, { ...options, shape: "pill" });
  }

  protected override getShapeType(): GlassShape {
    return "pill";
  }

  protected override getDefaultDomeCurvature(): number {
    return 2.5;
  }

  protected override configureElement(): void {
    this.el.style.borderRadius = "9999px";
  }

  protected override normalizeAim(nx: number, ny: number): [number, number] {
    const pillOpts = this.jsOptions as PillOptions;
    if (pillOpts.axisTiltBalance === false) {
      return [nx, ny];
    }

    const rect = this.el.getBoundingClientRect();
    const w = this.el.offsetWidth || rect.width;
    const h = this.el.offsetHeight || rect.height;
    if (w <= 0 || h <= 0) {
      return [nx, ny];
    }

    const major = Math.max(w, h);
    const minor = Math.min(w, h);
    const balance = Math.max(0.45, Math.min(1, Math.pow(minor / major, 0.45)));

    if (w > h) {
      return [nx * balance, ny];
    }
    if (h > w) {
      return [nx, ny * balance];
    }
    return [nx, ny];
  }
}
