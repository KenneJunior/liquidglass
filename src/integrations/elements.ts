/**
 * Auto-hydrating Custom HTML Elements (<liquid-glass>, <liquid-glass-card>,
 * <liquid-glass-pill>, <liquid-glass-circle>, <liquid-glass-button>,
 * <liquid-glass-metaballs>) and declarative `[data-lg]` MutationObserver hydration.
 */

import type {
  ButtonOptions,
  ButtonSize,
  ButtonVariant,
  GlassShape,
  LiquidGlassOptions,
  MetaballClusterOptions,
} from "../types/Types.ts";
import type { MetaballMotionMode } from "../core/MetaballUtils.ts";
import { LiquidGlass } from "../api/api.ts";
import type { LiquidGlassButton } from "../components/button.ts";
import type { LiquidGlassMetaballCluster } from "../effects/MetaballCluster.ts";

import {
  parseBoolAttr,
  parseNumAttr,
  parseSurfaceAttributes,
} from "./attributes.ts";

export { parseSurfaceAttributes };

const SURFACE_OBSERVED_ATTRIBUTES = [
  "shape",
  "refractive-index",
  "glass-thickness",
  "bezel-width",
  "refraction-scale",
  "specular-alpha",
  "aberration",
  "max-tilt",
  "tilt-stiffness",
  "tilt-damping",
  "magnetic-pull",
  "caustics",
  "blur",
  "saturation",
  "brightness",
  "grain",
  "corner-smoothing",
  "dome-curvature",
  "elasticity",
  "hover-glow",
] as const;

const BaseHTMLElement: typeof HTMLElement =
  typeof HTMLElement !== "undefined"
    ? HTMLElement
    : (class {} as unknown as typeof HTMLElement);

export class LiquidGlassHostElement extends BaseHTMLElement {
  static get observedAttributes(): readonly string[] {
    return SURFACE_OBSERVED_ATTRIBUTES;
  }

  protected getDefaultShape(): GlassShape {
    return "auto";
  }

  protected applyDefaultHostStyles(): void {
    const shape = this.getDefaultShape();
    const s = this.style;
    if (!s.display && getComputedStyle(this).display === "inline") {
      s.display = shape === "card" ? "flex" : "inline-flex";
    }
    if (!s.alignItems) s.alignItems = "center";
    if (!s.justifyContent) s.justifyContent = "center";
    if (!s.position || getComputedStyle(this).position === "static") {
      s.position = "relative";
    }
    if (!s.borderRadius && getComputedStyle(this).borderRadius === "0px") {
      s.borderRadius =
        shape === "circle" ? "50%" : shape === "pill" ? "9999px" : "24px";
    }
    const bg = getComputedStyle(this).backgroundColor;
    if (!s.background && (!bg || bg === "rgba(0, 0, 0, 0)" || bg === "transparent")) {
      s.background = "rgba(255, 255, 255, 0.06)";
    }
    if (!s.border && getComputedStyle(this).borderTopWidth === "0px") {
      s.border = "1px solid rgba(255, 255, 255, 0.16)";
    }
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.applyDefaultHostStyles();
    const opts = parseSurfaceAttributes(this, this.getDefaultShape());
    const shape = opts.shape ?? this.getDefaultShape();
    if (shape === "circle") {
      LiquidGlass.initCircle(this, opts);
    } else if (shape === "pill") {
      LiquidGlass.initPill(this, opts);
    } else if (shape === "card") {
      LiquidGlass.initCard(this, opts);
    } else {
      LiquidGlass.init(this, opts);
    }
  }

  attributeChangedCallback(): void {
    if (!this.isConnected) return;
    const opts = parseSurfaceAttributes(this, this.getDefaultShape());
    LiquidGlass.instances.get(this)?.updateOptions(opts);
  }

  disconnectedCallback(): void {
    LiquidGlass.destroy(this);
  }
}

export class LiquidGlassCardElement extends LiquidGlassHostElement {
  protected override getDefaultShape(): GlassShape {
    return "card";
  }
}

export class LiquidGlassPillElement extends LiquidGlassHostElement {
  protected override getDefaultShape(): GlassShape {
    return "pill";
  }
}

export class LiquidGlassCircleElement extends LiquidGlassHostElement {
  protected override getDefaultShape(): GlassShape {
    return "circle";
  }
}

export class LiquidGlassButtonElement extends BaseHTMLElement {
  private _instance: LiquidGlassButton | null = null;
  private _mount: HTMLSpanElement | null = null;
  private _initialLabel = "";

  static get observedAttributes(): readonly string[] {
    return [
      "label",
      "variant",
      "size",
      "accent-color",
      "pill",
      "loading",
      "disabled",
      "refractive-index",
      "aberration",
    ];
  }

