        import {
            LiquidGlass,
            DEFAULT_PRESET_CATEGORY,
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
            cloneStockAssets,
            computeStockStats7D,
            computeSmoothSplinePath,
            computeStockChartScene,
            findNearestChartIndex,
            stepSimulatedMarketTick,
            normalizePerformanceMode,
        } from '../index.ts';
        import classicDarkWallpaperUrl from '../wallpaper.jpg';
        import studioDefaultBgUrl from '../assets/images/optical_default_bg_1797818533668.jpg';
        import opticalLightBgUrl from '../assets/images/optical_light_bg_1797819153378.jpg';
        import opticalImageBgUrl from '../assets/images/optical_image_bg_1797818534054.jpg';
        import studioNeonBgUrl from '../assets/images/studio_neon_grid_1797819155281.jpg';
        import studioAuroraBgUrl from '../assets/images/studio_aurora_1797819154787.jpg';
        import studioChromeBgUrl from '../assets/images/studio_chrome_1797819153629.jpg';
        import studioBotanicalBgUrl from '../assets/images/studio_botanical_1797819155797.jpg';
        import studioDuneBgUrl from '../assets/images/studio_dune_1797819157200.jpg';
        import {
            DEFAULT_BACKDROP_ID,
            getBackdropMeta,
            getNextBackdropId,
            isLightBackdrop,
            normalizePlaygroundBackdropId,
            toCoreBackdropMode,
        } from './backdropCatalog.ts';
        import {
            HOLD_MOVE_CANCEL_PX,
            HOLD_RING_DELAY_MS,
            HOLD_TRIGGER_MS,
            SHAPE_STUDIO_STORAGE_KEY,
            buildTransformCssClasses,
            clampScale,
            clampStudioPopoverPos,
            computeAngleDeltaDeg,
            computeHoldProgress,
            computePointerAngleDeg,
            computeStaticTransformCss,
            createDefaultCardTransform,
            isDefaultCardTransform,
            normalizeAngleDeg,
            sanitizeCardTransform,
            sanitizeSavedTransforms,
        } from './shapeStudio.ts';
        import { createA11yAuditController } from './a11yAudit.ts';
        import { createPresetShareController } from './presetShare.ts';
        import {
            initCompareShowcase,
            initChromeShowcase,
            initTailwindRecipeBar,
            getTailwindRecipeCode,
            setTailwindRecipeBarVisible,
        } from './milestoneExtras.ts';
        import { initPrimitivesShowcase } from './primitivesShowcase.ts';
        import {
            DEFAULT_BG_MOTION,
            computeBgMotionCssVars,
            normalizeBgMotion,
        } from './bgMotion.ts';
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
        const _rootStyle = document.documentElement.style;
        _rootStyle.setProperty('--lg-wallpaper', `url("${classicDarkWallpaperUrl}")`);
        _rootStyle.setProperty('--lg-studio-wallpaper', `url("${studioDefaultBgUrl}")`);
        _rootStyle.setProperty('--lg-light-wallpaper', `url("${opticalLightBgUrl}")`);
        _rootStyle.setProperty('--lg-default-image-wallpaper', `url("${opticalImageBgUrl}")`);
        _rootStyle.setProperty('--lg-neon-wallpaper', `url("${studioNeonBgUrl}")`);
        _rootStyle.setProperty('--lg-aurora-wallpaper', `url("${studioAuroraBgUrl}")`);
        _rootStyle.setProperty('--lg-chrome-wallpaper', `url("${studioChromeBgUrl}")`);
        _rootStyle.setProperty('--lg-botanical-wallpaper', `url("${studioBotanicalBgUrl}")`);
        _rootStyle.setProperty('--lg-dune-wallpaper', `url("${studioDuneBgUrl}")`);
        document.body.setAttribute('data-stage-backdrop', DEFAULT_BACKDROP_ID);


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
        let expandablePrimaryInstance = null;
        let expandableSecondaryInstance = null;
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
        let stageBackdropMode = DEFAULT_BACKDROP_ID;
        let customBackdropObjectUrl = null;
        let activeTab = 'surface';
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

        // Draggable stage surface cards + Long-Press Shape Studio
        const CARD_POSITIONS_STORAGE_KEY = 'lg_card_positions_v1';
        const HOLD_RING_CIRCUMFERENCE = 2 * Math.PI * 22;
        const cardDragOffsets = new Map();
        const cardTransforms = new Map();
        let topDraggedCardZ = 3;
        let activeStudioCard = null;
        let holdState = null;
        const resetPositionsBtn = document.getElementById('btn-reset-positions');
        const holdRingEl = document.getElementById('shape-hold-ring');
        const holdFillEl = document.getElementById('shape-hold-fill');
        const rotateRingEl = document.getElementById('shape-rotate-ring');
        const rotateHandleEl = document.getElementById('shape-rotate-handle');
        const studioPopoverEl = document.getElementById('shape-studio-popover');
        const studioTitleEl = document.getElementById('ss-title');
        const studioAngleEl = document.getElementById('ss-angle-readout');
        const studioScaleEl = document.getElementById('ss-scale-readout');
        const studioRotateSlider = document.getElementById('ss-rotate-slider');
        const studioScaleSlider = document.getElementById('ss-scale-slider');

        function getCardTransform(id) {
            if (!cardTransforms.has(id)) {
                cardTransforms.set(id, createDefaultCardTransform());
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

        function persistCardTransforms() {
            const payload = {};
            cardTransforms.forEach((state, id) => {
                if (!id || isDefaultCardTransform(state)) return;
                payload[id] = state;
            });
            try {
                if (Object.keys(payload).length === 0) {
                    localStorage.removeItem(SHAPE_STUDIO_STORAGE_KEY);
                } else {
                    localStorage.setItem(SHAPE_STUDIO_STORAGE_KEY, JSON.stringify(payload));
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

        function loadSavedCardTransforms() {
            try {
                const raw = localStorage.getItem(SHAPE_STUDIO_STORAGE_KEY);
                if (!raw) return {};
                return sanitizeSavedTransforms(JSON.parse(raw));
            } catch {
                return {};
            }
        }

        function applyCardTransform(card, { persist = false } = {}) {
            if (!card) return;
            const state = getCardTransform(card.id);
            const staticCss = computeStaticTransformCss(state);
            const fxClasses = buildTransformCssClasses(state);
            card.classList.remove('lg-fx-flip', 'lg-fx-spin', 'lg-fx-breathe', 'lg-fx-jelly', 'lg-fx-orbit', 'lg-fx-prism');
            fxClasses.forEach((cls) => card.classList.add(cls));

            if (state.flipY) {
                card.style.rotate = '';
            } else {
                card.style.rotate = staticCss.rotate;
            }
            card.style.scale = staticCss.scale;

            const anims = [];
            if (state.spin) anims.push('lg-card-spin 7.5s linear infinite');
            if (state.jelly) anims.push('lg-card-jelly 1.5s ease-in-out infinite');
            else if (state.breathe) anims.push('lg-card-breathe 3.2s ease-in-out infinite');
            if (state.orbit) anims.push('lg-card-orbit 6.4s ease-in-out infinite');
            if (state.prism) anims.push('lg-card-prism 3.6s linear infinite');
            card.style.animation = anims.length ? anims.join(', ') : '';

            if (activeStudioCard === card) {
                positionShapeStudioUI();
            }
            syncResetPositionsButton();
            if (persist) persistCardTransforms();
        }

        function syncResetPositionsButton() {
            if (!resetPositionsBtn) return;
            let dirty = false;
            cardDragOffsets.forEach((pos) => {
                if (Math.abs(pos.x) > 0.5 || Math.abs(pos.y) > 0.5) dirty = true;
            });
            if (!dirty) {
                cardTransforms.forEach((t) => {
                    if (!isDefaultCardTransform(t)) dirty = true;
                });
            }
            resetPositionsBtn.disabled = !dirty;
        }

        function setCardOffset(card, x, y, { persist = false } = {}) {
            cardDragOffsets.set(card.id, { x, y });
            card.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
            if (activeStudioCard === card) positionShapeStudioUI();
            syncResetPositionsButton();
            if (persist) persistCardPositions();
        }

        function cancelHoldGesture() {
            if (!holdState) return;
            if (holdState.rafId) cancelAnimationFrame(holdState.rafId);
            holdState = null;
            if (holdRingEl) holdRingEl.hidden = true;
            if (holdFillEl) holdFillEl.style.strokeDashoffset = String(HOLD_RING_CIRCUMFERENCE);
        }

        function positionShapeStudioUI() {
            if (!activeStudioCard || !studioPopoverEl || studioPopoverEl.hidden) return;
            const rect = activeStudioCard.getBoundingClientRect();
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            if (rotateRingEl) {
                const diam = Math.round(Math.max(rect.width, rect.height) + 34);
                const cx = rect.left + rect.width / 2;
                const cy = rect.top + rect.height / 2;
                rotateRingEl.style.width = `${diam}px`;
                rotateRingEl.style.height = `${diam}px`;
                rotateRingEl.style.left = `${Math.round(cx - diam / 2)}px`;
                rotateRingEl.style.top = `${Math.round(cy - diam / 2)}px`;
                const state = getCardTransform(activeStudioCard.id);
                rotateRingEl.style.transform = `rotate(${state.rotateDeg}deg)`;
                rotateRingEl.hidden = state.spin || state.flipY || state.orbit;
            }
            const popW = studioPopoverEl.offsetWidth || 278;
            const popH = studioPopoverEl.offsetHeight || 290;
            const pos = clampStudioPopoverPos(rect, popW, popH, vw, vh, 24);
            studioPopoverEl.style.left = `${pos.left}px`;
            studioPopoverEl.style.top = `${pos.top}px`;
        }

        function syncShapeStudioControls() {
            if (!activeStudioCard) return;
            const state = getCardTransform(activeStudioCard.id);
            const labelMap = {
                'card-rect': 'Pill Rect',
                'card-circle': 'Circle',
                'card-square': 'Square',
            };
            if (studioTitleEl) {
                studioTitleEl.textContent = labelMap[activeStudioCard.id] || 'Shape Studio';
            }
            const roundedDeg = Math.round(state.rotateDeg);
            if (studioAngleEl) studioAngleEl.textContent = `${roundedDeg}°`;
            if (studioRotateSlider) studioRotateSlider.value = String(roundedDeg);
            if (studioScaleEl) studioScaleEl.textContent = `${state.scale.toFixed(2)}×`;
            if (studioScaleSlider) studioScaleSlider.value = String(state.scale);
            studioPopoverEl?.querySelectorAll('[data-ss-fx]').forEach((chip) => {
                const key = chip.getAttribute('data-ss-fx');
                chip.setAttribute('aria-pressed', String(Boolean(state[key])));
            });
        }

        function openShapeStudio(card) {
            if (!card || !studioPopoverEl) return;
            activeStudioCard = card;
            card.style.zIndex = String(++topDraggedCardZ);
            card.classList.add('is-hold-pop');
            setTimeout(() => card.classList.remove('is-hold-pop'), 280);
            try {
                navigator.vibrate?.(12);
            } catch {}
            studioPopoverEl.hidden = false;
            syncShapeStudioControls();
            positionShapeStudioUI();
            log(`shape studio opened → ${card.id}`, 'commit');
        }

        function closeShapeStudio() {
            activeStudioCard = null;
            if (studioPopoverEl) studioPopoverEl.hidden = true;
            if (rotateRingEl) rotateRingEl.hidden = true;
        }

        function resetSingleShape(card) {
            if (!card) return;
            cardTransforms.set(card.id, createDefaultCardTransform());
            applyCardTransform(card, { persist: true });
            setCardOffset(card, 0, 0, { persist: true });
            if (activeStudioCard === card) {
                syncShapeStudioControls();
                positionShapeStudioUI();
            }
            log(`shape reset → ${card.id}`, 'commit');
        }

        function resetSurfaceCardPositions() {
            closeShapeStudio();
            document.querySelectorAll('#card-rect, #card-circle, #card-square').forEach((card) => {
                card.classList.remove('is-dragging');
                cardTransforms.set(card.id, createDefaultCardTransform());
                applyCardTransform(card);
                setCardOffset(card, 0, 0);
            });
            persistCardPositions();
            persistCardTransforms();
            log('surface card layout → reset', 'commit');
        }

        function initShapeStudioBindings() {
            document.getElementById('ss-close')?.addEventListener('click', closeShapeStudio);
            document.getElementById('ss-done')?.addEventListener('click', closeShapeStudio);
            document.getElementById('ss-reset-shape')?.addEventListener('click', () => {
                if (activeStudioCard) resetSingleShape(activeStudioCard);
            });
            document.getElementById('ss-rot-zero')?.addEventListener('click', () => {
                if (!activeStudioCard) return;
                const state = getCardTransform(activeStudioCard.id);
                state.rotateDeg = 0;
                state.spin = false;
                applyCardTransform(activeStudioCard, { persist: true });
                syncShapeStudioControls();
            });
            studioPopoverEl?.querySelectorAll('[data-ss-rot-delta]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    if (!activeStudioCard) return;
                    const delta = parseFloat(btn.getAttribute('data-ss-rot-delta') || '0');
                    const state = getCardTransform(activeStudioCard.id);
                    state.spin = false;
                    state.flipY = false;
                    state.rotateDeg = normalizeAngleDeg(state.rotateDeg + delta);
                    applyCardTransform(activeStudioCard, { persist: true });
                    syncShapeStudioControls();
                });
            });
            studioRotateSlider?.addEventListener('input', () => {
                if (!activeStudioCard) return;
                const state = getCardTransform(activeStudioCard.id);
                state.spin = false;
                state.flipY = false;
                state.rotateDeg = normalizeAngleDeg(parseFloat(studioRotateSlider.value));
                applyCardTransform(activeStudioCard);
                syncShapeStudioControls();
            });
            studioRotateSlider?.addEventListener('change', () => {
                if (activeStudioCard) persistCardTransforms();
            });
            studioScaleSlider?.addEventListener('input', () => {
                if (!activeStudioCard) return;
                const state = getCardTransform(activeStudioCard.id);
                state.breathe = false;
                state.jelly = false;
                state.scale = clampScale(parseFloat(studioScaleSlider.value));
                applyCardTransform(activeStudioCard);
                syncShapeStudioControls();
            });
            studioScaleSlider?.addEventListener('change', () => {
                if (activeStudioCard) persistCardTransforms();
            });
            studioPopoverEl?.querySelectorAll('[data-ss-fx]').forEach((chip) => {
                chip.addEventListener('click', () => {
                    if (!activeStudioCard) return;
                    const key = chip.getAttribute('data-ss-fx');
                    const state = getCardTransform(activeStudioCard.id);
                    state[key] = !state[key];
                    if (key === 'jelly' && state.jelly) state.breathe = false;
                    if (key === 'breathe' && state.breathe) state.jelly = false;
                    if (key === 'flipY' && state.flipY) state.spin = false;
                    if (key === 'spin' && state.spin) state.flipY = false;
                    applyCardTransform(activeStudioCard, { persist: true });
                    syncShapeStudioControls();
                    log(`${activeStudioCard.id} fx ${key} → ${state[key] ? 'on' : 'off'}`, 'live');
                });
            });

            // Direct turntable drag-to-rotate handle around active shape
            rotateHandleEl?.addEventListener('pointerdown', (e) => {
                if (!activeStudioCard) return;
                e.preventDefault();
                e.stopPropagation();
                const card = activeStudioCard;
                const state = getCardTransform(card.id);
                state.spin = false;
                state.flipY = false;
                const rect = card.getBoundingClientRect();
                const cx = rect.left + rect.width / 2;
                const cy = rect.top + rect.height / 2;
                let lastAngle = computePointerAngleDeg(cx, cy, e.clientX, e.clientY);
                const onMove = (me) => {
                    const curAngle = computePointerAngleDeg(cx, cy, me.clientX, me.clientY);
                    const delta = computeAngleDeltaDeg(lastAngle, curAngle);
                    lastAngle = curAngle;
                    state.rotateDeg = normalizeAngleDeg(state.rotateDeg + delta);
                    applyCardTransform(card);
                    syncShapeStudioControls();
                };
                const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                    window.removeEventListener('pointercancel', onUp);
                    persistCardTransforms();
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
                window.addEventListener('pointercancel', onUp);
            });

            document.addEventListener('pointerdown', (e) => {
                if (!studioPopoverEl || studioPopoverEl.hidden) return;
                if (e.target.closest?.('#shape-studio-popover') || e.target.closest?.('#shape-rotate-ring')) return;
                if (activeStudioCard && e.target.closest?.(`#${activeStudioCard.id}`)) return;
                closeShapeStudio();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && studioPopoverEl && !studioPopoverEl.hidden) {
                    closeShapeStudio();
                }
            });
            window.addEventListener('resize', () => {
                if (activeStudioCard) positionShapeStudioUI();
            });
        }

        function initDraggableSurfaceCards() {
            const stageEl = document.getElementById('canvas');
            const savedPositions = loadSavedCardPositions();
            const savedTransforms = loadSavedCardTransforms();
            const cards = document.querySelectorAll('#card-rect, #card-circle, #card-square');
            cards.forEach((card) => {
                const savedT = savedTransforms[card.id];
                cardTransforms.set(card.id, savedT ? sanitizeCardTransform(savedT) : createDefaultCardTransform());
                applyCardTransform(card);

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
                    e.preventDefault();
                    cancelHoldGesture();
                    openShapeStudio(card);
                });

                card.addEventListener('pointerdown', (e) => {
                    if (e.button !== 0 && e.pointerType === 'mouse') return;
                    const startPos = cardDragOffsets.get(card.id) || { x: 0, y: 0 };
                    const startClientX = e.clientX;
                    const startClientY = e.clientY;
                    const cardRect = card.getBoundingClientRect();
                    const stageRect = stageEl?.getBoundingClientRect();
                    let moved = false;
                    let heldTriggered = false;

                    cancelHoldGesture();
                    const startMs = performance.now();
                    if (holdRingEl && holdFillEl) {
                        holdRingEl.style.left = `${startClientX}px`;
                        holdRingEl.style.top = `${startClientY}px`;
                        holdFillEl.style.strokeDashoffset = String(HOLD_RING_CIRCUMFERENCE);
                    }
                    const currentHold = { rafId: 0 };
                    holdState = currentHold;
                    const tickHold = () => {
                        if (holdState !== currentHold || moved || heldTriggered) return;
                        const elapsed = performance.now() - startMs;
                        const progress = computeHoldProgress(elapsed, HOLD_RING_DELAY_MS, HOLD_TRIGGER_MS);
                        if (holdRingEl && holdFillEl) {
                            holdRingEl.hidden = elapsed < HOLD_RING_DELAY_MS;
                            holdFillEl.style.strokeDashoffset = String(HOLD_RING_CIRCUMFERENCE * (1 - progress));
                        }
                        if (elapsed >= HOLD_TRIGGER_MS) {
                            heldTriggered = true;
                            cancelHoldGesture();
                            card.dataset.lgSuppressClickUntil = String(performance.now() + 280);
                            openShapeStudio(card);
                            return;
                        }
                        currentHold.rafId = requestAnimationFrame(tickHold);
                    };
                    currentHold.rafId = requestAnimationFrame(tickHold);

                    const minDx = stageRect ? (stageRect.left + 16) - cardRect.left : -480;
                    const maxDx = stageRect ? (stageRect.right - 16) - cardRect.right : 480;
                    const minDy = stageRect ? (stageRect.top + 56) - cardRect.top : -320;
                    const maxDy = stageRect ? (stageRect.bottom - 56) - cardRect.bottom : 320;

                    const onMove = (moveEv) => {
                        if (heldTriggered) return;
                        const rawDx = moveEv.clientX - startClientX;
                        const rawDy = moveEv.clientY - startClientY;
                        const dist = Math.hypot(rawDx, rawDy);
                        if (dist > HOLD_MOVE_CANCEL_PX) {
                            cancelHoldGesture();
                        }
                        if (!moved && dist > 4) {
                            if (activeStudioCard === card) closeShapeStudio();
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
                        cancelHoldGesture();
                        window.removeEventListener('pointermove', onMove);
                        window.removeEventListener('pointerup', onEnd);
                        window.removeEventListener('pointercancel', onEnd);
                        card.classList.remove('is-dragging');
                        if (moved && !heldTriggered) {
                            card.dataset.lgSuppressClickUntil = String(performance.now() + 140);
                            const finalPos = cardDragOffsets.get(card.id) || startPos;
                            persistCardPositions();
                            log(`moved ${card.id} → (${Math.round(finalPos.x)}, ${Math.round(finalPos.y)})`, 'live');
                        }
                    };

                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onEnd);
                    window.addEventListener('pointercancel', onEnd);
                });

                card.addEventListener('keydown', (e) => {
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

            resetPositionsBtn?.addEventListener('click', resetSurfaceCardPositions);
            initShapeStudioBindings();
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
            const next = normalizePlaygroundBackdropId(mode);
            const meta = getBackdropMeta(next);
            stageBackdropMode = next;
            document.body.classList.add('is-switching-backdrop');
            if (next === 'dark') {
                document.body.removeAttribute('data-stage-backdrop');
            } else {
                document.body.setAttribute('data-stage-backdrop', next);
            }
            void document.body.offsetHeight;
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    document.body.classList.remove('is-switching-backdrop');
                });
            });
            document.querySelectorAll('#backdrop-dropdown-menu .backdrop-dropdown-item[data-backdrop]').forEach((item) => {
                const isActive = item.dataset.backdrop === next;
                item.classList.toggle('active', isActive);
                item.setAttribute('aria-checked', String(isActive));
            });
            const bdLabelEl = document.getElementById('backdrop-dropdown-label');
            if (bdLabelEl) bdLabelEl.textContent = meta.label;
            const bdSwatchEl = document.getElementById('backdrop-dropdown-swatch');
            if (bdSwatchEl) bdSwatchEl.style.background = meta.swatch;
            if (typeof stocksState !== 'undefined' && stocksState.initialized) {
                renderStocksChart();
            }
            if (typeof segmentedInstance !== 'undefined' && segmentedInstance) {
                segmentedInstance.updateOptions({});
            }
            if (typeof knobInstance !== 'undefined' && knobInstance) {
                knobInstance.updateOptions({});
            }
            if (typeof ccState !== 'undefined' && ccState.initialized) {
                ccState.instances.output?.updateOptions({});
                ccState.instances.bass?.updateOptions({});
            }
            if (typeof updateA11yContrastReadout === 'function') {
                updateA11yContrastReadout();
            }
            if (!silent) {
                log(`backdrop → ${meta.label}`, 'commit');
            }
        }

        // ═══════════════════════════════════════════════════════════════
        // UTILS
        // ═══════════════════════════════════════════════════════════════

        function getVar(name) {
            return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '0';
        }
        function setVar(name, val) {
            document.documentElement.style.setProperty(name, val);
        }
        function hexToRgba(hex, a = 1) {
            const r = parseInt(hex.slice(1, 3), 16);
            const g = parseInt(hex.slice(3, 5), 16);
            const b = parseInt(hex.slice(5, 7), 16);
            return `rgba(${r},${g},${b},${a})`;
        }
        function hexToRgbArr(hex) {
            return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
        }

        // ── Logging ──────────────────────────────────────────────────
        const logOutput = document.getElementById('log-output');
        let logLines = [];
        function log(msg, type = 'live') {
            const now = new Date().toLocaleTimeString('en-US', { hour12: false });
            const line = document.createElement('div');
            line.className = `log-line${type === 'commit' ? ' commit' : type === 'warn' ? ' warn' : ''}`;
            line.textContent = `${now}  ${msg}`;
            logOutput.prepend(line);
            logLines.unshift(line);
            if (logLines.length > 80) { logLines.pop().remove(); }
        }

        // ── Toast ────────────────────────────────────────────────────
        const TOAST_ICONS = {
            success: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 8.5 6.5 12 13 4.5"/></svg>',
            info: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><line x1="8" y1="7" x2="8" y2="11"/><circle cx="8" cy="4.7" r="0.6" fill="currentColor" stroke="none"/></svg>',
            warn: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2L14.2 13H1.8L8 2.2Z"/><line x1="8" y1="6.4" x2="8" y2="9.4"/><circle cx="8" cy="11.4" r="0.55" fill="currentColor" stroke="none"/></svg>',
            error: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><line x1="5.6" y1="5.6" x2="10.4" y2="10.4"/><line x1="10.4" y1="5.6" x2="5.6" y2="10.4"/></svg>',
        };
        let toastTimer = null;

        function showToast(msg = 'Copied!') {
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

        // ═══════════════════════════════════════════════════════════════
        // PANEL CONTROLS — wire every range/toggle/select generically
        // ═══════════════════════════════════════════════════════════════

        // Debounce timer for rebuilds that are expensive
        const rebuildTimers = {};
        function debounce(key, fn, delay = 320) {
            clearTimeout(rebuildTimers[key]);
            rebuildTimers[key] = setTimeout(fn, delay);
        }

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

        function restorePresetRevertSnapshot(snapshot) {
            if (!snapshot) return;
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

        function applyOpticalPreset(key, { isPreview = false } = {}) {
            const isCustom = typeof key === 'string' && key.startsWith('user:');
            const customKey = isCustom ? key.slice(5) : null;
            const preset = isCustom ? customPresets[customKey] : OPTICAL_PRESETS[key];
            if (!preset) return;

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
            log(`${isPreview ? 'preview' : 'preset'} → ${preset.label}`, isPreview ? 'info' : 'commit');
        }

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
            if (e.key === 'Escape' && backdropDropdownMenu && !backdropDropdownMenu.hidden) {
                setBackdropDropdownOpen(false);
                backdropDropdownTrigger?.focus();
            }
        });
        setStageBackdrop(DEFAULT_BACKDROP_ID, { silent: true });
        const backdropFileInput = document.getElementById('backdrop-image-file');
        document.getElementById('btn-backdrop-upload-menu')?.addEventListener('click', () => {
            setBackdropDropdownOpen(false);
            backdropFileInput?.click();
        });
        backdropFileInput?.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            if (customBackdropObjectUrl) {
                URL.revokeObjectURL(customBackdropObjectUrl);
            }
            customBackdropObjectUrl = URL.createObjectURL(file);
            document.documentElement.style.setProperty('--lg-custom-wallpaper', `url("${customBackdropObjectUrl}")`);
            setStageBackdrop('image', { silent: true });
            log(`backdrop image → ${file.name}`, 'commit');
            e.target.value = '';
        });

        window.addEventListener('keydown', (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && activeTab === 'input') {
                e.preventDefault();
                inputInstance?.focus();
            } else if ((e.metaKey || e.ctrlKey) && e.key === '/' && activeTab === 'os') {
                e.preventDefault();
                osInputInstance?.focus();
            }
        });

        // ═══════════════════════════════════════════════════════════════
        // GLASS OS LIVE COMPOSITION + METABALL CLUSTER
        // ═══════════════════════════════════════════════════════════════

        let osInitialized = false;
        let osRimEnabled = false;
        let osRimHandles = [];
        let osClockTimer = null;
        let osMenuInstance = null;
        let osSegmentedInstance = null;
        let osInputInstance = null;
        let osKnobInstance = null;
        let osSliderInstance = null;
        let osSwitchOrbInstance = null;
        let osSwitchRimInstance = null;
        let osToastBtnInstance = null;
        let osModalBtnInstance = null;
        let osDockInstance = null;
        let osToastInstance = null;
        let osModalInstance = null;
        let osMetaballInstance = null;

        const osMetaOpts = {
            width: 440,
            height: 224,
            smoothK: 34,
            motionMode: 'free',
            cohesion: 0.4,
            refractiveIndex: 1.85,
            glassThickness: 110,
            bezelWidth: 26,
            refractionScale: 1.65,
            specularAlpha: 0.8,
            aberration: 0.75,
        };

        function syncOsFullscreenButtons() {
            const hidden = document.body.classList.contains('panel-hidden');
            const label = hidden ? 'Show Inspector' : 'Full-Screen OS';
            const b1 = document.getElementById('btn-os-fullscreen');
            const b2 = document.getElementById('btn-os-stage-fullscreen');
            if (b1) b1.textContent = label;
            if (b2) {
                b2.textContent = label;
                b2.classList.toggle('active', hidden);
            }
        }

        function syncOsRimGlow(enabled) {
            osRimEnabled = Boolean(enabled);
            osRimHandles.forEach(h => h?.destroy?.());
            osRimHandles = [];
            document.getElementById('os-panel-rim-toggle')?.classList.toggle('on', osRimEnabled);
            document.getElementById('os-panel-rim-toggle')?.setAttribute('aria-checked', String(osRimEnabled));
            if (osSwitchRimInstance && osSwitchRimInstance.checked !== osRimEnabled) {
                osSwitchRimInstance.setChecked(osRimEnabled, true);
            }
            if (!osRimEnabled) return;
            document.querySelectorAll('#os-control-card, #os-metaball-card, #os-topbar-surface').forEach((el, idx) => {
                osRimHandles.push(LiquidGlass.addGlowPulse(el, {
                    period: 4.2 + idx * 0.5,
                    radius: 180,
                    intensity: 1.0,
                }));
            });
        }

        function syncOsMetaballModeUI(mode) {
            osMetaOpts.motionMode = mode;
            document.querySelectorAll('#os-metaball-mode-group .stage-chip-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.metaMode === mode);
            });
            document.querySelectorAll('#os-panel-meta-mode .seg-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.val === mode);
            });
            osMetaballInstance?.setMotionMode(mode);
        }

        function updateOsMetaballMetaLabel() {
            const metaEl = document.getElementById('os-metaball-meta');
            if (!metaEl || !osMetaballInstance) return;
            const total = osMetaballInstance.getDroplets().length;
            const groups = osMetaballInstance.getGroupCount();
            metaEl.textContent = `${total} droplets · ${groups} ${groups === 1 ? 'merged group' : 'groups'}`;
        }

        function updateOsClock() {
            const el = document.getElementById('os-clock');
            if (!el) return;
            const now = new Date();
            el.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }

        function initOsMetaballs() {
            osMetaballInstance?.destroy?.();
            const mount = document.getElementById('os-metaball-mount');
            if (!mount) return;
            mount.innerHTML = '';
            const availW = Math.max(260, Math.min(440, (mount.parentElement?.clientWidth || 440) - 8));
            osMetaOpts.width = availW;
            osMetaballInstance = LiquidGlass.createMetaballCluster(mount, {
                ...osMetaOpts,
                droplets: [
                    { id: 'd1', x: availW * 0.31, y: 112, r: 44 },
                    { id: 'd2', x: availW * 0.49, y: 106, r: 38 },
                    { id: 'd3', x: availW * 0.67, y: 120, r: 34 },
                ],
                onMergeChange: () => updateOsMetaballMetaLabel(),
            });
            updateOsMetaballMetaLabel();
        }

        function initGlassOS() {
            if (osInitialized) return;
            osInitialized = true;

            LiquidGlass.initPill('#os-topbar-surface', {
                refractiveIndex: 1.68,
                glassThickness: 86,
                bezelWidth: 22,
                refractionScale: 1.35,
                specularAlpha: 0.62,
                maxTilt: 2,
                magneticPull: 0,
                enableOrb: orbEnabled,
            });
            LiquidGlass.initCard('#os-control-card, #os-metaball-card', {
                refractiveIndex: 1.78,
                glassThickness: 105,
                bezelWidth: 26,
                refractionScale: 1.4,
                specularAlpha: 0.68,
                cornerSmoothing: 2.8,
                maxTilt: 3,
                magneticPull: 0,
                enableOrb: orbEnabled,
            });

            updateOsClock();
            if (!osClockTimer) osClockTimer = setInterval(updateOsClock, 15000);

            const menuMount = document.getElementById('os-menu-mount');
            if (menuMount) {
                menuMount.innerHTML = '';
                osMenuInstance = LiquidGlass.createMenu(menuMount, {
                    triggerLabel: 'Glass OS',
                    triggerIcon: '<i class="fa-solid fa-sparkles"></i>',
                    items: [
                        { id: 'about', label: 'About Glass OS', icon: '<i class="fa-solid fa-circle-info"></i>', shortcut: '⌘I' },
                        { id: 'orbit', label: 'Orbit Droplets', icon: '<i class="fa-solid fa-atom"></i>', shortcut: '⌘O' },
                        { id: 'toast', label: 'Send Notification', icon: '<i class="fa-solid fa-bell"></i>', shortcut: '⌘N' },
                        { id: 'fullscreen', label: 'Toggle Full-Screen', icon: '<i class="fa-solid fa-expand"></i>', shortcut: '⌘F' },
                    ],
                    onSelect: (item) => {
                        const id = typeof item === 'string' ? item : item?.id;
                        if (id === 'about') osModalInstance?.open();
                        if (id === 'orbit') syncOsMetaballModeUI('orbit');
                        if (id === 'toast') {
                            osToastInstance?.show({
                                tone: 'info',
                                title: 'Glass OS Active',
                                badge: '60 FPS',
                                detail: 'All surfaces, controls, and metaballs compositing live.',
                            });
                        }
                        if (id === 'fullscreen') document.getElementById('btn-hide')?.click();
                        log(`os menu → ${item?.label ?? id}`, 'commit');
                    },
                });
            }

            const segMount = document.getElementById('os-segmented-mount');
            if (segMount) {
                segMount.innerHTML = '';
                osSegmentedInstance = LiquidGlass.createSegmented(segMount, {
                    items: [
                        { id: 'studio', label: 'Studio' },
                        { id: 'focus', label: 'Focus' },
                        { id: 'zen', label: 'Zen' },
                    ],
                    value: 'studio',
                    height: 38,
                    onChange: (val) => {
                        document.querySelectorAll('#os-panel-focus-mode .seg-btn').forEach(b => {
                            b.classList.toggle('active', b.dataset.val === val);
                        });
                        if (val === 'zen') syncOsMetaballModeUI('orbit');
                        else if (val === 'focus') syncOsMetaballModeUI('coalesce');
                        else syncOsMetaballModeUI('free');
                        log(`os mode → ${val}`, 'commit');
                    },
                });
            }

            const inputMount = document.getElementById('os-input-mount');
            if (inputMount) {
                inputMount.innerHTML = '';
                osInputInstance = LiquidGlass.createInput(inputMount, {
                    width: 440,
                    height: 46,
                    placeholder: 'Search Glass OS actions (droplets, orbit, toast, modal)...',
                    shortcutHint: '⌘/',
                    onChange: (q) => {
                        const statusEl = document.getElementById('os-spotlight-status');
                        if (!statusEl) return;
                        const clean = q.trim().toLowerCase();
                        if (!clean) {
                            statusEl.textContent = 'Spotlight ready — try typing "droplets", "toast", "modal", or "orbit"';
                            return;
                        }
                        if ('orbit'.includes(clean) || 'droplets'.includes(clean)) {
                            statusEl.textContent = 'Action match: Press Enter to start Liquid Orbit physics';
                        } else if ('toast'.includes(clean) || 'notify'.includes(clean)) {
                            statusEl.textContent = 'Action match: Press Enter to spawn refractive notification';
                        } else if ('modal'.includes(clean) || 'about'.includes(clean)) {
                            statusEl.textContent = 'Action match: Press Enter to open Glass OS System Modal';
                        } else {
                            statusEl.textContent = `Filtering Glass OS workspace for "${q.trim()}"`;
                        }
                    },
                    onSubmit: (q) => {
                        const clean = q.trim().toLowerCase();
                        if (clean.includes('orbit') || clean.includes('drop')) {
                            syncOsMetaballModeUI('orbit');
                        } else if (clean.includes('toast') || clean.includes('not')) {
                            osToastInstance?.show({ tone: 'success', title: 'Spotlight Triggered', badge: 'OS', detail: `Executed "${q}"` });
                        } else if (clean.includes('modal') || clean.includes('about')) {
                            osModalInstance?.open();
                        } else {
                            osToastInstance?.show({ tone: 'info', title: 'Spotlight Search', badge: 'Query', detail: `Ran OS command "${q || 'Status Check'}"` });
                        }
                    },
                });
            }

            const knobMount = document.getElementById('os-knob-mount');
            if (knobMount) {
                knobMount.innerHTML = '';
                osKnobInstance = LiquidGlass.createKnob(knobMount, {
                    size: 96,
                    value: 68,
                    label: 'Index η',
                    unit: '%',
                    onChange: (val) => {
                        const ri = 1.2 + (val / 100) * 1.3;
                        osMetaballInstance?.updateOptions({ refractiveIndex: ri });
                    },
                });
            }

            const swOrbMount = document.getElementById('os-switch-orb-mount');
            if (swOrbMount) {
                swOrbMount.innerHTML = '';
                osSwitchOrbInstance = LiquidGlass.createSwitch(swOrbMount, {
                    trackWidth: 92,
                    trackHeight: 40,
                    thumbWidth: 74,
                    thumbHeight: 50,
                    checked: orbEnabled,
                    onChange: (checked) => {
                        setFeatureEnabled('orb', checked, { refresh: true });
                        log(`os orb → ${checked ? 'ON' : 'OFF'}`, 'commit');
                    },
                });
            }

            const swRimMount = document.getElementById('os-switch-rim-mount');
            if (swRimMount) {
                swRimMount.innerHTML = '';
                osSwitchRimInstance = LiquidGlass.createSwitch(swRimMount, {
                    trackWidth: 92,
                    trackHeight: 40,
                    thumbWidth: 74,
                    thumbHeight: 50,
                    checked: osRimEnabled,
                    colorOn: [129, 140, 248, 0.55],
                    onChange: (checked) => {
                        syncOsRimGlow(checked);
                        log(`os rim → ${checked ? 'ON' : 'OFF'}`, 'commit');
                    },
                });
            }

            const slMount = document.getElementById('os-slider-mount');
            if (slMount) {
                slMount.innerHTML = '';
                osSliderInstance = LiquidGlass.createSlider(slMount, {
                    trackWidth: 280,
                    trackHeight: 14,
                    thumbWidth: 68,
                    thumbHeight: 44,
                    value: 56,
                    labelPosition: 'top',
                    onChange: (val) => {
                        const blendK = 12 + (val / 100) * 48;
                        osMetaballInstance?.setSmoothK(blendK);
                    },
                });
            }

            const toastMount = document.getElementById('os-toast-mount');
            if (toastMount) {
                toastMount.innerHTML = '';
                osToastInstance = LiquidGlass.createToast(toastMount, {
                    placement: 'contained',
                    position: 'bottom-right',
                    maxVisible: 3,
                    duration: 4000,
                });
            }

            const modalMount = document.getElementById('os-modal-mount');
            if (modalMount) {
                modalMount.innerHTML = '';
                osModalInstance = LiquidGlass.createModal(modalMount, {
                    placement: 'contained',
                    badge: 'Glass OS 1.0',
                    title: 'Spatial Refraction Engine',
                    content: 'Every widget on this desktop runs real-time Snell displacement, spring physics, and smooth-min liquid metaball fusion.',
                    confirmLabel: 'Coalesce Droplets',
                    cancelLabel: 'Dismiss',
                    onConfirm: () => {
                        syncOsMetaballModeUI('coalesce');
                        osToastInstance?.show({
                            tone: 'success',
                            title: 'Droplets Coalescing',
                            badge: 'Metaballs',
                            detail: 'Surface tension pulled liquid droplets into a single lens.',
                        });
                    },
                });
            }

            const btnToastMount = document.getElementById('os-btn-toast-mount');
            if (btnToastMount) {
                btnToastMount.innerHTML = '';
                osToastBtnInstance = LiquidGlass.createButton(btnToastMount, {
                    label: 'Notify',
                    variant: 'primary',
                    size: 'sm',
                    icon: '<i class="fa-solid fa-bell"></i>',
                    onClick: () => {
                        osToastInstance?.show({
                            tone: 'info',
                            title: 'Desktop Notification',
                            badge: 'Live',
                            detail: 'Snell glass card stacked cleanly in Glass OS.',
                        });
                    },
                });
            }

            const btnModalMount = document.getElementById('os-btn-modal-mount');
            if (btnModalMount) {
                btnModalMount.innerHTML = '';
                osModalBtnInstance = LiquidGlass.createButton(btnModalMount, {
                    label: 'System Sheet',
                    variant: 'glass',
                    size: 'sm',
                    icon: '<i class="fa-solid fa-sliders"></i>',
                    onClick: () => osModalInstance?.open(),
                });
            }

            const dockMount = document.getElementById('os-dock-mount');
            if (dockMount) {
                dockMount.innerHTML = '';
                osDockInstance = LiquidGlass.createDock(dockMount, {
                    activeId: 'droplets',
                    itemSize: 48,
                    gap: 10,
                    items: [
                        { id: 'surfaces', label: 'Surface Lab', icon: '<i class="fa-solid fa-cubes"></i>' },
                        { id: 'droplets', label: 'Orbit Merge', icon: '<i class="fa-solid fa-droplet"></i>' },
                        { id: 'notify', label: 'Toast Alert', icon: '<i class="fa-solid fa-bell"></i>' },
                        { id: 'sheet', label: 'System Sheet', icon: '<i class="fa-solid fa-window-restore"></i>' },
                        { id: 'backdrop', label: 'Cycle Backdrop', icon: '<i class="fa-solid fa-palette"></i>' },
                    ],
                    onSelect: (id) => {
                        if (id === 'surfaces') {
                            document.querySelector('#main-tabs .tab-btn[data-tab="surface"]')?.click();
                        } else if (id === 'droplets') {
                            const nextMode = osMetaOpts.motionMode === 'orbit' ? 'free' : 'orbit';
                            syncOsMetaballModeUI(nextMode);
                        } else if (id === 'notify') {
                            osToastInstance?.show({
                                tone: 'success',
                                title: 'Dock Action',
                                badge: 'OS Dock',
                                detail: 'Launched refractive alert from Glass OS dock.',
                            });
                        } else if (id === 'sheet') {
                            osModalInstance?.open();
                        } else if (id === 'backdrop') {
                            setStageBackdrop(getNextBackdropId(stageBackdropMode));
                        }
                        log(`os dock → ${id}`, 'commit');
                    },
                });
            }

            initOsMetaballs();
            syncOsFullscreenButtons();
        }

        // Glass OS Stage + Panel Event Bindings
        document.getElementById('btn-os-stage-fullscreen')?.addEventListener('click', () => {
            document.getElementById('btn-hide')?.click();
            syncOsFullscreenButtons();
        });
        document.getElementById('btn-os-fullscreen')?.addEventListener('click', () => {
            document.getElementById('btn-hide')?.click();
            syncOsFullscreenButtons();
        });
        document.getElementById('btn-os-spawn-toast')?.addEventListener('click', () => {
            osToastInstance?.show({
                tone: 'info',
                title: 'System Alert',
                badge: 'Glass OS',
                detail: 'Optical notification rendered over live backdrop.',
            });
        });
        document.getElementById('btn-os-open-modal')?.addEventListener('click', () => {
            osModalInstance?.open();
        });
        document.getElementById('btn-os-reset-scene')?.addEventListener('click', () => {
            osInitialized = false;
            syncOsRimGlow(false);
            initGlassOS();
            log('glass os workspace reset', 'commit');
        });
        document.getElementById('os-panel-rim-toggle')?.addEventListener('click', () => {
            syncOsRimGlow(!osRimEnabled);
        });
        document.getElementById('os-panel-focus-mode')?.querySelectorAll('.seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                osSegmentedInstance?.setValue(btn.dataset.val);
            });
        });

        document.getElementById('os-metaball-mode-group')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.stage-chip-btn[data-meta-mode]');
            if (!btn) return;
            syncOsMetaballModeUI(btn.dataset.metaMode);
            log(`metaballs → ${btn.dataset.metaMode}`, 'commit');
        });
        document.getElementById('os-panel-meta-mode')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.seg-btn[data-val]');
            if (!btn) return;
            syncOsMetaballModeUI(btn.dataset.val);
            log(`metaballs → ${btn.dataset.val}`, 'commit');
        });
        document.getElementById('btn-os-add-droplet')?.addEventListener('click', () => {
            osMetaballInstance?.addDroplet();
            updateOsMetaballMetaLabel();
            log('added liquid droplet', 'commit');
        });
        document.getElementById('btn-os-remove-droplet')?.addEventListener('click', () => {
            if (osMetaballInstance?.removeDroplet()) {
                updateOsMetaballMetaLabel();
                log('removed liquid droplet', 'commit');
            }
        });
        document.getElementById('btn-os-reset-droplets')?.addEventListener('click', () => {
            syncOsMetaballModeUI('free');
            osMetaballInstance?.resetDroplets();
            updateOsMetaballMetaLabel();
            log('reset metaball cluster', 'commit');
        });

        function bindPanelRange(id, onValue) {
            const ctrl = document.getElementById(id);
            const input = ctrl?.querySelector('input[type="range"]');
            if (!input || typeof onValue !== 'function') return;
            input.addEventListener('input', () => {
                const v = parseFloat(input.value);
                if (Number.isFinite(v)) onValue(v);
            });
        }

        bindPanelRange('os-meta-smoothK', v => {
            osMetaOpts.smoothK = v;
            osMetaballInstance?.setSmoothK(v);
            updateOsMetaballMetaLabel();
        });
        bindPanelRange('os-meta-cohesion', v => {
            osMetaOpts.cohesion = v;
            osMetaballInstance?.setCohesion(v);
        });
        bindPanelRange('os-meta-refractiveIndex', v => {
            osMetaOpts.refractiveIndex = v;
            osMetaballInstance?.updateOptions({ refractiveIndex: v });
        });
        bindPanelRange('os-meta-refractionScale', v => {
            osMetaOpts.refractionScale = v;
            osMetaballInstance?.updateOptions({ refractionScale: v });
        });
        bindPanelRange('os-meta-specularAlpha', v => {
            osMetaOpts.specularAlpha = v;
            osMetaballInstance?.updateOptions({ specularAlpha: v });
        });
        bindPanelRange('os-meta-aberration', v => {
            osMetaOpts.aberration = v;
            osMetaballInstance?.updateOptions({ aberration: v });
        });

        // ═══════════════════════════════════════════════════════════════
        // STOCK CARDS & DYNAMIC 7-DAY PRICE CHART WORKSPACE
        // ═══════════════════════════════════════════════════════════════

        const BASE_STOCK_ASSETS = [
            {
                symbol: 'NVDA',
                name: 'NVIDIA Corp',
                sector: 'Semis',
                exchange: 'NASDAQ',
                accent: '#34D399',
                series7d: [
                    { dayLabel: 'Dec 12', isoDate: '2026-12-12', open: 136.14, high: 138.40, low: 134.90, close: 137.85, volume: 42800000 },
                    { dayLabel: 'Dec 13', isoDate: '2026-12-13', open: 137.90, high: 139.65, low: 136.20, close: 136.80, volume: 39100000 },
                    { dayLabel: 'Dec 14', isoDate: '2026-12-14', open: 136.95, high: 140.10, low: 136.40, close: 139.42, volume: 44600000 },
                    { dayLabel: 'Dec 15', isoDate: '2026-12-15', open: 139.50, high: 141.90, low: 138.70, close: 141.15, volume: 48200000 },
                    { dayLabel: 'Dec 16', isoDate: '2026-12-16', open: 140.80, high: 142.30, low: 139.20, close: 140.05, volume: 41700000 },
                    { dayLabel: 'Dec 17', isoDate: '2026-12-17', open: 140.25, high: 143.60, low: 139.85, close: 142.40, volume: 46500000 },
                    { dayLabel: 'Dec 18', isoDate: '2026-12-18', open: 142.10, high: 144.20, low: 141.15, close: 143.58, volume: 49300000 },
                ],
            },
            {
                symbol: 'AAPL',
                name: 'Apple Inc.',
                sector: 'Tech',
                exchange: 'NASDAQ',
                accent: '#60A5FA',
                series7d: [
                    { dayLabel: 'Dec 12', isoDate: '2026-12-12', open: 229.40, high: 231.20, low: 228.50, close: 230.65, volume: 36400000 },
                    { dayLabel: 'Dec 13', isoDate: '2026-12-13', open: 230.70, high: 232.90, low: 229.85, close: 232.40, volume: 34200000 },
                    { dayLabel: 'Dec 14', isoDate: '2026-12-14', open: 232.10, high: 233.60, low: 230.90, close: 231.20, volume: 31800000 },
                    { dayLabel: 'Dec 15', isoDate: '2026-12-15', open: 231.35, high: 234.45, low: 231.05, close: 233.85, volume: 38900000 },
                    { dayLabel: 'Dec 16', isoDate: '2026-12-16', open: 233.90, high: 235.10, low: 232.60, close: 234.40, volume: 35600000 },
                    { dayLabel: 'Dec 17', isoDate: '2026-12-17', open: 234.15, high: 236.05, low: 233.40, close: 235.72, volume: 37100000 },
                    { dayLabel: 'Dec 18', isoDate: '2026-12-18', open: 235.60, high: 237.20, low: 234.80, close: 236.48, volume: 40500000 },
                ],
            },
            {
                symbol: 'MSFT',
                name: 'Microsoft Corp',
                sector: 'Tech',
                exchange: 'NASDAQ',
                accent: '#A78BFA',
                series7d: [
                    { dayLabel: 'Dec 12', isoDate: '2026-12-12', open: 446.20, high: 448.80, low: 444.10, close: 447.60, volume: 21500000 },
                    { dayLabel: 'Dec 13', isoDate: '2026-12-13', open: 447.90, high: 451.40, low: 447.00, close: 450.25, volume: 23100000 },
                    { dayLabel: 'Dec 14', isoDate: '2026-12-14', open: 450.10, high: 452.00, low: 446.80, close: 448.10, volume: 19800000 },
                    { dayLabel: 'Dec 15', isoDate: '2026-12-15', open: 448.25, high: 449.90, low: 444.60, close: 445.40, volume: 22400000 },
                    { dayLabel: 'Dec 16', isoDate: '2026-12-16', open: 445.80, high: 448.20, low: 443.90, close: 447.85, volume: 20700000 },
                    { dayLabel: 'Dec 17', isoDate: '2026-12-17', open: 448.00, high: 451.80, low: 447.20, close: 451.15, volume: 24300000 },
                    { dayLabel: 'Dec 18', isoDate: '2026-12-18', open: 451.30, high: 454.10, low: 450.40, close: 453.40, volume: 25600000 },
                ],
            },
            {
                symbol: 'TSLA',
                name: 'Tesla, Inc.',
                sector: 'Mobility',
                exchange: 'NASDAQ',
                accent: '#FBBF24',
                series7d: [
                    { dayLabel: 'Dec 12', isoDate: '2026-12-12', open: 356.80, high: 361.40, low: 352.10, close: 359.20, volume: 68400000 },
                    { dayLabel: 'Dec 13', isoDate: '2026-12-13', open: 358.90, high: 362.00, low: 350.40, close: 352.15, volume: 72100000 },
                    { dayLabel: 'Dec 14', isoDate: '2026-12-14', open: 352.40, high: 355.80, low: 346.90, close: 348.60, volume: 69500000 },
                    { dayLabel: 'Dec 15', isoDate: '2026-12-15', open: 349.10, high: 354.50, low: 347.20, close: 353.40, volume: 64200000 },
                    { dayLabel: 'Dec 16', isoDate: '2026-12-16', open: 353.00, high: 356.20, low: 345.60, close: 347.80, volume: 71800000 },
                    { dayLabel: 'Dec 17', isoDate: '2026-12-17', open: 348.10, high: 352.40, low: 344.20, close: 349.90, volume: 66300000 },
                    { dayLabel: 'Dec 18', isoDate: '2026-12-18', open: 349.60, high: 353.10, low: 343.80, close: 346.45, volume: 74900000 },
                ],
            },
            {
                symbol: 'AMD',
                name: 'Advanced Micro Devices',
                sector: 'Semis',
                exchange: 'NASDAQ',
                accent: '#FB7185',
                series7d: [
                    { dayLabel: 'Dec 12', isoDate: '2026-12-12', open: 148.20, high: 150.60, low: 146.90, close: 149.40, volume: 39200000 },
                    { dayLabel: 'Dec 13', isoDate: '2026-12-13', open: 149.60, high: 152.10, low: 148.40, close: 151.35, volume: 41800000 },
                    { dayLabel: 'Dec 14', isoDate: '2026-12-14', open: 151.10, high: 152.90, low: 147.80, close: 148.60, volume: 38400000 },
                    { dayLabel: 'Dec 15', isoDate: '2026-12-15', open: 148.50, high: 149.80, low: 144.30, close: 145.20, volume: 43600000 },
                    { dayLabel: 'Dec 16', isoDate: '2026-12-16', open: 145.40, high: 147.60, low: 143.50, close: 146.95, volume: 37900000 },
                    { dayLabel: 'Dec 17', isoDate: '2026-12-17', open: 147.00, high: 148.90, low: 144.10, close: 145.40, volume: 35700000 },
                    { dayLabel: 'Dec 18', isoDate: '2026-12-18', open: 145.60, high: 147.10, low: 143.20, close: 144.35, volume: 40100000 },
                ],
            },
            {
                symbol: 'RKLB',
                name: 'Rocket Lab USA',
                sector: 'Aero',
                exchange: 'NASDAQ',
                accent: '#2DD4BF',
                series7d: [
                    { dayLabel: 'Dec 12', isoDate: '2026-12-12', open: 24.80, high: 25.90, low: 24.30, close: 25.45, volume: 18400000 },
                    { dayLabel: 'Dec 13', isoDate: '2026-12-13', open: 25.50, high: 26.85, low: 25.15, close: 26.60, volume: 22600000 },
                    { dayLabel: 'Dec 14', isoDate: '2026-12-14', open: 26.70, high: 27.90, low: 26.10, close: 27.45, volume: 25100000 },
                    { dayLabel: 'Dec 15', isoDate: '2026-12-15', open: 27.40, high: 28.40, low: 26.65, close: 26.95, volume: 21300000 },
                    { dayLabel: 'Dec 16', isoDate: '2026-12-16', open: 27.05, high: 28.95, low: 26.90, close: 28.60, volume: 26700000 },
                    { dayLabel: 'Dec 17', isoDate: '2026-12-17', open: 28.55, high: 29.70, low: 28.10, close: 29.25, volume: 29400000 },
                    { dayLabel: 'Dec 18', isoDate: '2026-12-18', open: 29.30, high: 30.85, low: 28.95, close: 30.42, volume: 33200000 },
                ],
            },
        ];

        const stocksState = {
            initialized: false,
            assets: cloneStockAssets(BASE_STOCK_ASSETS),
            selectedSymbols: ['NVDA'],
            sectorFilter: 'all',
            searchQuery: '',
            mode: 'area', // 'area' | 'candle' | 'compare'
            multiCompare: false,
            smoothCurve: true,
            showVolume: true,
            showBaseline: true,
            liveStream: false,
            detailExpanded: false,
            volatility: 0.005,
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
            hoverDayIndex: null,
            liveTimer: null,
            renderedSignature: '',
        };

        function formatCompactVol(v) {
            if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
            if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
            if (v >= 1_000) return `${(v / 1_000).toFixed(0)}K`;
            return String(Math.round(v));
        }

        function formatUsdPrice(n) {
            return `$${Number(n).toFixed(2)}`;
        }

        function getFilteredStockAssets() {
            const q = stocksState.searchQuery.trim().toLowerCase();
            return stocksState.assets.filter(asset => {
                if (stocksState.sectorFilter !== 'all' && asset.sector !== stocksState.sectorFilter) {
                    return false;
                }
                if (q) {
                    const hay = `${asset.symbol} ${asset.name} ${asset.sector}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                }
                return true;
            });
        }

        function getSelectedStockAssets() {
            const picked = stocksState.selectedSymbols
                .map(sym => stocksState.assets.find(a => a.symbol === sym))
                .filter(Boolean);
            return picked.length ? picked : [stocksState.assets[0]];
        }

        function buildCardSparklineSvg(asset) {
            const stats = computeStockStats7D(asset.series7d);
            const vals = asset.series7d.map(pt => pt.close);
            const min = Math.min(...vals);
            const max = Math.max(...vals);
            const span = Math.max(0.01, max - min);
            const W = 180;
            const H = 42;
            const coords = vals.map((val, i) => ({
                x: (i / Math.max(1, vals.length - 1)) * (W - 6) + 3,
                y: 4 + (1 - (val - min) / span) * (H - 8),
            }));
            const lineD = computeSmoothSplinePath(coords, stocksState.smoothCurve, 0.22);
            const last = coords[coords.length - 1];
            const first = coords[0];
            const areaD = `${lineD} L ${last.x.toFixed(2)} ${H} L ${first.x.toFixed(2)} ${H} Z`;
            const strokeColor = stats.isGain ? '#34D399' : '#F87171';
            const gradId = `spark-grad-${asset.symbol}`;

            return `
                <defs>
                    <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.32" />
                        <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0.0" />
                    </linearGradient>
                </defs>
                <path d="${areaD}" fill="url(#${gradId})" />
                <path d="${lineD}" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                <circle cx="${last.x.toFixed(2)}" cy="${last.y.toFixed(2)}" r="3.2" fill="${strokeColor}" />
            `;
        }

        function applyStocksChartCardVars() {
            const chartCard = document.getElementById('stocks-chart-card');
            if (!chartCard) return;
            chartCard.style.setProperty('--stocks-card-radius', `${stocksState.borderRadius}px`);
            chartCard.style.setProperty('--stocks-card-tint-alpha', stocksState.tintOpacity.toFixed(2));
            chartCard.style.setProperty('--stocks-card-tint-alpha-light', Math.min(0.90, stocksState.tintOpacity + 0.28).toFixed(2));
            // Override inherited :root --lg-* vars so LiquidGlassSurface reads this card's custom optics
            chartCard.style.setProperty('--lg-blur', String(stocksState.blur));
            chartCard.style.setProperty('--lg-saturation', String(stocksState.saturation));
            chartCard.style.setProperty('--lg-brightness', String(stocksState.brightness));
            chartCard.style.setProperty('--lg-grain', String(stocksState.grain));
            chartCard.style.setProperty('--lg-refractive-index', String(stocksState.refractiveIndex));
            chartCard.style.setProperty('--lg-glass-thickness', String(stocksState.glassThickness));
            chartCard.style.setProperty('--lg-bezel-width', String(stocksState.bezelWidth));
            chartCard.style.setProperty('--lg-refraction-scale', String(stocksState.refractionScale));
            chartCard.style.setProperty('--lg-specular-alpha', String(stocksState.specularAlpha));
            chartCard.style.setProperty('--lg-corner-smoothing', '2.0');
            chartCard.style.setProperty('--lg-max-tilt', '0');
            // Subtle optical polish on watchlist cards so numbers remain crisp over vivid backdrops
            document.querySelectorAll('#stocks-cards-grid .stock-card').forEach(card => {
                card.style.setProperty('--lg-blur', String(Math.max(2.5, stocksState.blur * 0.6)));
                card.style.setProperty('--lg-saturation', String(stocksState.saturation));
                card.style.setProperty('--lg-brightness', String(stocksState.brightness));
                card.style.setProperty('--lg-corner-smoothing', '2.0');
            });
        }

        function getStocksCardGlassOptions() {
            return {
                refractiveIndex: stocksState.refractiveIndex,
                glassThickness: stocksState.glassThickness,
                bezelWidth: stocksState.bezelWidth,
                refractionScale: stocksState.refractionScale,
                specularAlpha: stocksState.specularAlpha,
                cornerSmoothing: 2.0,
                maxTilt: 2,
                magneticPull: 0,
                enableOrb: orbEnabled,
                backdrop: {
                    blur: stocksState.blur,
                    saturation: stocksState.saturation,
                    brightness: stocksState.brightness,
                    grain: stocksState.grain,
                },
            };
        }

        function hydrateStocksGlassCards() {
            applyStocksChartCardVars();
            const opts = getStocksCardGlassOptions();
            LiquidGlass.initCard('#stocks-cards-grid .stock-card', opts);
            LiquidGlass.initCard('#stocks-chart-card', {
                ...opts,
                maxTilt: 0,
                hoverGlow: 0.65,
            });
        }

        let stocksHydrateTimer = null;
        function scheduleHydrateStocksChartCard(delay = 60) {
            clearTimeout(stocksHydrateTimer);
            stocksHydrateTimer = setTimeout(() => {
                if (activeTab === 'stocks') {
                    hydrateStocksGlassCards();
                }
            }, delay);
        }

        function computeDeepStockAnalytics(asset) {
            const pts = asset.series7d;
            const stats = computeStockStats7D(pts);
            let typicalVolSum = 0;
            let volSum = 0;
            let rangePctSum = 0;
            let upDays = 0;
            let downDays = 0;
            let peakDay = pts[0];
            let bestDay = { label: pts[0]?.dayLabel ?? '', pct: -Infinity };
            let worstDay = { label: pts[0]?.dayLabel ?? '', pct: Infinity };

            pts.forEach(p => {
                const typical = (p.high + p.low + p.close) / 3;
                typicalVolSum += typical * p.volume;
                volSum += p.volume;
                const dRange = p.open > 0 ? ((p.high - p.low) / p.open) * 100 : 0;
                rangePctSum += dRange;
                const dPct = p.open > 0 ? ((p.close - p.open) / p.open) * 100 : 0;
                if (p.close >= p.open) upDays++;
                else downDays++;
                if (p.volume > (peakDay?.volume ?? -1)) peakDay = p;
                if (dPct > bestDay.pct) bestDay = { label: p.dayLabel, pct: dPct };
                if (dPct < worstDay.pct) worstDay = { label: p.dayLabel, pct: dPct };
            });

            const vwap = volSum > 0 ? typicalVolSum / volSum : stats.avgPrice;
            const adrPct = pts.length > 0 ? rangePctSum / pts.length : 0;
            const avgVol = pts.length > 0 ? volSum / pts.length : 0;
            const span = Math.max(0.01, stats.high7d - stats.low7d);
            const rangePosPct = Math.max(0, Math.min(100, ((stats.currentPrice - stats.low7d) / span) * 100));

            // 6-bucket Volume-by-Price Profile distributed across each day's [low, high] range
            const binCount = 6;
            const binStep = span / binCount;
            const bins = Array.from({ length: binCount }, (_, i) => ({
                low: stats.low7d + i * binStep,
                high: stats.low7d + (i + 1) * binStep,
                volume: 0,
            }));
            pts.forEach(p => {
                const pSpan = Math.max(0.001, p.high - p.low);
                bins.forEach(bin => {
                    const ovLow = Math.max(p.low, bin.low);
                    const ovHigh = Math.min(p.high, bin.high);
                    if (ovHigh > ovLow) {
                        bin.volume += p.volume * ((ovHigh - ovLow) / pSpan);
                    }
                });
            });
            const maxBinVol = Math.max(1, ...bins.map(b => b.volume));
            let pocIdx = 0;
            bins.forEach((b, i) => { if (b.volume > bins[pocIdx].volume) pocIdx = i; });

            return {
                stats,
                vwap,
                adrPct,
                avgVol,
                upDays,
                downDays,
                peakDay,
                peakSharePct: volSum > 0 && peakDay ? (peakDay.volume / volSum) * 100 : 0,
                rangePosPct,
                bestDay,
                worstDay,
                volSum,
                bins: bins.slice().reverse(),
                pocBinLow: bins[pocIdx].low,
                pocBinHigh: bins[pocIdx].high,
                maxBinVol,
                openPrice: pts[0]?.open ?? stats.currentPrice,
            };
        }

        function renderStocksDetailPane(selectedAssets) {
            const inner = document.getElementById('stocks-detail-inner');
            const card = document.getElementById('stocks-chart-card');
            const pane = document.getElementById('stocks-detail-pane');
            const toggleBtn = document.getElementById('btn-stocks-detail-toggle');
            const toggleLbl = document.getElementById('stocks-detail-toggle-label');
            const panelToggle = document.getElementById('st-detail-open');
            if (!inner || !card || !pane) return;

            card.classList.toggle('is-expanded', stocksState.detailExpanded);
            pane.setAttribute('aria-hidden', String(!stocksState.detailExpanded));
            if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(stocksState.detailExpanded));
            if (toggleLbl) toggleLbl.textContent = stocksState.detailExpanded ? 'Hide Details' : 'Details';
            if (panelToggle) {
                panelToggle.classList.toggle('on', stocksState.detailExpanded);
                panelToggle.setAttribute('aria-checked', String(stocksState.detailExpanded));
            }

            if (!selectedAssets.length) {
                inner.innerHTML = '';
                return;
            }

            if (stocksState.mode === 'compare' && selectedAssets.length > 1) {
                const rows = selectedAssets.map(asset => {
                    const a = computeDeepStockAnalytics(asset);
                    return { asset, a };
                });
                const maxTotVol = Math.max(1, ...rows.map(r => r.a.volSum));
                inner.innerHTML = `
                    <div class="stocks-detail-head">
                        <span class="stocks-detail-title">Comparative Breakdown · ${selectedAssets.map(s => s.symbol).join(' vs ')}</span>
                        <span class="stocks-detail-meta">7-Day normalized metrics · Click card header to collapse</span>
                    </div>
                    <div class="stocks-compare-table-wrap">
                    <table class="stocks-compare-table">
                        <thead>
                            <tr>
                                <th>Ticker</th>
                                <th>7D Return</th>
                                <th>VWAP</th>
                                <th>Avg Range</th>
                                <th>Daily σ</th>
                                <th>7D Volume</th>
                                <th>Up / Down</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rows.map(({ asset, a }) => {
                                const sgn = a.stats.deltaPct >= 0 ? '+' : '';
                                const arrow = a.stats.isGain ? '▲' : '▼';
                                return `
                                    <tr>
                                        <td><span style="display:inline-flex;align-items:center;gap:7px;"><span class="stocks-legend-swatch" style="background:${asset.accent}"></span>${asset.symbol}</span></td>
                                        <td class="${a.stats.isGain ? 'is-gain' : 'is-loss'}">${arrow} ${sgn}${a.stats.deltaPct.toFixed(2)}%</td>
                                        <td>${formatUsdPrice(a.vwap)}</td>
                                        <td>${a.adrPct.toFixed(2)}%</td>
                                        <td>${a.stats.volatilityPct.toFixed(2)}%</td>
                                        <td>${formatCompactVol(a.volSum)}</td>
                                        <td>${a.upDays} / ${a.downDays}</td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                    </div>
                    <div class="stocks-vol-panel">
                        <div class="stocks-vol-panel-head">
                            <span class="stocks-vol-panel-title">Relative 7-Day Volume Distribution</span>
                            <span class="stocks-vol-panel-note">Total shares traded across selected tickers</span>
                        </div>
                        <div class="stocks-vol-list">
                            ${rows.map(({ asset, a }) => {
                                const pct = (a.volSum / maxTotVol) * 100;
                                return `
                                    <div class="stocks-vol-row-static">
                                        <span class="stocks-vol-label">${asset.symbol}</span>
                                        <div class="stocks-vol-bar-track"><div class="stocks-vol-bar-fill" style="width:${pct.toFixed(1)}%;background:${asset.accent}"></div></div>
                                        <span class="stocks-vol-val">${formatCompactVol(a.volSum)}</span>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>
                `;
                return;
            }

            const primary = selectedAssets[0];
            const a = computeDeepStockAnalytics(primary);
            const sgn = a.stats.deltaPct >= 0 ? '+' : '';
            const upPct = (a.upDays / Math.max(1, primary.series7d.length)) * 100;
            const maxDayVol = Math.max(1, ...primary.series7d.map(p => p.volume));

            inner.innerHTML = `
                <div class="stocks-detail-head">
                    <span class="stocks-detail-title">${primary.symbol} · Deep 7-Day Breakdown</span>
                    <span class="stocks-detail-meta">Select any volume row to focus that day on the chart · Click card to collapse</span>
                </div>
                <div class="stocks-deep-grid">
                    <div class="stocks-deep-cell">
                        <span class="stocks-deep-label">7D Open → Close</span>
                        <span class="stocks-deep-val">${formatUsdPrice(a.openPrice)} → ${formatUsdPrice(a.stats.currentPrice)}</span>
                        <span class="stocks-deep-sub ${a.stats.isGain ? 'is-gain' : 'is-loss'}">${a.stats.isGain ? '▲' : '▼'} ${sgn}${a.stats.deltaPct.toFixed(2)}% net</span>
                    </div>
                    <div class="stocks-deep-cell">
                        <span class="stocks-deep-label">VWAP (Typical)</span>
                        <span class="stocks-deep-val">${formatUsdPrice(a.vwap)}</span>
                        <span class="stocks-deep-sub">${a.stats.currentPrice >= a.vwap ? 'Trading above' : 'Trading below'} VWAP</span>
                    </div>
                    <div class="stocks-deep-cell">
                        <span class="stocks-deep-label">Avg Daily Range</span>
                        <span class="stocks-deep-val">${a.adrPct.toFixed(2)}%</span>
                        <span class="stocks-deep-sub">Daily σ ${a.stats.volatilityPct.toFixed(2)}%</span>
                    </div>
                    <div class="stocks-deep-cell">
                        <span class="stocks-deep-label">Session Breadth</span>
                        <span class="stocks-deep-val">${a.upDays} Up / ${a.downDays} Down</span>
                        <div class="stocks-ratio-bar" aria-label="${a.upDays} up days and ${a.downDays} down days">
                            <div class="stocks-ratio-up" style="width:${upPct.toFixed(1)}%"></div>
                            <div class="stocks-ratio-down" style="width:${(100 - upPct).toFixed(1)}%"></div>
                        </div>
                    </div>
                    <div class="stocks-deep-cell">
                        <span class="stocks-deep-label">Peak Volume Day</span>
                        <span class="stocks-deep-val">${a.peakDay?.dayLabel ?? '—'} · ${formatCompactVol(a.peakDay?.volume ?? 0)}</span>
                        <span class="stocks-deep-sub">${a.peakSharePct.toFixed(1)}% of 7D total</span>
                    </div>
                    <div class="stocks-deep-cell">
                        <span class="stocks-deep-label">7D Range Position</span>
                        <span class="stocks-deep-val">${a.rangePosPct.toFixed(0)}% of span</span>
                        <div class="stocks-range-track" aria-label="Close at ${a.rangePosPct.toFixed(0)} percent of 7-day range">
                            <div class="stocks-range-fill" style="width:${a.rangePosPct.toFixed(1)}%"></div>
                            <span class="stocks-range-thumb" style="left:${a.rangePosPct.toFixed(1)}%"></span>
                        </div>
                    </div>
                    <div class="stocks-deep-cell">
                        <span class="stocks-deep-label">Best / Worst Day</span>
                        <span class="stocks-deep-val is-gain">▲ ${a.bestDay.label} ${a.bestDay.pct >= 0 ? '+' : ''}${a.bestDay.pct.toFixed(2)}%</span>
                        <span class="stocks-deep-sub is-loss">▼ ${a.worstDay.label} ${a.worstDay.pct >= 0 ? '+' : ''}${a.worstDay.pct.toFixed(2)}%</span>
                    </div>
                    <div class="stocks-deep-cell">
                        <span class="stocks-deep-label">Avg Daily Volume</span>
                        <span class="stocks-deep-val">${formatCompactVol(a.avgVol)}</span>
                        <span class="stocks-deep-sub">Total ${formatCompactVol(a.volSum)}</span>
                    </div>
                </div>
                <div class="stocks-vol-split">
                    <div class="stocks-vol-panel">
                        <div class="stocks-vol-panel-head">
                            <span class="stocks-vol-panel-title">Daily Volume Distribution</span>
                            <span class="stocks-vol-panel-note">Share of 7D volume</span>
                        </div>
                        <div class="stocks-vol-list" role="list">
                            ${primary.series7d.map((p, idx) => {
                                const isUp = p.close >= p.open;
                                const pctOfMax = (p.volume / maxDayVol) * 100;
                                const sharePct = a.volSum > 0 ? (p.volume / a.volSum) * 100 : 0;
                                const activeCls = stocksState.hoverDayIndex === idx ? ' is-active' : '';
                                return `
                                    <button type="button" class="stocks-vol-row${activeCls}" data-day-index="${idx}" role="listitem" title="Focus ${p.dayLabel} on chart">
                                        <span class="stocks-vol-label">${p.dayLabel}</span>
                                        <div class="stocks-vol-bar-track"><div class="stocks-vol-bar-fill" style="width:${pctOfMax.toFixed(1)}%;background:${isUp ? '#34D399' : '#F87171'};opacity:0.84"></div></div>
                                        <span class="stocks-vol-val ${isUp ? 'is-gain' : 'is-loss'}">${isUp ? '▲' : '▼'} ${formatCompactVol(p.volume)} (${sharePct.toFixed(0)}%)</span>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </div>
                    <div class="stocks-vol-panel">
                        <div class="stocks-vol-panel-head">
                            <span class="stocks-vol-panel-title">Volume by Price Profile</span>
                            <span class="stocks-vol-panel-note"><span class="stocks-poc-note">POC</span> ${formatUsdPrice(a.pocBinLow)}–${formatUsdPrice(a.pocBinHigh)}</span>
                        </div>
                        <div class="stocks-vol-list">
                            ${a.bins.map(bin => {
                                const pct = (bin.volume / a.maxBinVol) * 100;
                                const isPoc = Math.abs(bin.low - a.pocBinLow) < 0.001;
                                return `
                                    <div class="stocks-vol-row-static">
                                        <span class="stocks-vol-label">${formatUsdPrice(bin.low)}–${formatUsdPrice(bin.high)}</span>
                                        <div class="stocks-vol-bar-track"><div class="stocks-vol-bar-fill" style="width:${pct.toFixed(1)}%;background:${isPoc ? '#818CF8' : 'rgba(148,163,184,0.48)'}"></div></div>
                                        <span class="stocks-vol-val">${formatCompactVol(bin.volume)}${isPoc ? ' · POC' : ''}</span>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>
                </div>
            `;

            inner.querySelectorAll('.stocks-vol-row[data-day-index]').forEach(btn => {
                btn.addEventListener('click', e => {
                    e.stopPropagation();
                    const idx = Number(btn.dataset.dayIndex);
                    stocksState.hoverDayIndex = Number.isFinite(idx) ? idx : null;
                    renderStocksChart();
                });
            });
        }

        let stocksDetailAnimRaf = null;
        let stocksDetailAnimTimer = null;
        function animateStocksDetailPane(expanded, startH = null) {
            const pane = document.getElementById('stocks-detail-pane');
            const inner = document.getElementById('stocks-detail-inner');
            if (!pane || !inner) return;
            if (stocksDetailAnimRaf) {
                cancelAnimationFrame(stocksDetailAnimRaf);
                stocksDetailAnimRaf = null;
            }
            if (stocksDetailAnimTimer) {
                clearTimeout(stocksDetailAnimTimer);
                stocksDetailAnimTimer = null;
            }
            const clearInline = () => {
                pane.style.height = '';
                pane.style.overflow = '';
                pane.style.visibility = '';
                inner.style.opacity = '';
                inner.style.transform = '';
            };
            const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (reduced) {
                clearInline();
                return;
            }
            const fromH = startH !== null ? startH : pane.getBoundingClientRect().height;
            const targetH = expanded ? inner.scrollHeight : 0;
            if (Math.abs(targetH - fromH) < 1) {
                clearInline();
                return;
            }
            const startOp = expanded ? 0 : 1;
            const endOp = expanded ? 1 : 0;
            const startY = expanded ? -8 : 0;
            const endY = expanded ? 0 : -8;
            const duration = 320;
            const startTime = performance.now();
            pane.style.overflow = 'hidden';
            pane.style.visibility = 'visible';
            pane.style.height = `${fromH.toFixed(1)}px`;
            inner.style.opacity = String(startOp);
            inner.style.transform = `translateY(${startY}px)`;

            const finish = () => {
                if (stocksDetailAnimRaf) {
                    cancelAnimationFrame(stocksDetailAnimRaf);
                    stocksDetailAnimRaf = null;
                }
                if (stocksDetailAnimTimer) {
                    clearTimeout(stocksDetailAnimTimer);
                    stocksDetailAnimTimer = null;
                }
                clearInline();
                if (activeTab === 'stocks') {
                    applyStocksChartCardVars();
                    LiquidGlass.refreshLive('#stocks-chart-card');
                }
            };

            const tick = (now) => {
                const raw = Math.min(1, Math.max(0, (now - startTime) / duration));
                const ease = raw === 1 ? 1 : 1 - Math.pow(2, -10 * raw);
                const h = fromH + (targetH - fromH) * ease;
                const op = startOp + (endOp - startOp) * ease;
                const y = startY + (endY - startY) * ease;
                pane.style.height = `${h.toFixed(1)}px`;
                inner.style.opacity = op.toFixed(3);
                inner.style.transform = `translateY(${y.toFixed(2)}px)`;
                if (raw < 1) {
                    stocksDetailAnimRaf = requestAnimationFrame(tick);
                } else {
                    finish();
                }
            };
            stocksDetailAnimRaf = requestAnimationFrame(tick);
            // Guarantee final resting state even if compositor throttles rAF
            stocksDetailAnimTimer = setTimeout(finish, duration + 60);
        }

        function setStocksDetailExpanded(expanded) {
            const pane = document.getElementById('stocks-detail-pane');
            const startH = pane ? pane.getBoundingClientRect().height : 0;
            const next = Boolean(expanded);
            stocksState.detailExpanded = next;
            const selected = getSelectedStockAssets();
            renderStocksDetailPane(selected);
            animateStocksDetailPane(next, startH);
            if (next) {
                const chartCard = document.getElementById('stocks-chart-card');
                setTimeout(() => {
                    if (activeTab === 'stocks' && chartCard) {
                        chartCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }
                }, 100);
            }
            log(`stocks detail pane → ${next ? 'EXPANDED' : 'COLLAPSED'}`, 'commit');
        }

        function toggleStockCardSelection(symbol) {
            const idx = stocksState.selectedSymbols.indexOf(symbol);
            if (stocksState.multiCompare || stocksState.mode === 'compare') {
                if (idx >= 0) {
                    if (stocksState.selectedSymbols.length > 1) {
                        stocksState.selectedSymbols.splice(idx, 1);
                    }
                } else {
                    if (stocksState.selectedSymbols.length >= 3) {
                        stocksState.selectedSymbols.shift();
                    }
                    stocksState.selectedSymbols.push(symbol);
                }
            } else {
                stocksState.selectedSymbols = [symbol];
            }
            stocksState.hoverDayIndex = null;
            syncStocksUI();
            log(`stock card → ${stocksState.selectedSymbols.join(', ')}`, 'commit');
        }

        function renderStockCardsGrid() {
            const grid = document.getElementById('stocks-cards-grid');
            const emptyEl = document.getElementById('stocks-empty-state');
            if (!grid || !emptyEl) return;

            const filtered = getFilteredStockAssets();
            emptyEl.hidden = filtered.length > 0;
            grid.style.display = filtered.length > 0 ? 'grid' : 'none';

            const sig = filtered.map(a => a.symbol).join(',');
            if (sig !== stocksState.renderedSignature) {
                stocksState.renderedSignature = sig;
                grid.innerHTML = '';

                filtered.forEach(asset => {
                    const card = document.createElement('button');
                    card.type = 'button';
                    card.className = 'stock-card';
                    card.dataset.symbol = asset.symbol;
                    card.style.setProperty('--stock-accent', asset.accent);
                    card.setAttribute('role', 'listitem');
                    card.innerHTML = `
                        <div class="stock-card-head">
                            <span class="stock-card-symbol">${asset.symbol}</span>
                            <span class="stock-card-meta">${asset.sector} · ${asset.exchange}</span>
                        </div>
                        <div class="stock-card-name">${asset.name}</div>
                        <div class="stock-card-price-row">
                            <span class="stock-card-price"></span>
                            <span class="stock-card-delta"></span>
                        </div>
                        <div class="stock-card-spark-wrap">
                            <svg class="stock-card-spark" viewBox="0 0 180 42" preserveAspectRatio="none" aria-hidden="true"></svg>
                        </div>
                        <div class="stock-card-foot">
                            <span class="stock-card-vol"></span>
                            <span class="stock-card-selected-tag"></span>
                        </div>
                    `;
                    card.addEventListener('click', () => toggleStockCardSelection(asset.symbol));
                    grid.appendChild(card);
                });

                if (activeTab === 'stocks') {
                    requestAnimationFrame(() => hydrateStocksGlassCards());
                }
            }

            grid.querySelectorAll('.stock-card').forEach(card => {
                const sym = card.dataset.symbol;
                const asset = stocksState.assets.find(a => a.symbol === sym);
                if (!asset) return;
                const stats = computeStockStats7D(asset.series7d);
                const selPos = stocksState.selectedSymbols.indexOf(sym);
                const isSelected = selPos >= 0;
                const arrow = stats.isGain ? '▲' : '▼';
                const sign = stats.deltaPct >= 0 ? '+' : '';

                card.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
                card.querySelector('.stock-card-price').textContent = formatUsdPrice(stats.currentPrice);
                const deltaEl = card.querySelector('.stock-card-delta');
                deltaEl.textContent = `${arrow} ${sign}${stats.deltaPct.toFixed(2)}%`;
                deltaEl.className = `stock-card-delta ${stats.isGain ? 'is-gain' : 'is-loss'}`;
                card.querySelector('.stock-card-vol').textContent = `7D Vol ${formatCompactVol(stats.totalVolume)}`;
                const selTag = card.querySelector('.stock-card-selected-tag');
                if (isSelected) {
                    selTag.textContent = stocksState.selectedSymbols.length > 1
                        ? `Selected #${selPos + 1}`
                        : 'Selected';
                } else {
                    selTag.textContent = '';
                }
                card.querySelector('.stock-card-spark').innerHTML = buildCardSparklineSvg(asset);
            });

            const note = document.getElementById('stocks-selection-note');
            if (note) {
                note.textContent = stocksState.multiCompare || stocksState.mode === 'compare'
                    ? `${stocksState.selectedSymbols.length} of 3 compared`
                    : `${stocksState.selectedSymbols[0]} active`;
            }
        }

        function renderStocksReadout(scene) {
            const readoutEl = document.getElementById('stocks-hover-readout');
            const legendEl = document.getElementById('stocks-compare-legend');
            if (!readoutEl || !legendEl || !scene.series.length) return;

            const primary = scene.series[0];
            const dayCount = primary.points.length;
            const activeDay = stocksState.hoverDayIndex !== null && stocksState.hoverDayIndex < dayCount
                ? stocksState.hoverDayIndex
                : dayCount - 1;

            if (scene.mode === 'compare' && scene.series.length > 1) {
                const dayLabel = primary.points[activeDay]?.point.dayLabel ?? 'Day 7';
                readoutEl.textContent = `${dayLabel} · Indexed 7D Return from Day-1 Open`;
                legendEl.innerHTML = scene.series.map(s => {
                    const pt = s.points[activeDay];
                    const ret = pt ? pt.pctReturn : s.stats.deltaPct;
                    const sign = ret >= 0 ? '+' : '';
                    return `
                        <span class="stocks-legend-item">
                            <span class="stocks-legend-swatch" style="background:${s.accent}"></span>
                            <span>${s.symbol} ${sign}${ret.toFixed(2)}% (${formatUsdPrice(pt?.point.close ?? s.stats.currentPrice)})</span>
                        </span>
                    `;
                }).join('');
            } else {
                const pt = primary.points[activeDay]?.point;
                if (pt) {
                    const dayChg = pt.close - pt.open;
                    const dayPct = pt.open > 0 ? (dayChg / pt.open) * 100 : 0;
                    const arrow = dayChg >= 0 ? '▲' : '▼';
                    const sign = dayChg >= 0 ? '+' : '';
                    readoutEl.innerHTML = `${stocksState.liveStream ? '<span class="stocks-stream-tag"><span class="stocks-stream-dot"></span>LIVE</span> · ' : ''}${pt.dayLabel} · O ${formatUsdPrice(pt.open)} · H ${formatUsdPrice(pt.high)} · L ${formatUsdPrice(pt.low)} · C <strong>${formatUsdPrice(pt.close)}</strong> (${arrow} ${sign}${dayPct.toFixed(2)}%) · Vol ${formatCompactVol(pt.volume)}`;
                }
                legendEl.innerHTML = '';
            }
        }

        function renderStocksMetricsStrip(selectedAssets) {
            const strip = document.getElementById('stocks-metrics-strip');
            if (!strip || !selectedAssets.length) return;
            const primary = selectedAssets[0];
            const stats = computeStockStats7D(primary.series7d);
            const sign = stats.deltaAbs >= 0 ? '+' : '-';
            const pctSign = stats.deltaPct >= 0 ? '+' : '';
            const arrow = stats.isGain ? '▲' : '▼';
            const rangeSpread = stats.low7d > 0
                ? (((stats.high7d - stats.low7d) / stats.low7d) * 100).toFixed(2)
                : '0.00';

            strip.innerHTML = `
                <div class="stocks-metric-cell">
                    <span class="stocks-metric-label">${primary.symbol} 7D Net Return</span>
                    <span class="stocks-metric-val ${stats.isGain ? 'is-gain' : 'is-loss'}">${arrow} ${sign}$${Math.abs(stats.deltaAbs).toFixed(2)} (${pctSign}${stats.deltaPct.toFixed(2)}%)</span>
                </div>
                <div class="stocks-metric-cell">
                    <span class="stocks-metric-label">7D High / Low</span>
                    <span class="stocks-metric-val">${formatUsdPrice(stats.high7d)} / ${formatUsdPrice(stats.low7d)}</span>
                </div>
                <div class="stocks-metric-cell">
                    <span class="stocks-metric-label">7D Avg Close · Spread</span>
                    <span class="stocks-metric-val">${formatUsdPrice(stats.avgPrice)} · ${rangeSpread}%</span>
                </div>
                <div class="stocks-metric-cell">
                    <span class="stocks-metric-label">7D Volume · Daily σ</span>
                    <span class="stocks-metric-val">${formatCompactVol(stats.totalVolume)} · ${stats.volatilityPct.toFixed(2)}%</span>
                </div>
            `;
        }

        function renderStocksChart() {
            const svg = document.getElementById('stocks-main-svg');
            const titleEl = document.getElementById('stocks-chart-title');
            const subEl = document.getElementById('stocks-chart-subtitle');
            if (!svg || !titleEl || !subEl) return;

            const selected = getSelectedStockAssets();
            const bounds = {
                width: 840,
                height: 280,
                padTop: 20,
                padRight: 64,
                padBottom: 34,
                padLeft: 18,
            };

            const scene = computeStockChartScene(selected, bounds, {
                mode: stocksState.mode,
                smooth: stocksState.smoothCurve,
                gridCount: 5,
            });
            stocksState.lastScene = scene;

            const primary = selected[0];
            if (scene.mode === 'compare' && selected.length > 1) {
                titleEl.textContent = `7D Relative Performance · ${selected.map(a => a.symbol).join(' vs ')}`;
                subEl.textContent = 'Dec 12 – Dec 18 · Normalized % return from Day-1 opening bell';
            } else {
                const stats = computeStockStats7D(primary.series7d);
                titleEl.textContent = `${primary.symbol} · ${primary.name} — ${formatUsdPrice(stats.currentPrice)}`;
                subEl.textContent = `${primary.sector} · ${primary.exchange} · Dec 12 – Dec 18 · ${scene.mode === 'candle' ? '7-Day OHLC Candlesticks' : '7-Day Price Trajectory'}`;
            }

            const isLight = isLightBackdrop(stageBackdropMode);
            const gridStroke = isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.08)';
            const baselineStroke = isLight ? 'rgba(15, 23, 42, 0.28)' : 'rgba(255, 255, 255, 0.25)';
            const volFill = isLight ? 'rgba(79, 70, 229, 0.18)' : 'rgba(129, 140, 248, 0.22)';
            const plotBottomY = bounds.height - bounds.padBottom;
            const plotLeft = bounds.padLeft;
            const plotRight = bounds.width - bounds.padRight;

            let svgHtml = '<defs>';
            scene.series.forEach((s, idx) => {
                const tone = scene.mode === 'compare'
                    ? s.accent
                    : (s.isGain ? '#34D399' : '#F87171');
                svgHtml += `
                    <linearGradient id="st-area-grad-${idx}" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="${tone}" stop-opacity="0.34" />
                        <stop offset="85%" stop-color="${tone}" stop-opacity="0.03" />
                        <stop offset="100%" stop-color="${tone}" stop-opacity="0.0" />
                    </linearGradient>
                `;
            });
            svgHtml += '</defs>';

            // Horizontal dashed price / % gridlines + right-aligned tabular labels
            scene.gridTicks.forEach(tick => {
                const y = tick.y.toFixed(1);
                svgHtml += `
                    <line x1="${plotLeft}" y1="${y}" x2="${plotRight}" y2="${y}"
                          stroke="${gridStroke}" stroke-width="1" stroke-dasharray="3 4" />
                    <text x="${plotRight + 10}" y="${(tick.y + 4).toFixed(1)}" class="stocks-axis-label">${tick.label}</text>
                `;
            });

            // Day-1 open / 0.0% baseline guide
            if (stocksState.showBaseline) {
                const by = scene.baselineY.toFixed(1);
                svgHtml += `
                    <line x1="${plotLeft}" y1="${by}" x2="${plotRight}" y2="${by}"
                          stroke="${baselineStroke}" stroke-width="1" stroke-dasharray="6 4" />
                `;
            }

            // Optional 7-day volume bars for primary asset
            if (stocksState.showVolume && scene.series[0] && scene.mode !== 'compare') {
                const pts = scene.series[0].points;
                const barW = Math.min(28, Math.max(12, (plotRight - plotLeft) / (pts.length * 3.1)));
                pts.forEach(pt => {
                    const bx = (pt.x - barW / 2).toFixed(1);
                    const by = (plotBottomY - pt.volHeight).toFixed(1);
                    svgHtml += `
                        <rect x="${bx}" y="${by}" width="${barW.toFixed(1)}" height="${pt.volHeight.toFixed(1)}"
                              rx="3" fill="${volFill}" />
                    `;
                });
            }

            // Main data visualization layer
            if (scene.mode === 'candle' && scene.series[0]) {
                const pts = scene.series[0].points;
                const candleW = Math.min(34, Math.max(14, (plotRight - plotLeft) / (pts.length * 2.5)));
                pts.forEach(pt => {
                    const up = pt.point.close >= pt.point.open;
                    const cColor = up ? '#34D399' : '#F87171';
                    const bodyTop = Math.min(pt.openY, pt.closeY);
                    const bodyH = Math.max(3, Math.abs(pt.closeY - pt.openY));
                    svgHtml += `
                        <line x1="${pt.x.toFixed(1)}" y1="${pt.highY.toFixed(1)}"
                              x2="${pt.x.toFixed(1)}" y2="${pt.lowY.toFixed(1)}"
                              stroke="${cColor}" stroke-width="2" stroke-linecap="round" />
                        <rect x="${(pt.x - candleW / 2).toFixed(1)}" y="${bodyTop.toFixed(1)}"
                              width="${candleW.toFixed(1)}" height="${bodyH.toFixed(1)}"
                              rx="3" fill="${cColor}" fill-opacity="${up ? '0.88' : '0.92'}" />
                    `;
                });
            } else {
                scene.series.forEach((s, idx) => {
                    const strokeColor = scene.mode === 'compare'
                        ? s.accent
                        : (s.isGain ? '#34D399' : '#F87171');
                    if (scene.mode === 'area' && s.areaPath) {
                        svgHtml += `<path d="${s.areaPath}" fill="url(#st-area-grad-${idx})" class="stocks-chart-path-anim" />`;
                    }
                    if (s.linePath) {
                        svgHtml += `
                            <path d="${s.linePath}" fill="none" stroke="${strokeColor}"
                                  stroke-width="${idx === 0 ? 2.6 : 2.1}" stroke-linecap="round" stroke-linejoin="round"
                                  class="stocks-chart-path-anim" />
                        `;
                    }
                    const lastPt = s.points[s.points.length - 1];
                    if (lastPt) {
                        svgHtml += `
                            <circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="4.2" fill="${strokeColor}" />
                            <circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="8" fill="${strokeColor}" fill-opacity="0.22" />
                        `;
                    }
                });
            }

            // X-axis 7-day date labels
            const primaryPts = scene.series[0]?.points ?? [];
            primaryPts.forEach(pt => {
                svgHtml += `
                    <text x="${pt.x.toFixed(1)}" y="${bounds.height - 10}" text-anchor="middle" class="stocks-axis-label">${pt.point.dayLabel}</text>
                `;
            });

            // Hover crosshair & day focus dots
            if (stocksState.hoverDayIndex !== null && primaryPts[stocksState.hoverDayIndex]) {
                const focusPt = primaryPts[stocksState.hoverDayIndex];
                const crossStroke = isLight ? 'rgba(15, 23, 42, 0.35)' : 'rgba(255, 255, 255, 0.38)';
                svgHtml += `
                    <line x1="${focusPt.x.toFixed(1)}" y1="${bounds.padTop}"
                          x2="${focusPt.x.toFixed(1)}" y2="${plotBottomY}"
                          stroke="${crossStroke}" stroke-width="1" stroke-dasharray="3 3" />
                `;
                scene.series.forEach(s => {
                    const pt = s.points[stocksState.hoverDayIndex];
                    if (!pt) return;
                    const dotColor = scene.mode === 'compare'
                        ? s.accent
                        : (s.isGain ? '#34D399' : '#F87171');
                    svgHtml += `
                        <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="5.5"
                                fill="#0F172A" stroke="${dotColor}" stroke-width="2.5" />
                    `;
                });
            }

            svg.innerHTML = svgHtml;
            renderStocksReadout(scene);
            renderStocksMetricsStrip(selected);
            renderStocksDetailPane(selected);
        }

        function syncStocksControlsUI() {
            const setModeActive = (selector, attr) => {
                document.querySelectorAll(selector).forEach(btn => {
                    btn.classList.toggle('active', btn.dataset[attr] === stocksState.mode);
                });
            };
            setModeActive('#stocks-stage-mode-group .stocks-mode-btn', 'chartMode');
            setModeActive('#st-panel-mode .seg-btn', 'val');

            const cmpStage = document.getElementById('btn-stocks-stage-compare');
            if (cmpStage) {
                cmpStage.classList.toggle('active', stocksState.multiCompare);
                cmpStage.setAttribute('aria-pressed', String(stocksState.multiCompare));
            }
            const cmpPanel = document.getElementById('st-multi-compare');
            if (cmpPanel) {
                cmpPanel.classList.toggle('on', stocksState.multiCompare);
                cmpPanel.setAttribute('aria-checked', String(stocksState.multiCompare));
            }

            const liveStage = document.getElementById('btn-stocks-stage-live');
            if (liveStage) {
                liveStage.classList.toggle('active', stocksState.liveStream);
                liveStage.setAttribute('aria-pressed', String(stocksState.liveStream));
            }
            const livePanel = document.getElementById('st-live-stream');
            if (livePanel) {
                livePanel.classList.toggle('on', stocksState.liveStream);
                livePanel.setAttribute('aria-checked', String(stocksState.liveStream));
            }

            document.querySelectorAll('#stocks-sector-filters .stocks-sector-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.sector === stocksState.sectorFilter);
            });
        }

        function syncStocksUI() {
            syncStocksControlsUI();
            renderStockCardsGrid();
            renderStocksChart();
        }

        function setStocksChartMode(nextMode) {
            stocksState.mode = nextMode;
            if (nextMode === 'compare' && !stocksState.multiCompare) {
                stocksState.multiCompare = true;
                if (stocksState.selectedSymbols.length < 2) {
                    const fallback = stocksState.assets.find(a => a.symbol !== stocksState.selectedSymbols[0]);
                    if (fallback) stocksState.selectedSymbols.push(fallback.symbol);
                }
            }
            syncStocksUI();
            log(`stocks chart mode → ${nextMode}`, 'commit');
        }

        function setStocksLiveStream(enabled) {
            stocksState.liveStream = Boolean(enabled);
            if (stocksState.liveTimer) {
                clearInterval(stocksState.liveTimer);
                stocksState.liveTimer = null;
            }
            if (stocksState.liveStream) {
                stocksState.liveTimer = setInterval(() => {
                    stocksState.assets = stocksState.assets.map(asset =>
                        stepSimulatedMarketTick(asset, stocksState.volatility)
                    );
                    if (activeTab === 'stocks') {
                        renderStockCardsGrid();
                        renderStocksChart();
                    }
                }, 1400);
            }
            syncStocksControlsUI();
            renderStocksChart();
            log(`stocks live stream → ${stocksState.liveStream ? 'ON' : 'OFF'}`, 'commit');
        }

        function bindStocksWorkspaceEvents() {
            document.querySelectorAll('#stocks-sector-filters .stocks-sector-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    stocksState.sectorFilter = btn.dataset.sector || 'all';
                    syncStocksUI();
                });
            });

            const searchInput = document.getElementById('stocks-search-input');
            searchInput?.addEventListener('input', () => {
                stocksState.searchQuery = searchInput.value;
                renderStockCardsGrid();
            });

            document.getElementById('btn-stocks-clear-filters')?.addEventListener('click', () => {
                stocksState.sectorFilter = 'all';
                stocksState.searchQuery = '';
                if (searchInput) searchInput.value = '';
                syncStocksUI();
            });

            document.querySelectorAll('#stocks-stage-mode-group .stocks-mode-btn').forEach(btn => {
                btn.addEventListener('click', () => setStocksChartMode(btn.dataset.chartMode));
            });
            document.querySelectorAll('#st-panel-mode .seg-btn').forEach(btn => {
                btn.addEventListener('click', () => setStocksChartMode(btn.dataset.val));
            });

            const toggleMultiCompare = () => {
                stocksState.multiCompare = !stocksState.multiCompare;
                if (!stocksState.multiCompare && stocksState.selectedSymbols.length > 1) {
                    stocksState.selectedSymbols = [stocksState.selectedSymbols[0]];
                    if (stocksState.mode === 'compare') stocksState.mode = 'area';
                }
                syncStocksUI();
            };
            document.getElementById('btn-stocks-stage-compare')?.addEventListener('click', toggleMultiCompare);
            document.getElementById('st-multi-compare')?.addEventListener('click', toggleMultiCompare);

            const toggleLive = () => setStocksLiveStream(!stocksState.liveStream);
            document.getElementById('btn-stocks-stage-live')?.addEventListener('click', toggleLive);
            document.getElementById('st-live-stream')?.addEventListener('click', toggleLive);

            const bindStocksToggle = (id, key) => {
                const btn = document.getElementById(id);
                if (!btn) return;
                btn.addEventListener('click', () => {
                    stocksState[key] = !stocksState[key];
                    btn.classList.toggle('on', stocksState[key]);
                    btn.setAttribute('aria-checked', String(stocksState[key]));
                    syncStocksUI();
                });
            };
            bindStocksToggle('st-smooth-curve', 'smoothCurve');
            bindStocksToggle('st-show-volume', 'showVolume');
            bindStocksToggle('st-show-baseline', 'showBaseline');

            // Chart card click toggles expandable detail pane (ignoring controls & chart scrub area)
            const chartCard = document.getElementById('stocks-chart-card');
            chartCard?.addEventListener('click', e => {
                const target = e.target;
                if (!(target instanceof Element)) return;
                if (target.closest('button, input, select, textarea, a, #stocks-svg-wrap, #stocks-detail-pane')) {
                    return;
                }
                setStocksDetailExpanded(!stocksState.detailExpanded);
            });

            document.getElementById('btn-stocks-detail-toggle')?.addEventListener('click', e => {
                e.stopPropagation();
                setStocksDetailExpanded(!stocksState.detailExpanded);
            });

            document.getElementById('st-detail-open')?.addEventListener('click', () => {
                setStocksDetailExpanded(!stocksState.detailExpanded);
            });

            bindPanelRange('st-volatility', v => {
                stocksState.volatility = v;
            });
            const syncLiveStocksOptics = () => {
                applyStocksChartCardVars();
                LiquidGlass.refreshLive('#stocks-cards-grid .stock-card, #stocks-chart-card');
            };
            bindPanelRange('st-blur', v => {
                stocksState.blur = v;
                syncLiveStocksOptics();
            });
            bindPanelRange('st-saturation', v => {
                stocksState.saturation = v;
                syncLiveStocksOptics();
            });
            bindPanelRange('st-brightness', v => {
                stocksState.brightness = v;
                syncLiveStocksOptics();
            });
            bindPanelRange('st-tintOpacity', v => {
                stocksState.tintOpacity = v;
                applyStocksChartCardVars();
            });
            bindPanelRange('st-borderRadius', v => {
                stocksState.borderRadius = v;
                syncLiveStocksOptics();
                scheduleHydrateStocksChartCard(90);
            });
            bindPanelRange('st-bezelWidth', v => {
                stocksState.bezelWidth = v;
                syncLiveStocksOptics();
                scheduleHydrateStocksChartCard(90);
            });
            bindPanelRange('st-glassThickness', v => {
                stocksState.glassThickness = v;
                syncLiveStocksOptics();
                scheduleHydrateStocksChartCard(90);
            });
            bindPanelRange('st-specularAlpha', v => {
                stocksState.specularAlpha = v;
                syncLiveStocksOptics();
            });
            bindPanelRange('st-grain', v => {
                stocksState.grain = v;
                syncLiveStocksOptics();
                scheduleHydrateStocksChartCard(90);
            });
            bindPanelRange('st-refractiveIndex', v => {
                stocksState.refractiveIndex = v;
                syncLiveStocksOptics();
                scheduleHydrateStocksChartCard(90);
            });
            bindPanelRange('st-refractionScale', v => {
                stocksState.refractionScale = v;
                syncLiveStocksOptics();
            });

            document.getElementById('btn-st-reset-optics')?.addEventListener('click', () => {
                const defaults = {
                    blur: 4.5,
                    saturation: 1.45,
                    brightness: 1.0,
                    tintOpacity: 0.28,
                    borderRadius: 24,
                    refractiveIndex: 1.72,
                    refractionScale: 1.15,
                    bezelWidth: 20,
                    glassThickness: 84,
                    specularAlpha: 0.62,
                    grain: 0,
                };
                Object.entries(defaults).forEach(([key, val]) => {
                    stocksState[key] = val;
                    const wrap = document.getElementById(`st-${key}`);
                    const input = wrap?.querySelector('input[type="range"]');
                    const num = wrap?.querySelector('.ctrl-num');
                    const valEl = wrap?.querySelector('.ctrl-val');
                    if (input) input.value = String(val);
                    if (num) num.value = String(val);
                    if (valEl) {
                        valEl.textContent = (key === 'borderRadius' || key === 'bezelWidth' || key === 'glassThickness')
                            ? String(val)
                            : Number(val).toFixed(key === 'blur' ? 1 : 2);
                    }
                    input?.dispatchEvent(new Event('input', { bubbles: true }));
                });
                applyStocksChartCardVars();
                hydrateStocksGlassCards();
                log('stocks card optics reset', 'commit');
            });

            document.getElementById('btn-st-step-tick')?.addEventListener('click', () => {
                stocksState.assets = stocksState.assets.map(asset =>
                    stepSimulatedMarketTick(asset, stocksState.volatility)
                );
                renderStockCardsGrid();
                renderStocksChart();
                log('stocks market tick stepped', 'live');
            });

            document.getElementById('btn-st-reset-data')?.addEventListener('click', () => {
                stocksState.assets = cloneStockAssets(BASE_STOCK_ASSETS);
                stocksState.hoverDayIndex = null;
                syncStocksUI();
                log('stocks 7-day history reset', 'commit');
            });

            // Crosshair hover & scrub + keyboard left/right day stepping
            const svgWrap = document.getElementById('stocks-svg-wrap');
            const svgEl = document.getElementById('stocks-main-svg');
            if (svgWrap && svgEl) {
                const updateCrosshairFromClient = clientX => {
                    const scene = stocksState.lastScene;
                    const pts = scene?.series?.[0]?.points;
                    if (!pts?.length) return;
                    const rect = svgEl.getBoundingClientRect();
                    if (rect.width <= 0) return;
                    const viewX = ((clientX - rect.left) / rect.width) * 840;
                    const idx = findNearestChartIndex(viewX, pts);
                    if (idx !== -1 && idx !== stocksState.hoverDayIndex) {
                        stocksState.hoverDayIndex = idx;
                        renderStocksChart();
                    }
                };

                svgWrap.addEventListener('pointermove', e => updateCrosshairFromClient(e.clientX));
                svgWrap.addEventListener('pointerdown', e => updateCrosshairFromClient(e.clientX));
                svgWrap.addEventListener('pointerleave', () => {
                    if (stocksState.hoverDayIndex !== null) {
                        stocksState.hoverDayIndex = null;
                        renderStocksChart();
                    }
                });
                svgWrap.addEventListener('keydown', e => {
                    const pts = stocksState.lastScene?.series?.[0]?.points;
                    if (!pts?.length) return;
                    const cur = stocksState.hoverDayIndex ?? pts.length - 1;
                    if (e.key === 'ArrowLeft') {
                        e.preventDefault();
                        stocksState.hoverDayIndex = Math.max(0, cur - 1);
                        renderStocksChart();
                    } else if (e.key === 'ArrowRight') {
                        e.preventDefault();
                        stocksState.hoverDayIndex = Math.min(pts.length - 1, cur + 1);
                        renderStocksChart();
                    } else if (e.key === 'Escape') {
                        stocksState.hoverDayIndex = null;
                        renderStocksChart();
                    }
                });
            }
        }

        function initStocksWorkspace() {
            if (!stocksState.initialized) {
                stocksState.initialized = true;
                bindStocksWorkspaceEvents();
            }
            syncStocksUI();
            requestAnimationFrame(() => hydrateStocksGlassCards());
        }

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

                if (activeTab === 'os') {
                    requestAnimationFrame(() => {
                        if (!osInitialized) initGlassOS();
                        else LiquidGlass.refreshLive('#os-topbar-surface, #os-control-card, #os-metaball-card');
                    });
                } else if (activeTab === 'stocks') {
                    requestAnimationFrame(() => {
                        initStocksWorkspace();
                        LiquidGlass.refreshLive('#stocks-cards-grid .stock-card, #stocks-chart-card');
                    });
                } else if (activeTab === 'controlcenter') {
                    requestAnimationFrame(() => {
                        initControlCenter();
                    });
                } else if (activeTab === 'expandable') {
                    requestAnimationFrame(() => {
                        if (!expandablePrimaryInstance) initExpandableShowcase();
                        else {
                            expandablePrimaryInstance.getSurface().refreshLiveVars();
                            expandableSecondaryInstance?.getSurface().refreshLiveVars();
                        }
                    });
                } else if (activeTab === 'compare') {
                    requestAnimationFrame(() => {
                        initCompareShowcase();
                    });
                } else if (activeTab === 'chrome') {
                    requestAnimationFrame(() => {
                        initChromeShowcase((msg, level) => log(msg, level));
                    });
                } else if (activeTab === 'primitives') {
                    requestAnimationFrame(() => {
                        initPrimitivesShowcase((msg, level) => log(msg, level));
                    });
                }
                if (typeof updateA11yContrastReadout === 'function') {
                    updateA11yContrastReadout();
                }
            });
        });

        // ═══════════════════════════════════════════════════════════════
        // GLASS CONTROL CENTER
        // ═══════════════════════════════════════════════════════════════
        const ccState = {
            initialized: false,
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
            instances: {},
        };

        function syncControlCenterPreview() {
            const screen = document.getElementById('cc-preview-screen');
            const warmthEl = document.getElementById('cc-preview-warmth');
            const focusEl = document.getElementById('cc-preview-focus');
            const lockEl = document.getElementById('cc-preview-lock');
            const netEl = document.getElementById('cc-preview-network');
            const summaryEl = document.getElementById('cc-preview-summary');
            const metaOut = document.getElementById('cc-meta-output');
            const metaVol = document.getElementById('cc-meta-volume');
            const metaBass = document.getElementById('cc-meta-bass');
            const stWifi = document.getElementById('cc-st-wifi');
            const stBt = document.getElementById('cc-st-bt');
            const stFocus = document.getElementById('cc-st-focus');
            const stMute = document.getElementById('cc-st-mute');
            const activeToggles = document.getElementById('cc-active-toggles');
            const valBright = document.getElementById('cc-val-brightness');
            const valVol = document.getElementById('cc-val-volume');
            const valWarmth = document.getElementById('cc-val-warmth');
            const warmthReadout = document.getElementById('cc-warmth-readout');
            const segReadout = document.getElementById('cc-seg-readout');

            if (screen) {
                const lum = 0.42 + (ccState.brightness / 100) * 0.72;
                const sat = ccState.focus ? 0.85 : 1.08;
                screen.style.filter = `brightness(${lum.toFixed(2)}) saturate(${sat})`;
            }
            if (warmthEl) warmthEl.style.opacity = (ccState.warmth / 100 * 0.85).toFixed(2);
            if (focusEl) focusEl.style.opacity = ccState.focus ? '1' : '0';
            if (lockEl) {
                lockEl.textContent = ccState.locked ? 'Locked' : 'Unlocked';
                lockEl.classList.toggle('is-locked', ccState.locked);
            }
            if (summaryEl) summaryEl.textContent = `${Math.round(ccState.brightness)}% Brightness`;
            if (valBright) valBright.textContent = `${Math.round(ccState.brightness)}%`;
            if (valVol) valVol.textContent = ccState.mute ? 'Muted' : `${Math.round(ccState.volume)}%`;
            if (valWarmth) valWarmth.textContent = `${Math.round(ccState.warmth)}%`;
            if (warmthReadout) warmthReadout.textContent = `Warmth ${Math.round(ccState.warmth)}%`;
            if (segReadout) segReadout.textContent = ccState.output;
            if (metaOut) metaOut.textContent = ccState.output;
            if (metaVol) metaVol.textContent = ccState.mute ? 'Muted' : `${Math.round(ccState.volume)}%`;
            if (metaBass) metaBass.textContent = `${ccState.bass >= 0 ? '+' : ''}${Math.round(ccState.bass)} dB`;

            if (stWifi) stWifi.textContent = ccState.wifi ? 'Connected' : 'Off';
            if (stBt) stBt.textContent = ccState.bluetooth ? 'Ready' : 'Off';
            if (stFocus) stFocus.textContent = ccState.focus ? 'Do Not Disturb' : 'Off';
            if (stMute) stMute.textContent = ccState.mute ? 'Muted' : 'Off';

            const count = [ccState.wifi, ccState.bluetooth, ccState.focus, ccState.mute].filter(Boolean).length;
            if (activeToggles) activeToggles.textContent = `${count} Active`;
            if (netEl) {
                const parts = [];
                parts.push(ccState.wifi ? 'Wi-Fi · Studio 5GHz' : 'Wi-Fi Off');
                parts.push(ccState.bluetooth ? 'BT On' : 'BT Off');
                if (ccState.focus) parts.push('Focus');
                netEl.textContent = parts.join(' · ');
            }
        }

        function applyControlCenterSurfaceMode(solidRest) {
            ccState.solidRest = Boolean(solidRest);
            const thumb = ccState.solidRest ? ccState.thumbColor : undefined;
            document.getElementById('cc-mode-solid')?.classList.toggle('active', ccState.solidRest);
            document.getElementById('cc-mode-solid')?.setAttribute('aria-pressed', String(ccState.solidRest));
            document.getElementById('cc-mode-glass')?.classList.toggle('active', !ccState.solidRest);
            document.getElementById('cc-mode-glass')?.setAttribute('aria-pressed', String(!ccState.solidRest));
            const panelToggle = document.getElementById('cc-panel-solidRest');
            if (panelToggle) {
                panelToggle.classList.toggle('on', ccState.solidRest);
                panelToggle.setAttribute('aria-checked', String(ccState.solidRest));
            }
            const optics = {
                refractiveIndex: ccState.refractiveIndex,
                refractionScale: ccState.refractionScale,
            };
            ccState.instances.brightness?.updateOptions({ thumbColor: thumb, ...optics });
            ccState.instances.volume?.updateOptions({ thumbColor: thumb, ...optics });
            ccState.instances.warmth?.updateOptions({ thumbColor: thumb, ...optics });
            ccState.instances.output?.updateOptions({ thumbColor: thumb, accentColor: ccState.accentColor, ...optics });
            ccState.instances.bass?.updateOptions({ thumbColor: thumb, accentColor: ccState.accentColor, ...optics });
        }

        function initControlCenter() {
            if (ccState.initialized) {
                applyControlCenterSurfaceMode(ccState.solidRest);
                syncControlCenterPreview();
                return;
            }
            ccState.initialized = true;
            const thumb = ccState.solidRest ? ccState.thumbColor : undefined;
            const commonOptics = {
                refractiveIndex: ccState.refractiveIndex,
                refractionScale: ccState.refractionScale,
            };

            const makeSwitch = (id, key, colorOn) => {
                const host = document.getElementById(id);
                if (!host) return null;
                return LiquidGlass.createSwitch(host, {
                    trackWidth: 68,
                    trackHeight: 34,
                    thumbWidth: 38,
                    thumbHeight: 28,
                    thumbRadius: 14,
                    checked: ccState[key],
                    colorOn,
                    thumbColor: ccState.thumbColor,
                    ...commonOptics,
                    onChange: (val) => {
                        ccState[key] = val;
                        syncControlCenterPreview();
                    },
                });
            };

            ccState.instances.wifi = makeSwitch('cc-sw-wifi', 'wifi', [56, 189, 248, 0.72]);
            ccState.instances.bt = makeSwitch('cc-sw-bt', 'bluetooth', [129, 140, 248, 0.76]);
            ccState.instances.focus = makeSwitch('cc-sw-focus', 'focus', [167, 139, 250, 0.76]);
            ccState.instances.mute = makeSwitch('cc-sw-mute', 'mute', [248, 113, 113, 0.76]);

            const computeCcSliderWidth = (host) => {
                const w = host?.getBoundingClientRect?.().width || host?.clientWidth || window.innerWidth - 96;
                return Math.max(180, Math.min(420, Math.floor(w - 16)));
            };

            const makeSlider = (id, key, fill) => {
                const host = document.getElementById(id);
                if (!host) return null;
                return LiquidGlass.createSlider(host, {
                    min: 0,
                    max: 100,
                    value: ccState[key],
                    trackWidth: computeCcSliderWidth(host),
                    trackHeight: 16,
                    trackFill: fill,
                    thumbWidth: 56,
                    thumbHeight: 38,
                    thumbRadius: 19,
                    thumbColor: thumb,
                    labelPosition: undefined,
                    ...commonOptics,
                    onChange: (v) => {
                        ccState[key] = v;
                        syncControlCenterPreview();
                    },
                });
            };

            ccState.instances.brightness = makeSlider('cc-sl-brightness', 'brightness', 'linear-gradient(90deg,#fbbf24,#fde68a)');
            ccState.instances.volume = makeSlider('cc-sl-volume', 'volume', 'linear-gradient(90deg,#38bdf8,#818cf8)');
            ccState.instances.warmth = makeSlider('cc-sl-warmth', 'warmth', 'linear-gradient(90deg,#f59e0b,#fb923c)');

            if (!ccState.resizeBound) {
                ccState.resizeBound = true;
                window.addEventListener('resize', () => {
                    if (activeTab !== 'controlcenter') return;
                    ['brightness', 'volume', 'warmth'].forEach((key) => {
                        const inst = ccState.instances[key];
                        const host = document.getElementById(`cc-sl-${key}`);
                        if (inst && host && typeof inst.updateOptions === 'function') {
                            inst.updateOptions({ trackWidth: computeCcSliderWidth(host) });
                        }
                    });
                });
            }

            const segHost = document.getElementById('cc-seg-output');
            if (segHost) {
                ccState.instances.output = LiquidGlass.createSegmented(segHost, {
                    items: [
                        { id: 'Speakers', label: 'Speakers' },
                        { id: 'AirPods', label: 'AirPods' },
                        { id: 'HDMI', label: 'HDMI' },
                    ],
                    value: ccState.output,
                    height: 46,
                    padding: 4,
                    gap: 4,
                    accentColor: ccState.accentColor,
                    thumbColor: thumb,
                    ...commonOptics,
                    onChange: (val) => {
                        ccState.output = val;
                        syncControlCenterPreview();
                    },
                });
            }

            const knobHost = document.getElementById('cc-kn-bass');
            if (knobHost) {
                ccState.instances.bass = LiquidGlass.createKnob(knobHost, {
                    value: ccState.bass,
                    min: -12,
                    max: 12,
                    step: 1,
                    size: 112,
                    unit: 'dB',
                    label: 'Bass',
                    accentColor: ccState.accentColor,
                    thumbColor: thumb,
                    ...commonOptics,
                    onChange: (v) => {
                        ccState.bass = v;
                        syncControlCenterPreview();
                    },
                });
            }

            const splitHost = document.getElementById('cc-split-share');
            const shareFeedback = document.getElementById('cc-share-feedback');
            if (splitHost) {
                ccState.instances.share = LiquidGlass.createSplitAction(splitHost, {
                    label: 'AirDrop Profile',
                    mergedLabel: 'Sharing',
                    variant: 'glass',
                    gap: 12,
                    height: 44,
                    accentColor: ccState.accentColor,
                    autoResetMs: 1400,
                    ...commonOptics,
                    onAction: (source) => {
                        if (shareFeedback) {
                            shareFeedback.textContent = source === 'arrow'
                                ? 'Merged — broadcast ready.'
                                : `Shared ${ccState.output} profile (${Math.round(ccState.brightness)}% brightness).`;
                        }
                    },
                });
            }

            const slideHost = document.getElementById('cc-slide-lock');
            if (slideHost) {
                ccState.instances.lock = LiquidGlass.createSlideConfirm(slideHost, {
                    label: 'Slide to lock',
                    alarmTime: '',
                    confirmedLabel: 'Display Locked',
                    thumbIcon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
                    width: 248,
                    height: 52,
                    threshold: 0.82,
                    thumbColor: ccState.thumbColor,
                    accentColor: ccState.accentColor,
                    confirmColor: '#10b981',
                    onConfirm: () => {
                        ccState.locked = true;
                        syncControlCenterPreview();
                    },
                    onReset: () => {
                        ccState.locked = false;
                        syncControlCenterPreview();
                    },
                });
            }

            const resetAll = () => {
                ccState.wifi = true;
                ccState.bluetooth = true;
                ccState.focus = false;
                ccState.mute = false;
                ccState.brightness = 82;
                ccState.volume = 64;
                ccState.warmth = 28;
                ccState.output = 'Speakers';
                ccState.bass = 2;
                ccState.locked = false;
                ccState.instances.wifi?.updateOptions({ checked: true });
                ccState.instances.bt?.updateOptions({ checked: true });
                ccState.instances.focus?.updateOptions({ checked: false });
                ccState.instances.mute?.updateOptions({ checked: false });
                ccState.instances.brightness?.updateOptions({ value: 82 });
                ccState.instances.volume?.updateOptions({ value: 64 });
                ccState.instances.warmth?.updateOptions({ value: 28 });
                ccState.instances.output?.updateOptions({ value: 'Speakers' });
                ccState.instances.bass?.updateOptions({ value: 2 });
                ccState.instances.lock?.reset(false);
                if (shareFeedback) shareFeedback.textContent = 'Ready to share profile.';
                syncControlCenterPreview();
            };

            document.getElementById('cc-mode-solid')?.addEventListener('click', () => applyControlCenterSurfaceMode(true));
            document.getElementById('cc-mode-glass')?.addEventListener('click', () => applyControlCenterSurfaceMode(false));
            document.getElementById('cc-stage-reset')?.addEventListener('click', resetAll);
            document.getElementById('btn-cc-reset')?.addEventListener('click', resetAll);
            document.getElementById('cc-panel-solidRest')?.addEventListener('click', () => {
                applyControlCenterSurfaceMode(!ccState.solidRest);
            });
            document.getElementById('cc-accentColor')?.addEventListener('input', function () {
                ccState.accentColor = this.value;
                ccState.instances.output?.updateOptions({ accentColor: this.value });
                ccState.instances.bass?.updateOptions({ accentColor: this.value });
            });
            document.getElementById('cc-thumbColor')?.addEventListener('input', function () {
                ccState.thumbColor = this.value;
                applyControlCenterSurfaceMode(ccState.solidRest);
                ccState.instances.wifi?.updateOptions({ thumbColor: this.value });
                ccState.instances.bt?.updateOptions({ thumbColor: this.value });
                ccState.instances.focus?.updateOptions({ thumbColor: this.value });
                ccState.instances.mute?.updateOptions({ thumbColor: this.value });
            });
            const bindCcRange = (id, key) => {
                const ctrl = document.getElementById(id);
                const input = ctrl?.querySelector('input[type=range]');
                input?.addEventListener('input', () => {
                    ccState[key] = parseFloat(input.value);
                    applyControlCenterSurfaceMode(ccState.solidRest);
                });
            };
            bindCcRange('cc-refractiveIndex', 'refractiveIndex');
            bindCcRange('cc-refractionScale', 'refractionScale');

            syncControlCenterPreview();
        }

        // ═══════════════════════════════════════════════════════════════
        // RESET
        // ═══════════════════════════════════════════════════════════════

        document.getElementById('btn-reset').addEventListener('click', () => {
            location.reload();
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
            syncOsFullscreenButtons();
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

        // ════════════════════════════════════════════════════════════════════════════════════════════
        // EXPORT CODE (JS / REACT / WEB COMPONENTS / CSS TOKENS)
        // ════════════════════════════════════════════════════════════════════════════════════════════

        const CODE_EXPORT_META = {
            js: {
                subtitle: 'Imperative TypeScript / JavaScript API for direct DOM initialization.',
                copyLabel: 'Copy JavaScript snippet',
            },
            react: {
                subtitle: 'Zero-dependency React 18/19 refs and createLiquidGlassHooks(React) bindings.',
                copyLabel: 'Copy React snippet',
            },
            webcomponents: {
                subtitle: 'Declarative Custom Elements (<liquid-glass-*>) and [data-lg] auto-hydration.',
                copyLabel: 'Copy Web Components snippet',
            },
            css: {
                subtitle: 'Design tokens (--lg-*) synced with your current optical & glass parameters.',
                copyLabel: 'Copy CSS tokens',
            },
            tailwind: {
                subtitle: 'Zero-JS ready-made CSS classes (@kennejunior/liquidglass/styles.css) & Tailwind plugin.',
                copyLabel: 'Copy Tailwind & CSS snippet',
            },
        };

        let activeExportFormat = 'js';

        function getSurfaceSharedOptions() {
            const domeVal = geometryLensEnabled
                ? document.documentElement.style.getPropertyValue('--lg-dome-curvature').trim()
                : '';
            const shared = {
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
                ...(domeVal ? { domeCurvature: Number(domeVal) } : {}),
                cornerSmoothing: Number(getVar('--lg-corner-smoothing')),
                maxTilt: tiltEnabled ? Number(getVar('--lg-max-tilt')) : 0,
                tiltDamping: Number(getVar('--lg-tilt-damping') || 25),
                aberration: Number(getVar('--lg-aberration')),
                magneticPull: tiltEnabled ? Number(getVar('--lg-magnetic-pull')) : 0,
                elasticity: elasticityEnabled ? Number(getVar('--lg-elasticity') || 1) : 0,
                hoverGlow: hoverGlowEnabled ? Number(getVar('--lg-hover-glow') || 1) : 0,
                enableOrb: orbEnabled,
            };
            return shared;
        }

        function getCurrentOpticalConfig() {
            if (activeTab === 'surface') return getSurfaceSharedOptions();
            if (activeTab === 'slider') return { ...sliderOpts, min: Math.min(sliderOpts.min, sliderOpts.max), max: Math.max(sliderOpts.min, sliderOpts.max) };
            if (activeTab === 'switch') {
                const rgb = hexToRgbArr(document.getElementById('sw-colorOn').value);
                return { ...switchOpts, colorOn: [...rgb, 0.5] };
            }
            if (activeTab === 'segmented') return { ...segmentedOpts };
            if (activeTab === 'dock') return { ...dockOpts };
            if (activeTab === 'menu') return { ...menuOpts };
            if (activeTab === 'input') return { ...inputOpts };
            if (activeTab === 'knob') return { ...knobOpts };
            if (activeTab === 'button') return { ...buttonOpts };
            if (activeTab === 'actions') return { ...splitActionOpts, slideThreshold: slideConfirmOpts.threshold };
            if (activeTab === 'menus') return { ...menuSuiteOpts };
            if (activeTab === 'toast') return { ...toastOpts };
            if (activeTab === 'modal') return { ...modalOpts };
            if (activeTab === 'os') return { ...osMetaOpts };
            if (activeTab === 'controlcenter') return {
                solidRest: ccState.solidRest,
                thumbColor: ccState.thumbColor,
                accentColor: ccState.accentColor,
                refractiveIndex: ccState.refractiveIndex,
                refractionScale: ccState.refractionScale,
            };
            if (activeTab === 'stocks') return getStocksCardGlassOptions();
            if (activeTab === 'expandable') return { ...expandableOpts };
            return getSurfaceSharedOptions();
        }

        function formatJsObject(obj, indent = 2) {
            return JSON.stringify(obj, null, indent).replace(/"([a-zA-Z_$][a-zA-Z0-9_$]*)":/g, '$1:');
        }

        function buildJsCode() {
            if (activeTab === 'surface') {
                const domeVal = geometryLensEnabled
                    ? document.documentElement.style.getPropertyValue('--lg-dome-curvature').trim()
                    : '';
                const clickSnippet = (rippleEnabled || shatterEnabled)
                    ? `\ndocument.querySelectorAll('.my-glass-card').forEach(el => {\n  el.addEventListener('click', e => {${
                        rippleEnabled
                            ? `\n    LiquidGlass.addRipple(el, e, { color: '${hexToRgba(rippleOpts.color, 0.7)}', sizeMultiplier: ${rippleOpts.sizeMultiplier}, durationMs: ${rippleOpts.durationMs} });`
                            : ''
                    }${
                        shatterEnabled
                            ? `\n    LiquidGlass.addShatter(el, e, { mode: '${shatterOpts.mode}', shardCount: ${shatterOpts.shardCount}, velocity: ${shatterOpts.velocity}, gravity: ${shatterOpts.gravity}, edgeShimmer: true, chromaticEdge: true, splinters: true, hideOrigin: false });`
                            : ''
                    }\n  });\n});`
                    : '';
                const glowPulseSnippet = glowPulseEnabled
                    ? `\n\ndocument.querySelectorAll('.my-glass-card, .my-glass-card--circle, .my-glass-card--square').forEach((el) => {\n  LiquidGlass.addGlowPulse(el, { period: ${glowPulseOpts.period}, radius: 180, intensity: ${glowPulseOpts.intensity} });\n});`
                    : '';
                const maskSnippet = alphaMaskEnabled
                    ? `\n\n// Alpha-Mask 2D EDT emblems (icons, badges, or bold typography)\nconst iconEl = document.querySelector('#emblem-icon');\nconst badgeEl = document.querySelector('#emblem-badge');\nconst typeEl = document.querySelector('#emblem-type');\niconEl?.setAttribute('data-lg-mask', LiquidGlass.createPresetMask('${alphaMaskState.iconId}', 240));\nbadgeEl?.setAttribute('data-lg-mask', LiquidGlass.createPresetMask('${alphaMaskState.badgeId}', 240));\ntypeEl?.setAttribute('data-lg-mask', LiquidGlass.createTextMask(${JSON.stringify(alphaMaskState.text || 'GLASS')}, { width: 360, height: 144 }));`
                    : '';
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

const shared = {
  backdrop: {
    blur:       ${getVar('--lg-blur')},
    saturation: ${getVar('--lg-saturation')},
    brightness: ${getVar('--lg-brightness')},
    grain:      ${getVar('--lg-grain') || 0},
  },
  refractiveIndex: ${getVar('--lg-refractive-index')},
  glassThickness:  ${getVar('--lg-glass-thickness')},
  bezelWidth:      ${getVar('--lg-bezel-width')},
  refractionScale: ${getVar('--lg-refraction-scale')},
  specularAlpha:   ${getVar('--lg-specular-alpha')},${domeVal ? `\n  domeCurvature:   ${domeVal},` : ''}
  cornerSmoothing: ${getVar('--lg-corner-smoothing')},
  maxTilt:         ${tiltEnabled ? getVar('--lg-max-tilt') : 0},
  tiltDamping:     ${getVar('--lg-tilt-damping') || 25},
  aberration:      ${getVar('--lg-aberration')},
  magneticPull:    ${tiltEnabled ? getVar('--lg-magnetic-pull') : 0},
  elasticity:      ${elasticityEnabled ? (getVar('--lg-elasticity') || 1) : 0},
  hoverGlow:       ${hoverGlowEnabled ? (getVar('--lg-hover-glow') || 1) : 0},
  enableOrb:       ${orbEnabled},
};${maskSnippet}

LiquidGlass.initPill('.my-glass-card', shared);
LiquidGlass.initCircle('.my-glass-card--circle', shared);
LiquidGlass.initCard('.my-glass-card--square', shared);${clickSnippet}${glowPulseSnippet}`;
            }
            if (activeTab === 'slider') {
                const pos = sliderOpts.labelPosition;
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

LiquidGlass.createSlider('#container', {
  min:             ${Math.min(sliderOpts.min, sliderOpts.max)},
  max:             ${Math.max(sliderOpts.min, sliderOpts.max)},
  step:            ${sliderOpts.step},
  value:           ${Number(sliderOpts.value.toFixed(sliderOpts.labelDecimals))},
  trackWidth:      ${sliderOpts.trackWidth},
  trackHeight:     ${sliderOpts.trackHeight},
  trackFill:       '${sliderOpts.trackFill}',
  showTicks:       ${sliderOpts.showTicks},
  thumbWidth:      ${sliderOpts.thumbWidth},
  thumbHeight:     ${sliderOpts.thumbHeight},
  thumbRadius:     ${sliderOpts.thumbRadius},
  pressScale:      ${sliderOpts.pressScale},
  thumbColor:      ${sliderOpts.thumbColor ? `'${sliderOpts.thumbColor}'` : 'undefined'},
  labelPosition:   ${pos ? `'${pos}'` : 'undefined'},
  labelSticky:     ${sliderOpts.labelSticky},
  labelDecimals:   ${sliderOpts.labelDecimals},
  labelColor:      '${sliderOpts.labelColor}',
  refractiveIndex: ${sliderOpts.refractiveIndex},
  glassThickness:  ${sliderOpts.glassThickness},
  bezelWidth:      ${sliderOpts.bezelWidth},
  refractionScale: ${sliderOpts.refractionScale},
  specularAlpha:   ${sliderOpts.specularAlpha},
  onChange:  v => console.log('live:', v),
  onCommit:  v => console.log('committed:', v),
});`;
            }
            if (activeTab === 'switch') {
                const hex = document.getElementById('sw-colorOn').value;
                const rgb = hexToRgbArr(hex);
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

LiquidGlass.createSwitch('#toggle', {
  trackWidth:      ${switchOpts.trackWidth},
  trackHeight:     ${switchOpts.trackHeight},
  thumbWidth:      ${switchOpts.thumbWidth},
  thumbHeight:     ${switchOpts.thumbHeight},
  thumbRadius:     ${switchOpts.thumbRadius},
  colorOn:         [${rgb.join(', ')}, 0.5],
  thumbColor:      '${switchOpts.thumbColor}',
  checked:         ${switchOpts.checked},
  trackLabelOff:   ${JSON.stringify(switchOpts.trackLabelOff || '')},
  trackLabelOn:    ${JSON.stringify(switchOpts.trackLabelOn || '')},
  iconOff:         ${JSON.stringify(switchOpts.iconOff || '')},
  iconOn:          ${JSON.stringify(switchOpts.iconOn || '')},
  iconSize:        ${switchOpts.iconSize},
  iconColorOff:    '${switchOpts.iconColorOff}',
  iconColorOn:     '${switchOpts.iconColorOn}',
  refractiveIndex: ${switchOpts.refractiveIndex},
  glassThickness:  ${switchOpts.glassThickness},
  bezelWidth:      ${switchOpts.bezelWidth},
  refractionScale: ${switchOpts.refractionScale},
  specularAlpha:   ${switchOpts.specularAlpha},
  onChange: v => console.log('switch:', v ? 'ON' : 'OFF'),
});`;
            }
            if (activeTab === 'segmented') {
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

LiquidGlass.createSegmented('#segmented', {
  items:           ${JSON.stringify(segmentedOpts.items)},
  value:           '${segmentedOpts.value}',
  height:          ${segmentedOpts.height},
  padding:         ${segmentedOpts.padding},
  gap:             ${segmentedOpts.gap},
  thumbStretch:    ${segmentedOpts.thumbStretch},
  accentColor:     '${segmentedOpts.accentColor}',
  thumbColor:      ${segmentedOpts.thumbColor ? `'${segmentedOpts.thumbColor}'` : 'undefined'},
  refractiveIndex: ${segmentedOpts.refractiveIndex},
  glassThickness:  ${segmentedOpts.glassThickness},
  bezelWidth:      ${segmentedOpts.bezelWidth},
  refractionScale: ${segmentedOpts.refractionScale},
  specularAlpha:   ${segmentedOpts.specularAlpha},
  aberration:      ${segmentedOpts.aberration},
  onChange: (value, index) => console.log('segmented:', value, index),
});`;
            }
            if (activeTab === 'dock') {
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

LiquidGlass.createDock('#dock', {
  items:           ${JSON.stringify(dockOpts.items)},
  activeId:        '${dockOpts.activeId}',
  itemSize:        ${dockOpts.itemSize},
  gap:             ${dockOpts.gap},
  magnification:   ${dockOpts.magnification},
  magnifyRadius:   ${dockOpts.magnifyRadius},
  magneticSnap:    ${dockOpts.magneticSnap},
  showLabels:      ${dockOpts.showLabels},
  accentColor:     '${dockOpts.accentColor}',
  refractiveIndex: ${dockOpts.refractiveIndex},
  glassThickness:  ${dockOpts.glassThickness},
  bezelWidth:      ${dockOpts.bezelWidth},
  refractionScale: ${dockOpts.refractionScale},
  specularAlpha:   ${dockOpts.specularAlpha},
  aberration:      ${dockOpts.aberration},
  onSelect: (id) => console.log('dock:', id),
});`;
            }
            if (activeTab === 'menu') {
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

LiquidGlass.createMenu('#menu', {
  triggerLabel:    ${JSON.stringify(menuOpts.triggerLabel)},
  items:           ${JSON.stringify(menuOpts.items)},
  triggerWidth:    ${menuOpts.triggerWidth},
  menuWidth:       ${menuOpts.menuWidth},
  menuRadius:      ${menuOpts.menuRadius},
  staggerMs:       ${menuOpts.staggerMs},
  align:           '${menuOpts.align}',
  accentColor:     '${menuOpts.accentColor}',
  refractiveIndex: ${menuOpts.refractiveIndex},
  glassThickness:  ${menuOpts.glassThickness},
  bezelWidth:      ${menuOpts.bezelWidth},
  refractionScale: ${menuOpts.refractionScale},
  specularAlpha:   ${menuOpts.specularAlpha},
  aberration:      ${menuOpts.aberration},
  onSelect: (item) => console.log('menu:', item.id),
});`;
            }
            if (activeTab === 'input') {
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

LiquidGlass.createInput('#search-pill', {
  placeholder:        ${JSON.stringify(inputOpts.placeholder)},
  width:              ${inputOpts.width},
  height:             ${inputOpts.height},
  focusScale:         ${inputOpts.focusScale},
  focusSpecularBoost: ${inputOpts.focusSpecularBoost},
  shortcutHint:       ${JSON.stringify(inputOpts.shortcutHint)},
  clearable:          ${inputOpts.clearable},
  disabled:           ${inputOpts.disabled},
  accentColor:        '${inputOpts.accentColor}',
  refractiveIndex:    ${inputOpts.refractiveIndex},
  glassThickness:     ${inputOpts.glassThickness},
  bezelWidth:         ${inputOpts.bezelWidth},
  refractionScale:    ${inputOpts.refractionScale},
  specularAlpha:      ${inputOpts.specularAlpha},
  aberration:         ${inputOpts.aberration},
  onInput: (val) => console.log('query:', val),
  onSubmit: (val) => console.log('submit:', val),
});`;
            }
            if (activeTab === 'knob') {
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

LiquidGlass.createKnob('#knob', {
  value:           ${knobOpts.value},
  min:             ${knobOpts.min},
  max:             ${knobOpts.max},
  step:            ${knobOpts.step},
  size:            ${knobOpts.size},
  tickCount:       ${knobOpts.tickCount},
  showTicks:       ${knobOpts.showTicks},
  showValue:       ${knobOpts.showValue},
  label:           ${JSON.stringify(knobOpts.label)},
  unit:            ${JSON.stringify(knobOpts.unit)},
  accentColor:     '${knobOpts.accentColor}',
  thumbColor:      ${knobOpts.thumbColor ? `'${knobOpts.thumbColor}'` : 'undefined'},
  refractiveIndex: ${knobOpts.refractiveIndex},
  glassThickness:  ${knobOpts.glassThickness},
  bezelWidth:      ${knobOpts.bezelWidth},
  refractionScale: ${knobOpts.refractionScale},
  specularAlpha:   ${knobOpts.specularAlpha},
  aberration:      ${knobOpts.aberration},
  onChange: (val) => console.log('knob:', val),
  onCommit: (val) => console.log('knob commit:', val),
});`;
            }
            if (activeTab === 'button') {
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

// Standard Glass Button
LiquidGlass.createButton('#glass-button', {
  label:           ${JSON.stringify(buttonOpts.label)},
  variant:         '${buttonOpts.variant}',
  size:            '${buttonOpts.size}',
  pill:            ${buttonOpts.pill},
  ripple:          ${buttonOpts.ripple},
  loading:         ${buttonOpts.loading},
  disabled:        ${buttonOpts.disabled},
  pressScale:      ${buttonOpts.pressScale},
  hoverScale:      ${buttonOpts.hoverScale},
  accentColor:     '${buttonOpts.accentColor}',
  refractiveIndex: ${buttonOpts.refractiveIndex},
  glassThickness:  ${buttonOpts.glassThickness},
  bezelWidth:      ${buttonOpts.bezelWidth},
  refractionScale: ${buttonOpts.refractionScale},
  specularAlpha:   ${buttonOpts.specularAlpha},
  aberration:      ${buttonOpts.aberration},
  onClick: () => console.log('Glass button clicked'),
});

// Mergeable Dual-Key Split Action Button
LiquidGlass.createSplitAction('#split-action', {
  label: ${JSON.stringify(splitActionOpts.label)},
  mergedLabel: ${JSON.stringify(splitActionOpts.mergedLabel)},
  variant: '${splitActionOpts.variant}',
  gap: ${splitActionOpts.gap},
  autoResetMs: ${splitActionOpts.autoResetMs},
  refractiveIndex: ${splitActionOpts.refractiveIndex},
  onAction: (source, merged) => console.log(source, merged),
});

// Slide-to-Turn-Off Alarm Confirm Track
LiquidGlass.createSlideConfirm('#slide-confirm', {
  label: ${JSON.stringify(slideConfirmOpts.label)},
  alarmTime: ${JSON.stringify(slideConfirmOpts.alarmTime)},
  width: ${slideConfirmOpts.width},
  threshold: ${slideConfirmOpts.threshold},
  thumbColor: '${slideConfirmOpts.thumbColor}',
  accentColor: '${slideConfirmOpts.accentColor}',
  onConfirm: () => console.log('Alarm confirmed off'),
});`;
            }
            if (activeTab === 'toast') {
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

const toast = LiquidGlass.createToast('#toast-container', {
  placement:       '${toastOpts.placement}',
  position:        '${toastOpts.position}',
  maxVisible:      ${toastOpts.maxVisible},
  duration:        ${toastOpts.duration},
  width:           ${toastOpts.width},
  pauseOnHover:    ${toastOpts.pauseOnHover},
  accentColor:     '${toastOpts.accentColor}',
  refractiveIndex: ${toastOpts.refractiveIndex},
  glassThickness:  ${toastOpts.glassThickness},
  bezelWidth:      ${toastOpts.bezelWidth},
  refractionScale: ${toastOpts.refractionScale},
  specularAlpha:   ${toastOpts.specularAlpha},
  aberration:      ${toastOpts.aberration},
});

toast.show({
  tone:  '${toastCopyOpts.tone}',
  title: ${JSON.stringify(toastCopyOpts.title)},
  badge: ${JSON.stringify(toastCopyOpts.badge)},
  detail: ${JSON.stringify(toastCopyOpts.detail)},
});`;
            }
            if (activeTab === 'modal') {
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

const modal = LiquidGlass.createModal(document.body, {
  title:           ${JSON.stringify(modalOpts.title)},
  badge:           ${JSON.stringify(modalOpts.badge)},
  content:         ${JSON.stringify(modalOpts.content)},
  size:            '${modalOpts.size}',
  placement:       '${modalOpts.placement}',
  borderRadius:    ${modalOpts.borderRadius},
  scrimOpacity:    ${modalOpts.scrimOpacity},
  closeOnBackdrop: ${modalOpts.closeOnBackdrop},
  closeOnEscape:   ${modalOpts.closeOnEscape},
  accentColor:     '${modalOpts.accentColor}',
  refractiveIndex: ${modalOpts.refractiveIndex},
  glassThickness:  ${modalOpts.glassThickness},
  bezelWidth:      ${modalOpts.bezelWidth},
  refractionScale: ${modalOpts.refractionScale},
  specularAlpha:   ${modalOpts.specularAlpha},
  aberration:      ${modalOpts.aberration},
  onConfirm: () => console.log('Confirmed'),
});

modal.open();`;
            }
            if (activeTab === 'os') {
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

// Full Glass OS composition + real-time liquid metaball cluster
LiquidGlass.initCard('.os-glass-card', {
  refractiveIndex: 1.78,
  glassThickness:  105,
  bezelWidth:      26,
  cornerSmoothing: 2.8,
});

const cluster = LiquidGlass.createMetaballCluster('#metaballs', {
  width:           ${osMetaOpts.width},
  height:          ${osMetaOpts.height},
  smoothK:         ${osMetaOpts.smoothK},
  motionMode:      '${osMetaOpts.motionMode}',
  cohesion:        ${osMetaOpts.cohesion},
  refractiveIndex: ${osMetaOpts.refractiveIndex},
  refractionScale: ${osMetaOpts.refractionScale},
  specularAlpha:   ${osMetaOpts.specularAlpha},
  aberration:      ${osMetaOpts.aberration},
  onMergeChange:   (groups, total) => console.log(groups, total),
});

LiquidGlass.createSlider('#os-slider', { value: 56 });
LiquidGlass.createKnob('#os-knob', { value: 68, label: 'Index η' });
LiquidGlass.createDock('#os-dock', { items: [/* ... */] });`;
            }
            if (activeTab === 'actions') {
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

// Mergeable Dual-Key Split Action Button
LiquidGlass.createSplitAction('#split-action', {
  label: ${JSON.stringify(splitActionOpts.label)},
  mergedLabel: ${JSON.stringify(splitActionOpts.mergedLabel)},
  variant: '${splitActionOpts.variant}',
  gap: ${splitActionOpts.gap},
  autoResetMs: ${splitActionOpts.autoResetMs},
  refractiveIndex: ${splitActionOpts.refractiveIndex},
  onAction: (source, merged) => console.log(source, merged),
});

// Slide-to-Turn-Off Alarm Confirm Track
LiquidGlass.createSlideConfirm('#slide-confirm', {
  label: ${JSON.stringify(slideConfirmOpts.label)},
  alarmTime: ${JSON.stringify(slideConfirmOpts.alarmTime)},
  width: ${slideConfirmOpts.width},
  threshold: ${slideConfirmOpts.threshold},
  thumbColor: '${slideConfirmOpts.thumbColor}',
  accentColor: '${slideConfirmOpts.accentColor}',
  onConfirm: () => console.log('Alarm confirmed off'),
});`;
            }
            if (activeTab === 'menus') {
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

// Context Menu
LiquidGlass.createMenu('#menu', {
  triggerLabel:    ${JSON.stringify(menuOpts.triggerLabel)},
  items:           ${JSON.stringify(menuOpts.items)},
  triggerWidth:    ${menuOpts.triggerWidth},
  menuWidth:       ${menuOpts.menuWidth},
  menuRadius:      ${menuOpts.menuRadius},
  staggerMs:       ${menuOpts.staggerMs},
  align:           '${menuOpts.align}',
  accentColor:     '${menuOpts.accentColor}',
  refractiveIndex: ${menuOpts.refractiveIndex},
});

LiquidGlass.createSelectMenu('#select-menu', {
  value: '${menuSuiteOpts.selectValue}',
  accentColor: '${menuSuiteOpts.accentColor}',
  refractiveIndex: ${menuSuiteOpts.refractiveIndex},
  options: [
    { value: 'crown', label: 'Crown Glass' },
    { value: 'sapphire', label: 'Sapphire Crystal' },
    { value: 'diamond', label: 'Optical Diamond' },
  ],
  onChange: (opt) => console.log('selected:', opt.value),
});

LiquidGlass.createDropdownMenu('#dropdown-menu', {
  triggerLabel: 'Layer Actions',
  align: '${menuSuiteOpts.align}',
  accentColor: '${menuSuiteOpts.accentColor}',
  refractiveIndex: ${menuSuiteOpts.refractiveIndex},
  items: [
    { id: 'duplicate', label: 'Duplicate Lens', shortcut: '⌘D' },
    { id: 'remove', label: 'Reset Layer', dividerBefore: true, danger: true },
  ],
});

LiquidGlass.createPopoverMenu('#popover-menu', {
  triggerLabel: 'Optics Info',
  title: 'Snell Optical Lens',
  description: 'Real-time 2D Snell refraction with curved bezel optics.',
  placement: '${menuSuiteOpts.placement}',
  accentColor: '${menuSuiteOpts.accentColor}',
  refractiveIndex: ${menuSuiteOpts.refractiveIndex},
});`;
            }
            if (activeTab === 'stocks') {
                return `import { LiquidGlass, computeStockChartScene } from '@kennejunior/liquidglass';

LiquidGlass.initCard('.stock-card, #stocks-chart-card', {
  refractiveIndex: ${stocksState.refractiveIndex},
  glassThickness:  88,
  bezelWidth:      22,
  refractionScale: ${stocksState.refractionScale},
  specularAlpha:   0.62,
  cornerSmoothing: 2.6,
});

const scene = computeStockChartScene(selectedStockAssets, {
  width: 840, height: 280, padTop: 20, padRight: 64, padBottom: 34, padLeft: 18,
}, {
  mode: '${stocksState.mode}',
  smooth: ${stocksState.smoothCurve},
});`;
            }
            if (activeTab === 'controlcenter') {
                const tc = ccState.solidRest ? `'${ccState.thumbColor}'` : 'undefined';
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

LiquidGlass.createSlider('#brightness', {
  value: ${Math.round(ccState.brightness)},
  thumbColor: ${tc},
  refractiveIndex: ${ccState.refractiveIndex},
  refractionScale: ${ccState.refractionScale},
});

LiquidGlass.createSegmented('#output', {
  value: '${ccState.output}',
  accentColor: '${ccState.accentColor}',
  thumbColor: ${tc},
  items: [
    { id: 'Speakers', label: 'Speakers' },
    { id: 'AirPods', label: 'AirPods' },
    { id: 'HDMI', label: 'HDMI' },
  ],
});

LiquidGlass.createKnob('#bass', {
  value: ${Math.round(ccState.bass)},
  min: -12,
  max: 12,
  unit: 'dB',
  thumbColor: ${tc},
  accentColor: '${ccState.accentColor}',
});`;
            }
            if (activeTab === 'expandable') {
                return `import { LiquidGlass } from '@kennejunior/liquidglass';

const card = LiquidGlass.createExpandableCard('#expandable-card', {
  title: 'Optical Engine Diagnostics',
  subtitle: 'Snell displacement cache & GPU compositor metrics',
  badge: 'Live',
  summary: '0.84 ms',
  expanded: ${expandableOpts.expanded},
  duration: ${expandableOpts.duration},
  closeOnEscape: ${expandableOpts.closeOnEscape},
  borderRadius: ${expandableOpts.borderRadius},
  accentColor: '${expandableOpts.accentColor}',
  blur: ${expandableOpts.blur},
  tintOpacity: ${expandableOpts.tintOpacity},
  maxTilt: ${expandableOpts.maxTilt},
  glassThickness: ${expandableOpts.glassThickness},
  bezelWidth: ${expandableOpts.bezelWidth},
  specularAlpha: ${expandableOpts.specularAlpha},
  content: '<p>Detailed metrics breakdown…</p>',
});`;
            }
            return '// Select a tab first';
        }

        function buildReactCode() {
            const cfg = getCurrentOpticalConfig();
            if (activeTab === 'surface') {
                return `import {
  liquidGlassPillRef,
  liquidGlassCircleRef,
  liquidGlassCardRef,
} from '@kennejunior/liquidglass';

const shared = ${formatJsObject(cfg)};

export function GlassShowcase() {
  return (
    <div className="glass-row">
      <div ref={liquidGlassPillRef(shared)} className="my-glass-card">
        Pill Surface
      </div>
      <div ref={liquidGlassCircleRef(shared)} className="my-glass-card--circle">
        Dome Lens
      </div>
      <div ref={liquidGlassCardRef(shared)} className="my-glass-card--square">
        Card Surface
      </div>
    </div>
  );
}`;
            }

            if (activeTab === 'slider' || activeTab === 'knob' || activeTab === 'button') {
                const refMap = {
                    slider: 'liquidGlassSliderRef',
                    knob: 'liquidGlassKnobRef',
                    button: 'liquidGlassButtonRef',
                };
                const fn = refMap[activeTab];
                return `import { ${fn} } from '@kennejunior/liquidglass';

export function GlassControl() {
  return (
    <div
      ref={${fn}(${formatJsObject(cfg)})}
    />
  );
}`;
            }

            const hookMap = {
                switch: 'useLiquidGlassSwitch',
                segmented: 'useLiquidGlassSegmented',
                dock: 'useLiquidGlassDock',
                menu: 'useLiquidGlassMenu',
                input: 'useLiquidGlassInput',
            };
            if (hookMap[activeTab]) {
                const hookName = hookMap[activeTab];
                return `import * as React from 'react';
import { createLiquidGlassHooks } from '@kennejunior/liquidglass';

const { ${hookName} } = createLiquidGlassHooks(React);

export function GlassWidget() {
  const { ref } = ${hookName}(${formatJsObject(cfg)});
  return <div ref={ref} />;
}`;
            }

            if (activeTab === 'toast') {
                return `import { useEffect, useRef } from 'react';
import { LiquidGlass } from '@kennejunior/liquidglass';

export function GlassNotifications() {
  const hostRef = useRef<HTMLDivElement>(null);
  const toastRef = useRef<ReturnType<typeof LiquidGlass.createToast> | null>(null);

  useEffect(() => {
    if (!hostRef.current) return;
    toastRef.current = LiquidGlass.createToast(hostRef.current, ${formatJsObject(cfg)});
    return () => toastRef.current?.destroy();
  }, []);

  return (
    <>
      <div ref={hostRef} />
      <button
        type="button"
        onClick={() => toastRef.current?.show(${formatJsObject(toastCopyOpts)})}
      >
        Show Glass Toast
      </button>
    </>
  );
}`;
            }

            if (activeTab === 'modal') {
                return `import { useEffect, useRef } from 'react';
import { LiquidGlass } from '@kennejunior/liquidglass';

export function GlassModalTrigger() {
  const modalRef = useRef<ReturnType<typeof LiquidGlass.createModal> | null>(null);

  useEffect(() => {
    modalRef.current = LiquidGlass.createModal(document.body, ${formatJsObject(cfg)});
    return () => modalRef.current?.destroy();
  }, []);

  return (
    <button type="button" onClick={() => modalRef.current?.open()}>
      Open Glass Modal
    </button>
  );
}`;
            }

            if (activeTab === 'os') {
                return `import { liquidGlassCardRef, liquidGlassMetaballsRef } from '@kennejunior/liquidglass';

export function GlassOsCanvas() {
  return (
    <section
      ref={liquidGlassCardRef({
        refractiveIndex: 1.78,
        glassThickness: 105,
        bezelWidth: 26,
        cornerSmoothing: 2.8,
      })}
      className="os-glass-card"
    >
      <div ref={liquidGlassMetaballsRef(${formatJsObject(cfg)})} />
    </section>
  );
}`;
            }

            if (activeTab === 'stocks') {
                return `import { liquidGlassCardRef } from '@kennejunior/liquidglass';

export function StockChartCard() {
  return (
    <section
      ref={liquidGlassCardRef(${formatJsObject(cfg)})}
      className="stocks-chart-card"
    >
      {/* Interactive 7-day SVG price chart */}
    </section>
  );
}`;
            }

            if (activeTab === 'controlcenter') {
                const tc = ccState.solidRest ? `'${ccState.thumbColor}'` : 'undefined';
                return `import * as React from 'react';
import { createLiquidGlassHooks } from '@kennejunior/liquidglass';

const {
  useLiquidGlassSlider,
  useLiquidGlassSegmented,
  useLiquidGlassKnob,
  useLiquidGlassSplitAction,
  useLiquidGlassSlideConfirm,
} = createLiquidGlassHooks(React);

export function ControlCenterWidgets() {
  const brightness = useLiquidGlassSlider({ value: ${Math.round(ccState.brightness)}, thumbColor: ${tc} });
  const output = useLiquidGlassSegmented({
    value: '${ccState.output}',
    thumbColor: ${tc},
    items: [
      { id: 'Speakers', label: 'Speakers' },
      { id: 'AirPods', label: 'AirPods' },
      { id: 'HDMI', label: 'HDMI' },
    ],
  });
  const bass = useLiquidGlassKnob({ value: ${Math.round(ccState.bass)}, min: -12, max: 12, unit: 'dB', thumbColor: ${tc} });
  const share = useLiquidGlassSplitAction({ label: 'AirDrop Profile', mergedLabel: 'Sharing' });
  const lock = useLiquidGlassSlideConfirm({ label: 'Slide to lock display', thumbColor: '${ccState.thumbColor}' });

  return (
    <>
      <div ref={brightness.ref} />
      <div ref={output.ref} />
      <div ref={bass.ref} />
      <div ref={share.ref} />
      <div ref={lock.ref} />
    </>
  );
}`;
            }

            if (activeTab === 'actions') {
                return `import * as React from 'react';
import { createLiquidGlassHooks } from '@kennejunior/liquidglass';

const { useLiquidGlassSplitAction, useLiquidGlassSlideConfirm } = createLiquidGlassHooks(React);

export function GlassActionControls() {
  const split = useLiquidGlassSplitAction(${formatJsObject(splitActionOpts)});
  const slide = useLiquidGlassSlideConfirm(${formatJsObject(slideConfirmOpts)});

  return (
    <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
      <div ref={split.ref} />
      <div ref={slide.ref} />
    </div>
  );
}`;
            }

            if (activeTab === 'menus') {
                return `import { useEffect, useRef } from 'react';
import { LiquidGlass } from '@kennejunior/liquidglass';

export function GlassMenuSuite() {
  const selectRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sel = selectRef.current
      ? LiquidGlass.createSelectMenu(selectRef.current, {
          value: '${menuSuiteOpts.selectValue}',
          accentColor: '${menuSuiteOpts.accentColor}',
          options: [
            { value: 'crown', label: 'Crown Glass' },
            { value: 'sapphire', label: 'Sapphire Crystal' },
            { value: 'diamond', label: 'Optical Diamond' },
          ],
        })
      : null;
    const dd = dropdownRef.current
      ? LiquidGlass.createDropdownMenu(dropdownRef.current, {
          triggerLabel: 'Layer Actions',
          align: '${menuSuiteOpts.align}',
          items: [{ id: 'dup', label: 'Duplicate Lens', shortcut: '⌘D' }],
        })
      : null;
    const pop = popoverRef.current
      ? LiquidGlass.createPopoverMenu(popoverRef.current, {
          triggerLabel: 'Optics Info',
          title: 'Snell Optical Lens',
          description: 'Real-time 2D Snell refraction with curved bezel optics.',
          placement: '${menuSuiteOpts.placement}',
        })
      : null;
    return () => {
      sel?.destroy();
      dd?.destroy();
      pop?.destroy();
    };
  }, []);

  return (
    <div style={{ display: 'flex', gap: 24 }}>
      <div ref={selectRef} />
      <div ref={dropdownRef} />
      <div ref={popoverRef} />
    </div>
  );
}`;
            }

            if (activeTab === 'expandable') {
                return `import { liquidGlassExpandableCardRef } from '@kennejunior/liquidglass';

export function MetricsAccordion() {
  return (
    <div
      ref={liquidGlassExpandableCardRef({
        title: 'Optical Engine Diagnostics',
        subtitle: 'Snell displacement cache & GPU compositor metrics',
        badge: 'Live',
        summary: '0.84 ms',
        expanded: ${expandableOpts.expanded},
        duration: ${expandableOpts.duration},
        closeOnEscape: ${expandableOpts.closeOnEscape},
        borderRadius: ${expandableOpts.borderRadius},
        accentColor: '${expandableOpts.accentColor}',
        blur: ${expandableOpts.blur},
        tintOpacity: ${expandableOpts.tintOpacity},
        maxTilt: ${expandableOpts.maxTilt},
        glassThickness: ${expandableOpts.glassThickness},
        bezelWidth: ${expandableOpts.bezelWidth},
        specularAlpha: ${expandableOpts.specularAlpha},
        content: '<p>Detailed metrics breakdown…</p>',
      })}
    />
  );
}`;
            }

            return '// React snippet unavailable for this tab';
        }

        function buildWebComponentsCode() {
            if (activeTab === 'surface') {
                const blur = getVar('--lg-blur');
                const sat = getVar('--lg-saturation');
                const bright = getVar('--lg-brightness');
                const grain = getVar('--lg-grain') || '0';
                const n = getVar('--lg-refractive-index');
                const t = getVar('--lg-glass-thickness');
                const b = getVar('--lg-bezel-width');
                const s = getVar('--lg-refraction-scale');
                const spec = getVar('--lg-specular-alpha');
                const ab = getVar('--lg-aberration');
                const smooth = getVar('--lg-corner-smoothing');
                const domeAttr = geometryLensEnabled
                    ? `\n  dome-curvature="${document.documentElement.style.getPropertyValue('--lg-dome-curvature').trim()}"`
                    : '';
                const attrs = `  refractive-index="${n}"
  glass-thickness="${t}"
  bezel-width="${b}"
  refraction-scale="${s}"
  specular-alpha="${spec}"
  aberration="${ab}"
  corner-smoothing="${smooth}"
  blur="${blur}"
  saturation="${sat}"
  brightness="${bright}"
  grain="${grain}"${domeAttr}`;

                return `<script type="module">
  import { defineLiquidGlassElements } from '@kennejunior/liquidglass';
  defineLiquidGlassElements();
<\/script>

<liquid-glass-pill
${attrs}
>
  Pill Surface
</liquid-glass-pill>

<liquid-glass-circle
${attrs}
>
  Dome Lens
</liquid-glass-circle>

<liquid-glass-card
${attrs}
>
  Card Surface
</liquid-glass-card>`;
            }

            if (activeTab === 'button') {
                return `<script type="module">
  import { defineLiquidGlassElements } from '@kennejunior/liquidglass';
  defineLiquidGlassElements();
<\/script>

<liquid-glass-button
  label=${JSON.stringify(buttonOpts.label)}
  variant="${buttonOpts.variant}"
  size="${buttonOpts.size}"
  accent-color="${buttonOpts.accentColor}"
  pill="${buttonOpts.pill}"
  loading="${buttonOpts.loading}"
  disabled="${buttonOpts.disabled}"
  refractive-index="${buttonOpts.refractiveIndex}"
  aberration="${buttonOpts.aberration}"
></liquid-glass-button>`;
            }

            if (activeTab === 'os') {
                return `<script type="module">
  import { enableAutoHydration } from '@kennejunior/liquidglass';
  enableAutoHydration();
<\/script>

<div
  data-lg
  data-lg-shape="card"
  data-lg-refractive-index="1.78"
  data-lg-glass-thickness="105"
  data-lg-bezel-width="26"
  data-lg-corner-smoothing="2.8"
>
  <liquid-glass-metaballs
    width="${osMetaOpts.width}"
    height="${osMetaOpts.height}"
    smooth-k="${osMetaOpts.smoothK}"
    motion-mode="${osMetaOpts.motionMode}"
    cohesion="${osMetaOpts.cohesion}"
    refractive-index="${osMetaOpts.refractiveIndex}"
    refraction-scale="${osMetaOpts.refractionScale}"
    specular-alpha="${osMetaOpts.specularAlpha}"
    aberration="${osMetaOpts.aberration}"
  ></liquid-glass-metaballs>
</div>`;
            }

            if (activeTab === 'stocks') {
                return `<script type="module">
  import { defineLiquidGlassElements } from '@kennejunior/liquidglass';
  defineLiquidGlassElements();
<\/script>

<liquid-glass-card
  refractive-index="${stocksState.refractiveIndex}"
  glass-thickness="88"
  bezel-width="22"
  refraction-scale="${stocksState.refractionScale}"
  specular-alpha="0.62"
  corner-smoothing="2.6"
>
  <!-- 7-day stock price chart SVG inside Liquid Glass card -->
</liquid-glass-card>`;
            }

            const cfg = getCurrentOpticalConfig();
            const mountMap = {
                slider: ['createSlider', 'lg-slider'],
                switch: ['createSwitch', 'lg-switch'],
                segmented: ['createSegmented', 'lg-segmented'],
                dock: ['createDock', 'lg-dock'],
                menu: ['createMenu', 'lg-menu'],
                actions: ['createSplitAction', 'lg-split-action'],
                menus: ['createSelectMenu', 'lg-select-menu'],
                input: ['createInput', 'lg-input'],
                knob: ['createKnob', 'lg-knob'],
                toast: ['createToast', 'lg-toast'],
                modal: ['createModal', 'lg-modal'],
            };
            const [factoryName, tagName] = mountMap[activeTab] || ['createSlider', 'lg-widget'];
            return `<!-- Wrap any imperative widget in a standard Custom Element -->
<${tagName}></${tagName}>

<script type="module">
  import { LiquidGlass } from '@kennejunior/liquidglass';

  class LiquidGlassWidgetElement extends HTMLElement {
    connectedCallback() {
      this._instance = LiquidGlass.${factoryName}(this, ${formatJsObject(cfg)});
    }
    disconnectedCallback() {
      this._instance?.destroy();
    }
  }

  if (!customElements.get('${tagName}')) {
    customElements.define('${tagName}', LiquidGlassWidgetElement);
  }
<\/script>`;
        }

        function buildCssCode() {
            const cfg = getCurrentOpticalConfig();
            const n = cfg.refractiveIndex ?? getVar('--lg-refractive-index');
            const t = cfg.glassThickness ?? getVar('--lg-glass-thickness');
            const b = cfg.bezelWidth ?? getVar('--lg-bezel-width');
            const s = cfg.refractionScale ?? getVar('--lg-refraction-scale');
            const spec = cfg.specularAlpha ?? getVar('--lg-specular-alpha');
            const ab = cfg.aberration ?? getVar('--lg-aberration') ?? 0.5;
            const blur = getVar('--lg-blur');
            const sat = getVar('--lg-saturation');
            const bright = getVar('--lg-brightness');
            const grain = getVar('--lg-grain') || '0';
            const smooth = getVar('--lg-corner-smoothing');
            const accent = cfg.accentColor || '#818CF8';
            const radius = activeTab === 'modal'
                ? `${modalOpts.borderRadius}px`
                : activeTab === 'menu'
                    ? `${menuOpts.menuRadius}px`
                    : '24px';

            return `:root {
  /* Liquid Glass — ${activeTab.toUpperCase()} Optical Profile */
  --lg-refractive-index: ${n};
  --lg-glass-thickness:  ${t};
  --lg-bezel-width:      ${b};
  --lg-refraction-scale: ${s};
  --lg-specular-alpha:   ${spec};
  --lg-aberration:       ${ab};
  --lg-blur:             ${blur};
  --lg-saturation:       ${sat};
  --lg-brightness:       ${bright};
  --lg-grain:            ${grain};
  --lg-corner-smoothing: ${smooth};
  --lg-accent-color:     ${accent};
  --lg-surface-radius:   ${radius};
}

.my-liquid-glass {
  border-radius: var(--lg-surface-radius);
  backdrop-filter: blur(calc(var(--lg-blur) * 1px))
                   saturate(var(--lg-saturation))
                   brightness(var(--lg-brightness));
  -webkit-backdrop-filter: blur(calc(var(--lg-blur) * 1px))
                           saturate(var(--lg-saturation))
                           brightness(var(--lg-brightness));
  border: 1px solid rgba(255, 255, 255, 0.18);
  box-shadow:
    0 20px 50px rgba(0, 0, 0, 0.36),
    inset 0 1px 0 rgba(255, 255, 255, calc(0.28 * var(--lg-specular-alpha)));
}`;
        }

        function buildTailwindCode() {
            const cfg = getCurrentOpticalConfig();
            return getTailwindRecipeCode({
                refractiveIndex: cfg.refractiveIndex ?? getVar('--lg-refractive-index'),
                blur: getVar('--lg-blur'),
                saturation: getVar('--lg-saturation'),
                specularAlpha: cfg.specularAlpha ?? getVar('--lg-specular-alpha'),
                aberration: cfg.aberration ?? getVar('--lg-aberration') ?? 0.45,
                caustics: getComputedStyle(document.documentElement).getPropertyValue('--lg-caustics').trim() || '0.65',
                accentColor: cfg.accentColor || '#818CF8',
            });
        }

        function buildCode(format = activeExportFormat) {
            if (format === 'react') return buildReactCode();
            if (format === 'webcomponents') return buildWebComponentsCode();
            if (format === 'css') return buildCssCode();
            if (format === 'tailwind') return buildTailwindCode();
            return buildJsCode();
        }

        function renderCodeExport(format = activeExportFormat) {
            activeExportFormat = CODE_EXPORT_META[format] ? format : 'js';
            const meta = CODE_EXPORT_META[activeExportFormat];

            document.querySelectorAll('#code-format-tabs .code-tab-btn').forEach((btn) => {
                const isActive = btn.dataset.format === activeExportFormat;
                btn.classList.toggle('active', isActive);
                btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
            });

            setTailwindRecipeBarVisible(activeExportFormat === 'tailwind');

            const subtitleEl = document.getElementById('code-subtitle');
            if (subtitleEl) subtitleEl.textContent = meta.subtitle;

            const copyBtn = document.getElementById('copy-code');
            if (copyBtn) copyBtn.textContent = meta.copyLabel;

            const codeEl = document.getElementById('code-text');
            if (codeEl) codeEl.textContent = buildCode(activeExportFormat);
        }

        document.getElementById('code-format-tabs')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.code-tab-btn[data-format]');
            if (!btn) return;
            renderCodeExport(btn.dataset.format);
        });

        document.getElementById('code-format-tabs')?.addEventListener('keydown', (e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            const btns = Array.from(document.querySelectorAll('#code-format-tabs .code-tab-btn'));
            if (!btns.length) return;
            const cur = btns.findIndex((b) => b.dataset.format === activeExportFormat);
            const next = e.key === 'ArrowRight'
                ? (cur + 1) % btns.length
                : (cur - 1 + btns.length) % btns.length;
            e.preventDefault();
            btns[next].focus();
            renderCodeExport(btns[next].dataset.format);
        });

        let codeBoxGlassInitialized = false;

        document.getElementById('btn-code').addEventListener('click', () => {
            renderCodeExport(activeExportFormat);
            document.getElementById('code-output').classList.add('show');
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
        document.getElementById('close-code').addEventListener('click', () => {
            document.getElementById('code-output').classList.remove('show');
        });
        document.getElementById('copy-code').addEventListener('click', () => {
            const text = document.getElementById('code-text').textContent || '';
            navigator.clipboard.writeText(text)
                .then(() => showToast(`Copied ${activeExportFormat.toUpperCase()}!`));
        });
        document.getElementById('code-output').addEventListener('click', function (e) {
            if (e.target === this) this.classList.remove('show');
        });
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                document.getElementById('code-output')?.classList.remove('show');
            }
        });

        // ═══════════════════════════════════════════════════════════════
        // LIVE FPS MONITOR
        // ═══════════════════════════════════════════════════════════════

        function startFpsMonitor() {
            const badge = document.getElementById('fps-badge');
            const valEl = document.getElementById('fps-value');
            if (!badge || !valEl) return;

            let frames = 0;
            let lastSample = performance.now();

            const tick = (now) => {
                frames++;
                const elapsed = now - lastSample;
                if (elapsed >= 500) {
                    const fps = Math.round((frames * 1000) / elapsed);
                    valEl.textContent = String(fps);
                    badge.classList.toggle('warn', fps >= 30 && fps < 50);
                    badge.classList.toggle('low', fps < 30);
                    frames = 0;
                    lastSample = now;
                }
                requestAnimationFrame(tick);
            };

            document.addEventListener('visibilitychange', () => {
                if (!document.hidden) {
                    frames = 0;
                    lastSample = performance.now();
                }
            });

            requestAnimationFrame(tick);
        }

        const stageCanvas = document.getElementById('canvas');

        // ═══════════════════════════════════════════════════════════════
        // LIVE CSS BLUR vs SNELL OPTICAL SPLIT COMPARISON SLIDER
        // ═══════════════════════════════════════════════════════════════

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

        // ═══════════════════════════════════════════════════════════════
        // HELP TOOLTIPS (VIEWPORT-SAFE FLOATING POPOVER)
        // ═══════════════════════════════════════════════════════════════
        function initHelpTooltips() {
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

                let left = rect.left - popRect.width - 10;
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
            if (rmToggle) {
                const on = snap.reducedMotionOverride === true;
                rmToggle.classList.toggle('on', on);
                rmToggle.setAttribute('aria-checked', String(on));
            }
            if (rmHint) {
                const osReduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                rmHint.textContent = snap.reducedMotionOverride === true
                    ? 'Simulator active (instant snap)'
                    : `OS preference: ${osReduce ? 'reduce' : 'standard'}`;
            }
            if (btnA11y) {
                const hasOverride =
                    snap.reducedMotionOverride === true ||
                    LiquidGlass.getForceFallbackPreview() ||
                    document.body.classList.contains('show-focus-rings') ||
                    document.body.dataset.a11yTuned === 'true';
                btnA11y.classList.toggle('has-override', hasOverride);
            }
            const engineChip = document.getElementById('a11y-engine-chip');
            const fallbackToggle = document.getElementById('a11y-fallback-preview-toggle');
            const fallbackHint = document.getElementById('a11y-fallback-hint');
            const previewOn = LiquidGlass.getForceFallbackPreview();
            const detected = LiquidGlass.getBackdropEngine();
            if (engineChip) {
                const labels = {
                    'chromium-svg': 'Chromium SVG',
                    'webkit-safari': 'Safari Lens',
                    'gecko-firefox': 'Firefox Lens',
                    'css-basic': 'CSS Lens',
                };
                engineChip.textContent = previewOn ? 'Fallback Preview' : (labels[detected] || 'Glass');
                engineChip.classList.toggle('is-fallback', previewOn || detected !== 'chromium-svg');
            }
            if (fallbackToggle) {
                fallbackToggle.classList.toggle('on', previewOn);
                fallbackToggle.setAttribute('aria-checked', String(previewOn));
            }
            if (fallbackHint) {
                fallbackHint.textContent = previewOn
                    ? 'Active: magnified lens-rim refraction fallback'
                    : 'Compare optical lens-rim bending fallback';
            }
        }

        function initPerformanceAndA11yTools() {
            let saved = 'auto';
            try {
                saved = normalizePerformanceMode(localStorage.getItem(PERF_MODE_STORAGE_KEY));
            } catch {
                saved = 'auto';
            }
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
            const focusToggle = document.getElementById('a11y-focus-ring-toggle');

            const setPopoverOpen = (open) => {
                if (!popover || !btnA11y) return;
                popover.classList.toggle('open', open);
                btnA11y.classList.toggle('is-open', open);
                btnA11y.setAttribute('aria-expanded', String(open));
                if (open) {
                    updateA11yContrastReadout();
                }
            };

            btnA11y?.addEventListener('click', (e) => {
                e.stopPropagation();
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

            const toggleReducedMotion = () => {
                const next = LiquidGlass.getReducedMotionOverride() === true ? null : true;
                LiquidGlass.setReducedMotionOverride(next);
                log(`reducedMotion override → ${next === true ? 'on' : 'os-default'}`, 'commit');
            };
            rmToggle?.addEventListener('click', toggleReducedMotion);
            rmToggle?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleReducedMotion();
                }
            });

            const toggleFocusRings = () => {
                const on = document.body.classList.toggle('show-focus-rings');
                focusToggle?.classList.toggle('on', on);
                focusToggle?.setAttribute('aria-checked', String(on));
                syncPerformanceUI(LiquidGlass.getPerformanceSnapshot());
                log(`focus rings → ${on ? 'visible' : 'default'}`, 'commit');
            };
            focusToggle?.addEventListener('click', toggleFocusRings);
            focusToggle?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleFocusRings();
                }
            });

            const fallbackToggle = document.getElementById('a11y-fallback-preview-toggle');
            const toggleFallbackPreview = () => {
                const next = !LiquidGlass.getForceFallbackPreview();
                LiquidGlass.setForceFallbackPreview(next);
                syncPerformanceUI(LiquidGlass.getPerformanceSnapshot());
                showToast({
                    tone: 'success',
                    title: next ? 'Fallback Preview Active' : 'Native Engine Restored',
                    badge: next ? 'Lens-Rim' : 'SVG Optics',
                    detail: next
                        ? 'Previewing the Firefox/Safari magnified lens-rim refraction fallback.'
                        : 'Restored native Chromium SVG displacement refraction.',
                    duration: 3400,
                });
                log(`fallback preview → ${next ? 'lens-rim' : 'native'}`, 'commit');
            };
            fallbackToggle?.addEventListener('click', toggleFallbackPreview);
            fallbackToggle?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleFallbackPreview();
                }
            });

            a11yAuditController = createA11yAuditController({
                getStageBackdropMode: () => toCoreBackdropMode(stageBackdropMode),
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

        // ═══════════════════════════════════════════════════════════════
        // EXPANDABLE GLASS CARD SHOWCASE
        // ═══════════════════════════════════════════════════════════════

        function initExpandableShowcase() {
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

        const BG_MOTION_STORAGE_KEY = 'lg_bg_motion_v1';

        function initBackgroundMotionTools() {
            const btnBarToggle = document.getElementById('btn-bg-play-toggle');
            const barIcon = document.getElementById('bg-play-icon');
            const barLabel = document.getElementById('bg-play-label');
            const btnOpen = document.getElementById('btn-bg-motion');
            const popover = document.getElementById('bg-motion-popover');
            const btnClose = document.getElementById('btn-bg-motion-close');
            const playToggle = document.getElementById('bg-motion-play-toggle');
            const statusHint = document.getElementById('bg-motion-status-hint');
            const styleChips = document.querySelectorAll('.bg-motion-chip[data-bg-style]');
            const dirChips = document.querySelectorAll('.bg-motion-chip[data-bg-dir]');
            const speedSlider = document.getElementById('bg-motion-speed');
            const speedVal = document.getElementById('bg-motion-speed-val');
            const intensitySlider = document.getElementById('bg-motion-intensity');
            const intensityVal = document.getElementById('bg-motion-intensity-val');
            const idleToggle = document.getElementById('bg-motion-idle-toggle');
            const btnReset = document.getElementById('btn-bg-motion-reset');

            let bgMotionState = { ...DEFAULT_BG_MOTION };
            try {
                const raw = localStorage.getItem(BG_MOTION_STORAGE_KEY);
                if (raw) {
                    bgMotionState = normalizeBgMotion(JSON.parse(raw));
                }
            } catch {
                bgMotionState = { ...DEFAULT_BG_MOTION };
            }

            const applyBgMotion = (next, { persist = true, silent = false } = {}) => {
                bgMotionState = normalizeBgMotion(next);
                const vars = computeBgMotionCssVars(bgMotionState);
                Object.entries(vars).forEach(([prop, value]) => {
                    document.documentElement.style.setProperty(prop, value);
                });
                document.body.classList.toggle('bg-paused', bgMotionState.paused);
                document.body.classList.toggle('bg-auto-idle', bgMotionState.autoPauseIdle);

                if (btnBarToggle) {
                    btnBarToggle.classList.toggle('is-paused', bgMotionState.paused);
                    btnBarToggle.setAttribute('aria-pressed', String(bgMotionState.paused));
                }
                if (barIcon) barIcon.textContent = bgMotionState.paused ? '▶' : '❚❚';
                if (barLabel) barLabel.textContent = bgMotionState.paused ? 'Resume' : 'Pause';

                if (playToggle) {
                    playToggle.classList.toggle('on', !bgMotionState.paused);
                    playToggle.setAttribute('aria-checked', String(!bgMotionState.paused));
                }
                if (statusHint) {
                    statusHint.textContent = bgMotionState.paused
                        ? 'Paused'
                        : bgMotionState.autoPauseIdle
                            ? 'Auto-pauses when idle'
                            : 'Playing smoothly';
                }

                styleChips.forEach((chip) => {
                    const active = chip.dataset.bgStyle === bgMotionState.style;
                    chip.classList.toggle('active', active);
                    chip.setAttribute('aria-pressed', String(active));
                });
                dirChips.forEach((chip) => {
                    const active = chip.dataset.bgDir === bgMotionState.direction;
                    chip.classList.toggle('active', active);
                    chip.setAttribute('aria-pressed', String(active));
                });

                if (speedSlider) speedSlider.value = String(bgMotionState.speed);
                if (speedVal) speedVal.textContent = `${bgMotionState.speed.toFixed(1)}×`;
                if (intensitySlider) intensitySlider.value = String(bgMotionState.intensity);
                if (intensityVal) intensityVal.textContent = `${Math.round(bgMotionState.intensity * 100)}%`;

                if (idleToggle) {
                    idleToggle.classList.toggle('on', bgMotionState.autoPauseIdle);
                    idleToggle.setAttribute('aria-checked', String(bgMotionState.autoPauseIdle));
                }

                if (persist) {
                    try {
                        localStorage.setItem(BG_MOTION_STORAGE_KEY, JSON.stringify(bgMotionState));
                    } catch {
                        // ignore storage failures in private mode
                    }
                }
                if (!silent) {
                    log(
                        `backdrop motion → ${bgMotionState.paused ? 'paused' : bgMotionState.style} ${bgMotionState.speed.toFixed(1)}× ${bgMotionState.direction}`,
                        'commit'
                    );
                }
            };

            const setPopoverOpen = (open) => {
                if (!popover || !btnOpen) return;
                if (open) {
                    const a11yPopover = document.getElementById('a11y-popover');
                    const btnA11y = document.getElementById('btn-a11y');
                    if (a11yPopover?.classList.contains('open')) {
                        a11yPopover.classList.remove('open');
                        btnA11y?.classList.remove('is-open');
                        btnA11y?.setAttribute('aria-expanded', 'false');
                    }
                }
                popover.classList.toggle('open', open);
                btnOpen.classList.toggle('is-open', open);
                btnOpen.setAttribute('aria-expanded', String(open));
            };

            const togglePaused = () => {
                applyBgMotion({ ...bgMotionState, paused: !bgMotionState.paused });
            };

            const toggleIdlePause = () => {
                applyBgMotion({ ...bgMotionState, autoPauseIdle: !bgMotionState.autoPauseIdle });
            };

            btnBarToggle?.addEventListener('click', togglePaused);
            playToggle?.addEventListener('click', togglePaused);
            playToggle?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    togglePaused();
                }
            });

            idleToggle?.addEventListener('click', toggleIdlePause);
            idleToggle?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleIdlePause();
                }
            });

            styleChips.forEach((chip) => {
                chip.addEventListener('click', () => {
                    applyBgMotion({ ...bgMotionState, style: chip.dataset.bgStyle });
                });
            });

            dirChips.forEach((chip) => {
                chip.addEventListener('click', () => {
                    applyBgMotion({ ...bgMotionState, direction: chip.dataset.bgDir });
                });
            });

            speedSlider?.addEventListener('input', () => {
                applyBgMotion(
                    { ...bgMotionState, speed: parseFloat(speedSlider.value) },
                    { silent: true }
                );
            });
            speedSlider?.addEventListener('change', () => {
                applyBgMotion({ ...bgMotionState, speed: parseFloat(speedSlider.value) });
            });

            intensitySlider?.addEventListener('input', () => {
                applyBgMotion(
                    { ...bgMotionState, intensity: parseFloat(intensitySlider.value) },
                    { silent: true }
                );
            });
            intensitySlider?.addEventListener('change', () => {
                applyBgMotion({ ...bgMotionState, intensity: parseFloat(intensitySlider.value) });
            });

            btnReset?.addEventListener('click', () => {
                applyBgMotion({ ...DEFAULT_BG_MOTION });
            });

            btnOpen?.addEventListener('click', (e) => {
                e.stopPropagation();
                setPopoverOpen(!popover?.classList.contains('open'));
            });
            btnClose?.addEventListener('click', () => setPopoverOpen(false));
            document.addEventListener('click', (e) => {
                if (
                    popover?.classList.contains('open') &&
                    !e.target.closest?.('#bg-motion-popover') &&
                    !e.target.closest?.('#btn-bg-motion')
                ) {
                    setPopoverOpen(false);
                }
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && popover?.classList.contains('open')) {
                    setPopoverOpen(false);
                    btnOpen?.focus();
                }
            });

            applyBgMotion(bgMotionState, { persist: false, silent: true });
        }

        document.addEventListener('DOMContentLoaded', () => {
            initCollapsiblePanelSections();
            initHelpTooltips();
            initPerformanceAndA11yTools();
            initBackgroundMotionTools();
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
            initSlider();
            initSwitch();
            initSegmented();
            initDock();
            initMenu();
            initMenusShowcase();
            initInput();
            initKnob();
            initButton();
            initActionsShowcase();
            initToast();
            initModal();
            initTailwindRecipeBar(() => renderCodeExport('tailwind'));
            presetShareController.hydrateFromCurrentUrl();
            startFpsMonitor();
            log('Playground ready', 'live');
        });
