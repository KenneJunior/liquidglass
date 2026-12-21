// Shared Playground DOM, Color, Debounce & Panel Binding Utilities
export function getVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '0';
}

export function setVar(name, val) {
    document.documentElement.style.setProperty(name, val);
}

export function hexToRgba(hex, a = 1) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${a})`;
}

export function hexToRgbArr(hex) {
    return [
        parseInt(hex.slice(1, 3), 16),
        parseInt(hex.slice(3, 5), 16),
        parseInt(hex.slice(5, 7), 16),
    ];
}

export function bindPanelRange(id, onValue) {
    const ctrl = document.getElementById(id);
    const input = ctrl?.querySelector('input[type="range"]');
    if (!input || typeof onValue !== 'function') return;
    input.addEventListener('input', () => {
        const v = parseFloat(input.value);
        if (Number.isFinite(v)) onValue(v);
    });
}

const rebuildTimers = {};
export function debounce(key, fn, delay = 320) {
    clearTimeout(rebuildTimers[key]);
    rebuildTimers[key] = setTimeout(fn, delay);
}

const TOAST_ICONS = {
    success: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 8.5 6.5 12 13 4.5"/></svg>',
    info: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><line x1="8" y1="7" x2="8" y2="11"/><circle cx="8" cy="4.7" r="0.6" fill="currentColor" stroke="none"/></svg>',
    warn: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2L14.2 13H1.8L8 2.2Z"/><line x1="8" y1="6.4" x2="8" y2="9.4"/><circle cx="8" cy="11.4" r="0.55" fill="currentColor" stroke="none"/></svg>',
    error: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><line x1="5.6" y1="5.6" x2="10.4" y2="10.4"/><line x1="10.4" y1="5.6" x2="5.6" y2="10.4"/></svg>',
};

let toastTimer = null;
export function showToast(msg = 'Copied!') {
    const t = document.getElementById('toast');
    const iconEl = document.getElementById('toast-icon');
    const titleEl = document.getElementById('toast-title');
    const badgeEl = document.getElementById('toast-badge');
    const detailEl = document.getElementById('toast-detail');
    if (!t || !titleEl) return;

    const opts = typeof msg === 'string'
        ? { title: msg, tone: 'success', badge: '', detail: '', duration: 2200 }
        : {
            title: msg.title || 'Done',
            tone: msg.tone || 'success',
            badge: msg.badge || '',
            detail: msg.detail || '',
            duration: msg.duration ?? 3600,
        };

    t.dataset.tone = opts.tone;
    if (iconEl) iconEl.innerHTML = TOAST_ICONS[opts.tone] || TOAST_ICONS.success;
    titleEl.textContent = opts.title;
    if (badgeEl) badgeEl.textContent = opts.badge;
    if (detailEl) detailEl.textContent = opts.detail;

    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), opts.duration);
}

const logLines = [];
export function log(msg, type = 'live') {
    const logOutput = document.getElementById('log-output');
    if (!logOutput) return;
    const now = new Date().toLocaleTimeString('en-US', { hour12: false });
    const line = document.createElement('div');
    line.className = `log-line${type === 'commit' ? ' commit' : type === 'warn' ? ' warn' : ''}`;
    line.textContent = `${now}  ${msg}`;
    logOutput.prepend(line);
    logLines.unshift(line);
    if (logLines.length > 80) { logLines.pop().remove(); }
}
