        import {
            LiquidGlass,
            DEFAULT_PRESET_CATEGORY,
            DEFAULT_STAGE_BACKDROP_MODE,
            STAGE_BACKDROP_ORDER,
            STAGE_BACKDROP_PRESETS,
            normalizePresetCategory,
            normalizeStageBackdropMode,
            parsePresetTags,
            collectPresetCategoryCounts,
            collectPresetTagCounts,
            filterCustomPresetEntries,
            computeIntensityProfile,
            createPresetMaskUrl,
            createTypographyMaskUrl,
            normalizeSvgMaskMarkup,
            svgToMaskDataUrl,
            normalizePerformanceMode,
            describeSimulatedEngine,
        } from '../index.ts';
        import studioWallpaperUrl from '../wallpaper.jpg';
        import opticalDarkBgUrl from '../assets/images/optical_default_bg_1797818533668.jpg';
        import opticalLightBgUrl from '../assets/images/optical_light_studio_bg_1797819641597.jpg';
        import opticalImageBgUrl from '../assets/images/optical_image_bg_1797818534054.jpg';
        import studioAuroraBgUrl from '../assets/images/studio_aurora_bg_1797819642187.jpg';
        import studioNeonBgUrl from '../assets/images/studio_neon_reflections_bg_1797819643087.jpg';
        import studioMarbleBgUrl from '../assets/images/studio_marble_gold_bg_1797819642940.jpg';
        import studioBotanicalBgUrl from '../assets/images/studio_botanical_glass_bg_1797819644662.jpg';
        import studioHorizonBgUrl from '../assets/images/studio_horizon_dunes_bg_1797819643870.jpg';
        import { createA11yAuditController } from './a11yAudit.ts';
        import { createPresetShareController } from './presetShare.ts';
        import {
            getVar,
            setVar,
            hexToRgba,
            hexToRgbArr,
            bindPanelRange,
            debounce,
            showToast,
            log,
        } from './modules/domUtils.js';
        import { startFpsMonitor } from './modules/fpsMonitor.js';
        import { initHelpTooltips } from './modules/helpTooltips.js';
        import { initBackgroundMotionTools } from './modules/backgroundMotion.js';
        import { createSplitCompareController } from './modules/splitCompare.js';
        import { initUxShell } from './modules/uxShell.js';
        import {
            LONG_PRESS_DURATION_MS,
            SHAPE_MORPH_LABELS,
            SHAPE_PRISM_LABELS,
            clampShapeScale,
            computePointerAngleDeg,
            computeRotatedAngleDeg,
            computeScaledRatio,
            createDefaultShapeTransform,
            cycleShapeMorph,
            cycleShapePrism,
            formatAngleReadout,
            formatScaleReadout,
            isShapeTransformModified,
            normalizeAngleDeg,
            shouldCancelLongPress,
        } from './shapeTransform.ts';
        import {
            OPTICAL_PRESETS,
            PRESET_DWELL_MS_DESKTOP,
            PRESET_DWELL_MS_TOUCH,
            createPresetPreviewState,
            openPresetPreview,
            applyPresetHotSwap,
            commitPresetPreview,
            closePresetPreview,
        } from './presetCatalog.ts';
        import {
            MIN_COMPARE_PRESETS,
            MAX_COMPARE_PRESETS,
            addComparePreset,
            buildDefaultCompareKeys,
            buildPresetCssVarsMap,
            buildPresetSurfaceOptions,
            computeCompareGridColumns,
            createPresetCompareState,
            formatOpticalSpecSummary,
            removeComparePresetAt,
            setComparePresetAt,
            setCompareShape,
        } from './presetCompare.ts';
        import {
            createTuningHistory,
            pushHistorySnapshot,
            undoHistory,
            redoHistory,
            getHistoryStats,
            opticalSnapshotsEqual,
            cloneOpticalSnapshot,
        } from './tuningHistory.ts';
        import {
            validateCustomBackdropFile,
        } from './exportHelpers.ts';
        document.documentElement.style.setProperty('--lg-studio-wallpaper', `url("${studioWallpaperUrl}")`);
        document.documentElement.style.setProperty('--lg-dark-wallpaper', `url("${opticalDarkBgUrl}")`);
        document.documentElement.style.setProperty('--lg-light-wallpaper', `url("${opticalLightBgUrl}")`);
        document.documentElement.style.setProperty('--lg-default-image-wallpaper', `url("${opticalImageBgUrl}")`);
        document.documentElement.style.setProperty('--lg-aurora-wallpaper', `url("${studioAuroraBgUrl}")`);
        document.documentElement.style.setProperty('--lg-neon-wallpaper', `url("${studioNeonBgUrl}")`);
        document.documentElement.style.setProperty('--lg-marble-wallpaper', `url("${studioMarbleBgUrl}")`);
        document.documentElement.style.setProperty('--lg-botanical-wallpaper', `url("${studioBotanicalBgUrl}")`);
        document.documentElement.style.setProperty('--lg-horizon-wallpaper', `url("${studioHorizonBgUrl}")`);
        document.documentElement.style.setProperty('--lg-hold-ms', `${LONG_PRESS_DURATION_MS}ms`);


        // ═══════════════════════════════════════════════════════════════
        // STATE
        // ═══════════════════════════════════════════════════════════════

        let sliderInstance = null;
        let switchInstance = null;
        let segmentedInstance = null;
        let dockInstance = null;
        let menuInstance = null;
        let inputInstance = null;
        let knobInstance = null;
        let buttonInstance = null;
        let toastInstance = null;
        let modalTriggerBtn = null;
        let modalInstance = null;
        let a11yAuditController = null;
        const expandableOpts = {
            expanded: false,
            closeOnEscape: true,
            duration: 320,
            borderRadius: 22,
            accentColor: '#818cf8',
            blur: 14,
            saturation: 1.45,
            refractionScale: 0.95,
            tintOpacity: 0.14,
            maxTilt: 0,
            glassThickness: 84,
            bezelWidth: 18,
            specularAlpha: 0.42,
            hoverGlow: 0.24,
            caustics: 0.18,
        };
        let stageBackdropMode = DEFAULT_STAGE_BACKDROP_MODE;
        let customBackdropObjectUrl = null;
        let customBackdropFilename = null;
        let activeTab = 'surface';
        let tuningHistory = createTuningHistory(null);
        let isApplyingHistory = false;
        let historyDebounceTimer = null;
        let historyReady = false;
        const lazyTabInitialized = new Set(['surface']);
        let refractionEnabled = true;
        let aberrationEnabled = true;
        let specularEnabled = true;
        let geometryLensEnabled = true;
        let blurEnabled = false;
        let colorGradeEnabled = true;
        let grainEnabled = false;
        let orbEnabled = true;
        let tiltEnabled = true;
        let elasticityEnabled = true;
        let hoverGlowEnabled = true;
        let rippleEnabled = true;
        let shatterEnabled = false;
        const shatterOpts = {
            mode: 'scattered',
            shardCount: 16,
            velocity: 560,
            gravity: 840,
        };
        let glowPulseEnabled = false;
        let glowPulseHandles = [];
        const glowPulseOpts = { intensity: 1.05, period: 4.5 };
        let shapeOffset = 0;
        let alphaMaskEnabled = false;
        const alphaMaskState = {
            iconId: 'star',
            badgeId: 'shield',
            text: 'GLASS',
            customUploadUrl: null,
            customUploadName: null,
        };

        const defaultIconOff = '<i class="fa-solid fa-moon"></i>';
        const defaultIconOn = '<i class="fa-solid fa-sun"></i>';

        document.getElementById('sw-iconOff').value = defaultIconOff;
        document.getElementById('sw-iconOn').value = defaultIconOn;
        document.getElementById('sw-trackLabelOff').value = 'OFF';
        document.getElementById('sw-trackLabelOn').value = 'ON';

        // Accumulated options for each component type
        const sliderOpts = {
            trackWidth: 330, trackHeight: 18, trackFill: 'linear-gradient(90deg,#3b82f6,#60a5fa)',
            showTicks: false,
            thumbWidth: 90, thumbHeight: 60, thumbRadius: 30, pressScale: 1,
            labelPosition: 'top', labelSticky: true, labelDecimals: 0,
            labelColor: 'rgba(200,200,255,0.9)', labelGap: 10,
            min: 0, max: 100, step: 0, value: 30,
            refractiveIndex: 1.45, glassThickness: 80, bezelWidth: 16,
            refractionScale: 1.2, specularAlpha: 0.4,
            onChange: v => {
                sliderOpts.value = v;
                const valCtrl = document.getElementById('sl-value');
                if (valCtrl && !valCtrl.classList.contains('is-active')) {
                    syncCtrlUI(valCtrl, v, false);
                }
                log(`slider change → ${v.toFixed(1)}`, 'live');
            },
            onCommit: v => {
                sliderOpts.value = v;
                log(`slider commit → ${v.toFixed(1)}`, 'commit');
            },
        };
        const switchOpts = {
            trackWidth: 160, trackHeight: 67,
            thumbWidth: 146, thumbHeight: 92, thumbRadius: 46,
            colorOff: [225, 225, 225, 0.06],
            colorOn: [16, 185, 129, 0.5],
            thumbColor: '#ffffff',
            checked: true,
            iconOff: defaultIconOff,
            iconOn: defaultIconOn,
            iconColorOff: '#8A8A98',
            iconColorOn: '#10B981',
            iconSize: 22,
            trackLabelOff: 'OFF',
            trackLabelOn: 'ON',
            refractiveIndex: 1.5, glassThickness: 47, bezelWidth: 19,
            refractionScale: 1.2, specularAlpha: 0.5,
            onChange: v => {
                switchOpts.checked = v;
                document.getElementById('sw-checked')?.classList.toggle('on', v);
                log(`switch → ${v ? 'ON' : 'OFF'}`, 'commit');
            },
        };
        const rippleOpts = { color: '#ffffff', sizeMultiplier: 4, durationMs: 4000 };

        const SEGMENTED_PRESET_ITEMS = {
            '3': [
                { id: 'overview', label: 'Overview' },
                { id: 'optics', label: 'Optics' },
                { id: 'physics', label: 'Physics' },
            ],
            '4': [
                { id: 'day', label: 'Day' },
                { id: 'week', label: 'Week' },
                { id: 'month', label: 'Month' },
                { id: 'year', label: 'Year' },
            ],
            'icons': [
                { id: 'lens', label: 'Lens', icon: '<i class="fa-solid fa-circle-dot"></i>' },
                { id: 'prism', label: 'Prism', icon: '<i class="fa-solid fa-gem"></i>' },
                { id: 'wave', label: 'Wave', icon: '<i class="fa-solid fa-water"></i>' },
            ],
        };

        const segmentedOpts = {
            items: SEGMENTED_PRESET_ITEMS['3'],
            value: 'overview',
            height: 54,
            padding: 5,
            gap: 4,
            thumbStretch: 0.22,
            accentColor: '#818cf8',
            refractiveIndex: 1.55,
            glassThickness: 68,
            bezelWidth: 18,
            refractionScale: 1.35,
            specularAlpha: 0.55,
            aberration: 0.45,
            onChange: (val, idx) => {
                segmentedOpts.value = val;
                log(`segmented → ${val} (#${idx + 1})`, 'commit');
            },
        };

        const dockOpts = {
            items: [
                { id: 'home', label: 'Studio', icon: '<i class="fa-solid fa-house"></i>' },
                { id: 'discover', label: 'Explore', icon: '<i class="fa-solid fa-compass"></i>' },
                { id: 'layers', label: 'Surfaces', icon: '<i class="fa-solid fa-layer-group"></i>' },
                { id: 'optics', label: 'Refraction', icon: '<i class="fa-solid fa-wand-magic-sparkles"></i>' },
                { id: 'sliders', label: 'Tuning', icon: '<i class="fa-solid fa-sliders"></i>' },
            ],
            activeId: 'home',
            itemSize: 52,
            gap: 10,
            padding: 10,
            magnification: 1.34,
            magnifyRadius: 110,
            magneticSnap: true,
            showLabels: true,
            accentColor: '#818cf8',
            refractiveIndex: 1.6,
            glassThickness: 72,
            bezelWidth: 18,
            refractionScale: 1.4,
            specularAlpha: 0.6,
            aberration: 0.5,
            onSelect: (id) => {
                dockOpts.activeId = id;
                log(`dock select → ${id}`, 'commit');
            },
        };

        const menuOpts = {
            triggerLabel: 'Actions',
            triggerIcon: '<i class="fa-solid fa-wand-magic-sparkles"></i>',
            items: [
                { id: 'duplicate', label: 'Duplicate Preset', icon: '<i class="fa-regular fa-clone"></i>', shortcut: '⌘D' },
                { id: 'refraction', label: 'Boost Refraction', icon: '<i class="fa-solid fa-droplet"></i>', shortcut: '⌘B' },
                { id: 'export', label: 'Export Snapshot', icon: '<i class="fa-solid fa-arrow-up-from-bracket"></i>', shortcut: '⌘E' },
                { id: 'reset', label: 'Reset Optics', icon: '<i class="fa-solid fa-rotate-left"></i>', dividerBefore: true, danger: true },
            ],
            open: false,
            triggerWidth: 152,
            triggerHeight: 46,
            menuWidth: 252,
            triggerRadius: 23,
            menuRadius: 20,
            staggerMs: 32,
            align: 'center',
            accentColor: '#818cf8',
            refractiveIndex: 1.65,
            glassThickness: 90,
            bezelWidth: 24,
            refractionScale: 1.35,
            specularAlpha: 0.65,
            aberration: 0.45,
            onSelect: (item) => {
                log(`menu action → ${item.label}`, 'commit');
                showToast({
                    tone: item.danger ? 'warn' : 'info',
                    title: item.label,
                    badge: item.shortcut || 'Action',
                    detail: 'Triggered from LiquidGlassMenu',
                    duration: 2400,
                });
            },
            onOpenChange: (isOpen) => {
                menuOpts.open = isOpen;
                document.getElementById('mn-open')?.classList.toggle('on', isOpen);
                log(`menu → ${isOpen ? 'OPEN' : 'CLOSED'}`, 'live');
            },
        };

        function updateInputMatchesDisplay(query) {
            const box = document.getElementById('input-live-matches');
            if (!box) return;
            const q = (query || '').trim().toLowerCase();
            const entries = Object.entries(OPTICAL_PRESETS);
            const matches = q
                ? entries.filter(([, p]) => p.label.toLowerCase().includes(q))
                : entries;

            box.innerHTML = '';
            if (matches.length === 0) {
                const msg = document.createElement('span');
                msg.textContent = `No optical presets matching "${query.trim()}"`;
                box.appendChild(msg);
                return;
            }
            const prefix = document.createElement('span');
            prefix.textContent = q ? 'Matches:' : 'Quick jump:';
            box.appendChild(prefix);

            matches.forEach(([key, preset]) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'input-result-link';
                btn.textContent = preset.label;
                btn.addEventListener('click', () => {
                    applyOpticalPreset(key);
                    document.querySelector('#main-tabs .tab-btn[data-tab="surface"]')?.click();
                });
                box.appendChild(btn);
            });
        }

        const inputOpts = {
            value: '',
            placeholder: 'Search optical surfaces...',
            width: 360,
            height: 54,
            accentColor: '#818cf8',
            clearable: true,
            disabled: false,
            focusScale: 1.02,
            focusSpecularBoost: 0.35,
            shortcutHint: '⌘K',
            refractiveIndex: 1.65,
            glassThickness: 85,
            bezelWidth: 22,
            refractionScale: 1.3,
            specularAlpha: 0.5,
            aberration: 0.45,
            onInput: (val) => {
                inputOpts.value = val;
                updateInputMatchesDisplay(val);
                log(`input → "${val}"`, 'live');
            },
            onSubmit: (val) => {
                log(`input submit → "${val}"`, 'commit');
                showToast({
                    tone: 'info',
                    title: 'Search Submitted',
                    badge: val ? `"${val}"` : 'Empty',
                    detail: 'Press Esc or × to clear the glass input.',
                    duration: 2400,
                });
            },
            onClear: () => {
                inputOpts.value = '';
                updateInputMatchesDisplay('');
                log('input cleared', 'warn');
            },
        };

        const knobOpts = {
            value: 50,
            min: 0,
            max: 100,
            step: 1,
            size: 132,
            startAngle: -135,
            endAngle: 135,
            tickCount: 25,
            showTicks: true,
            showValue: true,
            unit: '%',
            label: 'Gain',
            accentColor: '#818cf8',
            refractiveIndex: 1.75,
            glassThickness: 95,
            bezelWidth: 26,
            refractionScale: 1.45,
            specularAlpha: 0.7,
            aberration: 0.45,
            onChange: (val) => {
                knobOpts.value = val;
                const valCtrl = document.getElementById('kn-value');
                if (valCtrl && !valCtrl.classList.contains('is-active')) {
                    syncCtrlUI(valCtrl, val, false);
                }
                log(`knob → ${val}${knobOpts.unit || ''}`, 'live');
            },
            onCommit: (val) => {
                knobOpts.value = val;
                log(`knob commit → ${val}${knobOpts.unit || ''}`, 'commit');
            },
        };

        // ═══════════════════════════════════════════════════════════════
        // SURFACE INIT
        // ═══════════════════════════════════════════════════════════════

        const SURFACE_ELEMENTS = [
            { selector: '#card-rect', baseShape: 'pill' },
            { selector: '#card-circle', baseShape: 'circle' },
            { selector: '#card-square', baseShape: 'card' },
        ];
        const SHAPE_CYCLE = ['pill', 'circle', 'card'];
        const SHAPE_LABELS = {
            pill: 'Pill Rect',
            circle: 'Circle',
            card: 'Square Card',
        };

        function initSurfaces() {
            const shared = {
                backdrop: {
                    blur: parseFloat(getVar('--lg-blur')),
                    saturation: parseFloat(getVar('--lg-saturation')),
                    brightness: parseFloat(getVar('--lg-brightness')),
                    grain: parseFloat(getVar('--lg-grain') || '0'),
                },
                refractiveIndex: parseFloat(getVar('--lg-refractive-index')),
                glassThickness: parseFloat(getVar('--lg-glass-thickness')),
                bezelWidth: parseFloat(getVar('--lg-bezel-width')),
                refractionScale: parseFloat(getVar('--lg-refraction-scale')),
                specularAlpha: parseFloat(getVar('--lg-specular-alpha')),
                cornerSmoothing: parseFloat(getVar('--lg-corner-smoothing')),
                maxTilt: parseFloat(getVar('--lg-max-tilt')),
                tiltStiffness: parseFloat(getVar('--lg-tilt-stiffness') || '150'),
                tiltDamping: parseFloat(getVar('--lg-tilt-damping') || '25'),
                aberration: parseFloat(getVar('--lg-aberration')),
                magneticPull: parseFloat(getVar('--lg-magnetic-pull')),
                elasticity: parseFloat(getVar('--lg-elasticity') || '1'),
                hoverGlow: parseFloat(getVar('--lg-hover-glow') || '1'),
                enableOrb: orbEnabled,
            };

            SURFACE_ELEMENTS.forEach(({ selector, baseShape }) => {
                const el = document.querySelector(selector);
                if (!el) return;
                const idx = (SHAPE_CYCLE.indexOf(baseShape) + shapeOffset) % SHAPE_CYCLE.length;
                const shape = SHAPE_CYCLE[idx];

                if (shape === 'pill') {
                    el.style.borderRadius = '9999px';
                    el.style.removeProperty('--lg-magnetic-pull');
                    LiquidGlass.initPill(selector, { ...shared });
                } else if (shape === 'circle') {
                    el.style.borderRadius = '50%';
                    el.style.removeProperty('--lg-magnetic-pull');
                    LiquidGlass.initCircle(selector, { ...shared });
                } else {
                    el.style.borderRadius = '24px';
                    el.style.setProperty('--lg-magnetic-pull', '0');
                    LiquidGlass.initCard(selector, { ...shared, magneticPull: 0 });
                }

                // Update label text node without removing .liquid-glass-inner
                const textNode = Array.from(el.childNodes).find(n => n.nodeType === Node.TEXT_NODE);
                if (textNode) {
                    textNode.textContent = alphaMaskEnabled ? '' : SHAPE_LABELS[shape];
                }
            });

            syncAlphaMaskStage();

            syncGlowPulse(glowPulseEnabled);

            // Click effects (individual toggles; Shatter retired OFF by default)
            document.querySelectorAll('.my-glass-card,.my-glass-card--circle,.my-glass-card--square')
                .forEach(card => {
                    if (card.dataset.lgBound) return;
                    card.dataset.lgBound = '1';
                    card.addEventListener('click', e => {
                        const suppressUntil = parseFloat(card.dataset.lgSuppressClickUntil || '0');
                        if (performance.now() < suppressUntil) return;
                        const triggered = [];
                        if (rippleEnabled) {
                            LiquidGlass.addRipple(card, e, {
                                color: hexToRgba(rippleOpts.color, 0.7),
                                sizeMultiplier: rippleOpts.sizeMultiplier,
                                durationMs: rippleOpts.durationMs,
                            });
                            triggered.push('ripple');
                        }
                        if (shatterEnabled) {
                            LiquidGlass.addShatter(card, e, {
                                mode: shatterOpts.mode,
                                shardCount: shatterOpts.shardCount,
                                velocity: shatterOpts.velocity,
                                gravity: shatterOpts.gravity,
                                edgeShimmer: true,
                                chromaticEdge: true,
                                splinters: true,
                                preserveContent: true,
                                hideOrigin: false,
                            });
                            triggered.push('shatter');
                        }
                        log(`${triggered.length ? triggered.join(' + ') : 'press'} on ${card.id}`, 'live');
                    });
                });
        }

        // Draggable & long-press transformable stage surface cards
        const CARD_POSITIONS_STORAGE_KEY = 'lg_card_positions_v1';
        const cardDragOffsets = new Map();
        const cardTransforms = new Map();
        let activeTransformCard = null;
        let activeTransformTool = 'rotate';
        let topDraggedCardZ = 3;
        const resetPositionsBtn = document.getElementById('btn-reset-positions');
        const holdRingEl = document.getElementById('shape-hold-ring');
        const transformHudEl = document.getElementById('shape-transform-hud');
        const sthReadoutEl = document.getElementById('sth-readout');
        const sthSpinBtn = document.getElementById('sth-spin');
        const sthMorphBtn = document.getElementById('sth-morph');
        const sthPrismBtn = document.getElementById('sth-prism');
        const sthRotCcwBtn = document.getElementById('sth-rot-ccw');
        const sthRotCwBtn = document.getElementById('sth-rot-cw');
        const sthResetBtn = document.getElementById('sth-reset');
        const sthCloseBtn = document.getElementById('sth-close');

        function getCardTransform(id) {
            if (!cardTransforms.has(id)) {
                cardTransforms.set(id, createDefaultShapeTransform());
            }
            return cardTransforms.get(id);
        }

        function persistCardPositions() {
            const payload = {};
            cardDragOffsets.forEach((pos, id) => {
                if (!id) return;
                const x = Math.round(pos.x * 10) / 10;
                const y = Math.round(pos.y * 10) / 10;
                if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5) {
                    payload[id] = { x, y };
                }
            });
            try {
                if (Object.keys(payload).length === 0) {
                    localStorage.removeItem(CARD_POSITIONS_STORAGE_KEY);
                } else {
                    localStorage.setItem(CARD_POSITIONS_STORAGE_KEY, JSON.stringify(payload));
                }
            } catch {
                // ignore storage failures in private mode
            }
        }

        function loadSavedCardPositions() {
            try {
                const raw = localStorage.getItem(CARD_POSITIONS_STORAGE_KEY);
                if (!raw) return {};
                const parsed = JSON.parse(raw);
                return parsed && typeof parsed === 'object' ? parsed : {};
            } catch {
                return {};
            }
        }

        function syncResetPositionsButton() {
            if (!resetPositionsBtn) return;
            let modified = false;
            cardDragOffsets.forEach((pos) => {
                if (Math.abs(pos.x) > 0.5 || Math.abs(pos.y) > 0.5) modified = true;
            });
            cardTransforms.forEach((tx) => {
                if (isShapeTransformModified(tx)) modified = true;
            });
            resetPositionsBtn.disabled = !modified;
        }

        function setCardOffset(card, x, y, { persist = false } = {}) {
            cardDragOffsets.set(card.id, { x, y });
            card.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
            syncResetPositionsButton();
            if (activeTransformCard === card) positionTransformHud(card);
            if (persist) persistCardPositions();
        }

        function applyCardTransform(card) {
            const tx = getCardTransform(card.id);
            card.style.setProperty('--lg-card-scale', String(tx.scale));
            if (tx.spinning) {
                card.style.rotate = '';
            } else {
                card.style.rotate = `${tx.angleDeg}deg`;
            }
            card.style.scale = `${tx.scale}`;
            card.classList.toggle('is-transform-spinning', tx.spinning);
            card.classList.toggle('is-morph-liquid', tx.morph === 'liquid');
            card.classList.toggle('is-morph-diamond', tx.morph === 'diamond');
            card.classList.toggle('is-morph-jelly', tx.morph === 'jelly');
            card.classList.toggle('is-morph-orbit', tx.morph === 'orbit');
            card.classList.toggle('is-prism-chromatic', tx.prism === 'chromatic');
            card.classList.toggle('is-prism-hyper', tx.prism === 'hyper');
            syncResetPositionsButton();
            if (activeTransformCard === card) {
                syncTransformHudUI(card);
                positionTransformHud(card);
            }
        }

        function positionTransformHud(card) {
            if (!transformHudEl || !card) return;
            const rect = card.getBoundingClientRect();
            const hudW = transformHudEl.offsetWidth || 440;
            const hudH = transformHudEl.offsetHeight || 42;
            const minCenter = hudW / 2 + 12;
            const maxCenter = window.innerWidth - hudW / 2 - 12;
            const centerX = Math.max(minCenter, Math.min(maxCenter, rect.left + rect.width / 2));
            let top = rect.top - hudH - 18;
            if (top < 72) {
                top = Math.min(window.innerHeight - hudH - 16, rect.bottom + 14);
            }
            transformHudEl.style.left = `${centerX.toFixed(1)}px`;
            transformHudEl.style.top = `${top.toFixed(1)}px`;
        }

        function syncTransformHudUI(card) {
            if (!transformHudEl || !card) return;
            const tx = getCardTransform(card.id);
            if (sthReadoutEl) {
                sthReadoutEl.textContent = `${tx.spinning ? 'SPIN' : formatAngleReadout(tx.angleDeg)} · ${formatScaleReadout(tx.scale)}`;
            }
            transformHudEl.querySelectorAll('[data-sth-tool]').forEach((btn) => {
                const isAct = btn.dataset.sthTool === activeTransformTool;
                btn.classList.toggle('active', isAct);
                btn.setAttribute('aria-pressed', String(isAct));
            });
            if (sthSpinBtn) {
                sthSpinBtn.classList.toggle('active', tx.spinning);
                sthSpinBtn.setAttribute('aria-pressed', String(tx.spinning));
            }
            if (sthMorphBtn) {
                sthMorphBtn.textContent = SHAPE_MORPH_LABELS[tx.morph] || 'Normal';
                sthMorphBtn.classList.toggle('active', tx.morph !== 'none');
            }
            if (sthPrismBtn) {
                sthPrismBtn.textContent = tx.prism === 'off' ? 'Prism' : SHAPE_PRISM_LABELS[tx.prism];
                sthPrismBtn.classList.toggle('active', tx.prism !== 'off');
            }
        }

        function openTransformHud(card) {
            if (activeTransformCard && activeTransformCard !== card) {
                activeTransformCard.classList.remove('is-transform-active', 'is-transform-rotating');
            }
            activeTransformCard = card;
            card.classList.add('is-transform-active');
            card.style.zIndex = String(++topDraggedCardZ);
            if (transformHudEl) {
                transformHudEl.hidden = false;
                syncTransformHudUI(card);
                requestAnimationFrame(() => positionTransformHud(card));
            }
        }

        function closeTransformHud() {
            if (activeTransformCard) {
                activeTransformCard.classList.remove('is-transform-active', 'is-transform-rotating');
                activeTransformCard = null;
            }
            if (transformHudEl) transformHudEl.hidden = true;
        }

        function showHoldRing(x, y) {
            if (!holdRingEl) return;
            holdRingEl.style.left = `${x}px`;
            holdRingEl.style.top = `${y}px`;
            holdRingEl.hidden = false;
            holdRingEl.classList.remove('is-charging');
            void holdRingEl.offsetWidth;
            holdRingEl.classList.add('is-charging');
        }

        function hideHoldRing() {
            if (!holdRingEl) return;
            holdRingEl.classList.remove('is-charging');
            holdRingEl.hidden = true;
        }

        function resetSingleCardTransform(card) {
            if (!card) return;
            cardTransforms.set(card.id, createDefaultShapeTransform());
            applyCardTransform(card);
            log(`transform reset → ${card.id}`, 'commit');
        }

        function resetSurfaceCardPositions() {
            closeTransformHud();
            document.querySelectorAll('#card-rect, #card-circle, #card-square').forEach((card) => {
                card.classList.remove('is-dragging', 'is-transform-active', 'is-transform-rotating');
                cardTransforms.set(card.id, createDefaultShapeTransform());
                applyCardTransform(card);
                setCardOffset(card, 0, 0);
            });
            persistCardPositions();
            log('surface card layout → reset', 'commit');
        }

        function initDraggableSurfaceCards() {
            const stageEl = document.getElementById('canvas');
            const savedPositions = loadSavedCardPositions();
            const cards = document.querySelectorAll('#card-rect, #card-circle, #card-square');
            cards.forEach((card) => {
                getCardTransform(card.id);
                const saved = savedPositions[card.id];
                if (
                    saved &&
                    typeof saved.x === 'number' &&
                    typeof saved.y === 'number' &&
                    Number.isFinite(saved.x) &&
                    Number.isFinite(saved.y)
                ) {
                    const cx = Math.max(-720, Math.min(720, saved.x));
                    const cy = Math.max(-480, Math.min(480, saved.y));
                    setCardOffset(card, cx, cy);
                } else if (!cardDragOffsets.has(card.id)) {
                    cardDragOffsets.set(card.id, { x: 0, y: 0 });
                }

                card.addEventListener('contextmenu', (e) => {
                    if (card.classList.contains('is-transform-active')) {
                        e.preventDefault();
                    }
                });

                card.addEventListener('pointerdown', (e) => {
                    if (e.button !== 0 && e.pointerType === 'mouse') return;
                    const startPos = cardDragOffsets.get(card.id) || { x: 0, y: 0 };
                    const startClientX = e.clientX;
                    const startClientY = e.clientY;
                    const cardRect = card.getBoundingClientRect();
                    const stageRect = stageEl?.getBoundingClientRect();
                    const centerX = cardRect.left + cardRect.width / 2;
                    const centerY = cardRect.top + cardRect.height / 2;
                    const tx = getCardTransform(card.id);
                    const startAngleDeg = tx.angleDeg;
                    const startPointerAngle = computePointerAngleDeg(centerX, centerY, startClientX, startClientY);
                    const startDistPx = Math.max(24, Math.hypot(startClientX - centerX, startClientY - centerY));
                    const startScale = tx.scale;

                    let moved = false;
                    let holdingMode = false;
                    let holdTimer = null;

                    const cancelHoldTimer = () => {
                        if (holdTimer !== null) {
                            clearTimeout(holdTimer);
                            holdTimer = null;
                        }
                        hideHoldRing();
                    };

                    // Start long-press hold charge ring
                    showHoldRing(startClientX, startClientY);
                    holdTimer = window.setTimeout(() => {
                        holdTimer = null;
                        if (moved) return;
                        holdingMode = true;
                        hideHoldRing();
                        if (navigator.vibrate) {
                            try { navigator.vibrate(18); } catch {}
                        }
                        card.classList.add('is-transform-rotating');
                        tx.spinning = false;
                        openTransformHud(card);
                        applyCardTransform(card);
                        try {
                            card.setPointerCapture(e.pointerId);
                        } catch {}
                        log(`transform mode → ${card.id} (drag to ${activeTransformTool})`, 'commit');
                    }, LONG_PRESS_DURATION_MS);

                    const minDx = stageRect ? (stageRect.left + 16) - cardRect.left : -480;
                    const maxDx = stageRect ? (stageRect.right - 16) - cardRect.right : 480;
                    const minDy = stageRect ? (stageRect.top + 56) - cardRect.top : -320;
                    const maxDy = stageRect ? (stageRect.bottom - 56) - cardRect.bottom : 320;

                    const onMove = (moveEv) => {
                        const rawDx = moveEv.clientX - startClientX;
                        const rawDy = moveEv.clientY - startClientY;

                        if (holdingMode) {
                            if (activeTransformTool === 'scale') {
                                const curDist = Math.hypot(moveEv.clientX - centerX, moveEv.clientY - centerY);
                                tx.scale = computeScaledRatio(startScale, startDistPx, curDist);
                            } else {
                                const curAngle = computePointerAngleDeg(centerX, centerY, moveEv.clientX, moveEv.clientY);
                                tx.angleDeg = computeRotatedAngleDeg(
                                    startAngleDeg,
                                    startPointerAngle,
                                    curAngle,
                                    moveEv.shiftKey ? 15 : 0
                                );
                            }
                            applyCardTransform(card);
                            return;
                        }

                        if (!moved && shouldCancelLongPress(rawDx, rawDy)) {
                            cancelHoldTimer();
                            moved = true;
                            card.classList.add('is-dragging');
                            card.style.zIndex = String(++topDraggedCardZ);
                            try {
                                card.setPointerCapture(e.pointerId);
                            } catch {}
                        }
                        if (!moved) return;
                        const clampedDx = Math.max(minDx, Math.min(maxDx, rawDx));
                        const clampedDy = Math.max(minDy, Math.min(maxDy, rawDy));
                        setCardOffset(card, startPos.x + clampedDx, startPos.y + clampedDy);
                    };

                    const onEnd = () => {
                        cancelHoldTimer();
                        window.removeEventListener('pointermove', onMove);
                        window.removeEventListener('pointerup', onEnd);
                        window.removeEventListener('pointercancel', onEnd);
                        card.classList.remove('is-dragging', 'is-transform-rotating');
                        if (holdingMode || moved) {
                            card.dataset.lgSuppressClickUntil = String(performance.now() + 180);
                        }
                        if (moved && !holdingMode) {
                            const finalPos = cardDragOffsets.get(card.id) || startPos;
                            persistCardPositions();
                            log(`moved ${card.id} → (${Math.round(finalPos.x)}, ${Math.round(finalPos.y)})`, 'live');
                        }
                    };

                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onEnd);
                    window.addEventListener('pointercancel', onEnd);
                });

                // Mouse wheel rotates or scales the card while in transform mode
                card.addEventListener('wheel', (e) => {
                    if (activeTransformCard !== card) return;
                    e.preventDefault();
                    const tx = getCardTransform(card.id);
                    if (activeTransformTool === 'scale') {
                        tx.scale = clampShapeScale(tx.scale + (e.deltaY < 0 ? 0.08 : -0.08));
                    } else {
                        tx.spinning = false;
                        tx.angleDeg = normalizeAngleDeg(tx.angleDeg + (e.deltaY < 0 ? 8 : -8));
                    }
                    applyCardTransform(card);
                }, { passive: false });

                card.addEventListener('keydown', (e) => {
                    if (e.key === 'Escape' && activeTransformCard) {
                        closeTransformHud();
                        return;
                    }
                    const step = e.shiftKey ? 32 : 12;
                    const pos = cardDragOffsets.get(card.id) || { x: 0, y: 0 };
                    let nx = pos.x;
                    let ny = pos.y;
                    if (e.key === 'ArrowLeft') nx -= step;
                    else if (e.key === 'ArrowRight') nx += step;
                    else if (e.key === 'ArrowUp') ny -= step;
                    else if (e.key === 'ArrowDown') ny += step;
                    else if (e.key === '0' || e.key === 'Backspace') {
                        nx = 0;
                        ny = 0;
                    } else {
                        return;
                    }
                    e.preventDefault();
                    card.style.zIndex = String(++topDraggedCardZ);
                    setCardOffset(card, nx, ny, { persist: true });
                });
            });

            // Floating Transform HUD controls
            transformHudEl?.querySelectorAll('[data-sth-tool]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    activeTransformTool = btn.dataset.sthTool === 'scale' ? 'scale' : 'rotate';
                    if (activeTransformCard) syncTransformHudUI(activeTransformCard);
                });
            });
            sthRotCcwBtn?.addEventListener('click', () => {
                if (!activeTransformCard) return;
                const tx = getCardTransform(activeTransformCard.id);
                tx.spinning = false;
                tx.angleDeg = normalizeAngleDeg(tx.angleDeg - 45);
                applyCardTransform(activeTransformCard);
            });
            sthRotCwBtn?.addEventListener('click', () => {
                if (!activeTransformCard) return;
                const tx = getCardTransform(activeTransformCard.id);
                tx.spinning = false;
                tx.angleDeg = normalizeAngleDeg(tx.angleDeg + 45);
                applyCardTransform(activeTransformCard);
            });
            sthSpinBtn?.addEventListener('click', () => {
                if (!activeTransformCard) return;
                const tx = getCardTransform(activeTransformCard.id);
                tx.spinning = !tx.spinning;
                applyCardTransform(activeTransformCard);
                log(`${activeTransformCard.id} spin → ${tx.spinning ? 'on' : 'off'}`, 'live');
            });
            sthMorphBtn?.addEventListener('click', () => {
                if (!activeTransformCard) return;
                const tx = getCardTransform(activeTransformCard.id);
                tx.morph = cycleShapeMorph(tx.morph);
                applyCardTransform(activeTransformCard);
                log(`${activeTransformCard.id} morph → ${SHAPE_MORPH_LABELS[tx.morph]}`, 'live');
            });
            sthPrismBtn?.addEventListener('click', () => {
                if (!activeTransformCard) return;
                const tx = getCardTransform(activeTransformCard.id);
                tx.prism = cycleShapePrism(tx.prism);
                applyCardTransform(activeTransformCard);
                log(`${activeTransformCard.id} prism → ${SHAPE_PRISM_LABELS[tx.prism]}`, 'live');
            });
            sthResetBtn?.addEventListener('click', () => {
                if (activeTransformCard) resetSingleCardTransform(activeTransformCard);
            });
            sthCloseBtn?.addEventListener('click', () => closeTransformHud());

            document.addEventListener('pointerdown', (e) => {
                if (!activeTransformCard) return;
                if (e.target.closest?.('#shape-transform-hud') || e.target.closest?.('#card-rect, #card-circle, #card-square')) {
                    return;
                }
                closeTransformHud();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && activeTransformCard) closeTransformHud();
            });
            window.addEventListener('resize', () => {
                if (activeTransformCard) positionTransformHud(activeTransformCard);
            });

            resetPositionsBtn?.addEventListener('click', resetSurfaceCardPositions);
            syncResetPositionsButton();
        }
        initDraggableSurfaceCards();

        // ═══════════════════════════════════════════════════════════════
        // SLIDER INIT
        // ═══════════════════════════════════════════════════════════════

        function initSlider() {
            sliderInstance?.destroy?.();
            const container = document.getElementById('my-container');
            container.innerHTML = '';
            sliderInstance = LiquidGlass.createSlider(container, { ...sliderOpts });
        }

        // ═══════════════════════════════════════════════════════════════
        // SWITCH INIT
        // ═══════════════════════════════════════════════════════════════

        function initSwitch() {
            switchInstance?.destroy?.();
            const container = document.getElementById('my-toggle');
            container.innerHTML = '';

            // Build opts — colorOn needs [r,g,b,a] array
            const hex = document.getElementById('sw-colorOn').value;
            const rgb = hexToRgbArr(hex);
            switchOpts.colorOn = [...rgb, 0.5];

            switchInstance = LiquidGlass.createSwitch(container, {
                ...switchOpts,
            });
        }

        // ═══════════════════════════════════════════════════════════════
        // SEGMENTED / DOCK / MENU / INPUT INITS
        // ═══════════════════════════════════════════════════════════════

        function initSegmented() {
            segmentedInstance?.destroy?.();
            const mount = document.getElementById('segmented-mount');
            if (!mount) return;
            segmentedInstance = LiquidGlass.createSegmented(mount, { ...segmentedOpts });
        }

        function initDock() {
            dockInstance?.destroy?.();
            const mount = document.getElementById('dock-mount');
            if (!mount) return;
            dockInstance = LiquidGlass.createDock(mount, { ...dockOpts });
        }

        function initMenu() {
            menuInstance?.destroy?.();
            const mount = document.getElementById('menu-mount');
            if (!mount) return;
            menuInstance = LiquidGlass.createMenu(mount, { ...menuOpts });
        }

        function initInput() {
            inputInstance?.destroy?.();
            const mount = document.getElementById('input-mount');
            if (!mount) return;
            inputInstance = LiquidGlass.createInput(mount, { ...inputOpts });
            updateInputMatchesDisplay(inputOpts.value);
        }

        function initKnob() {
            knobInstance?.destroy?.();
            const mount = document.getElementById('knob-mount');
            if (!mount) return;
            knobInstance = LiquidGlass.createKnob(mount, { ...knobOpts });
        }

        const buttonOpts = {
            label: 'Launch Refraction',
            icon: '<i class="fa-solid fa-wand-magic-sparkles"></i>',
            iconPosition: 'left',
            variant: 'glass',
            size: 'md',
            pill: true,
            loading: false,
            disabled: false,
            ripple: true,
            accentColor: '#818cf8',
            pressScale: 0.94,
            hoverScale: 1.03,
            refractiveIndex: 1.7,
            glassThickness: 90,
            bezelWidth: 22,
            refractionScale: 1.4,
            specularAlpha: 0.65,
            aberration: 0.45,
            onClick: () => {
                log(`button click → "${buttonOpts.label}" (${buttonOpts.variant})`, 'commit');
            },
        };

        const toastOpts = {
            position: 'bottom-right',
            placement: 'contained',
            maxVisible: 3,
            duration: 4500,
            width: 340,
            pauseOnHover: true,
            accentColor: '#818cf8',
            refractiveIndex: 1.65,
            glassThickness: 88,
            bezelWidth: 24,
            refractionScale: 1.3,
            specularAlpha: 0.6,
            aberration: 0.45,
        };

        const toastCopyOpts = {
            title: 'Optics Synchronized',
            detail: 'Snell displacement map baked cleanly.',
            badge: '60 FPS',
            tone: 'success',
        };

        const modalOpts = {
            title: 'Optical Calibration',
            badge: 'Liquid Glass',
            content: 'Real-time Snell refraction bends typography, gradients, and motion layers beneath the modal shell.',
            open: false,
            size: 'md',
            borderRadius: 26,
            placement: 'contained',
            scrimOpacity: 0.52,
            closeOnBackdrop: true,
            closeOnEscape: true,
            confirmLabel: 'Apply Optics',
            cancelLabel: 'Cancel',
            accentColor: '#818cf8',
            refractiveIndex: 1.75,
            glassThickness: 110,
            bezelWidth: 28,
            refractionScale: 1.45,
            specularAlpha: 0.7,
            aberration: 0.55,
            onConfirm: () => {
                log('modal → confirmed', 'commit');
                showToast({
                    tone: 'success',
                    title: 'Calibration Applied',
                    badge: `η ${modalOpts.refractiveIndex.toFixed(2)}`,
                    detail: 'Modal optical settings committed.',
                });
            },
            onCancel: () => {
                log('modal → dismissed', 'warn');
            },
            onOpenChange: (isOpen) => {
                modalOpts.open = isOpen;
                document.getElementById('md-open')?.classList.toggle('on', isOpen);
                log(`modal → ${isOpen ? 'OPEN' : 'CLOSED'}`, 'live');
            },
        };

        function initButton() {
            buttonInstance?.destroy?.();
            const mount = document.getElementById('button-mount');
            if (!mount) return;
            buttonInstance = LiquidGlass.createButton(mount, { ...buttonOpts });
        }

        let splitActionInstance = null;
        let slideConfirmInstance = null;
        let selectMenuInstance = null;
        let dropdownMenuInstance = null;
        let popoverMenuInstance = null;

        const splitActionOpts = {
            label: 'Merge Optics',
            mergedLabel: 'Merged',
            icon: '<i class="fa-solid fa-sparkles"></i>',
            variant: 'glass',
            gap: 14,
            height: 50,
            accentColor: '#818cf8',
            autoResetMs: 0,
            refractiveIndex: 1.72,
            onAction: (source, merged) => {
                const st = document.getElementById('split-action-status');
                if (st) st.textContent = merged ? `State: Merged (via ${source})` : `State: Separated (via ${source})`;
                log(`split action (${source}) → ${merged ? 'MERGED' : 'SEPARATED'}`, 'commit');
            },
        };

        const slideConfirmOpts = {
            label: 'Slide to turn off alarm',
            alarmTime: '07:00 AM',
            confirmedLabel: 'Alarm Turned Off',
            width: 336,
            height: 64,
            threshold: 0.84,
            thumbColor: '#ffffff',
            accentColor: '#f97316',
            confirmColor: '#34d399',
            onProgress: p => {
                const st = document.getElementById('slide-confirm-status');
                if (st && !slideConfirmInstance?.isConfirmed()) {
                    st.textContent = p > 0.02
                        ? `Sliding… ${Math.round(p * 100)}%`
                        : 'Alarm armed · Press & drag right';
                }
            },
            onConfirm: () => {
                const st = document.getElementById('slide-confirm-status');
                if (st) st.textContent = 'Confirmed · Alarm turned off';
                log('slide confirm → Alarm Turned Off', 'commit');
                showToast({
                    tone: 'success',
                    title: 'Alarm Dismissed',
                    badge: slideConfirmOpts.alarmTime,
                    detail: 'Morning alarm silenced via Liquid Glass slide.',
                });
            },
            onReset: () => {
                const st = document.getElementById('slide-confirm-status');
                if (st) st.textContent = 'Alarm armed · Press & drag right';
                log('slide confirm → Reset', 'warn');
            },
        };

        const menuSuiteOpts = {
            align: 'left',
            placement: 'bottom',
            accentColor: '#818cf8',
            refractiveIndex: 1.7,
            refractionScale: 1.38,
            aberration: 0.46,
            selectValue: 'sapphire',
        };

        function initActionsShowcase() {
            splitActionInstance?.destroy?.();
            const splitMount = document.getElementById('split-action-mount');
            if (splitMount) {
                splitActionInstance = LiquidGlass.createSplitAction(splitMount, { ...splitActionOpts });
            }

            slideConfirmInstance?.destroy?.();
            const slideMount = document.getElementById('slide-confirm-mount');
            if (slideMount) {
                slideConfirmInstance = LiquidGlass.createSlideConfirm(slideMount, { ...slideConfirmOpts });
            }
        }

        function initMenusShowcase() {
            selectMenuInstance?.destroy?.();
            const selMount = document.getElementById('select-menu-mount');
            if (selMount) {
                selectMenuInstance = LiquidGlass.createSelectMenu(selMount, {
                    value: menuSuiteOpts.selectValue,
                    accentColor: menuSuiteOpts.accentColor,
                    refractiveIndex: menuSuiteOpts.refractiveIndex,
                    refractionScale: menuSuiteOpts.refractionScale,
                    aberration: menuSuiteOpts.aberration,
                    options: [
                        { value: 'crown', label: 'Crown Glass', description: 'η 1.52 · Crisp lens clarity', icon: '<i class="fa-regular fa-gem"></i>' },
                        { value: 'sapphire', label: 'Sapphire Crystal', description: 'η 1.77 · Deep bevel bend', icon: '<i class="fa-solid fa-gem"></i>' },
                        { value: 'mercury', label: 'Liquid Mercury', description: 'η 1.95 · Mirror highlight', icon: '<i class="fa-solid fa-droplet"></i>' },
                        { value: 'diamond', label: 'Optical Diamond', description: 'η 2.42 · High dispersion', icon: '<i class="fa-solid fa-sparkles"></i>' },
                    ],
                    onChange: opt => {
                        menuSuiteOpts.selectValue = opt.value;
                        const st = document.getElementById('select-menu-status');
                        if (st) st.textContent = `Selected: ${opt.value}`;
                        log(`select menu → ${opt.label}`, 'commit');
                    },
                });
            }

            dropdownMenuInstance?.destroy?.();
            const ddMount = document.getElementById('dropdown-menu-mount');
            if (ddMount) {
                dropdownMenuInstance = LiquidGlass.createDropdownMenu(ddMount, {
                    triggerLabel: 'Layer Actions',
                    align: menuSuiteOpts.align,
                    accentColor: menuSuiteOpts.accentColor,
                    refractiveIndex: menuSuiteOpts.refractiveIndex,
                    refractionScale: menuSuiteOpts.refractionScale,
                    aberration: menuSuiteOpts.aberration,
                    items: [
                        { id: 'duplicate', label: 'Duplicate Lens', icon: '<i class="fa-regular fa-clone"></i>', shortcut: '⌘D' },
                        { id: 'export', label: 'Export Preset', icon: '<i class="fa-solid fa-arrow-up-from-bracket"></i>', shortcut: '⌘E' },
                        { id: 'lock', label: 'Lock Refraction', icon: '<i class="fa-solid fa-lock"></i>', shortcut: '⌘L' },
                        { id: 'remove', label: 'Reset Layer', icon: '<i class="fa-solid fa-rotate-left"></i>', dividerBefore: true, danger: true },
                    ],
                    onSelect: item => {
                        const st = document.getElementById('dropdown-menu-status');
                        if (st) st.textContent = `Action: ${item.label}`;
                        log(`dropdown menu → ${item.label}`, item.danger ? 'warn' : 'commit');
                    },
                });
            }

            popoverMenuInstance?.destroy?.();
            const popMount = document.getElementById('popover-menu-mount');
            if (popMount) {
                popoverMenuInstance = LiquidGlass.createPopoverMenu(popMount, {
                    triggerLabel: 'Optics Info',
                    title: 'Snell Optical Lens',
                    description: 'Real-time 2D Snell refraction bends background rays across a curved bezel with live RGB dispersion.',
                    placement: menuSuiteOpts.placement,
                    accentColor: menuSuiteOpts.accentColor,
                    refractiveIndex: menuSuiteOpts.refractiveIndex,
                    refractionScale: menuSuiteOpts.refractionScale,
                    aberration: menuSuiteOpts.aberration,
                    items: [
                        {
                            id: 'chromatic',
                            label: 'Edge Dispersion',
                            icon: '<i class="fa-solid fa-rainbow"></i>',
                            toggleable: true,
                            checked: true,
                        },
                    ],
                    onSelect: item => {
                        const st = document.getElementById('popover-menu-status');
                        if (st) {
                            st.textContent = item.toggleable
                                ? `${item.label}: ${item.checked ? 'ON' : 'OFF'}`
                                : `Triggered: ${item.label}`;
                        }
                        log(`popover → ${item.label}${item.toggleable ? (item.checked ? ' ON' : ' OFF') : ''}`, 'commit');
                    },
                });
            }
        }

        function spawnDemoToast(tone = toastCopyOpts.tone) {
            if (!toastInstance) return;
            toastCopyOpts.tone = tone;
            const toneBadge =
                tone === 'warn' ? 'Check' : tone === 'error' ? 'Alert' : toastCopyOpts.badge;
            toastInstance.show({
                title: toastCopyOpts.title || 'Optical Event',
                detail: toastCopyOpts.detail || undefined,
                badge: toneBadge || undefined,
                tone,
                actionLabel: tone === 'warn' ? 'Inspect' : undefined,
                onAction: () => log(`toast action → ${tone}`, 'commit'),
            });
            log(`toast spawned → ${tone}`, 'commit');
        }

        function initToast() {
            toastInstance?.destroy?.();
            const mount = document.getElementById('toast-mount');
            if (!mount) return;
            toastInstance = LiquidGlass.createToast(mount, { ...toastOpts });
            spawnDemoToast('success');
        }

        function initModal() {
            modalInstance?.destroy?.();
            const triggerMount = document.getElementById('modal-trigger-mount');
            if (triggerMount && !modalTriggerBtn) {
                modalTriggerBtn = LiquidGlass.createButton(triggerMount, {
                    label: 'Open Glass Modal',
                    icon: '<i class="fa-solid fa-up-right-from-square"></i>',
                    variant: 'primary',
                    size: 'md',
                    onClick: () => modalInstance?.open(),
                });
            }
            const host =
                modalOpts.placement === 'fixed'
                    ? document.body
                    : document.getElementById('my-modal') || document.body;
            modalInstance = LiquidGlass.createModal(host, { ...modalOpts });
        }

        function setStageBackdrop(mode, { silent = false } = {}) {
            const next = normalizeStageBackdropMode(mode);
            stageBackdropMode = next;
            document.body.classList.add('is-switching-backdrop');
            document.body.setAttribute('data-stage-backdrop', next);
            void document.body.offsetHeight;
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    document.body.classList.remove('is-switching-backdrop');
                });
            });
            document.querySelectorAll('#stage-backdrop-bar .backdrop-btn[data-backdrop]').forEach((btn) => {
                btn.classList.toggle('active', btn.dataset.backdrop === next);
            });
            document.querySelectorAll('#backdrop-dropdown-menu .backdrop-dropdown-item[data-backdrop]').forEach((item) => {
                const isActive = item.dataset.backdrop === next;
                item.classList.toggle('active', isActive);
                item.setAttribute('aria-checked', String(isActive));
            });
            const bdLabelEl = document.getElementById('backdrop-dropdown-label');
            if (bdLabelEl) {
                const meta = STAGE_BACKDROP_PRESETS[next];
                bdLabelEl.textContent = meta?.label || (next.charAt(0).toUpperCase() + next.slice(1));
            }
            const bdSwatchEl = document.getElementById('backdrop-dropdown-swatch');
            if (bdSwatchEl) {
                bdSwatchEl.setAttribute('data-swatch', next);
            }
            if (typeof playgroundModulesReady !== 'undefined' && playgroundModulesReady) {
                stocksMod?.refreshStocksTheme?.();
                ccMod?.refreshControlCenterTheme?.();
            }
            if (typeof segmentedInstance !== 'undefined' && segmentedInstance) {
                segmentedInstance.updateOptions({});
            }
            if (typeof knobInstance !== 'undefined' && knobInstance) {
                knobInstance.updateOptions({});
            }
            if (typeof updateA11yContrastReadout === 'function') {
                updateA11yContrastReadout();
            }
            if (!silent) {
                const meta = STAGE_BACKDROP_PRESETS[next];
                log(`backdrop → ${meta.label}`, 'commit');
            }
        }

        // DOM, color, debounce, log & toast helpers imported from ./modules/domUtils.js

        // Optical style presets are loaded from ./presetCatalog.ts (24 curated styles)
        const presetSelect = document.getElementById('surface-preset');
        const presetPickerEl = document.getElementById('preset-picker');
        const presetPickerTrigger = document.getElementById('preset-picker-trigger');
        const presetPickerTriggerSwatch = document.getElementById('preset-picker-trigger-swatch');
        const presetPickerTriggerLabel = document.getElementById('preset-picker-trigger-label');
        const presetPickerLivePill = document.getElementById('preset-picker-live-pill');
        const presetPickerCountEl = document.getElementById('preset-picker-count');
        const presetPickerMenu = document.getElementById('preset-picker-menu');
        const presetPickerHintEl = document.getElementById('preset-picker-hint');
        const presetPickerCloseBtn = document.getElementById('preset-picker-close');
        const presetPickerListEl = document.getElementById('preset-picker-list');
        const presetNameInput = document.getElementById('preset-name-input');
        const presetCategoryInput = document.getElementById('preset-category-input');
        const presetTagsInput = document.getElementById('preset-tags-input');
        const presetTagSuggestions = document.getElementById('preset-tag-suggestions');
        const presetCategoryBar = document.getElementById('preset-category-bar');
        const presetTagBar = document.getElementById('preset-tag-bar');
        const presetFilterMeta = document.getElementById('preset-filter-meta');
        const resetPresetFiltersBtn = document.getElementById('btn-reset-preset-filters');
        const savePresetBtn = document.getElementById('btn-save-preset');
        const presetSearchInput = document.getElementById('preset-search-input');
        const clearPresetSearchBtn = document.getElementById('btn-clear-preset-search');
        const savedPresetsListEl = document.getElementById('saved-presets-list');
        const exportPresetsBtn = document.getElementById('btn-export-presets');
        const importPresetsBtn = document.getElementById('btn-import-presets');
        const importPresetsFileInput = document.getElementById('preset-import-file');
        const CUSTOM_PRESETS_STORAGE_KEY = 'lg_custom_optical_presets_v1';
        const PRESET_OPTICAL_VARS = [
            '--lg-refractive-index',
            '--lg-glass-thickness',
            '--lg-bezel-width',
            '--lg-refraction-scale',
            '--lg-aberration',
            '--lg-specular-alpha',
            '--lg-dome-curvature',
            '--lg-corner-smoothing',
            '--lg-blur',
            '--lg-saturation',
            '--lg-brightness',
            '--lg-grain',
            '--lg-max-tilt',
            '--lg-tilt-damping',
            '--lg-magnetic-pull',
            '--lg-elasticity',
            '--lg-hover-glow',
        ];

        function loadCustomPresetsFromStorage() {
            try {
                const raw = localStorage.getItem(CUSTOM_PRESETS_STORAGE_KEY);
                if (!raw) return {};
                const parsed = JSON.parse(raw);
                if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
                const valid = {};
                Object.entries(parsed).forEach(([k, v]) => {
                    if (v && typeof v === 'object' && typeof v.label === 'string' && v.vars && typeof v.vars === 'object') {
                        valid[k] = {
                            ...v,
                            category: normalizePresetCategory(v.category),
                            tags: parsePresetTags(v.tags),
                        };
                    }
                });
                return valid;
            } catch {
                return {};
            }
        }

        function persistCustomPresetsToStorage(map) {
            try {
                localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(map));
                return true;
            } catch {
                return false;
            }
        }

        let customPresets = loadCustomPresetsFromStorage();
        let activeCustomPresetKey = null;
        let activePresetCategoryFilter = 'All';
        let activePresetTagFilter = 'All';
        const collapsedPresetFolders = new Set();

        // ═══════════════════════════════════════════════════════════════
        // TACTILE SLIDERS & NUMERIC STEPPERS
        // ═══════════════════════════════════════════════════════════════

        function getCtrlPrecision(range, ctrl) {
            const rawStep = ctrl?.dataset.origStep || range.getAttribute('step') || '1';
            const stepStr = rawStep === 'any' ? '1' : rawStep;
            if (ctrl && !ctrl.dataset.origStep) ctrl.dataset.origStep = stepStr;
            const decimals = stepStr.includes('.') ? stepStr.split('.')[1].length : 0;
            const step = parseFloat(stepStr) || 1;
            const min = parseFloat(range.min);
            const max = parseFloat(range.max);
            return {
                step,
                stepStr,
                decimals,
                min: Number.isFinite(min) ? min : 0,
                max: Number.isFinite(max) ? max : 100,
            };
        }

        function syncCtrlUI(ctrl, rawVal, bump = false) {
            const range = ctrl?.querySelector('input[type=range]');
            if (!range) return;
            const { min, max, step, decimals } = getCtrlPrecision(range, ctrl);
            const num = typeof rawVal === 'number' ? rawVal : parseFloat(rawVal);
            const clamped = Math.min(max, Math.max(min, Number.isFinite(num) ? num : min));
            const onGrid = Math.abs(clamped - Math.round(clamped / step) * step) < 1e-6;
            const formatted = onGrid ? clamped.toFixed(decimals) : String(parseFloat(clamped.toFixed(4)));
            const pct = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

            range.value = String(clamped);
            range.style.setProperty('--pct', `${pct.toFixed(2)}%`);

            const numInput = ctrl.querySelector('.ctrl-num');
            if (numInput && document.activeElement !== numInput) {
                numInput.value = formatted;
            }

            const decBtn = ctrl.querySelector('.step-dec');
            const incBtn = ctrl.querySelector('.step-inc');
            if (decBtn) decBtn.disabled = clamped <= min + 1e-9;
            if (incBtn) incBtn.disabled = clamped >= max - 1e-9;

            if (bump) {
                const stepper = ctrl.querySelector('.ctrl-stepper');
                if (stepper) {
                    stepper.classList.remove('bump');
                    void stepper.offsetWidth;
                    stepper.classList.add('bump');
                    clearTimeout(stepper._bumpTimer);
                    stepper._bumpTimer = setTimeout(() => stepper.classList.remove('bump'), 170);
                }
            }
        }

        function enhanceControlSliders() {
            document.querySelectorAll('#panel .ctrl').forEach(ctrl => {
                const range = ctrl.querySelector('input[type=range]');
                const valBadge = ctrl.querySelector('.ctrl-val');
                if (!range || !valBadge) return;

                const { min, max, step, stepStr, decimals } = getCtrlPrecision(range, ctrl);
                const labelEl = ctrl.querySelector('.ctrl-label');
                const labelText = (labelEl?.childNodes[0]?.textContent || 'Parameter').trim();

                const stepper = document.createElement('div');
                stepper.className = 'ctrl-stepper';

                const decBtn = document.createElement('button');
                decBtn.type = 'button';
                decBtn.className = 'step-btn step-dec';
                decBtn.textContent = '−';
                decBtn.setAttribute('aria-label', `Decrease ${labelText}`);

                const numInput = document.createElement('input');
                numInput.type = 'number';
                numInput.className = 'ctrl-num';
                numInput.min = String(min);
                numInput.max = String(max);
                numInput.step = stepStr;
                numInput.value = parseFloat(range.value).toFixed(decimals);
                numInput.setAttribute('aria-label', `${labelText} value`);

                const incBtn = document.createElement('button');
                incBtn.type = 'button';
                incBtn.className = 'step-btn step-inc';
                incBtn.textContent = '+';
                incBtn.setAttribute('aria-label', `Increase ${labelText}`);

                stepper.append(decBtn, numInput, incBtn);
                valBadge.replaceWith(stepper);

                syncCtrlUI(ctrl, parseFloat(range.value), false);

                // Tactile active states while dragging or focusing
                const activate = () => ctrl.classList.add('is-active');
                const deactivate = () => {
                    if (document.activeElement !== numInput) {
                        ctrl.classList.remove('is-active');
                    }
                };

                range.addEventListener('pointerdown', () => {
                    range.step = stepStr;
                    activate();
                });
                range.addEventListener('focus', activate);
                range.addEventListener('blur', deactivate);
                window.addEventListener('pointerup', deactivate);
                window.addEventListener('pointercancel', deactivate);

                range.addEventListener('input', () => {
                    syncCtrlUI(ctrl, parseFloat(range.value), false);
                });

                // Stepper button logic with hold-to-repeat acceleration
                const applyStep = (dir, mult = 1) => {
                    const current = parseFloat(range.value) || 0;
                    const factor = Math.pow(10, Math.max(decimals, 2));
                    const next = Math.min(
                        max,
                        Math.max(min, Math.round((current + dir * step * mult) * factor) / factor)
                    );
                    if (Math.abs(next - current) < 1e-9) return;
                    range.step = 'any';
                    range.value = String(next);
                    syncCtrlUI(ctrl, next, true);
                    range.dispatchEvent(new Event('input', { bubbles: true }));
                };

                const bindStepButton = (btn, dir) => {
                    let holdTimeout = null;
                    let holdInterval = null;
                    let ticks = 0;

                    const stopHold = () => {
                        clearTimeout(holdTimeout);
                        clearInterval(holdInterval);
                        holdTimeout = null;
                        holdInterval = null;
                        ticks = 0;
                        btn.classList.remove('pressing');
                        deactivate();
                    };

                    btn.addEventListener('pointerdown', (e) => {
                        if (btn.disabled || e.button !== 0) return;
                        e.preventDefault();
                        const mult = e.shiftKey ? 5 : 1;
                        activate();
                        btn.classList.add('pressing');
                        applyStep(dir, mult);

                        holdTimeout = setTimeout(() => {
                            holdInterval = setInterval(() => {
                                ticks++;
                                applyStep(dir, ticks > 10 ? mult * 2 : mult);
                            }, 65);
                        }, 340);
                    });

                    btn.addEventListener('pointerup', stopHold);
                    btn.addEventListener('pointerleave', stopHold);
                    btn.addEventListener('pointercancel', stopHold);
                };

                bindStepButton(decBtn, -1);
                bindStepButton(incBtn, 1);

                // Direct numeric input editing
                numInput.addEventListener('focus', () => {
                    activate();
                    numInput.select();
                });

                numInput.addEventListener('input', () => {
                    const v = parseFloat(numInput.value);
                    if (!Number.isFinite(v)) return;
                    if (v >= min && v <= max) {
                        range.step = 'any';
                        range.value = String(v);
                        const pct = max > min ? ((v - min) / (max - min)) * 100 : 0;
                        range.style.setProperty('--pct', `${pct.toFixed(2)}%`);
                        decBtn.disabled = v <= min + 1e-9;
                        incBtn.disabled = v >= max - 1e-9;
                        range.dispatchEvent(new Event('input', { bubbles: true }));
                    }
                });

                const commitNumInput = () => {
                    const parsed = parseFloat(numInput.value);
                    const target = Number.isFinite(parsed)
                        ? Math.min(max, Math.max(min, parsed))
                        : parseFloat(range.value);
                    const prev = parseFloat(range.value);
                    range.step = 'any';
                    range.value = String(target);
                    const onGrid = Math.abs(target - Math.round(target / step) * step) < 1e-6;
                    numInput.value = onGrid ? target.toFixed(decimals) : String(parseFloat(target.toFixed(4)));
                    syncCtrlUI(ctrl, target, Math.abs(target - prev) > 1e-9);
                    if (Math.abs(target - prev) > 1e-9) {
                        range.dispatchEvent(new Event('input', { bubbles: true }));
                    }
                    ctrl.classList.remove('is-active');
                };

                numInput.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        numInput.blur();
                    }
                });
                numInput.addEventListener('blur', commitNumInput);

                // Double-click label to reset parameter to default
                if (labelEl && ctrl.dataset.default !== undefined) {
                    labelEl.title = 'Double-click to reset to default';
                    labelEl.style.cursor = 'pointer';
                    labelEl.addEventListener('dblclick', () => {
                        const def = parseFloat(ctrl.dataset.default);
                        if (!Number.isFinite(def)) return;
                        range.value = String(def);
                        syncCtrlUI(ctrl, def, true);
                        range.dispatchEvent(new Event('input', { bubbles: true }));
                    });
                }
            });
        }

        enhanceControlSliders();

        function createSavedPresetChip(key, preset) {
            const chip = document.createElement('div');
            chip.className = 'saved-preset-chip';
            chip.dataset.key = key;
            if (activeCustomPresetKey === key && presetSelect.value === `user:${key}`) {
                chip.classList.add('active');
            }

            const vars = preset.vars || {};
            const numVar = (cssVar, def) => {
                const n = parseFloat(vars[cssVar]);
                return Number.isFinite(n) ? n : def;
            };
            const ri = numVar('--lg-refractive-index', 1.9);
            const blur = numVar('--lg-blur', 0);
            const sat = numVar('--lg-saturation', 1.5);
            const bri = numVar('--lg-brightness', 0.8);
            const spec = numVar('--lg-specular-alpha', 0.65);
            const aberr = numVar('--lg-aberration', 0);
            const refrScale = numVar('--lg-refraction-scale', 1.2);
            const corner = numVar('--lg-corner-smoothing', 2.8);

            const preview = document.createElement('span');
            preview.className = 'saved-preset-preview';
            preview.setAttribute('aria-hidden', 'true');
            preview.style.setProperty('--pv-blur', `${Math.min(4.5, blur * 0.22).toFixed(2)}px`);
            preview.style.setProperty('--pv-sat', String(Math.min(2.6, Math.max(0.2, sat))));
            preview.style.setProperty('--pv-bri', String(Math.min(1.4, Math.max(0.35, 0.35 + bri * 0.65))));
            preview.style.setProperty('--pv-spec', String(Math.min(0.95, Math.max(0.1, spec))));
            preview.style.setProperty('--pv-aberr', String(Math.min(1.5, Math.max(0, aberr))));
            preview.style.setProperty('--pv-scale', String((1 + Math.min(0.45, refrScale * 0.12)).toFixed(2)));
            preview.style.setProperty('--pv-radius', `${Math.min(9, Math.max(4, 3 + corner * 1.1)).toFixed(1)}px`);
            if (preset.surfaceBg) preview.style.setProperty('--pv-bg', preset.surfaceBg);
            if (preset.surfaceBorder) preview.style.setProperty('--pv-border', preset.surfaceBorder);

            const labelSpan = document.createElement('span');
            labelSpan.className = 'saved-preset-label';
            labelSpan.textContent = preset.label;

            const cat = normalizePresetCategory(preset.category);
            const tags = parsePresetTags(preset.tags);
            const loadBtn = document.createElement('button');
            loadBtn.type = 'button';
            loadBtn.className = 'saved-preset-load';
            loadBtn.title = `Load "${preset.label}" [${cat}]${tags.length ? ` (${tags.map(t => `#${t}`).join(' ')})` : ''} · IOR ${ri.toFixed(2)} · Blur ${blur}`;
            loadBtn.append(preview, labelSpan);
            loadBtn.addEventListener('click', () => {
                applyOpticalPreset(`user:${key}`);
                if (presetCategoryInput) {
                    presetCategoryInput.value = cat === DEFAULT_PRESET_CATEGORY ? '' : cat;
                }
                if (presetTagsInput) {
                    presetTagsInput.value = tags.join(', ');
                }
            });

            const shareChipBtn = document.createElement('button');
            shareChipBtn.type = 'button';
            shareChipBtn.className = 'saved-preset-action-btn';
            shareChipBtn.innerHTML = '<i class="fa-solid fa-link" aria-hidden="true"></i>';
            shareChipBtn.title = `Copy share link for "${preset.label}"`;
            shareChipBtn.setAttribute('aria-label', `Share ${preset.label}`);
            shareChipBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                void presetShareController?.copyShareLink(preset, preset.label);
            });

            const dupBtn = document.createElement('button');
            dupBtn.type = 'button';
            dupBtn.className = 'saved-preset-action-btn';
            dupBtn.innerHTML = '<i class="fa-regular fa-copy" aria-hidden="true"></i>';
            dupBtn.title = `Duplicate "${preset.label}"`;
            dupBtn.setAttribute('aria-label', `Duplicate ${preset.label}`);
            dupBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                duplicateCustomPreset(key);
            });

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'saved-preset-del';
            delBtn.textContent = '×';
            delBtn.title = `Delete "${preset.label}"`;
            delBtn.setAttribute('aria-label', `Delete ${preset.label}`);
            delBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                deleteCustomPreset(key);
            });

            const actionsWrap = document.createElement('div');
            actionsWrap.className = 'saved-preset-actions';
            actionsWrap.append(shareChipBtn, dupBtn, delBtn);

            const topRow = document.createElement('div');
            topRow.className = 'saved-preset-top';
            topRow.append(loadBtn, actionsWrap);
            chip.appendChild(topRow);

            if (tags.length > 0) {
                const tagsRow = document.createElement('div');
                tagsRow.className = 'saved-preset-tags';
                tags.forEach((tag) => {
                    const tagBtn = document.createElement('button');
                    tagBtn.type = 'button';
                    tagBtn.className = `saved-preset-tag-chip${activePresetTagFilter === tag ? ' active' : ''}`;
                    tagBtn.textContent = `#${tag}`;
                    tagBtn.title = `Filter saved presets by #${tag}`;
                    tagBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        activePresetTagFilter = activePresetTagFilter === tag ? 'All' : tag;
                        renderCustomPresetsUI();
                    });
                    tagsRow.appendChild(tagBtn);
                });
                chip.appendChild(tagsRow);
            }

            return chip;
        }

        let presetPreviewState = createPresetPreviewState();
        let presetRevertSnapshot = null;
        let activeDwellRowEl = null;
        let activeTouchPointerId = null;
        let touchDownPos = null;
        let touchPreviewActivated = false;
        let touchSuppressClick = false;
        let focusedPresetOptionIdx = -1;

        function resolvePresetMeta(key) {
            if (!key || key === 'custom') {
                return {
                    label: 'Custom (Unsaved)',
                    swatch: 'linear-gradient(135deg, #94a3b8 0%, #475569 100%)',
                };
            }
            if (key.startsWith('user:')) {
                const customKey = key.slice(5);
                const preset = customPresets[customKey];
                if (preset) {
                    return {
                        label: preset.label,
                        swatch: preset.surfaceBg || 'linear-gradient(135deg, #a5b4fc 0%, #6366f1 100%)',
                    };
                }
            }
            const builtIn = OPTICAL_PRESETS[key];
            if (builtIn) {
                return { label: builtIn.label, swatch: builtIn.swatch };
            }
            return {
                label: 'Default Studio',
                swatch: OPTICAL_PRESETS.default.swatch,
            };
        }

        function capturePresetRevertSnapshot() {
            const rootStyle = document.documentElement.style;
            const computed = getComputedStyle(document.documentElement);
            const trackedVars = new Set([
                '--lg-refractive-index',
                '--lg-glass-thickness',
                '--lg-bezel-width',
                '--lg-refraction-scale',
                '--lg-aberration',
                '--lg-specular-alpha',
                '--lg-corner-smoothing',
                '--lg-dome-curvature',
                '--lg-blur',
                '--lg-saturation',
                '--lg-brightness',
                '--lg-grain',
                '--lg-elasticity',
                '--lg-hover-glow',
                '--lg-surface-bg',
                '--lg-surface-border',
            ]);
            document.querySelectorAll('#panel-surface .ctrl[data-css]').forEach((ctrl) => {
                if (ctrl.dataset.css) trackedVars.add(ctrl.dataset.css);
            });
            const vars = {};
            trackedVars.forEach((cssVar) => {
                const inlineVal = rootStyle.getPropertyValue(cssVar).trim();
                vars[cssVar] = inlineVal || computed.getPropertyValue(cssVar).trim();
            });
            return {
                presetKey: presetSelect ? presetSelect.value : 'default',
                activeCustomPresetKey,
                vars,
                featureFlags: captureFeatureFlags(),
            };
        }

        let presetTransitionSeq = 0;
        let presetTransitionOutTimer = null;
        let presetTransitionInTimer = null;

        function shouldAnimatePresetTransition() {
            if (LiquidGlass.isReducedMotionActive()) return false;
            const tabSurface = document.getElementById('tab-surface');
            if (!tabSurface || !tabSurface.classList.contains('active')) return false;
            if (tabSurface.classList.contains('is-preset-compare-mode')) return false;
            const glassRow = tabSurface.querySelector('.glass-row');
            return Boolean(glassRow);
        }

        function runPresetStageTransition(swapFn) {
            const seq = ++presetTransitionSeq;
            if (presetTransitionOutTimer !== null) {
                window.clearTimeout(presetTransitionOutTimer);
                presetTransitionOutTimer = null;
            }
            if (presetTransitionInTimer !== null) {
                window.clearTimeout(presetTransitionInTimer);
                presetTransitionInTimer = null;
            }

            const glassRow = document.querySelector('#tab-surface .glass-row');
            if (!shouldAnimatePresetTransition() || !glassRow) {
                if (glassRow) glassRow.classList.remove('is-preset-out', 'is-preset-in');
                swapFn();
                return;
            }

            glassRow.classList.remove('is-preset-in', 'is-preset-out');
            void glassRow.offsetWidth;
            glassRow.classList.add('is-preset-out');

            presetTransitionOutTimer = window.setTimeout(() => {
                presetTransitionOutTimer = null;
                if (seq !== presetTransitionSeq) return;
                swapFn();
                glassRow.classList.remove('is-preset-out');
                void glassRow.offsetWidth;
                glassRow.classList.add('is-preset-in');
                presetTransitionInTimer = window.setTimeout(() => {
                    presetTransitionInTimer = null;
                    if (seq !== presetTransitionSeq) return;
                    glassRow.classList.remove('is-preset-in');
                }, 360);
            }, 165);
        }

        function restorePresetRevertSnapshot(snapshot, { animate = true } = {}) {
            if (!snapshot) return;
            const applySnapshot = () => {
                Object.entries(snapshot.vars || {}).forEach(([cssVar, val]) => {
                    if (val === '' || val === undefined || val === null) {
                        document.documentElement.style.removeProperty(cssVar);
                    } else {
                        setVar(cssVar, String(val));
                    }
                    const ctrl = document.querySelector(`#panel-surface .ctrl[data-css="${cssVar}"]`);
                    if (ctrl) {
                        const num = parseFloat(val);
                        if (Number.isFinite(num)) {
                            syncCtrlUI(ctrl, num, false);
                        }
                    }
                });
                activeCustomPresetKey = snapshot.activeCustomPresetKey || null;
                if (presetSelect) presetSelect.value = snapshot.presetKey || 'default';
                if (snapshot.featureFlags) {
                    syncFeatureTogglesFromVars(snapshot.featureFlags);
                }
                updateActiveChipHighlight();
                LiquidGlass.refreshLive();
                syncPresetCompareActiveHighlights();
            };

            if (animate) {
                runPresetStageTransition(applySnapshot);
            } else {
                applySnapshot();
            }
        }

        function clearActiveDwell() {
            if (activeDwellRowEl) {
                activeDwellRowEl.classList.remove('is-dwelling');
                activeDwellRowEl = null;
            }
        }

        function startRowDwell(rowEl, dwellMs) {
            if (!rowEl || !presetPreviewState.isOpen) return;
            const key = rowEl.dataset.presetKey;
            const currentlyShown = presetPreviewState.previewedKey ?? presetPreviewState.baselineKey;
            if (key === currentlyShown) {
                clearActiveDwell();
                return;
            }
            if (activeDwellRowEl === rowEl && rowEl.classList.contains('is-dwelling')) {
                return;
            }
            clearActiveDwell();
            rowEl.style.setProperty('--preset-dwell-ms', `${dwellMs}ms`);
            // Force animation restart cleanly if user quickly re-enters a row
            const fill = rowEl.querySelector('.preset-picker-fill');
            if (fill) {
                fill.style.animation = 'none';
                void fill.offsetWidth;
                fill.style.animation = '';
            }
            rowEl.classList.add('is-dwelling');
            activeDwellRowEl = rowEl;
        }

        function syncPresetPickerTriggerAndBadges() {
            if (!presetPickerTrigger) return;
            const builtInCount = Object.keys(OPTICAL_PRESETS).length;
            const savedCount = Object.keys(customPresets).length;
            if (presetPickerCountEl) {
                presetPickerCountEl.textContent = savedCount > 0
                    ? `${builtInCount} + ${savedCount} saved`
                    : `${builtInCount} built-in`;
            }

            const isLivePreview = Boolean(
                presetPreviewState.isOpen &&
                presetPreviewState.previewedKey &&
                presetPreviewState.previewedKey !== presetPreviewState.baselineKey
            );
            const displayKey = isLivePreview
                ? presetPreviewState.previewedKey
                : (presetSelect?.value || 'default');
            const meta = resolvePresetMeta(displayKey);

            if (presetPickerTriggerLabel) presetPickerTriggerLabel.textContent = meta.label;
            if (presetPickerTriggerSwatch) presetPickerTriggerSwatch.style.setProperty('--preset-swatch', meta.swatch);
            if (presetPickerLivePill) presetPickerLivePill.hidden = !isLivePreview;

            if (!presetPickerListEl) return;
            const committedKey = presetPreviewState.isOpen
                ? (presetPreviewState.baselineKey ?? (presetSelect?.value || 'default'))
                : (presetSelect?.value || 'default');

            presetPickerListEl.querySelectorAll('.preset-picker-option').forEach((row) => {
                const k = row.dataset.presetKey;
                const isSelected = k === committedKey;
                const isPreviewing = isLivePreview && k === presetPreviewState.previewedKey;
                row.classList.toggle('is-selected', isSelected);
                row.classList.toggle('is-previewing', isPreviewing);
                row.setAttribute('aria-selected', String(isSelected));
                const badge = row.querySelector('.preset-picker-opt-badge');
                if (badge) {
                    if (isPreviewing) {
                        badge.hidden = false;
                        badge.textContent = 'Live';
                        badge.classList.add('is-live');
                    } else if (isSelected) {
                        badge.hidden = false;
                        badge.textContent = 'Active';
                        badge.classList.remove('is-live');
                    } else {
                        badge.hidden = true;
                        badge.classList.remove('is-live');
                    }
                }
            });
        }

        function hotSwapPreset(key) {
            const result = applyPresetHotSwap(presetPreviewState, key);
            presetPreviewState = result.state;
            clearActiveDwell();
            if (!result.shouldApply) {
                syncPresetPickerTriggerAndBadges();
                return;
            }
            applyOpticalPreset(key, { isPreview: true });
            syncPresetPickerTriggerAndBadges();
        }

        function commitPresetFromPicker(key) {
            clearActiveDwell();
            const alreadyShown = presetPreviewState.previewedKey === key;
            const result = commitPresetPreview(presetPreviewState, key);
            presetPreviewState = result.state;
            presetRevertSnapshot = null;
            if (presetPickerEl) presetPickerEl.classList.remove('is-open');
            document.body.classList.remove('preset-picker-open');
            if (presetPickerMenu) presetPickerMenu.hidden = true;
            if (presetPickerTrigger) presetPickerTrigger.setAttribute('aria-expanded', 'false');
            focusedPresetOptionIdx = -1;
            if (alreadyShown) {
                // Ensure value/log reflect commitment without re-thrashing optical caches
                const meta = resolvePresetMeta(key);
                if (presetSelect) presetSelect.value = key;
                activeCustomPresetKey = key.startsWith('user:') ? key.slice(5) : null;
                updateActiveChipHighlight();
                log(`preset → ${meta.label}`, 'commit');
            } else {
                applyOpticalPreset(key, { isPreview: false });
            }
            syncPresetPickerTriggerAndBadges();
        }

        function closePresetPicker({ returnFocus = false } = {}) {
            if (!presetPreviewState.isOpen) return;
            clearActiveDwell();
            activeTouchPointerId = null;
            touchDownPos = null;
            touchPreviewActivated = false;
            const closed = closePresetPreview(presetPreviewState);
            presetPreviewState = closed.state;
            const snapshot = presetRevertSnapshot;
            presetRevertSnapshot = null;
            if (presetPickerEl) presetPickerEl.classList.remove('is-open');
            document.body.classList.remove('preset-picker-open');
            if (presetPickerMenu) presetPickerMenu.hidden = true;
            if (presetPickerTrigger) presetPickerTrigger.setAttribute('aria-expanded', 'false');
            focusedPresetOptionIdx = -1;
            if (closed.shouldRevert && snapshot) {
                const revertedMeta = resolvePresetMeta(snapshot.presetKey);
                restorePresetRevertSnapshot(snapshot);
                log(`preset reverted → ${revertedMeta.label}`, 'info');
            }
            syncPresetPickerTriggerAndBadges();
            if (returnFocus) presetPickerTrigger?.focus();
        }

        function updatePresetPickerHint() {
            if (!presetPickerHintEl) return;
            const isTouchLike =
                window.matchMedia('(hover: none)').matches ||
                window.matchMedia('(pointer: coarse)').matches ||
                window.innerWidth <= 960;
            presetPickerHintEl.textContent = isTouchLike
                ? 'Hold & slide or tap eye to preview · Tap to apply'
                : 'Rest on a preset to preview · Click to apply';
        }

        function openPresetPicker() {
            if (presetPreviewState.isOpen || !presetPickerMenu || !presetPickerTrigger) return;
            updatePresetPickerHint();
            renderPresetPickerList();
            presetRevertSnapshot = capturePresetRevertSnapshot();
            presetPreviewState = openPresetPreview(presetPreviewState, presetSelect?.value || 'default');
            presetPickerEl?.classList.add('is-open');
            document.body.classList.add('preset-picker-open');
            presetPickerMenu.hidden = false;
            presetPickerTrigger.setAttribute('aria-expanded', 'true');
            syncPresetPickerTriggerAndBadges();
            const activeRow = presetPickerListEl?.querySelector('.preset-picker-option.is-selected');
            activeRow?.scrollIntoView({ block: 'nearest' });
        }

        function renderPresetPickerList() {
            if (!presetPickerListEl) return;
            presetPickerListEl.innerHTML = '';

            const buildOptionRow = (presetKey, labelText, swatchBg) => {
                const row = document.createElement('div');
                row.className = 'preset-picker-option';
                row.setAttribute('role', 'option');
                row.setAttribute('aria-selected', 'false');
                row.tabIndex = -1;
                row.dataset.presetKey = presetKey;

                const fill = document.createElement('span');
                fill.className = 'preset-picker-fill';
                fill.setAttribute('aria-hidden', 'true');
                fill.addEventListener('animationend', (e) => {
                    if (e.animationName !== 'preset-dwell-sweep') return;
                    if (!row.classList.contains('is-dwelling')) return;
                    if (activeTouchPointerId !== null) {
                        touchPreviewActivated = true;
                        touchSuppressClick = true;
                    }
                    hotSwapPreset(presetKey);
                });

                const main = document.createElement('div');
                main.className = 'preset-picker-opt-main';

                const dot = document.createElement('span');
                dot.className = 'preset-picker-swatch';
                dot.setAttribute('aria-hidden', 'true');
                if (swatchBg) dot.style.setProperty('--preset-swatch', swatchBg);

                const name = document.createElement('span');
                name.className = 'preset-picker-opt-name';
                name.textContent = labelText;
                main.append(dot, name);

                const actions = document.createElement('div');
                actions.className = 'preset-picker-opt-actions';

                const badge = document.createElement('span');
                badge.className = 'preset-picker-opt-badge';
                badge.hidden = true;

                const eyeBtn = document.createElement('button');
                eyeBtn.type = 'button';
                eyeBtn.className = 'preset-picker-eye';
                eyeBtn.title = `Preview ${labelText}`;
                eyeBtn.setAttribute('aria-label', `Preview ${labelText} without closing`);
                eyeBtn.innerHTML = '<i class="fa-regular fa-eye" aria-hidden="true"></i>';
                eyeBtn.addEventListener('pointerdown', (e) => {
                    e.stopPropagation();
                });
                eyeBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    hotSwapPreset(presetKey);
                });

                actions.append(badge, eyeBtn);
                row.append(fill, main, actions);

                // Desktop hover dwell → growing dark fill → hot-swap
                row.addEventListener('pointerenter', (e) => {
                    if (e.pointerType === 'touch') return;
                    startRowDwell(row, PRESET_DWELL_MS_DESKTOP);
                });
                row.addEventListener('pointerleave', (e) => {
                    if (e.pointerType === 'touch') return;
                    if (activeDwellRowEl === row) clearActiveDwell();
                });

                // Touch press-and-hold preview (short tap still commits!)
                row.addEventListener('pointerdown', (e) => {
                    if (e.pointerType !== 'touch') return;
                    if (e.target.closest?.('.preset-picker-eye')) return;
                    activeTouchPointerId = e.pointerId;
                    touchDownPos = { x: e.clientX, y: e.clientY };
                    touchPreviewActivated = false;
                    touchSuppressClick = false;
                    startRowDwell(row, PRESET_DWELL_MS_TOUCH);
                });

                row.addEventListener('click', (e) => {
                    if (e.target.closest?.('.preset-picker-eye')) return;
                    if (touchSuppressClick) {
                        touchSuppressClick = false;
                        e.preventDefault();
                        return;
                    }
                    commitPresetFromPicker(presetKey);
                });

                return row;
            };

            // Group built-in presets by curated family
            const grouped = new Map();
            Object.entries(OPTICAL_PRESETS).forEach(([key, preset]) => {
                const g = preset.group || 'Built-in';
                if (!grouped.has(g)) grouped.set(g, []);
                grouped.get(g).push([key, preset]);
            });

            grouped.forEach((groupEntries, groupName) => {
                const heading = document.createElement('div');
                heading.className = 'preset-picker-group-label';
                heading.textContent = groupName;
                presetPickerListEl.appendChild(heading);

                groupEntries.forEach(([key, preset]) => {
                    presetPickerListEl.appendChild(buildOptionRow(key, preset.label, preset.swatch));
                });
            });

            const savedEntries = Object.entries(customPresets);
            if (savedEntries.length > 0) {
                const heading = document.createElement('div');
                heading.className = 'preset-picker-group-label';
                heading.textContent = 'Saved Presets';
                presetPickerListEl.appendChild(heading);

                savedEntries.forEach(([key, preset]) => {
                    const cat = normalizePresetCategory(preset.category);
                    const labelText = cat !== DEFAULT_PRESET_CATEGORY ? `${preset.label} · ${cat}` : preset.label;
                    const swatch = preset.surfaceBg || 'linear-gradient(135deg, #a5b4fc 0%, #6366f1 100%)';
                    presetPickerListEl.appendChild(buildOptionRow(`user:${key}`, labelText, swatch));
                });
            }

            syncPresetPickerTriggerAndBadges();
        }

        // Touch slide across rows during press-and-hold preview + cleanup
        presetPickerListEl?.addEventListener('pointermove', (e) => {
            if (e.pointerType !== 'touch' || activeTouchPointerId !== e.pointerId) return;
            const movedDist = touchDownPos
                ? Math.hypot(e.clientX - touchDownPos.x, e.clientY - touchDownPos.y)
                : 0;
            if (!touchPreviewActivated) {
                // Cancel dwell if user is clearly scrolling before preview kicks in
                if (movedDist > 12) clearActiveDwell();
                return;
            }
            e.preventDefault();
            const el = document.elementFromPoint(e.clientX, e.clientY);
            const row = el?.closest?.('.preset-picker-option');
            if (row && presetPickerListEl.contains(row)) {
                startRowDwell(row, PRESET_DWELL_MS_TOUCH);
            }
        });
        presetPickerListEl?.addEventListener('scroll', () => {
            if (activeTouchPointerId === null || !touchPreviewActivated) {
                clearActiveDwell();
            }
        }, { passive: true });
        ['pointerup', 'pointercancel'].forEach((evt) => {
            window.addEventListener(evt, (e) => {
                if (activeTouchPointerId !== null && e.pointerId === activeTouchPointerId) {
                    clearActiveDwell();
                    activeTouchPointerId = null;
                    touchDownPos = null;
                    if (touchPreviewActivated) {
                        window.setTimeout(() => { touchSuppressClick = false; }, 220);
                    }
                    touchPreviewActivated = false;
                }
            });
        });

        presetPickerTrigger?.addEventListener('click', (e) => {
            e.stopPropagation();
            if (presetPreviewState.isOpen) {
                closePresetPicker();
            } else {
                openPresetPicker();
            }
        });
        presetPickerCloseBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            closePresetPicker({ returnFocus: true });
        });
        document.addEventListener('click', (e) => {
            if (!presetPreviewState.isOpen) return;
            if (!e.target.closest?.('#preset-picker')) {
                closePresetPicker();
            }
        });
        document.addEventListener('keydown', (e) => {
            if (!presetPreviewState.isOpen) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                closePresetPicker({ returnFocus: true });
                return;
            }
            const options = Array.from(presetPickerListEl?.querySelectorAll('.preset-picker-option') || []);
            if (options.length === 0) return;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                if (focusedPresetOptionIdx < 0) {
                    const currentIdx = options.findIndex((o) => o.classList.contains('is-selected'));
                    focusedPresetOptionIdx = currentIdx >= 0 ? currentIdx : 0;
                }
                const delta = e.key === 'ArrowDown' ? 1 : -1;
                focusedPresetOptionIdx = (focusedPresetOptionIdx + delta + options.length) % options.length;
                options.forEach((o, i) => o.classList.toggle('is-focused', i === focusedPresetOptionIdx));
                const target = options[focusedPresetOptionIdx];
                target.scrollIntoView({ block: 'nearest' });
                target.focus({ preventScroll: true });
                startRowDwell(target, PRESET_DWELL_MS_DESKTOP);
            } else if ((e.key === 'Enter' || e.key === ' ') && focusedPresetOptionIdx >= 0) {
                e.preventDefault();
                const target = options[focusedPresetOptionIdx];
                if (target?.dataset.presetKey) {
                    commitPresetFromPicker(target.dataset.presetKey);
                }
            }
        });

        function renderCustomPresetsUI() {
            renderPresetPickerList();
            if (typeof presetCompareState !== 'undefined' && presetCompareState.isOpen) {
                renderPresetCompareGrid();
            }
            if (!savedPresetsListEl) return;
            const entries = Object.entries(customPresets);
            const query = (presetSearchInput?.value || '').trim().toLowerCase();

            if (clearPresetSearchBtn) {
                clearPresetSearchBtn.classList.toggle('visible', query.length > 0);
            }

            savedPresetsListEl.innerHTML = '';
            if (presetCategoryBar) presetCategoryBar.innerHTML = '';
            if (presetTagBar) presetTagBar.innerHTML = '';

            const sortedCats = collectPresetCategoryCounts(entries);
            const catCountMap = new Map(sortedCats);
            if (activePresetCategoryFilter !== 'All' && !catCountMap.has(activePresetCategoryFilter)) {
                activePresetCategoryFilter = 'All';
            }

            const sortedTags = collectPresetTagCounts(entries);
            const tagCountMap = new Map(sortedTags);
            if (activePresetTagFilter !== 'All' && !tagCountMap.has(activePresetTagFilter)) {
                activePresetTagFilter = 'All';
            }

            const hasActiveFilter =
                activePresetCategoryFilter !== 'All' ||
                activePresetTagFilter !== 'All' ||
                query.length > 0;
            if (presetFilterMeta) presetFilterMeta.hidden = entries.length === 0;
            if (resetPresetFiltersBtn) resetPresetFiltersBtn.hidden = !hasActiveFilter;

            if (presetCategoryBar && entries.length > 0) {
                const tabs = [['All', entries.length], ...sortedCats];
                tabs.forEach(([catName, count]) => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = `preset-cat-btn${activePresetCategoryFilter === catName ? ' active' : ''}`;
                    btn.setAttribute('aria-pressed', String(activePresetCategoryFilter === catName));
                    const nameSpan = document.createElement('span');
                    nameSpan.textContent = catName;
                    const countSpan = document.createElement('span');
                    countSpan.className = 'preset-cat-count';
                    countSpan.textContent = String(count);
                    btn.append(nameSpan, countSpan);
                    btn.addEventListener('click', () => {
                        activePresetCategoryFilter = catName;
                        renderCustomPresetsUI();
                    });
                    presetCategoryBar.appendChild(btn);
                });
            }

            if (presetTagBar && sortedTags.length > 0) {
                const tagTabs = [['All', entries.length], ...sortedTags];
                tagTabs.forEach(([tagName, count]) => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = `preset-tag-btn${activePresetTagFilter === tagName ? ' active' : ''}`;
                    btn.setAttribute('aria-pressed', String(activePresetTagFilter === tagName));
                    const nameSpan = document.createElement('span');
                    nameSpan.textContent = tagName === 'All' ? 'All tags' : `#${tagName}`;
                    const countSpan = document.createElement('span');
                    countSpan.className = 'preset-cat-count';
                    countSpan.textContent = String(count);
                    btn.append(nameSpan, countSpan);
                    btn.addEventListener('click', () => {
                        activePresetTagFilter = tagName;
                        renderCustomPresetsUI();
                    });
                    presetTagBar.appendChild(btn);
                });
            }

            const filtered = filterCustomPresetEntries(entries, {
                query,
                category: activePresetCategoryFilter,
                tags: activePresetTagFilter === 'All' ? [] : [activePresetTagFilter],
            });

            if (entries.length > 0 && filtered.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'saved-presets-empty';
                empty.textContent = 'No saved presets match the current category, tag, or search filter.';
                savedPresetsListEl.appendChild(empty);
                return;
            }

            // Group filtered entries into collapsible style folders
            const groups = new Map();
            filtered.forEach(([key, preset]) => {
                const cat = normalizePresetCategory(preset.category);
                if (!groups.has(cat)) groups.set(cat, []);
                groups.get(cat).push([key, preset]);
            });

            Array.from(groups.entries())
                .sort(([a], [b]) => a.localeCompare(b))
                .forEach(([cat, groupEntries]) => {
                    const folder = document.createElement('div');
                    const isCollapsed = !query && activePresetTagFilter === 'All' && collapsedPresetFolders.has(cat);
                    folder.className = `preset-folder-group${isCollapsed ? ' collapsed' : ''}`;

                    const head = document.createElement('button');
                    head.type = 'button';
                    head.className = 'preset-folder-head';
                    head.setAttribute('aria-expanded', String(!isCollapsed));
                    head.innerHTML = `<span class="preset-folder-title"><i class="fa-regular fa-folder" aria-hidden="true"></i><span></span></span><span class="preset-cat-count">${groupEntries.length} <span class="preset-folder-chevron">▾</span></span>`;
                    head.querySelector('.preset-folder-title span').textContent = cat;
                    head.addEventListener('click', () => {
                        if (collapsedPresetFolders.has(cat)) collapsedPresetFolders.delete(cat);
                        else collapsedPresetFolders.add(cat);
                        folder.classList.toggle('collapsed');
                        head.setAttribute('aria-expanded', String(!folder.classList.contains('collapsed')));
                    });

                    const chipsWrap = document.createElement('div');
                    chipsWrap.className = 'preset-folder-chips';
                    groupEntries.forEach(([key, preset]) => {
                        chipsWrap.appendChild(createSavedPresetChip(key, preset));
                    });

                    folder.append(head, chipsWrap);
                    savedPresetsListEl.appendChild(folder);
                });
        }

        function updateActiveChipHighlight() {
            syncPresetPickerTriggerAndBadges();
            if (!savedPresetsListEl) return;
            Array.from(savedPresetsListEl.querySelectorAll('.saved-preset-chip')).forEach((chip) => {
                const k = chip.dataset.key;
                chip.classList.toggle(
                    'active',
                    Boolean(k && activeCustomPresetKey === k && presetSelect.value === `user:${k}`)
                );
            });
        }

        function captureFeatureFlags() {
            return {
                refraction: refractionEnabled,
                aberration: aberrationEnabled,
                specular: specularEnabled,
                geometryLens: geometryLensEnabled,
                blur: blurEnabled,
                colorGrade: colorGradeEnabled,
                grain: grainEnabled,
                tilt: tiltEnabled,
                elasticity: elasticityEnabled,
                hoverGlow: hoverGlowEnabled,
                orb: orbEnabled,
                ripple: rippleEnabled,
                shatter: shatterEnabled,
                glowPulse: glowPulseEnabled,
            };
        }

        function captureCurrentOpticalPreset(label, category, tags) {
            const vars = {};
            PRESET_OPTICAL_VARS.forEach((cssVar) => {
                if (cssVar === '--lg-dome-curvature') {
                    const inlineDome = document.documentElement.style.getPropertyValue('--lg-dome-curvature').trim();
                    const ctrlVal = document.querySelector('#panel-surface .ctrl[data-css="--lg-dome-curvature"] input[type=range]')?.value;
                    vars[cssVar] = inlineDome || ctrlVal || '2.5';
                } else {
                    vars[cssVar] = getVar(cssVar);
                }
            });
            const surfaceBg = getComputedStyle(document.documentElement).getPropertyValue('--lg-surface-bg').trim() || 'rgba(255, 255, 255, 0.03)';
            const surfaceBorder = getComputedStyle(document.documentElement).getPropertyValue('--lg-surface-border').trim() || 'rgba(255, 255, 255, 0.15)';
            return {
                label,
                category: normalizePresetCategory(category),
                tags: parsePresetTags(tags),
                vars,
                featureFlags: captureFeatureFlags(),
                surfaceBg,
                surfaceBorder,
                savedAt: Date.now(),
            };
        }

        function saveCustomPreset() {
            const rawName = (presetNameInput?.value || '').trim();
            if (!rawName) {
                presetNameInput?.focus();
                showToast('Enter a preset name first');
                return;
            }
            const category = normalizePresetCategory(presetCategoryInput?.value || '');
            const tags = parsePresetTags(presetTagsInput?.value || '');
            const key = rawName.toLowerCase().replace(/\s+/g, '-');
            const isOverwrite = Object.prototype.hasOwnProperty.call(customPresets, key);
            customPresets[key] = captureCurrentOpticalPreset(rawName, category, tags);
            if (!persistCustomPresetsToStorage(customPresets)) {
                showToast('Could not save preset to storage');
                return;
            }
            collapsedPresetFolders.delete(category);
            activeCustomPresetKey = key;
            renderCustomPresetsUI();
            presetSelect.value = `user:${key}`;
            updateActiveChipHighlight();
            if (presetNameInput) presetNameInput.value = '';
            showToast({
                tone: 'success',
                title: isOverwrite ? `Updated "${rawName}"` : `Saved "${rawName}"`,
                badge: tags.length ? `${category} · ${tags.length} tags` : category,
                detail: tags.length ? `Tags: ${tags.map(t => `#${t}`).join(' ')}` : `Stored in ${category} folder`,
            });
            log(`${isOverwrite ? 'updated' : 'saved'} preset → ${rawName} [${category}]`, 'commit');
        }

        function duplicateCustomPreset(key) {
            const existing = customPresets[key];
            if (!existing) return;
            const baseLabel = `${existing.label} Copy`.slice(0, 32);
            let candidateLabel = baseLabel;
            let n = 2;
            let candidateKey = candidateLabel.toLowerCase().replace(/\s+/g, '-');
            while (Object.prototype.hasOwnProperty.call(customPresets, candidateKey)) {
                candidateLabel = `${existing.label} ${n}`.slice(0, 32);
                candidateKey = candidateLabel.toLowerCase().replace(/\s+/g, '-');
                n++;
            }
            customPresets[candidateKey] = {
                ...existing,
                label: candidateLabel,
                vars: { ...(existing.vars || {}) },
                tags: Array.isArray(existing.tags) ? [...existing.tags] : [],
                featureFlags: existing.featureFlags ? { ...existing.featureFlags } : undefined,
                savedAt: Date.now(),
            };
            persistCustomPresetsToStorage(customPresets);
            activeCustomPresetKey = candidateKey;
            renderCustomPresetsUI();
            presetSelect.value = `user:${candidateKey}`;
            updateActiveChipHighlight();
            showToast({
                tone: 'success',
                title: `Duplicated "${candidateLabel}"`,
                badge: normalizePresetCategory(existing.category),
                detail: 'Created an editable copy in the same folder.',
            });
            log(`duplicated preset → ${candidateLabel}`, 'commit');
        }

        function deleteCustomPreset(key) {
            const existing = customPresets[key];
            if (!existing) return;
            delete customPresets[key];
            persistCustomPresetsToStorage(customPresets);
            if (activeCustomPresetKey === key) {
                activeCustomPresetKey = null;
                if (presetSelect.value === `user:${key}`) {
                    presetSelect.value = 'custom';
                }
            }
            renderCustomPresetsUI();
            showToast(`Deleted "${existing.label}"`);
            log(`deleted preset → ${existing.label}`, 'warn');
        }

        function exportCustomPresetsJson() {
            const count = Object.keys(customPresets).length;
            if (count === 0) {
                showToast({
                    tone: 'warn',
                    title: 'No Presets to Export',
                    badge: '0 saved',
                    detail: 'Save at least one custom optical preset first.',
                });
                return;
            }
            const payload = {
                schema: 'liquidglass-optical-presets-v1',
                exportedAt: new Date().toISOString(),
                presets: customPresets,
            };
            const filename = 'liquidglass-optical-presets.json';
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showToast({
                tone: 'success',
                title: 'Optical Presets Exported',
                badge: `${count} ${count === 1 ? 'preset' : 'presets'}`,
                detail: `Saved ${count} custom ${count === 1 ? 'preset' : 'presets'} to ${filename}`,
                duration: 3800,
            });
            log(`exported ${count} custom preset${count === 1 ? '' : 's'}`, 'commit');
        }

        function normalizeImportedPresetEntry(rawKey, entry) {
            if (!entry || typeof entry !== 'object' || typeof entry.label !== 'string') return null;
            const label = entry.label.trim().slice(0, 32);
            if (!label || !entry.vars || typeof entry.vars !== 'object' || Array.isArray(entry.vars)) return null;

            const cleanVars = {};
            PRESET_OPTICAL_VARS.forEach((cssVar) => {
                const rawVal = entry.vars[cssVar];
                if (rawVal !== undefined && rawVal !== null && rawVal !== '') {
                    const num = Number(rawVal);
                    if (Number.isFinite(num)) {
                        cleanVars[cssVar] = String(num);
                    }
                }
            });
            if (Object.keys(cleanVars).length === 0) return null;

            const key = (typeof rawKey === 'string' && rawKey.trim()
                ? rawKey.trim()
                : label
            ).toLowerCase().replace(/\s+/g, '-');

            return {
                key,
                preset: {
                    label,
                    category: normalizePresetCategory(entry.category),
                    tags: parsePresetTags(entry.tags),
                    vars: cleanVars,
                    featureFlags: (entry.featureFlags && typeof entry.featureFlags === 'object') ? entry.featureFlags : undefined,
                    surfaceBg: typeof entry.surfaceBg === 'string' ? entry.surfaceBg : 'rgba(255, 255, 255, 0.03)',
                    surfaceBorder: typeof entry.surfaceBorder === 'string' ? entry.surfaceBorder : 'rgba(255, 255, 255, 0.15)',
                    savedAt: typeof entry.savedAt === 'number' ? entry.savedAt : Date.now(),
                },
            };
        }

        async function importCustomPresetsJson(file) {
            if (!file) return;
            try {
                const text = await file.text();
                const parsed = JSON.parse(text);
                const source = (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.presets && typeof parsed.presets === 'object')
                    ? parsed.presets
                    : parsed;

                let parsedCount = 0;
                let addedCount = 0;
                let updatedCount = 0;
                let skippedCount = 0;
                const pairs = Array.isArray(source)
                    ? source.map((item) => [item?.label || '', item])
                    : (source && typeof source === 'object' ? Object.entries(source) : []);

                let firstImportedKey = null;
                pairs.forEach(([k, v]) => {
                    const normalized = normalizeImportedPresetEntry(k, v);
                    if (normalized) {
                        const existed = Object.prototype.hasOwnProperty.call(customPresets, normalized.key);
                        customPresets[normalized.key] = normalized.preset;
                        if (!firstImportedKey) firstImportedKey = normalized.key;
                        parsedCount++;
                        if (existed) updatedCount++;
                        else addedCount++;
                    } else {
                        skippedCount++;
                    }
                });

                if (parsedCount === 0) {
                    showToast({
                        tone: 'warn',
                        title: 'No Presets Imported',
                        badge: '0 parsed',
                        detail: skippedCount > 0
                            ? `${skippedCount} invalid ${skippedCount === 1 ? 'entry' : 'entries'} skipped in ${file.name}`
                            : `No valid custom optical presets found in ${file.name}`,
                        duration: 4000,
                    });
                    return;
                }

                persistCustomPresetsToStorage(customPresets);
                if (presetSearchInput) presetSearchInput.value = '';
                renderCustomPresetsUI();
                if (parsedCount === 1 && firstImportedKey) {
                    applyOpticalPreset(`user:${firstImportedKey}`);
                }

                const summaryParts = [];
                if (addedCount > 0) summaryParts.push(`${addedCount} added`);
                if (updatedCount > 0) summaryParts.push(`${updatedCount} updated`);
                if (skippedCount > 0) summaryParts.push(`${skippedCount} skipped`);

                showToast({
                    tone: 'success',
                    title: 'Optical Presets Imported',
                    badge: `${parsedCount} parsed`,
                    detail: `${parsedCount} custom ${parsedCount === 1 ? 'preset' : 'presets'} parsed (${summaryParts.join(', ')}) • ${file.name}`,
                    duration: 4200,
                });
                log(`imported ${parsedCount} custom preset${parsedCount === 1 ? '' : 's'} (${summaryParts.join(', ')})`, 'commit');
            } catch {
                showToast({
                    tone: 'error',
                    title: 'Preset Import Failed',
                    badge: 'Invalid JSON',
                    detail: `Could not parse "${file.name}" as a valid JSON preset file.`,
                    duration: 4000,
                });
            }
        }

        function setToggleControlState(toggleId, subpanelId, enabled) {
            const toggleEl = document.getElementById(toggleId);
            if (toggleEl) {
                toggleEl.classList.toggle('on', enabled);
                toggleEl.setAttribute('aria-checked', String(enabled));
            }
            if (subpanelId) {
                document.getElementById(subpanelId)?.classList.toggle('is-disabled', !enabled);
            }
        }

        function setCtrlSliderAndVar(cssVar, value, bump = false) {
            const ctrl = document.querySelector(`#panel-surface .ctrl[data-css="${cssVar}"]`);
            if (ctrl) syncCtrlUI(ctrl, value, bump);
            setVar(cssVar, String(value));
        }

        function readCtrlValue(cssVar, fallback) {
            const input = document.querySelector(`#panel-surface .ctrl[data-css="${cssVar}"] input[type=range]`);
            const v = input ? parseFloat(input.value) : NaN;
            return Number.isFinite(v) ? v : fallback;
        }

        function setFeatureEnabled(feature, enabled, { autoBumpZero = true, refresh = true } = {}) {
            switch (feature) {
                case 'refraction': {
                    refractionEnabled = enabled;
                    setToggleControlState('toggle-refraction', 'refraction-options', enabled);
                    if (enabled) {
                        let ri = readCtrlValue('--lg-refractive-index', 1.9);
                        let rs = readCtrlValue('--lg-refraction-scale', 1.6);
                        if (autoBumpZero && ri <= 1.02) {
                            ri = 1.65;
                            setCtrlSliderAndVar('--lg-refractive-index', ri, true);
                        } else {
                            setVar('--lg-refractive-index', String(ri));
                        }
                        if (autoBumpZero && rs <= 0.12) {
                            rs = 1.3;
                            setCtrlSliderAndVar('--lg-refraction-scale', rs, true);
                        } else {
                            setVar('--lg-refraction-scale', String(rs));
                        }
                    } else {
                        setVar('--lg-refractive-index', '1');
                        setVar('--lg-refraction-scale', '0');
                    }
                    break;
                }
                case 'aberration': {
                    aberrationEnabled = enabled;
                    setToggleControlState('toggle-aberration', 'aberration-options', enabled);
                    if (enabled) {
                        let v = readCtrlValue('--lg-aberration', 0.8);
                        if (autoBumpZero && v <= 0.01) {
                            v = 0.8;
                            setCtrlSliderAndVar('--lg-aberration', v, true);
                        } else {
                            setVar('--lg-aberration', String(v));
                        }
                    } else {
                        setVar('--lg-aberration', '0');
                    }
                    break;
                }
                case 'specular': {
                    specularEnabled = enabled;
                    setToggleControlState('toggle-specular', 'specular-options', enabled);
                    if (enabled) {
                        let v = readCtrlValue('--lg-specular-alpha', 0.75);
                        if (autoBumpZero && v <= 0.01) {
                            v = 0.75;
                            setCtrlSliderAndVar('--lg-specular-alpha', v, true);
                        } else {
                            setVar('--lg-specular-alpha', String(v));
                        }
                    } else {
                        setVar('--lg-specular-alpha', '0');
                    }
                    break;
                }
                case 'geometryLens': {
                    geometryLensEnabled = enabled;
                    setToggleControlState('toggle-geometry-lens', 'geometry-lens-options', enabled);
                    if (enabled) {
                        setVar('--lg-dome-curvature', String(readCtrlValue('--lg-dome-curvature', 2.5)));
                        setVar('--lg-corner-smoothing', String(readCtrlValue('--lg-corner-smoothing', 2.8)));
                    } else {
                        document.documentElement.style.removeProperty('--lg-dome-curvature');
                        setVar('--lg-corner-smoothing', '2');
                    }
                    break;
                }
                case 'blur': {
                    blurEnabled = enabled;
                    setToggleControlState('toggle-blur', 'blur-options', enabled);
                    if (enabled) {
                        let v = readCtrlValue('--lg-blur', 0);
                        if (autoBumpZero && v <= 0.1) {
                            v = 10;
                            setCtrlSliderAndVar('--lg-blur', v, true);
                        } else {
                            setVar('--lg-blur', String(v));
                        }
                    } else {
                        setVar('--lg-blur', '0');
                    }
                    break;
                }
                case 'colorGrade': {
                    colorGradeEnabled = enabled;
                    setToggleControlState('toggle-color-grade', 'color-grade-options', enabled);
                    if (enabled) {
                        setVar('--lg-saturation', String(readCtrlValue('--lg-saturation', 2.0)));
                        setVar('--lg-brightness', String(readCtrlValue('--lg-brightness', 1.0)));
                    } else {
                        setVar('--lg-saturation', '1');
                        setVar('--lg-brightness', '1');
                    }
                    break;
                }
                case 'grain': {
                    grainEnabled = enabled;
                    setToggleControlState('toggle-grain', 'grain-options', enabled);
                    if (enabled) {
                        let v = readCtrlValue('--lg-grain', 0);
                        if (autoBumpZero && v <= 0.01) {
                            v = 0.45;
                            setCtrlSliderAndVar('--lg-grain', v, true);
                        } else {
                            setVar('--lg-grain', String(v));
                        }
                    } else {
                        setVar('--lg-grain', '0');
                    }
                    break;
                }
                case 'tilt': {
                    tiltEnabled = enabled;
                    setToggleControlState('toggle-tilt', 'tilt-options', enabled);
                    if (enabled) {
                        let t = readCtrlValue('--lg-max-tilt', 8);
                        let p = readCtrlValue('--lg-magnetic-pull', 5);
                        if (autoBumpZero && t <= 0.1 && p <= 0.1) {
                            t = 8;
                            p = 5;
                            setCtrlSliderAndVar('--lg-max-tilt', t, true);
                            setCtrlSliderAndVar('--lg-magnetic-pull', p, true);
                        } else {
                            setVar('--lg-max-tilt', String(t));
                            setVar('--lg-magnetic-pull', String(p));
                        }
                    } else {
                        setVar('--lg-max-tilt', '0');
                        setVar('--lg-magnetic-pull', '0');
                    }
                    break;
                }
                case 'elasticity': {
                    elasticityEnabled = enabled;
                    setToggleControlState('toggle-elasticity', 'elasticity-options', enabled);
                    if (enabled) {
                        let v = readCtrlValue('--lg-elasticity', 1);
                        if (autoBumpZero && v <= 0.01) {
                            v = 1;
                            setCtrlSliderAndVar('--lg-elasticity', v, true);
                        } else {
                            setVar('--lg-elasticity', String(v));
                        }
                    } else {
                        setVar('--lg-elasticity', '0');
                    }
                    break;
                }
                case 'hoverGlow': {
                    hoverGlowEnabled = enabled;
                    setToggleControlState('toggle-hover-glow', 'hover-glow-options', enabled);
                    if (enabled) {
                        let v = readCtrlValue('--lg-hover-glow', 1);
                        if (autoBumpZero && v <= 0.01) {
                            v = 1;
                            setCtrlSliderAndVar('--lg-hover-glow', v, true);
                        } else {
                            setVar('--lg-hover-glow', String(v));
                        }
                    } else {
                        setVar('--lg-hover-glow', '0');
                    }
                    break;
                }
                case 'orb': {
                    const prev = orbEnabled;
                    orbEnabled = enabled;
                    setToggleControlState('toggle-orb', null, enabled);
                    if (refresh && prev !== enabled) {
                        LiquidGlass.setOrbEnabled(enabled);
                        return;
                    }
                    break;
                }
                case 'ripple': {
                    rippleEnabled = enabled;
                    setToggleControlState('toggle-ripple', 'ripple-options', enabled);
                    return;
                }
                case 'shatter': {
                    shatterEnabled = enabled;
                    setToggleControlState('toggle-shatter', 'shatter-options', enabled);
                    return;
                }
                case 'glowPulse': {
                    glowPulseEnabled = enabled;
                    setToggleControlState('toggle-glow-pulse', 'glow-pulse-options', enabled);
                    if (refresh) syncGlowPulse(glowPulseEnabled);
                    return;
                }
            }
            if (refresh) LiquidGlass.refreshLive();
        }

        function syncFeatureTogglesFromVars(explicitFlags) {
            const flags = explicitFlags || {
                refraction: parseFloat(getVar('--lg-refraction-scale')) > 0.01,
                aberration: parseFloat(getVar('--lg-aberration')) > 0.01,
                specular: parseFloat(getVar('--lg-specular-alpha')) > 0.01,
                geometryLens: true,
                blur: parseFloat(getVar('--lg-blur')) > 0.05,
                colorGrade: true,
                grain: parseFloat(getVar('--lg-grain') || '0') > 0.01,
                tilt: tiltEnabled,
                elasticity: parseFloat(getVar('--lg-elasticity') || '1') > 0.01,
                hoverGlow: parseFloat(getVar('--lg-hover-glow') || '1') > 0.01,
            };

            setFeatureEnabled('refraction', flags.refraction ?? true, { autoBumpZero: false, refresh: false });
            setFeatureEnabled('aberration', flags.aberration ?? false, { autoBumpZero: false, refresh: false });
            setFeatureEnabled('specular', flags.specular ?? true, { autoBumpZero: false, refresh: false });
            setFeatureEnabled('geometryLens', flags.geometryLens ?? true, { autoBumpZero: false, refresh: false });
            setFeatureEnabled('blur', flags.blur ?? false, { autoBumpZero: false, refresh: false });
            setFeatureEnabled('colorGrade', flags.colorGrade ?? true, { autoBumpZero: false, refresh: false });
            setFeatureEnabled('grain', flags.grain ?? false, { autoBumpZero: false, refresh: false });
            setFeatureEnabled('tilt', flags.tilt ?? true, { autoBumpZero: false, refresh: false });
            setFeatureEnabled('elasticity', flags.elasticity ?? true, { autoBumpZero: false, refresh: false });
            setFeatureEnabled('hoverGlow', flags.hoverGlow ?? true, { autoBumpZero: false, refresh: false });
            if (typeof flags.orb === 'boolean') setFeatureEnabled('orb', flags.orb, { refresh: false });
            if (typeof flags.ripple === 'boolean') setFeatureEnabled('ripple', flags.ripple, { refresh: false });
            if (typeof flags.shatter === 'boolean') setFeatureEnabled('shatter', flags.shatter, { refresh: false });
            if (typeof flags.glowPulse === 'boolean') setFeatureEnabled('glowPulse', flags.glowPulse, { refresh: false });
        }

        function syncIntensityModeButtons(percent) {
            const buttons = document.querySelectorAll('#intensity-mode-group .seg-btn');
            buttons.forEach((btn) => btn.classList.remove('active'));
            let matched = null;
            if (percent <= 8) matched = 'normal';
            else if (percent <= 58) matched = 'vivid';
            else if (percent <= 90) matched = 'intense';
            else matched = 'extreme';
            document.querySelector(`#intensity-mode-group .seg-btn[data-intensity-mode="${matched}"]`)?.classList.add('active');
        }

        function applyMasterIntensity(percent, { bump = true, forceAllEffects = false } = {}) {
            const prevOrb = orbEnabled;
            const profile = computeIntensityProfile(percent);
            const masterCtrl = document.getElementById('master-intensity-ctrl');
            if (masterCtrl) syncCtrlUI(masterCtrl, percent, bump);
            syncIntensityModeButtons(percent);

            Object.entries(profile.vars).forEach(([cssVar, val]) => {
                setCtrlSliderAndVar(cssVar, parseFloat(val), false);
            });

            if (forceAllEffects) {
                glowPulseOpts.intensity = 1.45;
                glowPulseOpts.period = 3.0;
                syncCtrlUI(document.getElementById('glow-pulse-intensity-ctrl'), glowPulseOpts.intensity, false);
                syncCtrlUI(document.getElementById('glow-pulse-period-ctrl'), glowPulseOpts.period, false);
                syncFeatureTogglesFromVars({
                    refraction: true,
                    aberration: true,
                    specular: true,
                    geometryLens: true,
                    blur: true,
                    colorGrade: true,
                    grain: true,
                    tilt: true,
                    elasticity: true,
                    hoverGlow: true,
                    orb: true,
                    ripple: true,
                    shatter: true,
                    glowPulse: true,
                });
            } else {
                glowPulseOpts.intensity = profile.glowPulseIntensity;
                syncCtrlUI(document.getElementById('glow-pulse-intensity-ctrl'), glowPulseOpts.intensity, false);
                syncFeatureTogglesFromVars(profile.featureFlags);
            }

            presetSelect.value = 'custom';
            activeCustomPresetKey = null;
            updateActiveChipHighlight();
            if (orbEnabled !== prevOrb) {
                LiquidGlass.setOrbEnabled(orbEnabled);
            }
            syncGlowPulse(glowPulseEnabled);
            LiquidGlass.refreshLive();
        }

        function applyOpticalPreset(key, { isPreview = false, skipTransition = false } = {}) {
            const isCustom = typeof key === 'string' && key.startsWith('user:');
            const customKey = isCustom ? key.slice(5) : null;
            const preset = isCustom ? customPresets[customKey] : OPTICAL_PRESETS[key];
            if (!preset) return;

            const commitOpticalValues = () => {
                if (!isCustom || preset.vars?.['--lg-dome-curvature'] === undefined) {
                    document.documentElement.style.removeProperty('--lg-dome-curvature');
                    const domeCtrl = document.querySelector('#panel-surface .ctrl[data-css="--lg-dome-curvature"]');
                    if (domeCtrl) syncCtrlUI(domeCtrl, 2.5, false);
                }
                if (preset.vars?.['--lg-grain'] === undefined) {
                    setCtrlSliderAndVar('--lg-grain', 0, false);
                }
                if (preset.vars?.['--lg-elasticity'] === undefined) {
                    setCtrlSliderAndVar('--lg-elasticity', 1, false);
                }
                if (preset.vars?.['--lg-hover-glow'] === undefined) {
                    setCtrlSliderAndVar('--lg-hover-glow', 1, false);
                }

                Object.entries(preset.vars || {}).forEach(([cssVar, val]) => {
                    setVar(cssVar, String(val));
                    const ctrl = document.querySelector(`#panel-surface .ctrl[data-css="${cssVar}"]`);
                    if (ctrl) {
                        syncCtrlUI(ctrl, parseFloat(val), true);
                    }
                });

                if (preset.surfaceBg) setVar('--lg-surface-bg', preset.surfaceBg);
                if (preset.surfaceBorder) setVar('--lg-surface-border', preset.surfaceBorder);
                if (!isPreview) {
                    activeCustomPresetKey = isCustom ? customKey : null;
                    presetSelect.value = key;
                }
                syncFeatureTogglesFromVars(isCustom ? preset.featureFlags : undefined);
                updateActiveChipHighlight();
                if (isCustom && preset.featureFlags) {
                    initSurfaces();
                } else {
                    LiquidGlass.refreshLive();
                }
                syncPresetCompareActiveHighlights();
                log(`${isPreview ? 'preview' : 'preset'} → ${preset.label}`, isPreview ? 'info' : 'commit');
                if (!isPreview && !isApplyingHistory && typeof commitHistoryPush === 'function') {
                    commitHistoryPush();
                }
            };

            if (skipTransition) {
                commitOpticalValues();
            } else {
                runPresetStageTransition(commitOpticalValues);
            }
        }

        // ── Multi-Preset Live Comparison Controller ──────────────
        const presetComparePanelEl = document.getElementById('preset-compare-panel');
        const presetCompareGridEl = document.getElementById('preset-compare-grid');
        const presetCompareCountEl = document.getElementById('preset-compare-count');
        const presetCompareToggleBtn = document.getElementById('btn-compare-presets');
        const inspectorCompareToggleBtn = document.getElementById('btn-inspector-compare-presets');
        const presetCompareAddBtn = document.getElementById('btn-pc-add');
        const presetCompareDoneBtn = document.getElementById('btn-pc-done');
        const presetCompareShapeBtns = Array.from(document.querySelectorAll('.pc-shape-btn'));
        const surfaceTabEl = document.getElementById('tab-surface');

        let presetCompareState = createPresetCompareState(
            buildDefaultCompareKeys('default', Object.keys(OPTICAL_PRESETS)),
            Object.keys(OPTICAL_PRESETS),
            'card'
        );
        let mountedCompareLensEls = [];
        let compareLensTimers = new WeakMap();

        function getAvailablePresetKeys() {
            const builtInKeys = Object.keys(OPTICAL_PRESETS);
            const savedKeys = Object.keys(customPresets).map((k) => `user:${k}`);
            return [...builtInKeys, ...savedKeys];
        }

        function resolvePresetDefinition(key) {
            if (typeof key === 'string' && key.startsWith('user:')) {
                const customKey = key.slice(5);
                return customPresets[customKey] || null;
            }
            return OPTICAL_PRESETS[key] || OPTICAL_PRESETS.default;
        }

        function destroyMountedCompareLenses() {
            mountedCompareLensEls.forEach((el) => {
                try {
                    LiquidGlass.destroy(el);
                } catch (_) {
                    // ignore if already removed
                }
            });
            mountedCompareLensEls = [];
        }

        function applyPresetToCompareLensEl(lensEl, presetKey, shape) {
            const preset = resolvePresetDefinition(presetKey) || OPTICAL_PRESETS.default;
            const cssVars = buildPresetCssVarsMap(preset);
            Object.entries(cssVars).forEach(([cssVar, val]) => {
                lensEl.style.setProperty(cssVar, String(val));
            });

            lensEl.classList.remove('is-shape-card', 'is-shape-pill', 'is-shape-circle');
            lensEl.classList.add(`is-shape-${shape}`);

            const labelEl = lensEl.querySelector('.pc-lens-label');
            if (labelEl) labelEl.textContent = preset.label;
            lensEl.setAttribute('aria-label', `Apply ${preset.label} preset to stage`);

            const opts = buildPresetSurfaceOptions(preset);
            try {
                LiquidGlass.destroy(lensEl);
            } catch (_) {
                // ignore if first mount
            }
            if (shape === 'pill') {
                lensEl.style.borderRadius = '9999px';
                LiquidGlass.initPill(lensEl, opts);
            } else if (shape === 'circle') {
                lensEl.style.borderRadius = '50%';
                LiquidGlass.initCircle(lensEl, opts);
            } else {
                lensEl.style.borderRadius = '24px';
                LiquidGlass.initCard(lensEl, opts);
            }
        }

        function populatePresetSelectOptions(selectEl, selectedKey) {
            selectEl.innerHTML = '';
            const grouped = new Map();
            Object.entries(OPTICAL_PRESETS).forEach(([key, preset]) => {
                const groupName = preset.group || 'Built-in';
                if (!grouped.has(groupName)) grouped.set(groupName, []);
                grouped.get(groupName).push([key, preset]);
            });
            grouped.forEach((entries, groupName) => {
                const optgroup = document.createElement('optgroup');
                optgroup.label = groupName;
                entries.forEach(([key, preset]) => {
                    const opt = document.createElement('option');
                    opt.value = key;
                    opt.textContent = preset.label;
                    optgroup.appendChild(opt);
                });
                selectEl.appendChild(optgroup);
            });

            const savedEntries = Object.entries(customPresets);
            if (savedEntries.length > 0) {
                const savedGroup = document.createElement('optgroup');
                savedGroup.label = 'Saved Presets';
                savedEntries.forEach(([key, preset]) => {
                    const opt = document.createElement('option');
                    opt.value = `user:${key}`;
                    opt.textContent = preset.label;
                    savedGroup.appendChild(opt);
                });
                selectEl.appendChild(savedGroup);
            }

            if (resolvePresetDefinition(selectedKey)) {
                selectEl.value = selectedKey;
            } else {
                selectEl.value = 'default';
            }
        }

        function syncPresetCompareActiveHighlights() {
            if (!presetCompareGridEl) return;
            const currentKey = presetSelect?.value || 'default';
            presetCompareGridEl.querySelectorAll('.preset-compare-slot').forEach((slot) => {
                const slotKey = slot.dataset.presetKey;
                const isActive = slotKey === currentKey;
                slot.classList.toggle('is-stage-active', isActive);
                const applyBtn = slot.querySelector('.pc-apply-btn');
                if (applyBtn) {
                    applyBtn.classList.toggle('is-active', isActive);
                    applyBtn.disabled = isActive;
                    applyBtn.textContent = isActive ? 'Active' : 'Apply';
                }
            });
        }

        function animateCompareLensSwap(wrapEl, swapFn) {
            const reduced = LiquidGlass.isReducedMotionActive();
            const prev = compareLensTimers.get(wrapEl);
            if (prev) {
                window.clearTimeout(prev.outTimer);
                window.clearTimeout(prev.inTimer);
            }
            if (reduced || !wrapEl) {
                wrapEl?.classList.remove('is-preset-out', 'is-preset-in');
                swapFn();
                return;
            }
            wrapEl.classList.remove('is-preset-in', 'is-preset-out');
            void wrapEl.offsetWidth;
            wrapEl.classList.add('is-preset-out');
            const outTimer = window.setTimeout(() => {
                swapFn();
                wrapEl.classList.remove('is-preset-out');
                void wrapEl.offsetWidth;
                wrapEl.classList.add('is-preset-in');
                const inTimer = window.setTimeout(() => {
                    wrapEl.classList.remove('is-preset-in');
                }, 360);
                compareLensTimers.set(wrapEl, { outTimer: null, inTimer });
            }, 165);
            compareLensTimers.set(wrapEl, { outTimer, inTimer: null });
        }

        function renderPresetCompareGrid({ animateNewIndex = -1 } = {}) {
            if (!presetCompareGridEl) return;
            destroyMountedCompareLenses();
            presetCompareGridEl.innerHTML = '';

            const available = getAvailablePresetKeys();
            const validKeys = presetCompareState.keys.map((k) =>
                available.includes(k) ? k : 'default'
            );
            presetCompareState = { ...presetCompareState, keys: validKeys };

            const cols = computeCompareGridColumns(validKeys.length);
            presetCompareGridEl.dataset.cols = String(cols);
            if (presetCompareCountEl) {
                presetCompareCountEl.textContent = `${validKeys.length} of ${MAX_COMPARE_PRESETS}`;
            }
            if (presetCompareAddBtn) {
                presetCompareAddBtn.disabled = validKeys.length >= MAX_COMPARE_PRESETS;
            }
            presetCompareShapeBtns.forEach((btn) => {
                const isActive = btn.dataset.pcShape === presetCompareState.shape;
                btn.classList.toggle('active', isActive);
                btn.setAttribute('aria-pressed', String(isActive));
            });

            validKeys.forEach((presetKey, idx) => {
                const meta = resolvePresetMeta(presetKey);
                const preset = resolvePresetDefinition(presetKey) || OPTICAL_PRESETS.default;

                const slot = document.createElement('div');
                slot.className = 'preset-compare-slot';
                slot.dataset.presetKey = presetKey;
                slot.dataset.slotIndex = String(idx);
                if (idx === animateNewIndex) {
                    slot.classList.add('is-slot-entering');
                }

                const header = document.createElement('div');
                header.className = 'pc-slot-header';

                const swatch = document.createElement('span');
                swatch.className = 'pc-slot-swatch';
                swatch.setAttribute('aria-hidden', 'true');
                swatch.style.setProperty('--pc-swatch', meta.swatch);

                const select = document.createElement('select');
                select.className = 'pc-select';
                select.setAttribute('aria-label', `Preset for comparison slot ${idx + 1}`);
                populatePresetSelectOptions(select, presetKey);

                const removeBtn = document.createElement('button');
                removeBtn.type = 'button';
                removeBtn.className = 'pc-remove-btn';
                removeBtn.innerHTML = '&times;';
                removeBtn.title = validKeys.length <= MIN_COMPARE_PRESETS
                    ? 'At least 2 presets are required to compare'
                    : `Remove ${meta.label} from comparison`;
                removeBtn.setAttribute('aria-label', `Remove slot ${idx + 1} (${meta.label})`);
                removeBtn.disabled = validKeys.length <= MIN_COMPARE_PRESETS;
                removeBtn.addEventListener('click', () => {
                    const res = removeComparePresetAt(presetCompareState, idx);
                    if (!res.changed) return;
                    presetCompareState = res.state;
                    renderPresetCompareGrid();
                    log(`compare → ${presetCompareState.keys.length} presets`, 'info');
                });

                header.append(swatch, select, removeBtn);

                const lensWrap = document.createElement('div');
                lensWrap.className = 'preset-compare-lens-wrap';

                const lensEl = document.createElement('button');
                lensEl.type = 'button';
                lensEl.className = 'pc-glass-lens';
                const lensLabel = document.createElement('span');
                lensLabel.className = 'pc-lens-label';
                lensLabel.textContent = meta.label;
                lensEl.appendChild(lensLabel);
                lensWrap.appendChild(lensEl);

                const footer = document.createElement('div');
                footer.className = 'pc-slot-footer';

                const specs = document.createElement('span');
                specs.className = 'pc-specs';
                specs.textContent = formatOpticalSpecSummary(preset);

                const applyBtn = document.createElement('button');
                applyBtn.type = 'button';
                applyBtn.className = 'pc-apply-btn';
                applyBtn.textContent = 'Apply';
                applyBtn.title = `Apply ${meta.label} to the main stage`;
                const triggerApply = () => {
                    const activeKey = slot.dataset.presetKey;
                    if (!activeKey) return;
                    applyOpticalPreset(activeKey, { skipTransition: true });
                    syncPresetCompareActiveHighlights();
                    log(`compare applied → ${resolvePresetMeta(activeKey).label}`, 'commit');
                };
                applyBtn.addEventListener('click', triggerApply);
                lensEl.addEventListener('click', triggerApply);

                footer.append(specs, applyBtn);
                slot.append(header, lensWrap, footer);
                presetCompareGridEl.appendChild(slot);

                select.addEventListener('change', () => {
                    const nextKey = select.value;
                    const res = setComparePresetAt(presetCompareState, idx, nextKey);
                    if (!res.changed) return;
                    presetCompareState = res.state;
                    const nextMeta = resolvePresetMeta(nextKey);
                    const nextPreset = resolvePresetDefinition(nextKey) || OPTICAL_PRESETS.default;
                    slot.dataset.presetKey = nextKey;
                    swatch.style.setProperty('--pc-swatch', nextMeta.swatch);
                    specs.textContent = formatOpticalSpecSummary(nextPreset);
                    removeBtn.setAttribute('aria-label', `Remove slot ${idx + 1} (${nextMeta.label})`);
                    animateCompareLensSwap(lensWrap, () => {
                        applyPresetToCompareLensEl(lensEl, nextKey, presetCompareState.shape);
                    });
                    syncPresetCompareActiveHighlights();
                    log(`compare slot ${idx + 1} → ${nextMeta.label}`, 'info');
                });

                mountedCompareLensEls.push(lensEl);
                applyPresetToCompareLensEl(lensEl, presetKey, presetCompareState.shape);
            });

            syncPresetCompareActiveHighlights();
        }

        function setPresetCompareOpen(open) {
            const shouldOpen = Boolean(open);
            if (shouldOpen) {
                // Switch to Surface tab if triggered from inspector while viewing another tab
                const surfaceTabBtn = document.querySelector('#main-tabs .tab-btn[data-tab="surface"]');
                if (surfaceTabEl && !surfaceTabEl.classList.contains('active') && surfaceTabBtn) {
                    surfaceTabBtn.click();
                }
                if (presetPreviewState.isOpen) closePresetPicker();
                if (splitCompareEnabled) setSplitCompareEnabled(false);
                if (typeof closeTransformHud === 'function') closeTransformHud();

                // Anchor first slot on the user's current active preset when opening
                const currentKey = presetSelect?.value || 'default';
                const available = getAvailablePresetKeys();
                if (
                    currentKey !== 'custom' &&
                    available.includes(currentKey) &&
                    !presetCompareState.keys.includes(currentKey)
                ) {
                    presetCompareState = createPresetCompareState(
                        buildDefaultCompareKeys(currentKey, available),
                        available,
                        presetCompareState.shape
                    );
                }
            }

            presetCompareState = { ...presetCompareState, isOpen: shouldOpen };
            surfaceTabEl?.classList.toggle('is-preset-compare-mode', shouldOpen);
            if (presetComparePanelEl) presetComparePanelEl.hidden = !shouldOpen;
            presetCompareToggleBtn?.classList.toggle('active', shouldOpen);
            presetCompareToggleBtn?.setAttribute('aria-pressed', String(shouldOpen));
            inspectorCompareToggleBtn?.classList.toggle('active', shouldOpen);
            inspectorCompareToggleBtn?.setAttribute('aria-pressed', String(shouldOpen));

            if (shouldOpen) {
                renderPresetCompareGrid();
                log(`preset compare → ON (${presetCompareState.keys.length} presets)`, 'commit');
            } else {
                destroyMountedCompareLenses();
                LiquidGlass.refreshLive();
                log('preset compare → OFF', 'info');
            }
        }

        presetCompareToggleBtn?.addEventListener('click', () => {
            setPresetCompareOpen(!presetCompareState.isOpen);
        });
        inspectorCompareToggleBtn?.addEventListener('click', () => {
            setPresetCompareOpen(!presetCompareState.isOpen);
        });
        presetCompareDoneBtn?.addEventListener('click', () => {
            setPresetCompareOpen(false);
        });
        presetCompareAddBtn?.addEventListener('click', () => {
            const res = addComparePreset(presetCompareState, getAvailablePresetKeys());
            if (!res.changed) return;
            presetCompareState = res.state;
            renderPresetCompareGrid({ animateNewIndex: presetCompareState.keys.length - 1 });
            log(`compare added → ${resolvePresetMeta(res.addedKey).label}`, 'info');
        });
        presetCompareShapeBtns.forEach((btn) => {
            btn.addEventListener('click', () => {
                const res = setCompareShape(presetCompareState, btn.dataset.pcShape);
                if (!res.changed) return;
                presetCompareState = res.state;
                presetCompareShapeBtns.forEach((b) => {
                    const active = b.dataset.pcShape === presetCompareState.shape;
                    b.classList.toggle('active', active);
                    b.setAttribute('aria-pressed', String(active));
                });
                const wraps = Array.from(presetCompareGridEl?.querySelectorAll('.preset-compare-lens-wrap') || []);
                wraps.forEach((wrap, i) => {
                    const lens = wrap.querySelector('.pc-glass-lens');
                    const key = presetCompareState.keys[i];
                    if (lens && key) {
                        animateCompareLensSwap(wrap, () => {
                            applyPresetToCompareLensEl(lens, key, presetCompareState.shape);
                        });
                    }
                });
                log(`compare shape → ${presetCompareState.shape}`, 'info');
            });
        });

        renderCustomPresetsUI();

        savePresetBtn?.addEventListener('click', saveCustomPreset);
        presetNameInput?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                saveCustomPreset();
            }
        });
        presetCategoryInput?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                saveCustomPreset();
            }
        });
        presetTagsInput?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                saveCustomPreset();
            }
        });
        presetTagSuggestions?.addEventListener('click', (e) => {
            const btn = e.target.closest('.preset-tag-suggest-btn');
            if (!btn || !presetTagsInput) return;
            const tag = btn.dataset.tag;
            if (!tag) return;
            const existing = parsePresetTags(presetTagsInput.value);
            if (!existing.includes(tag)) {
                existing.push(tag);
            }
            presetTagsInput.value = existing.join(', ');
            presetTagsInput.focus();
        });
        resetPresetFiltersBtn?.addEventListener('click', () => {
            activePresetCategoryFilter = 'All';
            activePresetTagFilter = 'All';
            if (presetSearchInput) presetSearchInput.value = '';
            renderCustomPresetsUI();
        });
        presetSearchInput?.addEventListener('input', renderCustomPresetsUI);
        clearPresetSearchBtn?.addEventListener('click', () => {
            if (!presetSearchInput) return;
            presetSearchInput.value = '';
            renderCustomPresetsUI();
            presetSearchInput.focus();
        });
        exportPresetsBtn?.addEventListener('click', exportCustomPresetsJson);
        importPresetsBtn?.addEventListener('click', () => {
            importPresetsFileInput?.click();
        });
        importPresetsFileInput?.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            await importCustomPresetsJson(file);
            e.target.value = '';
        });

        // Master intensity & mode controls
        document.getElementById('master-intensity-range')?.addEventListener('input', function () {
            applyMasterIntensity(parseFloat(this.value), { bump: false, forceAllEffects: false });
        });
        document.querySelectorAll('#intensity-mode-group .seg-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const targetPct = parseFloat(btn.dataset.intensity || '45');
                applyMasterIntensity(targetPct, { bump: true, forceAllEffects: false });
                log(`intensity mode → ${btn.textContent?.trim()} (${targetPct}%)`, 'commit');
            });
        });
        document.getElementById('btn-all-features-on')?.addEventListener('click', () => {
            applyMasterIntensity(100, { bump: true, forceAllEffects: true });
            showToast({
                tone: 'success',
                title: 'All Glass Features Enabled',
                badge: 'Max Extreme',
                detail: 'All optics, frosted grain, physics, ambient orb, ripple, shatter, and orbiting rim are ON.',
            });
            log('all features → ON (max extreme)', 'commit');
        });
        document.getElementById('btn-minimal-glass')?.addEventListener('click', () => {
            applyMasterIntensity(0, { bump: true, forceAllEffects: false });
            setFeatureEnabled('aberration', false, { autoBumpZero: false, refresh: false });
            setFeatureEnabled('blur', false, { autoBumpZero: false, refresh: false });
            setFeatureEnabled('grain', false, { autoBumpZero: false, refresh: false });
            setFeatureEnabled('orb', false, { refresh: false });
            setFeatureEnabled('shatter', false, { refresh: false });
            setFeatureEnabled('glowPulse', false, { refresh: false });
            initSurfaces();
            showToast({
                tone: 'info',
                title: 'Normal Liquid Glass',
                badge: 'Clean',
                detail: 'Subtle everyday refraction with heavy effects turned off.',
            });
            log('mode → normal subtle glass', 'commit');
        });

        // Dynamic CSS vars update instantaneously in place; baked SDF vars debounce cleanly
        const LIVE_SURFACE_VARS = new Set([
            '--lg-refraction-scale',
            '--lg-aberration',
            '--lg-specular-alpha',
            '--lg-blur',
            '--lg-saturation',
            '--lg-brightness',
            '--lg-grain',
            '--lg-max-tilt',
            '--lg-tilt-stiffness',
            '--lg-tilt-damping',
            '--lg-magnetic-pull',
            '--lg-elasticity',
            '--lg-hover-glow',
        ]);

        document.querySelectorAll('#panel-surface .ctrl[data-css]').forEach(ctrl => {
            const cssVar = ctrl.dataset.css;
            const input = ctrl.querySelector('input[type=range]');

            input.addEventListener('input', () => {
                const v = parseFloat(input.value);
                if (cssVar === '--lg-blur' && v > 0.1 && !blurEnabled) {
                    blurEnabled = true;
                    setToggleControlState('toggle-blur', 'blur-options', true);
                } else if (cssVar === '--lg-blur' && v <= 0.1 && blurEnabled) {
                    blurEnabled = false;
                    setToggleControlState('toggle-blur', 'blur-options', false);
                }
                if (cssVar === '--lg-grain' && v > 0.01 && !grainEnabled) {
                    grainEnabled = true;
                    setToggleControlState('toggle-grain', 'grain-options', true);
                } else if (cssVar === '--lg-grain' && v <= 0.01 && grainEnabled) {
                    grainEnabled = false;
                    setToggleControlState('toggle-grain', 'grain-options', false);
                }
                if (cssVar === '--lg-aberration' && v > 0.01 && !aberrationEnabled) {
                    aberrationEnabled = true;
                    setToggleControlState('toggle-aberration', 'aberration-options', true);
                } else if (cssVar === '--lg-aberration' && v <= 0.01 && aberrationEnabled) {
                    aberrationEnabled = false;
                    setToggleControlState('toggle-aberration', 'aberration-options', false);
                }
                if (!tiltEnabled && (cssVar === '--lg-max-tilt' || cssVar === '--lg-magnetic-pull')) {
                    return;
                }
                setVar(cssVar, input.value);
                presetSelect.value = 'custom';
                activeCustomPresetKey = null;
                updateActiveChipHighlight();
                if (LIVE_SURFACE_VARS.has(cssVar)) {
                    LiquidGlass.refreshLive();
                } else {
                    debounce('surface', () => LiquidGlass.refreshLive(), 180);
                }
            });
        });

        // Interactive Shape & Size Morph Bar
        const SURFACE_SIZE_PRESETS = {
            default: {
                rect: ['360px', '100px'],
                circle: ['220px', '220px'],
                square: ['220px', '220px'],
            },
            compact: {
                rect: ['230px', '72px'],
                circle: ['150px', '150px'],
                square: ['160px', '160px'],
            },
            wide: {
                rect: ['430px', '84px'],
                circle: ['195px', '195px'],
                square: ['290px', '145px'],
            },
            tall: {
                rect: ['220px', '140px'],
                circle: ['190px', '190px'],
                square: ['175px', '250px'],
            },
        };

        document.getElementById('surface-morph-bar').querySelectorAll('.morph-btn[data-size]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('surface-morph-bar').querySelectorAll('.morph-btn[data-size]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const preset = SURFACE_SIZE_PRESETS[btn.dataset.size];
                if (!preset) return;
                const applySize = (id, dims) => {
                    const el = document.getElementById(id);
                    if (!el) return;
                    el.style.width = dims[0];
                    el.style.height = dims[1];
                };
                applySize('card-rect', preset.rect);
                applySize('card-circle', preset.circle);
                applySize('card-square', preset.square);
                if (alphaMaskEnabled) syncAlphaMaskStage();
                log(`geometry → ${btn.dataset.size}`, 'commit');
            });
        });

        document.getElementById('btn-cycle-shapes').addEventListener('click', () => {
            shapeOffset = (shapeOffset + 1) % SHAPE_CYCLE.length;
            initSurfaces();
            log('cycled surface shapes', 'commit');
        });

        function syncAlphaMaskStage() {
            const rectEl = document.getElementById('card-rect');
            const circleEl = document.getElementById('card-circle');
            const squareEl = document.getElementById('card-square');
            const stageBtn = document.getElementById('btn-alpha-mask');
            const banner = document.getElementById('alpha-mask-banner');
            const clearCustomBtn = document.getElementById('btn-clear-custom-mask');

            setToggleControlState('toggle-alpha-mask', 'alpha-mask-options', alphaMaskEnabled);
            if (stageBtn) {
                stageBtn.classList.toggle('active', alphaMaskEnabled);
                stageBtn.setAttribute('aria-pressed', String(alphaMaskEnabled));
            }
            if (banner) {
                banner.classList.toggle('visible', alphaMaskEnabled);
                if (alphaMaskEnabled) {
                    const rightLabel = alphaMaskState.customUploadName
                        ? `Custom (${alphaMaskState.customUploadName})`
                        : `Badge (${alphaMaskState.badgeId})`;
                    banner.replaceChildren();
                    const span = document.createElement('span');
                    const strong = document.createElement('strong');
                    strong.textContent = '2D EDT Active';
                    const code = document.createElement('code');
                    code.textContent = 'data-lg-mask';
                    span.append(
                        strong,
                        ' (',
                        code,
                        `) — Type ("${alphaMaskState.text || 'GLASS'}") · Icon (${alphaMaskState.iconId}) · ${rightLabel}`
                    );
                    banner.appendChild(span);
                }
            }
            if (clearCustomBtn) {
                clearCustomBtn.hidden = !alphaMaskState.customUploadUrl;
            }

            if (!rectEl || !circleEl || !squareEl) return;

            const activeSizeBtn = document.querySelector('#surface-morph-bar .morph-btn[data-size].active');
            const sizeKey = activeSizeBtn?.dataset.size || 'default';
            const sizePreset = SURFACE_SIZE_PRESETS[sizeKey];

            if (!alphaMaskEnabled) {
                [rectEl, circleEl, squareEl].forEach((card) => {
                    card.removeAttribute('data-lg-mask');
                });
                if (sizePreset) {
                    rectEl.style.width = sizePreset.rect[0];
                    rectEl.style.height = sizePreset.rect[1];
                }
                SURFACE_ELEMENTS.forEach(({ selector, baseShape }) => {
                    const el = document.querySelector(selector);
                    if (!el) return;
                    const idx = (SHAPE_CYCLE.indexOf(baseShape) + shapeOffset) % SHAPE_CYCLE.length;
                    const shape = SHAPE_CYCLE[idx];
                    const textNode = Array.from(el.childNodes).find(n => n.nodeType === Node.TEXT_NODE);
                    if (textNode) textNode.textContent = SHAPE_LABELS[shape];
                });
                return;
            }

            // Ensure generous vertical room for typography wordmark in default geometry
            let rectW = sizePreset ? parseInt(sizePreset.rect[0], 10) : Math.round(rectEl.offsetWidth || 360);
            let rectH = sizePreset ? parseInt(sizePreset.rect[1], 10) : Math.round(rectEl.offsetHeight || 144);
            if (sizeKey === 'default') {
                rectW = 360;
                rectH = 144;
                rectEl.style.width = '360px';
                rectEl.style.height = '144px';
            }

            const typeUrl = createTypographyMaskUrl(alphaMaskState.text || 'GLASS', {
                width: rectW,
                height: rectH,
                fontWeight: 900,
            });
            const iconUrl = createPresetMaskUrl(alphaMaskState.iconId, 240);
            const badgeUrl = alphaMaskState.customUploadUrl || createPresetMaskUrl(alphaMaskState.badgeId, 240);

            rectEl.setAttribute('data-lg-mask', typeUrl);
            circleEl.setAttribute('data-lg-mask', iconUrl);
            squareEl.setAttribute('data-lg-mask', badgeUrl);

            [rectEl, circleEl, squareEl].forEach((el) => {
                const textNode = Array.from(el.childNodes).find(n => n.nodeType === Node.TEXT_NODE);
                if (textNode) textNode.textContent = '';
            });
        }

        function setAlphaMaskEnabled(enabled) {
            alphaMaskEnabled = Boolean(enabled);
            syncAlphaMaskStage();
            log(`alpha mask (data-lg-mask) → ${alphaMaskEnabled ? 'ON' : 'OFF'}`, 'commit');
        }

        document.getElementById('btn-alpha-mask')?.addEventListener('click', () => {
            setAlphaMaskEnabled(!alphaMaskEnabled);
        });
        document.getElementById('toggle-alpha-mask')?.addEventListener('click', () => {
            setAlphaMaskEnabled(!alphaMaskEnabled);
        });

        document.getElementById('alpha-mask-icon-grid')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.mask-chip-btn[data-mask-icon]');
            if (!btn) return;
            alphaMaskState.iconId = btn.dataset.maskIcon;
            document.querySelectorAll('#alpha-mask-icon-grid .mask-chip-btn').forEach(b => {
                b.classList.toggle('active', b === btn);
            });
            alphaMaskEnabled = true;
            syncAlphaMaskStage();
            log(`alpha mask icon → ${alphaMaskState.iconId}`, 'commit');
        });

        document.getElementById('alpha-mask-badge-grid')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.mask-chip-btn[data-mask-badge]');
            if (!btn) return;
            alphaMaskState.badgeId = btn.dataset.maskBadge;
            alphaMaskState.customUploadUrl = null;
            alphaMaskState.customUploadName = null;
            document.querySelectorAll('#alpha-mask-badge-grid .mask-chip-btn').forEach(b => {
                b.classList.toggle('active', b === btn);
            });
            alphaMaskEnabled = true;
            syncAlphaMaskStage();
            log(`alpha mask badge → ${alphaMaskState.badgeId}`, 'commit');
        });

        const alphaMaskTextInput = document.getElementById('alpha-mask-text-input');
        alphaMaskTextInput?.addEventListener('input', () => {
            alphaMaskState.text = alphaMaskTextInput.value || 'GLASS';
            if (!alphaMaskEnabled) alphaMaskEnabled = true;
            debounce('alphaMaskText', () => {
                syncAlphaMaskStage();
                log(`alpha mask text → "${alphaMaskState.text}"`, 'live');
            }, 90);
        });

        document.getElementById('alpha-mask-text-presets')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.mask-mini-btn[data-mask-text]');
            if (!btn) return;
            const txt = btn.dataset.maskText || 'GLASS';
            alphaMaskState.text = txt;
            if (alphaMaskTextInput) alphaMaskTextInput.value = txt;
            alphaMaskEnabled = true;
            syncAlphaMaskStage();
            log(`alpha mask text → "${txt}"`, 'commit');
        });

        const alphaMaskFileInput = document.getElementById('alpha-mask-file-input');
        document.getElementById('btn-upload-alpha-mask')?.addEventListener('click', () => {
            alphaMaskFileInput?.click();
        });
        document.getElementById('btn-clear-custom-mask')?.addEventListener('click', () => {
            alphaMaskState.customUploadUrl = null;
            alphaMaskState.customUploadName = null;
            syncAlphaMaskStage();
            log('cleared custom uploaded alpha mask', 'commit');
        });
        alphaMaskFileInput?.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
                if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
                    const rawSvg = await file.text();
                    const normalized = normalizeSvgMaskMarkup(rawSvg, 240);
                    alphaMaskState.customUploadUrl = svgToMaskDataUrl(normalized);
                } else {
                    const dataUrl = await new Promise((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onload = () => resolve(String(reader.result || ''));
                        reader.onerror = reject;
                        reader.readAsDataURL(file);
                    });
                    alphaMaskState.customUploadUrl = dataUrl;
                }
                alphaMaskState.customUploadName = file.name.slice(0, 22);
                document.querySelectorAll('#alpha-mask-badge-grid .mask-chip-btn').forEach(b => b.classList.remove('active'));
                alphaMaskEnabled = true;
                syncAlphaMaskStage();
                showToast({
                    tone: 'success',
                    title: 'Alpha Mask Loaded',
                    badge: '2D EDT',
                    detail: `Baked refractive glass bezel for "${file.name}".`,
                });
                log(`uploaded alpha mask → ${file.name}`, 'commit');
            } catch {
                showToast({
                    tone: 'error',
                    title: 'Invalid Alpha Mask',
                    badge: 'Upload Error',
                    detail: 'Please select a valid SVG, PNG, or WebP file with transparency.',
                });
            }
            e.target.value = '';
        });

        function syncGlowPulse(enabled) {
            glowPulseHandles.forEach(handle => handle?.destroy?.());
            glowPulseHandles = [];
            if (!enabled) return;
            document.querySelectorAll('#card-rect, #card-circle, #card-square').forEach((card, index) => {
                const handle = LiquidGlass.addGlowPulse(card, {
                    period: glowPulseOpts.period + index * 0.4,
                    radius: 180,
                    intensity: glowPulseOpts.intensity,
                });
                glowPulseHandles.push(handle);
            });
        }

        // Individual feature ON/OFF toggles
        const FEATURE_TOGGLE_BINDINGS = [
            ['toggle-refraction', 'refraction', () => refractionEnabled, 'refraction & lens warp'],
            ['toggle-aberration', 'aberration', () => aberrationEnabled, 'chromatic aberration'],
            ['toggle-specular', 'specular', () => specularEnabled, 'specular rim'],
            ['toggle-geometry-lens', 'geometryLens', () => geometryLensEnabled, 'lens curvature & squircle'],
            ['toggle-blur', 'blur', () => blurEnabled, 'backdrop blur'],
            ['toggle-color-grade', 'colorGrade', () => colorGradeEnabled, 'backdrop color grading'],
            ['toggle-grain', 'grain', () => grainEnabled, 'frosted grain'],
            ['toggle-tilt', 'tilt', () => tiltEnabled, 'hover tilt & pull'],
            ['toggle-elasticity', 'elasticity', () => elasticityEnabled, 'fluid elasticity'],
            ['toggle-hover-glow', 'hoverGlow', () => hoverGlowEnabled, 'hover glow halo'],
            ['toggle-orb', 'orb', () => orbEnabled, 'ambient orb'],
            ['toggle-ripple', 'ripple', () => rippleEnabled, 'ripple effect'],
            ['toggle-shatter', 'shatter', () => shatterEnabled, 'shatter effect'],
            ['toggle-glow-pulse', 'glowPulse', () => glowPulseEnabled, 'orbiting specular rim'],
        ];

        FEATURE_TOGGLE_BINDINGS.forEach(([id, featureKey, getCurrent, label]) => {
            document.getElementById(id)?.addEventListener('click', () => {
                const next = !getCurrent();
                setFeatureEnabled(featureKey, next, { autoBumpZero: true, refresh: true });
                log(`${label} → ${next ? 'ON' : 'OFF'}`, 'commit');
            });
        });

        // Ripple & Orbiting Rim non-CSS-var sliders
        const rippleSizeCtrl = document.getElementById('ripple-size-ctrl');
        rippleSizeCtrl.querySelector('input[type=range]').addEventListener('input', function () {
            rippleOpts.sizeMultiplier = parseFloat(this.value);
        });
        const rippleDurCtrl = document.getElementById('ripple-dur-ctrl');
        rippleDurCtrl.querySelector('input[type=range]').addEventListener('input', function () {
            rippleOpts.durationMs = parseInt(this.value);
        });
        document.getElementById('ripple-color').addEventListener('input', function () {
            rippleOpts.color = this.value;
        });

        document.querySelector('#glow-pulse-intensity-ctrl input[type=range]')?.addEventListener('input', function () {
            glowPulseOpts.intensity = parseFloat(this.value);
            if (glowPulseEnabled) debounce('glowPulse', () => syncGlowPulse(true), 80);
        });
        document.querySelector('#glow-pulse-period-ctrl input[type=range]')?.addEventListener('input', function () {
            glowPulseOpts.period = parseFloat(this.value);
            if (glowPulseEnabled) debounce('glowPulse', () => syncGlowPulse(true), 80);
        });

        // Shatter physics tuning controls
        document.querySelectorAll('#shatter-mode-group .seg-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const mode = btn.dataset.shatterMode || 'scattered';
                shatterOpts.mode = mode;
                document.querySelectorAll('#shatter-mode-group .seg-btn').forEach((b) => {
                    b.classList.toggle('active', b === btn);
                });
                log(`shatter mode → ${mode}`, 'commit');
            });
        });
        document.querySelector('#shatter-count-ctrl input[type=range]')?.addEventListener('input', function () {
            shatterOpts.shardCount = parseInt(this.value, 10);
        });
        document.querySelector('#shatter-velocity-ctrl input[type=range]')?.addEventListener('input', function () {
            shatterOpts.velocity = parseInt(this.value, 10);
        });
        document.querySelector('#shatter-gravity-ctrl input[type=range]')?.addEventListener('input', function () {
            shatterOpts.gravity = parseInt(this.value, 10);
        });

        // Reset optics
        document.getElementById('reset-optics').addEventListener('click', () => {
            applyOpticalPreset('default');
        });

        // Reset backdrop
        document.getElementById('reset-backdrop')?.addEventListener('click', () => {
            ['--lg-blur', '--lg-saturation', '--lg-brightness', '--lg-grain'].forEach(cssVar => {
                const ctrl = document.querySelector(`#panel-surface .ctrl[data-css="${cssVar}"]`);
                if (!ctrl) return;
                const def = ctrl.dataset.default;
                if (!def) return;
                setVar(cssVar, def);
                syncCtrlUI(ctrl, parseFloat(def), true);
            });
            setFeatureEnabled('blur', false, { autoBumpZero: false, refresh: false });
            setFeatureEnabled('colorGrade', true, { autoBumpZero: false, refresh: false });
            setFeatureEnabled('grain', false, { autoBumpZero: false, refresh: false });
            presetSelect.value = 'custom';
            activeCustomPresetKey = null;
            updateActiveChipHighlight();
            LiquidGlass.refreshLive();
        });

        // ── Slider controls ──────────────────────────────────────────
        function syncSliderValueBounds() {
            const valCtrl = document.getElementById('sl-value');
            if (!valCtrl) return;
            const lo = Math.min(sliderOpts.min, sliderOpts.max);
            const hi = Math.max(sliderOpts.min, sliderOpts.max);
            const range = valCtrl.querySelector('input[type=range]');
            const num = valCtrl.querySelector('.ctrl-num');
            valCtrl.dataset.min = String(lo);
            valCtrl.dataset.max = String(hi);
            if (range) {
                range.min = String(lo);
                range.max = String(hi);
            }
            if (num) {
                num.min = String(lo);
                num.max = String(hi);
            }
            const clamped = Math.max(lo, Math.min(hi, sliderOpts.value));
            sliderOpts.value = clamped;
            syncCtrlUI(valCtrl, clamped, false);
        }

        function wireSliderRange(id, key, live = false) {
            const ctrl = document.getElementById(id);
            if (!ctrl) return;
            const input = ctrl.querySelector('input[type=range]');
            input.addEventListener('input', () => {
                const val = parseFloat(input.value);
                sliderOpts[key] = val;
                if (key === 'min' || key === 'max') {
                    syncSliderValueBounds();
                }
                if (live && sliderInstance) {
                    if (key === 'value') {
                        sliderInstance.setValue(val);
                    } else if (key === 'min' || key === 'max') {
                        sliderInstance.updateOptions({
                            min: Math.min(sliderOpts.min, sliderOpts.max),
                            max: Math.max(sliderOpts.min, sliderOpts.max),
                            value: sliderOpts.value,
                        });
                    } else {
                        sliderInstance.updateOptions({ [key]: val });
                    }
                } else {
                    debounce('slider', initSlider, 350);
                }
            });
        }
        wireSliderRange('sl-value', 'value', true);
        wireSliderRange('sl-min', 'min', true);
        wireSliderRange('sl-max', 'max', true);
        wireSliderRange('sl-step', 'step', true);
        wireSliderRange('sl-trackWidth', 'trackWidth');
        wireSliderRange('sl-trackHeight', 'trackHeight');
        wireSliderRange('sl-thumbWidth', 'thumbWidth');
        wireSliderRange('sl-thumbHeight', 'thumbHeight');
        wireSliderRange('sl-thumbRadius', 'thumbRadius');
        wireSliderRange('sl-pressScale', 'pressScale', true);
        wireSliderRange('sl-labelDecimals', 'labelDecimals', true);
        wireSliderRange('sl-refractiveIndex', 'refractiveIndex');
        wireSliderRange('sl-glassThickness', 'glassThickness');
        wireSliderRange('sl-bezelWidth', 'bezelWidth');
        wireSliderRange('sl-refractionScale', 'refractionScale', true);
        wireSliderRange('sl-specularAlpha', 'specularAlpha', true);

        document.getElementById('sl-trackFill').addEventListener('input', function () {
            sliderOpts.trackFill = `linear-gradient(90deg,${this.value},${this.value}cc)`;
            sliderInstance?.updateOptions({ trackFill: sliderOpts.trackFill });
        });
        document.getElementById('sl-labelColor').addEventListener('input', function () {
            sliderOpts.labelColor = hexToRgba(this.value, 0.9);
            sliderInstance?.updateOptions({ labelColor: sliderOpts.labelColor });
        });
        document.getElementById('sl-showTicks').addEventListener('click', function () {
            this.classList.toggle('on');
            sliderOpts.showTicks = this.classList.contains('on');
            sliderInstance?.updateOptions({ showTicks: sliderOpts.showTicks });
        });

        // Label position segmented buttons
        document.getElementById('sl-labelPos').querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('sl-labelPos').querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                sliderOpts.labelPosition = btn.dataset.val || undefined;
                sliderInstance?.updateOptions({ labelPosition: sliderOpts.labelPosition });
            });
        });

        // Sticky label toggle
        document.getElementById('sl-labelSticky').addEventListener('click', function () {
            this.classList.toggle('on');
            sliderOpts.labelSticky = this.classList.contains('on');
            sliderInstance?.updateOptions({ labelSticky: sliderOpts.labelSticky });
        });

        // Solid-rest thumb toggle + color
        document.getElementById('sl-solidRest')?.addEventListener('click', function () {
            this.classList.toggle('on');
            const enabled = this.classList.contains('on');
            sliderOpts.thumbColor = enabled ? (document.getElementById('sl-thumbColor')?.value || '#ffffff') : undefined;
            sliderInstance?.updateOptions({ thumbColor: sliderOpts.thumbColor });
        });
        document.getElementById('sl-thumbColor')?.addEventListener('input', function () {
            if (document.getElementById('sl-solidRest')?.classList.contains('on')) {
                sliderOpts.thumbColor = this.value;
                sliderInstance?.updateOptions({ thumbColor: this.value });
            }
        });

        // ── Switch controls ──────────────────────────────────────────
        function wireSwitchRange(id, key, live = false) {
            const ctrl = document.getElementById(id);
            if (!ctrl) return;
            const input = ctrl.querySelector('input[type=range]');
            input.addEventListener('input', () => {
                const val = parseFloat(input.value);
                switchOpts[key] = val;
                if (live && switchInstance) {
                    switchInstance.updateOptions({ [key]: val });
                } else {
                    debounce('switch', initSwitch, 350);
                }
            });
        }
        wireSwitchRange('sw-trackWidth', 'trackWidth');
        wireSwitchRange('sw-trackHeight', 'trackHeight');
        wireSwitchRange('sw-thumbWidth', 'thumbWidth');
        wireSwitchRange('sw-thumbHeight', 'thumbHeight');
        wireSwitchRange('sw-thumbRadius', 'thumbRadius');
        wireSwitchRange('sw-refractiveIndex', 'refractiveIndex');
        wireSwitchRange('sw-glassThickness', 'glassThickness');
        wireSwitchRange('sw-bezelWidth', 'bezelWidth');
        wireSwitchRange('sw-iconSize', 'iconSize', true);
        wireSwitchRange('sw-refractionScale', 'refractionScale', true);
        wireSwitchRange('sw-specularAlpha', 'specularAlpha', true);

        document.getElementById('sw-iconOff').addEventListener('input', function () {
            switchOpts.iconOff = this.value;
            switchInstance?.updateOptions({ iconOff: this.value });
        });
        document.getElementById('sw-iconOn').addEventListener('input', function () {
            switchOpts.iconOn = this.value;
            switchInstance?.updateOptions({ iconOn: this.value });
        });
        document.getElementById('sw-trackLabelOff').addEventListener('input', function () {
            switchOpts.trackLabelOff = this.value;
            switchInstance?.updateOptions({ trackLabelOff: this.value });
        });
        document.getElementById('sw-trackLabelOn').addEventListener('input', function () {
            switchOpts.trackLabelOn = this.value;
            switchInstance?.updateOptions({ trackLabelOn: this.value });
        });
        document.getElementById('sw-iconColorOff').addEventListener('input', function () {
            switchOpts.iconColorOff = this.value;
            switchInstance?.updateOptions({ iconColorOff: this.value });
        });
        document.getElementById('sw-iconColorOn').addEventListener('input', function () {
            switchOpts.iconColorOn = this.value;
            switchInstance?.updateOptions({ iconColorOn: this.value });
        });
        document.getElementById('sw-colorOn').addEventListener('input', function () {
            const rgba = [...hexToRgbArr(this.value), 0.5];
            switchOpts.colorOn = rgba;
            switchInstance?.updateOptions({ colorOn: rgba });
        });
        document.getElementById('sw-thumbColor').addEventListener('input', function () {
            switchOpts.thumbColor = this.value;
            switchInstance?.updateOptions({ thumbColor: this.value });
        });
        document.getElementById('sw-checked').addEventListener('click', function () {
            this.classList.toggle('on');
            const next = this.classList.contains('on');
            switchOpts.checked = next;
            switchInstance?.setChecked(next);
            log(`switch → ${next ? 'ON' : 'OFF'}`, 'commit');
        });

        // ── Segmented controls ───────────────────────────────────────
        function wireComponentRange(id, opts, getInstance, rebuildFn, debounceKey, key, live = false) {
            const ctrl = document.getElementById(id);
            if (!ctrl) return;
            const input = ctrl.querySelector('input[type=range]');
            input?.addEventListener('input', () => {
                const val = parseFloat(input.value);
                opts[key] = val;
                const inst = getInstance();
                if (live && inst && typeof inst.updateOptions === 'function') {
                    inst.updateOptions({ [key]: val });
                } else {
                    debounce(debounceKey, rebuildFn, 280);
                }
            });
        }

        wireComponentRange('seg-height', segmentedOpts, () => segmentedInstance, initSegmented, 'segmented', 'height', true);
        wireComponentRange('seg-padding', segmentedOpts, () => segmentedInstance, initSegmented, 'segmented', 'padding', true);
        wireComponentRange('seg-gap', segmentedOpts, () => segmentedInstance, initSegmented, 'segmented', 'gap', true);
        wireComponentRange('seg-thumbStretch', segmentedOpts, () => segmentedInstance, initSegmented, 'segmented', 'thumbStretch', true);
        wireComponentRange('seg-refractiveIndex', segmentedOpts, () => segmentedInstance, initSegmented, 'segmented', 'refractiveIndex', true);
        wireComponentRange('seg-glassThickness', segmentedOpts, () => segmentedInstance, initSegmented, 'segmented', 'glassThickness', true);
        wireComponentRange('seg-bezelWidth', segmentedOpts, () => segmentedInstance, initSegmented, 'segmented', 'bezelWidth', true);
        wireComponentRange('seg-refractionScale', segmentedOpts, () => segmentedInstance, initSegmented, 'segmented', 'refractionScale', true);
        wireComponentRange('seg-specularAlpha', segmentedOpts, () => segmentedInstance, initSegmented, 'segmented', 'specularAlpha', true);
        wireComponentRange('seg-aberration', segmentedOpts, () => segmentedInstance, initSegmented, 'segmented', 'aberration', true);

        document.getElementById('seg-accentColor')?.addEventListener('input', function () {
            segmentedOpts.accentColor = this.value;
            segmentedInstance?.updateOptions({ accentColor: this.value });
        });
        document.getElementById('seg-itemSet')?.querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('seg-itemSet').querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const items = SEGMENTED_PRESET_ITEMS[btn.dataset.val] || SEGMENTED_PRESET_ITEMS['3'];
                segmentedOpts.items = items;
                segmentedOpts.value = items[0].id;
                segmentedInstance?.updateOptions({ items, value: items[0].id });
            });
        });
        document.getElementById('seg-solidRest')?.addEventListener('click', function () {
            this.classList.toggle('on');
            const enabled = this.classList.contains('on');
            segmentedOpts.thumbColor = enabled ? (document.getElementById('seg-thumbColor')?.value || '#ffffff') : undefined;
            segmentedInstance?.updateOptions({ thumbColor: segmentedOpts.thumbColor });
        });
        document.getElementById('seg-thumbColor')?.addEventListener('input', function () {
            if (document.getElementById('seg-solidRest')?.classList.contains('on')) {
                segmentedOpts.thumbColor = this.value;
                segmentedInstance?.updateOptions({ thumbColor: this.value });
            }
        });

        // ── Dock controls ────────────────────────────────────────────
        wireComponentRange('dk-itemSize', dockOpts, () => dockInstance, initDock, 'dock', 'itemSize', true);
        wireComponentRange('dk-gap', dockOpts, () => dockInstance, initDock, 'dock', 'gap', true);
        wireComponentRange('dk-magnification', dockOpts, () => dockInstance, initDock, 'dock', 'magnification', true);
        wireComponentRange('dk-magnifyRadius', dockOpts, () => dockInstance, initDock, 'dock', 'magnifyRadius', true);
        wireComponentRange('dk-refractiveIndex', dockOpts, () => dockInstance, initDock, 'dock', 'refractiveIndex', true);
        wireComponentRange('dk-glassThickness', dockOpts, () => dockInstance, initDock, 'dock', 'glassThickness', true);
        wireComponentRange('dk-bezelWidth', dockOpts, () => dockInstance, initDock, 'dock', 'bezelWidth', true);
        wireComponentRange('dk-refractionScale', dockOpts, () => dockInstance, initDock, 'dock', 'refractionScale', true);
        wireComponentRange('dk-specularAlpha', dockOpts, () => dockInstance, initDock, 'dock', 'specularAlpha', true);
        wireComponentRange('dk-aberration', dockOpts, () => dockInstance, initDock, 'dock', 'aberration', true);

        document.getElementById('dk-magneticSnap')?.addEventListener('click', function () {
            this.classList.toggle('on');
            dockOpts.magneticSnap = this.classList.contains('on');
            dockInstance?.updateOptions({ magneticSnap: dockOpts.magneticSnap });
        });
        document.getElementById('dk-showLabels')?.addEventListener('click', function () {
            this.classList.toggle('on');
            dockOpts.showLabels = this.classList.contains('on');
            dockInstance?.updateOptions({ showLabels: dockOpts.showLabels });
        });
        document.getElementById('dk-accentColor')?.addEventListener('input', function () {
            dockOpts.accentColor = this.value;
            dockInstance?.updateOptions({ accentColor: this.value });
        });

        // ── Menu controls ────────────────────────────────────────────
        wireComponentRange('mn-triggerWidth', menuOpts, () => menuInstance, initMenu, 'menu', 'triggerWidth', true);
        wireComponentRange('mn-menuWidth', menuOpts, () => menuInstance, initMenu, 'menu', 'menuWidth', true);
        wireComponentRange('mn-menuRadius', menuOpts, () => menuInstance, initMenu, 'menu', 'menuRadius', true);
        wireComponentRange('mn-staggerMs', menuOpts, () => menuInstance, initMenu, 'menu', 'staggerMs', true);
        wireComponentRange('mn-refractiveIndex', menuOpts, () => menuInstance, initMenu, 'menu', 'refractiveIndex', true);
        wireComponentRange('mn-glassThickness', menuOpts, () => menuInstance, initMenu, 'menu', 'glassThickness', true);
        wireComponentRange('mn-bezelWidth', menuOpts, () => menuInstance, initMenu, 'menu', 'bezelWidth', true);
        wireComponentRange('mn-refractionScale', menuOpts, () => menuInstance, initMenu, 'menu', 'refractionScale', true);
        wireComponentRange('mn-specularAlpha', menuOpts, () => menuInstance, initMenu, 'menu', 'specularAlpha', true);
        wireComponentRange('mn-aberration', menuOpts, () => menuInstance, initMenu, 'menu', 'aberration', true);

        document.getElementById('mn-open')?.addEventListener('click', function () {
            this.classList.toggle('on');
            const next = this.classList.contains('on');
            menuOpts.open = next;
            if (next) menuInstance?.open();
            else menuInstance?.close();
        });
        document.getElementById('mn-triggerLabel')?.addEventListener('input', function () {
            menuOpts.triggerLabel = this.value || 'Actions';
            menuInstance?.updateOptions({ triggerLabel: menuOpts.triggerLabel });
        });
        document.getElementById('mn-align')?.querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('mn-align').querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                menuOpts.align = btn.dataset.val;
                menuInstance?.updateOptions({ align: menuOpts.align });
            });
        });
        document.getElementById('mn-accentColor')?.addEventListener('input', function () {
            menuOpts.accentColor = this.value;
            menuInstance?.updateOptions({ accentColor: this.value });
        });

        // ── Input controls ───────────────────────────────────────────
        wireComponentRange('in-width', inputOpts, () => inputInstance, initInput, 'input', 'width', true);
        wireComponentRange('in-height', inputOpts, () => inputInstance, initInput, 'input', 'height', true);
        wireComponentRange('in-focusScale', inputOpts, () => inputInstance, initInput, 'input', 'focusScale', true);
        wireComponentRange('in-focusSpecularBoost', inputOpts, () => inputInstance, initInput, 'input', 'focusSpecularBoost', true);
        wireComponentRange('in-refractiveIndex', inputOpts, () => inputInstance, initInput, 'input', 'refractiveIndex', true);
        wireComponentRange('in-glassThickness', inputOpts, () => inputInstance, initInput, 'input', 'glassThickness', true);
        wireComponentRange('in-bezelWidth', inputOpts, () => inputInstance, initInput, 'input', 'bezelWidth', true);
        wireComponentRange('in-refractionScale', inputOpts, () => inputInstance, initInput, 'input', 'refractionScale', true);
        wireComponentRange('in-specularAlpha', inputOpts, () => inputInstance, initInput, 'input', 'specularAlpha', true);
        wireComponentRange('in-aberration', inputOpts, () => inputInstance, initInput, 'input', 'aberration', true);

        document.getElementById('in-placeholder')?.addEventListener('input', function () {
            inputOpts.placeholder = this.value;
            inputInstance?.updateOptions({ placeholder: this.value });
        });
        document.getElementById('in-shortcutHint')?.addEventListener('input', function () {
            inputOpts.shortcutHint = this.value;
            inputInstance?.updateOptions({ shortcutHint: this.value });
        });
        document.getElementById('in-clearable')?.addEventListener('click', function () {
            this.classList.toggle('on');
            inputOpts.clearable = this.classList.contains('on');
            inputInstance?.updateOptions({ clearable: inputOpts.clearable });
        });
        document.getElementById('in-disabled')?.addEventListener('click', function () {
            this.classList.toggle('on');
            inputOpts.disabled = this.classList.contains('on');
            inputInstance?.updateOptions({ disabled: inputOpts.disabled });
        });
        document.getElementById('in-accentColor')?.addEventListener('input', function () {
            inputOpts.accentColor = this.value;
            inputInstance?.updateOptions({ accentColor: this.value });
        });

        // ── Knob controls ────────────────────────────────────────────
        wireComponentRange('kn-value', knobOpts, () => knobInstance, initKnob, 'knob', 'value', true);
        wireComponentRange('kn-size', knobOpts, () => knobInstance, initKnob, 'knob', 'size', true);
        wireComponentRange('kn-tickCount', knobOpts, () => knobInstance, initKnob, 'knob', 'tickCount', true);
        wireComponentRange('kn-refractiveIndex', knobOpts, () => knobInstance, initKnob, 'knob', 'refractiveIndex', true);
        wireComponentRange('kn-glassThickness', knobOpts, () => knobInstance, initKnob, 'knob', 'glassThickness', true);
        wireComponentRange('kn-bezelWidth', knobOpts, () => knobInstance, initKnob, 'knob', 'bezelWidth', true);
        wireComponentRange('kn-refractionScale', knobOpts, () => knobInstance, initKnob, 'knob', 'refractionScale', true);
        wireComponentRange('kn-specularAlpha', knobOpts, () => knobInstance, initKnob, 'knob', 'specularAlpha', true);
        wireComponentRange('kn-aberration', knobOpts, () => knobInstance, initKnob, 'knob', 'aberration', true);

        document.getElementById('kn-label')?.addEventListener('input', function () {
            knobOpts.label = this.value;
            knobInstance?.updateOptions({ label: this.value });
        });
        document.getElementById('kn-unit')?.addEventListener('input', function () {
            knobOpts.unit = this.value;
            knobInstance?.updateOptions({ unit: this.value });
        });
        document.getElementById('kn-showTicks')?.addEventListener('click', function () {
            this.classList.toggle('on');
            knobOpts.showTicks = this.classList.contains('on');
            knobInstance?.updateOptions({ showTicks: knobOpts.showTicks });
        });
        document.getElementById('kn-showValue')?.addEventListener('click', function () {
            this.classList.toggle('on');
            knobOpts.showValue = this.classList.contains('on');
            knobInstance?.updateOptions({ showValue: knobOpts.showValue });
        });
        document.getElementById('kn-accentColor')?.addEventListener('input', function () {
            knobOpts.accentColor = this.value;
            knobInstance?.updateOptions({ accentColor: this.value });
        });
        document.getElementById('kn-solidRest')?.addEventListener('click', function () {
            this.classList.toggle('on');
            const enabled = this.classList.contains('on');
            knobOpts.thumbColor = enabled ? (document.getElementById('kn-thumbColor')?.value || '#ffffff') : undefined;
            knobInstance?.updateOptions({ thumbColor: knobOpts.thumbColor });
        });
        document.getElementById('kn-thumbColor')?.addEventListener('input', function () {
            if (document.getElementById('kn-solidRest')?.classList.contains('on')) {
                knobOpts.thumbColor = this.value;
                knobInstance?.updateOptions({ thumbColor: this.value });
            }
        });

        // ── Button controls ──────────────────────────────────────────
        wireComponentRange('bt-pressScale', buttonOpts, () => buttonInstance, initButton, 'button', 'pressScale', true);
        wireComponentRange('bt-hoverScale', buttonOpts, () => buttonInstance, initButton, 'button', 'hoverScale', true);
        wireComponentRange('bt-refractiveIndex', buttonOpts, () => buttonInstance, initButton, 'button', 'refractiveIndex', true);
        wireComponentRange('bt-glassThickness', buttonOpts, () => buttonInstance, initButton, 'button', 'glassThickness', true);
        wireComponentRange('bt-bezelWidth', buttonOpts, () => buttonInstance, initButton, 'button', 'bezelWidth', true);
        wireComponentRange('bt-refractionScale', buttonOpts, () => buttonInstance, initButton, 'button', 'refractionScale', true);
        wireComponentRange('bt-specularAlpha', buttonOpts, () => buttonInstance, initButton, 'button', 'specularAlpha', true);
        wireComponentRange('bt-aberration', buttonOpts, () => buttonInstance, initButton, 'button', 'aberration', true);

        document.getElementById('bt-label')?.addEventListener('input', function () {
            buttonOpts.label = this.value || 'Refract';
            buttonInstance?.setLabel(buttonOpts.label);
        });
        document.getElementById('bt-variant')?.querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('bt-variant').querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                buttonOpts.variant = btn.dataset.val;
                buttonInstance?.updateOptions({ variant: buttonOpts.variant });
            });
        });
        document.getElementById('bt-size')?.querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('bt-size').querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                buttonOpts.size = btn.dataset.val;
                buttonInstance?.updateOptions({ size: buttonOpts.size });
            });
        });
        document.getElementById('bt-pill')?.addEventListener('click', function () {
            this.classList.toggle('on');
            buttonOpts.pill = this.classList.contains('on');
            buttonInstance?.updateOptions({ pill: buttonOpts.pill });
        });
        document.getElementById('bt-ripple')?.addEventListener('click', function () {
            this.classList.toggle('on');
            buttonOpts.ripple = this.classList.contains('on');
            buttonInstance?.updateOptions({ ripple: buttonOpts.ripple });
        });
        document.getElementById('bt-loading')?.addEventListener('click', function () {
            this.classList.toggle('on');
            buttonOpts.loading = this.classList.contains('on');
            buttonInstance?.setLoading(buttonOpts.loading);
        });
        document.getElementById('bt-disabled')?.addEventListener('click', function () {
            this.classList.toggle('on');
            buttonOpts.disabled = this.classList.contains('on');
            buttonInstance?.setDisabled(buttonOpts.disabled);
        });
        document.getElementById('bt-accentColor')?.addEventListener('input', function () {
            buttonOpts.accentColor = this.value;
            buttonInstance?.updateOptions({ accentColor: this.value });
        });
        document.getElementById('btn-stage-ripple')?.addEventListener('click', () => {
            buttonInstance?.triggerRipple();
        });
        document.getElementById('btn-stage-loading')?.addEventListener('click', () => {
            if (!buttonInstance) return;
            buttonOpts.loading = true;
            document.getElementById('bt-loading')?.classList.add('on');
            buttonInstance.setLoading(true);
            setTimeout(() => {
                buttonOpts.loading = false;
                document.getElementById('bt-loading')?.classList.remove('on');
                buttonInstance?.setLoading(false);
            }, 1800);
        });

        // ── Actions Showcase Controls (Split Action & Slide Confirm) ─
        document.getElementById('btn-split-toggle')?.addEventListener('click', () => {
            splitActionInstance?.toggle('pill');
        });
        document.getElementById('sa-label')?.addEventListener('input', function () {
            splitActionOpts.label = this.value || 'Merge Optics';
            if (splitActionInstance) splitActionInstance.updateOptions({ label: splitActionOpts.label });
            else initActionsShowcase();
        });
        document.getElementById('sa-mergedLabel')?.addEventListener('input', function () {
            splitActionOpts.mergedLabel = this.value || 'Merged';
            if (splitActionInstance) splitActionInstance.updateOptions({ mergedLabel: splitActionOpts.mergedLabel });
            else initActionsShowcase();
        });
        document.getElementById('sa-variant')?.querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('sa-variant').querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                splitActionOpts.variant = btn.dataset.val;
                if (splitActionInstance) splitActionInstance.updateOptions({ variant: splitActionOpts.variant });
                else initActionsShowcase();
            });
        });
        document.getElementById('sa-autoReset')?.addEventListener('click', function () {
            this.classList.toggle('on');
            splitActionOpts.autoResetMs = this.classList.contains('on') ? 1600 : 0;
            if (splitActionInstance) splitActionInstance.updateOptions({ autoResetMs: splitActionOpts.autoResetMs });
            else initActionsShowcase();
        });
        wireComponentRange('sa-gap', splitActionOpts, () => splitActionInstance, initActionsShowcase, 'actions', 'gap', true);
        wireComponentRange('sa-refractiveIndex', splitActionOpts, () => splitActionInstance, initActionsShowcase, 'actions', 'refractiveIndex', true);

        document.getElementById('sc-label')?.addEventListener('input', function () {
            slideConfirmOpts.label = this.value || 'Slide to turn off alarm';
            if (slideConfirmInstance) slideConfirmInstance.updateOptions({ label: slideConfirmOpts.label });
            else initActionsShowcase();
        });
        document.getElementById('sc-alarmTime')?.addEventListener('input', function () {
            slideConfirmOpts.alarmTime = this.value || '07:00 AM';
            if (slideConfirmInstance) slideConfirmInstance.updateOptions({ alarmTime: slideConfirmOpts.alarmTime });
            else initActionsShowcase();
        });
        document.getElementById('sc-thumbColor')?.addEventListener('input', function () {
            slideConfirmOpts.thumbColor = this.value;
            if (slideConfirmInstance) slideConfirmInstance.updateOptions({ thumbColor: slideConfirmOpts.thumbColor });
            else initActionsShowcase();
        });
        document.getElementById('sc-accentColor')?.addEventListener('input', function () {
            slideConfirmOpts.accentColor = this.value;
            if (slideConfirmInstance) slideConfirmInstance.updateOptions({ accentColor: slideConfirmOpts.accentColor });
            else initActionsShowcase();
        });
        document.getElementById('btn-sc-reset-panel')?.addEventListener('click', () => {
            slideConfirmInstance?.reset();
        });
        wireComponentRange('sc-width', slideConfirmOpts, () => slideConfirmInstance, initActionsShowcase, 'actions', 'width', true);
        wireComponentRange('sc-threshold', slideConfirmOpts, () => slideConfirmInstance, initActionsShowcase, 'actions', 'threshold', true);

        // ── Menus Suite Controls (Select, Drop Down & Popover) ────────
        function updateMenuSuiteLive(patch) {
            let updated = false;
            if (selectMenuInstance && typeof selectMenuInstance.updateOptions === 'function') {
                selectMenuInstance.updateOptions(patch);
                updated = true;
            }
            if (dropdownMenuInstance && typeof dropdownMenuInstance.updateOptions === 'function') {
                dropdownMenuInstance.updateOptions(patch);
                updated = true;
            }
            if (popoverMenuInstance && typeof popoverMenuInstance.updateOptions === 'function') {
                popoverMenuInstance.updateOptions(patch);
                updated = true;
            }
            if (!updated) initMenusShowcase();
        }
        function wireMenuSuiteRange(id, key) {
            const ctrl = document.getElementById(id);
            if (!ctrl) return;
            const input = ctrl.querySelector('input[type=range]');
            input?.addEventListener('input', () => {
                const val = parseFloat(input.value);
                menuSuiteOpts[key] = val;
                updateMenuSuiteLive({ [key]: val });
            });
        }
        document.getElementById('ms-ddAlign')?.querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('ms-ddAlign').querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                menuSuiteOpts.align = btn.dataset.val;
                if (dropdownMenuInstance) dropdownMenuInstance.updateOptions({ align: menuSuiteOpts.align });
                else initMenusShowcase();
            });
        });
        document.getElementById('ms-popPlacement')?.querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('ms-popPlacement').querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                menuSuiteOpts.placement = btn.dataset.val;
                if (popoverMenuInstance) popoverMenuInstance.updateOptions({ placement: menuSuiteOpts.placement });
                else initMenusShowcase();
            });
        });
        document.getElementById('ms-accentColor')?.addEventListener('input', function () {
            menuSuiteOpts.accentColor = this.value;
            updateMenuSuiteLive({ accentColor: menuSuiteOpts.accentColor });
        });
        wireMenuSuiteRange('ms-refractiveIndex', 'refractiveIndex');
        wireMenuSuiteRange('ms-refractionScale', 'refractionScale');
        wireMenuSuiteRange('ms-aberration', 'aberration');

        // ── Toast controls ───────────────────────────────────────────
        wireComponentRange('ts-maxVisible', toastOpts, () => toastInstance, initToast, 'toast', 'maxVisible', true);
        wireComponentRange('ts-duration', toastOpts, () => toastInstance, initToast, 'toast', 'duration', true);
        wireComponentRange('ts-width', toastOpts, () => toastInstance, initToast, 'toast', 'width', true);
        wireComponentRange('ts-refractiveIndex', toastOpts, () => toastInstance, initToast, 'toast', 'refractiveIndex', true);
        wireComponentRange('ts-glassThickness', toastOpts, () => toastInstance, initToast, 'toast', 'glassThickness', true);
        wireComponentRange('ts-bezelWidth', toastOpts, () => toastInstance, initToast, 'toast', 'bezelWidth', true);
        wireComponentRange('ts-refractionScale', toastOpts, () => toastInstance, initToast, 'toast', 'refractionScale', true);
        wireComponentRange('ts-specularAlpha', toastOpts, () => toastInstance, initToast, 'toast', 'specularAlpha', true);
        wireComponentRange('ts-aberration', toastOpts, () => toastInstance, initToast, 'toast', 'aberration', true);

        document.getElementById('ts-title')?.addEventListener('input', function () {
            toastCopyOpts.title = this.value;
        });
        document.getElementById('ts-detail')?.addEventListener('input', function () {
            toastCopyOpts.detail = this.value;
        });
        document.getElementById('ts-badge')?.addEventListener('input', function () {
            toastCopyOpts.badge = this.value;
        });
        document.getElementById('ts-placement')?.querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('ts-placement').querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                toastOpts.placement = btn.dataset.val;
                toastInstance?.updateOptions({ placement: toastOpts.placement });
            });
        });
        document.getElementById('ts-position')?.querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('ts-position').querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                toastOpts.position = btn.dataset.val;
                toastInstance?.updateOptions({ position: toastOpts.position });
            });
        });
        document.getElementById('ts-pauseOnHover')?.addEventListener('click', function () {
            this.classList.toggle('on');
            toastOpts.pauseOnHover = this.classList.contains('on');
            toastInstance?.updateOptions({ pauseOnHover: toastOpts.pauseOnHover });
        });
        document.getElementById('ts-accentColor')?.addEventListener('input', function () {
            toastOpts.accentColor = this.value;
            toastInstance?.updateOptions({ accentColor: this.value });
        });
        document.querySelectorAll('#tab-toast [data-spawn-tone]').forEach(btn => {
            btn.addEventListener('click', () => {
                spawnDemoToast(btn.dataset.spawnTone || 'info');
            });
        });
        document.getElementById('btn-toast-clear')?.addEventListener('click', () => {
            toastInstance?.clear();
            log('toast stack cleared', 'warn');
        });

        // ── Modal controls ───────────────────────────────────────────
        wireComponentRange('md-scrimOpacity', modalOpts, () => modalInstance, initModal, 'modal', 'scrimOpacity', true);
        wireComponentRange('md-borderRadius', modalOpts, () => modalInstance, initModal, 'modal', 'borderRadius', true);
        wireComponentRange('md-refractiveIndex', modalOpts, () => modalInstance, initModal, 'modal', 'refractiveIndex', true);
        wireComponentRange('md-glassThickness', modalOpts, () => modalInstance, initModal, 'modal', 'glassThickness', true);
        wireComponentRange('md-bezelWidth', modalOpts, () => modalInstance, initModal, 'modal', 'bezelWidth', true);
        wireComponentRange('md-refractionScale', modalOpts, () => modalInstance, initModal, 'modal', 'refractionScale', true);
        wireComponentRange('md-specularAlpha', modalOpts, () => modalInstance, initModal, 'modal', 'specularAlpha', true);
        wireComponentRange('md-aberration', modalOpts, () => modalInstance, initModal, 'modal', 'aberration', true);

        document.getElementById('md-open')?.addEventListener('click', function () {
            this.classList.toggle('on');
            const next = this.classList.contains('on');
            if (next) modalInstance?.open();
            else modalInstance?.close();
        });
        document.getElementById('md-title')?.addEventListener('input', function () {
            modalOpts.title = this.value || 'Optical Calibration';
            modalInstance?.updateOptions({ title: modalOpts.title });
        });
        document.getElementById('md-badge')?.addEventListener('input', function () {
            modalOpts.badge = this.value;
            modalInstance?.updateOptions({ badge: modalOpts.badge });
        });
        document.getElementById('md-size')?.querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('md-size').querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                modalOpts.size = btn.dataset.val;
                modalInstance?.updateOptions({ size: modalOpts.size });
            });
        });
        document.getElementById('md-placement')?.querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('md-placement').querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                modalOpts.placement = btn.dataset.val;
                initModal();
            });
        });
        document.getElementById('md-closeOnBackdrop')?.addEventListener('click', function () {
            this.classList.toggle('on');
            modalOpts.closeOnBackdrop = this.classList.contains('on');
            modalInstance?.updateOptions({ closeOnBackdrop: modalOpts.closeOnBackdrop });
        });
        document.getElementById('md-closeOnEscape')?.addEventListener('click', function () {
            this.classList.toggle('on');
            modalOpts.closeOnEscape = this.classList.contains('on');
            modalInstance?.updateOptions({ closeOnEscape: modalOpts.closeOnEscape });
        });
        document.getElementById('md-accentColor')?.addEventListener('input', function () {
            modalOpts.accentColor = this.value;
            modalInstance?.updateOptions({ accentColor: this.value });
        });

        // ── Stage Backdrop Switcher ──────────────────────────────────
        const backdropDropdownEl = document.getElementById('backdrop-dropdown');
        const backdropDropdownTrigger = document.getElementById('btn-backdrop-dropdown');
        const backdropDropdownMenu = document.getElementById('backdrop-dropdown-menu');
        const setBackdropDropdownOpen = (open) => {
            if (!backdropDropdownEl || !backdropDropdownTrigger || !backdropDropdownMenu) return;
            backdropDropdownEl.classList.toggle('is-open', open);
            backdropDropdownMenu.hidden = !open;
            backdropDropdownTrigger.setAttribute('aria-expanded', String(open));
        };
        backdropDropdownTrigger?.addEventListener('click', (e) => {
            e.stopPropagation();
            setBackdropDropdownOpen(Boolean(backdropDropdownMenu?.hidden));
        });
        document.querySelectorAll('#backdrop-dropdown-menu .backdrop-dropdown-item[data-backdrop]').forEach((item) => {
            item.addEventListener('click', () => {
                setStageBackdrop(item.dataset.backdrop);
                setBackdropDropdownOpen(false);
            });
        });
        document.addEventListener('click', (e) => {
            if (backdropDropdownMenu && !backdropDropdownMenu.hidden && !e.target.closest?.('#backdrop-dropdown')) {
                setBackdropDropdownOpen(false);
            }
        });
        document.addEventListener('keydown', (e) => {
            if (!backdropDropdownMenu || backdropDropdownMenu.hidden) return;
            if (e.key === 'Escape') {
                setBackdropDropdownOpen(false);
                backdropDropdownTrigger?.focus();
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                const items = Array.from(backdropDropdownMenu.querySelectorAll('.backdrop-dropdown-item'));
                if (!items.length) return;
                e.preventDefault();
                const cur = items.indexOf(document.activeElement);
                const next = e.key === 'ArrowDown'
                    ? (cur + 1) % items.length
                    : (cur - 1 + items.length) % items.length;
                items[next].focus();
            }
        });
        document.querySelectorAll('#stage-backdrop-bar .backdrop-btn[data-backdrop]').forEach(btn => {
            btn.addEventListener('click', () => {
                setStageBackdrop(btn.dataset.backdrop);
            });
        });
        const backdropFileInput = document.getElementById('backdrop-image-file');
        const backdropClearCustomBtn = document.getElementById('btn-backdrop-clear-custom');
        const backdropDropOverlay = document.getElementById('backdrop-drop-overlay');
        let backdropDragDepth = 0;

        function applyCustomBackdropFile(file) {
            if (!file) return;
            const validation = validateCustomBackdropFile(file);
            if (!validation.ok) {
                showToast({
                    tone: 'warning',
                    title: 'Unsupported backdrop file',
                    detail: validation.reason,
                    duration: 3600,
                });
                log(`backdrop upload rejected → ${file.name || 'file'}`, 'warn');
                return;
            }
            if (customBackdropObjectUrl) {
                URL.revokeObjectURL(customBackdropObjectUrl);
            }
            customBackdropObjectUrl = URL.createObjectURL(file);
            customBackdropFilename = file.name || 'Custom image';
            document.documentElement.style.setProperty('--lg-custom-wallpaper', `url("${customBackdropObjectUrl}")`);
            if (backdropClearCustomBtn) {
                backdropClearCustomBtn.hidden = false;
                backdropClearCustomBtn.textContent = `Clear custom (${customBackdropFilename.slice(0, 18)}${customBackdropFilename.length > 18 ? '…' : ''})`;
            }
            setStageBackdrop('image', { silent: true });
            LiquidGlass.refreshLive();
            updateA11yContrastReadout();
            showToast({
                tone: 'success',
                title: 'Custom backdrop applied',
                badge: 'Image',
                detail: customBackdropFilename,
                duration: 2600,
            });
            log(`backdrop image → ${customBackdropFilename}`, 'commit');
        }

        function clearCustomBackdrop() {
            if (customBackdropObjectUrl) {
                URL.revokeObjectURL(customBackdropObjectUrl);
                customBackdropObjectUrl = null;
            }
            customBackdropFilename = null;
            document.documentElement.style.removeProperty('--lg-custom-wallpaper');
            if (backdropClearCustomBtn) {
                backdropClearCustomBtn.hidden = true;
                backdropClearCustomBtn.textContent = 'Clear custom image';
            }
            setStageBackdrop(DEFAULT_STAGE_BACKDROP_MODE, { silent: true });
            LiquidGlass.refreshLive();
            updateA11yContrastReadout();
            showToast({
                tone: 'info',
                title: 'Custom backdrop cleared',
                detail: `Restored ${STAGE_BACKDROP_PRESETS[DEFAULT_STAGE_BACKDROP_MODE]?.label || 'Default Studio'}.`,
                duration: 2400,
            });
            log('backdrop image → cleared', 'commit');
        }

        function setBackdropDropOverlayVisible(visible) {
            if (!backdropDropOverlay) return;
            backdropDropOverlay.hidden = !visible;
            backdropDropOverlay.setAttribute('aria-hidden', String(!visible));
        }

        function isFileDragEvent(e) {
            const types = e.dataTransfer?.types;
            if (!types) return false;
            return Array.from(types).includes('Files');
        }

        document.getElementById('btn-backdrop-upload')?.addEventListener('click', () => {
            backdropFileInput?.click();
        });
        document.getElementById('btn-backdrop-upload-menu')?.addEventListener('click', () => {
            setBackdropDropdownOpen(false);
            backdropFileInput?.click();
        });
        backdropClearCustomBtn?.addEventListener('click', () => {
            setBackdropDropdownOpen(false);
            clearCustomBackdrop();
        });
        backdropFileInput?.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (file) applyCustomBackdropFile(file);
            e.target.value = '';
        });

        window.addEventListener('dragenter', (e) => {
            if (!isFileDragEvent(e)) return;
            e.preventDefault();
            backdropDragDepth += 1;
            setBackdropDropOverlayVisible(true);
        });
        window.addEventListener('dragover', (e) => {
            if (!isFileDragEvent(e)) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        });
        window.addEventListener('dragleave', (e) => {
            if (!isFileDragEvent(e)) return;
            backdropDragDepth = Math.max(0, backdropDragDepth - 1);
            if (backdropDragDepth === 0 || e.relatedTarget === null) {
                backdropDragDepth = 0;
                setBackdropDropOverlayVisible(false);
            }
        });
        window.addEventListener('drop', (e) => {
            if (!isFileDragEvent(e)) return;
            e.preventDefault();
            backdropDragDepth = 0;
            setBackdropDropOverlayVisible(false);
            const file = e.dataTransfer?.files?.[0];
            if (file) applyCustomBackdropFile(file);
        });
        let playgroundModulesReady = false;

        window.addEventListener('keydown', (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && activeTab === 'input') {
                e.preventDefault();
                inputInstance?.focus();
            }
        });

        // bindPanelRange imported from ./modules/domUtils.js

        // Stocks workspace moved to lazy ./modules/stocksWorkspace.js
        // ═══════════════════════════════════════════════════════════════
        // TAB NAVIGATION
        // ═══════════════════════════════════════════════════════════════

        const navGroups = Array.from(document.querySelectorAll('#main-tabs .nav-group'));

        function closeAllNavMenus(exceptGroup = null) {
            navGroups.forEach(group => {
                if (group === exceptGroup) return;
                const trigger = group.querySelector('.nav-group-trigger');
                const menu = group.querySelector('.nav-group-menu');
                if (trigger) trigger.setAttribute('aria-expanded', 'false');
                if (menu) menu.hidden = true;
            });
        }

        function syncNavGroupIndicators(selectedBtn) {
            navGroups.forEach(group => {
                const owner = group.contains(selectedBtn);
                group.classList.toggle('has-active', owner);
                const sep = group.querySelector('.nav-group-active-sep');
                const activeLbl = group.querySelector('.nav-group-active-label');
                if (owner) {
                    if (sep) sep.hidden = false;
                    if (activeLbl) {
                        activeLbl.textContent = selectedBtn.textContent.trim();
                        activeLbl.hidden = false;
                    }
                } else {
                    if (sep) sep.hidden = true;
                    if (activeLbl) {
                        activeLbl.textContent = '';
                        activeLbl.hidden = true;
                    }
                }
            });
        }

        navGroups.forEach(group => {
            const trigger = group.querySelector('.nav-group-trigger');
            const menu = group.querySelector('.nav-group-menu');
            const items = Array.from(menu?.querySelectorAll('.tab-btn') || []);
            if (!trigger || !menu) return;

            const openMenu = (focusTarget = 'active') => {
                closeAllNavMenus(group);
                menu.hidden = false;
                trigger.setAttribute('aria-expanded', 'true');
                if (items.length) {
                    const idx =
                        focusTarget === 'last'
                            ? items.length - 1
                            : focusTarget === 'first'
                                ? 0
                                : Math.max(0, items.findIndex(el => el.classList.contains('active')));
                    items[idx]?.focus({ preventScroll: true });
                }
            };

            trigger.addEventListener('click', (e) => {
                e.stopPropagation();
                const isOpen = trigger.getAttribute('aria-expanded') === 'true';
                if (isOpen) closeAllNavMenus();
                else openMenu('active');
            });

            trigger.addEventListener('keydown', (e) => {
                if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openMenu('first');
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    openMenu('last');
                } else if (e.key === 'Escape') {
                    closeAllNavMenus();
                }
            });

            menu.addEventListener('keydown', (e) => {
                const cur = items.indexOf(document.activeElement);
                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    items[(cur + 1 + items.length) % items.length]?.focus({ preventScroll: true });
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    items[(cur - 1 + items.length) % items.length]?.focus({ preventScroll: true });
                } else if (e.key === 'Home') {
                    e.preventDefault();
                    items[0]?.focus({ preventScroll: true });
                } else if (e.key === 'End') {
                    e.preventDefault();
                    items[items.length - 1]?.focus({ preventScroll: true });
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    closeAllNavMenus();
                    trigger.focus({ preventScroll: true });
                } else if (e.key === 'Tab') {
                    closeAllNavMenus();
                }
            });
        });

        document.addEventListener('click', (e) => {
            if (!e.target.closest?.('#main-tabs')) {
                closeAllNavMenus();
            }
        });

        async function ensureTabInitialized(tabId) {
            if (lazyTabInitialized.has(tabId)) return false;
            switch (tabId) {
                case 'slider':
                    initSlider();
                    break;
                case 'switch':
                    initSwitch();
                    break;
                case 'segmented':
                    initSegmented();
                    break;
                case 'dock':
                    initDock();
                    break;
                case 'input':
                    initInput();
                    break;
                case 'knob':
                    initKnob();
                    break;
                case 'button':
                    initButton();
                    initActionsShowcase();
                    break;
                case 'menus':
                    initMenu();
                    initMenusShowcase();
                    break;
                case 'toast':
                    initToast();
                    break;
                case 'modal':
                    initModal();
                    break;
                case 'stocks': {
                    const mod = stocksMod || (stocksMod = await import('./modules/stocksWorkspace.js'));
                    mod.initStocksWorkspace({
                        getActiveTab: () => activeTab,
                        getOrbEnabled: () => orbEnabled,
                        getStageBackdropMode: () => stageBackdropMode,
                        bindPanelRange,
                        log,
                    });
                    break;
                }
                case 'controlcenter': {
                    const mod = ccMod || (ccMod = await import('./modules/controlCenter.js'));
                    mod.initControlCenter({
                        getActiveTab: () => activeTab,
                    });
                    break;
                }
                case 'expandable': {
                    const mod = expandableMod || (expandableMod = await import('./modules/expandableShowcase.js'));
                    if (!mod.isExpandableInitialized()) {
                        mod.initExpandableShowcase({
                            expandableOpts,
                            syncCtrlUI,
                            updateA11yContrastReadout,
                            log,
                        });
                    }
                    break;
                }
                case 'compare': {
                    const mod = await loadMilestoneExtras();
                    mod.initCompareShowcase();
                    break;
                }
                case 'chrome': {
                    const mod = await loadMilestoneExtras();
                    mod.initChromeShowcase((msg, level) => log(msg, level));
                    break;
                }
                case 'primitives': {
                    const mod = primitivesMod || (primitivesMod = await import('./primitivesShowcase.ts'));
                    mod.initPrimitivesShowcase((msg, level) => log(msg, level));
                    break;
                }
                default:
                    break;
            }
            lazyTabInitialized.add(tabId);
            return true;
        }

        function syncSimulationsAfterTabMount(tabId, didInit) {
            const simEngine = LiquidGlass.getSimulatedBackdropEngine();
            if (didInit && simEngine !== null) {
                LiquidGlass.setSimulatedBackdropEngine(simEngine);
                return;
            }
            if (tabId === 'stocks') {
                LiquidGlass.refreshLive('#stocks-cards-grid .stock-card, #stocks-chart-card');
            } else if (tabId === 'expandable') {
                expandableMod?.refreshExpandableSurfaces?.();
            } else {
                const tabContainer = document.getElementById(`tab-${tabId}`);
                if (tabContainer) {
                    LiquidGlass.refreshLive(`#tab-${tabId} [data-lg-surface]`);
                }
            }
        }

        document.getElementById('main-tabs').querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                activeTab = btn.dataset.tab;

                document.querySelectorAll('.tab-btn').forEach(b => {
                    b.classList.remove('active');
                    b.setAttribute('aria-checked', 'false');
                });
                btn.classList.add('active');
                btn.setAttribute('aria-checked', 'true');
                syncNavGroupIndicators(btn);
                closeAllNavMenus();

                document.querySelectorAll('#canvas .tab-content').forEach(t => t.classList.remove('active'));
                document.getElementById(`tab-${activeTab}`).classList.add('active');

                document.querySelectorAll('#panel .tab-content').forEach(t => t.classList.remove('active'));
                document.getElementById(`panel-${activeTab}`).classList.add('active');

                requestAnimationFrame(() => {
                    void ensureTabInitialized(activeTab).then((didInit) => {
                        syncSimulationsAfterTabMount(activeTab, didInit);
                    });
                    if (typeof refreshInspectorQuickJump === 'function') {
                        refreshInspectorQuickJump();
                    }
                    if (typeof applyInspectorSearch === 'function') {
                        applyInspectorSearch();
                    }
                    if (typeof updateA11yContrastReadout === 'function') {
                        updateA11yContrastReadout();
                    }
                });
            });
        });

        // Control Center showcase moved to lazy ./modules/controlCenter.js
        // ═══════════════════════════════════════════════════════════════
        // RESET
        // ═══════════════════════════════════════════════════════════════

        document.getElementById('btn-reset').addEventListener('click', () => {
            applyOpticalPreset('default', { skipTransition: false });
            showToast({
                tone: 'info',
                title: 'Reset to Default Studio',
                detail: 'Press Ctrl+Z anytime to undo.',
                duration: 2400,
            });
        });

        // ═══════════════════════════════════════════════════════════════
        // SAVE
        // ═══════════════════════════════════════════════════════════════
        const isMobileInspector = () => window.innerWidth <= 960;
        const panelEl = document.getElementById('panel');
        const btnHideEl = document.getElementById('btn-hide');
        const btnHideLabelEl = document.getElementById('btn-hide-label');

        function syncInspectorToggleA11y() {
            if (!btnHideEl) return;
            if (isMobileInspector()) {
                const open = document.body.classList.contains('panel-mobile-open');
                btnHideEl.setAttribute('aria-expanded', String(open));
                if (btnHideLabelEl) btnHideLabelEl.textContent = open ? 'Hide Panel' : 'Inspector';
            } else {
                const hidden = document.body.classList.contains('panel-hidden');
                btnHideEl.setAttribute('aria-expanded', String(!hidden));
                if (btnHideLabelEl) btnHideLabelEl.textContent = hidden ? 'Show Panel' : 'Hide Panel';
            }
        }

        function setMobileInspectorOpen(open) {
            panelEl?.classList.remove('d-none');
            document.body.classList.toggle('panel-mobile-open', open);
            syncInspectorToggleA11y();
        }

        btnHideEl.addEventListener('click', () => {
            if (isMobileInspector()) {
                const next = !document.body.classList.contains('panel-mobile-open');
                setMobileInspectorOpen(next);
            } else {
                const hidden = panelEl.classList.toggle('d-none');
                document.body.classList.toggle('panel-hidden', hidden);
                syncInspectorToggleA11y();
            }
        });

        document.getElementById('panel-scrim')?.addEventListener('click', () => {
            setMobileInspectorOpen(false);
        });
        document.getElementById('btn-panel-close')?.addEventListener('click', () => {
            setMobileInspectorOpen(false);
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && document.body.classList.contains('panel-mobile-open')) {
                setMobileInspectorOpen(false);
                btnHideEl?.focus({ preventScroll: true });
            }
        });
        window.addEventListener('resize', () => {
            if (!isMobileInspector() && document.body.classList.contains('panel-mobile-open')) {
                document.body.classList.remove('panel-mobile-open');
            }
            syncInspectorToggleA11y();
        });
        syncInspectorToggleA11y();

        // Code export engine moved to lazy ./modules/codeExport.js
        // Live FPS monitor moved to ./modules/fpsMonitor.js
        const stageCanvas = document.getElementById('canvas');
        const splitCompareController = createSplitCompareController({
            stageCanvas,
            log,
            isPresetCompareOpen: () => typeof presetCompareState !== 'undefined' && presetCompareState.isOpen,
            closePresetCompare: () => setPresetCompareOpen(false),
        });
        const setSplitCompareEnabled = (enabled) => splitCompareController.setSplitCompareEnabled(enabled);
        // Help tooltips moved to ./modules/helpTooltips.js

        // ═══════════════════════════════════════════════════════════════
        // PERFORMANCE MODE (AUTO / ECO / ULTRA) & ACCESSIBILITY TOOLS
        // ═══════════════════════════════════════════════════════════════

        const PERF_MODE_STORAGE_KEY = 'lg_perf_mode_v1';

        function syncPerformanceUI(snap) {
            const pill = document.getElementById('fps-tier-pill');
            const tierNote = document.getElementById('a11y-active-tier-note');
            if (pill) {
                const isEco = snap.resolvedTier === 'eco';
                pill.textContent = isEco ? 'Eco' : 'Ultra';
                pill.classList.toggle('is-eco', isEco);
                document.body.classList.toggle('is-eco', isEco);
                pill.title = snap.mode === 'auto'
                    ? `Auto mode active (resolved: ${snap.resolvedTier})`
                    : `Manual ${snap.mode} tier`;
            }
            if (tierNote) {
                tierNote.textContent = snap.mode === 'auto'
                    ? `Auto · ${snap.resolvedTier === 'eco' ? 'Eco' : 'Ultra'}`
                    : `${snap.resolvedTier === 'eco' ? 'Eco' : 'Ultra'} tier`;
            }
            document.querySelectorAll('[data-perf-mode]').forEach((btn) => {
                btn.classList.toggle('active', btn.dataset.perfMode === snap.mode);
            });
            const btnA11y = document.getElementById('btn-a11y');
            const rmToggle = document.getElementById('a11y-reduced-motion-toggle');
            const rmHint = document.getElementById('a11y-os-motion-hint');
            const rtToggle = document.getElementById('a11y-reduced-transparency-toggle');
            const hcToggle = document.getElementById('a11y-high-contrast-toggle');
            const lpToggle = document.getElementById('a11y-low-power-toggle');
            const lpHint = document.getElementById('a11y-low-power-hint');
            const touchToggle = document.getElementById('a11y-touch-sim-toggle');
            const focusToggle = document.getElementById('a11y-focus-ring-toggle');
            const btnSimReset = document.getElementById('btn-a11y-sim-reset');

            const rmActive = snap.reducedMotionActive === true;
            document.body.classList.toggle('lg-reduced-motion', rmActive);
            if (rmToggle) {
                const on = snap.reducedMotionOverride === true;
                rmToggle.classList.toggle('on', on);
                rmToggle.setAttribute('aria-checked', String(on));
            }
            if (rmHint) {
                const osReduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                rmHint.textContent = snap.reducedMotionOverride === true
                    ? 'Active: motion & drift paused (instant snap)'
                    : `OS preference: ${osReduce ? 'reduce' : 'standard'}`;
            }

            const rtOn = document.documentElement.getAttribute('data-lg-reduced-transparency') === 'true';
            if (rtToggle) {
                rtToggle.classList.toggle('on', rtOn);
                rtToggle.setAttribute('aria-checked', String(rtOn));
            }
            const hcOn = document.documentElement.getAttribute('data-lg-high-contrast') === 'true';
            if (hcToggle) {
                hcToggle.classList.toggle('on', hcOn);
                hcToggle.setAttribute('aria-checked', String(hcOn));
            }
            const lpOn = snap.mode === 'eco';
            if (lpToggle) {
                lpToggle.classList.toggle('on', lpOn);
                lpToggle.setAttribute('aria-checked', String(lpOn));
            }
            if (lpHint) {
                lpHint.textContent = lpOn
                    ? 'Active: Eco single-pass optics'
                    : (snap.mode === 'auto'
                        ? `Auto resolved to ${snap.resolvedTier === 'eco' ? 'Eco' : 'Ultra'}`
                        : 'Single-pass optics for constrained GPUs');
            }
            const touchOn = document.documentElement.getAttribute('data-lg-touch-sim') === 'true';
            if (touchToggle) {
                touchToggle.classList.toggle('on', touchOn);
                touchToggle.setAttribute('aria-checked', String(touchOn));
            }
            const focusOn = document.body.classList.contains('show-focus-rings');
            if (focusToggle) {
                focusToggle.classList.toggle('on', focusOn);
                focusToggle.setAttribute('aria-checked', String(focusOn));
            }

            const simulatedEngine = LiquidGlass.getSimulatedBackdropEngine();
            const detected = LiquidGlass.getBackdropEngine();
            const engineInfo = describeSimulatedEngine(simulatedEngine, detected);
            const engineChip = document.getElementById('a11y-engine-chip');
            const fallbackHint = document.getElementById('a11y-fallback-hint');
            const activeSimKey = simulatedEngine ?? 'auto';
            document.querySelectorAll('[data-sim-engine]').forEach((btn) => {
                const isActive = btn.dataset.simEngine === activeSimKey;
                btn.classList.toggle('active', isActive);
                btn.setAttribute('aria-checked', String(isActive));
            });
            if (engineChip) {
                engineChip.textContent = engineInfo.label;
                engineChip.classList.toggle(
                    'is-fallback',
                    engineInfo.isSimulated || engineInfo.effectiveEngine !== 'chromium-svg'
                );
            }
            if (fallbackHint) {
                fallbackHint.textContent = engineInfo.hint;
            }

            const hasAnySim =
                snap.reducedMotionOverride === true ||
                simulatedEngine !== null ||
                LiquidGlass.getForceFallbackPreview() ||
                rtOn ||
                hcOn ||
                lpOn ||
                touchOn ||
                focusOn;
            if (btnSimReset) {
                btnSimReset.disabled = !hasAnySim;
            }
            if (btnA11y) {
                btnA11y.classList.toggle(
                    'has-override',
                    hasAnySim || document.body.dataset.a11yTuned === 'true'
                );
            }

            const bgStatusHint = document.getElementById('bg-motion-status-hint');
            if (bgStatusHint) {
                if (rmActive) {
                    bgStatusHint.textContent = 'Paused by Reduced Motion';
                } else if (document.body.classList.contains('bg-paused')) {
                    bgStatusHint.textContent = 'Paused';
                } else if (document.body.classList.contains('bg-auto-idle')) {
                    bgStatusHint.textContent = 'Auto-pauses when idle';
                } else {
                    bgStatusHint.textContent = 'Playing smoothly';
                }
            }
        }

        function initPerformanceAndA11yTools() {
            let saved = 'auto';
            try {
                saved = normalizePerformanceMode(localStorage.getItem(PERF_MODE_STORAGE_KEY));
            } catch {
                saved = 'auto';
            }
            let preLowPowerMode = saved === 'eco' ? 'auto' : saved;
            LiquidGlass.setPerformanceMode(saved);
            LiquidGlass.subscribePerformance(syncPerformanceUI);

            // Pause ambient wallpaper drift after brief inactivity or when tab is hidden
            const IDLE_PAUSE_MS = 4000;
            let idleTimer = null;
            const markActive = () => {
                if (document.body.classList.contains('is-idle')) {
                    document.body.classList.remove('is-idle');
                }
                if (idleTimer !== null) window.clearTimeout(idleTimer);
                idleTimer = window.setTimeout(() => {
                    idleTimer = null;
                    document.body.classList.add('is-idle');
                }, IDLE_PAUSE_MS);
            };
            ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'input'].forEach((evt) => {
                window.addEventListener(evt, markActive, { passive: true });
            });
            document.addEventListener('visibilitychange', () => {
                document.body.classList.toggle('is-doc-hidden', Boolean(document.hidden));
                if (!document.hidden) markActive();
            });
            document.body.classList.toggle('is-doc-hidden', Boolean(document.hidden));
            markActive();

            document.querySelectorAll('[data-perf-mode]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const next = normalizePerformanceMode(btn.dataset.perfMode);
                    if (next !== 'eco') preLowPowerMode = next;
                    try {
                        localStorage.setItem(PERF_MODE_STORAGE_KEY, next);
                    } catch {
                        // ignore storage failures in private mode
                    }
                    const snap = LiquidGlass.setPerformanceMode(next);
                    log(`quality → ${snap.mode} (${snap.resolvedTier})`, 'commit');
                    updateA11yContrastReadout();
                });
            });

            const btnA11y = document.getElementById('btn-a11y');
            const popover = document.getElementById('a11y-popover');
            const btnClose = document.getElementById('btn-a11y-close');
            const rmToggle = document.getElementById('a11y-reduced-motion-toggle');
            const rtToggle = document.getElementById('a11y-reduced-transparency-toggle');
            const hcToggle = document.getElementById('a11y-high-contrast-toggle');
            const lpToggle = document.getElementById('a11y-low-power-toggle');
            const touchToggle = document.getElementById('a11y-touch-sim-toggle');
            const focusToggle = document.getElementById('a11y-focus-ring-toggle');
            const btnSimReset = document.getElementById('btn-a11y-sim-reset');

            const setPopoverOpen = (open) => {
                if (!popover || !btnA11y) return;
                if (open) {
                    const bgPopover = document.getElementById('bg-motion-popover');
                    const btnBg = document.getElementById('btn-bg-motion');
                    if (bgPopover?.classList.contains('open')) {
                        bgPopover.classList.remove('open');
                        btnBg?.classList.remove('is-open');
                        btnBg?.setAttribute('aria-expanded', 'false');
                    }
                }
                popover.classList.toggle('open', open);
                btnA11y.classList.toggle('is-open', open);
                btnA11y.setAttribute('aria-expanded', String(open));
                if (open) {
                    updateA11yContrastReadout();
                }
            };

            btnA11y?.addEventListener('click', (e) => {
                e.stopPropagation();
                if (typeof setTopbarMoreOpen === 'function') setTopbarMoreOpen(false);
                setPopoverOpen(!popover.classList.contains('open'));
            });
            btnClose?.addEventListener('click', () => setPopoverOpen(false));
            document.addEventListener('click', (e) => {
                if (popover?.classList.contains('open') && !e.target.closest?.('#a11y-popover') && !e.target.closest?.('#btn-a11y')) {
                    setPopoverOpen(false);
                }
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && popover?.classList.contains('open')) {
                    setPopoverOpen(false);
                    btnA11y?.focus();
                }
            });

            const bindSwitch = (el, handler) => {
                el?.addEventListener('click', handler);
                el?.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handler();
                    }
                });
            };

            const setHtmlFlag = (attr, enabled) => {
                if (enabled) {
                    document.documentElement.setAttribute(attr, 'true');
                } else {
                    document.documentElement.removeAttribute(attr);
                }
            };

            bindSwitch(rmToggle, () => {
                const next = LiquidGlass.getReducedMotionOverride() === true ? null : true;
                LiquidGlass.setReducedMotionOverride(next);
                showToast({
                    tone: 'info',
                    title: next === true ? 'Reduced Motion Active' : 'Standard Motion Restored',
                    badge: next === true ? 'Paused' : 'Live',
                    detail: next === true
                        ? 'Animations, transitions, backdrop drift, and glow pulses are paused.'
                        : 'Restored operating system motion preference.',
                    duration: 2800,
                });
                log(`reducedMotion override → ${next === true ? 'on' : 'os-default'}`, 'commit');
            });

            bindSwitch(rtToggle, () => {
                const next = document.documentElement.getAttribute('data-lg-reduced-transparency') !== 'true';
                setHtmlFlag('data-lg-reduced-transparency', next);
                syncPerformanceUI(LiquidGlass.getPerformanceSnapshot());
                log(`reducedTransparency simulation → ${next ? 'on' : 'off'}`, 'commit');
            });

            bindSwitch(hcToggle, () => {
                const next = document.documentElement.getAttribute('data-lg-high-contrast') !== 'true';
                setHtmlFlag('data-lg-high-contrast', next);
                syncPerformanceUI(LiquidGlass.getPerformanceSnapshot());
                updateA11yContrastReadout();
                log(`highContrast simulation → ${next ? 'on' : 'off'}`, 'commit');
            });

            bindSwitch(lpToggle, () => {
                const currentlyEco = LiquidGlass.getPerformanceMode() === 'eco';
                const next = currentlyEco ? preLowPowerMode : 'eco';
                if (!currentlyEco) {
                    preLowPowerMode = LiquidGlass.getPerformanceMode() === 'eco'
                        ? 'auto'
                        : LiquidGlass.getPerformanceMode();
                }
                const snap = LiquidGlass.setPerformanceMode(next);
                log(`lowPower simulation → ${next === 'eco' ? 'on (eco)' : `off (${snap.mode})`}`, 'commit');
                updateA11yContrastReadout();
            });

            bindSwitch(touchToggle, () => {
                const next = document.documentElement.getAttribute('data-lg-touch-sim') !== 'true';
                setHtmlFlag('data-lg-touch-sim', next);
                syncPerformanceUI(LiquidGlass.getPerformanceSnapshot());
                log(`touchTargets simulation → ${next ? 'on' : 'off'}`, 'commit');
            });

            bindSwitch(focusToggle, () => {
                const on = document.body.classList.toggle('show-focus-rings');
                syncPerformanceUI(LiquidGlass.getPerformanceSnapshot());
                log(`focus rings → ${on ? 'visible' : 'default'}`, 'commit');
            });

            document.querySelectorAll('[data-sim-engine]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const key = btn.dataset.simEngine;
                    const next = key === 'auto' ? null : key;
                    LiquidGlass.setSimulatedBackdropEngine(next);
                    const info = describeSimulatedEngine(next, LiquidGlass.getBackdropEngine());
                    syncPerformanceUI(LiquidGlass.getPerformanceSnapshot());
                    showToast({
                        tone: next ? 'success' : 'info',
                        title: next ? `Simulating ${info.label.replace(' (Sim)', '')}` : 'Auto Engine Restored',
                        badge: info.effectiveEngine === 'chromium-svg' ? 'SVG Optics' : 'Lens-Rim',
                        detail: info.hint,
                        duration: 3000,
                    });
                    log(`engine simulation → ${key}`, 'commit');
                });
            });

            btnSimReset?.addEventListener('click', () => {
                LiquidGlass.setSimulatedBackdropEngine(null);
                LiquidGlass.setReducedMotionOverride(null);
                if (LiquidGlass.getPerformanceMode() === 'eco') {
                    LiquidGlass.setPerformanceMode(preLowPowerMode || 'auto');
                }
                document.documentElement.removeAttribute('data-lg-reduced-transparency');
                document.documentElement.removeAttribute('data-lg-high-contrast');
                document.documentElement.removeAttribute('data-lg-touch-sim');
                document.body.classList.remove('show-focus-rings');
                syncPerformanceUI(LiquidGlass.getPerformanceSnapshot());
                updateA11yContrastReadout();
                log('simulations → reset to defaults', 'commit');
            });

            a11yAuditController = createA11yAuditController({
                getStageBackdropMode: () => stageBackdropMode,
                getActiveTab: () => activeTab,
                getExpandableTintOpacity: () => expandableOpts.tintOpacity,
                onLog: (msg, level) => log(msg, level),
                onTuningChange: () => syncPerformanceUI(LiquidGlass.getPerformanceSnapshot()),
            });
            updateA11yContrastReadout();
        }

        function updateA11yContrastReadout() {
            a11yAuditController?.refresh();
        }

        // Expandable showcase moved to lazy ./modules/expandableShowcase.js
        // ═══════════════════════════════════════════════════════════════
        // BOOT
        // ═══════════════════════════════════════════════════════════════

        let presetShareController = null;

        function applyDecodedSharedPreset(preset) {
            if (!preset || !preset.vars) return;
            Object.entries(preset.vars).forEach(([cssVar, val]) => {
                setVar(cssVar, String(val));
                const ctrl = document.querySelector(`#panel-surface .ctrl[data-css="${cssVar}"]`);
                if (ctrl) syncCtrlUI(ctrl, parseFloat(val), true);
            });
            if (preset.surfaceBg) setVar('--lg-surface-bg', preset.surfaceBg);
            if (preset.surfaceBorder) setVar('--lg-surface-border', preset.surfaceBorder);
            if (presetCategoryInput) {
                const cat = normalizePresetCategory(preset.category);
                presetCategoryInput.value = cat === DEFAULT_PRESET_CATEGORY ? '' : cat;
            }
            if (presetTagsInput) {
                presetTagsInput.value = parsePresetTags(preset.tags).join(', ');
            }
            activeCustomPresetKey = null;
            presetSelect.value = 'custom';
            syncFeatureTogglesFromVars(preset.featureFlags);
            updateActiveChipHighlight();
            if (preset.featureFlags) initSurfaces();
            else LiquidGlass.refreshLive();
            if (!isApplyingHistory && typeof commitHistoryPush === 'function') {
                commitHistoryPush();
            }
        }

        function saveSharedPresetToLibrary(preset) {
            const rawName = (preset.label || 'Shared Glass').trim().slice(0, 32);
            const key = rawName.toLowerCase().replace(/\s+/g, '-');
            const category = normalizePresetCategory(preset.category);
            customPresets[key] = {
                ...preset,
                label: rawName,
                category,
                tags: parsePresetTags(preset.tags),
                savedAt: Date.now(),
            };
            if (!persistCustomPresetsToStorage(customPresets)) return null;
            collapsedPresetFolders.delete(category);
            activeCustomPresetKey = key;
            renderCustomPresetsUI();
            presetSelect.value = `user:${key}`;
            updateActiveChipHighlight();
            return key;
        }

        function initCollapsiblePanelSections() {
            const heads = document.querySelectorAll('#panel .ps-head');
            heads.forEach((head, idx) => {
                if (head.dataset.collapsibleBound === 'true') return;
                const body = head.nextElementSibling;
                if (!body || !body.classList.contains('ps-body')) return;

                head.dataset.collapsibleBound = 'true';
                head.classList.add('is-collapsible');

                const bodyId = body.id || `ps-body-${idx + 1}`;
                body.id = bodyId;

                const main = document.createElement('span');
                main.className = 'ps-head-main';

                const toggle = document.createElement('button');
                toggle.type = 'button';
                toggle.className = 'ps-toggle';
                toggle.setAttribute('aria-expanded', 'true');
                toggle.setAttribute('aria-controls', bodyId);
                toggle.innerHTML =
                    '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.25L6 7.75L9.5 4.25"/></svg>';

                const titleWrap = document.createElement('span');
                titleWrap.className = 'ps-head-title';

                const actionButtons = [];
                Array.from(head.childNodes).forEach((node) => {
                    if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'BUTTON') {
                        actionButtons.push(node);
                    } else {
                        titleWrap.appendChild(node);
                    }
                });

                const labelText = (titleWrap.textContent || 'section').trim();
                toggle.setAttribute('aria-label', `Collapse ${labelText}`);

                main.appendChild(toggle);
                main.appendChild(titleWrap);
                head.insertBefore(main, head.firstChild);
                actionButtons.forEach((btn) => head.appendChild(btn));

                const setCollapsed = (collapsed) => {
                    head.classList.toggle('is-collapsed', collapsed);
                    body.classList.toggle('is-collapsed', collapsed);
                    body.hidden = collapsed;
                    toggle.setAttribute('aria-expanded', String(!collapsed));
                    toggle.setAttribute('aria-label', `${collapsed ? 'Expand' : 'Collapse'} ${labelText}`);
                };

                toggle.addEventListener('click', (e) => {
                    e.stopPropagation();
                    setCollapsed(!body.classList.contains('is-collapsed'));
                });

                head.addEventListener('click', (e) => {
                    if (e.target.closest('button:not(.ps-toggle), a, input, select, textarea')) return;
                    setCollapsed(!body.classList.contains('is-collapsed'));
                });
            });
        }

        // Background motion tools moved to ./modules/backgroundMotion.js

        function captureTuningSnapshot() {
            const captured = captureCurrentOpticalPreset(
                getActivePresetDisplayLabel(),
                presetCategoryInput?.value || '',
                presetTagsInput?.value || []
            );
            return cloneOpticalSnapshot({
                vars: captured.vars,
                featureFlags: captured.featureFlags,
                surfaceBg: captured.surfaceBg,
                surfaceBorder: captured.surfaceBorder,
                presetKey: presetSelect?.value || 'default',
            });
        }

        function updateUndoRedoButtons() {
            const stats = getHistoryStats(tuningHistory);
            const btnUndo = document.getElementById('btn-undo');
            const btnRedo = document.getElementById('btn-redo');
            if (btnUndo) {
                btnUndo.disabled = !stats.canUndo;
                btnUndo.title = stats.canUndo
                    ? `Undo (${stats.undoCount}) · Ctrl+Z`
                    : 'Undo (Ctrl+Z)';
            }
            if (btnRedo) {
                btnRedo.disabled = !stats.canRedo;
                btnRedo.title = stats.canRedo
                    ? `Redo (${stats.redoCount}) · Ctrl+Shift+Z`
                    : 'Redo (Ctrl+Shift+Z)';
            }
        }

        function applyTuningSnapshot(snapshot) {
            if (!snapshot) return;
            isApplyingHistory = true;
            try {
                const prevFlags = captureFeatureFlags();
                Object.entries(snapshot.vars || {}).forEach(([cssVar, val]) => {
                    setVar(cssVar, String(val));
                    const ctrl = document.querySelector(`#panel-surface .ctrl[data-css="${cssVar}"]`);
                    if (ctrl) {
                        const num = parseFloat(val);
                        if (Number.isFinite(num)) syncCtrlUI(ctrl, num, false);
                    }
                });
                if (snapshot.surfaceBg) setVar('--lg-surface-bg', snapshot.surfaceBg);
                if (snapshot.surfaceBorder) setVar('--lg-surface-border', snapshot.surfaceBorder);
                if (snapshot.presetKey && presetSelect) {
                    presetSelect.value = snapshot.presetKey;
                    activeCustomPresetKey = snapshot.presetKey.startsWith('user:')
                        ? snapshot.presetKey.slice(5)
                        : null;
                }
                if (snapshot.featureFlags) {
                    syncFeatureTogglesFromVars(snapshot.featureFlags);
                }
                updateActiveChipHighlight();
                const flagsChanged = snapshot.featureFlags && Object.keys(snapshot.featureFlags).some(
                    (k) => Boolean(snapshot.featureFlags[k]) !== Boolean(prevFlags[k])
                );
                if (flagsChanged) {
                    initSurfaces();
                } else {
                    LiquidGlass.refreshLive();
                }
                syncPresetCompareActiveHighlights();
                updateA11yContrastReadout();
                if (document.getElementById('code-output')?.classList.contains('show')) {
                    renderCodeExport(activeExportFormat);
                }
            } finally {
                isApplyingHistory = false;
                updateUndoRedoButtons();
            }
        }

        function commitHistoryPush() {
            if (!historyReady || isApplyingHistory) return;
            clearTimeout(historyDebounceTimer);
            historyDebounceTimer = null;
            const snap = captureTuningSnapshot();
            tuningHistory = pushHistorySnapshot(tuningHistory, snap, opticalSnapshotsEqual);
            updateUndoRedoButtons();
        }

        function scheduleHistoryPush(delay = 220) {
            if (!historyReady || isApplyingHistory) return;
            clearTimeout(historyDebounceTimer);
            historyDebounceTimer = setTimeout(() => {
                historyDebounceTimer = null;
                commitHistoryPush();
            }, delay);
        }

        function performUndo() {
            if (historyDebounceTimer) {
                commitHistoryPush();
            }
            const res = undoHistory(tuningHistory);
            if (!res.snapshot) return;
            tuningHistory = res.state;
            applyTuningSnapshot(res.snapshot);
            showToast({
                tone: 'info',
                title: 'Undid tuning change',
                badge: 'Undo',
                duration: 1600,
            });
            log('history → undo', 'info');
        }

        function performRedo() {
            const res = redoHistory(tuningHistory);
            if (!res.snapshot) return;
            tuningHistory = res.state;
            applyTuningSnapshot(res.snapshot);
            showToast({
                tone: 'info',
                title: 'Redid tuning change',
                badge: 'Redo',
                duration: 1600,
            });
            log('history → redo', 'info');
        }

        function initTuningHistoryControls() {
            document.getElementById('btn-undo')?.addEventListener('click', performUndo);
            document.getElementById('btn-redo')?.addEventListener('click', performRedo);

            const panelSurface = document.getElementById('panel-surface');
            if (panelSurface) {
                panelSurface.addEventListener('input', (e) => {
                    if (isApplyingHistory) return;
                    if (e.target.closest?.('input[type="range"], input[type="color"]')) {
                        scheduleHistoryPush(240);
                    }
                });
                panelSurface.addEventListener('change', (e) => {
                    if (isApplyingHistory) return;
                    if (e.target.closest?.('input[type="range"], input[type="color"], input[type="checkbox"]')) {
                        commitHistoryPush();
                    }
                });
                panelSurface.addEventListener('click', (e) => {
                    if (isApplyingHistory) return;
                    if (e.target.closest?.('.ctrl-toggle, .seg-btn[data-intensity-mode]')) {
                        setTimeout(() => commitHistoryPush(), 0);
                    }
                });
            }

            window.addEventListener('keydown', (e) => {
                if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
                const key = e.key.toLowerCase();
                if (key !== 'z' && key !== 'y') return;
                const target = e.target;
                if (
                    target &&
                    (target.isContentEditable ||
                        target.tagName === 'TEXTAREA' ||
                        (target.tagName === 'INPUT' &&
                            ['text', 'search', 'email', 'url', 'password', 'number'].includes(
                                (target.type || 'text').toLowerCase()
                            )))
                ) {
                    return;
                }
                if (key === 'y' || (key === 'z' && e.shiftKey)) {
                    e.preventDefault();
                    performRedo();
                } else if (key === 'z') {
                    e.preventDefault();
                    performUndo();
                }
            });
        }

        // ═══════════════════════════════════════════════════════════════
        // UX SHELL, LAZY PROP SANDBOX & BOOT
        // ═══════════════════════════════════════════════════════════════

        let uxShellApi = null;
        let propSandboxMod = null;
        let propSandboxPromise = null;
        let codeExportMod = null;
        let codeExportPromise = null;
        let stocksMod = null;
        let ccMod = null;
        let expandableMod = null;
        let milestoneMod = null;
        let primitivesMod = null;
        let activeExportFormat = 'js';
        let codeBoxGlassInitialized = false;

        function getActivePresetDisplayLabel() {
            const key = presetSelect?.value || 'default';
            if (key === 'custom') return 'Custom Tuning';
            const resolved = resolvePresetDefinition(key);
            return resolved?.label || 'Default Studio';
        }

        function loadMilestoneExtras() {
            return milestoneMod
                ? Promise.resolve(milestoneMod)
                : import('./milestoneExtras.ts').then((m) => {
                    milestoneMod = m;
                    return m;
                });
        }

        function getPropSandboxCtx() {
            return {
                getVar,
                setVar,
                syncCtrlUI,
                showToast,
                log,
                scheduleHistoryPush,
                markPresetCustom: () => {
                    if (presetSelect) {
                        presetSelect.value = 'custom';
                        activeCustomPresetKey = null;
                        updateActiveChipHighlight();
                    }
                },
            };
        }

        function ensurePropSandboxLoaded() {
            if (propSandboxMod) {
                propSandboxMod.ensurePropSandboxInitialized(getPropSandboxCtx());
                return Promise.resolve(propSandboxMod);
            }
            if (!propSandboxPromise) {
                propSandboxPromise = import('./modules/propSandbox.js').then((m) => {
                    propSandboxMod = m;
                    m.ensurePropSandboxInitialized(getPropSandboxCtx());
                    return m;
                });
            }
            return propSandboxPromise;
        }

        function getSurfaceSharedOptionsFallback() {
            return {
                backdrop: {
                    blur: Number(getVar('--lg-blur')),
                    saturation: Number(getVar('--lg-saturation')),
                    brightness: Number(getVar('--lg-brightness')),
                    grain: Number(getVar('--lg-grain') || 0),
                },
                refractiveIndex: Number(getVar('--lg-refractive-index')),
                glassThickness: Number(getVar('--lg-glass-thickness')),
                bezelWidth: Number(getVar('--lg-bezel-width')),
                refractionScale: Number(getVar('--lg-refraction-scale')),
                specularAlpha: Number(getVar('--lg-specular-alpha')),
                cornerSmoothing: Number(getVar('--lg-corner-smoothing')),
                maxTilt: tiltEnabled ? Number(getVar('--lg-max-tilt')) : 0,
                aberration: Number(getVar('--lg-aberration')),
                magneticPull: tiltEnabled ? Number(getVar('--lg-magnetic-pull')) : 0,
                enableOrb: orbEnabled,
            };
        }

        function getCodeExportCtx() {
            return {
                getVar,
                hexToRgbArr,
                resolvePresetDefinition,
                showToast,
                log,
                renderInteractivePropTable: () => {
                    void ensurePropSandboxLoaded().then((m) => m.renderInteractivePropTable());
                },
                syncSandboxFromStage: () => {
                    void ensurePropSandboxLoaded().then((m) => m.syncSandboxFromStage());
                },
                getState: () => ({
                    alphaMaskEnabled,
                    buttonOpts,
                    dockOpts,
                    elasticityEnabled,
                    expandableOpts,
                    geometryLensEnabled,
                    glowPulseEnabled,
                    glowPulseOpts,
                    hoverGlowEnabled,
                    inputOpts,
                    knobOpts,
                    menuOpts,
                    menuSuiteOpts,
                    modalOpts,
                    orbEnabled,
                    presetSelect,
                    rippleEnabled,
                    rippleOpts,
                    segmentedOpts,
                    shatterEnabled,
                    shatterOpts,
                    slideConfirmOpts,
                    sliderOpts,
                    splitActionOpts,
                    switchOpts,
                    tiltEnabled,
                    toastCopyOpts,
                    toastOpts,
                    activeTab,
                    getStocksState: () => stocksMod?.stocksState || {
                        mode: 'area',
                        multiCompare: false,
                        smoothCurve: true,
                        showVolume: true,
                        showBaseline: true,
                        liveStream: false,
                        selectedSymbols: ['NVDA'],
                        sectorFilter: 'all',
                        blur: 4.5,
                        saturation: 1.45,
                        brightness: 1.0,
                        tintOpacity: 0.28,
                        borderRadius: 24,
                        bezelWidth: 20,
                        glassThickness: 84,
                        specularAlpha: 0.62,
                        grain: 0,
                        refractiveIndex: 1.72,
                        refractionScale: 1.15,
                    },
                    getStocksCardGlassOptions: () => stocksMod?.getStocksCardGlassOptions?.() || getSurfaceSharedOptionsFallback(),
                    getCcState: () => ccMod?.ccState || {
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
                    },
                    getTailwindRecipeCode: (tokens) => milestoneMod?.getTailwindRecipeCode?.(tokens) || '',
                    setTailwindRecipeBarVisible: (vis) => milestoneMod?.setTailwindRecipeBarVisible?.(vis),
                    ensurePropSandbox: () => { void ensurePropSandboxLoaded(); },
                }),
            };
        }

        function ensureCodeExportLoaded() {
            if (codeExportMod) return Promise.resolve(codeExportMod);
            if (!codeExportPromise) {
                codeExportPromise = Promise.all([
                    import('./modules/codeExport.js'),
                    loadMilestoneExtras(),
                ]).then(([ce, ms]) => {
                    codeExportMod = ce;
                    ce.initCodeExportController(getCodeExportCtx());
                    ms.initTailwindRecipeBar(() => renderCodeExport('tailwind'));
                    return ce;
                });
            }
            return codeExportPromise;
        }

        function renderCodeExport(format = activeExportFormat) {
            activeExportFormat = format;
            void ensureCodeExportLoaded().then((ce) => {
                ce.renderCodeExport(format);
                activeExportFormat = ce.getActiveExportFormat();
            });
        }

        document.getElementById('btn-code')?.addEventListener('click', () => {
            document.getElementById('code-output')?.classList.add('show');
            void ensureCodeExportLoaded().then((ce) => {
                ce.renderCodeExport(activeExportFormat);
                activeExportFormat = ce.getActiveExportFormat();
            });
            requestAnimationFrame(() => {
                const boxEl = document.getElementById('code-box');
                if (!boxEl) return;
                if (!codeBoxGlassInitialized) {
                    codeBoxGlassInitialized = true;
                    LiquidGlass.initCard(boxEl, {
                        refractiveIndex: 1.55,
                        glassThickness: 90,
                        bezelWidth: 22,
                        refractionScale: 1.1,
                        specularAlpha: 0.42,
                        aberration: 0,
                        cornerSmoothing: 2.8,
                        maxTilt: 0,
                        magneticPull: 0,
                        elasticity: 0,
                        hoverGlow: 0,
                        backdrop: { blur: 14, saturation: 1.4, brightness: 0.88 },
                    });
                } else {
                    LiquidGlass.refreshLive('#code-box');
                }
            });
        });
        document.getElementById('close-code')?.addEventListener('click', () => {
            document.getElementById('code-output')?.classList.remove('show');
        });
        document.getElementById('code-output')?.addEventListener('click', function (e) {
            if (e.target === this) this.classList.remove('show');
        });
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                document.getElementById('code-output')?.classList.remove('show');
            }
        });

        function refreshInspectorQuickJump() {
            uxShellApi?.refreshInspectorQuickJump();
        }
        function applyInspectorSearch() {
            uxShellApi?.applyInspectorSearch();
        }

        document.addEventListener('DOMContentLoaded', () => {
            playgroundModulesReady = true;
            initCollapsiblePanelSections();
            uxShellApi = initUxShell({ log });
            initHelpTooltips();
            initPerformanceAndA11yTools();
            initBackgroundMotionTools({ log });
            setStageBackdrop(DEFAULT_STAGE_BACKDROP_MODE, { silent: true });
            presetShareController = createPresetShareController({
                captureActivePreset: (label) => {
                    const fallbackLabel =
                        label ||
                        (activeCustomPresetKey && customPresets[activeCustomPresetKey]?.label) ||
                        (presetNameInput?.value || '').trim() ||
                        'Custom Glass';
                    return captureCurrentOpticalPreset(
                        fallbackLabel,
                        presetCategoryInput?.value || (activeCustomPresetKey && customPresets[activeCustomPresetKey]?.category) || '',
                        presetTagsInput?.value || (activeCustomPresetKey && customPresets[activeCustomPresetKey]?.tags) || []
                    );
                },
                applySharedPreset: (preset) => applyDecodedSharedPreset(preset),
                saveSharedPresetToLibrary,
                showToast,
                onLog: (msg, level) => log(msg, level),
            });
            initSurfaces();
            initTuningHistoryControls();
            presetShareController.hydrateFromCurrentUrl();
            tuningHistory = createTuningHistory(captureTuningSnapshot());
            historyReady = true;
            updateUndoRedoButtons();
            syncPerformanceUI(LiquidGlass.getPerformanceSnapshot());
            startFpsMonitor();
            log('Playground ready (modular lazy-chunk mode)', 'live');
        });