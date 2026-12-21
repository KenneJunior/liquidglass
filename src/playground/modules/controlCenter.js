// Glass Control Center Showcase (lazy-loaded on first visit to Control tab)
import { LiquidGlass } from '../../index.ts';

let _ctx = null;
const getActiveTab = () => _ctx?.getActiveTab?.() ?? 'surface';

const ccState = {
    initialized: false,
    solidRest: true,
    thumbColor: '#ffffff',
    accentColor: '#818cf8',
    refractiveIndex: 1.65,
    refractionScale: 1.35,
    wifi: true,
    bluetooth: true,
    focus: false,
    mute: false,
    brightness: 82,
    volume: 64,
    warmth: 28,
    output: 'Speakers',
    bass: 2,
    locked: false,
    instances: {},
};

function syncControlCenterPreview() {
    const screen = document.getElementById('cc-preview-screen');
    const warmthEl = document.getElementById('cc-preview-warmth');
    const focusEl = document.getElementById('cc-preview-focus');
    const lockEl = document.getElementById('cc-preview-lock');
    const netEl = document.getElementById('cc-preview-network');
    const summaryEl = document.getElementById('cc-preview-summary');
    const metaOut = document.getElementById('cc-meta-output');
    const metaVol = document.getElementById('cc-meta-volume');
    const metaBass = document.getElementById('cc-meta-bass');
    const stWifi = document.getElementById('cc-st-wifi');
    const stBt = document.getElementById('cc-st-bt');
    const stFocus = document.getElementById('cc-st-focus');
    const stMute = document.getElementById('cc-st-mute');
    const activeToggles = document.getElementById('cc-active-toggles');
    const valBright = document.getElementById('cc-val-brightness');
    const valVol = document.getElementById('cc-val-volume');
    const valWarmth = document.getElementById('cc-val-warmth');
    const warmthReadout = document.getElementById('cc-warmth-readout');
    const segReadout = document.getElementById('cc-seg-readout');

    if (screen) {
        const lum = 0.42 + (ccState.brightness / 100) * 0.72;
        const sat = ccState.focus ? 0.85 : 1.08;
        screen.style.filter = `brightness(${lum.toFixed(2)}) saturate(${sat})`;
    }
    if (warmthEl) warmthEl.style.opacity = (ccState.warmth / 100 * 0.85).toFixed(2);
    if (focusEl) focusEl.style.opacity = ccState.focus ? '1' : '0';
    if (lockEl) {
        lockEl.textContent = ccState.locked ? 'Locked' : 'Unlocked';
        lockEl.classList.toggle('is-locked', ccState.locked);
    }
    if (summaryEl) summaryEl.textContent = `${Math.round(ccState.brightness)}% Brightness`;
    if (valBright) valBright.textContent = `${Math.round(ccState.brightness)}%`;
    if (valVol) valVol.textContent = ccState.mute ? 'Muted' : `${Math.round(ccState.volume)}%`;
    if (valWarmth) valWarmth.textContent = `${Math.round(ccState.warmth)}%`;
    if (warmthReadout) warmthReadout.textContent = `Warmth ${Math.round(ccState.warmth)}%`;
    if (segReadout) segReadout.textContent = ccState.output;
    if (metaOut) metaOut.textContent = ccState.output;
    if (metaVol) metaVol.textContent = ccState.mute ? 'Muted' : `${Math.round(ccState.volume)}%`;
    if (metaBass) metaBass.textContent = `${ccState.bass >= 0 ? '+' : ''}${Math.round(ccState.bass)} dB`;

    if (stWifi) stWifi.textContent = ccState.wifi ? 'Connected' : 'Off';
    if (stBt) stBt.textContent = ccState.bluetooth ? 'Ready' : 'Off';
    if (stFocus) stFocus.textContent = ccState.focus ? 'Do Not Disturb' : 'Off';
    if (stMute) stMute.textContent = ccState.mute ? 'Muted' : 'Off';

    const count = [ccState.wifi, ccState.bluetooth, ccState.focus, ccState.mute].filter(Boolean).length;
    if (activeToggles) activeToggles.textContent = `${count} Active`;
    if (netEl) {
        const parts = [];
        parts.push(ccState.wifi ? 'Wi-Fi · Studio 5GHz' : 'Wi-Fi Off');
        parts.push(ccState.bluetooth ? 'BT On' : 'BT Off');
        if (ccState.focus) parts.push('Focus');
        netEl.textContent = parts.join(' · ');
    }
}

