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

interface BakedOpticalMaps {
  dispURL: string;
  specURL: string;
  maxDisp: number;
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
 * Manages creation and caching of SVG glass filters and baked optical maps.
 *
 * Heavy Snell's-law 2D displacement maps and specular highlight PNGs are cached
 * and deduplicated by geometry + optical parameters, while each caller gets its
 * own lightweight <svg> filter node so per-instance springs can animate scale
 * and dispersion independently without colliding.
 */
export class GlassFilterBuilder {
  private static _filterId = 0;
  private mapCache: Map<string, Promise<BakedOpticalMaps>>;
  private resolvedMaps: Map<string, BakedOpticalMaps>;

  constructor() {
    this.mapCache = new Map();
    this.resolvedMaps = new Map();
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
    W: number,
    H: number,
    R: number,
    shape: ConcreteGlassShape,
    curvature: number,
    cornerSmoothing: number,
    opts: ResolvedSurfaceFilterOptions,
    maskUrl: string | null
  ): string {
    const smoothKey = shape === "card" ? cornerSmoothing : 0;
    return `${W}_${H}_${R}_${shape}_${curvature}_${smoothKey}_${opts.refractiveIndex}_${opts.glassThickness}_${opts.bezelWidth}_${maskUrl || "sdf"}`;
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

    const cacheKey = this.generateMapCacheKey(
      W,
      H,
      R,
      shape,
      curvature,
      cornerSmoothing,
      opts,
      maskUrl
    );

    let mapsPromise = this.mapCache.get(cacheKey);
    if (!mapsPromise) {
      mapsPromise = this.bakeOpticalMaps(
        el,
        W,
        H,
        R,
        shape,
        curvature,
        cornerSmoothing,
        opts,
        maskUrl
      ).then((maps) => {
        this.resolvedMaps.set(cacheKey, maps);
        return maps;
      });
      this.mapCache.set(cacheKey, mapsPromise);
    }

    const { dispURL, specURL, maxDisp } = await mapsPromise;

    if (maskUrl) {
      this.applyElementMask(el, maskUrl);
    }

    const id = this.generateFilterId();
    const mapIdR = `${id}-map-r`;
    const mapIdG = `${id}-map-g`;
    const mapIdB = `${id}-map-b`;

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
      opts
    );
    document.body.appendChild(svg);

    const filterEl = svg.querySelector<SVGFilterElement>(`#${id}`);
    const dispImgEl = svg.querySelector<SVGFEImageElement>(`#${id}-disp-img`);
    const neutralFloodEl = svg.querySelector<SVGFEFloodElement>(`#${id}-neutral`);
    const specImgEl = svg.querySelector<SVGFEImageElement>(`#${id}-spec-img`);

    const result: FilterCacheResult = {
      id,
      maxDisp,
      maxSafeScale: Math.max(8, Math.min(W, H) * 0.88),
      mapElR: svg.querySelector(`#${mapIdR}`),
      mapElG: svg.querySelector(`#${mapIdG}`),
      mapElB: svg.querySelector(`#${mapIdB}`),
      offsetR: svg.querySelector(`#${id}-offset-r`),
      offsetB: svg.querySelector(`#${id}-offset-b`),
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
    };

    return result;
  }

  /**
   * Bake 1D/2D Snell displacement & dual-lobe specular highlight into PNG object URLs.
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

    if (maskUrl) {
      dispData = await this.createDisplacementFromMask(
        el,
        maskUrl,
        W,
        H,
        opts.bezelWidth,
        maxDisp
      );
      specData = MathUtils.calculateCardSpecularHighlight(
        W,
        H,
        R,
        cornerSmoothing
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
      specData = MathUtils.calculateCircleSpecularHighlight(W, H);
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
      specData = MathUtils.calculatePillSpecularHighlight(W, H);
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
        cornerSmoothing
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

    return { dispURL, specURL, maxDisp };
  }

  /**
   * Apply CSS mask image properties cleanly across engines
   */
  private applyElementMask(el: HTMLElement, maskUrl: string): void {
    const s = el.style as CSSStyleDeclaration & {
      webkitMaskImage?: string;
      webkitMaskSize?: string;
      webkitMaskRepeat?: string;
    };
    s.maskImage = `url('${maskUrl}')`;
    s.webkitMaskImage = `url('${maskUrl}')`;
    s.maskSize = "100% 100%";
    s.webkitMaskSize = "100% 100%";
    s.maskRepeat = "no-repeat";
    s.webkitMaskRepeat = "no-repeat";
  }

