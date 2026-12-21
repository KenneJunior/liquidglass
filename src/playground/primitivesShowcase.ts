/**
 * Interactive playground showcase for LiquidGlassTabs, LiquidGlassTooltip,
 * and LiquidGlassBottomSheet unified onto shared SPRING_PRESETS.
 */

import {
  LiquidGlass,
  SPRING_PRESETS,
  type LiquidGlassBottomSheet,
  type LiquidGlassTabs,
  type LiquidGlassTooltip,
  type SpringPresetName,
  type TabsVariant,
} from "../index.ts";

let _initialized = false;
let _tabsInstance: LiquidGlassTabs | null = null;
let _sheetInstance: LiquidGlassBottomSheet | null = null;
let _tooltips: LiquidGlassTooltip[] = [];
let _activePreset: SpringPresetName = "snappy";
let _activeVariant: TabsVariant = "pill";

export function initPrimitivesShowcase(
  onLog?: (msg: string, level?: string) => void
): void {
  const statusEl = document.getElementById("primitives-status-line");
  const setStatus = (msg: string) => {
    if (statusEl) statusEl.textContent = msg;
    onLog?.(msg, "info");
  };

  if (_initialized) {
    _tabsInstance?.getSurface().refreshLiveVars();
    _sheetInstance?.getSurface().refreshLiveVars();
    _tooltips.forEach((tip) => tip.getSurface().refreshLiveVars());
    return;
  }

  const tabsMount = document.getElementById("primitives-tabs-mount");
  const tooltipsMount = document.getElementById("primitives-tooltips-mount");
  const sheetStage = document.getElementById("primitives-sheet-stage");
  if (!tabsMount || !tooltipsMount || !sheetStage) return;

  _initialized = true;

  // ── 1. Tabs with variant + spring preset switcher ───────────
  _tabsInstance = LiquidGlass.createTabs(tabsMount, {
    variant: _activeVariant,
    springPreset: _activePreset,
    ariaLabel: "Primitives showcase tabs",
    accentColor: "#818cf8",
    items: [
      {
        id: "optics",
        label: "Optics",
        icon: '<i class="fa-solid fa-droplet"></i>',
        badge: "n=1.52",
        content:
          "<strong>Snell refraction bezel</strong> — Surface displacement maps are cached in the 48-entry ref-counted LRU pool so tab indicators and sheets reuse optical buffers cleanly.",
      },
      {
        id: "motion",
        label: "Motion",
        icon: '<i class="fa-solid fa-wave-square"></i>',
        badge: "5 presets",
        content:
          "<strong>Unified spring curves</strong> — Every primitive shares <code>SPRING_PRESETS</code> (<code>snappy</code>, <code>gentle</code>, <code>bouncy</code>, <code>sheet</code>, <code>crisp</code>) across oscillator physics and CSS easing.",
      },
      {
        id: "exports",
        label: "Exports",
        icon: '<i class="fa-solid fa-cubes"></i>',
        content:
          "<strong>Release-ready adapters</strong> — Ships ESM/CJS bundles, TypeScript declarations, React 19 cleanup refs, typed hooks, Web Components, and zero-JS CSS/Tailwind v4 shells.",
      },
      {
        id: "disabled",
        label: "Soon",
        disabled: true,
        content: "",
      },
    ],
    onChange: (id, item) => {
      setStatus(`Tabs → switched to "${item.label}" (${id}) using "${_activePreset}" spring`);
    },
  });

  // Variant toggle chips
  document.querySelectorAll<HTMLButtonElement>("[data-prim-variant]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.primVariant as TabsVariant;
      if (!next || next === _activeVariant) return;
      _activeVariant = next;
      document.querySelectorAll<HTMLButtonElement>("[data-prim-variant]").forEach((b) => {
        b.classList.toggle("active", b.dataset.primVariant === next);
      });
      _tabsInstance?.updateOptions({ variant: next });
      setStatus(`Tabs variant → ${next}`);
    });
  });

  // Unified spring preset chips
  document.querySelectorAll<HTMLButtonElement>("[data-prim-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.primPreset as SpringPresetName;
      if (!next || !(next in SPRING_PRESETS)) return;
      _activePreset = next;
      document.querySelectorAll<HTMLButtonElement>("[data-prim-preset]").forEach((b) => {
        b.classList.toggle("active", b.dataset.primPreset === next);
      });
      const spec = SPRING_PRESETS[next];
      _tabsInstance?.updateOptions({ springPreset: next });
      _tooltips.forEach((tip) => tip.updateOptions({ springPreset: next }));
      _sheetInstance?.updateOptions({ springPreset: next });
      const specReadout = document.getElementById("primitives-spring-readout");
      if (specReadout) {
        specReadout.textContent = `k=${spec.stiffness} · c=${spec.damping} · ζ=${spec.dampingRatio} · ${spec.durationMs}ms`;
      }
      setStatus(`Unified spring preset → ${next} (k=${spec.stiffness}, c=${spec.damping})`);
    });
  });

  // ── 2. Accessible Glass Tooltips (Top / Bottom / Left / Right) ──
  const tipConfigs: Array<{
    label: string;
    placement: "top" | "bottom" | "left" | "right";
    title: string;
    content: string;
    shortcut: string;
  }> = [
    {
      label: "Top",
      placement: "top",
      title: "Above Anchor",
      content: "Auto-flips downward when near the viewport ceiling.",
      shortcut: "⌘1",
    },
    {
      label: "Bottom",
      placement: "bottom",
      title: "Below Anchor",
      content: "Viewport-clamped with dynamic directional caret tracking.",
      shortcut: "⌘2",
    },
    {
      label: "Left",
      placement: "left",
      title: "Leading Side",
      content: "Uses ARIA describedby and dismisses on Escape.",
      shortcut: "⌘3",
    },
    {
      label: "Right",
      placement: "right",
      title: "Trailing Side",
      content: "Honors reduced-motion preferences immediately.",
      shortcut: "⌘4",
    },
  ];

  _tooltips = tipConfigs.map((cfg) =>
    LiquidGlass.createTooltip(tooltipsMount, {
      triggerLabel: cfg.label,
      placement: cfg.placement,
      title: cfg.title,
      content: cfg.content,
      shortcut: cfg.shortcut,
      springPreset: _activePreset,
      positioning: "fixed",
      onOpenChange: (open) => {
        if (open) {
          setStatus(`Tooltip (${cfg.placement}) opened with "${_activePreset}" curve`);
        }
      },
    })
  );

  // ── 3. Contained Draggable Bottom Sheet ─────────────────────
  const footerEl = document.createElement("div");
  footerEl.className = "primitives-sheet-footer-actions";
  footerEl.innerHTML = `
    <button type="button" class="prim-btn prim-btn-ghost" data-sheet-act="full">Expand 84%</button>
    <button type="button" class="prim-btn prim-btn-primary" data-sheet-act="close">Done</button>
  `;

  _sheetInstance = LiquidGlass.createBottomSheet(sheetStage, {
    title: "Optical Preset Inspector",
    subtitle: "Drag the handle up/down or flick downward to dismiss",
    badge: "DETENTS 46 / 84",
    placement: "contained",
    snapPoints: [0.46, 0.84],
    initialSnapIndex: 0,
    springPreset: _activePreset,
    content: `
      <div class="primitives-sheet-grid">
        <div class="primitives-sheet-stat">
          <span class="k">Refraction</span>
          <span class="v">1.54 IOR</span>
        </div>
        <div class="primitives-sheet-stat">
          <span class="k">Slab Depth</span>
          <span class="v">84 px</span>
        </div>
        <div class="primitives-sheet-stat">
          <span class="k">Bezel Rim</span>
          <span class="v">18 px</span>
        </div>
      </div>
      <p class="primitives-sheet-copy">
        Bottom sheet uses pointer velocity tracking (<code>px/ms</code>) to decide between snapping to the next detent or dismissing smoothly with the unified <code>sheet</code> / <code>crisp</code> spring curves.
      </p>
    `,
    footer: footerEl,
    onOpenChange: (open) => {
      setStatus(open ? "Bottom sheet opened" : "Bottom sheet dismissed");
    },
    onSnapChange: (idx, ratio) => {
      const pct = Math.round(ratio * 100);
      setStatus(`Bottom sheet snapped to detent #${idx + 1} (${pct}%)`);
    },
  });

  footerEl.querySelector<HTMLButtonElement>('[data-sheet-act="full"]')?.addEventListener("click", () => {
    if (!_sheetInstance) return;
    const nextIdx = _sheetInstance.getSnapIndex() === 0 ? 1 : 0;
    _sheetInstance.setSnapIndex(nextIdx);
  });
  footerEl.querySelector<HTMLButtonElement>('[data-sheet-act="close"]')?.addEventListener("click", () => {
    _sheetInstance?.close();
  });

  document.getElementById("btn-prim-sheet-peek")?.addEventListener("click", () => {
    _sheetInstance?.open(0);
  });
  document.getElementById("btn-prim-sheet-full")?.addEventListener("click", () => {
    _sheetInstance?.open(1);
  });
  document.getElementById("btn-prim-sheet-close")?.addEventListener("click", () => {
    _sheetInstance?.close();
  });

  // Inspector panel controls
  document.getElementById("panel-prim-sheet-peek")?.addEventListener("click", () => {
    _sheetInstance?.open(0);
  });
  document.getElementById("panel-prim-sheet-full")?.addEventListener("click", () => {
    _sheetInstance?.open(1);
  });
  document.getElementById("panel-prim-sheet-close")?.addEventListener("click", () => {
    _sheetInstance?.close();
  });

  const blurInput = document.getElementById("prim-blur-input") as HTMLInputElement | null;
  const blurVal = document.getElementById("prim-blur-val");
  blurInput?.addEventListener("input", () => {
    const blur = parseFloat(blurInput.value);
    if (blurVal) blurVal.textContent = String(blur);
    const backdrop = { blur, saturation: 1.55, brightness: 0.96, grain: 0 };
    _tabsInstance?.updateOptions({ backdrop });
    _tooltips.forEach((tip) => tip.updateOptions({ backdrop }));
    _sheetInstance?.updateOptions({ backdrop });
  });

  const refractInput = document.getElementById("prim-refract-input") as HTMLInputElement | null;
  const refractVal = document.getElementById("prim-refract-val");
  refractInput?.addEventListener("input", () => {
    const refractionScale = parseFloat(refractInput.value);
    if (refractVal) refractVal.textContent = refractionScale.toFixed(2);
    _tabsInstance?.updateOptions({ refractionScale });
    _tooltips.forEach((tip) => tip.updateOptions({ refractionScale }));
    _sheetInstance?.updateOptions({ refractionScale });
  });
}
