/**
 * LiquidGlassMetaballCluster — Real-time fusing glass droplets with true
 * smooth-min meniscus geometry, Snell displacement, directional specular rim,
 * and interactive spring physics.
 */

import type {
  MetaballClusterOptions,
  MetaballDropletInput,
} from "../types/Types.ts";
import { MathUtils } from "../core/Mathutils.ts";
import { computeChromaticScales } from "../core/OpticsMath.ts";
import {
  bakeMetaballOpticalBuffers,
  countConnectedDropletGroups,
  stepDropletPhysics,
  type MetaballDroplet,
  type MetaballMotionMode,
} from "../core/MetaballUtils.ts";

let metaballSvgCounter = 0;

function detectSvgBackdropSupport(): boolean {
  if (typeof window === "undefined" || typeof CSS === "undefined") return false;
  const ua = navigator.userAgent;
  const isChromium =
    /Chrome|Chromium|Edg|OPR|Brave/i.test(ua) && !/Firefox|FxiOS/i.test(ua);
  const supportsBackdrop =
    CSS.supports("backdrop-filter", "blur(1px)") ||
    CSS.supports("-webkit-backdrop-filter", "blur(1px)");
  return isChromium && supportsBackdrop;
}

function buildSpecularDirMatrix(lx: number, ly: number): string {
  const len = Math.hypot(lx, ly) || 1;
  const ux = lx / len;
  const uy = ly / len;
  const w = 0.68;
  const amb = 0.34;
  const cR = (2 * w * ux).toFixed(4);
  const cG = (2 * w * uy).toFixed(4);
  const cB = (amb - w * (ux + uy)).toFixed(4);
  const row = `${cR} ${cG} ${cB} 0 0`;
  return `${row} ${row} ${row} 0 0 0 1 0`;
}

export class LiquidGlassMetaballCluster {
  public readonly container: HTMLElement;
  public readonly root: HTMLDivElement;

  private opts: Required<Omit<MetaballClusterOptions, "droplets" | "onMergeChange">> & {
    onMergeChange?: (groupCount: number, totalDroplets: number) => void;
  };
  private droplets: MetaballDroplet[] = [];
  private initialInputs: MetaballDropletInput[] = [];
  private handles = new Map<string, HTMLDivElement>();

  private glassLayer: HTMLDivElement;
  private sheenLayer: HTMLDivElement;
  private handlesLayer: HTMLDivElement;

  private svgEl: SVGSVGElement | null = null;
  private filterId = "";
  private dispImgEl: SVGFEImageElement | null = null;
  private specImgEl: SVGFEImageElement | null = null;
  private specDirEl: SVGFEColorMatrixElement | null = null;
  private specAlphaEl: SVGFEFuncAElement | null = null;
  private mapElR: SVGFEDisplacementMapElement | null = null;
  private mapElG: SVGFEDisplacementMapElement | null = null;
  private mapElB: SVGFEDisplacementMapElement | null = null;

  private mapW = 140;
  private mapH = 84;
  private dispCanvas: HTMLCanvasElement;
  private specCanvas: HTMLCanvasElement;
  private maskCanvas: HTMLCanvasElement;
  private dispCtx: CanvasRenderingContext2D | null;
  private specCtx: CanvasRenderingContext2D | null;
  private maskCtx: CanvasRenderingContext2D | null;
  private dispImgData: ImageData;
  private specImgData: ImageData;
  private maskImgData: ImageData;

  private profile!: Float32Array;
  private maxDisp = 1;
  private supportsSvgBackdrop = detectSvgBackdropSupport();

  private draggedId: string | null = null;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private lightDirX = 0;
  private lightDirY = -1;
  private parityFlip = false;
  private lastGroupCount = -1;

  private rafId: number | null = null;
  private lastTs = 0;
  private elapsedSec = 0;
  private isDestroyed = false;

  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onArenaLeaveBound: () => void;

