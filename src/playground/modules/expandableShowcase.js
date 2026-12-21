// Expandable Glass Card Showcase (lazy-loaded on first visit to Expandable tab)
import { LiquidGlass } from '../../index.ts';

let expandablePrimaryInstance = null;
let expandableSecondaryInstance = null;

export function initExpandableShowcase(ctx) {
    const { expandableOpts, syncCtrlUI, updateA11yContrastReadout, log } = ctx;
    const mountA = document.getElementById('expandable-mount-primary');
    const mountB = document.getElementById('expandable-mount-secondary');
    if (!mountA || !mountB || expandablePrimaryInstance) return;

    expandableOpts.expanded = true;
    const expToggle = document.getElementById('exp-expanded');
    if (expToggle) expToggle.classList.add('on');

    expandablePrimaryInstance = LiquidGlass.createExpandableCard(mountA, {
        title: 'Optical Engine Diagnostics',
        subtitle: 'Snell displacement cache & GPU compositor metrics',
        badge: 'Live',
        summary: '0.84 ms',
        ...expandableOpts,
        content: `
            <div class="exp-kpi-grid">
                <div class="exp-kpi-tile"><span class="exp-kpi-label">Displacement Pass</span><span class="exp-kpi-val">0.42 ms</span></div>
                <div class="exp-kpi-tile"><span class="exp-kpi-label">Rim Specular</span><span class="exp-kpi-val">0.18 ms</span></div>
                <div class="exp-kpi-tile"><span class="exp-kpi-label">Filter Cache Hits</span><span class="exp-kpi-val">96.4%</span></div>
            </div>
            <div class="exp-dist-list">
                <div class="exp-dist-row"><span>Refraction Map</span><div class="exp-dist-bar"><div class="exp-dist-fill" style="width:74%"></div></div><span class="exp-dist-num">74%</span></div>
                <div class="exp-dist-row"><span>Gaussian Blur</span><div class="exp-dist-bar"><div class="exp-dist-fill" style="width:18%"></div></div><span class="exp-dist-num">18%</span></div>
                <div class="exp-dist-row"><span>Specular Sheath</span><div class="exp-dist-bar"><div class="exp-dist-fill" style="width:8%"></div></div><span class="exp-dist-num">8%</span></div>
            </div>
        `,
        onToggle: (open) => {
            expandableOpts.expanded = open;
            const t = document.getElementById('exp-expanded');
            if (t) t.classList.toggle('on', open);
            log(`expandable → ${open ? 'expanded' : 'collapsed'}`, 'commit');
        },
    });

    expandableSecondaryInstance = LiquidGlass.createExpandableCard(mountB, {
        title: 'Accessibility & Motion Spec',
        subtitle: 'ARIA disclosure semantics & keyboard shortcuts',
        badge: 'A11y',
        summary: 'WCAG AA+',
        expanded: false,
        duration: expandableOpts.duration,
        closeOnEscape: expandableOpts.closeOnEscape,
        borderRadius: expandableOpts.borderRadius,
        accentColor: '#38bdf8',
        blur: expandableOpts.blur,
        saturation: expandableOpts.saturation,
        refractionScale: expandableOpts.refractionScale,
        tintOpacity: expandableOpts.tintOpacity,
        maxTilt: expandableOpts.maxTilt,
        glassThickness: expandableOpts.glassThickness,
        bezelWidth: expandableOpts.bezelWidth,
        specularAlpha: expandableOpts.specularAlpha,
        hoverGlow: expandableOpts.hoverGlow,
        caustics: expandableOpts.caustics,
        content: `
            <div class="exp-dist-list exp-spec-list">
                <div class="exp-dist-row exp-spec-row"><span>Enter / Space</span><span class="exp-spec-desc">Toggle disclosure pane</span><span class="exp-dist-num">Key</span></div>
                <div class="exp-dist-row exp-spec-row"><span>Escape</span><span class="exp-spec-desc">Collapse &amp; restore focus</span><span class="exp-dist-num">Key</span></div>
                <div class="exp-dist-row exp-spec-row"><span>Reduced Motion</span><span class="exp-spec-desc">Instant snap, zero bounce</span><span class="exp-dist-num">Auto</span></div>
            </div>
        `,
    });

    // Wire inspector controls
    const syncAll = () => {
        expandablePrimaryInstance?.updateOptions({ ...expandableOpts });
        expandableSecondaryInstance?.updateOptions({
            duration: expandableOpts.duration,
            closeOnEscape: expandableOpts.closeOnEscape,
            borderRadius: expandableOpts.borderRadius,
            blur: expandableOpts.blur,
            saturation: expandableOpts.saturation,
            refractionScale: expandableOpts.refractionScale,
            tintOpacity: expandableOpts.tintOpacity,
            maxTilt: expandableOpts.maxTilt,
            glassThickness: expandableOpts.glassThickness,
            bezelWidth: expandableOpts.bezelWidth,
            specularAlpha: expandableOpts.specularAlpha,
            hoverGlow: expandableOpts.hoverGlow,
            caustics: expandableOpts.caustics,
        });
        updateA11yContrastReadout();
    };

    const wireToggle = (id, key) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('click', () => {
            const next = !expandableOpts[key];
            expandableOpts[key] = next;
            el.classList.toggle('on', next);
            if (key === 'expanded') {
                expandablePrimaryInstance?.setExpanded(next);
            } else {
                syncAll();
            }
        });
    };
    wireToggle('exp-expanded', 'expanded');
    wireToggle('exp-closeOnEscape', 'closeOnEscape');

    const wireSlider = (id, key, fmt = (v) => String(v)) => {
        const wrap = document.getElementById(id);
        const input = wrap?.querySelector('input[type="range"]');
        if (!wrap || !input) return;
        const applyVal = (v) => {
            if (!Number.isFinite(v)) return;
            expandableOpts[key] = v;
            const valEl = wrap.querySelector('.ctrl-val');
            if (valEl) valEl.textContent = fmt(v);
            syncAll();
        };
        input.addEventListener('input', () => applyVal(parseFloat(input.value)));
        input.addEventListener('change', () => applyVal(parseFloat(input.value)));
    };
    wireSlider('exp-duration', 'duration', (v) => String(Math.round(v)));
    wireSlider('exp-borderRadius', 'borderRadius', (v) => String(Math.round(v)));
    wireSlider('exp-blur', 'blur', (v) => String(Math.round(v)));
    wireSlider('exp-saturation', 'saturation', (v) => v.toFixed(2));
    wireSlider('exp-refractionScale', 'refractionScale', (v) => v.toFixed(2));
    wireSlider('exp-tintOpacity', 'tintOpacity', (v) => v.toFixed(2));
    wireSlider('exp-maxTilt', 'maxTilt', (v) => v % 1 === 0 ? String(v) : v.toFixed(1));
    wireSlider('exp-glassThickness', 'glassThickness', (v) => String(Math.round(v)));
    wireSlider('exp-bezelWidth', 'bezelWidth', (v) => String(Math.round(v)));
    wireSlider('exp-specularAlpha', 'specularAlpha', (v) => v.toFixed(2));

    // Quick glass finish presets
    const finishPresets = {
        clear: { blur: 2, tintOpacity: 0.04, saturation: 1.75, refractionScale: 1.35, specularAlpha: 0.56 },
        frosted: { blur: 22, tintOpacity: 0.14, saturation: 1.45, refractionScale: 0.9, specularAlpha: 0.42 },
        tinted: { blur: 14, tintOpacity: 0.34, saturation: 1.2, refractionScale: 0.65, specularAlpha: 0.34 },
    };
    document.querySelectorAll('[data-exp-finish]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const key = btn.getAttribute('data-exp-finish');
            const preset = finishPresets[key];
            if (!preset) return;
            document.querySelectorAll('[data-exp-finish]').forEach((b) => {
                const active = b === btn;
                b.classList.toggle('active', active);
                b.setAttribute('aria-pressed', String(active));
            });
            Object.entries(preset).forEach(([k, val]) => {
                expandableOpts[k] = val;
                const ctrl = document.getElementById(`exp-${k}`);
                if (ctrl) syncCtrlUI(ctrl, val, true);
            });
            syncAll();
            log(`expandable finish → ${key}`, 'commit');
        });
    });

    document.getElementById('exp-accentColor')?.addEventListener('input', (e) => {
        expandableOpts.accentColor = e.target.value;
        expandablePrimaryInstance?.updateOptions({ accentColor: e.target.value });
    });
}

export function refreshExpandableSurfaces() {
    expandablePrimaryInstance?.getSurface?.().refreshLiveVars?.();
    expandableSecondaryInstance?.getSurface?.().refreshLiveVars?.();
}

export function isExpandableInitialized() {
    return Boolean(expandablePrimaryInstance);
}
