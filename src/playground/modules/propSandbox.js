// Interactive Prop Table & Live JSON Sandbox (lazy-loaded with Export Code modal)
import { LiquidGlass } from '../../index.ts';
import {
    GLASS_PROP_DEFINITIONS,
    SANDBOX_QUICK_PRESETS,
    buildSandboxCardCss,
    clampNumericProp,
    filterGlassProps,
    formatSandboxConfigJson,
    parseSandboxConfigJson,
} from '../propTableSchema.ts';

let _ctx = null;
let initialized = false;
let activePropCategory = 'all';
let activePropQuery = '';
let sandboxValuesCache = {};

const getVar = (k) => _ctx.getVar(k);
const setVar = (k, v) => _ctx.setVar(k, v);
const syncCtrlUI = (...args) => _ctx.syncCtrlUI(...args);
const showToast = (...args) => _ctx.showToast(...args);
const log = (...args) => _ctx.log(...args);
const scheduleHistoryCommit = () => _ctx.scheduleHistoryPush?.();

function readCurrentGlassPropValues() {
    const out = {};
    GLASS_PROP_DEFINITIONS.forEach((def) => {
        const raw = getVar(def.cssVar);
        const parsed = parseFloat(raw);
        out[def.key] = Number.isFinite(parsed)
            ? clampNumericProp(def, parsed)
            : (typeof def.defaultValue === 'number' ? def.defaultValue : 0);
    });
    return out;
}

function applySingleGlassProp(def, nextVal, commitHistory = true) {
    const clamped = clampNumericProp(def, nextVal);
    setVar(def.cssVar, String(clamped));
    const ctrl = document.querySelector(`#panel-surface .ctrl[data-css="${def.cssVar}"]`);
    if (ctrl) {
        syncCtrlUI(ctrl, clamped, false);
    }
    _ctx.markPresetCustom?.();
    LiquidGlass.refreshLive();
    if (commitHistory && typeof scheduleHistoryCommit === 'function') {
        scheduleHistoryCommit();
    }
    return clamped;
}

function renderInteractivePropTable() {
    const tbody = document.getElementById('props-table-body');
    if (!tbody) return;
    const currentValues = readCurrentGlassPropValues();
    const props = filterGlassProps(activePropCategory, activePropQuery);
    tbody.innerHTML = '';

    if (!props.length) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 4;
        td.style.textAlign = 'center';
        td.style.padding = '28px 16px';
        td.style.color = 'rgba(148,163,184,0.85)';
        td.textContent = 'No props match this filter.';
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
    }

    props.forEach((def) => {
        const val = currentValues[def.key];
        const tr = document.createElement('tr');

        const tdName = document.createElement('td');
        tdName.className = 'prop-name-cell';
        tdName.innerHTML = `<code>${def.key}</code><span class="prop-desc">${def.description}</span><span class="prop-css-var">${def.cssVar}</span>`;

        const tdType = document.createElement('td');
        tdType.innerHTML = `<span class="prop-type-pill">${def.type}${def.unit ? ` (${def.unit})` : ''}</span>`;

        const tdDef = document.createElement('td');
        tdDef.className = 'prop-default-cell';
        tdDef.textContent = String(def.defaultValue);

        const tdCtrl = document.createElement('td');
        const wrap = document.createElement('div');
        wrap.className = 'prop-control-cell';

        const range = document.createElement('input');
        range.type = 'range';
        range.min = String(def.min ?? 0);
        range.max = String(def.max ?? 1);
        range.step = String(def.step ?? 0.01);
        range.value = String(val);
        range.setAttribute('aria-label', `${def.key} slider`);

        const num = document.createElement('input');
        num.type = 'number';
        num.className = 'prop-num-input';
        num.min = String(def.min ?? 0);
        num.max = String(def.max ?? 1);
        num.step = String(def.step ?? 0.01);
        num.value = String(val);
        num.setAttribute('aria-label', `${def.key} value`);

        range.addEventListener('input', () => {
            const next = applySingleGlassProp(def, range.value, false);
            num.value = String(next);
        });
        range.addEventListener('change', () => {
            applySingleGlassProp(def, range.value, true);
        });
        num.addEventListener('change', () => {
            const next = applySingleGlassProp(def, num.value, true);
            range.value = String(next);
            num.value = String(next);
        });

        wrap.appendChild(range);
        wrap.appendChild(num);
        tdCtrl.appendChild(wrap);

        tr.appendChild(tdName);
        tr.appendChild(tdType);
        tr.appendChild(tdDef);
        tr.appendChild(tdCtrl);
        tbody.appendChild(tr);
    });
}

function updateSandboxPreviewCard(values) {
    const card = document.getElementById('sandbox-glass-card');
    const grain = document.getElementById('sandbox-glass-grain');
    const metrics = document.getElementById('sandbox-card-metrics');
    if (!card) return;
    const css = buildSandboxCardCss(values);
    card.style.borderRadius = css.borderRadius;
    card.style.backdropFilter = css.backdropFilter;
    card.style.webkitBackdropFilter = css.backdropFilter;
    card.style.boxShadow = css.boxShadow;
    if (grain) grain.style.opacity = css.grainOpacity;
    if (metrics) {
        metrics.innerHTML = '';
        [
            `n=${values.refractiveIndex ?? 1.9}`,
            `blur=${values.blur ?? 0}px`,
            `sat=${values.saturation ?? 2}`,
            `ab=${values.aberration ?? 0.8}`,
        ].forEach((label) => {
            const span = document.createElement('span');
            span.textContent = label;
            metrics.appendChild(span);
        });
    }
}