  constructor(container: HTMLElement, options: MetaballClusterOptions = {}) {
    this.container = container;
    this.opts = {
      width: Math.max(180, Math.round(options.width ?? 460)),
      height: Math.max(120, Math.round(options.height ?? 240)),
      smoothK: Math.max(6, options.smoothK ?? 34),
      motionMode: options.motionMode ?? "free",
      cohesion: MathUtils.clamp(options.cohesion ?? 0.4, 0, 1),
      refractiveIndex: MathUtils.clamp(options.refractiveIndex ?? 1.85, 1, 3),
      glassThickness: MathUtils.clamp(options.glassThickness ?? 110, 16, 300),
      bezelWidth: MathUtils.clamp(options.bezelWidth ?? 26, 4, 80),
      refractionScale: MathUtils.clamp(options.refractionScale ?? 1.65, 0, 4.5),
      specularAlpha: MathUtils.clamp(options.specularAlpha ?? 0.8, 0, 1.35),
      aberration: MathUtils.clamp(options.aberration ?? 0.75, 0, 3),
      blur: MathUtils.clamp(options.blur ?? 1.2, 0, 40),
      saturation: MathUtils.clamp(options.saturation ?? 1.85, 0, 4),
      brightness: MathUtils.clamp(options.brightness ?? 0.96, 0.2, 2),
      interactive: options.interactive ?? true,
      onMergeChange: options.onMergeChange,
    };

    const W = this.opts.width;
    const H = this.opts.height;
    const aspect = W / Math.max(1, H);
    if (aspect >= 1) {
      this.mapW = Math.round(MathUtils.clamp(W * 0.4, 96, 176));
      this.mapH = Math.max(64, Math.round(this.mapW / aspect));
    } else {
      this.mapH = Math.round(MathUtils.clamp(H * 0.4, 96, 176));
      this.mapW = Math.max(64, Math.round(this.mapH * aspect));
    }

    this.dispCanvas = document.createElement("canvas");
    this.specCanvas = document.createElement("canvas");
    this.maskCanvas = document.createElement("canvas");
    this.dispCanvas.width = this.specCanvas.width = this.maskCanvas.width = this.mapW;
    this.dispCanvas.height = this.specCanvas.height = this.maskCanvas.height = this.mapH;
    this.dispCtx = this.dispCanvas.getContext("2d");
    this.specCtx = this.specCanvas.getContext("2d");
    this.maskCtx = this.maskCanvas.getContext("2d");
    this.dispImgData = new ImageData(this.mapW, this.mapH);
    this.specImgData = new ImageData(this.mapW, this.mapH);
    this.maskImgData = new ImageData(this.mapW, this.mapH);

    // Root stage element
    this.root = document.createElement("div");
    this.root.className = "lg-metaball-cluster";
    Object.assign(this.root.style, {
      position: "relative",
      width: `${W}px`,
      height: `${H}px`,
      maxWidth: "100%",
      borderRadius: "24px",
      overflow: "hidden",
      touchAction: "none",
      userSelect: "none",
    });

    this.glassLayer = document.createElement("div");
    this.glassLayer.className = "lg-metaball-glass";
    Object.assign(this.glassLayer.style, {
      position: "absolute",
      inset: "0",
      pointerEvents: "none",
      background: "rgba(255, 255, 255, 0.055)",
      maskSize: "100% 100%",
      maskRepeat: "no-repeat",
    });
    const gStyle = this.glassLayer.style as CSSStyleDeclaration & {
      webkitMaskSize?: string;
      webkitMaskRepeat?: string;
    };
    gStyle.webkitMaskSize = "100% 100%";
    gStyle.webkitMaskRepeat = "no-repeat";

    this.sheenLayer = document.createElement("div");
    this.sheenLayer.className = "lg-metaball-sheen";
    Object.assign(this.sheenLayer.style, {
      position: "absolute",
      inset: "0",
      pointerEvents: "none",
      background:
        "radial-gradient(circle at 30% 25%, rgba(255,255,255,0.26) 0%, rgba(165,180,252,0.08) 45%, rgba(255,255,255,0.03) 100%)",
      mixBlendMode: "screen",
      maskSize: "100% 100%",
      maskRepeat: "no-repeat",
    });
    const sStyle = this.sheenLayer.style as CSSStyleDeclaration & {
      webkitMaskSize?: string;
      webkitMaskRepeat?: string;
    };
    sStyle.webkitMaskSize = "100% 100%";
    sStyle.webkitMaskRepeat = "no-repeat";

    this.handlesLayer = document.createElement("div");
    this.handlesLayer.className = "lg-metaball-handles";
    Object.assign(this.handlesLayer.style, {
      position: "absolute",
      inset: "0",
      pointerEvents: this.opts.interactive ? "auto" : "none",
    });

    this.root.append(this.glassLayer, this.sheenLayer, this.handlesLayer);
    this.container.appendChild(this.root);

    this.initialInputs =
      options.droplets && options.droplets.length >= 2
        ? options.droplets
        : [
            { id: "d1", x: W * 0.34, y: H * 0.5, r: 46 },
            { id: "d2", x: W * 0.52, y: H * 0.48, r: 40 },
            { id: "d3", x: W * 0.68, y: H * 0.54, r: 34 },
          ];

    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = () => this.handlePointerUp();
    this.onArenaLeaveBound = () => {
      if (!this.draggedId) {
        this.lightDirX = 0;
        this.lightDirY = -1;
        this.specDirEl?.setAttribute("values", buildSpecularDirMatrix(0, -1));
      }
    };

    this.root.addEventListener("pointermove", this.onPointerMoveBound);
    window.addEventListener("pointerup", this.onPointerUpBound);
    window.addEventListener("pointercancel", this.onPointerUpBound);
    this.root.addEventListener("pointerleave", this.onArenaLeaveBound);

    this.rebuildProfile();
    this.buildSvgFilter();
    this.resetDroplets();
  }