  private _readOptions(): ButtonOptions {
    const variantRaw = this.getAttribute("variant");
    const variant: ButtonVariant =
      variantRaw === "primary" ||
      variantRaw === "accent" ||
      variantRaw === "danger" ||
      variantRaw === "glass"
        ? variantRaw
        : "glass";
    const sizeRaw = this.getAttribute("size");
    const size: ButtonSize =
      sizeRaw === "sm" || sizeRaw === "lg" || sizeRaw === "md" ? sizeRaw : "md";

    return {
      label: this.getAttribute("label") ?? (this._initialLabel || "Refract"),
      variant,
      size,
      accentColor: this.getAttribute("accent-color") ?? undefined,
      pill: parseBoolAttr(this, "pill", true),
      loading: parseBoolAttr(this, "loading", false),
      disabled: parseBoolAttr(this, "disabled", false),
      refractiveIndex: parseNumAttr(this, "refractive-index"),
      aberration: parseNumAttr(this, "aberration"),
      onClick: (event) => {
        this.dispatchEvent(
          new CustomEvent("lg-click", { bubbles: true, detail: { event } })
        );
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    if (!this._initialLabel && !this.hasAttribute("label")) {
      this._initialLabel = (this.textContent ?? "").trim();
      this.textContent = "";
    }
    this.style.display = "inline-block";
    if (!this._mount) {
      this._mount = document.createElement("span");
      this._mount.style.display = "inline-block";
      this.appendChild(this._mount);
    }
    this._instance?.destroy();
    this._instance = LiquidGlass.createButton(this._mount, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

export class LiquidGlassMetaballsElement extends BaseHTMLElement {
  private _instance: LiquidGlassMetaballCluster | null = null;

  static get observedAttributes(): readonly string[] {
    return [
      "width",
      "height",
      "smooth-k",
      "motion-mode",
      "cohesion",
      "refractive-index",
      "refraction-scale",
      "specular-alpha",
      "aberration",
    ];
  }

  private _readOptions(): MetaballClusterOptions {
    const modeRaw = this.getAttribute("motion-mode");
    const motionMode: MetaballMotionMode =
      modeRaw === "orbit" ||
      modeRaw === "coalesce" ||
      modeRaw === "scatter" ||
      modeRaw === "free"
        ? modeRaw
        : "free";
    return {
      width: parseNumAttr(this, "width") ?? 420,
      height: parseNumAttr(this, "height") ?? 220,
      smoothK: parseNumAttr(this, "smooth-k") ?? 34,
      motionMode,
      cohesion: parseNumAttr(this, "cohesion") ?? 0.4,
      refractiveIndex: parseNumAttr(this, "refractive-index") ?? 1.85,
      refractionScale: parseNumAttr(this, "refraction-scale") ?? 1.65,
      specularAlpha: parseNumAttr(this, "specular-alpha") ?? 0.8,
      aberration: parseNumAttr(this, "aberration") ?? 0.75,
      onMergeChange: (groups, total) => {
        this.dispatchEvent(
          new CustomEvent("lg-merge-change", {
            bubbles: true,
            detail: { groups, total },
          })
        );
      },
    };
  }

  connectedCallback(): void {
    if (typeof document === "undefined") return;
    this.style.display = "block";
    this._instance?.destroy();
    this._instance = LiquidGlass.createMetaballCluster(this, this._readOptions());
  }

  attributeChangedCallback(): void {
    if (!this._instance || !this.isConnected) return;
    this._instance.updateOptions(this._readOptions());
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }
}

let _elementsDefined = false;

/**
 * Register Liquid Glass Web Components (`<liquid-glass>`, `<liquid-glass-card>`,
 * `<liquid-glass-pill>`, `<liquid-glass-circle>`, `<liquid-glass-button>`,
 * and `<liquid-glass-metaballs>`). Safe to call multiple times.
 */
export function defineLiquidGlassElements(): void {
  if (_elementsDefined || typeof customElements === "undefined") return;
  _elementsDefined = true;

  const registry: Array<[string, CustomElementConstructor]> = [
    ["liquid-glass", LiquidGlassHostElement],
    ["liquid-glass-card", LiquidGlassCardElement],
    ["liquid-glass-pill", LiquidGlassPillElement],
    ["liquid-glass-circle", LiquidGlassCircleElement],
    ["liquid-glass-button", LiquidGlassButtonElement],
    ["liquid-glass-metaballs", LiquidGlassMetaballsElement],
  ];

  for (const [tag, ctor] of registry) {
    if (!customElements.get(tag)) {
      customElements.define(tag, ctor);
    }
  }
}

/**
 * Hydrate all declarative `[data-lg]` elements inside `root` immediately and watch
 * for dynamically added/removed nodes via MutationObserver.
 * Returns a cleanup callback to disconnect observation.
 */
export function enableAutoHydration(
  root: HTMLElement = typeof document !== "undefined"
    ? document.body
    : (null as unknown as HTMLElement)
): () => void {
  if (typeof document === "undefined" || !root) return () => {};

  defineLiquidGlassElements();

  const hydrateNode = (node: Element) => {
    if (!(node instanceof HTMLElement)) return;
    if (node.tagName.startsWith("LIQUID-GLASS")) return;
    if (!node.hasAttribute("data-lg")) return;
    const opts = parseSurfaceAttributes(node, "auto");
    const shape = opts.shape ?? "auto";
    if (shape === "circle") LiquidGlass.initCircle(node, opts);
    else if (shape === "pill") LiquidGlass.initPill(node, opts);
    else if (shape === "card") LiquidGlass.initCard(node, opts);
    else LiquidGlass.init(node, opts);
  };

  if (root.hasAttribute("data-lg")) hydrateNode(root);
  root.querySelectorAll("[data-lg]").forEach(hydrateNode);

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach((n) => {
        if (n instanceof Element) {
          hydrateNode(n);
          n.querySelectorAll("[data-lg]").forEach(hydrateNode);
        }
      });
      m.removedNodes.forEach((n) => {
        if (n instanceof HTMLElement) {
          if (LiquidGlass.instances.has(n)) LiquidGlass.destroy(n);
          n.querySelectorAll<HTMLElement>("[data-lg-surface]").forEach((child) => {
            if (LiquidGlass.instances.has(child)) LiquidGlass.destroy(child);
          });
        }
      });
    }
  });

  observer.observe(root, { childList: true, subtree: true });
  return () => observer.disconnect();
}
