// Dock Showcase: Mode switcher between Magnifying Dock and Scroll-Reactive Bottom Nav Pill
import { LiquidGlass } from '../../index.ts';
import imgAurora from '../../assets/images/studio_aurora_bg_1797819642187.jpg';
import imgMarble from '../../assets/images/studio_marble_gold_bg_1797819642940.jpg';
import imgNeon from '../../assets/images/studio_neon_reflections_bg_1797819643087.jpg';
import imgHorizon from '../../assets/images/studio_horizon_dunes_bg_1797819643870.jpg';
import imgBotanical from '../../assets/images/studio_botanical_glass_bg_1797819644662.jpg';

let navPillInstance = null;
let dockSwitcherInitialized = false;
let currentDockMode = 'magnifying';
let latestExportStateGetter = null;

const LUCIDE_ICON_CATALOG = [
    { key: 'home', label: 'Home', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5"/></svg>` },
    { key: 'compass', label: 'Compass', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="15.8 8.2 13.7 13.7 8.2 15.8 10.3 10.3 15.8 8.2"/></svg>` },
    { key: 'bookmark', label: 'Bookmark', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>` },
    { key: 'bell', label: 'Bell', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>` },
    { key: 'user', label: 'User', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/></svg>` },
    { key: 'search', label: 'Search', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>` },
    { key: 'sparkles', label: 'Sparkles', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/><path d="M5 3v4"/><path d="M3 5h4"/></svg>` },
    { key: 'layers', label: 'Layers', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 2 8.5 12 14 22 8.5 12 3"/><polyline points="2 13.5 12 19 22 13.5"/><polyline points="2 17.5 12 23 22 17.5" opacity="0.55"/></svg>` },
    { key: 'heart', label: 'Heart', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 12.6 12 20l-7.5-7.4A5 5 0 0 1 12 6a5 5 0 0 1 7.5 6.6Z"/></svg>` },
    { key: 'star', label: 'Star', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2.5 15 8.6 21.7 9.6 16.8 14.3 18 21 12 17.8 6 21 7.2 14.3 2.3 9.6 9 8.6 12 2.5"/></svg>` },
    { key: 'flame', label: 'Flame', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5Z"/></svg>` },
    { key: 'camera', label: 'Camera', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13.5" r="3.5"/></svg>` },
    { key: 'music', label: 'Music', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l11-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>` },
    { key: 'folder', label: 'Folder', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg>` },
    { key: 'sliders', label: 'Sliders', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="17" r="2" fill="currentColor"/></svg>` },
    { key: 'mail', label: 'Mail', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>` },
    { key: 'calendar', label: 'Calendar', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><line x1="16" y1="3" x2="16" y2="7"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="3" y1="10" x2="21" y2="10"/></svg>` },
    { key: 'zap', label: 'Zap', markup: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>` },
];

const FA_ICON_CATALOG = [
    { key: 'fa-house', label: 'House', markup: `<i class="fa-solid fa-house" aria-hidden="true"></i>` },
    { key: 'fa-compass', label: 'Compass', markup: `<i class="fa-solid fa-compass" aria-hidden="true"></i>` },
    { key: 'fa-bookmark', label: 'Bookmark', markup: `<i class="fa-solid fa-bookmark" aria-hidden="true"></i>` },
    { key: 'fa-bell', label: 'Bell', markup: `<i class="fa-solid fa-bell" aria-hidden="true"></i>` },
    { key: 'fa-user', label: 'User', markup: `<i class="fa-solid fa-user" aria-hidden="true"></i>` },
    { key: 'fa-magnifying-glass', label: 'Search', markup: `<i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>` },
    { key: 'fa-wand-magic-sparkles', label: 'Sparkles', markup: `<i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i>` },
    { key: 'fa-layer-group', label: 'Layers', markup: `<i class="fa-solid fa-layer-group" aria-hidden="true"></i>` },
    { key: 'fa-heart', label: 'Heart', markup: `<i class="fa-solid fa-heart" aria-hidden="true"></i>` },
    { key: 'fa-star', label: 'Star', markup: `<i class="fa-solid fa-star" aria-hidden="true"></i>` },
    { key: 'fa-fire', label: 'Fire', markup: `<i class="fa-solid fa-fire" aria-hidden="true"></i>` },
    { key: 'fa-camera', label: 'Camera', markup: `<i class="fa-solid fa-camera" aria-hidden="true"></i>` },
    { key: 'fa-music', label: 'Music', markup: `<i class="fa-solid fa-music" aria-hidden="true"></i>` },
    { key: 'fa-folder', label: 'Folder', markup: `<i class="fa-solid fa-folder" aria-hidden="true"></i>` },
    { key: 'fa-sliders', label: 'Sliders', markup: `<i class="fa-solid fa-sliders" aria-hidden="true"></i>` },
    { key: 'fa-envelope', label: 'Mail', markup: `<i class="fa-solid fa-envelope" aria-hidden="true"></i>` },
    { key: 'fa-calendar', label: 'Calendar', markup: `<i class="fa-solid fa-calendar" aria-hidden="true"></i>` },
    { key: 'fa-bolt', label: 'Bolt', markup: `<i class="fa-solid fa-bolt" aria-hidden="true"></i>` },
];

const DEFAULT_SLOT_ICONS = {
    home: { lib: 'lucide', key: 'home' },
    explore: { lib: 'lucide', key: 'compass' },
    saved: { lib: 'lucide', key: 'bookmark' },
    activity: { lib: 'lucide', key: 'bell' },
    profile: { lib: 'lucide', key: 'user' },
};

function getCatalog(lib) {
    return lib === 'fa' ? FA_ICON_CATALOG : LUCIDE_ICON_CATALOG;
}

function resolveIconMarkup(entry) {
    if (!entry) return LUCIDE_ICON_CATALOG[0].markup;
    const found = getCatalog(entry.lib).find((item) => item.key === entry.key);
    return found ? found.markup : LUCIDE_ICON_CATALOG[0].markup;
}

const ALL_NAV_ITEMS = [
    { id: 'home', label: 'Home' },
    { id: 'explore', label: 'Explore' },
    { id: 'saved', label: 'Saved' },
    { id: 'activity', label: 'Activity' },
    { id: 'profile', label: 'Profile' },
];

const FEED_SECTIONS = {
    home: {
        label: 'Home',
        hero: imgAurora,
        kicker: 'Optical Feed · Issue 04',
        heading: 'Refractive interfaces tuned for thumb reach',
        summary: 'Scroll down through the gallery to watch the bottom navigation pill contract horizontally into your chosen anchor icon.',
        cards: [
            { title: 'Northern Light Study', meta: 'Refraction · 1.56 IOR', img: imgHorizon, copy: 'Layered dune contours reveal subtle chromatic separation along curved capsule edges.' },
            { title: 'Vein & Specular', meta: 'Surface · High Gloss', img: imgMarble, copy: 'Warm mineral highlights catch the upper Fresnel rim while the center stays optically clear.' },
            { title: 'Nocturne Reflections', meta: 'Optics · Edge Dispersion', img: imgNeon, copy: 'High-contrast wet reflections test displacement fidelity during fast vertical scrolling.' },
            { title: 'Greenhouse Glass', meta: 'Material · Frosted Tint', img: imgBotanical, copy: 'Botanical foliage blends smoothly through 14 px backdrop blur with preserved saturation.' },
        ],
    },
    explore: {
        label: 'Explore',
        hero: imgNeon,
        kicker: 'Discovery · Curated Studies',
        heading: 'Motion patterns for compact mobile bars',
        summary: 'Hysteresis thresholds keep small trackpad jitters from flickering while sustained downward scrolls contract smoothly.',
        cards: [
            { title: 'Capsule Spine Normals', meta: 'Geometry · Stadium SDF', img: imgAurora, copy: 'Continuous end-cap curvature stays intact at both 58 px circle and full pill widths.' },
            { title: 'Mineral Grain Layer', meta: 'Finish · Sandblasted', img: imgMarble, copy: 'Micro-etched noise keeps white glyphs legible against bright studio highlights.' },
            { title: 'Horizon Contrast', meta: 'Lighting · Rim Sweep', img: imgHorizon, copy: 'Soft twilight bands provide even luminance distribution across the bottom safe zone.' },
            { title: 'Botanical Diffusion', meta: 'Depth · Translucent', img: imgBotanical, copy: 'Subtle green transmittance softens background detail without flattening depth.' },
        ],
    },
    saved: {
        label: 'Saved',
        hero: imgMarble,
        kicker: 'Library · Bookmarked Specs',
        heading: 'Reference surfaces ready for production',
        summary: 'Configure the collapsed anchor icon in the inspector so returning users always see Home, Saved, or their active section.',
        cards: [
            { title: 'Studio Marble Preset', meta: 'Saved · Frosted 14 px', img: imgMarble, copy: 'Balanced blur and tint opacity tuned for editorial photography feeds.' },
            { title: 'Evening Dunes Preset', meta: 'Saved · Clear 4 px', img: imgHorizon, copy: 'Minimal diffusion lets sharp gradients bend vividly around the rounded rim.' },
            { title: 'Prism Reflections', meta: 'Saved · High Dispersion', img: imgNeon, copy: 'Boosted refraction scale for dark media players and night-mode browsers.' },
            { title: 'Conservatory Light', meta: 'Saved · Tinted Glass', img: imgBotanical, copy: 'Extra surface tint increases WCAG text contrast over bright daylight imagery.' },
        ],
    },
    activity: {
        label: 'Activity',
        hero: imgHorizon,
        kicker: 'Timeline · Scroll Telemetry',
        heading: 'Recent interaction & transition events',
        summary: 'Every downward scroll contracts width with damped spring settling; scrolling back up or tapping the icon restores full width.',
        cards: [
            { title: 'Scroll Contraction', meta: 'Down · 36 px Threshold', img: imgAurora, copy: 'Once accumulated downward travel crosses the threshold, nav icons crossfade to one anchor.' },
            { title: 'Tap to Re-Expand', meta: 'Pointer · Direct Reveal', img: imgNeon, copy: 'Tapping the collapsed circle opens the full bar and restores keyboard focus seamlessly.' },
            { title: 'Top Auto-Reveal', meta: 'Scroll · <= 28 px Offset', img: imgBotanical, copy: 'Returning near the top of the page always reveals every navigation destination.' },
            { title: 'Escape Shortcut', meta: 'Keyboard · Disclosure', img: imgMarble, copy: 'Pressing Escape inside the expanded pill contracts it back to the configured icon.' },
        ],
    },
    profile: {
        label: 'Profile',
        hero: imgBotanical,
        kicker: 'Workspace · Personal Defaults',
        heading: 'Custom navigation anchor & ergonomics',
        summary: 'Align the pill Left, Center, or Right and pick Icons, Active Label, or All Labels to match one-handed thumb comfort.',
        cards: [
            { title: 'Right-Handed Reach', meta: 'Alignment · Bottom Right', img: imgHorizon, copy: 'Anchoring the collapsed circle near the right corner keeps it under the dominant thumb.' },
            { title: 'Active Label Mode', meta: 'Layout · Dynamic Width', img: imgAurora, copy: 'Only the selected tab reveals its text label, smoothly springing pill width as you switch.' },
            { title: 'Reduced Motion Aware', meta: 'A11y · Instant Snap', img: imgMarble, copy: 'Honors prefers-reduced-motion and the runtime accessibility toggle with zero bounce.' },
            { title: 'Touch Target Sizing', meta: 'Ergonomics · >= 48 px', img: imgNeon, copy: 'Both the collapsed circle and expanded item buttons maintain generous tap hitboxes.' },
        ],
    },
};

function renderFeedHtml(sectionKey) {
    const data = FEED_SECTIONS[sectionKey] || FEED_SECTIONS.home;
    const cardsHtml = data.cards
        .map(
            (c) => `
            <article class="navpill-feed-card">
                <div class="navpill-feed-card-media">
                    <img src="${c.img}" alt="${c.title}" loading="lazy" referrerPolicy="no-referrer">
                    <div class="navpill-feed-card-scrim"></div>
                </div>
                <div class="navpill-feed-card-body">
                    <div class="navpill-feed-card-meta">${c.meta}</div>
                    <h4 class="navpill-feed-card-title">${c.title}</h4>
                    <p class="navpill-feed-card-copy">${c.copy}</p>
                </div>
            </article>`
        )
        .join('');

    return `
        <section class="navpill-feed-hero">
            <img src="${data.hero}" alt="${data.label} backdrop" referrerPolicy="no-referrer">
            <div class="navpill-feed-hero-scrim"></div>
            <div class="navpill-feed-hero-copy">
                <div class="navpill-feed-kicker">${data.kicker}</div>
                <h3 class="navpill-feed-heading">${data.heading}</h3>
                <p class="navpill-feed-summary">${data.summary}</p>
            </div>
        </section>
        <div class="navpill-feed-grid">${cardsHtml}</div>
        <div class="navpill-feed-band" style="background:linear-gradient(135deg, rgba(99,102,241,0.34), rgba(56,189,248,0.28), rgba(168,85,247,0.24))">
            <div class="navpill-feed-band-kicker">End of ${data.label} Feed</div>
            <div class="navpill-feed-band-title">Scroll back up to expand the bottom nav pill</div>
        </div>
    `;
}

export function initNavPillShowcase(ctx) {
    if (dockSwitcherInitialized) return;
    dockSwitcherInitialized = true;

    const { syncCtrlUI, log } = ctx;
    const tabMagnifying = document.getElementById('dock-tab-magnifying');
    const tabNavPill = document.getElementById('dock-tab-navpill');
    const viewMagnifying = document.getElementById('dock-view-magnifying');
    const viewNavPill = document.getElementById('dock-view-navpill');
    const panelMagnifying = document.getElementById('dock-panel-magnifying');
    const panelNavPill = document.getElementById('dock-panel-navpill');

    const ensureNavPillMounted = () => {
        const mountNav = document.getElementById('navpill-mount');
        const scrollViewport = document.getElementById('navpill-scroll-viewport');
        const feedContent = document.getElementById('navpill-feed-content');
        const anchorEl = document.getElementById('navpill-anchor');
        if (navPillInstance || !mountNav || !scrollViewport || !feedContent) return;

        const navPillOpts = {
            itemCount: 5,
            collapsedItemId: 'home',
            labelMode: 'none',
            align: 'center',
            collapseAlign: 'same',
            height: 58,
            duration: 420,
            springStiffness: 360,
            springDamping: 26,
            elasticity: 0.032,
            autoCollapse: true,
            scrollDownThreshold: 36,
            scrollUpThreshold: 22,
            accentColor: '#818cf8',
            tintOpacity: 0.14,
            blur: 14,
            saturation: 1.55,
            refractionScale: 1.12,
            specularAlpha: 0.52,
        };

        const slotIconMap = {
            home: { ...DEFAULT_SLOT_ICONS.home },
            explore: { ...DEFAULT_SLOT_ICONS.explore },
            saved: { ...DEFAULT_SLOT_ICONS.saved },
            activity: { ...DEFAULT_SLOT_ICONS.activity },
            profile: { ...DEFAULT_SLOT_ICONS.profile },
        };
        let selectedSlotId = 'home';
        let selectedIconLib = 'lucide';

        const activeSectionEl = document.getElementById('navpill-active-section');
        const stateReadoutEl = document.getElementById('navpill-state-readout');
        const expandedToggle = document.getElementById('navpill-expanded');
        const slotIconGridEl = document.getElementById('navpill-slot-icon-grid');

        const getVisibleItems = () =>
            ALL_NAV_ITEMS.slice(0, navPillOpts.itemCount).map((item) => ({
                ...item,
                icon: resolveIconMarkup(slotIconMap[item.id]),
            }));

        const renderSlotPreviewsAndVisibility = () => {
            const visibleIds = new Set(ALL_NAV_ITEMS.slice(0, navPillOpts.itemCount).map((i) => i.id));
            if (!visibleIds.has(selectedSlotId)) {
                selectedSlotId = 'home';
            }
            document.querySelectorAll('[data-np-slot]').forEach((btn) => {
                const slotId = btn.getAttribute('data-np-slot');
                if (!slotId) return;
                const visible = visibleIds.has(slotId);
                btn.hidden = !visible;
                const active = visible && slotId === selectedSlotId;
                btn.classList.toggle('active', active);
                btn.setAttribute('aria-pressed', String(active));
                const preview = btn.querySelector('[data-np-slot-preview]');
                if (preview) preview.innerHTML = resolveIconMarkup(slotIconMap[slotId]);
            });
        };

        const renderIconLibButtons = () => {
            document.querySelectorAll('[data-np-icon-lib]').forEach((btn) => {
                const active = btn.getAttribute('data-np-icon-lib') === selectedIconLib;
                btn.classList.toggle('active', active);
                btn.setAttribute('aria-pressed', String(active));
            });
        };

        const renderSwatchGrid = () => {
            if (!slotIconGridEl) return;
            const current = slotIconMap[selectedSlotId];
            const catalog = getCatalog(selectedIconLib);
            slotIconGridEl.innerHTML = '';
            catalog.forEach((entry) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'navpill-swatch-btn';
                const isSelected = Boolean(current && current.lib === selectedIconLib && current.key === entry.key);
                if (isSelected) btn.classList.add('active');
                btn.setAttribute('aria-pressed', String(isSelected));
                btn.setAttribute('aria-label', `${selectedIconLib === 'fa' ? 'FontAwesome' : 'Lucide'} ${entry.label}`);
                btn.title = entry.label;
                btn.innerHTML = entry.markup;
                btn.addEventListener('click', () => {
                    slotIconMap[selectedSlotId] = { lib: selectedIconLib, key: entry.key };
                    renderSlotPreviewsAndVisibility();
                    renderSwatchGrid();
                    syncNavPill();
                    log(`navPill icon [${selectedSlotId}] → ${selectedIconLib}:${entry.key}`, 'commit');
                });
                slotIconGridEl.appendChild(btn);
            });
        };

        const updateStateReadout = (collapsed) => {
            if (expandedToggle) expandedToggle.classList.toggle('on', !collapsed);
            if (!stateReadoutEl) return;
            if (collapsed) {
                const labelMap = {
                    home: 'Home',
                    explore: 'Explore',
                    saved: 'Saved',
                    activity: 'Activity',
                    profile: 'Profile',
                    __active__:
                        ALL_NAV_ITEMS.find((i) => i.id === navPillInstance?.getActiveId())?.label ??
                        'Active',
                };
                const iconName = labelMap[navPillOpts.collapsedItemId] ?? 'Home';
                stateReadoutEl.textContent = `Collapsed · ${iconName}`;
            } else {
                stateReadoutEl.textContent = `Expanded · ${navPillOpts.itemCount} items`;
            }
        };

        feedContent.innerHTML = renderFeedHtml('home');

        navPillInstance = LiquidGlass.createNavPill(mountNav, {
            items: getVisibleItems(),
            activeId: 'home',
            collapsedItemId: navPillOpts.collapsedItemId,
            labelMode: navPillOpts.labelMode,
            align: navPillOpts.align,
            collapseAlign: navPillOpts.collapseAlign,
            height: navPillOpts.height,
            duration: navPillOpts.duration,
            springStiffness: navPillOpts.springStiffness,
            springDamping: navPillOpts.springDamping,
            elasticity: navPillOpts.elasticity,
            autoCollapse: navPillOpts.autoCollapse,
            scrollTarget: scrollViewport,
            scrollDownThreshold: navPillOpts.scrollDownThreshold,
            scrollUpThreshold: navPillOpts.scrollUpThreshold,
            topRevealOffset: 28,
            accentColor: navPillOpts.accentColor,
            tintOpacity: navPillOpts.tintOpacity,
            refractionScale: navPillOpts.refractionScale,
            specularAlpha: navPillOpts.specularAlpha,
            backdrop: {
                blur: navPillOpts.blur,
                saturation: navPillOpts.saturation,
                brightness: 1.0,
                grain: 0,
            },
            onSelect: (id, item) => {
                if (activeSectionEl) activeSectionEl.textContent = item.label;
                feedContent.innerHTML = renderFeedHtml(id);
                scrollViewport.scrollTo({ top: 0, behavior: 'smooth' });
                if (navPillOpts.collapsedItemId === '__active__') {
                    updateStateReadout(navPillInstance?.isCollapsed() ?? false);
                }
                log(`navPill → ${item.label}`, 'commit');
            },
            onStateChange: (collapsed, reason) => {
                updateStateReadout(collapsed);
                log(`navPill → ${collapsed ? 'collapsed' : 'expanded'} (${reason})`, 'commit');
            },
        });
        updateStateReadout(false);
        renderSlotPreviewsAndVisibility();
        renderIconLibButtons();
        renderSwatchGrid();

        document.getElementById('navpill-btn-scroll-down')?.addEventListener('click', () => {
            const nextTop = Math.min(scrollViewport.scrollHeight, scrollViewport.scrollTop + 320);
            scrollViewport.scrollTo({ top: nextTop, behavior: 'smooth' });
        });
        document.getElementById('navpill-btn-scroll-up')?.addEventListener('click', () => {
            scrollViewport.scrollTo({ top: 0, behavior: 'smooth' });
        });

        const syncNavPill = () => {
            if (anchorEl) anchorEl.setAttribute('data-align', navPillOpts.align);
            navPillInstance?.updateOptions({
                items: getVisibleItems(),
                collapsedItemId: navPillOpts.collapsedItemId,
                labelMode: navPillOpts.labelMode,
                align: navPillOpts.align,
                collapseAlign: navPillOpts.collapseAlign,
                height: navPillOpts.height,
                duration: navPillOpts.duration,
                springStiffness: navPillOpts.springStiffness,
                springDamping: navPillOpts.springDamping,
                elasticity: navPillOpts.elasticity,
                autoCollapse: navPillOpts.autoCollapse,
                scrollDownThreshold: navPillOpts.scrollDownThreshold,
                scrollUpThreshold: navPillOpts.scrollUpThreshold,
                accentColor: navPillOpts.accentColor,
                tintOpacity: navPillOpts.tintOpacity,
                refractionScale: navPillOpts.refractionScale,
                specularAlpha: navPillOpts.specularAlpha,
                backdrop: {
                    blur: navPillOpts.blur,
                    saturation: navPillOpts.saturation,
                    brightness: 1.0,
                    grain: 0,
                },
            });
            updateStateReadout(navPillInstance?.isCollapsed() ?? false);
        };

        latestExportStateGetter = () => ({
            items: getVisibleItems().map(({ id, label, icon }) => ({ id, label, icon })),
            activeId: navPillInstance?.getActiveId?.() || 'home',
            collapsedItemId: navPillOpts.collapsedItemId,
            labelMode: navPillOpts.labelMode,
            align: navPillOpts.align,
            collapseAlign: navPillOpts.collapseAlign,
            height: navPillOpts.height,
            duration: navPillOpts.duration,
            springStiffness: navPillOpts.springStiffness,
            springDamping: navPillOpts.springDamping,
            elasticity: navPillOpts.elasticity,
            autoCollapse: navPillOpts.autoCollapse,
            scrollDownThreshold: navPillOpts.scrollDownThreshold,
            scrollUpThreshold: navPillOpts.scrollUpThreshold,
            topRevealOffset: 28,
            accentColor: navPillOpts.accentColor,
            tintOpacity: navPillOpts.tintOpacity,
            refractionScale: navPillOpts.refractionScale,
            specularAlpha: navPillOpts.specularAlpha,
            backdrop: {
                blur: navPillOpts.blur,
                saturation: navPillOpts.saturation,
                brightness: 1.0,
                grain: 0,
            },
        });

        expandedToggle?.addEventListener('click', () => {
            const isCollapsed = navPillInstance?.isCollapsed() ?? false;
            navPillInstance?.setCollapsed(!isCollapsed, false, 'api');
        });

        const autoCollapseToggle = document.getElementById('navpill-autoCollapse');
        autoCollapseToggle?.addEventListener('click', () => {
            navPillOpts.autoCollapse = !navPillOpts.autoCollapse;
            autoCollapseToggle.classList.toggle('on', navPillOpts.autoCollapse);
            syncNavPill();
        });

        document.querySelectorAll('[data-np-icon]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-np-icon');
                if (!id) return;
                navPillOpts.collapsedItemId = id;
                document.querySelectorAll('[data-np-icon]').forEach((b) => {
                    const active = b === btn;
                    b.classList.toggle('active', active);
                    b.setAttribute('aria-pressed', String(active));
                });
                navPillInstance?.setCollapsedItemId(id);
                updateStateReadout(navPillInstance?.isCollapsed() ?? false);
                log(`navPill collapsed icon → ${id}`, 'commit');
            });
        });

        document.querySelectorAll('[data-np-count]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const count = Number(btn.getAttribute('data-np-count'));
                if (!Number.isFinite(count)) return;
                navPillOpts.itemCount = count;
                document.querySelectorAll('[data-np-count]').forEach((b) => {
                    const active = b === btn;
                    b.classList.toggle('active', active);
                    b.setAttribute('aria-pressed', String(active));
                });
                syncNavPill();
                renderSlotPreviewsAndVisibility();
                renderSwatchGrid();
            });
        });

        document.querySelectorAll('[data-np-slot]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const slotId = btn.getAttribute('data-np-slot');
                if (!slotId || !slotIconMap[slotId]) return;
                selectedSlotId = slotId;
                selectedIconLib = slotIconMap[slotId].lib;
                renderSlotPreviewsAndVisibility();
                renderIconLibButtons();
                renderSwatchGrid();
            });
        });

        document.querySelectorAll('[data-np-icon-lib]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const lib = btn.getAttribute('data-np-icon-lib');
                if (lib !== 'lucide' && lib !== 'fa') return;
                selectedIconLib = lib;
                renderIconLibButtons();
                renderSwatchGrid();
            });
        });

        document.getElementById('navpill-reset-icons')?.addEventListener('click', () => {
            Object.keys(DEFAULT_SLOT_ICONS).forEach((id) => {
                slotIconMap[id] = { ...DEFAULT_SLOT_ICONS[id] };
            });
            selectedIconLib = slotIconMap[selectedSlotId]?.lib ?? 'lucide';
            renderSlotPreviewsAndVisibility();
            renderIconLibButtons();
            renderSwatchGrid();
            syncNavPill();
            log('navPill icons → reset defaults', 'commit');
        });

        document.querySelectorAll('[data-np-labels]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const mode = btn.getAttribute('data-np-labels');
                if (!mode) return;
                navPillOpts.labelMode = mode;
                document.querySelectorAll('[data-np-labels]').forEach((b) => {
                    const active = b === btn;
                    b.classList.toggle('active', active);
                    b.setAttribute('aria-pressed', String(active));
                });
                navPillInstance?.setLabelMode(mode);
            });
        });

        document.querySelectorAll('[data-np-align]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const align = btn.getAttribute('data-np-align');
                if (!align) return;
                navPillOpts.align = align;
                document.querySelectorAll('[data-np-align]').forEach((b) => {
                    const active = b === btn;
                    b.classList.toggle('active', active);
                    b.setAttribute('aria-pressed', String(active));
                });
                if (anchorEl) anchorEl.setAttribute('data-align', align);
                navPillInstance?.setAlign(align);
            });
        });

        document.querySelectorAll('[data-np-collapse-align]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const side = btn.getAttribute('data-np-collapse-align');
                if (!side) return;
                navPillOpts.collapseAlign = side;
                document.querySelectorAll('[data-np-collapse-align]').forEach((b) => {
                    const active = b === btn;
                    b.classList.toggle('active', active);
                    b.setAttribute('aria-pressed', String(active));
                });
                navPillInstance?.setCollapseAlign(side);
                log(`navPill collapse side → ${side}`, 'commit');
            });
        });

        const wireNavSlider = (id, key, fmt = (v) => String(v)) => {
            const wrap = document.getElementById(id);
            const input = wrap?.querySelector('input[type="range"]');
            if (!wrap || !input) return;
            const applyVal = (v) => {
                if (!Number.isFinite(v)) return;
                navPillOpts[key] = v;
                const valEl = wrap.querySelector('.ctrl-val');
                if (valEl) valEl.textContent = fmt(v);
                syncNavPill();
            };
            input.addEventListener('input', () => applyVal(parseFloat(input.value)));
            input.addEventListener('change', () => applyVal(parseFloat(input.value)));
        };
        wireNavSlider('navpill-height', 'height', (v) => String(Math.round(v)));
        wireNavSlider('navpill-duration', 'duration', (v) => String(Math.round(v)));
        wireNavSlider('navpill-springStiffness', 'springStiffness', (v) => String(Math.round(v)));
        wireNavSlider('navpill-springDamping', 'springDamping', (v) => String(Math.round(v)));
        wireNavSlider('navpill-elasticity', 'elasticity', (v) => v.toFixed(3));
        wireNavSlider('navpill-scrollDownThreshold', 'scrollDownThreshold', (v) => String(Math.round(v)));
        wireNavSlider('navpill-scrollUpThreshold', 'scrollUpThreshold', (v) => String(Math.round(v)));
        wireNavSlider('navpill-blur', 'blur', (v) => String(Math.round(v)));
        wireNavSlider('navpill-tintOpacity', 'tintOpacity', (v) => v.toFixed(2));
        wireNavSlider('navpill-refractionScale', 'refractionScale', (v) => v.toFixed(2));
        wireNavSlider('navpill-specularAlpha', 'specularAlpha', (v) => v.toFixed(2));

        // Preview frame viewport width switcher (Phone / Tablet / Desktop)
        const demoFrameEl = document.getElementById('navpill-demo-frame');
        document.querySelectorAll('[data-np-device]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const device = btn.getAttribute('data-np-device');
                if (!device || !demoFrameEl) return;
                demoFrameEl.setAttribute('data-device', device);
                document.querySelectorAll('[data-np-device]').forEach((b) => {
                    const active = b === btn;
                    b.classList.toggle('active', active);
                    b.setAttribute('aria-pressed', String(active));
                });
                requestAnimationFrame(() => {
                    navPillInstance?.getSurface?.().refreshLiveVars?.();
                });
                log(`navPill preview frame → ${device}`, 'commit');
            });
        });

        document.getElementById('navpill-accentColor')?.addEventListener('input', (e) => {
            navPillOpts.accentColor = e.target.value;
            syncNavPill();
        });

        const npFinishPresets = {
            clear: { blur: 2, tintOpacity: 0.04, saturation: 1.85, refractionScale: 1.45, specularAlpha: 0.64 },
            frosted: { blur: 14, tintOpacity: 0.14, saturation: 1.55, refractionScale: 1.12, specularAlpha: 0.52 },
            tinted: { blur: 16, tintOpacity: 0.32, saturation: 1.25, refractionScale: 0.72, specularAlpha: 0.36 },
        };
        document.querySelectorAll('[data-np-finish]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const key = btn.getAttribute('data-np-finish');
                const preset = npFinishPresets[key];
                if (!preset) return;
                document.querySelectorAll('[data-np-finish]').forEach((b) => {
                    const active = b === btn;
                    b.classList.toggle('active', active);
                    b.setAttribute('aria-pressed', String(active));
                });
                Object.entries(preset).forEach(([k, val]) => {
                    navPillOpts[k] = val;
                    const ctrl = document.getElementById(`navpill-${k}`);
                    if (ctrl) syncCtrlUI(ctrl, val, true);
                });
                syncNavPill();
                log(`navPill finish → ${key}`, 'commit');
            });
        });
    };

    const setMode = (mode) => {
        const isNav = mode === 'navpill';
        currentDockMode = isNav ? 'navpill' : 'magnifying';
        tabMagnifying?.classList.toggle('active', !isNav);
        tabMagnifying?.setAttribute('aria-selected', String(!isNav));
        tabNavPill?.classList.toggle('active', isNav);
        tabNavPill?.setAttribute('aria-selected', String(isNav));
        if (viewMagnifying) viewMagnifying.hidden = isNav;
        if (viewNavPill) viewNavPill.hidden = !isNav;
        if (panelMagnifying) panelMagnifying.hidden = isNav;
        if (panelNavPill) panelNavPill.hidden = !isNav;

        if (isNav) {
            ensureNavPillMounted();
            navPillInstance?.getSurface?.().refreshLiveVars?.();
        } else {
            LiquidGlass.refreshLive('#dock-mount [data-lg-surface]');
        }
    };

    tabMagnifying?.addEventListener('click', () => setMode('magnifying'));
    tabNavPill?.addEventListener('click', () => setMode('navpill'));
}

export function refreshNavPillSurface() {
    navPillInstance?.getSurface?.().refreshLiveVars?.();
}

export function isNavPillShowcaseInitialized() {
    return dockSwitcherInitialized;
}

export function isNavPillModeActive() {
    return currentDockMode === 'navpill';
}

export function getNavPillExportState() {
    return latestExportStateGetter ? latestExportStateGetter() : null;
}
