/**
 * Non-Chromium (Safari / Firefox / CSS) optical lens-rim fallback layer controller.
 *
 * Manages the dual-ring refraction stack:
 *   - `lens`     : crisp magnified outer perimeter rim ring
 *   - `meniscus` : intermediate inner meniscus ring bridging rim into frosted core
 *   - `prism`    : directional specular catch-light + chromatic edge gradient
 *   - `caustic`  : opposite-edge internal caustic bounce matching light vector
 *   - `bevel`    : crisp 1.5px directional hollow outer lip
 *   - `grain`    : optional frosted micro-grain texture
 */

import type { ResolvedSurfaceFilterOptions } from "../types/Types.ts";
import {
  computeFallbackLensStyle,
  detectBackdropEngine,
  resolveEffectiveBackdropEngine,
} from "../core/RefractionFallback.ts";
import { isEcoTierActive } from "../core/PerformanceUtils.ts";
import { getSharedGrainTextureUrl } from "../core/RuntimeScheduler.ts";

export interface FallbackLayerNodes {
  lens?: HTMLDivElement;
  meniscus?: HTMLDivElement;
  prism?: HTMLDivElement;
  caustic?: HTMLDivElement;
  bevel?: HTMLDivElement;
  grain?: HTMLDivElement;
}

export function resolveSurfaceFallbackTheme(el: HTMLElement): "dark" | "light" {
  const themed = el.closest(".lg-light, .lg-dark, [data-lg-theme]");
  if (themed) {
    if (
      themed.classList.contains("lg-light") ||
      themed.getAttribute("data-lg-theme") === "light"
    ) {
      return "light";
    }
    if (
      themed.classList.contains("lg-dark") ||
      themed.getAttribute("data-lg-theme") === "dark"
    ) {
      return "dark";
    }
    if (
      themed.getAttribute("data-lg-theme") === "auto" &&
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: light)").matches
    ) {
      return "light";
    }
  }
  return "dark";
}

export function removeSurfaceFallbackLayers(
  el: HTMLElement,
  layers: FallbackLayerNodes
): void {
  if (layers.lens) {
    layers.lens.remove();
    layers.lens = undefined;
  }
  if (layers.meniscus) {
    layers.meniscus.remove();
    layers.meniscus = undefined;
  }
  if (layers.prism) {
    layers.prism.remove();
    layers.prism = undefined;
  }
  if (layers.caustic) {
    layers.caustic.remove();
    layers.caustic = undefined;
  }
  if (layers.bevel) {
    layers.bevel.remove();
    layers.bevel = undefined;
  }
  if (layers.grain) {
    layers.grain.remove();
    layers.grain = undefined;
  }
  el.removeAttribute("data-lg-fallback-mode");
  el.removeAttribute("data-lg-fallback-engine");
  el.removeAttribute("data-lg-fallback-simulated");
}

export function ensureSurfaceFallbackLayers(
  el: HTMLElement,
  layers: FallbackLayerNodes
): void {
  if (!layers.lens || !layers.lens.isConnected) {
    const lens = document.createElement("div");
    lens.className = "lg-fallback-lens";
    lens.setAttribute("aria-hidden", "true");
    lens.style.cssText = [
      "position:absolute",
      "inset:-2px",
      "border-radius:inherit",
      "pointer-events:none",
      "z-index:0",
      "box-sizing:border-box",
      "border-style:solid",
      "border-color:transparent",
      "will-change:transform",
      "-webkit-mask:linear-gradient(#000 0 0) border-box,linear-gradient(#000 0 0) padding-box",
      "-webkit-mask-composite:xor",
      "mask:linear-gradient(#000 0 0) border-box,linear-gradient(#000 0 0) padding-box",
      "mask-composite:exclude",
    ].join(";");
    el.insertBefore(lens, el.firstChild);
    layers.lens = lens;
  }

  if (!layers.meniscus || !layers.meniscus.isConnected) {
    const meniscus = document.createElement("div");
    meniscus.className = "lg-fallback-meniscus";
    meniscus.setAttribute("aria-hidden", "true");
    meniscus.style.cssText = [
      "position:absolute",
      "inset:0",
      "border-radius:inherit",
      "pointer-events:none",
      "z-index:0",
      "box-sizing:border-box",
      "border-style:solid",
      "border-color:transparent",
      "will-change:transform",
      "-webkit-mask:linear-gradient(#000 0 0) border-box,linear-gradient(#000 0 0) padding-box",
      "-webkit-mask-composite:xor",
      "mask:linear-gradient(#000 0 0) border-box,linear-gradient(#000 0 0) padding-box",
      "mask-composite:exclude",
    ].join(";");
    el.insertBefore(meniscus, layers.lens.nextSibling);
    layers.meniscus = meniscus;
  }

  if (!layers.prism || !layers.prism.isConnected) {
    const prism = document.createElement("div");
    prism.className = "lg-fallback-prism";
    prism.setAttribute("aria-hidden", "true");
    prism.style.cssText = [
      "position:absolute",
      "inset:0",
      "border-radius:inherit",
      "pointer-events:none",
      "z-index:1",
      "mix-blend-mode:screen",
    ].join(";");
    el.insertBefore(prism, layers.meniscus.nextSibling);
    layers.prism = prism;
  }

  if (!layers.caustic || !layers.caustic.isConnected) {
    const caustic = document.createElement("div");
    caustic.className = "lg-fallback-caustic";
    caustic.setAttribute("aria-hidden", "true");
    caustic.style.cssText = [
      "position:absolute",
      "inset:0",
      "border-radius:inherit",
      "pointer-events:none",
      "z-index:1",
      "mix-blend-mode:screen",
    ].join(";");
    el.insertBefore(caustic, layers.prism.nextSibling);
    layers.caustic = caustic;
  }

  if (!layers.bevel || !layers.bevel.isConnected) {
    const bevel = document.createElement("div");
    bevel.className = "lg-fallback-bevel";
    bevel.setAttribute("aria-hidden", "true");
    bevel.style.cssText = [
      "position:absolute",
      "inset:0",
      "border-radius:inherit",
      "padding:1.5px",
      "box-sizing:border-box",
      "pointer-events:none",
      "z-index:2",
      "transform:translateZ(0)",
      "-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0)",
      "-webkit-mask-composite:xor",
      "mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0)",
      "mask-composite:exclude",
    ].join(";");
    el.insertBefore(bevel, layers.caustic.nextSibling);
    layers.bevel = bevel;
  }

  if (!layers.grain || !layers.grain.isConnected) {
    const grain = document.createElement("div");
    grain.className = "lg-fallback-grain";
    grain.setAttribute("aria-hidden", "true");
    const grainUrl = getSharedGrainTextureUrl();
    grain.style.cssText = [
      "position:absolute",
      "inset:0",
      "border-radius:inherit",
      "pointer-events:none",
      "z-index:1",
      "opacity:0",
      "mix-blend-mode:overlay",
      ...(grainUrl ? [`background-image:url("${grainUrl}")`] : []),
      "background-size:96px 96px",
    ].join(";");
    el.insertBefore(grain, layers.bevel.nextSibling);
    layers.grain = grain;
  }
}

