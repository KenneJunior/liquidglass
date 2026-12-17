/**
 * LiquidGlassCard — Architectural rounded-rectangle / continuous-squircle glass primitive.
 *
 * Uses continuous-curvature superellipse corners (`cornerSmoothing`, default 2.8),
 * crisp flat-center architectural bevel curvature (default 4.0), and subtle corner
 * specular catch-lights.
 */

import type { CardOptions, GlassShape } from "../types/Types.ts";
import { LiquidGlassSurface } from "./surface.ts";

export class LiquidGlassCard extends LiquidGlassSurface {
  constructor(el: HTMLElement, options: CardOptions = {}) {
    super(el, { ...options, shape: "card" });
  }

  protected override getShapeType(): GlassShape {
    return "card";
  }

  protected override getDefaultDomeCurvature(): number {
    return 4.0;
  }

  protected override getDefaultCornerSmoothing(): number {
    return 2.8;
  }

  protected override configureElement(): void {
    const cardOpts = this.jsOptions as CardOptions;
    if (typeof cardOpts.borderRadius === "number") {
      this.el.style.borderRadius = `${Math.max(0, cardOpts.borderRadius)}px`;
    }
  }

  protected override computeTransform(
    tx: number,
    ty: number,
    rx: number,
    ry: number,
    scale = 1
  ): string {
    return `perspective(1000px) translate3d(${tx.toFixed(2)}px, ${ty.toFixed(
      2
    )}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(
      2
    )}deg) scale(${scale.toFixed(4)})`;
  }
}
