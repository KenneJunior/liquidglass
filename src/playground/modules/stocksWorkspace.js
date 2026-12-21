// Stock Cards & Dynamic 7-Day Price Chart Workspace (lazy-loaded on first visit to Stocks tab)
import {
    LiquidGlass,
    cloneStockAssets,
    computeStockStats7D,
    computeSmoothSplinePath,
    computeStockChartScene,
    findNearestChartIndex,
    stepSimulatedMarketTick,
} from '../../index.ts';

let _ctx = null;
const getActiveTab = () => _ctx?.getActiveTab?.() ?? 'surface';
const getOrbEnabled = () => _ctx?.getOrbEnabled?.() ?? true;
const getStageBackdropMode = () => _ctx?.getStageBackdropMode?.() ?? 'dark';
const bindPanelRange = (...args) => _ctx?.bindPanelRange?.(...args);
const log = (...args) => _ctx?.log?.(...args);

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
        enableOrb: getOrbEnabled(),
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
        if (getActiveTab() === 'stocks') {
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
    const reduced = LiquidGlass.isReducedMotionActive();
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
        if (getActiveTab() === 'stocks') {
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
            if (getActiveTab() === 'stocks' && chartCard) {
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

        if (getActiveTab() === 'stocks') {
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

    const isLight = getStageBackdropMode() === 'light';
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
            if (getActiveTab() === 'stocks') {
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

function initStocksWorkspaceInternal() {
    if (!stocksState.initialized) {
        stocksState.initialized = true;
        bindStocksWorkspaceEvents();
    }
    syncStocksUI();
    requestAnimationFrame(() => hydrateStocksGlassCards());
}

export { stocksState, getStocksCardGlassOptions, renderStocksChart };
export function initStocksWorkspace(ctx) {
    _ctx = ctx;
    initStocksWorkspaceInternal();
}
export function refreshStocksTheme() {
    if (stocksState.initialized) renderStocksChart();
}