function applyControlCenterSurfaceMode(solidRest) {
    ccState.solidRest = Boolean(solidRest);
    const thumb = ccState.solidRest ? ccState.thumbColor : undefined;
    document.getElementById('cc-mode-solid')?.classList.toggle('active', ccState.solidRest);
    document.getElementById('cc-mode-solid')?.setAttribute('aria-pressed', String(ccState.solidRest));
    document.getElementById('cc-mode-glass')?.classList.toggle('active', !ccState.solidRest);
    document.getElementById('cc-mode-glass')?.setAttribute('aria-pressed', String(!ccState.solidRest));
    const panelToggle = document.getElementById('cc-panel-solidRest');
    if (panelToggle) {
        panelToggle.classList.toggle('on', ccState.solidRest);
        panelToggle.setAttribute('aria-checked', String(ccState.solidRest));
    }
    const optics = {
        refractiveIndex: ccState.refractiveIndex,
        refractionScale: ccState.refractionScale,
    };
    ccState.instances.brightness?.updateOptions({ thumbColor: thumb, ...optics });
    ccState.instances.volume?.updateOptions({ thumbColor: thumb, ...optics });
    ccState.instances.warmth?.updateOptions({ thumbColor: thumb, ...optics });
    ccState.instances.output?.updateOptions({ thumbColor: thumb, accentColor: ccState.accentColor, ...optics });
    ccState.instances.bass?.updateOptions({ thumbColor: thumb, accentColor: ccState.accentColor, ...optics });
}

