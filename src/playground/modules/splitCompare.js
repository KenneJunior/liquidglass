// Live CSS Blur vs Snell Optical Split Comparison Overlay
export function createSplitCompareController(ctx) {
    const { stageCanvas, log, isPresetCompareOpen, closePresetCompare } = ctx;

    let splitCompareEnabled = false;
    let splitCompareRatio = 0.5;
    let splitCompareRaf = null;
    const compareOverlayEl = document.getElementById('compare-css-overlay');
    const compareDividerEl = document.getElementById('compare-divider');
    const btnSplitCompare = document.getElementById('btn-split-compare');
    const compareMirrors = new Map();
    
    function clearSplitCompareClips() {
        document.querySelectorAll('[data-lg-surface]').forEach((el) => {
            el.style.clipPath = '';
            el.style.webkitClipPath = '';
        });
        compareMirrors.forEach((mirror) => mirror.remove());
        compareMirrors.clear();
        if (compareOverlayEl) compareOverlayEl.replaceChildren();
    }
    
    function syncSplitCompareFrame() {
        if (!splitCompareEnabled || !stageCanvas || !compareOverlayEl || !compareDividerEl) return;
    
        const canvasRect = stageCanvas.getBoundingClientRect();
        const splitX = canvasRect.left + canvasRect.width * splitCompareRatio;
        const splitPct = (splitCompareRatio * 100).toFixed(3);
    
        compareOverlayEl.style.top = `${stageCanvas.scrollTop}px`;
        compareOverlayEl.style.height = `${stageCanvas.clientHeight}px`;
        compareOverlayEl.style.clipPath = `inset(0 calc(100% - ${splitPct}%) 0 0)`;
        compareOverlayEl.style.webkitClipPath = `inset(0 calc(100% - ${splitPct}%) 0 0)`;
    
        compareDividerEl.style.top = `${stageCanvas.scrollTop}px`;
        compareDividerEl.style.height = `${stageCanvas.clientHeight}px`;
        compareDividerEl.style.left = `${splitPct}%`;
    
        const activeSurfaces = new Set();
        document.querySelectorAll('#canvas [data-lg-surface]').forEach((el) => {
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden') {
                el.style.clipPath = '';
                el.style.webkitClipPath = '';
                return;
            }
            const rect = el.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
    
            activeSurfaces.add(el);
    
            // Clip left side of real Snell surface cleanly so it doesn't double-blur beneath the CSS mirror
            const leftCut = Math.max(0, Math.min(rect.width, splitX - rect.left));
            if (leftCut > 0.5) {
                const clipVal = leftCut >= rect.width ? 'inset(0 0 0 100%)' : `inset(0 0 0 ${leftCut.toFixed(1)}px)`;
                el.style.clipPath = clipVal;
                el.style.webkitClipPath = clipVal;
            } else {
                el.style.clipPath = '';
                el.style.webkitClipPath = '';
            }
    
            // Render/update flat CSS backdrop-filter: blur() mirror on the left side
            let mirror = compareMirrors.get(el);
            if (!mirror) {
                mirror = document.createElement('div');
                mirror.className = 'lg-compare-css-mirror';
                compareOverlayEl.appendChild(mirror);
                compareMirrors.set(el, mirror);
            }
    
            const textNode = Array.from(el.childNodes).find((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
            const desiredText = textNode ? textNode.textContent.trim() : '';
            if (mirror.textContent !== desiredText) {
                mirror.textContent = desiredText;
            }
    
            mirror.style.left = `${(rect.left - canvasRect.left).toFixed(1)}px`;
            mirror.style.top = `${(rect.top - canvasRect.top).toFixed(1)}px`;
            mirror.style.width = `${rect.width.toFixed(1)}px`;
            mirror.style.height = `${rect.height.toFixed(1)}px`;
            mirror.style.borderRadius = cs.borderRadius;
            mirror.style.fontSize = cs.fontSize;
            mirror.style.fontWeight = cs.fontWeight;
        });
    
        // Remove stale mirrors for surfaces no longer visible
        for (const [surfEl, mirror] of compareMirrors.entries()) {
            if (!activeSurfaces.has(surfEl)) {
                surfEl.style.clipPath = '';
                surfEl.style.webkitClipPath = '';
                mirror.remove();
                compareMirrors.delete(surfEl);
            }
        }
    
        splitCompareRaf = requestAnimationFrame(syncSplitCompareFrame);
    }
    
    function setSplitCompareEnabled(enabled) {
        splitCompareEnabled = Boolean(enabled);
        if (compareOverlayEl) compareOverlayEl.hidden = !splitCompareEnabled;
        if (compareDividerEl) compareDividerEl.hidden = !splitCompareEnabled;
        if (btnSplitCompare) {
            btnSplitCompare.classList.toggle('active', splitCompareEnabled);
            btnSplitCompare.setAttribute('aria-pressed', String(splitCompareEnabled));
        }
        if (splitCompareRaf !== null) {
            cancelAnimationFrame(splitCompareRaf);
            splitCompareRaf = null;
        }
        if (splitCompareEnabled) {
            if (isPresetCompareOpen?.()) { closePresetCompare?.(); }
            splitCompareRaf = requestAnimationFrame(syncSplitCompareFrame);
            log('split compare (CSS blur vs Snell) → ON', 'commit');
        } else {
            clearSplitCompareClips();
            log('split compare → OFF', 'commit');
        }
    }
    
    btnSplitCompare?.addEventListener('click', () => setSplitCompareEnabled(!splitCompareEnabled));
    
    if (compareDividerEl && stageCanvas) {
        let draggingSplit = false;
        const updateSplitFromClient = (clientX) => {
            const rect = stageCanvas.getBoundingClientRect();
            if (rect.width <= 0) return;
            splitCompareRatio = Math.max(0.08, Math.min(0.92, (clientX - rect.left) / rect.width));
        };
        compareDividerEl.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            draggingSplit = true;
            compareDividerEl.classList.add('is-dragging');
            compareDividerEl.setPointerCapture?.(e.pointerId);
            updateSplitFromClient(e.clientX);
        });
        compareDividerEl.addEventListener('pointermove', (e) => {
            if (!draggingSplit) return;
            updateSplitFromClient(e.clientX);
        });
        const endSplitDrag = (e) => {
            if (!draggingSplit) return;
            draggingSplit = false;
            compareDividerEl.classList.remove('is-dragging');
            compareDividerEl.releasePointerCapture?.(e.pointerId);
        };
        compareDividerEl.addEventListener('pointerup', endSplitDrag);
        compareDividerEl.addEventListener('pointercancel', endSplitDrag);
        compareDividerEl.addEventListener('keydown', (e) => {
            const step = e.shiftKey ? 0.08 : 0.03;
            if (e.key === 'ArrowLeft') splitCompareRatio = Math.max(0.08, splitCompareRatio - step);
            else if (e.key === 'ArrowRight') splitCompareRatio = Math.min(0.92, splitCompareRatio + step);
            else return;
            e.preventDefault();
        });
    }

    return { setSplitCompareEnabled, isEnabled: () => splitCompareEnabled };
}
