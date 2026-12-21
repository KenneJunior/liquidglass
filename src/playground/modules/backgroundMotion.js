// Background Motion Popover & persistent animation preferences
import {
    DEFAULT_BG_MOTION,
    computeBgMotionCssVars,
    normalizeBgMotion,
} from '../bgMotion.ts';

const BG_MOTION_STORAGE_KEY = 'lg_bg_motion_v1';

export function initBackgroundMotionTools(ctx) {
    const { log } = ctx;
    const btnBarToggle = document.getElementById('btn-bg-play-toggle');
    const barIcon = document.getElementById('bg-play-icon');
    const barLabel = document.getElementById('bg-play-label');
    const btnOpen = document.getElementById('btn-bg-motion');
    const popover = document.getElementById('bg-motion-popover');
    const btnClose = document.getElementById('btn-bg-motion-close');
    const playToggle = document.getElementById('bg-motion-play-toggle');
    const statusHint = document.getElementById('bg-motion-status-hint');
    const styleChips = document.querySelectorAll('.bg-motion-chip[data-bg-style]');
    const dirChips = document.querySelectorAll('.bg-motion-chip[data-bg-dir]');
    const speedSlider = document.getElementById('bg-motion-speed');
    const speedVal = document.getElementById('bg-motion-speed-val');
    const intensitySlider = document.getElementById('bg-motion-intensity');
    const intensityVal = document.getElementById('bg-motion-intensity-val');
    const idleToggle = document.getElementById('bg-motion-idle-toggle');
    const btnReset = document.getElementById('btn-bg-motion-reset');

    let bgMotionState = { ...DEFAULT_BG_MOTION };
    try {
        const raw = localStorage.getItem(BG_MOTION_STORAGE_KEY);
        if (raw) {
            bgMotionState = normalizeBgMotion(JSON.parse(raw));
        }
    } catch {
        bgMotionState = { ...DEFAULT_BG_MOTION };
    }

    const applyBgMotion = (next, { persist = true, silent = false } = {}) => {
        bgMotionState = normalizeBgMotion(next);
        const vars = computeBgMotionCssVars(bgMotionState);
        Object.entries(vars).forEach(([prop, value]) => {
            document.documentElement.style.setProperty(prop, value);
        });
        document.body.classList.toggle('bg-paused', bgMotionState.paused);
        document.body.classList.toggle('bg-auto-idle', bgMotionState.autoPauseIdle);

        if (btnBarToggle) {
            btnBarToggle.classList.toggle('is-paused', bgMotionState.paused);
            btnBarToggle.setAttribute('aria-pressed', String(bgMotionState.paused));
        }
        if (barIcon) barIcon.textContent = bgMotionState.paused ? '▶' : '❚❚';
        if (barLabel) barLabel.textContent = bgMotionState.paused ? 'Resume' : 'Pause';

        if (playToggle) {
            playToggle.classList.toggle('on', !bgMotionState.paused);
            playToggle.setAttribute('aria-checked', String(!bgMotionState.paused));
        }
        if (statusHint) {
            statusHint.textContent = bgMotionState.paused
                ? 'Paused'
                : bgMotionState.autoPauseIdle
                    ? 'Auto-pauses when idle'
                    : 'Playing smoothly';
        }

        styleChips.forEach((chip) => {
            const active = chip.dataset.bgStyle === bgMotionState.style;
            chip.classList.toggle('active', active);
            chip.setAttribute('aria-pressed', String(active));
        });
        dirChips.forEach((chip) => {
            const active = chip.dataset.bgDir === bgMotionState.direction;
            chip.classList.toggle('active', active);
            chip.setAttribute('aria-pressed', String(active));
        });

        if (speedSlider) speedSlider.value = String(bgMotionState.speed);
        if (speedVal) speedVal.textContent = `${bgMotionState.speed.toFixed(1)}×`;
        if (intensitySlider) intensitySlider.value = String(bgMotionState.intensity);
        if (intensityVal) intensityVal.textContent = `${Math.round(bgMotionState.intensity * 100)}%`;

        if (idleToggle) {
            idleToggle.classList.toggle('on', bgMotionState.autoPauseIdle);
            idleToggle.setAttribute('aria-checked', String(bgMotionState.autoPauseIdle));
        }

        if (persist) {
            try {
                localStorage.setItem(BG_MOTION_STORAGE_KEY, JSON.stringify(bgMotionState));
            } catch {
                // ignore storage failures in private mode
            }
        }
        if (!silent) {
            log(
                `backdrop motion → ${bgMotionState.paused ? 'paused' : bgMotionState.style} ${bgMotionState.speed.toFixed(1)}× ${bgMotionState.direction}`,
                'commit'
            );
        }
    };

    const setPopoverOpen = (open) => {
        if (!popover || !btnOpen) return;
        if (open) {
            const a11yPopover = document.getElementById('a11y-popover');
            const btnA11y = document.getElementById('btn-a11y');
            if (a11yPopover?.classList.contains('open')) {
                a11yPopover.classList.remove('open');
                btnA11y?.classList.remove('is-open');
                btnA11y?.setAttribute('aria-expanded', 'false');
            }
        }
        popover.classList.toggle('open', open);
        btnOpen.classList.toggle('is-open', open);
        btnOpen.setAttribute('aria-expanded', String(open));
    };

    const togglePaused = () => {
        applyBgMotion({ ...bgMotionState, paused: !bgMotionState.paused });
    };

    const toggleIdlePause = () => {
        applyBgMotion({ ...bgMotionState, autoPauseIdle: !bgMotionState.autoPauseIdle });
    };

    btnBarToggle?.addEventListener('click', togglePaused);
    playToggle?.addEventListener('click', togglePaused);
    playToggle?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            togglePaused();
        }
    });

    idleToggle?.addEventListener('click', toggleIdlePause);
    idleToggle?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleIdlePause();
        }
    });

    styleChips.forEach((chip) => {
        chip.addEventListener('click', () => {
            applyBgMotion({ ...bgMotionState, style: chip.dataset.bgStyle });
        });
    });

    dirChips.forEach((chip) => {
        chip.addEventListener('click', () => {
            applyBgMotion({ ...bgMotionState, direction: chip.dataset.bgDir });
        });
    });

    speedSlider?.addEventListener('input', () => {
        applyBgMotion(
            { ...bgMotionState, speed: parseFloat(speedSlider.value) },
            { silent: true }
        );
    });
    speedSlider?.addEventListener('change', () => {
        applyBgMotion({ ...bgMotionState, speed: parseFloat(speedSlider.value) });
    });

    intensitySlider?.addEventListener('input', () => {
        applyBgMotion(
            { ...bgMotionState, intensity: parseFloat(intensitySlider.value) },
            { silent: true }
        );
    });
    intensitySlider?.addEventListener('change', () => {
        applyBgMotion({ ...bgMotionState, intensity: parseFloat(intensitySlider.value) });
    });

    btnReset?.addEventListener('click', () => {
        applyBgMotion({ ...DEFAULT_BG_MOTION });
    });

    btnOpen?.addEventListener('click', (e) => {
        e.stopPropagation();
        setPopoverOpen(!popover?.classList.contains('open'));
    });
    btnClose?.addEventListener('click', () => setPopoverOpen(false));
    document.addEventListener('click', (e) => {
        if (
            popover?.classList.contains('open') &&
            !e.target.closest?.('#bg-motion-popover') &&
            !e.target.closest?.('#btn-bg-motion')
        ) {
            setPopoverOpen(false);
        }
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && popover?.classList.contains('open')) {
            setPopoverOpen(false);
            btnOpen?.focus();
        }
    });

    applyBgMotion(bgMotionState, { persist: false, silent: true });
}