  private rebuildProfile(): void {
    this.profile = MathUtils.calculateDisplacementMap1D(
      this.opts.glassThickness,
      this.opts.bezelWidth,
      this.opts.refractiveIndex,
      128,
      2.3
    );
    let maxD = 1;
    for (let i = 0; i < this.profile.length; i++) {
      const a = Math.abs(this.profile[i]);
      if (a > maxD) maxD = a;
    }
    this.maxDisp = maxD;
  }

  private buildSvgFilter(): void {
    if (this.svgEl) {
      this.svgEl.remove();
      this.svgEl = null;
    }

    if (!this.supportsSvgBackdrop) {
      const cssF = `blur(${Math.max(1.5, this.opts.blur).toFixed(1)}px) saturate(${Math.round(
        this.opts.saturation * 100
      )}%) brightness(${Math.round(this.opts.brightness * 100)}%)`;
      this.glassLayer.style.backdropFilter = cssF;
      this.glassLayer.style.setProperty("-webkit-backdrop-filter", cssF);
      return;
    }

    const id = `lg-metaball-${++metaballSvgCounter}`;
    this.filterId = id;
    const W = this.opts.width;
    const H = this.opts.height;

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText =
      "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;";

    const maxSafe = Math.max(8, Math.min(W, H) * 0.85);
    const dispSpread = Math.min(0.24, this.opts.aberration * 0.12);
    const { scaleR, scaleG, scaleB } = computeChromaticScales(
      this.maxDisp * this.opts.refractionScale,
      maxSafe,
      dispSpread
    );
    const specMatrix = buildSpecularDirMatrix(this.lightDirX, this.lightDirY);

    svg.innerHTML = `
      <defs>
        <filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="${this.opts.blur}" edgeMode="duplicate" result="blurred"/>
          <feColorMatrix in="blurred" type="saturate" values="${this.opts.saturation}" result="saturated"/>
          <feComponentTransfer in="saturated" result="brightened">
            <feFuncR type="linear" slope="${this.opts.brightness}"/>
            <feFuncG type="linear" slope="${this.opts.brightness}"/>
            <feFuncB type="linear" slope="${this.opts.brightness}"/>
          </feComponentTransfer>

          <feImage id="${id}-disp-img" href="" x="0" y="0" width="${W}" height="${H}" result="disp_map" preserveAspectRatio="none"/>

          <feColorMatrix in="brightened" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="r_ch"/>
          <feColorMatrix in="brightened" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="g_ch"/>
          <feColorMatrix in="brightened" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b_ch"/>

          <feDisplacementMap id="${id}-map-r" in="r_ch" in2="disp_map" scale="${scaleR}" xChannelSelector="R" yChannelSelector="G" result="r_disp"/>
          <feDisplacementMap id="${id}-map-g" in="g_ch" in2="disp_map" scale="${scaleG}" xChannelSelector="R" yChannelSelector="G" result="g_disp"/>
          <feDisplacementMap id="${id}-map-b" in="b_ch" in2="disp_map" scale="${scaleB}" xChannelSelector="R" yChannelSelector="G" result="b_disp"/>

          <feComposite in="r_disp" in2="g_disp" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg"/>
          <feComposite in="b_disp" in2="rg" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="displaced"/>

          <feImage id="${id}-spec-img" href="" x="0" y="0" width="${W}" height="${H}" result="specular" preserveAspectRatio="none"/>
          <feColorMatrix id="${id}-spec-dir" in="specular" type="matrix" values="${specMatrix}" result="spec_lit"/>
          <feComponentTransfer in="spec_lit" result="spec_faded">
            <feFuncA id="${id}-spec-alpha" type="linear" slope="${this.opts.specularAlpha}"/>
          </feComponentTransfer>
          <feBlend in="spec_faded" in2="displaced" mode="screen"/>
        </filter>
      </defs>
    `;

    document.body.appendChild(svg);
    this.svgEl = svg;
    this.dispImgEl = svg.querySelector(`#${id}-disp-img`);
    this.specImgEl = svg.querySelector(`#${id}-spec-img`);
    this.specDirEl = svg.querySelector(`#${id}-spec-dir`);
    this.specAlphaEl = svg.querySelector(`#${id}-spec-alpha`);
    this.mapElR = svg.querySelector(`#${id}-map-r`);
    this.mapElG = svg.querySelector(`#${id}-map-g`);
    this.mapElB = svg.querySelector(`#${id}-map-b`);

    const bf = `url(#${id})`;
    this.glassLayer.style.backdropFilter = bf;
    this.glassLayer.style.setProperty("-webkit-backdrop-filter", bf);
  }

