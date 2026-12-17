/**
 * LiquidGlassInput
 *
 * Refractive search pill input whose bezel specular highlight and subtle inner
 * accent glow intensify smoothly on focus via spring physics, with an embedded
 * clear button and pointer-tracking rim specular highlights.
 */

import type {
  InputOptions,
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync } from "./filters.ts";
import { Spring } from "../core/Spring.ts";

const SP_FOCUS = [520, 40] as const;
const SP_SCALE = [900, 56] as const;
const SP_REFR = [180, 14] as const;

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

interface InternalInputConfig {
  value: string;
  placeholder: string;
  width: number;
  height: number;
  accentColor: string;
  clearable: boolean;
  disabled: boolean;
  focusScale: number;
  focusSpecularBoost: number;
  shortcutHint: string;
  refractiveIndex: number;
  glassThickness: number;
  bezelWidth: number;
  refractionScale: number;
  specularAlpha: number;
  aberration: number;
  ariaLabel: string;
  onInput: (value: string) => void;
  onSubmit: (value: string) => void;
  onClear: () => void;
  onFocusChange: (focused: boolean) => void;
}

export class LiquidGlassInput {
  private readonly cfg: InternalInputConfig;
  private value: string;
  private isFocused = false;
  private isHovered = false;
  private isDestroyed = false;

  private spFocus: Spring;
  private spScale: Spring;
  private spRefr: Spring;

  private shell!: HTMLElement;
  private lensEl!: HTMLElement;
  private rimEl!: HTMLElement;
  private iconEl!: HTMLElement;
  private inputEl!: HTMLInputElement;
  private hintEl!: HTMLElement;
  private clearBtn!: HTMLButtonElement;

  private filter?: FilterCacheResult;
  private filterBuildToken = 0;
  private rafId: number | null = null;

  private static _useBackdrop: boolean | null = null;
  private static get useBackdrop(): boolean {
    if (this._useBackdrop === null) {
      const t = document.createElement("div");
      t.style.backdropFilter = "url(#test)";
      this._useBackdrop =
        !!(window as any).chrome && t.style.backdropFilter.includes("url");
    }
    return this._useBackdrop;
  }

  private static _injectStyles(): void {
    if (document.getElementById("lg-input-base-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-input-base-styles";
    style.textContent = `
      .lg-input-field {
        flex: 1;
        min-width: 0;
        border: none;
        outline: none;
        background: transparent;
        color: #FFFFFF;
        font: 500 14px/1.2 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        letter-spacing: 0.01em;
        caret-color: #FFFFFF;
      }
      .lg-input-field::placeholder {
        color: rgba(255, 255, 255, 0.48);
      }
      .lg-input-field::-webkit-search-cancel-button {
        -webkit-appearance: none;
      }
      .lg-input-clear {
        appearance: none;
        border: none;
        width: 26px;
        height: 26px;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.14);
        color: rgba(255, 255, 255, 0.85);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        flex-shrink: 0;
        transition:
          opacity 0.18s ease,
          transform 0.22s cubic-bezier(0.16, 1, 0.3, 1),
          background-color 0.15s ease;
      }
      .lg-input-clear:hover {
        background: rgba(255, 255, 255, 0.24);
        color: #FFFFFF;
      }
      .lg-input-clear:focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.8);
        outline-offset: 2px;
      }
    `;
    document.head.appendChild(style);
  }

  constructor(
    private readonly container: HTMLElement,
    options: InputOptions = {}
  ) {
    this.cfg = {
      value: options.value ?? "",
      placeholder: options.placeholder ?? "Search optical surfaces...",
      width: options.width ?? 360,
      height: options.height ?? 54,
      accentColor: options.accentColor ?? "#818cf8",
      clearable: options.clearable ?? true,
      disabled: options.disabled ?? false,
      focusScale: options.focusScale ?? 1.02,
      focusSpecularBoost: options.focusSpecularBoost ?? 0.35,
      shortcutHint: options.shortcutHint ?? "⌘K",
      refractiveIndex: options.refractiveIndex ?? 1.65,
      glassThickness: options.glassThickness ?? 85,
      bezelWidth: options.bezelWidth ?? 22,
      refractionScale: options.refractionScale ?? 1.3,
      specularAlpha: options.specularAlpha ?? 0.5,
      aberration: options.aberration ?? 0.45,
      ariaLabel: options.ariaLabel ?? "Search",
      onInput: options.onInput ?? (() => {}),
      onSubmit: options.onSubmit ?? (() => {}),
      onClear: options.onClear ?? (() => {}),
      onFocusChange: options.onFocusChange ?? (() => {}),
    };

    this.value = this.cfg.value;
    this.spFocus = new Spring(0, ...SP_FOCUS);
    this.spScale = new Spring(1, ...SP_SCALE);
    this.spRefr = new Spring(0.85, ...SP_REFR);

    LiquidGlassInput._injectStyles();
    this._buildDOM();
    this._syncClearAndHint();
    this._buildFilter();
    this._bindEvents();
  }

  private _buildDOM(): void {
    const { width, height, placeholder, disabled, ariaLabel, shortcutHint } =
      this.cfg;
    const radius = height / 2;

    css(this.container, {
      position: "relative",
      display: "inline-block",
      boxSizing: "content-box",
      maxWidth: "100%",
    });

    this.container.innerHTML = "";

    const shell = document.createElement("div");
    shell.className = "lg-input-shell";
    css(shell, {
      position: "relative",
      width: `${width}px`,
      maxWidth: "100%",
      height: `${height}px`,
      borderRadius: `${radius}px`,
      overflow: "hidden",
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: `0 ${Math.max(14, Math.round(height * 0.34))}px`,
      boxSizing: "border-box",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.11) 0%, rgba(14,16,28,0.34) 100%)",
      boxShadow:
        "0 14px 34px rgba(0, 0, 0, 0.38), inset 0 1px 1px rgba(255, 255, 255, 0.48), inset 0 -1px 1px rgba(0, 0, 0, 0.22)",
      isolation: "isolate",
      cursor: disabled ? "not-allowed" : "text",
      opacity: disabled ? "0.55" : "1",
      willChange: "transform, box-shadow",
    });

    const lensEl = document.createElement("div");
    lensEl.setAttribute("aria-hidden", "true");
    css(lensEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "1",
    });
    if (!LiquidGlassInput.useBackdrop) {
      lensEl.style.backdropFilter = "blur(12px) saturate(160%) brightness(1.06)";
      (lensEl.style as any).webkitBackdropFilter =
        "blur(12px) saturate(160%) brightness(1.06)";
    }