  /**
   * Create displacement data from a custom mask image
   */
  private async createDisplacementFromMask(
    el: HTMLElement,
    maskUrl: string,
    W: number,
    H: number,
    bezelWidth: number,
    maxDisp: number
  ): Promise<ImageData> {
    const maskImg = await MathUtils.loadImage(maskUrl);
    maskImg.width = W;
    maskImg.height = H;

    const dispData = MathUtils.calculateDisplacementFromAlpha(
      maskImg,
      W,
      H,
      bezelWidth,
      maxDisp
    );

    this.applyElementMask(el, maskUrl);
    return dispData;
  }

  /**
   * Create the SVG element containing the filter definition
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
    opts: ResolvedSurfaceFilterOptions
  ): SVGSVGElement {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText =
      "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;";

    const maxSafeScale = Math.max(8, Math.min(W, H) * 0.88);
    const softClamp = (raw: number) =>
      maxSafeScale * Math.tanh(raw / maxSafeScale);

    const baseScale = softClamp(maxDisp * opts.refractionScale);
    const dispSpread = Math.min(0.24, opts.aberration * 0.12);
    const scaleR = baseScale * (1 - dispSpread);
    const scaleG = baseScale;
    const scaleB = softClamp(baseScale * (1 + dispSpread));

    svg.innerHTML = `
    <defs>
      <filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}" color-interpolation-filters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation="${
          opts.backdrop.blur
        }" edgeMode="duplicate" result="blurred"/>
        <feImage id="${id}-disp-img" href="${dispURL}" x="0" y="0" width="${W}" height="${H}" result="disp_map" preserveAspectRatio="none"/>
        <feFlood id="${id}-neutral" flood-color="rgb(128,128,128)" flood-opacity="1" x="0" y="0" width="${W}" height="${H}" result="neutral_disp"/>

        <feColorMatrix in="blurred" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="red_channel"/>
        <feColorMatrix in="blurred" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="green_channel"/>
        <feColorMatrix in="blurred" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="blue_channel"/>

        <feOffset id="${id}-offset-r" in="disp_map" dx="0" dy="0" result="disp_map_r_raw"/>
        <feOffset id="${id}-offset-b" in="disp_map" dx="0" dy="0" result="disp_map_b_raw"/>
        <feComposite in="disp_map_r_raw" in2="neutral_disp" operator="over" result="disp_map_r"/>
        <feComposite in="disp_map_b_raw" in2="neutral_disp" operator="over" result="disp_map_b"/>

        <feDisplacementMap id="${mapIdR}" in="red_channel" in2="disp_map_r" scale="${scaleR}" xChannelSelector="R" yChannelSelector="G" result="red_disp"/>
        <feDisplacementMap id="${mapIdG}" in="green_channel" in2="disp_map" scale="${scaleG}" xChannelSelector="R" yChannelSelector="G" result="green_disp"/>
        <feDisplacementMap id="${mapIdB}" in="blue_channel" in2="disp_map_b" scale="${scaleB}" xChannelSelector="R" yChannelSelector="G" result="blue_disp"/>

        <feComposite in="red_disp" in2="green_disp" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg_combine"/>
        <feComposite in="blue_disp" in2="rg_combine" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="displaced"/>

        <feColorMatrix in="displaced" type="saturate" values="${
          opts.backdrop.saturation
        }" result="saturated"/>

        <feComponentTransfer in="saturated" result="brightened">
            <feFuncR type="linear" slope="${opts.backdrop.brightness}"/>
            <feFuncG type="linear" slope="${opts.backdrop.brightness}"/>
            <feFuncB type="linear" slope="${opts.backdrop.brightness}"/>
        </feComponentTransfer>

        <feImage id="${id}-spec-img" href="${specURL}" x="0" y="0" width="${W}" height="${H}" result="specular" preserveAspectRatio="none"/>
        <feComponentTransfer in="specular" result="spec_faded">
          <feFuncA type="linear" slope="${opts.specularAlpha}"/>
        </feComponentTransfer>
        <feBlend in="spec_faded" in2="brightened" mode="screen"/>
      </filter>
    </defs>`;

    return svg;
  }

  /**
   * Clear the optical map cache and revoke all object URLs
   */
  clearCache(): void {
    this.resolvedMaps.forEach((maps) => {
      URL.revokeObjectURL(maps.dispURL);
      URL.revokeObjectURL(maps.specURL);
    });
    this.resolvedMaps.clear();
    this.mapCache.clear();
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