  private syncHandlesDOM(): void {
    const alive = new Set(this.droplets.map((d) => d.id));
    this.handles.forEach((el, id) => {
      if (!alive.has(id)) {
        el.remove();
        this.handles.delete(id);
      }
    });

    this.droplets.forEach((d) => {
      let handle = this.handles.get(d.id);
      if (!handle) {
        handle = document.createElement("div");
        handle.className = "lg-metaball-node";
        handle.setAttribute("role", "button");
        handle.setAttribute("aria-label", d.label || `Drag droplet ${d.id}`);
        handle.tabIndex = 0;
        Object.assign(handle.style, {
          position: "absolute",
          borderRadius: "50%",
          transform: "translate(-50%, -50%)",
          cursor: this.opts.interactive ? "grab" : "default",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "rgba(255,255,255,0.8)",
          fontSize: "11px",
          fontWeight: "600",
          letterSpacing: "0.02em",
          border: "1px solid rgba(255,255,255,0.16)",
          background:
            "radial-gradient(circle at 35% 30%, rgba(255,255,255,0.14), transparent 72%)",
          transition: "border-color 0.2s ease, background 0.2s ease",
        });

        handle.addEventListener("pointerdown", (e) => {
          if (!this.opts.interactive) return;
          e.preventDefault();
          e.stopPropagation();
          const rect = this.root.getBoundingClientRect();
          const px = e.clientX - rect.left;
          const py = e.clientY - rect.top;
          this.draggedId = d.id;
          this.dragOffsetX = d.x - px;
          this.dragOffsetY = d.y - py;
          handle!.style.cursor = "grabbing";
          handle!.style.borderColor = "rgba(255,255,255,0.45)";
          try {
            handle!.setPointerCapture(e.pointerId);
          } catch {
            // ignore unsupported pointer capture
          }
          this.startLoop();
        });

        this.handlesLayer.appendChild(handle);
        this.handles.set(d.id, handle);
      }

      const size = Math.max(24, d.r * 1.4);
      handle.style.width = `${size}px`;
      handle.style.height = `${size}px`;
      handle.style.left = `${d.x.toFixed(1)}px`;
      handle.style.top = `${d.y.toFixed(1)}px`;
      handle.textContent = d.label ?? "";
    });
  }

  private handlePointerMove(e: PointerEvent): void {
    const rect = this.root.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    // Aim directional specular catchlight across merged droplet rims
    const nx = MathUtils.clamp((px - rect.width * 0.5) / Math.max(1, rect.width * 0.5), -1, 1);
    const ny = MathUtils.clamp((py - rect.height * 0.5) / Math.max(1, rect.height * 0.5), -1, 1);
    this.lightDirX = nx;
    this.lightDirY = ny;
    this.specDirEl?.setAttribute("values", buildSpecularDirMatrix(nx, ny));

    if (!this.draggedId) return;
    const target = this.droplets.find((d) => d.id === this.draggedId);
    if (!target) return;

    const pad = target.r + 12;
    target.x = MathUtils.clamp(px + this.dragOffsetX, pad, Math.max(pad, this.opts.width - pad));
    target.y = MathUtils.clamp(py + this.dragOffsetY, pad, Math.max(pad, this.opts.height - pad));
    target.tx = target.x;
    target.ty = target.y;
    this.syncHandlesDOM();
    this.renderOpticalFrame();
  }