function initControlCenterInternal() {
    if (ccState.initialized) {
        applyControlCenterSurfaceMode(ccState.solidRest);
        syncControlCenterPreview();
        return;
    }
    ccState.initialized = true;
    const thumb = ccState.solidRest ? ccState.thumbColor : undefined;
    const commonOptics = {
        refractiveIndex: ccState.refractiveIndex,
        refractionScale: ccState.refractionScale,
    };

    const makeSwitch = (id, key, colorOn) => {
        const host = document.getElementById(id);
        if (!host) return null;
        return LiquidGlass.createSwitch(host, {
            trackWidth: 68,
            trackHeight: 34,
            thumbWidth: 38,
            thumbHeight: 28,
            thumbRadius: 14,
            checked: ccState[key],
            colorOn,
            thumbColor: ccState.thumbColor,
            ...commonOptics,
            onChange: (val) => {
                ccState[key] = val;
                syncControlCenterPreview();
            },
        });
    };

    ccState.instances.wifi = makeSwitch('cc-sw-wifi', 'wifi', [56, 189, 248, 0.72]);
    ccState.instances.bt = makeSwitch('cc-sw-bt', 'bluetooth', [129, 140, 248, 0.76]);
    ccState.instances.focus = makeSwitch('cc-sw-focus', 'focus', [167, 139, 250, 0.76]);
    ccState.instances.mute = makeSwitch('cc-sw-mute', 'mute', [248, 113, 113, 0.76]);

    const computeCcSliderWidth = (host) => {
        const w = host?.getBoundingClientRect?.().width || host?.clientWidth || window.innerWidth - 96;
        return Math.max(180, Math.min(420, Math.floor(w - 16)));
    };

    const makeSlider = (id, key, fill) => {
        const host = document.getElementById(id);
        if (!host) return null;
        return LiquidGlass.createSlider(host, {
            min: 0,
            max: 100,
            value: ccState[key],
            trackWidth: computeCcSliderWidth(host),
            trackHeight: 16,
            trackFill: fill,
            thumbWidth: 56,
            thumbHeight: 38,
            thumbRadius: 19,
            thumbColor: thumb,
            labelPosition: undefined,
            ...commonOptics,
            onChange: (v) => {
                ccState[key] = v;
                syncControlCenterPreview();
            },
        });
    };

    ccState.instances.brightness = makeSlider('cc-sl-brightness', 'brightness', 'linear-gradient(90deg,#fbbf24,#fde68a)');
    ccState.instances.volume = makeSlider('cc-sl-volume', 'volume', 'linear-gradient(90deg,#38bdf8,#818cf8)');
    ccState.instances.warmth = makeSlider('cc-sl-warmth', 'warmth', 'linear-gradient(90deg,#f59e0b,#fb923c)');

    if (!ccState.resizeBound) {
        ccState.resizeBound = true;
        window.addEventListener('resize', () => {
            if (getActiveTab() !== 'controlcenter') return;
            ['brightness', 'volume', 'warmth'].forEach((key) => {
                const inst = ccState.instances[key];
                const host = document.getElementById(`cc-sl-${key}`);
                if (inst && host && typeof inst.updateOptions === 'function') {
                    inst.updateOptions({ trackWidth: computeCcSliderWidth(host) });
                }
            });
        });
    }

    const segHost = document.getElementById('cc-seg-output');
    if (segHost) {
        ccState.instances.output = LiquidGlass.createSegmented(segHost, {
            items: [
                { id: 'Speakers', label: 'Speakers' },
                { id: 'AirPods', label: 'AirPods' },
                { id: 'HDMI', label: 'HDMI' },
            ],
            value: ccState.output,
            height: 46,
            padding: 4,
            gap: 4,
            accentColor: ccState.accentColor,
            thumbColor: thumb,
            ...commonOptics,
            onChange: (val) => {
                ccState.output = val;
                syncControlCenterPreview();
            },
        });
    }

    const knobHost = document.getElementById('cc-kn-bass');
    if (knobHost) {
        ccState.instances.bass = LiquidGlass.createKnob(knobHost, {
            value: ccState.bass,
            min: -12,
            max: 12,
            step: 1,
            size: 112,
            unit: 'dB',
            label: 'Bass',
            accentColor: ccState.accentColor,
            thumbColor: thumb,
            ...commonOptics,
            onChange: (v) => {
                ccState.bass = v;
                syncControlCenterPreview();
            },
        });
    }

    const splitHost = document.getElementById('cc-split-share');
    const shareFeedback = document.getElementById('cc-share-feedback');
    if (splitHost) {
        ccState.instances.share = LiquidGlass.createSplitAction(splitHost, {
            label: 'AirDrop Profile',
            mergedLabel: 'Sharing',
            variant: 'glass',
            gap: 12,
            height: 44,
            accentColor: ccState.accentColor,
            autoResetMs: 1400,
            ...commonOptics,
            onAction: (source) => {
                if (shareFeedback) {
                    shareFeedback.textContent = source === 'arrow'
                        ? 'Merged — broadcast ready.'
                        : `Shared ${ccState.output} profile (${Math.round(ccState.brightness)}% brightness).`;
                }
            },
        });
    }

    const slideHost = document.getElementById('cc-slide-lock');
    if (slideHost) {
        ccState.instances.lock = LiquidGlass.createSlideConfirm(slideHost, {
            label: 'Slide to lock',
            alarmTime: '',
            confirmedLabel: 'Display Locked',
            thumbIcon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
            width: 248,
            height: 52,
            threshold: 0.82,
            thumbColor: ccState.thumbColor,
            accentColor: ccState.accentColor,
            confirmColor: '#10b981',
            onConfirm: () => {
                ccState.locked = true;
                syncControlCenterPreview();
            },
            onReset: () => {
                ccState.locked = false;
                syncControlCenterPreview();
            },
        });
    }

    const resetAll = () => {
        ccState.wifi = true;
        ccState.bluetooth = true;
        ccState.focus = false;
        ccState.mute = false;
        ccState.brightness = 82;
        ccState.volume = 64;
        ccState.warmth = 28;
        ccState.output = 'Speakers';
        ccState.bass = 2;
        ccState.locked = false;
        ccState.instances.wifi?.updateOptions({ checked: true });
        ccState.instances.bt?.updateOptions({ checked: true });
        ccState.instances.focus?.updateOptions({ checked: false });
        ccState.instances.mute?.updateOptions({ checked: false });
        ccState.instances.brightness?.updateOptions({ value: 82 });
        ccState.instances.volume?.updateOptions({ value: 64 });
        ccState.instances.warmth?.updateOptions({ value: 28 });
        ccState.instances.output?.updateOptions({ value: 'Speakers' });
        ccState.instances.bass?.updateOptions({ value: 2 });
        ccState.instances.lock?.reset(false);
        if (shareFeedback) shareFeedback.textContent = 'Ready to share profile.';
        syncControlCenterPreview();
    };

    document.getElementById('cc-mode-solid')?.addEventListener('click', () => applyControlCenterSurfaceMode(true));
    document.getElementById('cc-mode-glass')?.addEventListener('click', () => applyControlCenterSurfaceMode(false));
    document.getElementById('cc-stage-reset')?.addEventListener('click', resetAll);
    document.getElementById('btn-cc-reset')?.addEventListener('click', resetAll);
    document.getElementById('cc-panel-solidRest')?.addEventListener('click', () => {
        applyControlCenterSurfaceMode(!ccState.solidRest);
    });
    document.getElementById('cc-accentColor')?.addEventListener('input', function () {
        ccState.accentColor = this.value;
        ccState.instances.output?.updateOptions({ accentColor: this.value });
        ccState.instances.bass?.updateOptions({ accentColor: this.value });
    });
    document.getElementById('cc-thumbColor')?.addEventListener('input', function () {
        ccState.thumbColor = this.value;
        applyControlCenterSurfaceMode(ccState.solidRest);
        ccState.instances.wifi?.updateOptions({ thumbColor: this.value });
        ccState.instances.bt?.updateOptions({ thumbColor: this.value });
        ccState.instances.focus?.updateOptions({ thumbColor: this.value });
        ccState.instances.mute?.updateOptions({ thumbColor: this.value });
    });
    const bindCcRange = (id, key) => {
        const ctrl = document.getElementById(id);
        const input = ctrl?.querySelector('input[type=range]');
        input?.addEventListener('input', () => {
            ccState[key] = parseFloat(input.value);
            applyControlCenterSurfaceMode(ccState.solidRest);
        });
    };
    bindCcRange('cc-refractiveIndex', 'refractiveIndex');
    bindCcRange('cc-refractionScale', 'refractionScale');

    syncControlCenterPreview();
}

export { ccState };
export function initControlCenter(ctx) {
    _ctx = ctx;
    initControlCenterInternal();
}
export function refreshControlCenterTheme() {
    if (!ccState.initialized) return;
    ccState.instances.output?.updateOptions({});
    ccState.instances.bass?.updateOptions({});
}
