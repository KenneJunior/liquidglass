/**
 * Default showcase option objects for Button, Toast, Modal, Split Action,
 * Slide Confirm, and Menu Suite playgrounds.
 */
export function createShowcaseConfigs({ log, showToast, getSlideConfirmInstance }) {
  const buttonOpts = {
    label: "Launch Refraction",
    icon: '<i class="fa-solid fa-wand-magic-sparkles"></i>',
    iconPosition: "left",
    variant: "glass",
    size: "md",
    pill: true,
    loading: false,
    disabled: false,
    ripple: true,
    accentColor: "#818cf8",
    pressScale: 0.94,
    hoverScale: 1.03,
    refractiveIndex: 1.7,
    glassThickness: 90,
    bezelWidth: 22,
    refractionScale: 1.4,
    specularAlpha: 0.65,
    aberration: 0.45,
    onClick: () => {
      log(
        `button click → "${buttonOpts.label}" (${buttonOpts.variant})`,
        "commit"
      );
    },
  };

  const toastOpts = {
    position: "bottom-right",
    placement: "contained",
    maxVisible: 3,
    duration: 4500,
    width: 340,
    pauseOnHover: true,
    accentColor: "#818cf8",
    refractiveIndex: 1.65,
    glassThickness: 88,
    bezelWidth: 24,
    refractionScale: 1.3,
    specularAlpha: 0.6,
    aberration: 0.45,
  };

  const toastCopyOpts = {
    title: "Optics Synchronized",
    detail: "Snell displacement map baked cleanly.",
    badge: "60 FPS",
    tone: "success",
  };

  const modalOpts = {
    title: "Optical Calibration",
    badge: "Liquid Glass",
    content:
      "Real-time Snell refraction bends typography, gradients, and motion layers beneath the modal shell.",
    open: false,
    size: "md",
    borderRadius: 26,
    placement: "contained",
    scrimOpacity: 0.52,
    closeOnBackdrop: true,
    closeOnEscape: true,
    confirmLabel: "Apply Optics",
    cancelLabel: "Cancel",
    accentColor: "#818cf8",
    refractiveIndex: 1.75,
    glassThickness: 110,
    bezelWidth: 28,
    refractionScale: 1.45,
    specularAlpha: 0.7,
    aberration: 0.55,
    onConfirm: () => {
      log("modal → confirmed", "commit");
      showToast({
        tone: "success",
        title: "Calibration Applied",
        badge: `η ${modalOpts.refractiveIndex.toFixed(2)}`,
        detail: "Modal optical settings committed.",
      });
    },
    onCancel: () => {
      log("modal → dismissed", "warn");
    },
    onOpenChange: (isOpen) => {
      modalOpts.open = isOpen;
      document.getElementById("md-open")?.classList.toggle("on", isOpen);
      log(`modal → ${isOpen ? "OPEN" : "CLOSED"}`, "live");
    },
  };

  const splitActionOpts = {
    label: "Merge Optics",
    mergedLabel: "Merged",
    icon: '<i class="fa-solid fa-sparkles"></i>',
    variant: "glass",
    gap: 14,
    height: 50,
    accentColor: "#818cf8",
    autoResetMs: 0,
    refractiveIndex: 1.72,
    onAction: (source, merged) => {
      const st = document.getElementById("split-action-status");
      if (st) {
        st.textContent = merged
          ? `State: Merged (via ${source})`
          : `State: Separated (via ${source})`;
      }
      log(
        `split action (${source}) → ${merged ? "MERGED" : "SEPARATED"}`,
        "commit"
      );
    },
  };

  const slideConfirmOpts = {
    label: "Slide to turn off alarm",
    alarmTime: "07:00 AM",
    confirmedLabel: "Alarm Turned Off",
    width: 336,
    height: 64,
    threshold: 0.84,
    thumbColor: "#ffffff",
    accentColor: "#f97316",
    confirmColor: "#34d399",
    onProgress: (p) => {
      const st = document.getElementById("slide-confirm-status");
      if (st && !getSlideConfirmInstance?.()?.isConfirmed()) {
        st.textContent =
          p > 0.02
            ? `Sliding… ${Math.round(p * 100)}%`
            : "Alarm armed · Press & drag right";
      }
    },
    onConfirm: () => {
      const st = document.getElementById("slide-confirm-status");
      if (st) st.textContent = "Confirmed · Alarm turned off";
      log("slide confirm → Alarm Turned Off", "commit");
      showToast({
        tone: "success",
        title: "Alarm Dismissed",
        badge: slideConfirmOpts.alarmTime,
        detail: "Morning alarm silenced via Liquid Glass slide.",
      });
    },
    onReset: () => {
      const st = document.getElementById("slide-confirm-status");
      if (st) st.textContent = "Alarm armed · Press & drag right";
      log("slide confirm → Reset", "warn");
    },
  };

  const menuSuiteOpts = {
    align: "left",
    placement: "bottom",
    accentColor: "#818cf8",
    refractiveIndex: 1.7,
    refractionScale: 1.38,
    aberration: 0.46,
    selectValue: "sapphire",
  };

  return {
    buttonOpts,
    toastOpts,
    toastCopyOpts,
    modalOpts,
    splitActionOpts,
    slideConfirmOpts,
    menuSuiteOpts,
  };
}