  private handlePointerUp(): void {
    if (!this.draggedId) return;
    const handle = this.handles.get(this.draggedId);
    if (handle) {
      handle.style.cursor = this.opts.interactive ? "grab" : "default";
      handle.style.borderColor = "rgba(255,255,255,0.16)";
    }
    this.draggedId = null;
  }

  private renderOpticalFrame(): void {
    if (this.isDestroyed) return;
    const buffers = bakeMetaballOpticalBuffers(
      this.mapW,
      this.mapH,
      this.opts.width,
      this.opts.height,
      this.droplets,
      {
        bezelWidth: this.opts.bezelWidth,
        maxDisp: this.maxDisp,
        profile: this.profile,
        smoothK: this.opts.smoothK,
      }
    );

    this.maskImgData.data.set(buffers.mask);
    this.maskCtx?.putImageData(this.maskImgData, 0, 0);
    const maskUrl = this.maskCanvas.toDataURL("image/png");
    const cssMask = `url("${maskUrl}")`;
    this.glassLayer.style.maskImage = cssMask;
    (this.glassLayer.style as CSSStyleDeclaration & { webkitMaskImage?: string }).webkitMaskImage = cssMask;
    this.sheenLayer.style.maskImage = cssMask;
    (this.sheenLayer.style as CSSStyleDeclaration & { webkitMaskImage?: string }).webkitMaskImage = cssMask;

    if (this.supportsSvgBackdrop && this.dispImgEl && this.specImgEl) {
      this.dispImgData.data.set(buffers.disp);
      this.dispCtx?.putImageData(this.dispImgData, 0, 0);
      this.specImgData.data.set(buffers.spec);
      this.specCtx?.putImageData(this.specImgData, 0, 0);

      this.dispImgEl.setAttribute("href", this.dispCanvas.toDataURL("image/png"));
      this.specImgEl.setAttribute("href", this.specCanvas.toDataURL("image/png"));

      // Alternate tiny epsilon so Blink invalidates and composites fresh feDisplacementMap pixels
      this.parityFlip = !this.parityFlip;
      const eps = this.parityFlip ? 0.002 : 0;
      const maxSafe = Math.max(8, Math.min(this.opts.width, this.opts.height) * 0.85);
      const dispSpread = Math.min(0.24, this.opts.aberration * 0.12);
      const { scaleR, scaleG, scaleB } = computeChromaticScales(
        this.maxDisp * this.opts.refractionScale,
        maxSafe,
        dispSpread
      );
      this.mapElR?.setAttribute("scale", (scaleR + eps).toFixed(3));
      this.mapElG?.setAttribute("scale", (scaleG + eps).toFixed(3));
      this.mapElB?.setAttribute("scale", (scaleB + eps).toFixed(3));
    }

    const groups = countConnectedDropletGroups(this.droplets, this.opts.smoothK);
    if (groups !== this.lastGroupCount) {
      this.lastGroupCount = groups;
      this.opts.onMergeChange?.(groups, this.droplets.length);
    }
  }

