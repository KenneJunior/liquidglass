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

  protected override getDefaultTiltStiffness(): number {
    return 150;
  }

  protected override getDefaultTiltDamping(): number {
    return 25;
  }

  protected override configureElement(): void {
    const cardOpts = this.jsOptions as CardOptions;
    if (typeof cardOpts.borderRadius === "number") {
      this.el.style.borderRadius = `${Math.max(0, cardOpts.borderRadius)}px`;
    }
  }

  protected override getPerspectivePx(): number {
    return 1000;
  }
}
