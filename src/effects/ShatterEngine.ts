import type { ShatterOptions } from "../types/Types.ts";
import { MathUtils } from "../core/Mathutils.ts";
import { isEcoTierActive } from "../core/PerformanceUtils.ts";
import { shouldDisableShardBackdropFilter } from "../core/RuntimeScheduler.ts";
import {
  buildCrackLines,
  buildShapeBoundaryPolygon,
  clampImpactPoint,
  computeVoronoiCells,
  generateImpactSeeds,
  generateMicroSplinters,
  initializeShardStates,
  resolveShatterMode,
  stepMicroSplinters,
  stepShardPhysics,
  toClipPathPolygon,
  type CrackSegment,
  type MicroSplinter,
  type Point2D,
  type ShardMotionConfig,
  type ShardPhysicsState,
  type ShatterMode,
  type VoronoiCell,
} from "../core/ShatterUtils.ts";

const SVG_NS = "http://www.w3.org/2000/svg";
const MAX_ACTIVE_SHATTERS = 2;

interface ResolvedShatterOptions {
  shardCount: number;
  scattered: boolean;
  mode: ShatterMode;
  velocity: number;
  gravity: number;
  damping: number;
  drag: number;
  spinMax: number;
  depth3d: number;
  crackDuration: number;
  fadeDelay: number;
  fadeDuration: number;
  edgeShimmer: boolean;
  edgeShimmerColor: string;
  chromaticEdge: boolean;
  splinters: boolean;
  preserveContent: boolean;
  hideOrigin: boolean;
  easing: string;
  origin?: { x: number; y: number };
  seed?: number;
  onComplete?: () => void;
}

interface ShardRenderHandle {
  state: ShardPhysicsState;
  root: HTMLDivElement;
  sheen: HTMLDivElement;
  glintStroke: SVGPathElement | null;
  lastGlint: number;
}

interface ActiveOriginState {
  count: number;
  origVisibility: string;
  origPointerEvents: string;
}

const activeOrigins = new WeakMap<HTMLElement, ActiveOriginState>();

interface ActiveShatterEntry {
  cancel: () => void;
}

const activeShatters: ActiveShatterEntry[] = [];

function registerActiveShatter(entry: ActiveShatterEntry): void {
  while (activeShatters.length >= MAX_ACTIVE_SHATTERS) {
    const oldest = activeShatters.shift();
    oldest?.cancel();
  }
  activeShatters.push(entry);
}

function unregisterActiveShatter(entry: ActiveShatterEntry): void {
  const idx = activeShatters.indexOf(entry);
  if (idx !== -1) activeShatters.splice(idx, 1);
}

export class ShatterEngine {
  public static async shatter(
    element: HTMLElement,
    event: MouseEvent | PointerEvent | null,
    options: ShatterOptions = {}
  ): Promise<void> {
    const rect = element.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) {
      options.onComplete?.();
      return;
    }

    const opts = ShatterEngine._applyDefaults(options);
    const impact = ShatterEngine._calculateImpactPoint(event, opts, rect);
    const seedSalt =
      opts.seed !== undefined
        ? opts.seed | 0
        : ((performance.now() * 1000) ^ (Math.random() * 0xffffffff)) | 0;

    const cs = getComputedStyle(element);
    const borderRadius = MathUtils.parseRadius(element, rect.width, rect.height);
    const boundary = buildShapeBoundaryPolygon(
      rect.width,
      rect.height,
      borderRadius,
      7
    );
    const seeds = generateImpactSeeds(
      rect.width,
      rect.height,
      opts.shardCount,
      impact,
      boundary,
      seedSalt
    );
    const cells = computeVoronoiCells(
      seeds,
      boundary,
      impact,
      rect.width,
      rect.height
    );

    if (cells.length === 0) {
      opts.onComplete?.();
      return;
    }

    const cracks = buildCrackLines(
      cells,
      impact,
      rect.width,
      rect.height,
      seedSalt
    );

    const reducedMotion = ShatterEngine._prefersReducedMotion();

    // Manage overlapping shatters safely so visibility/pointerEvents never get stuck
    ShatterEngine._applyOriginStartState(element, opts, reducedMotion);

    const container = ShatterEngine._createContainer(rect);
    let cancelled = false;
    let cancelLoop: (() => void) | null = null;
    const entry: ActiveShatterEntry = {
      cancel: () => {
        if (cancelled) return;
        cancelled = true;
        cancelLoop?.();
        container.remove();
      },
    };
    registerActiveShatter(entry);

    ShatterEngine._spawnImpactVfx(container, rect, impact, opts, reducedMotion);
    const crackOverlay = ShatterEngine._createCrackWebOverlay(
      container,
      rect,
      cracks,
      opts
    );