  private startLoop(): void {
    if (this.isDestroyed || this.rafId !== null) return;
    this.lastTs = performance.now();
    const tick = (now: number) => {
      if (this.isDestroyed) {
        this.rafId = null;
        return;
      }
      const dt = Math.min((now - this.lastTs) / 1000, 0.032);
      this.lastTs = now;
      this.elapsedSec += dt;

      const moving = stepDropletPhysics(this.droplets, dt, {
        boundsWidth: this.opts.width,
        boundsHeight: this.opts.height,
        mode: this.opts.motionMode,
        timeSec: this.elapsedSec,
        smoothK: this.opts.smoothK,
        cohesion: this.opts.cohesion,
        draggedId: this.draggedId,
      });

      this.syncHandlesDOM();
      this.renderOpticalFrame();

      if (moving || this.draggedId || this.opts.motionMode === "orbit") {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  setMotionMode(mode: MetaballMotionMode): void {
    this.opts.motionMode = mode;
    this.startLoop();
  }

  setSmoothK(smoothK: number): void {
    this.opts.smoothK = Math.max(6, smoothK);
    this.renderOpticalFrame();
    if (this.opts.motionMode === "free") {
      this.startLoop();
    }
  }

  setCohesion(cohesion: number): void {
    this.opts.cohesion = MathUtils.clamp(cohesion, 0, 1);
    this.startLoop();
  }

  addDroplet(x?: number, y?: number, r?: number): MetaballDroplet {
    const id = `d${Date.now().toString(36)}-${this.droplets.length + 1}`;
    const radius = r ?? Math.round(28 + (this.droplets.length % 3) * 8);
    const angle = this.droplets.length * 1.9;
    const cx = x ?? this.opts.width * 0.5 + Math.cos(angle) * 68;
    const cy = y ?? this.opts.height * 0.5 + Math.sin(angle) * 34;
    const droplet: MetaballDroplet = {
      id,
      x: cx,
      y: cy,
      vx: 0,
      vy: 0,
      tx: cx,
      ty: cy,
      r: radius,
      phase: angle,
    };
    this.droplets.push(droplet);
    this.syncHandlesDOM();
    this.renderOpticalFrame();
    this.startLoop();
    return droplet;
  }

  removeDroplet(): boolean {
    if (this.droplets.length <= 2) return false;
    this.droplets.pop();
    this.syncHandlesDOM();
    this.renderOpticalFrame();
    return true;
  }

  resetDroplets(): void {
    this.droplets = this.initialInputs.map((d, idx) => ({
      id: d.id ?? `d${idx + 1}`,
      x: d.x,
      y: d.y,
      vx: 0,
      vy: 0,
      tx: d.x,
      ty: d.y,
      r: d.r ?? 40,
      phase: idx * ((Math.PI * 2) / Math.max(1, this.initialInputs.length)),
      label: d.label,
    }));
    this.syncHandlesDOM();
    this.renderOpticalFrame();
    this.startLoop();
  }

  updateOptions(next: Partial<MetaballClusterOptions>): void {
    let rebuildSvg = false;
    let rebuildProf = false;

    if (next.smoothK !== undefined) {
      this.opts.smoothK = Math.max(6, next.smoothK);
    }
    if (next.cohesion !== undefined) {
      this.opts.cohesion = MathUtils.clamp(next.cohesion, 0, 1);
    }
    if (next.motionMode !== undefined) {
      this.opts.motionMode = next.motionMode;
    }
    if (next.refractiveIndex !== undefined) {
      this.opts.refractiveIndex = MathUtils.clamp(next.refractiveIndex, 1, 3);
      rebuildProf = true;
    }
    if (next.glassThickness !== undefined) {
      this.opts.glassThickness = MathUtils.clamp(next.glassThickness, 16, 300);
      rebuildProf = true;
    }
    if (next.bezelWidth !== undefined) {
      this.opts.bezelWidth = MathUtils.clamp(next.bezelWidth, 4, 80);
      rebuildProf = true;
    }
    if (next.refractionScale !== undefined) {
      this.opts.refractionScale = MathUtils.clamp(next.refractionScale, 0, 4.5);
    }
    if (next.specularAlpha !== undefined) {
      this.opts.specularAlpha = MathUtils.clamp(next.specularAlpha, 0, 1.35);
      this.specAlphaEl?.setAttribute("slope", String(this.opts.specularAlpha));
    }
    if (next.aberration !== undefined) {
      this.opts.aberration = MathUtils.clamp(next.aberration, 0, 3);
    }
    if (next.blur !== undefined) {
      this.opts.blur = MathUtils.clamp(next.blur, 0, 40);
      rebuildSvg = true;
    }
    if (next.saturation !== undefined) {
      this.opts.saturation = MathUtils.clamp(next.saturation, 0, 4);
      rebuildSvg = true;
    }
    if (next.brightness !== undefined) {
      this.opts.brightness = MathUtils.clamp(next.brightness, 0.2, 2);
      rebuildSvg = true;
    }

    if (rebuildProf) this.rebuildProfile();
    if (rebuildSvg) this.buildSvgFilter();
    this.renderOpticalFrame();
    this.startLoop();
  }

  getDroplets(): readonly MetaballDroplet[] {
    return this.droplets;
  }

  getGroupCount(): number {
    return countConnectedDropletGroups(this.droplets, this.opts.smoothK);
  }

  destroy(): void {
    this.isDestroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.root.removeEventListener("pointermove", this.onPointerMoveBound);
    window.removeEventListener("pointerup", this.onPointerUpBound);
    window.removeEventListener("pointercancel", this.onPointerUpBound);
    this.root.removeEventListener("pointerleave", this.onArenaLeaveBound);
    this.svgEl?.remove();
    this.svgEl = null;
    this.root.remove();
    this.handles.clear();
  }
}
