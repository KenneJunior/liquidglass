/**
 * SVG filter builder for the glass effects
 *
 * Contains:
 * - GlassFilterBuilder: Class for building and caching SVG filters with displacement maps
 * - buildGlassFilterAsync: Convenience function using the class
 */

import type {
  FilterCacheResult,
  GlassShape,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { MathUtils } from "../core/Mathutils.ts";
import { sharedOpticalWorker } from "../core/OpticalWorker.ts";
import {
  computeChromaticScales,
  computeFrostedGrainFilterParams,
  computeSafeChromaticSpread,
} from "../core/OpticsMath.ts";
import { getRuntimeResolvedTier } from "../core/PerformanceUtils.ts";
import {
  computeEcoRefractionProfile,
  computeScaledBakeDimensions,
  type EcoRefractionProfile,
} from "../core/RefractionFallback.ts";
import { LruCache, type LruCacheStats } from "../core/LruCache.ts";

interface BakedOpticalMaps {
  dispURL: string;
  specURL: string;
  maxDisp: number;
  bakeWidth: number;
  bakeHeight: number;
}

type ConcreteGlassShape = Exclude<GlassShape, "auto">;

/**
 * Resolve `"auto"` into a concrete optical geometry from element dimensions and border-radius.
 */
function resolveShape(
  W: number,
  H: number,
  R: number,
  requested?: GlassShape
): ConcreteGlassShape {
  if (requested === "circle" || requested === "pill" || requested === "card") {
    return requested;
  }
  const minHalf = Math.min(W, H) * 0.5;
  if (R >= minHalf - 1.5) {
    return Math.abs(W - H) <= 2 ? "circle" : "pill";
  }
  return "card";
}

function getDefaultCurvature(shape: ConcreteGlassShape): number {
  switch (shape) {
    case "circle":
      return 2.2;
    case "pill":
      return 2.5;
    case "card":
      return 4.0;
  }
}

/**
 * Compute an SVG 4x5 feColorMatrix string that decodes our normal-encoded
 * directional specular basis (R = fresnel*(0.5+0.5*onx), G = fresnel*(0.5+0.5*ony),
 * B = fresnel, A = op) for an arbitrary unit light vector (lx, ly).
 */
function buildSpecularDirMatrix(lx: number, ly: number): string {
  const len = Math.hypot(lx, ly) || 1;
  const ux = lx / len;
  const uy = ly / len;
  const w = 0.68;
  const amb = 0.32;
  const cR = (2 * w * ux).toFixed(4);
  const cG = (2 * w * uy).toFixed(4);
  const cB = (amb - w * (ux + uy)).toFixed(4);
  const row = `${cR} ${cG} ${cB} 0 0`;
  return `${row} ${row} ${row} 0 0 0 1 0`;
}

/**
 * Manages creation and caching of SVG glass filters and baked optical maps.
 *
 * Heavy Snell's-law 2D displacement maps and specular highlight PNGs are cached
 * and deduplicated by geometry + optical parameters, while each caller gets its
 * own lightweight <svg> filter node so per-instance springs can animate scale
 * and dispersion independently without colliding.
 */
export class GlassFilterBuilder {
  private static _filterId = 0;
  static readonly DEFAULT_MAX_CACHE_ENTRIES = 48;
  private mapCache: LruCache<string, Promise<BakedOpticalMaps>>;
  private resolvedMaps: Map<string, BakedOpticalMaps>;

  constructor(maxCacheEntries = GlassFilterBuilder.DEFAULT_MAX_CACHE_ENTRIES) {
    this.resolvedMaps = new Map();
    this.mapCache = new LruCache<string, Promise<BakedOpticalMaps>>(
      maxCacheEntries,
      (evictedKey) => {
        const maps = this.resolvedMaps.get(evictedKey);
        if (maps) {
          this.resolvedMaps.delete(evictedKey);
          if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
            URL.revokeObjectURL(maps.dispURL);
            URL.revokeObjectURL(maps.specURL);
          }
        }
      }
    );
  }

  /**
   * Generate a unique filter ID
   */
  private generateFilterId(): string {
    return `lq-filter-${++GlassFilterBuilder._filterId}`;
  }

  /**
   * Generate a cache key for the baked optical maps (geometry + Snell optics)
   */
  private generateMapCacheKey(
    bakeW: number,
    bakeH: number,
    R: number,
    shape: ConcreteGlassShape,
    curvature: number,
    cornerSmoothing: number,
    opts: ResolvedSurfaceFilterOptions,
    maskUrl: string | null,
    tier: "eco" | "ultra"
  ): string {
    const smoothKey = shape === "card" ? cornerSmoothing : 0;
    return `${tier}_${bakeW}_${bakeH}_${R}_${shape}_${curvature}_${smoothKey}_${opts.refractiveIndex}_${opts.glassThickness}_${opts.bezelWidth}_${maskUrl || "sdf"}`;
  }

  /**
   * Pre-decode a blob/image URL into the browser's image cache before
   * attaching it to an SVG <feImage> element so swapping filters never flashes blank.
   */
  private predecodeUrl(url: string): Promise<void> {
    return new Promise((resolve) => {
      const img = new Image();
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      img.onload = done;
      img.onerror = done;
      img.src = url;
      if (typeof img.decode === "function") {
        img.decode().then(done).catch(done);
      }
    });
  }

  /**
   * Build or retrieve cached optical maps and construct a per-instance SVG filter.
   */
  async buildFilter(
    el: HTMLElement,
    opts: ResolvedSurfaceFilterOptions
  ): Promise<FilterCacheResult> {
    const rect = el.getBoundingClientRect();
    const W = Math.round(el.offsetWidth || rect.width) || 100;
    const H = Math.round(el.offsetHeight || rect.height) || 100;
    const R = MathUtils.parseRadius(el, W, H);
    const maskUrl = el.getAttribute("data-lg-mask");

    const shape = resolveShape(W, H, R, opts.shape);
    const curvature = opts.domeCurvature ?? getDefaultCurvature(shape);
    const cornerSmoothing = opts.cornerSmoothing ?? 2.6;

    // Resolve tier profile: Eco ALWAYS preserves SVG displacement image bending
    // while lowering map resolution and disabling chromatic split / grain noise.
    const profile: EcoRefractionProfile = computeEcoRefractionProfile(
      getRuntimeResolvedTier()
    );
    const { bakeW, bakeH, scaleX, scaleY } = computeScaledBakeDimensions(
      W,
      H,
      profile
    );
    const avgScale = (scaleX + scaleY) * 0.5;
    const scaledOpts: ResolvedSurfaceFilterOptions =
      avgScale < 0.999
        ? {
            ...opts,
            glassThickness: Math.max(8, opts.glassThickness * avgScale),
            bezelWidth: Math.max(4, opts.bezelWidth * avgScale),
          }
        : opts;
    const scaledR = R * avgScale;

    const cacheKey = this.generateMapCacheKey(
      bakeW,
      bakeH,
      Math.round(scaledR * 10) / 10,
      shape,
      curvature,
      cornerSmoothing,
      opts,
      maskUrl,
      profile.tier
    );

    let mapsPromise = this.mapCache.get(cacheKey);
    if (!mapsPromise) {
      mapsPromise = this.bakeOpticalMaps(
        el,
        bakeW,
        bakeH,
        scaledR,
        shape,
        curvature,
        cornerSmoothing,
        scaledOpts,
        maskUrl
      ).then((maps) => {
          // Only retain resolved URLs if this entry is still live in the LRU cache
          if (this.mapCache.has(cacheKey)) {
            this.resolvedMaps.set(cacheKey, maps);
          } else if (
            typeof URL !== "undefined" &&
            typeof URL.revokeObjectURL === "function"
          ) {
            URL.revokeObjectURL(maps.dispURL);
            URL.revokeObjectURL(maps.specURL);
          }
          return maps;
        });
      this.mapCache.set(cacheKey, mapsPromise);
    }

    const { dispURL, specURL, maxDisp: bakedMaxDisp, bakeWidth, bakeHeight } =
      await mapsPromise;
    // Scale displacement amplitude back into CSS pixels when maps were baked at reduced resolution
    const maxDisp = avgScale < 0.999 ? bakedMaxDisp / avgScale : bakedMaxDisp;

    if (maskUrl) {
      this.applyElementMask(el, maskUrl);
    } else {
      this.clearElementMask(el);
    }

    const id = this.generateFilterId();
    const mapIdR = `${id}-map-r`;
    const mapIdG = `${id}-map-g`;
    const mapIdB = `${id}-map-b`;
    const isChromatic = profile.chromaticEnabled && opts.aberration > 0.001;
    const grainParams = computeFrostedGrainFilterParams(
      opts.backdrop.grain ?? 0,
      opts.backdrop.blur ?? 0
    );
    const isFrosted = profile.grainEnabled && grainParams.enabled;

    const svg = this.createSVGElement(
      id,
      W,
      H,
      mapIdR,
      mapIdG,
      mapIdB,
      dispURL,
      specURL,
      maxDisp,
      opts,
      isChromatic,
      isFrosted,
      profile.refractionMultiplier
    );
    document.body.appendChild(svg);

    const filterEl = svg.querySelector<SVGFilterElement>(`#${id}`);
    const dispImgEl = svg.querySelector<SVGFEImageElement>(`#${id}-disp-img`);
    const neutralFloodEl = svg.querySelector<SVGFEFloodElement>(`#${id}-neutral`);
    const specImgEl = svg.querySelector<SVGFEImageElement>(`#${id}-spec-img`);
    const specDirEl = svg.querySelector<SVGFEColorMatrixElement>(`#${id}-spec-dir`);
    const specAlphaEl = svg.querySelector<SVGFEFuncAElement>(`#${id}-spec-alpha`);
    const grainTurbEl = svg.querySelector<SVGFETurbulenceElement>(`#${id}-grain-turb`);
    const grainMatrixEl = svg.querySelector<SVGFEColorMatrixElement>(`#${id}-grain-matrix`);

    const result: FilterCacheResult = {
      id,
      maxDisp,
      maxSafeScale: Math.max(8, Math.min(W, H) * 0.88),
      mapElR: svg.querySelector(`#${mapIdR}`),
      mapElG: svg.querySelector(`#${mapIdG}`),
      mapElB: svg.querySelector(`#${mapIdB}`),
      offsetR: svg.querySelector(`#${id}-offset-r`),
      offsetB: svg.querySelector(`#${id}-offset-b`),
      isChromatic,
      isFrosted,
      tier: profile.tier,
      refractionMultiplier: profile.refractionMultiplier,
      bakeWidth,
      bakeHeight,
      svg,
      syncBounds: (nextW: number, nextH: number) => {
        const w = Math.max(1, Math.round(nextW));
        const h = Math.max(1, Math.round(nextH));
        const wStr = String(w);
        const hStr = String(h);
        filterEl?.setAttribute("width", wStr);
        filterEl?.setAttribute("height", hStr);
        dispImgEl?.setAttribute("width", wStr);
        dispImgEl?.setAttribute("height", hStr);
        neutralFloodEl?.setAttribute("width", wStr);
        neutralFloodEl?.setAttribute("height", hStr);
        specImgEl?.setAttribute("width", wStr);
        specImgEl?.setAttribute("height", hStr);
        result.maxSafeScale = Math.max(8, Math.min(w, h) * 0.88);
      },
      setSpecularLight: (lx: number, ly: number) => {
        specDirEl?.setAttribute("values", buildSpecularDirMatrix(lx, ly));
      },
      setSpecularAlpha: (alpha: number) => {
        specAlphaEl?.setAttribute("slope", String(alpha));
      },
      setFrostedGrain: (grain: number, blur: number) => {
        if (!grainTurbEl || !grainMatrixEl) return;
        const next = computeFrostedGrainFilterParams(grain, blur);
        grainTurbEl.setAttribute("baseFrequency", String(next.baseFrequency));
        grainTurbEl.setAttribute("numOctaves", String(next.numOctaves));
        grainMatrixEl.setAttribute("values", next.matrixValues);
      },
    };

    return result;
  }

  /**
   * Bake 1D/2D Snell displacement & directional specular basis into PNG object URLs.
   * Offloads heavy math + PNG encoding to a Web Worker + OffscreenCanvas when available.
   */
  private async bakeOpticalMaps(
    el: HTMLElement,
    W: number,
    H: number,
    R: number,
    shape: ConcreteGlassShape,
    curvature: number,
    cornerSmoothing: number,
    opts: ResolvedSurfaceFilterOptions,
    maskUrl: string | null
  ): Promise<BakedOpticalMaps> {
    let maskImg: HTMLImageElement | null = null;
    let maskBuffer: ArrayBuffer | undefined;

    if (maskUrl) {
      maskImg = await MathUtils.loadImage(maskUrl);
      this.applyElementMask(el, maskUrl);

      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        const natW = maskImg.naturalWidth || maskImg.width || W;
        const natH = maskImg.naturalHeight || maskImg.height || H;
        const scale = Math.min(W / Math.max(1, natW), H / Math.max(1, natH));
        const drawW = natW * scale;
        const drawH = natH * scale;
        const dx = (W - drawW) * 0.5;
        const dy = (H - drawH) * 0.5;
        ctx.clearRect(0, 0, W, H);
        ctx.drawImage(maskImg, dx, dy, drawW, drawH);
        const imgData = ctx.getImageData(0, 0, W, H);
        maskBuffer = imgData.data.buffer;
      }
    }

    const workerRes = await sharedOpticalWorker.bake({
      W,
      H,
      R,
      shape,
      curvature,
      cornerSmoothing,
      glassThickness: opts.glassThickness,
      bezelWidth: opts.bezelWidth,
      refractiveIndex: opts.refractiveIndex,
      maskBuffer,
    });

    if (workerRes) {
      const dispURL = URL.createObjectURL(workerRes.dispBlob);
      const specURL = URL.createObjectURL(workerRes.specBlob);
      await Promise.all([
        this.predecodeUrl(dispURL),
        this.predecodeUrl(specURL),
      ]);
      return {
        dispURL,
        specURL,
        maxDisp: workerRes.maxDisp,
        bakeWidth: W,
        bakeHeight: H,
      };
    }

    // Main-thread fallback when Worker or OffscreenCanvas is unavailable
    const profile = MathUtils.calculateDisplacementMap1D(
      opts.glassThickness,
      opts.bezelWidth,
      opts.refractiveIndex,
      128,
      curvature
    );
    let maxDisp = 1;
    for (let i = 0; i < profile.length; i++) {
      const a = Math.abs(profile[i]);
      if (a > maxDisp) maxDisp = a;
    }

    let dispData: ImageData;
    let specData: ImageData;

    if (maskImg) {
      dispData = MathUtils.calculateDisplacementFromAlpha(
        maskImg,
        W,
        H,
        opts.bezelWidth,
        maxDisp,
        profile
      );
      specData = MathUtils.calculateAlphaMaskSpecularHighlight(
        maskImg,
        W,
        H,
        true
      );
    } else if (shape === "circle") {
      dispData = MathUtils.calculateCircleDisplacementMap2D(
        W,
        H,
        W,
        H,
        opts.bezelWidth,
        maxDisp,
        profile
      );
      specData = MathUtils.calculateCircleSpecularHighlight(W, H, true);
    } else if (shape === "pill") {
      dispData = MathUtils.calculatePillDisplacementMap2D(
        W,
        H,
        W,
        H,
        opts.bezelWidth,
        maxDisp,
        profile
      );
      specData = MathUtils.calculatePillSpecularHighlight(W, H, true);
    } else {
      dispData = MathUtils.calculateCardDisplacementMap2D(
        W,
        H,
        W,
        H,
        R,
        opts.bezelWidth,
        maxDisp,
        profile,
        cornerSmoothing
      );
      specData = MathUtils.calculateCardSpecularHighlight(
        W,
        H,
        R,
        cornerSmoothing,
        true
      );
    }

    const [dispURL, specURL] = await Promise.all([
      MathUtils.imageDataToObjectURL(dispData),
      MathUtils.imageDataToObjectURL(specData),
    ]);

    await Promise.all([
      this.predecodeUrl(dispURL),
      this.predecodeUrl(specURL),
    ]);

    return { dispURL, specURL, maxDisp, bakeWidth: W, bakeHeight: H };
  }

  /**
   * Apply CSS mask image properties cleanly across engines
   */
  private applyElementMask(el: HTMLElement, maskUrl: string): void {
    const s = el.style as CSSStyleDeclaration & {
      webkitMaskImage?: string;
      webkitMaskSize?: string;
      webkitMaskPosition?: string;
      webkitMaskRepeat?: string;
    };
    const nextMask = `url("${maskUrl}")`;
    if (s.maskImage !== nextMask) s.maskImage = nextMask;
    if (s.webkitMaskImage !== nextMask) s.webkitMaskImage = nextMask;
    if (s.maskSize !== "contain") s.maskSize = "contain";
    if (s.webkitMaskSize !== "contain") s.webkitMaskSize = "contain";
    if (s.maskPosition !== "center") s.maskPosition = "center";
    if (s.webkitMaskPosition !== "center") s.webkitMaskPosition = "center";
    if (s.maskRepeat !== "no-repeat") s.maskRepeat = "no-repeat";
    if (s.webkitMaskRepeat !== "no-repeat") s.webkitMaskRepeat = "no-repeat";
  }

  /**
   * Clear inline CSS mask image properties when `data-lg-mask` is removed
   */
  private clearElementMask(el: HTMLElement): void {
    const s = el.style as CSSStyleDeclaration & {
      webkitMaskImage?: string;
      webkitMaskSize?: string;
      webkitMaskPosition?: string;
      webkitMaskRepeat?: string;
    };
    if (!s.maskImage && !s.webkitMaskImage) return;
    s.maskImage = "";
    s.webkitMaskImage = "";
    s.maskSize = "";
    s.webkitMaskSize = "";
    s.maskPosition = "";
    s.webkitMaskPosition = "";
    s.maskRepeat = "";
    s.webkitMaskRepeat = "";
  }

  /**
   * Create the SVG element containing the filter definition.
   * Automatically uses a fast single-pass displacement pipeline when aberration <= 0.001,
   * and decodes the directional specular basis via a live-updatable feColorMatrix.
   */
  private createSVGElement(
    id: string,
    W: number,
    H: number,
    mapIdR: string,
    mapIdG: string,
    mapIdB: string,
    dispURL: string,
    specURL: string,
    maxDisp: number,
    opts: ResolvedSurfaceFilterOptions,
    isChromatic: boolean,
    isFrosted: boolean,
    refractionMultiplier = 1.0
  ): SVGSVGElement {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText =
      "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;";

    const maxSafeScale = Math.max(8, Math.min(W, H) * 0.88);
    const dispSpread = isChromatic ? computeSafeChromaticSpread(opts.aberration) : 0;
    const { scaleR, scaleG, scaleB } = computeChromaticScales(
      maxDisp * opts.refractionScale * refractionMultiplier,
      maxSafeScale,
      dispSpread
    );
    const defaultSpecMatrix = buildSpecularDirMatrix(0, -1);

    const grainParams = computeFrostedGrainFilterParams(
      opts.backdrop.grain ?? 0,
      opts.backdrop.blur ?? 0
    );
    const grainStage = isFrosted
      ? `
        <feTurbulence id="${id}-grain-turb" type="fractalNoise" baseFrequency="${grainParams.baseFrequency}" numOctaves="${grainParams.numOctaves}" seed="7" stitchTiles="stitch" result="grain_raw"/>
        <feColorMatrix id="${id}-grain-matrix" in="grain_raw" type="matrix" values="${grainParams.matrixValues}" result="grain_mono"/>
        <feBlend in="grain_mono" in2="brightened" mode="overlay" result="frosted_backdrop"/>`
      : "";
    const backdropInput = isFrosted ? "frosted_backdrop" : "brightened";

    const displacementStage = isChromatic
      ? `
        <feFlood id="${id}-neutral" flood-color="rgb(128,128,128)" flood-opacity="1" x="0" y="0" width="${W}" height="${H}" result="neutral_disp"/>
        <feColorMatrix in="${backdropInput}" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="red_channel"/>
        <feColorMatrix in="${backdropInput}" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="green_channel"/>
        <feColorMatrix in="${backdropInput}" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="blue_channel"/>

        <feOffset id="${id}-offset-r" in="disp_map" dx="0" dy="0" result="disp_map_r_raw"/>
        <feOffset id="${id}-offset-b" in="disp_map" dx="0" dy="0" result="disp_map_b_raw"/>
        <feComposite in="disp_map_r_raw" in2="neutral_disp" operator="over" result="disp_map_r"/>
        <feComposite in="disp_map_b_raw" in2="neutral_disp" operator="over" result="disp_map_b"/>

        <feDisplacementMap id="${mapIdR}" in="red_channel" in2="disp_map_r" scale="${scaleR}" xChannelSelector="R" yChannelSelector="G" result="red_disp"/>
        <feDisplacementMap id="${mapIdG}" in="green_channel" in2="disp_map" scale="${scaleG}" xChannelSelector="R" yChannelSelector="G" result="green_disp"/>
        <feDisplacementMap id="${mapIdB}" in="blue_channel" in2="disp_map_b" scale="${scaleB}" xChannelSelector="R" yChannelSelector="G" result="blue_disp"/>

        <feBlend in="red_disp" in2="green_disp" mode="screen" result="rg_combine"/>
        <feBlend in="blue_disp" in2="rg_combine" mode="screen" result="displaced"/>`
      : `
        <feDisplacementMap id="${mapIdG}" in="${backdropInput}" in2="disp_map" scale="${scaleG}" xChannelSelector="R" yChannelSelector="G" result="displaced"/>`;

    svg.innerHTML = `
    <defs>
      <filter id="${id}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}" color-interpolation-filters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation="${
          opts.backdrop.blur
        }" edgeMode="duplicate" result="blurred"/>
        <feColorMatrix in="blurred" type="saturate" values="${
          opts.backdrop.saturation
        }" result="saturated"/>

        <feComponentTransfer in="saturated" result="brightened">
            <feFuncR type="linear" slope="${opts.backdrop.brightness}"/>
            <feFuncG type="linear" slope="${opts.backdrop.brightness}"/>
            <feFuncB type="linear" slope="${opts.backdrop.brightness}"/>
        </feComponentTransfer>
        ${grainStage}

        <feImage id="${id}-disp-img" href="${dispURL}" x="0" y="0" width="${W}" height="${H}" result="disp_map" preserveAspectRatio="none"/>
        ${displacementStage}

        <feImage id="${id}-spec-img" href="${specURL}" x="0" y="0" width="${W}" height="${H}" result="specular" preserveAspectRatio="none"/>
        <feColorMatrix id="${id}-spec-dir" in="specular" type="matrix" values="${defaultSpecMatrix}" result="specular_lit"/>
        <feComponentTransfer in="specular_lit" result="spec_faded">
          <feFuncR type="linear" slope="1" intercept="0"/>
          <feFuncG type="linear" slope="1" intercept="0"/>
          <feFuncB type="linear" slope="1" intercept="0"/>
          <feFuncA id="${id}-spec-alpha" type="linear" slope="${opts.specularAlpha}"/>
        </feComponentTransfer>
        <feBlend in="spec_faded" in2="displaced" mode="screen"/>
      </filter>
    </defs>`;

    return svg;
  }

  /**
   * Clear the optical map cache and revoke all object URLs
   */
  clearCache(): void {
    this.mapCache.clear();
    this.resolvedMaps.forEach((maps) => {
      if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(maps.dispURL);
        URL.revokeObjectURL(maps.specURL);
      }
    });
    this.resolvedMaps.clear();
  }

  /**
   * Update the maximum retained optical maps in the bounded LRU cache.
   */
  setMaxCacheEntries(maxEntries: number): number {
    return this.mapCache.setMaxEntries(maxEntries);
  }

  /**
   * Read the maximum retained optical maps limit.
   */
  getMaxCacheEntries(): number {
    return this.mapCache.maxEntries;
  }

  /**
   * Get cache occupancy and LRU hit/miss/eviction statistics.
   */
  getCacheStats(): LruCacheStats {
    return this.mapCache.getStats();
  }

  /**
   * Get the current cached optical map count
   */
  getCacheSize(): number {
    return this.mapCache.size;
  }
}

/** Shared global filter builder used across surfaces, sliders, and switches. */
export const sharedFilterBuilder = new GlassFilterBuilder();

/**
 * Convenience function for building a glass filter using the shared cache.
 *
 * @param el The element to build a filter for
 * @param opts Required configuration options
 * @return Promise resolving to the filter result with SVG and metadata
 */
export async function buildGlassFilterAsync(
  el: HTMLElement,
  opts: ResolvedSurfaceFilterOptions
): Promise<FilterCacheResult> {
  return sharedFilterBuilder.buildFilter(el, opts);
}
