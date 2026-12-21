/**
 * Draggable & long-press transformable stage surface cards controller.
 * Manages saved positions, keyboard nudging, touch/mouse long-press charging,
 * rotation/scale transform HUD, morph & prism modes.
 */
import {
  LONG_PRESS_DURATION_MS,
  SHAPE_MORPH_LABELS,
  SHAPE_PRISM_LABELS,
  clampShapeScale,
  computePointerAngleDeg,
  computeRotatedAngleDeg,
  computeScaledRatio,
  createDefaultShapeTransform,
  cycleShapeMorph,
  cycleShapePrism,
  formatAngleReadout,
  formatScaleReadout,
  isShapeTransformModified,
  normalizeAngleDeg,
  shouldCancelLongPress,
} from "../shapeTransform.ts";

const CARD_POSITIONS_STORAGE_KEY = "lg_card_positions_v1";

export function initSurfaceStage({ log }) {
  const cardDragOffsets = new Map();
  const cardTransforms = new Map();
  let activeTransformCard = null;
  let activeTransformTool = "rotate";
  let topDraggedCardZ = 3;

  const resetPositionsBtn = document.getElementById("btn-reset-positions");
  const holdRingEl = document.getElementById("shape-hold-ring");
  const transformHudEl = document.getElementById("shape-transform-hud");
  const sthReadoutEl = document.getElementById("sth-readout");
  const sthSpinBtn = document.getElementById("sth-spin");
  const sthMorphBtn = document.getElementById("sth-morph");
  const sthPrismBtn = document.getElementById("sth-prism");
  const sthRotCcwBtn = document.getElementById("sth-rot-ccw");
  const sthRotCwBtn = document.getElementById("sth-rot-cw");
  const sthResetBtn = document.getElementById("sth-reset");
  const sthCloseBtn = document.getElementById("sth-close");

  function getCardTransform(id) {
    if (!cardTransforms.has(id)) {
      cardTransforms.set(id, createDefaultShapeTransform());
    }
    return cardTransforms.get(id);
  }

  function persistCardPositions() {
    const payload = {};
    cardDragOffsets.forEach((pos, id) => {
      if (!id) return;
      const x = Math.round(pos.x * 10) / 10;
      const y = Math.round(pos.y * 10) / 10;
      if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5) {
        payload[id] = { x, y };
      }
    });
    try {
      if (Object.keys(payload).length === 0) {
        localStorage.removeItem(CARD_POSITIONS_STORAGE_KEY);
      } else {
        localStorage.setItem(CARD_POSITIONS_STORAGE_KEY, JSON.stringify(payload));
      }
    } catch {
      // ignore storage failures in private mode
    }
  }

  function loadSavedCardPositions() {
    try {
      const raw = localStorage.getItem(CARD_POSITIONS_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function syncResetPositionsButton() {
    if (!resetPositionsBtn) return;
    let modified = false;
    cardDragOffsets.forEach((pos) => {
      if (Math.abs(pos.x) > 0.5 || Math.abs(pos.y) > 0.5) modified = true;
    });
    cardTransforms.forEach((tx) => {
      if (isShapeTransformModified(tx)) modified = true;
    });
    resetPositionsBtn.disabled = !modified;
  }

  function setCardOffset(card, x, y, { persist = false } = {}) {
    cardDragOffsets.set(card.id, { x, y });
    card.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    syncResetPositionsButton();
    if (activeTransformCard === card) positionTransformHud(card);
    if (persist) persistCardPositions();
  }

  function applyCardTransform(card) {
    const tx = getCardTransform(card.id);
    card.style.setProperty("--lg-card-scale", String(tx.scale));
    card.style.rotate = tx.spinning ? "" : `${tx.angleDeg}deg`;
    card.style.scale = `${tx.scale}`;
    card.classList.toggle("is-transform-spinning", tx.spinning);
    card.classList.toggle("is-morph-liquid", tx.morph === "liquid");
    card.classList.toggle("is-morph-diamond", tx.morph === "diamond");
    card.classList.toggle("is-morph-jelly", tx.morph === "jelly");
    card.classList.toggle("is-morph-orbit", tx.morph === "orbit");
    card.classList.toggle("is-prism-chromatic", tx.prism === "chromatic");
    card.classList.toggle("is-prism-hyper", tx.prism === "hyper");
    syncResetPositionsButton();
    if (activeTransformCard === card) {
      syncTransformHudUI(card);
      positionTransformHud(card);
    }
  }

  function positionTransformHud(card) {
    if (!transformHudEl || !card) return;
    const rect = card.getBoundingClientRect();
    const hudW = transformHudEl.offsetWidth || 440;
    const hudH = transformHudEl.offsetHeight || 42;
    const minCenter = hudW / 2 + 12;
    const maxCenter = window.innerWidth - hudW / 2 - 12;
    const centerX = Math.max(
      minCenter,
      Math.min(maxCenter, rect.left + rect.width / 2)
    );
    let top = rect.top - hudH - 18;
    if (top < 72) {
      top = Math.min(window.innerHeight - hudH - 16, rect.bottom + 14);
    }
    transformHudEl.style.left = `${centerX.toFixed(1)}px`;
    transformHudEl.style.top = `${top.toFixed(1)}px`;
  }

  function syncTransformHudUI(card) {
    if (!transformHudEl || !card) return;
    const tx = getCardTransform(card.id);
    if (sthReadoutEl) {
      sthReadoutEl.textContent = `${
        tx.spinning ? "SPIN" : formatAngleReadout(tx.angleDeg)
      } · ${formatScaleReadout(tx.scale)}`;
    }
    transformHudEl.querySelectorAll("[data-sth-tool]").forEach((btn) => {
      const isAct = btn.dataset.sthTool === activeTransformTool;
      btn.classList.toggle("active", isAct);
      btn.setAttribute("aria-pressed", String(isAct));
    });
    if (sthSpinBtn) {
      sthSpinBtn.classList.toggle("active", tx.spinning);
      sthSpinBtn.setAttribute("aria-pressed", String(tx.spinning));
    }
    if (sthMorphBtn) {
      sthMorphBtn.textContent = SHAPE_MORPH_LABELS[tx.morph] || "Normal";
      sthMorphBtn.classList.toggle("active", tx.morph !== "none");
    }
    if (sthPrismBtn) {
      sthPrismBtn.textContent =
        tx.prism === "off" ? "Prism" : SHAPE_PRISM_LABELS[tx.prism];
      sthPrismBtn.classList.toggle("active", tx.prism !== "off");
    }
  }

  function openTransformHud(card) {
    if (activeTransformCard && activeTransformCard !== card) {
      activeTransformCard.classList.remove(
        "is-transform-active",
        "is-transform-rotating"
      );
    }
    activeTransformCard = card;
    card.classList.add("is-transform-active");
    card.style.zIndex = String(++topDraggedCardZ);
    if (transformHudEl) {
      transformHudEl.hidden = false;
      syncTransformHudUI(card);
      requestAnimationFrame(() => positionTransformHud(card));
    }
  }

  function closeTransformHud() {
    if (activeTransformCard) {
      activeTransformCard.classList.remove(
        "is-transform-active",
        "is-transform-rotating"
      );
      activeTransformCard = null;
    }
    if (transformHudEl) transformHudEl.hidden = true;
  }

  function showHoldRing(x, y) {
    if (!holdRingEl) return;
    holdRingEl.style.left = `${x}px`;
    holdRingEl.style.top = `${y}px`;
    holdRingEl.hidden = false;
    holdRingEl.classList.remove("is-charging");
    void holdRingEl.offsetWidth;
    holdRingEl.classList.add("is-charging");
  }

  function hideHoldRing() {
    if (!holdRingEl) return;
    holdRingEl.classList.remove("is-charging");
    holdRingEl.hidden = true;
  }

  function resetSingleCardTransform(card) {
    if (!card) return;
    cardTransforms.set(card.id, createDefaultShapeTransform());
    applyCardTransform(card);
    log(`transform reset → ${card.id}`, "commit");
  }

  function resetSurfaceCardPositions() {
    closeTransformHud();
    document
      .querySelectorAll("#card-rect, #card-circle, #card-square")
      .forEach((card) => {
        card.classList.remove(
          "is-dragging",
          "is-transform-active",
          "is-transform-rotating"
        );
        cardTransforms.set(card.id, createDefaultShapeTransform());
        applyCardTransform(card);
        setCardOffset(card, 0, 0);
      });
    persistCardPositions();
    log("surface card layout → reset", "commit");
  }

  const stageEl = document.getElementById("canvas");
  const savedPositions = loadSavedCardPositions();
  const cards = document.querySelectorAll(
    "#card-rect, #card-circle, #card-square"
  );
  cards.forEach((card) => {
    getCardTransform(card.id);
    const saved = savedPositions[card.id];
    if (
      saved &&
      typeof saved.x === "number" &&
      typeof saved.y === "number" &&
      Number.isFinite(saved.x) &&
      Number.isFinite(saved.y)
    ) {
      const cx = Math.max(-720, Math.min(720, saved.x));
      const cy = Math.max(-480, Math.min(480, saved.y));
      setCardOffset(card, cx, cy);
    } else if (!cardDragOffsets.has(card.id)) {
      cardDragOffsets.set(card.id, { x: 0, y: 0 });
    }

    card.addEventListener("contextmenu", (e) => {
      if (card.classList.contains("is-transform-active")) {
        e.preventDefault();
      }
    });

    card.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const startPos = cardDragOffsets.get(card.id) || { x: 0, y: 0 };
      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const cardRect = card.getBoundingClientRect();
      const stageRect = stageEl?.getBoundingClientRect();
      const centerX = cardRect.left + cardRect.width / 2;
      const centerY = cardRect.top + cardRect.height / 2;
      const tx = getCardTransform(card.id);
      const startAngleDeg = tx.angleDeg;
      const startPointerAngle = computePointerAngleDeg(
        centerX,
        centerY,
        startClientX,
        startClientY
      );
      const startDistPx = Math.max(
        24,
        Math.hypot(startClientX - centerX, startClientY - centerY)
      );
      const startScale = tx.scale;

      let moved = false;
      let holdingMode = false;
      let holdTimer = null;

      const cancelHoldTimer = () => {
        if (holdTimer !== null) {
          clearTimeout(holdTimer);
          holdTimer = null;
        }
        hideHoldRing();
      };

      showHoldRing(startClientX, startClientY);
      holdTimer = window.setTimeout(() => {
        holdTimer = null;
        if (moved) return;
        holdingMode = true;
        hideHoldRing();
        if (navigator.vibrate) {
          try {
            navigator.vibrate(18);
          } catch {}
        }
        card.classList.add("is-transform-rotating");
        tx.spinning = false;
        openTransformHud(card);
        applyCardTransform(card);
        try {
          card.setPointerCapture(e.pointerId);
        } catch {}
        log(
          `transform mode → ${card.id} (drag to ${activeTransformTool})`,
          "commit"
        );
      }, LONG_PRESS_DURATION_MS);

      const minDx = stageRect ? stageRect.left + 16 - cardRect.left : -480;
      const maxDx = stageRect ? stageRect.right - 16 - cardRect.right : 480;
      const minDy = stageRect ? stageRect.top + 56 - cardRect.top : -320;
      const maxDy = stageRect ? stageRect.bottom - 56 - cardRect.bottom : 320;

      const onMove = (moveEv) => {
        const rawDx = moveEv.clientX - startClientX;
        const rawDy = moveEv.clientY - startClientY;

        if (holdingMode) {
          if (activeTransformTool === "scale") {
            const curDist = Math.hypot(
              moveEv.clientX - centerX,
              moveEv.clientY - centerY
            );
            tx.scale = computeScaledRatio(startScale, startDistPx, curDist);
          } else {
            const curAngle = computePointerAngleDeg(
              centerX,
              centerY,
              moveEv.clientX,
              moveEv.clientY
            );
            tx.angleDeg = computeRotatedAngleDeg(
              startAngleDeg,
              startPointerAngle,
              curAngle,
              moveEv.shiftKey ? 15 : 0
            );
          }
          applyCardTransform(card);
          return;
        }

        if (!moved && shouldCancelLongPress(rawDx, rawDy)) {
          cancelHoldTimer();
          moved = true;
          card.classList.add("is-dragging");
          card.style.zIndex = String(++topDraggedCardZ);
          try {
            card.setPointerCapture(e.pointerId);
          } catch {}
        }
        if (!moved) return;
        const clampedDx = Math.max(minDx, Math.min(maxDx, rawDx));
        const clampedDy = Math.max(minDy, Math.min(maxDy, rawDy));
        setCardOffset(card, startPos.x + clampedDx, startPos.y + clampedDy);
      };

      const onEnd = () => {
        cancelHoldTimer();
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onEnd);
        window.removeEventListener("pointercancel", onEnd);
        card.classList.remove("is-dragging", "is-transform-rotating");
        if (holdingMode || moved) {
          card.dataset.lgSuppressClickUntil = String(performance.now() + 180);
        }
        if (moved && !holdingMode) {
          const finalPos = cardDragOffsets.get(card.id) || startPos;
          persistCardPositions();
          log(
            `moved ${card.id} → (${Math.round(finalPos.x)}, ${Math.round(
              finalPos.y
            )})`,
            "live"
          );
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onEnd);
      window.addEventListener("pointercancel", onEnd);
    });

    card.addEventListener(
      "wheel",
      (e) => {
        if (activeTransformCard !== card) return;
        e.preventDefault();
        const tx = getCardTransform(card.id);
        if (activeTransformTool === "scale") {
          tx.scale = clampShapeScale(tx.scale + (e.deltaY < 0 ? 0.08 : -0.08));
        } else {
          tx.spinning = false;
          tx.angleDeg = normalizeAngleDeg(tx.angleDeg + (e.deltaY < 0 ? 8 : -8));
        }
        applyCardTransform(card);
      },
      { passive: false }
    );

    card.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && activeTransformCard) {
        closeTransformHud();
        return;
      }
      const step = e.shiftKey ? 32 : 12;
      const pos = cardDragOffsets.get(card.id) || { x: 0, y: 0 };
      let nx = pos.x;
      let ny = pos.y;
      if (e.key === "ArrowLeft") nx -= step;
      else if (e.key === "ArrowRight") nx += step;
      else if (e.key === "ArrowUp") ny -= step;
      else if (e.key === "ArrowDown") ny += step;
      else if (e.key === "0" || e.key === "Backspace") {
        nx = 0;
        ny = 0;
      } else {
        return;
      }
      e.preventDefault();
      card.style.zIndex = String(++topDraggedCardZ);
      setCardOffset(card, nx, ny, { persist: true });
    });
  });

  transformHudEl?.querySelectorAll("[data-sth-tool]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTransformTool =
        btn.dataset.sthTool === "scale" ? "scale" : "rotate";
      if (activeTransformCard) syncTransformHudUI(activeTransformCard);
    });
  });
  sthRotCcwBtn?.addEventListener("click", () => {
    if (!activeTransformCard) return;
    const tx = getCardTransform(activeTransformCard.id);
    tx.spinning = false;
    tx.angleDeg = normalizeAngleDeg(tx.angleDeg - 45);
    applyCardTransform(activeTransformCard);
  });
  sthRotCwBtn?.addEventListener("click", () => {
    if (!activeTransformCard) return;
    const tx = getCardTransform(activeTransformCard.id);
    tx.spinning = false;
    tx.angleDeg = normalizeAngleDeg(tx.angleDeg + 45);
    applyCardTransform(activeTransformCard);
  });
  sthSpinBtn?.addEventListener("click", () => {
    if (!activeTransformCard) return;
    const tx = getCardTransform(activeTransformCard.id);
    tx.spinning = !tx.spinning;
    applyCardTransform(activeTransformCard);
    log(
      `${activeTransformCard.id} spin → ${tx.spinning ? "on" : "off"}`,
      "live"
    );
  });
  sthMorphBtn?.addEventListener("click", () => {
    if (!activeTransformCard) return;
    const tx = getCardTransform(activeTransformCard.id);
    tx.morph = cycleShapeMorph(tx.morph);
    applyCardTransform(activeTransformCard);
    log(
      `${activeTransformCard.id} morph → ${SHAPE_MORPH_LABELS[tx.morph]}`,
      "live"
    );
  });
  sthPrismBtn?.addEventListener("click", () => {
    if (!activeTransformCard) return;
    const tx = getCardTransform(activeTransformCard.id);
    tx.prism = cycleShapePrism(tx.prism);
    applyCardTransform(activeTransformCard);
    log(
      `${activeTransformCard.id} prism → ${SHAPE_PRISM_LABELS[tx.prism]}`,
      "live"
    );
  });
  sthResetBtn?.addEventListener("click", () => {
    if (activeTransformCard) resetSingleCardTransform(activeTransformCard);
  });
  sthCloseBtn?.addEventListener("click", () => closeTransformHud());

  document.addEventListener("pointerdown", (e) => {
    if (!activeTransformCard) return;
    if (
      e.target.closest?.("#shape-transform-hud") ||
      e.target.closest?.("#card-rect, #card-circle, #card-square")
    ) {
      return;
    }
    closeTransformHud();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && activeTransformCard) closeTransformHud();
  });
  window.addEventListener("resize", () => {
    if (activeTransformCard) positionTransformHud(activeTransformCard);
  });

  resetPositionsBtn?.addEventListener("click", resetSurfaceCardPositions);
  syncResetPositionsButton();

  return {
    resetSurfaceCardPositions,
    closeTransformHud,
  };
}
