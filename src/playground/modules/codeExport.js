// Code Export Generator — JS / React / Web Components / CSS / Tailwind / Props / Sandbox (lazy-loaded)
import {
    LiquidGlass,
    computeStockChartScene,
} from '../../index.ts';
import {
    getExportFileMeta,
    countCodeLines,
    buildEnhancedCssTokens,
} from '../exportHelpers.ts';

let _ctx = null;
let listenersBound = false;
const getVar = (k) => _ctx.getVar(k);
const hexToRgbArr = (h) => _ctx.hexToRgbArr(h);
const resolvePresetDefinition = (k) => _ctx.resolvePresetDefinition(k);

const showToast = (...args) => _ctx.showToast(...args);
const log = (...args) => _ctx.log(...args);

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
    props: {
        subtitle: 'Interactive live prop reference — adjust any optical, backdrop, or physics value directly.',
        copyLabel: 'Copy JSON',
    },
    sandbox: {
        subtitle: 'Edit live JSON config and preview glass refraction, frost, and prism rim side by side.',
        copyLabel: 'Copy JSON',
    },
};

let activeExportFormat = 'js';

function getSurfaceSharedOptions() {
    const { alphaMaskEnabled, buttonOpts, dockOpts, elasticityEnabled, expandableOpts, geometryLensEnabled, glowPulseEnabled, glowPulseOpts, hoverGlowEnabled, inputOpts, knobOpts, menuOpts, menuSuiteOpts, modalOpts, orbEnabled, presetSelect, rippleEnabled, rippleOpts, segmentedOpts, shatterEnabled, shatterOpts, slideConfirmOpts, sliderOpts, splitActionOpts, switchOpts, tiltEnabled, toastCopyOpts, toastOpts, activeTab, getStocksState, getStocksCardGlassOptions, getCcState, getTailwindRecipeCode, setTailwindRecipeBarVisible, ensurePropSandbox } = _ctx.getState();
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
    const { alphaMaskEnabled, buttonOpts, dockOpts, elasticityEnabled, expandableOpts, geometryLensEnabled, glowPulseEnabled, glowPulseOpts, hoverGlowEnabled, inputOpts, knobOpts, menuOpts, menuSuiteOpts, modalOpts, orbEnabled, presetSelect, rippleEnabled, rippleOpts, segmentedOpts, shatterEnabled, shatterOpts, slideConfirmOpts, sliderOpts, splitActionOpts, switchOpts, tiltEnabled, toastCopyOpts, toastOpts, activeTab, getStocksState, getStocksCardGlassOptions, getCcState, getTailwindRecipeCode, setTailwindRecipeBarVisible, ensurePropSandbox } = _ctx.getState();
    if (activeTab === 'surface') return getSurfaceSharedOptions();
    if (activeTab === 'slider') return { ...sliderOpts, min: Math.min(sliderOpts.min, sliderOpts.max), max: Math.max(sliderOpts.min, sliderOpts.max) };
    if (activeTab === 'switch') {
        const rgb = hexToRgbArr(document.getElementById('sw-colorOn').value);
        return { ...switchOpts, colorOn: [...rgb, 0.5] };
    }
    if (activeTab === 'segmented') return { ...segmentedOpts };
    if (activeTab === 'dock') {
        const navState = _ctx.getState().isNavPillModeActive?.() ? _ctx.getState().getNavPillExportState?.() : null;
        return navState ? { ...navState } : { ...dockOpts };
    }
    if (activeTab === 'menu') return { ...menuOpts };
    if (activeTab === 'input') return { ...inputOpts };
    if (activeTab === 'knob') return { ...knobOpts };
    if (activeTab === 'button') return { ...buttonOpts };
    if (activeTab === 'actions') return { ...splitActionOpts, slideThreshold: slideConfirmOpts.threshold };
    if (activeTab === 'menus') return { ...menuSuiteOpts };
    if (activeTab === 'toast') return { ...toastOpts };
    if (activeTab === 'modal') return { ...modalOpts };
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
    const { alphaMaskEnabled, buttonOpts, dockOpts, elasticityEnabled, expandableOpts, geometryLensEnabled, glowPulseEnabled, glowPulseOpts, hoverGlowEnabled, inputOpts, knobOpts, menuOpts, menuSuiteOpts, modalOpts, orbEnabled, presetSelect, rippleEnabled, rippleOpts, segmentedOpts, shatterEnabled, shatterOpts, slideConfirmOpts, sliderOpts, splitActionOpts, switchOpts, tiltEnabled, toastCopyOpts, toastOpts, activeTab, getStocksState, getStocksCardGlassOptions, getCcState, getTailwindRecipeCode, setTailwindRecipeBarVisible, ensurePropSandbox } = _ctx.getState();
    const stocksState = getStocksState();
    const ccState = getCcState();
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
        const state = _ctx.getState();
        const navState = state.isNavPillModeActive?.() ? state.getNavPillExportState?.() : null;
        if (navState) {
            const itemsFormatted = JSON.stringify(navState.items, null, 2)
                .replace(/"([a-zA-Z_$][a-zA-Z0-9_$]*)":/g, '$1:');
            return `import { LiquidGlass } from '@kennejunior/liquidglass';

LiquidGlass.createNavPill('#nav-pill', {
  items: ${itemsFormatted},
  activeId:            '${navState.activeId}',
  collapsedItemId:     '${navState.collapsedItemId}',
  labelMode:           '${navState.labelMode}',
  align:               '${navState.align}',
  collapseAlign:       '${navState.collapseAlign}',
  height:              ${navState.height},
  duration:            ${navState.duration},
  springStiffness:     ${navState.springStiffness},
  springDamping:       ${navState.springDamping},
  elasticity:          ${navState.elasticity},
  autoCollapse:        ${navState.autoCollapse},
  scrollDownThreshold: ${navState.scrollDownThreshold},
  scrollUpThreshold:   ${navState.scrollUpThreshold},
  topRevealOffset:     ${navState.topRevealOffset},
  accentColor:         '${navState.accentColor}',
  tintOpacity:         ${navState.tintOpacity},
  refractionScale:     ${navState.refractionScale},
  specularAlpha:       ${navState.specularAlpha},
  backdrop: {
    blur:       ${navState.backdrop.blur},
    saturation: ${navState.backdrop.saturation},
    brightness: ${navState.backdrop.brightness},
  },
  onSelect: (id, item) => console.log('navPill:', id, item.label),
  onStateChange: (collapsed, reason) => console.log(collapsed ? 'collapsed' : 'expanded', reason),
});`;
        }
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
    const { alphaMaskEnabled, buttonOpts, dockOpts, elasticityEnabled, expandableOpts, geometryLensEnabled, glowPulseEnabled, glowPulseOpts, hoverGlowEnabled, inputOpts, knobOpts, menuOpts, menuSuiteOpts, modalOpts, orbEnabled, presetSelect, rippleEnabled, rippleOpts, segmentedOpts, shatterEnabled, shatterOpts, slideConfirmOpts, sliderOpts, splitActionOpts, switchOpts, tiltEnabled, toastCopyOpts, toastOpts, activeTab, getStocksState, getStocksCardGlassOptions, getCcState, getTailwindRecipeCode, setTailwindRecipeBarVisible, ensurePropSandbox } = _ctx.getState();
    const stocksState = getStocksState();
    const ccState = getCcState();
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

    if (activeTab === 'dock' && _ctx.getState().isNavPillModeActive?.() && _ctx.getState().getNavPillExportState?.()) {
        return `import { useEffect, useRef } from 'react';
import { LiquidGlass } from '@kennejunior/liquidglass';

export function GlassBottomNavPill() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hostRef.current) return;
    const pill = LiquidGlass.createNavPill(hostRef.current, ${formatJsObject(cfg)});
    return () => pill.destroy();
  }, []);

  return <div ref={hostRef} />;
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
    const { alphaMaskEnabled, buttonOpts, dockOpts, elasticityEnabled, expandableOpts, geometryLensEnabled, glowPulseEnabled, glowPulseOpts, hoverGlowEnabled, inputOpts, knobOpts, menuOpts, menuSuiteOpts, modalOpts, orbEnabled, presetSelect, rippleEnabled, rippleOpts, segmentedOpts, shatterEnabled, shatterOpts, slideConfirmOpts, sliderOpts, splitActionOpts, switchOpts, tiltEnabled, toastCopyOpts, toastOpts, activeTab, getStocksState, getStocksCardGlassOptions, getCcState, getTailwindRecipeCode, setTailwindRecipeBarVisible, ensurePropSandbox } = _ctx.getState();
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
        dock: _ctx.getState().isNavPillModeActive?.() && _ctx.getState().getNavPillExportState?.()
            ? ['createNavPill', 'lg-nav-pill']
            : ['createDock', 'lg-dock'],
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
    const { alphaMaskEnabled, buttonOpts, dockOpts, elasticityEnabled, expandableOpts, geometryLensEnabled, glowPulseEnabled, glowPulseOpts, hoverGlowEnabled, inputOpts, knobOpts, menuOpts, menuSuiteOpts, modalOpts, orbEnabled, presetSelect, rippleEnabled, rippleOpts, segmentedOpts, shatterEnabled, shatterOpts, slideConfirmOpts, sliderOpts, splitActionOpts, switchOpts, tiltEnabled, toastCopyOpts, toastOpts, activeTab, getStocksState, getStocksCardGlassOptions, getCcState, getTailwindRecipeCode, setTailwindRecipeBarVisible, ensurePropSandbox } = _ctx.getState();
    const cfg = getCurrentOpticalConfig();
    const radius = activeTab === 'modal'
        ? `${modalOpts.borderRadius}px`
        : activeTab === 'menu'
            ? `${menuOpts.menuRadius}px`
            : '24px';

    return buildEnhancedCssTokens({
        tabName: activeTab,
        refractiveIndex: cfg.refractiveIndex ?? getVar('--lg-refractive-index'),
        glassThickness: cfg.glassThickness ?? getVar('--lg-glass-thickness'),
        bezelWidth: cfg.bezelWidth ?? getVar('--lg-bezel-width'),
        refractionScale: cfg.refractionScale ?? getVar('--lg-refraction-scale'),
        specularAlpha: cfg.specularAlpha ?? getVar('--lg-specular-alpha'),
        aberration: cfg.aberration ?? getVar('--lg-aberration') ?? 0.5,
        blur: getVar('--lg-blur'),
        saturation: getVar('--lg-saturation'),
        brightness: getVar('--lg-brightness'),
        grain: getVar('--lg-grain') || '0',
        cornerSmoothing: getVar('--lg-corner-smoothing'),
        accentColor: cfg.accentColor || '#818CF8',
        radius,
    });
}

function buildTailwindCode() {
    const { alphaMaskEnabled, buttonOpts, dockOpts, elasticityEnabled, expandableOpts, geometryLensEnabled, glowPulseEnabled, glowPulseOpts, hoverGlowEnabled, inputOpts, knobOpts, menuOpts, menuSuiteOpts, modalOpts, orbEnabled, presetSelect, rippleEnabled, rippleOpts, segmentedOpts, shatterEnabled, shatterOpts, slideConfirmOpts, sliderOpts, splitActionOpts, switchOpts, tiltEnabled, toastCopyOpts, toastOpts, activeTab, getStocksState, getStocksCardGlassOptions, getCcState, getTailwindRecipeCode, setTailwindRecipeBarVisible, ensurePropSandbox } = _ctx.getState();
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

function getActivePresetDisplayLabel() {
    const { presetSelect } = _ctx.getState();
    const key = presetSelect?.value || 'default';
    if (key === 'custom') return 'Custom Tuning';
    const resolved = resolvePresetDefinition(key);
    return resolved?.label || 'Default Studio';
}

function renderCodeExport(format = activeExportFormat) {
    const { alphaMaskEnabled, buttonOpts, dockOpts, elasticityEnabled, expandableOpts, geometryLensEnabled, glowPulseEnabled, glowPulseOpts, hoverGlowEnabled, inputOpts, knobOpts, menuOpts, menuSuiteOpts, modalOpts, orbEnabled, presetSelect, rippleEnabled, rippleOpts, segmentedOpts, shatterEnabled, shatterOpts, slideConfirmOpts, sliderOpts, splitActionOpts, switchOpts, tiltEnabled, toastCopyOpts, toastOpts, activeTab, getStocksState, getStocksCardGlassOptions, getCcState, getTailwindRecipeCode, setTailwindRecipeBarVisible, ensurePropSandbox } = _ctx.getState();
    if (format === 'props' || format === 'sandbox') { ensurePropSandbox?.(); }
    activeExportFormat = CODE_EXPORT_META[format] ? format : 'js';
    const meta = CODE_EXPORT_META[activeExportFormat];
    const isProps = activeExportFormat === 'props';
    const isSandbox = activeExportFormat === 'sandbox';
    const isWideView = isProps || isSandbox;

    document.querySelectorAll('#code-format-tabs .code-tab-btn').forEach((btn) => {
        const isActive = btn.dataset.format === activeExportFormat;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    const codeBox = document.getElementById('code-box');
    codeBox?.classList.toggle('is-wide-view', isWideView);

    const propsView = document.getElementById('code-props-view');
    const sandboxView = document.getElementById('code-sandbox-view');
    if (propsView) propsView.hidden = !isProps;
    if (sandboxView) sandboxView.hidden = !isSandbox;

    const subtitleEl = document.getElementById('code-subtitle');
    if (subtitleEl) subtitleEl.textContent = meta.subtitle;

    if (isProps) {
        setTailwindRecipeBarVisible(false);
        _ctx.renderInteractivePropTable?.();
        return;
    }
    if (isSandbox) {
        setTailwindRecipeBarVisible(false);
        _ctx.syncSandboxFromStage?.();
        return;
    }

    const fileMeta = getExportFileMeta(activeExportFormat, activeTab);
    const code = buildCode(activeExportFormat);
    const lines = countCodeLines(code);

    setTailwindRecipeBarVisible(activeExportFormat === 'tailwind');

    const copyBtn = document.getElementById('copy-code');
    if (copyBtn) copyBtn.textContent = meta.copyLabel;

    const formatMetaEl = document.getElementById('code-meta-format');
    if (formatMetaEl) formatMetaEl.textContent = fileMeta.label;
    const linesMetaEl = document.getElementById('code-meta-lines');
    if (linesMetaEl) linesMetaEl.textContent = `${lines} ${lines === 1 ? 'line' : 'lines'}`;
    const presetMetaEl = document.getElementById('code-meta-preset');
    if (presetMetaEl) presetMetaEl.textContent = getActivePresetDisplayLabel();

    const codeEl = document.getElementById('code-text');
    if (codeEl) codeEl.textContent = code;
}

export function initCodeExportController(ctx) {
    _ctx = ctx;
    if (listenersBound) return;
    listenersBound = true;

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

    document.getElementById('copy-code')?.addEventListener('click', () => {
        const text = document.getElementById('code-text')?.textContent || '';
        navigator.clipboard.writeText(text)
            .then(() => showToast(`Copied ${activeExportFormat.toUpperCase()}!`));
    });

    document.getElementById('download-code')?.addEventListener('click', () => {
        const { activeTab } = _ctx.getState();
        const text = document.getElementById('code-text')?.textContent || '';
        const fileMeta = getExportFileMeta(activeExportFormat, activeTab);
        const blob = new Blob([text], { type: fileMeta.mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileMeta.filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast({
            tone: 'success',
            title: `Downloaded ${fileMeta.filename}`,
            badge: fileMeta.label,
            duration: 2400,
        });
        log(`export downloaded → ${fileMeta.filename}`, 'commit');
    });
}

export { renderCodeExport, getActiveExportFormat };
function getActiveExportFormat() {
    return activeExportFormat;
}
