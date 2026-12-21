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

    function initGitHubPagesShare() {
        const GH_PAGES_BASE = 'https://kennejunior.github.io/liquidglass/';
        const wrap = document.getElementById('gh-pages-wrap');
        const trigger = document.getElementById('btn-gh-pages');
        const popover = document.getElementById('gh-pages-popover');
        const closeBtn = document.getElementById('btn-gh-pages-close');
        const snippetEl = document.getElementById('gh-pages-md-output');
        const directLink = document.getElementById('gh-pages-direct-link');
        const openLive = document.getElementById('btn-gh-open-live');
        const scopeBtns = Array.from(document.querySelectorAll('#gh-pages-popover .gh-pages-scope-btn'));
        const scopeTabBtn = document.getElementById('gh-pages-scope-tab');
        const copyMdBtn = document.getElementById('btn-gh-copy-md');
        const copyUrlBtn = document.getElementById('btn-gh-copy-url');
        const footerCopyBtn = document.getElementById('btn-footer-copy-md');
        if (!trigger || !popover || !snippetEl) return;

        let activeScope = 'full';

        const getActiveTabMeta = () => {
            const btn = document.querySelector('#main-tabs .tab-btn.active');
            const id = (btn?.getAttribute('data-tab') || 'surface').trim();
            const label = (btn?.textContent || 'Surface').trim();
            return { id, label };
        };

        const buildPayload = (scopeOverride) => {
            const scope = scopeOverride || activeScope;
            const { id, label } = getActiveTabMeta();
            const isTab = scope === 'tab' && id !== 'surface';
            const url = isTab ? `${GH_PAGES_BASE}?tab=${encodeURIComponent(id)}` : GH_PAGES_BASE;
            const badgeText = isTab ? `demo-${encodeURIComponent(label)}` : 'demo-live';
            const altText = isTab ? `Liquid Glass — ${label} Demo` : 'Liquid Glass — Live Demo';
            const markdown = `[![${altText}](https://img.shields.io/badge/${badgeText}-6366f1?logo=githubpages&logoColor=white)](${url})`;
            return { url, markdown, id, label, isTab };
        };

        const renderPayload = () => {
            const { label, id } = getActiveTabMeta();
            if (scopeTabBtn) {
                scopeTabBtn.textContent = id === 'surface' ? 'Surface Demo' : `${label} Demo`;
            }
            const payload = buildPayload();
            snippetEl.value = payload.markdown;
            if (directLink) {
                directLink.href = payload.url;
                directLink.textContent = `${payload.url.replace('https://', '')} ↗`;
            }
            if (openLive) {
                openLive.href = payload.url;
            }
            scopeBtns.forEach((btn) => {
                const isActive = btn.dataset.ghScope === activeScope;
                btn.classList.toggle('active', isActive);
                btn.setAttribute('aria-pressed', String(isActive));
            });
        };

        const copyText = async (text) => {
            try {
                if (navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(text);
                    return true;
                }
            } catch { /* fallback below */ }
            try {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.setAttribute('readonly', '');
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                const ok = document.execCommand('copy');
                document.body.removeChild(ta);
                return ok;
            } catch {
                return false;
            }
        };

        const flashCopied = (btn, doneLabel, resetLabel) => {
            if (!btn) return;
            const prev = resetLabel || btn.dataset.defaultLabel || btn.textContent;
            btn.dataset.defaultLabel = prev;
            btn.textContent = doneLabel;
            btn.classList.add('is-copied');
            window.clearTimeout(btn._copyTimer);
            btn._copyTimer = window.setTimeout(() => {
                btn.textContent = btn.dataset.defaultLabel || prev;
                btn.classList.remove('is-copied');
            }, 1600);
        };

        const setOpen = (open) => {
            popover.hidden = !open;
            trigger.setAttribute('aria-expanded', String(open));
            if (open) {
                setTopbarMoreOpen?.(false);
                renderPayload();
            }
        };

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            setOpen(popover.hidden);
        });

        closeBtn?.addEventListener('click', () => {
            setOpen(false);
            trigger.focus();
        });

        scopeBtns.forEach((btn) => {
            btn.addEventListener('click', () => {
                activeScope = btn.dataset.ghScope === 'tab' ? 'tab' : 'full';
                renderPayload();
            });
        });

        snippetEl.addEventListener('focus', () => snippetEl.select());

        copyMdBtn?.addEventListener('click', async () => {
            const { markdown, label, isTab } = buildPayload();
            if (await copyText(markdown)) {
                flashCopied(copyMdBtn, 'Copied!', 'Copy Markdown');
                log?.(`copied Markdown badge (${isTab ? label : 'Full Playground'})`, 'live');
            }
        });

        copyUrlBtn?.addEventListener('click', async () => {
            const { url } = buildPayload();
            if (await copyText(url)) {
                flashCopied(copyUrlBtn, 'Copied!', 'Copy URL');
                log?.(`copied GitHub Pages URL`, 'live');
            }
        });

        footerCopyBtn?.addEventListener('click', async (e) => {
            e.stopPropagation();
            const { markdown } = buildPayload('full');
            if (await copyText(markdown)) {
                flashCopied(footerCopyBtn, 'Copied!', 'Copy MD');
                log?.('copied GitHub Pages Markdown badge', 'live');
            }
        });

        document.getElementById('main-tabs')?.addEventListener('click', () => {
            if (!popover.hidden) {
                requestAnimationFrame(renderPayload);
            }
        });

        document.addEventListener('click', (e) => {
            if (!popover.hidden && !wrap?.contains(e.target)) {
                setOpen(false);
            }
        });

        document.addEventListener('keydown', (e) => {
            if (!popover.hidden && e.key === 'Escape') {
                e.preventDefault();
                setOpen(false);
                trigger.focus();
            }
        });

        renderPayload();
    }

    function initComponentGallery() {
        const filterBtns = Array.from(document.querySelectorAll('#tab-gallery .gallery-filter-btn'));
        const cards = Array.from(document.querySelectorAll('#gallery-grid .gallery-card'));
        const jumpTriggers = Array.from(document.querySelectorAll('[data-gallery-target]'));
        const backdropBtns = Array.from(document.querySelectorAll('#panel-gallery [data-gallery-backdrop]'));
        if (!cards.length && !jumpTriggers.length) return;

        filterBtns.forEach((btn) => {
            btn.addEventListener('click', () => {
                const filter = btn.dataset.galleryFilter || 'all';
                filterBtns.forEach((b) => {
                    const active = b === btn;
                    b.classList.toggle('active', active);
                    b.setAttribute('aria-pressed', String(active));
                });
                cards.forEach((card) => {
                    const cat = card.dataset.galleryCat || '';
                    card.hidden = filter !== 'all' && cat !== filter;
                });
            });
        });

        jumpTriggers.forEach((el) => {
            el.addEventListener('click', () => {
                const target = el.dataset.galleryTarget;
                if (!target) return;
                const navBtn = document.querySelector(`#main-tabs .tab-btn[data-tab="${target}"]`);
                if (navBtn) {
                    navBtn.click();
                    const canvas = document.getElementById('canvas');
                    if (canvas) canvas.scrollTop = 0;
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                }
            });
        });

        backdropBtns.forEach((btn) => {
            btn.addEventListener('click', () => {
                const mode = btn.dataset.galleryBackdrop;
                if (!mode) return;
                const item = document.querySelector(`#backdrop-dropdown-menu [data-backdrop="${mode}"]`);
                item?.click();
            });
        });
    }

    initPresetManageDisclosure();
    initTopbarOverflowMenu();
    initCollapsibleConsoleBar();
    initInspectorSearchAndJump();
    initGitHubPagesShare();
    initComponentGallery();

    return {
        setTopbarMoreOpen: (open) => setTopbarMoreOpen?.(open),
        refreshInspectorQuickJump: () => refreshInspectorQuickJump?.(),
        applyInspectorSearch: () => applyInspectorSearch?.(),
    };
}
