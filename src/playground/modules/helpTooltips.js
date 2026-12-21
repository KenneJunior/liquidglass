// Viewport-safe floating help tooltip popover for inspector controls
export function initHelpTooltips() {
    const popover = document.getElementById('lg-tip-popover');
    if (!popover) return;

    document.querySelectorAll('#panel .tip[data-tip]').forEach(el => {
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
        el.setAttribute('role', 'button');
        el.setAttribute('aria-label', el.getAttribute('data-tip') || 'Help');
    });

    let activeTip = null;
    const positionPopover = (tipEl) => {
        const text = tipEl.getAttribute('data-tip');
        if (!text) return;
        popover.textContent = text;
        popover.hidden = false;
        popover.classList.remove('is-open');

        const rect = tipEl.getBoundingClientRect();
        const popW = Math.min(248, window.innerWidth - 20);
        popover.style.maxWidth = `${popW}px`;
        const popRect = popover.getBoundingClientRect();

        const panel = tipEl.closest?.('#panel');
        const panelRect = panel ? panel.getBoundingClientRect() : null;
        let left = (panelRect && panelRect.left >= popRect.width + 20)
            ? panelRect.left - popRect.width - 10
            : rect.left - popRect.width - 10;
        if (left < 10) {
            left = Math.min(window.innerWidth - popRect.width - 10, Math.max(10, rect.right + 10));
        }
        let top = rect.top + rect.height / 2 - popRect.height / 2;
        top = Math.max(10, Math.min(window.innerHeight - popRect.height - 10, top));

        popover.style.left = `${Math.round(left)}px`;
        popover.style.top = `${Math.round(top)}px`;
        popover.classList.add('is-open');
    };

    const hidePopover = () => {
        activeTip = null;
        popover.classList.remove('is-open');
        popover.hidden = true;
    };

    document.addEventListener('pointerover', e => {
        const tip = e.target.closest?.('.tip[data-tip]');
        if (!tip) return;
        activeTip = tip;
        positionPopover(tip);
    });
    document.addEventListener('pointerout', e => {
        const tip = e.target.closest?.('.tip[data-tip]');
        if (!tip || tip !== activeTip) return;
        if (!tip.contains(e.relatedTarget)) hidePopover();
    });
    document.addEventListener('focusin', e => {
        const tip = e.target.closest?.('.tip[data-tip]');
        if (!tip) return;
        activeTip = tip;
        positionPopover(tip);
    });
    document.addEventListener('focusout', e => {
        const tip = e.target.closest?.('.tip[data-tip]');
        if (tip && tip === activeTip) hidePopover();
    });
    document.addEventListener('click', e => {
        const tip = e.target.closest?.('.tip[data-tip]');
        if (tip) {
            e.stopPropagation();
            if (activeTip === tip && !popover.hidden) hidePopover();
            else {
                activeTip = tip;
                positionPopover(tip);
            }
        } else if (!popover.hidden) {
            hidePopover();
        }
    });
    document.getElementById('panel')?.addEventListener('scroll', hidePopover, { passive: true });
    window.addEventListener('resize', hidePopover, { passive: true });
}
