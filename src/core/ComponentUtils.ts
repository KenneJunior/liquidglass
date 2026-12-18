/**
 * Pure configuration, geometry, and state helpers for LiquidGlassButton,
 * LiquidGlassToast, LiquidGlassModal, and playground stage backdrops.
 *
 * Kept DOM-free so component state, stacking, and layout math can be
 * thoroughly unit-tested in Node.
 */

export type ButtonVariant = "glass" | "primary" | "accent" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export type ToastTone = "info" | "success" | "warn" | "error";
export type ToastPosition =
  | "top-right"
  | "top-center"
  | "bottom-right"
  | "bottom-center";

export type ModalSize = "sm" | "md" | "lg";

export type StageBackdropMode = "dark" | "light" | "text" | "image";

export interface ButtonSizeMetrics {
  height: number;
  paddingX: number;
  fontSize: number;
  iconSize: number;
  gap: number;
  radius: number;
}

export const BUTTON_SIZE_METRICS: Record<ButtonSize, ButtonSizeMetrics> = {
  sm: { height: 38, paddingX: 16, fontSize: 12.5, iconSize: 13, gap: 7, radius: 19 },
  md: { height: 48, paddingX: 22, fontSize: 14, iconSize: 15, gap: 9, radius: 24 },
  lg: { height: 58, paddingX: 28, fontSize: 15.5, iconSize: 17, gap: 10, radius: 29 },
};

export function resolveButtonMetrics(
  size: ButtonSize = "md",
  customRadius?: number,
  pill = true
): ButtonSizeMetrics {
  const base = BUTTON_SIZE_METRICS[size] ?? BUTTON_SIZE_METRICS.md;
  const maxRadius = base.height / 2;
  const radius =
    typeof customRadius === "number" && Number.isFinite(customRadius)
      ? Math.max(6, Math.min(maxRadius, customRadius))
      : pill
        ? maxRadius
        : Math.round(base.height * 0.28);
  return { ...base, radius };
}

export interface ButtonVariantStyle {
  background: string;
  rimBorder: string;
  glowColor: string;
  textColor: string;
}

export function resolveButtonVariantStyle(
  variant: ButtonVariant = "glass",
  accentColor = "#818cf8"
): ButtonVariantStyle {
  switch (variant) {
    case "primary":
      return {
        background: `linear-gradient(180deg, color-mix(in srgb, ${accentColor} 38%, rgba(255,255,255,0.16)) 0%, color-mix(in srgb, ${accentColor} 24%, rgba(12,14,24,0.42)) 100%)`,
        rimBorder: `color-mix(in srgb, ${accentColor} 58%, rgba(255,255,255,0.34))`,
        glowColor: accentColor,
        textColor: "#FFFFFF",
      };
    case "accent":
      return {
        background: `linear-gradient(135deg, color-mix(in srgb, ${accentColor} 46%, rgba(255,255,255,0.12)) 0%, rgba(56,189,248,0.22) 100%)`,
        rimBorder: `color-mix(in srgb, ${accentColor} 65%, rgba(255,255,255,0.42))`,
        glowColor: accentColor,
        textColor: "#FFFFFF",
      };
    case "danger":
      return {
        background:
          "linear-gradient(180deg, rgba(248,113,113,0.34) 0%, rgba(127,29,29,0.44) 100%)",
        rimBorder: "rgba(252,165,165,0.52)",
        glowColor: "#f87171",
        textColor: "#FEF2F2",
      };
    case "glass":
    default:
      return {
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(14,16,28,0.32) 100%)",
        rimBorder: "rgba(255,255,255,0.26)",
        glowColor: accentColor,
        textColor: "#FFFFFF",
      };
  }
}

export interface ToastToneStyle {
  accent: string;
  iconBg: string;
  border: string;
  badgeBg: string;
  badgeText: string;
}