export function applySurfaceFallbackVisuals(
  el: HTMLElement,
  layers: FallbackLayerNodes,
  opts: ResolvedSurfaceFilterOptions,
  minDim: number | undefined,
  aimX = 0,
  aimY = -0.35
): void {
  ensureSurfaceFallbackLayers(el, layers);
  const theme = resolveSurfaceFallbackTheme(el);
  const engine = resolveEffectiveBackdropEngine(detectBackdropEngine());
  const ecoActive = isEcoTierActive();
  const lensStyle = computeFallbackLensStyle({
    blur: Math.max(0, opts.backdrop.blur ?? 0),
    saturation: Math.max(0, opts.backdrop.saturation ?? 1),
    brightness: Math.max(0, opts.backdrop.brightness ?? 1.0),
    refractiveIndex: opts.refractiveIndex ?? 1.5,
    refractionScale: opts.refractionScale ?? 1.2,
    bezelWidth: opts.bezelWidth ?? 20,
    glassThickness: opts.glassThickness ?? 110,
    specularAlpha: opts.specularAlpha ?? 0.65,
    aberration: ecoActive ? 0 : opts.aberration ?? 0,
    grain: ecoActive ? 0 : opts.backdrop.grain ?? 0,
    elementMinDim: minDim,
    theme,
    aimX,
    aimY,
    engine,
  });

  if (layers.lens) {
    layers.lens.style.borderWidth = `${lensStyle.ringBorderWidthPx}px`;
    layers.lens.style.backdropFilter = lensStyle.rimBackdropFilter;
    layers.lens.style.setProperty(
      "-webkit-backdrop-filter",
      lensStyle.rimBackdropFilter
    );
    layers.lens.style.boxShadow = lensStyle.meniscusShadow;
    layers.lens.style.transform = `translate3d(${lensStyle.parallaxX}px, ${lensStyle.parallaxY}px, 0) scale(${lensStyle.rimScale})`;
  }
  if (layers.meniscus) {
    const meniscusW = Math.max(3, Math.round(lensStyle.ringBorderWidthPx * 1.45));
    layers.meniscus.style.borderWidth = `${meniscusW}px`;
    layers.meniscus.style.backdropFilter = lensStyle.innerMeniscusFilter;
    layers.meniscus.style.setProperty(
      "-webkit-backdrop-filter",
      lensStyle.innerMeniscusFilter
    );
    layers.meniscus.style.transform = `translate3d(${(lensStyle.parallaxX * 0.45).toFixed(2)}px, ${(lensStyle.parallaxY * 0.45).toFixed(2)}px, 0) scale(${lensStyle.meniscusScale})`;
  }
  if (layers.prism) {
    layers.prism.style.background = lensStyle.prismGradient;
    layers.prism.style.boxShadow = lensStyle.rimBoxShadow;
    layers.prism.style.mixBlendMode = theme === "light" ? "soft-light" : "screen";
  }
  if (layers.caustic) {
    layers.caustic.style.background = lensStyle.causticGradient;
    layers.caustic.style.mixBlendMode = theme === "light" ? "multiply" : "screen";
  }
  if (layers.bevel) {
    layers.bevel.style.background = lensStyle.bevelGradient;
  }
  if (layers.grain) {
    layers.grain.style.opacity = String(lensStyle.grainOpacity);
  }
  el.style.backdropFilter = lensStyle.baseBackdropFilter;
  el.style.setProperty("-webkit-backdrop-filter", lensStyle.baseBackdropFilter);
}
