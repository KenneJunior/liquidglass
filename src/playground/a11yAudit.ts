/**
 * Dark / Light Accessibility Audit & Contrast Auto-Tuning controller for the playground.
 * Uses the library's pure auditGlassContrastPalette() & evaluateWcagContrast() helpers.
 */
import {
  STAGE_BACKDROP_PRESETS,
  auditGlassContrastPalette,
  compositeOverBackdrop,
  evaluateWcagContrast,
  type ContrastAuditRow,
  type StageBackdropMode,
  type WcagEvaluation,
} from "../index.ts";

export type A11yAuditSchemeMode = "active" | "dark" | "light";

export interface A11yAuditControllerDeps {
  getStageBackdropMode: () => StageBackdropMode;
  getActiveTab: () => string;
  getExpandableTintOpacity: () => number;
  onLog?: (msg: string, level?: string) => void;
  onTuningChange?: (tuned: boolean) => void;
}

export interface A11yAuditController {
  refresh: () => void;
  isTuned: () => boolean;
  resetTuning: () => void;
}

function renderWcagBadges(container: HTMLElement | null, evalResult: WcagEvaluation | null): void {
  if (!container || !evalResult) return;
  const aaBadge = evalResult.aaNormal
    ? '<span class="wcag-pill">AA</span>'
    : evalResult.aaLarge
      ? '<span class="wcag-pill warn">AA Lg</span>'
      : '<span class="wcag-pill fail">Fail</span>';
  const aaaBadge = evalResult.aaaNormal ? '<span class="wcag-pill">AAA</span>' : "";
  container.innerHTML = `${aaBadge}${aaaBadge}`;
}