function syncSandboxFromStage() {
    sandboxValuesCache = readCurrentGlassPropValues();
    const editor = document.getElementById('sandbox-config-editor');
    const errEl = document.getElementById('sandbox-error');
    if (editor) editor.value = formatSandboxConfigJson(sandboxValuesCache);
    if (errEl) errEl.hidden = true;
    updateSandboxPreviewCard(sandboxValuesCache);
}


function initPropTableAndSandboxInternal() {
    const searchInput = document.getElementById('props-search-input');
    const catGroup = document.getElementById('props-cat-group');
    const btnResetProps = document.getElementById('btn-props-reset');
    const sandboxEditor = document.getElementById('sandbox-config-editor');
    const sandboxError = document.getElementById('sandbox-error');
    const btnApply = document.getElementById('btn-sandbox-apply');
    const btnSync = document.getElementById('btn-sandbox-sync');
    const btnCopy = document.getElementById('btn-sandbox-copy');
    const sandboxStage = document.getElementById('sandbox-stage');

    searchInput?.addEventListener('input', () => {
        activePropQuery = searchInput.value;
        renderInteractivePropTable();
    });

    catGroup?.addEventListener('click', (e) => {
        const btn = e.target.closest('.props-cat-btn[data-prop-cat]');
        if (!btn) return;
        activePropCategory = btn.dataset.propCat;
        catGroup.querySelectorAll('.props-cat-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderInteractivePropTable();
    });

    btnResetProps?.addEventListener('click', () => {
        GLASS_PROP_DEFINITIONS.forEach((def) => applySingleGlassProp(def, def.defaultValue, false));
        if (typeof scheduleHistoryCommit === 'function') scheduleHistoryCommit();
        renderInteractivePropTable();
        showToast('Props reset to defaults');
    });

    sandboxEditor?.addEventListener('input', () => {
        const parsed = parseSandboxConfigJson(sandboxEditor.value);
        if (!parsed.ok) {
            if (sandboxError) {
                sandboxError.textContent = parsed.error;
                sandboxError.hidden = false;
            }
            return;
        }
        if (sandboxError) sandboxError.hidden = true;
        sandboxValuesCache = { ...sandboxValuesCache, ...parsed.values };
        updateSandboxPreviewCard(sandboxValuesCache);
    });

    document.querySelectorAll('[data-sandbox-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const preset = SANDBOX_QUICK_PRESETS[btn.dataset.sandboxPreset];
            if (!preset) return;
            sandboxValuesCache = { ...readCurrentGlassPropValues(), ...preset.values };
            if (sandboxEditor) sandboxEditor.value = formatSandboxConfigJson(sandboxValuesCache);
            if (sandboxError) sandboxError.hidden = true;
            updateSandboxPreviewCard(sandboxValuesCache);
        });
    });

    document.querySelectorAll('.sandbox-bg-btn[data-sandbox-bg]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const mode = btn.dataset.sandboxBg;
            if (sandboxStage) sandboxStage.dataset.sandboxBg = mode;
            document.querySelectorAll('.sandbox-bg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        });
    });

    btnApply?.addEventListener('click', () => {
        if (!sandboxEditor) return;
        const parsed = parseSandboxConfigJson(sandboxEditor.value);
        if (!parsed.ok) {
            if (sandboxError) {
                sandboxError.textContent = parsed.error;
                sandboxError.hidden = false;
            }
            return;
        }
        if (sandboxError) sandboxError.hidden = true;
        const byKey = new Map(GLASS_PROP_DEFINITIONS.map((d) => [d.key, d]));
        Object.entries(parsed.values).forEach(([k, v]) => {
            const def = byKey.get(k);
            if (def) applySingleGlassProp(def, v, false);
        });
        if (typeof scheduleHistoryCommit === 'function') scheduleHistoryCommit();
        const ignoredNote = parsed.ignoredKeys.length ? ` (ignored: ${parsed.ignoredKeys.join(', ')})` : '';
        showToast(`Applied ${Object.keys(parsed.values).length} props to stage${ignoredNote}`);
        log(`sandbox → applied ${Object.keys(parsed.values).length} props`, 'commit');
    });

    btnSync?.addEventListener('click', () => {
        syncSandboxFromStage();
        showToast('Synced from stage');
    });

    btnCopy?.addEventListener('click', async () => {
        if (!sandboxEditor) return;
        try {
            await navigator.clipboard.writeText(sandboxEditor.value);
            showToast('Sandbox JSON copied');
        } catch {
            showToast('Select and copy JSON manually');
        }
    });
}

export function ensurePropSandboxInitialized(ctx) {
    _ctx = ctx;
    if (initialized) return;
    initialized = true;
    initPropTableAndSandboxInternal();
}

export { renderInteractivePropTable, syncSandboxFromStage };