    if (reducedMotion) {
      await ShatterEngine._runReducedMotionSequence(
        crackOverlay,
        container,
        opts,
        (fn) => {
          cancelLoop = fn;
        }
      );
      unregisterActiveShatter(entry);
      ShatterEngine._restoreOriginEndState(element, opts);
      opts.onComplete?.();
      return;
    }

    const motionConfig: ShardMotionConfig = {
      mode: opts.mode,
      velocity: opts.velocity,
      gravity: opts.gravity,
      drag: opts.drag,
      spinMax: opts.spinMax,
      depth3d: opts.depth3d,
      crackDurationMs: opts.crackDuration,
      fadeDelayMs: opts.fadeDelay,
      fadeDurationMs: opts.fadeDuration,
      totalDurationMs: opts.crackDuration + opts.fadeDelay + opts.fadeDuration + 420,
      viewportW: window.innerWidth || 1440,
      viewportH: window.innerHeight || 900,
    };

    const states = initializeShardStates(cells, impact, motionConfig, seedSalt);
    const contentTemplate = opts.preserveContent
      ? ShatterEngine._buildContentCloneTemplate(element, cs)
      : null;
    const isLightBg = ShatterEngine._detectLightBackdrop(element);

    const handles = ShatterEngine._buildShardElements(
      states,
      rect,
      cs,
      container,
      opts,
      contentTemplate,
      isLightBg
    );

    const splinterLayer = opts.splinters
      ? ShatterEngine._createSplinterCanvas(container, rect, motionConfig.mode)
      : null;
    const splinters = opts.splinters
      ? generateMicroSplinters(
          impact,
          rect.width,
          rect.height,
          opts.mode === "explosive"
            ? 34
            : opts.mode === "crumble"
              ? 14
              : 24,
          opts.velocity,
          opts.mode,
          seedSalt
        )
      : [];

    await ShatterEngine._runPhysicsLoop(
      handles,
      crackOverlay,
      splinterLayer,
      splinters,
      container,
      motionConfig,
      opts,
      (fn) => {
        cancelLoop = fn;
      },
      () => cancelled
    );