export function resolveToastToneStyle(
  tone: ToastTone = "info",
  accentColor = "#818cf8"
): ToastToneStyle {
  switch (tone) {
    case "success":
      return {
        accent: "#34d399",
        iconBg: "rgba(16, 185, 129, 0.22)",
        border: "rgba(52, 211, 153, 0.42)",
        badgeBg: "rgba(16, 185, 129, 0.2)",
        badgeText: "#6ee7b7",
      };
    case "warn":
      return {
        accent: "#fbbf24",
        iconBg: "rgba(251, 191, 36, 0.2)",
        border: "rgba(251, 191, 36, 0.44)",
        badgeBg: "rgba(251, 191, 36, 0.18)",
        badgeText: "#fde68a",
      };
    case "error":
      return {
        accent: "#f87171",
        iconBg: "rgba(248, 113, 113, 0.2)",
        border: "rgba(248, 113, 113, 0.46)",
        badgeBg: "rgba(248, 113, 113, 0.18)",
        badgeText: "#fecaca",
      };
    case "info":
    default:
      return {
        accent: accentColor,
        iconBg: `color-mix(in srgb, ${accentColor} 22%, transparent)`,
        border: `color-mix(in srgb, ${accentColor} 45%, rgba(255,255,255,0.22))`,
        badgeBg: `color-mix(in srgb, ${accentColor} 22%, transparent)`,
        badgeText: "#e0e7ff",
      };
  }
}

/**
 * Compute how many active toast items should be kept and which oldest IDs
 * should be evicted when `maxVisible` is exceeded.
 */
export function computeToastEvictions<T extends { id: string }>(
  activeItems: readonly T[],
  maxVisible: number
): T[] {
  const cap = Math.max(1, Math.min(8, Math.floor(maxVisible || 1)));
  if (activeItems.length <= cap) return [];
  const overflow = activeItems.length - cap;
  return activeItems.slice(0, overflow);
}

export interface ModalDimensions {
  width: number;
  radius: number;
  padding: number;
}

export const MODAL_SIZE_MAP: Record<ModalSize, ModalDimensions> = {
  sm: { width: 380, radius: 22, padding: 22 },
  md: { width: 480, radius: 26, padding: 26 },
  lg: { width: 620, radius: 28, padding: 30 },
};

export function resolveModalDimensions(
  size: ModalSize = "md",
  customWidth?: number,
  customRadius?: number
): ModalDimensions {
  const base = MODAL_SIZE_MAP[size] ?? MODAL_SIZE_MAP.md;
  const width =
    typeof customWidth === "number" && Number.isFinite(customWidth)
      ? Math.max(280, Math.min(920, Math.round(customWidth)))
      : base.width;
  const radius =
    typeof customRadius === "number" && Number.isFinite(customRadius)
      ? Math.max(10, Math.min(44, Math.round(customRadius)))
      : base.radius;
  return { width, radius, padding: base.padding };
}

export interface StageBackdropMeta {
  id: StageBackdropMode;
  label: string;
  surfaceScheme: "dark" | "light";
  description: string;
}

export const STAGE_BACKDROP_PRESETS: Record<StageBackdropMode, StageBackdropMeta> = {
  dark: {
    id: "dark",
    label: "Dark",
    surfaceScheme: "dark",
    description: "Atmospheric wallpaper backdrop for rich nocturnal glass contrast",
  },
  light: {
    id: "light",
    label: "Light",
    surfaceScheme: "light",
    description: "Bright daylight mesh with vivid orbs for testing light-mode glass",
  },
  text: {
    id: "text",
    label: "Text",
    surfaceScheme: "dark",
    description: "High-contrast typography & vector grid to inspect lens refraction",
  },
  image: {
    id: "image",
    label: "Image",
    surfaceScheme: "dark",
    description: "Custom uploaded photo or high-detail scenic test artwork",
  },
};

export function normalizeStageBackdropMode(raw: unknown): StageBackdropMode {
  if (raw === "dark" || raw === "light" || raw === "text" || raw === "image") {
    return raw;
  }
  return "dark";
}
