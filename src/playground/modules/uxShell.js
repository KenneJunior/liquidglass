// Playground UX Shell — overflow menu, collapsible console bar, preset disclosure, inspector search & jump
import {
    makeSectionJumpLabel,
    matchesInspectorQuery,
    normalizeInspectorQuery,
    slugifySectionId,
} from '../inspectorSearch.ts';

const CONSOLE_HIDDEN_KEY = 'lg_console_hidden_v1';

export function initUxShell(ctx) {
    const { log } = ctx;
    let setTopbarMoreOpen = null;
    let refreshInspectorQuickJump = null;
    let applyInspectorSearch = null;

    function initTopbarOverflowMenu() {
        const trigger = document.getElementById('btn-topbar-more');
        const menu = document.getElementById('topbar-more-menu');
        const btnReset = document.getElementById('btn-reset');
        if (!trigger || !menu) return;
    
        setTopbarMoreOpen = (open) => {
            menu.hidden = !open;
            trigger.setAttribute('aria-expanded', String(open));
            if (open) {
                const a11yPop = document.getElementById('a11y-popover');
                const btnA11y = document.getElementById('btn-a11y');
                if (a11yPop?.classList.contains('open')) {
                    a11yPop.classList.remove('open');
                    btnA11y?.classList.remove('is-open');
                    btnA11y?.setAttribute('aria-expanded', 'false');
                }
            }
        };
    
        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            setTopbarMoreOpen(menu.hidden);
        });
    
        btnReset?.addEventListener('click', () => {
            setTopbarMoreOpen(false);
        });
    
        document.addEventListener('click', (e) => {
            if (!menu.hidden && !e.target.closest?.('#topbar-more-wrap')) {
                setTopbarMoreOpen(false);
            }
        });
    
        document.addEventListener('keydown', (e) => {
            if (menu.hidden) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                setTopbarMoreOpen(false);
                trigger.focus();
                return;
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                const items = Array.from(menu.querySelectorAll('[role="menuitem"]:not(:disabled)'));
                if (!items.length) return;
                e.preventDefault();
                const cur = items.indexOf(document.activeElement);
                const next = e.key === 'ArrowDown'
                    ? (cur + 1) % items.length
                    : (cur - 1 + items.length) % items.length;
                items[next].focus();
            }
        });
    }
    
    function initCollapsibleConsoleBar() {
        const bar = document.getElementById('console-bar');
        const btnExpand = document.getElementById('btn-console-expand');
        const btnHide = document.getElementById('btn-console-hide');
        const pill = document.getElementById('console-restore-pill');
        if (!bar || !btnHide || !pill) return;
    
        const setHidden = (hidden, persist = true) => {
            document.body.classList.toggle('console-hidden', hidden);
            pill.hidden = !hidden;
            if (hidden) bar.classList.remove('open');
            if (btnExpand) {
                btnExpand.setAttribute('aria-expanded', String(bar.classList.contains('open')));
                btnExpand.textContent = bar.classList.contains('open') ? 'Shrink' : 'Expand';
            }
            if (persist) {
                try { localStorage.setItem(CONSOLE_HIDDEN_KEY, hidden ? '1' : '0'); } catch {}
            }
        };
    
        btnExpand?.addEventListener('click', (e) => {
            e.stopPropagation();
            const isOpen = bar.classList.toggle('open');
            btnExpand.setAttribute('aria-expanded', String(isOpen));
            btnExpand.textContent = isOpen ? 'Shrink' : 'Expand';
        });
    
        btnHide.addEventListener('click', (e) => {
            e.stopPropagation();
            setHidden(true);
        });
    
        pill.addEventListener('click', () => {
            setHidden(false);
        });
    
        let savedHidden = false;
        try { savedHidden = localStorage.getItem(CONSOLE_HIDDEN_KEY) === '1'; } catch {}
        if (savedHidden) setHidden(true, false);
    }
    
    function initPresetManageDisclosure() {
        const toggle = document.getElementById('btn-toggle-preset-manage');
        const body = document.getElementById('preset-manage-body');
        if (!toggle || !body) return;
    
        const setExpanded = (expanded) => {
            body.hidden = !expanded;
            toggle.setAttribute('aria-expanded', String(expanded));
        };
    
        toggle.addEventListener('click', () => {
            setExpanded(body.hidden);
        });
    
        toggle.__setPresetManageExpanded = setExpanded;
    }
    
    function initInspectorSearchAndJump() {
        const panel = document.getElementById('panel');
        const input = document.getElementById('inspector-search-input');
        const clearBtn = document.getElementById('btn-inspector-search-clear');
        const countEl = document.getElementById('inspector-search-count');
        const jumpBar = document.getElementById('inspector-quick-jump');
        const emptyState = document.getElementById('inspector-empty-state');
        const emptyText = document.getElementById('inspector-empty-text');
        const emptyClear = document.getElementById('btn-inspector-empty-clear');
        const tools = document.getElementById('panel-tools');
        if (!panel || !input || !jumpBar) return;
    
        const getActivePanel = () => panel.querySelector('.tab-content.active');
    
        const expandSectionHead = (head) => {
            const body = head?.nextElementSibling;
            if (!head || !body || !body.classList.contains('ps-body')) return;
            if (body.classList.contains('is-collapsed')) {
                head.classList.remove('is-collapsed');
                body.classList.remove('is-collapsed');
                body.hidden = false;
                const toggle = head.querySelector('.ps-toggle');
                if (toggle) toggle.setAttribute('aria-expanded', 'true');
            }
        };
    
        refreshInspectorQuickJump = () => {
            const active = getActivePanel();
            jumpBar.innerHTML = '';
            if (!active) return;
            const heads = Array.from(active.querySelectorAll('.ps-head'));
            if (heads.length <= 1) {
                jumpBar.hidden = true;
                return;
            }
            jumpBar.hidden = false;
            heads.forEach((head, idx) => {
                const titleEl = head.querySelector('.ps-head-title') || head;
                const rawTitle = (titleEl.textContent || `Section ${idx + 1}`).trim();
                const anchorId = slugifySectionId(active.id, rawTitle, idx);
                head.id = anchorId;
    
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = `ijump-chip${idx === 0 ? ' is-active' : ''}`;
                chip.textContent = makeSectionJumpLabel(rawTitle);
                chip.title = rawTitle;
                chip.addEventListener('click', () => {
                    expandSectionHead(head);
                    jumpBar.querySelectorAll('.ijump-chip').forEach((c) => c.classList.remove('is-active'));
                    chip.classList.add('is-active');
                    const offset = (tools?.offsetHeight || 84) + 6;
                    const top = head.offsetTop - offset;
                    panel.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
                });
                jumpBar.appendChild(chip);
            });
        };
    
        applyInspectorSearch = () => {
            const active = getActivePanel();
            if (!active) return;
            const query = normalizeInspectorQuery(input.value);
            if (clearBtn) clearBtn.hidden = !query;
    
            const heads = Array.from(active.querySelectorAll('.ps-head'));
            let matchCount = 0;
    
            // Clear previous search visibility states
            active.querySelectorAll('.inspector-search-hidden').forEach((el) => {
                el.classList.remove('inspector-search-hidden');
            });
    
            if (!query) {
                if (countEl) countEl.hidden = true;
                if (emptyState) emptyState.hidden = true;
                return;
            }
    
            heads.forEach((head) => {
                const body = head.nextElementSibling;
                if (!body || !body.classList.contains('ps-body')) return;
                const headText = head.textContent || '';
                const headMatches = matchesInspectorQuery(headText, query);
                const children = Array.from(body.children);
                let sectionHits = 0;
    
                children.forEach((child) => {
                    const isPresetManage = child.id === 'preset-manage-card';
                    const childText = child.textContent || '';
                    const tipText = Array.from(child.querySelectorAll('[data-tip]'))
                        .map((t) => t.getAttribute('data-tip') || '').join(' ');
                    const cssAttr = child.getAttribute('data-css') || '';
                    const hit = headMatches || matchesInspectorQuery(`${childText} ${tipText} ${cssAttr}`, query);
                    child.classList.toggle('inspector-search-hidden', !hit);
                    if (hit) {
                        sectionHits++;
                        if (isPresetManage) {
                            const toggle = document.getElementById('btn-toggle-preset-manage');
                            toggle?.__setPresetManageExpanded?.(true);
                        }
                    }
                });
    
                if (sectionHits === 0) {
                    head.classList.add('inspector-search-hidden');
                    body.classList.add('inspector-search-hidden');
                } else {
                    expandSectionHead(head);
                    matchCount += sectionHits;
                }
            });
    
            if (countEl) {
                countEl.hidden = false;
                countEl.textContent = String(matchCount);
            }
            if (emptyState) {
                emptyState.hidden = matchCount > 0;
                if (emptyText) emptyText.textContent = `No controls match "${input.value.trim()}".`;
            }
        };
    
        const clearSearch = () => {
            input.value = '';
            applyInspectorSearch();
            input.focus();
        };
    
        input.addEventListener('input', applyInspectorSearch);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && input.value) {
                e.preventDefault();
                e.stopPropagation();
                clearSearch();
            }
        });
        clearBtn?.addEventListener('click', clearSearch);
        emptyClear?.addEventListener('click', clearSearch);
    
        refreshInspectorQuickJump();
    }

    initPresetManageDisclosure();
    initTopbarOverflowMenu();
    initCollapsibleConsoleBar();
    initInspectorSearchAndJump();

    return {
        setTopbarMoreOpen: (open) => setTopbarMoreOpen?.(open),
        refreshInspectorQuickJump: () => refreshInspectorQuickJump?.(),
        applyInspectorSearch: () => applyInspectorSearch?.(),
    };
}