    unregisterActiveShatter(entry);
    ShatterEngine._restoreOriginEndState(element, opts);
    opts.onComplete?.();
  }

  private static _applyDefaults(options: ShatterOptions): ResolvedShatterOptions {
    const mode = resolveShatterMode(options.mode, options.scattered ?? true);
    const isExplosive = mode === "explosive";
    const isCrumble = mode === "crumble";
    const defaultVelocity = isExplosive ? 680 : isCrumble ? 260 : 560;
    const defaultGravity = isExplosive ? 760 : isCrumble ? 620 : 840;
    const defaultShards = isExplosive ? 22 : isCrumble ? 18 : 16;

    return {
      shardCount: MathUtils.clamp(Math.round(options.shardCount ?? defaultShards), 4, 36),
      scattered: !isCrumble,
      mode,
      velocity: Math.max(80, options.velocity ?? defaultVelocity),
      gravity: Math.max(0, options.gravity ?? defaultGravity),
      damping: options.damping ?? 14,
      drag: MathUtils.clamp(options.drag ?? (isExplosive ? 1.55 : 1.75), 0.2, 8),
      spinMax: Math.max(0, options.spinMax ?? (isExplosive ? 95 : 78)),
      depth3d: MathUtils.clamp(options.depth3d ?? (isExplosive ? 1.3 : 1.05), 0, 1.6),
      crackDuration: MathUtils.clamp(options.crackDuration ?? (isCrumble ? 115 : 85), 0, 300),
      fadeDelay: Math.max(0, options.fadeDelay ?? (isCrumble ? 440 : 380)),
      fadeDuration: Math.max(140, options.fadeDuration ?? (isCrumble ? 520 : 500)),
      edgeShimmer: options.edgeShimmer ?? true,
      edgeShimmerColor: options.edgeShimmerColor ?? "rgba(255,255,255,0.92)",
      chromaticEdge: options.chromaticEdge ?? true,
      splinters: options.splinters ?? true,
      preserveContent: options.preserveContent ?? true,
      hideOrigin: options.hideOrigin ?? true,
      easing: options.easing ?? "cubic-bezier(0.16, 1, 0.3, 1)",
      origin: options.origin,
      seed: options.seed,
      onComplete: options.onComplete,
    };
  }

  private static _prefersReducedMotion(): boolean {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  private static _calculateImpactPoint(
    event: MouseEvent | PointerEvent | null,
    opts: ResolvedShatterOptions,
    rect: DOMRect
  ): Point2D {
    const raw: Point2D = {
      x: opts.origin?.x ?? (event ? event.clientX - rect.left : rect.width * 0.5),
      y: opts.origin?.y ?? (event ? event.clientY - rect.top : rect.height * 0.5),
    };
    return clampImpactPoint(raw, rect.width, rect.height);
  }

  private static _detectLightBackdrop(element: HTMLElement): boolean {
    if (typeof document === "undefined") return false;
    const body = document.body;
    if (body?.dataset?.stageBackdrop === "light") return true;
    const theme =
      element.closest?.("[data-theme]")?.getAttribute("data-theme") ||
      document.documentElement?.getAttribute("data-theme");
    return theme === "light";
  }

  private static _applyOriginStartState(
    element: HTMLElement,
    opts: ResolvedShatterOptions,
    reducedMotion: boolean
  ): void {
    const existing = activeOrigins.get(element);
    if (opts.hideOrigin) {
      if (!existing) {
        activeOrigins.set(element, {
          count: 1,
          origVisibility: element.style.visibility,
          origPointerEvents: element.style.pointerEvents,
        });
      } else {
        existing.count++;
      }
      element.style.visibility = "hidden";
      element.style.pointerEvents = "none";
      return;
    }

    // When hideOrigin is false (e.g. interactive playground demo), smoothly hide the
    // origin card right on fracture and reform it gracefully as shards disperse.
    // This eliminates double-vision text/borders while keeping the element interactive!
    if (!reducedMotion && typeof element.animate === "function") {
      // Cancel any previous shatter reform animation on the same element
      element.getAnimations?.().forEach((anim) => {
        if ((anim as Animation & { id?: string }).id === "lg-shatter-origin") {
          anim.cancel();
        }
      });
      const totalMs = Math.max(
        780,
        opts.crackDuration + opts.fadeDelay + opts.fadeDuration * 0.95
      );
      const anim = element.animate(
        [
          { opacity: 0, transform: "scale(0.96)", filter: "brightness(1.2)" },
          { opacity: 0, transform: "scale(0.94)", filter: "blur(6px)", offset: 0.72 },
          { opacity: 0.78, transform: "scale(1.012)", filter: "blur(1px)", offset: 0.9 },
          { opacity: 1, transform: "scale(1)", filter: "blur(0px)" },
        ],
        {
          duration: totalMs,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        }
      ) as Animation & { id?: string };
      anim.id = "lg-shatter-origin";
    }
  }

  private static _restoreOriginEndState(
    element: HTMLElement,
    opts: ResolvedShatterOptions
  ): void {
    if (!opts.hideOrigin) return;
    const state = activeOrigins.get(element);
    if (!state) return;
    state.count--;
    if (state.count <= 0) {
      element.style.visibility = state.origVisibility;
      element.style.pointerEvents = state.origPointerEvents;
      activeOrigins.delete(element);
    }
  }

  // ── Container & Impact VFX ──────────────────────────────────────────

  private static _createContainer(rect: DOMRect): HTMLDivElement {
    const container = document.createElement("div");
    container.className = "lg-shatter-layer";
    Object.assign(container.style, {
      position: "fixed",
      top: `${rect.top}px`,
      left: `${rect.left}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      pointerEvents: "none",
      zIndex: "9999",
      overflow: "visible",
    });
    document.body.appendChild(container);
    return container;
  }

  private static _spawnImpactVfx(
    container: HTMLDivElement,
    rect: DOMRect,
    impact: Point2D,
    opts: ResolvedShatterOptions,
    reducedMotion: boolean
  ): void {
    const maxR = Math.hypot(rect.width, rect.height);
    const coreSize = Math.max(90, Math.min(180, maxR * 0.56));

    // 1. Tight hot optical starburst flash at click epicenter
    const flash = document.createElement("div");
    Object.assign(flash.style, {
      position: "absolute",
      left: `${impact.x - coreSize * 0.5}px`,
      top: `${impact.y - coreSize * 0.5}px`,
      width: `${coreSize}px`,
      height: `${coreSize}px`,
      borderRadius: "50%",
      background:
        "radial-gradient(circle, rgba(255,255,255,0.88) 0%, rgba(186,230,253,0.48) 18%, rgba(167,139,250,0.16) 42%, transparent 66%)",
      mixBlendMode: "screen",
      pointerEvents: "none",
      zIndex: "8",
      willChange: "transform, opacity",
    });
    container.appendChild(flash);
    flash.animate(
      [
        { opacity: 0.95, transform: "scale(0.14)" },
        { opacity: 0.72, transform: "scale(0.68)", offset: 0.28 },
        { opacity: 0, transform: "scale(1.45)" },
      ],
      { duration: reducedMotion ? 220 : 240, easing: opts.easing, fill: "forwards" }
    ).onfinish = () => flash.remove();

    // 2. Primary acoustic shockwave ring
    const ringSize = Math.max(120, maxR * 0.92);
    const ring = document.createElement("div");
    Object.assign(ring.style, {
      position: "absolute",
      left: `${impact.x - ringSize * 0.5}px`,
      top: `${impact.y - ringSize * 0.5}px`,
      width: `${ringSize}px`,
      height: `${ringSize}px`,
      borderRadius: "50%",
      border: "1.6px solid rgba(255,255,255,0.82)",
      boxShadow:
        "0 0 18px rgba(125,211,252,0.52), inset 0 0 14px rgba(232,121,249,0.3)",
      pointerEvents: "none",
      zIndex: "7",
      willChange: "transform, opacity",
    });
    container.appendChild(ring);
    ring.animate(
      [
        { opacity: 0.95, transform: "scale(0.06)", borderWidth: "2.4px" },
        { opacity: 0.55, transform: "scale(0.62)", borderWidth: "1.4px", offset: 0.45 },
        { opacity: 0, transform: "scale(1.22)", borderWidth: "0.4px" },
      ],
      { duration: reducedMotion ? 320 : 440, easing: "cubic-bezier(0.12, 0.85, 0.22, 1)", fill: "forwards" }
    ).onfinish = () => ring.remove();

    if (reducedMotion) return;

    // 3. Secondary softer chromatic dispersion pulse ring
    const ring2 = document.createElement("div");
    Object.assign(ring2.style, {
      position: "absolute",
      left: `${impact.x - ringSize * 0.5}px`,
      top: `${impact.y - ringSize * 0.5}px`,
      width: `${ringSize}px`,
      height: `${ringSize}px`,
      borderRadius: "50%",
      border: "1px solid rgba(125,211,252,0.6)",
      pointerEvents: "none",
      zIndex: "6",
      willChange: "transform, opacity",
    });
    container.appendChild(ring2);
    ring2.animate(
      [
        { opacity: 0, transform: "scale(0.04)" },
        { opacity: 0.65, transform: "scale(0.26)", offset: 0.16 },
        { opacity: 0, transform: "scale(1.5)" },
      ],
      { duration: 540, delay: 40, easing: "cubic-bezier(0.14, 0.8, 0.25, 1)", fill: "forwards" }
    ).onfinish = () => ring2.remove();

    // 4. Crisp 4-point diffraction star glint right at click point
    const flare = document.createElementNS(SVG_NS, "svg");
    const flareSize = Math.max(84, Math.min(144, maxR * 0.42));
    flare.setAttribute("viewBox", "0 0 100 100");
    Object.assign(flare.style, {
      position: "absolute",
      left: `${impact.x - flareSize * 0.5}px`,
      top: `${impact.y - flareSize * 0.5}px`,
      width: `${flareSize}px`,
      height: `${flareSize}px`,
      pointerEvents: "none",
      zIndex: "9",
      overflow: "visible",
      mixBlendMode: "screen",
    });
    const rays = document.createElementNS(SVG_NS, "path");
    rays.setAttribute(
      "d",
      "M50,4 L51.4,48.6 L96,50 L51.4,51.4 L50,96 L48.6,51.4 L4,50 L48.6,48.6 Z"
    );
    rays.setAttribute("fill", "rgba(255,255,255,0.94)");
    flare.appendChild(rays);
    container.appendChild(flare);
    flare.animate(
      [
        { opacity: 0, transform: "scale(0.25) rotate(-12deg)" },
        { opacity: 1, transform: "scale(1.05) rotate(6deg)", offset: 0.22 },
        { opacity: 0, transform: "scale(1.42) rotate(22deg)" },
      ],
      { duration: 280, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" }
    ).onfinish = () => flare.remove();
  }

  private static _createCrackWebOverlay(
    container: HTMLDivElement,
    rect: DOMRect,
    cracks: CrackSegment[],
    opts: ResolvedShatterOptions
  ): SVGSVGElement {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${rect.width} ${rect.height}`);
    Object.assign(svg.style, {
      position: "absolute",
      inset: "0",
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      pointerEvents: "none",
      zIndex: "5",
      overflow: "visible",
    });

    const crackMs = Math.max(45, opts.crackDuration);
    const drawLines = (
      stroke: string,
      widthBase: number,
      extraOpacity: number,
      offsetX = 0,
      offsetY = 0
    ) => {
      for (const seg of cracks) {
        const len = Math.max(1, Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1));
        const line = document.createElementNS(SVG_NS, "line");
        line.setAttribute("x1", (seg.x1 + offsetX).toFixed(2));
        line.setAttribute("y1", (seg.y1 + offsetY).toFixed(2));
        line.setAttribute("x2", (seg.x2 + offsetX).toFixed(2));
        line.setAttribute("y2", (seg.y2 + offsetY).toFixed(2));
        line.setAttribute("stroke", stroke);
        line.setAttribute(
          "stroke-width",
          (seg.kind === "primary" ? widthBase * 1.25 : seg.kind === "ring" ? widthBase * 0.85 : widthBase).toFixed(2)
        );
        line.setAttribute("stroke-linecap", "round");
        line.setAttribute("stroke-dasharray", len.toFixed(2));
        line.setAttribute("stroke-dashoffset", len.toFixed(2));
        line.setAttribute("opacity", String(extraOpacity));
        svg.appendChild(line);

        if (typeof line.animate === "function") {
          const delay = seg.order * crackMs * 0.52;
          const dur = Math.max(36, crackMs * 0.52);
          line.animate(
            [
              { strokeDashoffset: len, opacity: extraOpacity },
              { strokeDashoffset: 0, opacity: extraOpacity },
            ],
            {
              duration: dur,
              delay,
              easing: "cubic-bezier(0.2, 0.9, 0.3, 1)",
              fill: "forwards",
            }
          );
        } else {
          line.setAttribute("stroke-dashoffset", "0");
        }
      }
    };

    // Dark glass depth seam underneath + blazing white specular fracture line on top
    drawLines("rgba(10, 14, 30, 0.52)", 2.2, 0.82, 0.5, 0.6);
    if (opts.chromaticEdge) {
      drawLines("rgba(125, 211, 252, 0.68)", 1.15, 0.68, -0.55, -0.35);
    }
    drawLines("rgba(255, 255, 255, 0.95)", 1.15, 0.98);

    container.appendChild(svg);
    return svg;
  }

  // ── Content Clone & Shard Construction ──────────────────────────────

  private static _buildContentCloneTemplate(
    element: HTMLElement,
    cs: CSSStyleDeclaration
  ): HTMLDivElement | null {
    const wrapper = document.createElement("div");
    wrapper.setAttribute("aria-hidden", "true");
    Object.assign(wrapper.style, {
      position: "absolute",
      inset: "0",
      display: cs.display === "inline" ? "inline-flex" : cs.display,
      flexDirection: cs.flexDirection,
      alignItems: cs.alignItems,
      justifyContent: cs.justifyContent,
      gap: cs.gap,
      padding: cs.padding,
      color: cs.color,
      fontFamily: cs.fontFamily,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      fontStyle: cs.fontStyle,
      letterSpacing: cs.letterSpacing,
      lineHeight: cs.lineHeight,
      textAlign: cs.textAlign,
      textTransform: cs.textTransform,
      textShadow: cs.textShadow,
      whiteSpace: cs.whiteSpace,
      pointerEvents: "none",
      userSelect: "none",
    });

    let hasVisibleContent = false;
    element.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        if ((node.textContent || "").trim().length > 0) {
          wrapper.appendChild(document.createTextNode(node.textContent || ""));
          hasVisibleContent = true;
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as HTMLElement;
      // Skip internal optical/SVG filter layers and ripples to avoid duplicate IDs or artifacts
      if (
        el.classList.contains("liquid-glass-inner") ||
        el.classList.contains("lg-ripple") ||
        el.classList.contains("lg-shatter-layer") ||
        el.classList.contains("lg-caustic-layer") ||
        el.classList.contains("lg-specular-layer") ||
        el.getAttribute("aria-hidden") === "true" && el.tagName === "SVG"
      ) {
        return;
      }
      if (el.tagName === "SVG" && el.querySelector("filter")) return;
      const clone = el.cloneNode(true) as HTMLElement;
      ShatterEngine._stripIds(clone);
      wrapper.appendChild(clone);
      hasVisibleContent = true;
    });

    return hasVisibleContent ? wrapper : null;
  }

  private static _stripIds(el: Element): void {
    if (el.hasAttribute("id")) el.removeAttribute("id");
    el.querySelectorAll("[id]").forEach((child) => child.removeAttribute("id"));
  }

  private static _resolveShardBackdropFilter(cs: CSSStyleDeclaration): string {
    const raw = cs.backdropFilter || "";
    if (!raw || raw === "none" || raw.includes("url(")) {
      // Whole-card SVG displacement filters don't track spinning 3D shards cleanly.
      // Use a crisp crystal-clear optical backdrop so background artwork shines vividly through shards.
      return "blur(4px) saturate(1.75) brightness(1.04) contrast(1.04)";
    }
    return raw;
  }

  private static _buildCutPaths(cell: VoronoiCell): {
    cutPath: string;
    outerPath: string;
    fullPath: string;
  } {
    const verts = cell.vertices;
    const n = verts.length;
    const cutParts: string[] = [];
    const outerParts: string[] = [];
    const fullParts: string[] = [];

    for (let i = 0; i < n; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % n];
      const cmd = `M${a.x.toFixed(2)},${a.y.toFixed(2)}L${b.x.toFixed(2)},${b.y.toFixed(2)}`;
      if (cell.edgeIsCut[i]) {
        cutParts.push(cmd);
      } else {
        outerParts.push(cmd);
      }
      fullParts.push(
        i === 0
          ? `M${a.x.toFixed(2)},${a.y.toFixed(2)}`
          : `L${a.x.toFixed(2)},${a.y.toFixed(2)}`
      );
    }

    return {
      cutPath: cutParts.join(""),
      outerPath: outerParts.join(""),
      fullPath: fullParts.join("") + "Z",
    };
  }

  private static _buildShardElements(
    states: ShardPhysicsState[],
    rect: DOMRect,
    cs: CSSStyleDeclaration,
    container: HTMLDivElement,
    opts: ResolvedShatterOptions,
    contentTemplate: HTMLDivElement | null,
    isLightBg: boolean
  ): ShardRenderHandle[] {
    const isCoarsePointer =
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(pointer: coarse)").matches);
    const disableBackdropFilter = shouldDisableShardBackdropFilter({
      isEco: isEcoTierActive(),
      shardCount: states.length,
      isCoarsePointer,
    });
    const backdropFilter = disableBackdropFilter
      ? ""
      : ShatterEngine._resolveShardBackdropFilter(cs);
    const baseBg =
      cs.backgroundColor && cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent"
        ? cs.backgroundColor
        : isLightBg
          ? disableBackdropFilter
            ? "rgba(255, 255, 255, 0.24)"
            : "rgba(255, 255, 255, 0.14)"
          : disableBackdropFilter
            ? "rgba(255, 255, 255, 0.08)"
            : "rgba(255, 255, 255, 0.03)";

    // Crystal-clear dielectric tint: ultra-sheer center so background artwork refracts cleanly through every shard
    const bodyTint = disableBackdropFilter
      ? isLightBg
        ? "linear-gradient(138deg, rgba(255,255,255,0.40) 0%, rgba(226,238,255,0.14) 44%, rgba(148,163,184,0.12) 72%, rgba(255,255,255,0.28) 100%)"
        : "linear-gradient(138deg, rgba(255,255,255,0.24) 0%, rgba(186,230,253,0.08) 36%, rgba(8,14,32,0.20) 70%, rgba(255,255,255,0.15) 100%)"
      : isLightBg
        ? "linear-gradient(138deg, rgba(255,255,255,0.28) 0%, rgba(226,238,255,0.06) 44%, rgba(148,163,184,0.08) 72%, rgba(255,255,255,0.18) 100%)"
        : "linear-gradient(138deg, rgba(255,255,255,0.13) 0%, rgba(186,230,253,0.025) 36%, rgba(8,14,32,0.14) 70%, rgba(255,255,255,0.08) 100%)";

    const shimmerStroke = opts.edgeShimmerColor;
    const handles: ShardRenderHandle[] = [];

    for (const state of states) {
      const { cell } = state;
      const root = document.createElement("div");
      const clipPath = toClipPathPolygon(cell.vertices, rect.width, rect.height);

      Object.assign(root.style, {
        position: "absolute",
        inset: "0",
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        clipPath,
        WebkitClipPath: clipPath,
        backgroundColor: baseBg,
        backgroundImage:
          cs.backgroundImage && cs.backgroundImage !== "none"
            ? `${bodyTint}, ${cs.backgroundImage}`
            : bodyTint,
        backgroundSize: `${rect.width}px ${rect.height}px`,
        backgroundPosition: "0 0",
        ...(backdropFilter
          ? { backdropFilter, WebkitBackdropFilter: backdropFilter }
          : {}),
        transformOrigin: `${cell.centroid.x.toFixed(2)}px ${cell.centroid.y.toFixed(2)}px`,
        willChange: "transform, opacity",
        pointerEvents: "none",
        backfaceVisibility: "visible",
      });

      // Cloned visual text/icon layer so card typography literally breaks apart
      if (contentTemplate) {
        root.appendChild(contentTemplate.cloneNode(true));
      }

      // Razor-narrow dynamic specular ribbon that flashes across the glass as its 3D face catches overhead light
      const sheen = document.createElement("div");
      Object.assign(sheen.style, {
        position: "absolute",
        inset: "-24%",
        background:
          "linear-gradient(118deg, transparent 36%, rgba(255,255,255,0.16) 46%, rgba(232,246,255,0.68) 50%, rgba(255,255,255,0.14) 54%, transparent 64%)",
        mixBlendMode: "screen",
        opacity: "0.06",
        pointerEvents: "none",
        willChange: "opacity, transform",
      });
      root.appendChild(sheen);

      // Exact polygon SVG edge bevels: crisp internal depth wall + fine prismatic dispersion + laser-sharp Fresnel rim
      let glintStroke: SVGPathElement | null = null;
      if (opts.edgeShimmer || opts.chromaticEdge) {
        const { cutPath, outerPath } = ShatterEngine._buildCutPaths(cell);
        const edgeSvg = document.createElementNS(SVG_NS, "svg");
        edgeSvg.setAttribute("viewBox", `0 0 ${rect.width} ${rect.height}`);
        Object.assign(edgeSvg.style, {
          position: "absolute",
          inset: "0",
          width: `${rect.width}px`,
          height: `${rect.height}px`,
          pointerEvents: "none",
          overflow: "visible",
        });

        const addPath = (
          d: string,
          stroke: string,
          strokeWidth: number,
          opacity: number,
          tx = 0,
          ty = 0
        ): SVGPathElement | null => {
          if (!d) return null;
          const p = document.createElementNS(SVG_NS, "path");
          p.setAttribute("d", d);
          p.setAttribute("fill", "none");
          p.setAttribute("stroke", stroke);
          p.setAttribute("stroke-width", String(strokeWidth));
          p.setAttribute("stroke-linecap", "round");
          p.setAttribute("stroke-linejoin", "round");
          p.setAttribute("opacity", String(opacity));
          if (tx !== 0 || ty !== 0) {
            p.setAttribute("transform", `translate(${tx} ${ty})`);
          }
          edgeSvg.appendChild(p);
          return p;
        };

        // Crisp internal thickness shadow along broken cut edges
        if (cutPath) {
          addPath(
            cutPath,
            isLightBg ? "rgba(15, 23, 42, 0.36)" : "rgba(4, 8, 22, 0.72)",
            3.2,
            0.9
          );
        }

        // Fine prismatic optical dispersion fringes along cut edges
        if (opts.chromaticEdge && cutPath) {
          addPath(cutPath, "rgba(56, 189, 248, 0.92)", 1.75, 0.72, -0.95, -0.55);
          addPath(cutPath, "rgba(232, 121, 249, 0.85)", 1.65, 0.58, 0.95, 0.55);
        }

        // Outer intact bezel rim highlight
        if (outerPath && opts.edgeShimmer) {
          addPath(
            outerPath,
            isLightBg ? "rgba(255, 255, 255, 0.9)" : "rgba(255, 255, 255, 0.56)",
            1.7,
            0.88
          );
        }

        // Razor-bright dynamic specular bevel along fractured interior edges
        if (cutPath && opts.edgeShimmer) {
          glintStroke = addPath(cutPath, shimmerStroke, 1.85, 0.88);
        }

        root.appendChild(edgeSvg);
      }

      container.appendChild(root);
      handles.push({
        state,
        root,
        sheen,
        glintStroke,
        lastGlint: -1,
      });
    }

    return handles;
  }

  // ── Micro-Splinter & Diamond Dust Canvas ────────────────────────────

  private static _createSplinterCanvas(
    container: HTMLDivElement,
    rect: DOMRect,
    mode: ShatterMode
  ): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; padX: number; padY: number } | null {
    const padX = mode === "crumble" ? 90 : 280;
    const padY = mode === "crumble" ? 130 : 300;
    const canvas = document.createElement("canvas");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const totalW = rect.width + padX * 2;
    const totalH = rect.height + padY * 2;
    canvas.width = Math.round(totalW * dpr);
    canvas.height = Math.round(totalH * dpr);
    Object.assign(canvas.style, {
      position: "absolute",
      left: `${-padX}px`,
      top: `${-padY}px`,
      width: `${totalW}px`,
      height: `${totalH}px`,
      pointerEvents: "none",
      zIndex: "10",
    });

    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    container.appendChild(canvas);
    return { canvas, ctx, padX, padY };
  }

  private static _renderSplinters(
    layer: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; padX: number; padY: number },
    splinters: MicroSplinter[],
    elapsedMs: number,
    crackDurationMs: number
  ): void {
    const { ctx, padX, padY } = layer;
    const w = layer.canvas.clientWidth || parseFloat(layer.canvas.style.width) || 0;
    const h = layer.canvas.clientHeight || parseFloat(layer.canvas.style.height) || 0;
    ctx.clearRect(0, 0, w, h);

    // Wait until initial crack energy peaks before firing micro-splinters
    if (elapsedMs < crackDurationMs * 0.45) return;

    ctx.save();
    ctx.translate(padX, padY);

    for (const p of splinters) {
      if (p.life >= p.maxLife) continue;
      const t = p.life / p.maxLife;
      const fade = t < 0.1 ? t / 0.1 : Math.pow(1 - (t - 0.1) / 0.9, 1.5);
      const twinkle = 0.45 + 0.55 * Math.pow(Math.abs(Math.sin(p.tilt + p.sparklePhase)), 1.8);
      const alpha = fade * twinkle;
      if (alpha <= 0.02) continue;

      const fill =
        p.tint === "cyan"
          ? `rgba(186, 230, 253, ${alpha.toFixed(3)})`
          : p.tint === "violet"
            ? `rgba(240, 171, 252, ${alpha.toFixed(3)})`
            : `rgba(255, 255, 255, ${alpha.toFixed(3)})`;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      const scaleX = Math.max(0.18, Math.abs(Math.cos(p.tilt)));
      ctx.scale(scaleX, 1);

      if (p.aspect > 0.85) {
        // Diamond dust sparkle mote
        const s = p.size;
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.42, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.42, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        // Razor triangular glass splinter
        const len = p.size;
        const hw = p.size * p.aspect;
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(len, 0);
        ctx.lineTo(-len * 0.6, hw);
        ctx.lineTo(-len * 0.35, -hw * 0.85);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }

    ctx.restore();
  }

  // ── Animation Loops ─────────────────────────────────────────────────

  private static _runReducedMotionSequence(
    crackOverlay: SVGSVGElement,
    container: HTMLDivElement,
    opts: ResolvedShatterOptions,
    onCancel?: (cancel: () => void) => void
  ): Promise<void> {
    return new Promise((resolve) => {
      const dur = Math.min(480, opts.crackDuration + 320);
      let done = false;
      let t2: number | null = null;
      const finish = () => {
        if (done) return;
        done = true;
        window.clearTimeout(t1);
        if (t2 !== null) window.clearTimeout(t2);
        container.remove();
        resolve();
      };
      const t1 = window.setTimeout(() => {
        if (done) return;
        crackOverlay.style.transition = `opacity ${dur}ms ease`;
        crackOverlay.style.opacity = "0";
        t2 = window.setTimeout(finish, dur);
      }, 120);
      onCancel?.(finish);
    });
  }

  private static _runPhysicsLoop(
    handles: ShardRenderHandle[],
    crackOverlay: SVGSVGElement,
    splinterLayer: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; padX: number; padY: number } | null,
    splinters: MicroSplinter[],
    container: HTMLDivElement,
    config: ShardMotionConfig,
    opts: ResolvedShatterOptions,
    onCancel?: (cancel: () => void) => void,
    isCancelled?: () => boolean
  ): Promise<void> {
    return new Promise((resolve) => {
      const startTs = performance.now();
      let lastTs = startTs;
      let crackHidden = false;
      let splinterAlive = splinterLayer !== null && splinters.length > 0;
      let rafId: number | null = null;
      let finished = false;
      const maxElapsedMs = config.crackDurationMs + config.fadeDelayMs + config.fadeDurationMs + 500;

      const finish = () => {
        if (finished) return;
        finished = true;
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        container.remove();
        resolve();
      };

      onCancel?.(finish);

      const loop = (ts: number) => {
        rafId = null;
        if (finished || isCancelled?.()) {
          finish();
          return;
        }
        const elapsedMs = ts - startTs;
        const dtSec = Math.min((ts - lastTs) / 1000, 0.032);
        lastTs = ts;

        // Fade out the crack-web SVG cleanly the moment shards break apart
        if (!crackHidden && elapsedMs >= config.crackDurationMs) {
          crackHidden = true;
          crackOverlay.style.transition = "opacity 160ms ease-out";
          crackOverlay.style.opacity = "0";
        }

        let anyVisible = false;
        for (const h of handles) {
          const s = h.state;
          stepShardPhysics(s, elapsedMs, dtSec, config);

          if (s.opacity > 0.005) {
            anyVisible = true;
            h.root.style.transform =
              `perspective(950px) translate3d(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px, ${s.z.toFixed(2)}px) ` +
              `rotateX(${s.rx.toFixed(2)}deg) rotateY(${s.ry.toFixed(2)}deg) rotateZ(${s.rz.toFixed(2)}deg) ` +
              `scale(${s.scale.toFixed(4)})`;
            h.root.style.opacity = s.opacity.toFixed(3);

            // Update dynamic specular reflection glint smoothly when delta is noticeable
            if (Math.abs(s.glint - h.lastGlint) > 0.015) {
              h.lastGlint = s.glint;
              const sheenOpacity = 0.03 + s.glint * 0.62;
              const shift = (s.rx + s.ry) * 0.55;
              h.sheen.style.opacity = sheenOpacity.toFixed(3);
              h.sheen.style.transform = `translate(${shift.toFixed(1)}%, ${(shift * 0.6).toFixed(1)}%)`;
              if (h.glintStroke) {
                h.glintStroke.setAttribute("opacity", (0.58 + s.glint * 0.42).toFixed(3));
                h.glintStroke.setAttribute("stroke-width", (1.45 + s.glint * 1.15).toFixed(2));
              }
            }
          } else if (h.root.style.opacity !== "0") {
            h.root.style.opacity = "0";
          }
        }

        if (splinterLayer && splinterAlive && elapsedMs >= config.crackDurationMs * 0.45) {
          splinterAlive = stepMicroSplinters(splinters, dtSec, opts.gravity, opts.drag);
          ShatterEngine._renderSplinters(splinterLayer, splinters, elapsedMs, config.crackDurationMs);
        }

        if ((anyVisible || splinterAlive) && elapsedMs < maxElapsedMs) {
          rafId = requestAnimationFrame(loop);
        } else {
          finish();
        }
      };

      rafId = requestAnimationFrame(loop);
    });
  }
}
