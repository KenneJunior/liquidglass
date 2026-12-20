/**
 * Preset Sharing UX controller for the playground.
 * Handles shareable URL generation, copying, inline link/token import,
 * and automatic shared-preset hydration on page load.
 */
import {
  buildPresetShareUrl,
  decodePresetSharePayload,
  extractPresetTokenFromUrl,
  normalizePresetCategory,
  parsePresetTags,
  type CustomPresetRecord,
} from "../index.ts";

export interface PresetShareToastPayload {
  tone?: "success" | "warn" | "error";
  title: string;
  badge?: string;
  detail?: string;
  duration?: number;
}

export interface PresetShareControllerDeps {
  captureActivePreset: (label?: string) => CustomPresetRecord;
  applySharedPreset: (preset: CustomPresetRecord, autoSavedKey?: string | null) => void;
  saveSharedPresetToLibrary: (preset: CustomPresetRecord) => string | null;
  showToast: (payload: PresetShareToastPayload | string) => void;
  onLog?: (msg: string, level?: string) => void;
}

export interface PresetShareController {
  copyShareLink: (preset?: CustomPresetRecord, sourceLabel?: string) => Promise<string>;
  openImportDrawer: () => void;
  closeImportDrawer: () => void;
  importFromInput: (raw: string) => boolean;
  hydrateFromCurrentUrl: () => boolean;
}

async function copyTextSafe(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    ta.style.pointerEvents = "none";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function createPresetShareController(
  deps: PresetShareControllerDeps
): PresetShareController {
  const shareCurrentBtn = document.getElementById("btn-share-preset");
  const toggleDrawerBtn = document.getElementById("btn-toggle-import-link");
  const drawer = document.getElementById("preset-link-drawer");
  const drawerCloseBtn = document.getElementById("btn-close-link-drawer");
  const linkInput = document.getElementById("preset-link-input") as HTMLInputElement | null;
  const linkApplyBtn = document.getElementById("btn-apply-preset-link");
  const sharedBanner = document.getElementById("preset-shared-banner");
  const sharedBannerMeta = document.getElementById("preset-shared-banner-meta");
  const sharedBannerSaveBtn = document.getElementById("btn-save-shared-banner");
  const sharedBannerDismissBtn = document.getElementById("btn-dismiss-shared-banner");

  let pendingSharedPreset: CustomPresetRecord | null = null;
  let lastWrittenShareUrl: string | null = null;

  function showSharedBanner(preset: CustomPresetRecord): void {
    pendingSharedPreset = preset;
    if (!sharedBanner || !sharedBannerMeta) return;
    const cat = normalizePresetCategory(preset.category);
    const tags = parsePresetTags(preset.tags);
    sharedBannerMeta.textContent = `Shared: "${preset.label}" · ${cat}${tags.length ? ` (${tags.map((t) => `#${t}`).join(" ")})` : ""}`;
    sharedBanner.hidden = false;
  }

  function hideSharedBanner(): void {
    pendingSharedPreset = null;
    if (sharedBanner) sharedBanner.hidden = true;
  }

  function openImportDrawer(): void {
    if (!drawer) return;
    drawer.hidden = false;
    toggleDrawerBtn?.setAttribute("aria-expanded", "true");
    linkInput?.focus();
  }

  function closeImportDrawer(): void {
    if (!drawer) return;
    drawer.hidden = true;
    toggleDrawerBtn?.setAttribute("aria-expanded", "false");
  }

  async function copyShareLink(
    preset?: CustomPresetRecord,
    sourceLabel?: string
  ): Promise<string> {
    const target = preset || deps.captureActivePreset(sourceLabel);
    const shareUrl = buildPresetShareUrl(window.location.href, target);
    lastWrittenShareUrl = shareUrl;
    // Keep address bar updated cleanly without polluting history stack
    try {
      window.history.replaceState(null, "", shareUrl);
    } catch {
      // Ignore restricted history contexts
    }
    const copied = await copyTextSafe(shareUrl);
    const cat = normalizePresetCategory(target.category);
    deps.showToast({
      tone: "success",
      title: copied ? "Share Link Copied" : "Share Link Ready",
      badge: `${target.label} · ${cat}`,
      detail: copied
        ? "Anyone opening this link loads these exact optics and flags."
        : "Updated URL bar with shareable #preset link.",
      duration: 4000,
    });
    deps.onLog?.(`shared preset link → ${target.label} [${cat}]`, "commit");
    return shareUrl;
  }

  function importFromInput(raw: string): boolean {
    const decoded = decodePresetSharePayload(raw);
    if (!decoded) {
      deps.showToast({
        tone: "error",
        title: "Invalid Share Link",
        badge: "Could not parse",
        detail: "Paste a full Liquid Glass #preset=... URL or lg-p1 token.",
        duration: 4000,
      });
      return false;
    }

    deps.applySharedPreset(decoded, null);
    showSharedBanner(decoded);
    closeImportDrawer();
    if (linkInput) linkInput.value = "";
    const cat = normalizePresetCategory(decoded.category);
    deps.showToast({
      tone: "success",
      title: `Loaded "${decoded.label}"`,
      badge: `${cat} · Shared`,
      detail: "Applied live optics from link. Click Save to keep it in your library.",
      duration: 4400,
    });
    deps.onLog?.(`imported shared preset link → ${decoded.label} [${cat}]`, "commit");
    return true;
  }

  function hydrateFromCurrentUrl(): boolean {
    const token = extractPresetTokenFromUrl(
      window.location.search,
      window.location.hash
    );
    if (!token) return false;
    const decoded = decodePresetSharePayload(token);
    if (!decoded) return false;

    deps.applySharedPreset(decoded, null);
    showSharedBanner(decoded);
    const cat = normalizePresetCategory(decoded.category);
    deps.showToast({
      tone: "success",
      title: `Loaded Shared Preset`,
      badge: `${decoded.label} · ${cat}`,
      detail: "Imported from URL hash. Save to add it to your custom folders.",
      duration: 4800,
    });
    deps.onLog?.(`hydrated shared preset from URL → ${decoded.label} [${cat}]`, "commit");
    return true;
  }

  shareCurrentBtn?.addEventListener("click", () => {
    void copyShareLink();
  });

  toggleDrawerBtn?.addEventListener("click", () => {
    if (!drawer) return;
    if (drawer.hidden) openImportDrawer();
    else closeImportDrawer();
  });

  drawerCloseBtn?.addEventListener("click", closeImportDrawer);

  linkApplyBtn?.addEventListener("click", () => {
    importFromInput(linkInput?.value || "");
  });

  linkInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      importFromInput(linkInput.value);
    } else if (e.key === "Escape") {
      closeImportDrawer();
    }
  });

  sharedBannerSaveBtn?.addEventListener("click", () => {
    if (!pendingSharedPreset) return;
    const savedKey = deps.saveSharedPresetToLibrary(pendingSharedPreset);
    if (savedKey) {
      deps.showToast({
        tone: "success",
        title: `Saved "${pendingSharedPreset.label}"`,
        badge: normalizePresetCategory(pendingSharedPreset.category),
        detail: "Added shared preset to your saved preset folders.",
      });
      hideSharedBanner();
    }
  });

  sharedBannerDismissBtn?.addEventListener("click", hideSharedBanner);

  window.addEventListener("hashchange", () => {
    if (window.location.href === lastWrittenShareUrl) return;
    hydrateFromCurrentUrl();
  });

  return {
    copyShareLink,
    openImportDrawer,
    closeImportDrawer,
    importFromInput,
    hydrateFromCurrentUrl,
  };
}