    const rimEl = document.createElement("div");
    rimEl.setAttribute("aria-hidden", "true");
    css(rimEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
      border: "1px solid rgba(255, 255, 255, 0.22)",
      background:
        "radial-gradient(circle at 50% 10%, rgba(255,255,255,0.24) 0%, rgba(255,255,255,0.04) 45%, transparent 78%)",
    });

    const iconEl = document.createElement("span");
    iconEl.setAttribute("aria-hidden", "true");
    iconEl.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="7" r="4.8"/><line x1="10.6" y1="10.6" x2="14.2" y2="14.2"/></svg>';
    css(iconEl, {
      position: "relative",
      zIndex: "3",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      color: "rgba(255, 255, 255, 0.65)",
      transition: "color 0.2s ease, transform 0.24s cubic-bezier(0.16, 1, 0.3, 1)",
      flexShrink: "0",
      pointerEvents: "none",
    });

    const inputEl = document.createElement("input");
    inputEl.type = "search";
    inputEl.className = "lg-input-field";
    inputEl.value = this.value;
    inputEl.placeholder = placeholder;
    inputEl.disabled = disabled;
    inputEl.setAttribute("aria-label", ariaLabel);
    inputEl.style.position = "relative";
    inputEl.style.zIndex = "3";

    const hintEl = document.createElement("span");
    hintEl.textContent = shortcutHint;
    css(hintEl, {
      position: "relative",
      zIndex: "3",
      font: "500 11.5px/1 'JetBrains Mono', ui-monospace, monospace",
      color: "rgba(255, 255, 255, 0.42)",
      letterSpacing: "0.02em",
      pointerEvents: "none",
      transition: "opacity 0.16s ease",
      flexShrink: "0",
    });

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "lg-input-clear";
    clearBtn.setAttribute("aria-label", "Clear input");
    clearBtn.innerHTML =
      '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="2.5" y1="2.5" x2="9.5" y2="9.5"/><line x1="9.5" y1="2.5" x2="2.5" y2="9.5"/></svg>';
    clearBtn.style.position = "relative";
    clearBtn.style.zIndex = "3";

    const placeholderSvg = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg"
    );
    placeholderSvg.setAttribute("aria-hidden", "true");
    css(placeholderSvg as unknown as HTMLElement, {
      position: "absolute",
      width: "0",
      height: "0",
      overflow: "hidden",
    });

    shell.append(
      lensEl,
      rimEl,
      iconEl,
      inputEl,
      hintEl,
      clearBtn,
      placeholderSvg
    );
    this.container.appendChild(shell);

    this.shell = shell;
    this.lensEl = lensEl;
    this.rimEl = rimEl;
    this.iconEl = iconEl;
    this.inputEl = inputEl;
    this.hintEl = hintEl;
    this.clearBtn = clearBtn;
  }

  private _syncClearAndHint(): void {
    const hasVal = this.value.length > 0;
    const showClear = this.cfg.clearable && hasVal && !this.cfg.disabled;
    this.clearBtn.style.opacity = showClear ? "1" : "0";
    this.clearBtn.style.transform = showClear ? "scale(1)" : "scale(0.65)";
    this.clearBtn.style.pointerEvents = showClear ? "auto" : "none";
    this.clearBtn.style.display = this.cfg.clearable ? "inline-flex" : "none";
    this.clearBtn.tabIndex = showClear ? 0 : -1;

    const showHint =
      Boolean(this.cfg.shortcutHint) && !hasVal && !this.isFocused;
    this.hintEl.style.display =
      this.cfg.shortcutHint && !showClear ? "inline" : "none";
    this.hintEl.style.opacity = showHint ? "1" : "0";
  }

  private async _buildFilter(): Promise<void> {
    const token = ++this.filterBuildToken;
    const W = Math.max(120, Math.round(this.cfg.width));
    const H = Math.max(32, Math.round(this.cfg.height));
    const R = H / 2;

    const opts: ResolvedSurfaceFilterOptions = {
      shape: "pill",
      domeCurvature: 2.5,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: this.cfg.bezelWidth,
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 2.2, saturation: 1.75, brightness: 1.05 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeEl = Object.assign(document.createElement("div"), {
      style: { borderRadius: `${R}px` },
      getBoundingClientRect: () => ({
        width: W,
        height: H,
        top: 0,
        left: 0,
        right: W,
        bottom: H,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }),
      getAttribute: () => null,
    }) as unknown as HTMLElement;

    const result = await buildGlassFilterAsync(fakeEl, opts);
    if (this.isDestroyed || token !== this.filterBuildToken) {
      result.svg.remove();
      return;
    }

    this.filter?.svg.remove();
    this.filter = result;

    const placeholder = this.shell.querySelector("svg");
    if (placeholder) placeholder.replaceWith(result.svg);
    else this.shell.appendChild(result.svg);

    if (LiquidGlassInput.useBackdrop) {
      const ref = `url(#${result.id})`;
      this.lensEl.style.backdropFilter = ref;
      (this.lensEl.style as any).webkitBackdropFilter = ref;
    }
    this._kick();
  }

  private _kick(): void {
    if (!this.rafId && !this.isDestroyed) {
      this.rafId = requestAnimationFrame(() => this._loop());
    }
  }

  private _loop(): void {
    const dt = Math.min(0.032, 1 / 60);
    const f = this.spFocus.update(dt);
    const sc = this.spScale.update(dt);
    const refr = this.spRefr.update(dt);

    const clampedF = Math.max(0, Math.min(1.2, f));
    this.shell.style.transform = `scale(${sc.toFixed(4)})`;

    const glowAlpha = (0.28 * clampedF).toFixed(3);
    const outerGlow = (0.22 * clampedF).toFixed(3);
    this.shell.style.boxShadow =
      `0 16px 38px rgba(0,0,0,0.42), ` +
      `0 0 ${Math.round(28 * clampedF)}px color-mix(in srgb, ${this.cfg.accentColor} ${Math.round(
        Number(outerGlow) * 100
      )}%, transparent), ` +
      `inset 0 1px 1px rgba(255,255,255,${(0.48 + 0.28 * clampedF).toFixed(
        3
      )}), ` +
      `inset 0 0 22px color-mix(in srgb, ${this.cfg.accentColor} ${Math.round(
        Number(glowAlpha) * 100
      )}%, transparent)`;

    this.rimEl.style.borderColor = `color-mix(in srgb, ${this.cfg.accentColor} ${Math.round(
      55 * clampedF
    )}%, rgba(255,255,255,${(0.22 + 0.26 * clampedF).toFixed(3)}))`;

    if (this.filter) {
      const liveSpec = Math.min(
        1,
        this.cfg.specularAlpha + this.cfg.focusSpecularBoost * clampedF
      );
      this.filter.setSpecularAlpha(liveSpec);

      const maxSafe = this.filter.maxSafeScale;
      const softClamp = (raw: number) => maxSafe * Math.tanh(raw / maxSafe);
      const baseScale = softClamp(
        this.filter.maxDisp * this.cfg.refractionScale * refr
      );
      this.filter.mapElG?.setAttribute("scale", baseScale.toFixed(3));
      if (this.filter.isChromatic) {
        const dispSpread = Math.min(0.06, this.cfg.aberration * 0.03);
        this.filter.mapElR?.setAttribute(
          "scale",
          (baseScale * (1 - dispSpread)).toFixed(3)
        );
        this.filter.mapElB?.setAttribute(
          "scale",
          softClamp(baseScale * (1 + dispSpread)).toFixed(3)
        );
      }
    }

    const settled =
      this.spFocus.isSettled() &&
      this.spScale.isSettled() &&
      this.spRefr.isSettled();

    this.rafId =
      settled || this.isDestroyed
        ? null
        : requestAnimationFrame(() => this._loop());
  }

  private _bindEvents(): void {
    this.shell.addEventListener("pointerdown", (e) => {
      if (this.isDestroyed || this.cfg.disabled) return;
      if (e.target !== this.clearBtn && !this.clearBtn.contains(e.target as Node)) {
        this.inputEl.focus();
      }
      this.spScale.setTarget(0.985);
      this._kick();
    });

    const restoreScale = () => {
      if (this.isDestroyed) return;
      this.spScale.setTarget(this.isFocused ? this.cfg.focusScale : 1);
      this._kick();
    };
    this.shell.addEventListener("pointerup", restoreScale);
    this.shell.addEventListener("pointerenter", () => {
      if (this.isDestroyed) return;
      this.isHovered = true;
      if (!this.isFocused) {
        this.spRefr.setTarget(1.02);
        this._kick();
      }
    });
    this.shell.addEventListener("pointerleave", () => {
      if (this.isDestroyed) return;
      this.isHovered = false;
      restoreScale();
      if (!this.isFocused) {
        this.spRefr.setTarget(0.85);
        this.filter?.setSpecularLight(0.35, -0.75);
        this._kick();
      }
    });

    this.shell.addEventListener("pointermove", (e: PointerEvent) => {
      if (!this.filter || this.isDestroyed) return;
      const rect = this.shell.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      this.filter.setSpecularLight(nx * 0.85, ny * 0.65 - 0.35);
      this.rimEl.style.background = `radial-gradient(circle at ${(
        50 +
        nx * 35
      ).toFixed(1)}% 10%, rgba(255,255,255,${
        this.isFocused ? "0.34" : "0.24"
      }) 0%, rgba(255,255,255,0.04) 45%, transparent 78%)`;
    });

    this.inputEl.addEventListener("focus", () => {
      if (this.isDestroyed) return;
      this.isFocused = true;
      this.spFocus.setTarget(1);
      this.spScale.setTarget(this.cfg.focusScale);
      this.spRefr.setTarget(1.15);
      this.iconEl.style.color = this.cfg.accentColor;
      this.iconEl.style.transform = "scale(1.08)";
      this._syncClearAndHint();
      this.cfg.onFocusChange(true);
      this._kick();
    });

    this.inputEl.addEventListener("blur", () => {
      if (this.isDestroyed) return;
      this.isFocused = false;
      this.spFocus.setTarget(0);
      this.spScale.setTarget(1);
      this.spRefr.setTarget(this.isHovered ? 1.02 : 0.85);
      this.iconEl.style.color = "rgba(255, 255, 255, 0.65)";
      this.iconEl.style.transform = "scale(1)";
      this._syncClearAndHint();
      this.cfg.onFocusChange(false);
      this._kick();
    });

    this.inputEl.addEventListener("input", () => {
      if (this.isDestroyed) return;
      this.value = this.inputEl.value;
      this.cfg.value = this.value;
      this.spRefr.setValue(1.24);
      this.spRefr.setTarget(this.isFocused ? 1.15 : 0.85);
      this._syncClearAndHint();
      this.cfg.onInput(this.value);
      this._kick();
    });

    this.inputEl.addEventListener("keydown", (e: KeyboardEvent) => {
      if (this.isDestroyed) return;
      if (e.key === "Enter") {
        this.spScale.setValue(0.98);
        this.spScale.setTarget(this.isFocused ? this.cfg.focusScale : 1);
        this.cfg.onSubmit(this.value);
        this._kick();
      } else if (e.key === "Escape" && this.value.length > 0 && this.cfg.clearable) {
        e.preventDefault();
        this.clear();
      }
    });

    this.clearBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (this.isDestroyed || this.cfg.disabled) return;
      this.clear();
      this.inputEl.focus();
    });
  }

  getValue(): string {
    return this.value;
  }

  setValue(next: string): void {
    if (this.isDestroyed) return;
    this.value = next;
    this.cfg.value = next;
    this.inputEl.value = next;
    this._syncClearAndHint();
  }

  clear(): void {
    if (this.isDestroyed) return;
    this.setValue("");
    this.spRefr.setValue(1.3);
    this.spRefr.setTarget(this.isFocused ? 1.15 : 0.85);
    this.cfg.onInput("");
    this.cfg.onClear();
    this._kick();
  }

  focus(): void {
    if (!this.isDestroyed) this.inputEl.focus();
  }

  updateOptions(partial: Partial<InputOptions>): void {
    if (this.isDestroyed) return;
    let rebuildFilter = false;

    if (partial.value !== undefined) this.setValue(partial.value);
    if (partial.placeholder !== undefined) {
      this.cfg.placeholder = partial.placeholder;
      this.inputEl.placeholder = partial.placeholder;
    }
    if (partial.width !== undefined && partial.width !== this.cfg.width) {
      this.cfg.width = partial.width;
      this.shell.style.width = `${partial.width}px`;
      this.filter?.syncBounds(partial.width, this.cfg.height);
    }
    if (partial.height !== undefined && partial.height !== this.cfg.height) {
      this.cfg.height = partial.height;
      this.shell.style.height = `${partial.height}px`;
      this.shell.style.borderRadius = `${partial.height / 2}px`;
      this.shell.style.padding = `0 ${Math.max(
        14,
        Math.round(partial.height * 0.34)
      )}px`;
      rebuildFilter = true;
    }
    if (partial.accentColor !== undefined) {
      this.cfg.accentColor = partial.accentColor;
      if (this.isFocused) this.iconEl.style.color = partial.accentColor;
    }
    if (partial.clearable !== undefined) {
      this.cfg.clearable = partial.clearable;
      this._syncClearAndHint();
    }
    if (partial.disabled !== undefined) {
      this.cfg.disabled = partial.disabled;
      this.inputEl.disabled = partial.disabled;
      this.shell.style.cursor = partial.disabled ? "not-allowed" : "text";
      this.shell.style.opacity = partial.disabled ? "0.55" : "1";
      this._syncClearAndHint();
    }
    if (partial.focusScale !== undefined) {
      this.cfg.focusScale = partial.focusScale;
      if (this.isFocused) this.spScale.setTarget(partial.focusScale);
    }
    if (partial.focusSpecularBoost !== undefined)
      this.cfg.focusSpecularBoost = partial.focusSpecularBoost;
    if (partial.shortcutHint !== undefined) {
      this.cfg.shortcutHint = partial.shortcutHint;
      this.hintEl.textContent = partial.shortcutHint;
      this._syncClearAndHint();
    }
    if (partial.ariaLabel !== undefined) {
      this.cfg.ariaLabel = partial.ariaLabel;
      this.inputEl.setAttribute("aria-label", partial.ariaLabel);
    }
    if (partial.onInput !== undefined) this.cfg.onInput = partial.onInput;
    if (partial.onSubmit !== undefined) this.cfg.onSubmit = partial.onSubmit;
    if (partial.onClear !== undefined) this.cfg.onClear = partial.onClear;
    if (partial.onFocusChange !== undefined)
      this.cfg.onFocusChange = partial.onFocusChange;

    const opticsChanged =
      (partial.refractiveIndex !== undefined &&
        partial.refractiveIndex !== this.cfg.refractiveIndex) ||
      (partial.glassThickness !== undefined &&
        partial.glassThickness !== this.cfg.glassThickness) ||
      (partial.bezelWidth !== undefined &&
        partial.bezelWidth !== this.cfg.bezelWidth) ||
      (partial.aberration !== undefined &&
        partial.aberration !== this.cfg.aberration);

    if (partial.refractiveIndex !== undefined)
      this.cfg.refractiveIndex = partial.refractiveIndex;
    if (partial.glassThickness !== undefined)
      this.cfg.glassThickness = partial.glassThickness;
    if (partial.bezelWidth !== undefined) this.cfg.bezelWidth = partial.bezelWidth;
    if (partial.refractionScale !== undefined)
      this.cfg.refractionScale = partial.refractionScale;
    if (partial.specularAlpha !== undefined)
      this.cfg.specularAlpha = partial.specularAlpha;
    if (partial.aberration !== undefined) this.cfg.aberration = partial.aberration;
    if (opticsChanged) rebuildFilter = true;

    if (rebuildFilter) this._buildFilter();
    this._kick();
  }

  destroy(): void {
    this.isDestroyed = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.filter?.svg.remove();
    this.container.innerHTML = "";
  }
}
