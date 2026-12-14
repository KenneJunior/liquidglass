/**
 * LiquidGlassCircle — Circular / spherical dome lens glass primitive.
 *
 * Uses exact radial SDF refraction, spherical dome curvature (default 2.2),
 * and isotropic unit-disk aim normalization so pointer tilt and specular
 * highlights stay smooth and uniform around the circular rim.
 */

import type { CircleOptions, GlassShape } from "../types/Types.ts";
import { LiquidGlassSurface } from "./surface.ts";

export class LiquidGlassCircle extends LiquidGlassSurface {
  constructor(el: HTMLElement, options: CircleOptions = {}) {
    super(el, { ...options, shape: "circle" });
  }

  protected override getShapeType(): GlassShape {
    return "circle";
  }

  protected override getDefaultDomeCurvature(): number {
    return 2.2;
  }

  protected override configureElement(): void {
    const circleOpts = this.jsOptions as CircleOptions;
    if (typeof circleOpts.diameter === "number" && circleOpts.diameter > 0) {
      const size = `${circleOpts.diameter}px`;
      this.el.style.width = size;
      this.el.style.height = size;
    }
    this.el.style.borderRadius = "50%";
  }

  protected override normalizeAim(nx: number, ny: number): [number, number] {
    const len = Math.hypot(nx, ny);
    if (len > 1) {
      return [nx / len, ny / len];
    }
    return [nx, ny];
  }
}