export function createA11yAuditController(deps: A11yAuditControllerDeps): A11yAuditController {
  let schemeMode: A11yAuditSchemeMode = "active";
  let targetRatio: 4.5 | 7.0 = 4.5;
  let tuned = false;

  const labelEl = document.getElementById("a11y-backdrop-label");
  const summaryEl = document.getElementById("a11y-summary-chip");
  const tuneBtn = document.getElementById("btn-a11y-autotune") as HTMLButtonElement | null;
  const resetBtn = document.getElementById("btn-a11y-reset") as HTMLButtonElement | null;
  const tuneNoteEl = document.getElementById("a11y-tune-note");

  const rowEls = {
    primary: {
      swatch: document.getElementById("wcag-swatch-primary"),
      ratio: document.getElementById("wcag-ratio-primary"),
      badges: document.getElementById("wcag-badges-primary"),
    },
    secondary: {
      swatch: document.getElementById("wcag-swatch-secondary"),
      ratio: document.getElementById("wcag-ratio-secondary"),
      badges: document.getElementById("wcag-badges-secondary"),
    },
    muted: {
      swatch: document.getElementById("wcag-swatch-muted"),
      ratio: document.getElementById("wcag-ratio-muted"),
      badges: document.getElementById("wcag-badges-muted"),
    },
  };

  function getPaletteInput() {
    const stageMode = deps.getStageBackdropMode();
    const activeTab = deps.getActiveTab();
    const resolvedScheme: "dark" | "light" =
      schemeMode === "active" ? (stageMode === "light" ? "light" : "dark") : schemeMode;
    const isLight = resolvedScheme === "light";

    const backdropColor = isLight
      ? "#e6ecf5"
      : stageMode === "text"
        ? "#111622"
        : stageMode === "image"
          ? "#1a2336"
          : "#121626";

    const tintAlpha =
      activeTab === "expandable"
        ? deps.getExpandableTintOpacity()
        : isLight
          ? 0.56
          : 0.14;

    const overlayColor = isLight
      ? `rgba(255, 255, 255, ${Math.min(0.92, 0.50 + tintAlpha * 0.6).toFixed(2)})`
      : `rgba(12, 16, 28, ${Math.min(0.76, 0.34 + tintAlpha * 0.65).toFixed(2)})`;

    return {
      scheme: resolvedScheme,
      stageMode,
      activeTab,
      backdropColor,
      overlayColor,
      primaryFg: isLight ? "#0f172a" : "#f8fafc",
      secondaryFg: isLight ? "#475569" : "#94a3b8",
      mutedFg: isLight ? "#64748b" : "#64748b",
      targetRatio,
    };
  }

  function applyLiveCssOverrides(
    scheme: "dark" | "light",
    recommendedAlpha: number,
    primaryFg: string,
    secondaryFg: string,
    mutedFg: string
  ): void {
    const root = document.documentElement;
    const rgb = scheme === "light" ? "255, 255, 255" : "12, 16, 28";
    root.style.setProperty("--lg-a11y-surface-bg", `rgba(${rgb}, ${recommendedAlpha.toFixed(2)})`);
    root.style.setProperty("--lg-a11y-primary-fg", primaryFg);
    root.style.setProperty("--lg-a11y-secondary-fg", secondaryFg);
    root.style.setProperty("--lg-a11y-muted-fg", mutedFg);
    document.body.dataset.a11yTuned = "true";
  }

  function clearLiveCssOverrides(): void {
    const root = document.documentElement;
    root.style.removeProperty("--lg-a11y-surface-bg");
    root.style.removeProperty("--lg-a11y-primary-fg");
    root.style.removeProperty("--lg-a11y-secondary-fg");
    root.style.removeProperty("--lg-a11y-muted-fg");
    delete document.body.dataset.a11yTuned;
  }

  function updateRow(
    key: "primary" | "secondary" | "muted",
    row: ContrastAuditRow | undefined,
    rawBg: string,
    tunedBg: string
  ): void {
    const els = rowEls[key];
    if (!els.swatch || !els.ratio || !els.badges || !row) return;

    const activeFg = tuned ? row.tuned.tunedForeground : row.foreground;
    const activeBg = tuned ? tunedBg : rawBg;
    const activeEval = evaluateWcagContrast(activeFg, activeBg);

    els.swatch.style.background = activeBg;
    els.swatch.style.color = activeFg;

    if (activeEval) {
      if (tuned && (row.tuned.changed || Math.abs(activeEval.ratio - row.tuned.originalRatio) >= 0.05)) {
        const beforeStr = row.tuned.originalRatio.toFixed(2);
        const afterStr = activeEval.ratio.toFixed(2);
        els.ratio.innerHTML = `${beforeStr} → <span class="wcag-delta">${afterStr}:1</span> · ${activeEval.grade}`;
      } else {
        els.ratio.textContent = `${activeEval.ratio.toFixed(2)}:1 · ${activeEval.grade}`;
      }
      renderWcagBadges(els.badges, activeEval);
    }
  }

  function refresh(): void {
    const input = getPaletteInput();
    const audit = auditGlassContrastPalette(input);
    const rawBg = compositeOverBackdrop(input.overlayColor, input.backdropColor);
    const rgb = input.scheme === "light" ? "255, 255, 255" : "12, 16, 28";
    const tunedOverlay = `rgba(${rgb}, ${audit.recommendedAlpha.toFixed(2)})`;
    const tunedBg = compositeOverBackdrop(tunedOverlay, input.backdropColor);

    const byKey = {
      primary: audit.rows[0],
      secondary: audit.rows[1],
      muted: audit.rows[2],
    };

    if (labelEl) {
      const backdropName =
        schemeMode === "active"
          ? STAGE_BACKDROP_PRESETS[input.stageMode]?.label ?? "Dark"
          : `${schemeMode === "light" ? "Light" : "Dark"} Audit`;
      labelEl.textContent = `${backdropName} · ${input.activeTab} · ${targetRatio === 7 ? "AAA" : "AA"}`;
    }

    updateRow("primary", byKey.primary, rawBg, tunedBg);
    updateRow("secondary", byKey.secondary, rawBg, tunedBg);
    updateRow("muted", byKey.muted, rawBg, tunedBg);

    let passCount = 0;
    for (const r of audit.rows) {
      const checkBg = tuned ? tunedBg : rawBg;
      const checkFg = tuned ? r.tuned.tunedForeground : r.foreground;
      const ev = evaluateWcagContrast(checkFg, checkBg);
      if (ev && ev.ratio >= targetRatio) passCount++;
    }

    if (summaryEl) {
      summaryEl.textContent = `${passCount}/${audit.totalCount} passing`;
      summaryEl.classList.remove("is-warn", "is-fail");
      if (passCount < audit.totalCount) {
        summaryEl.classList.add(passCount === 0 ? "is-fail" : "is-warn");
      }
    }

    if (tuneBtn) {
      tuneBtn.classList.toggle("is-applied", tuned);
      tuneBtn.textContent = tuned ? "Auto-Tune Applied" : "Auto-Tune Contrast";
    }
    if (resetBtn) {
      resetBtn.disabled = !tuned;
    }

    if (tuned && byKey.primary && byKey.secondary && byKey.muted) {
      applyLiveCssOverrides(
        input.scheme,
        audit.recommendedAlpha,
        byKey.primary.tuned.tunedForeground,
        byKey.secondary.tuned.tunedForeground,
        byKey.muted.tuned.tunedForeground
      );
      if (tuneNoteEl) {
        const flippedCount = audit.rows.filter(
          (r) => r.tuned.tunedForeground.toLowerCase() !== r.foreground.toLowerCase()
        ).length;
        const flipNote =
          flippedCount > 0 ? ` · ${flippedCount} ink polarity flip` : " · ink polarity preserved";
        tuneNoteEl.textContent = `Tuned tint α ${audit.recommendedAlpha.toFixed(2)}${flipNote}`;
      }
    } else if (tuneNoteEl) {
      const label = targetRatio === 7 ? "AAA 7:1" : "AA 4.5:1";
      tuneNoteEl.textContent =
        audit.passingCount === audit.totalCount
          ? `All rows already meet ${label}`
          : `Click Auto-Tune to reach ${label} (est. tint α ${audit.recommendedAlpha.toFixed(2)})`;
    }
  }

  function resetTuning(): void {
    tuned = false;
    clearLiveCssOverrides();
    deps.onTuningChange?.(false);
    deps.onLog?.("a11y contrast tuning → reset", "commit");
    refresh();
  }

  document.querySelectorAll<HTMLButtonElement>("[data-a11y-scheme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const raw = btn.dataset.a11yScheme;
      if (raw !== "active" && raw !== "dark" && raw !== "light") return;
      schemeMode = raw;
      document.querySelectorAll("[data-a11y-scheme]").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      refresh();
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-a11y-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      targetRatio = btn.dataset.a11yTarget === "7" ? 7.0 : 4.5;
      document.querySelectorAll("[data-a11y-target]").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      refresh();
    });
  });

  tuneBtn?.addEventListener("click", () => {
    tuned = true;
    deps.onTuningChange?.(true);
    const input = getPaletteInput();
    const audit = auditGlassContrastPalette(input);
    deps.onLog?.(
      `a11y auto-tune → ${input.scheme} ${targetRatio === 7 ? "AAA" : "AA"} (α ${audit.recommendedAlpha.toFixed(2)})`,
      "commit"
    );
    refresh();
  });

  resetBtn?.addEventListener("click", resetTuning);

  refresh();

  return {
    refresh,
    isTuned: () => tuned,
    resetTuning,
  };
}
