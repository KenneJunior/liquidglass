// Live FPS Monitor — pauses rAF cleanly when tab is hidden
export function startFpsMonitor() {
    const badge = document.getElementById('fps-badge');
    const valEl = document.getElementById('fps-value');
    if (!badge || !valEl) return;

    let frames = 0;
    let lastSample = performance.now();
    let lastFpsStr = '';
    let lastWarn = false;
    let lastLow = false;
    let rafId = 0;

    const tick = (now) => {
        if (document.hidden) {
            rafId = 0;
            return;
        }
        frames++;
        const elapsed = now - lastSample;
        if (elapsed >= 500) {
            const fps = Math.round((frames * 1000) / elapsed);
            const fpsStr = String(fps);
            if (fpsStr !== lastFpsStr) {
                lastFpsStr = fpsStr;
                valEl.textContent = fpsStr;
            }
            const nextWarn = fps >= 30 && fps < 50;
            const nextLow = fps < 30;
            if (nextWarn !== lastWarn) {
                lastWarn = nextWarn;
                badge.classList.toggle('warn', nextWarn);
            }
            if (nextLow !== lastLow) {
                lastLow = nextLow;
                badge.classList.toggle('low', nextLow);
            }
            frames = 0;
            lastSample = now;
        }
        rafId = requestAnimationFrame(tick);
    };

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
            frames = 0;
            lastSample = performance.now();
            if (!rafId) rafId = requestAnimationFrame(tick);
        } else if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
    });

    rafId = requestAnimationFrame(tick);
}
