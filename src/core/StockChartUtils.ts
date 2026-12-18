/**
 * StockChartUtils — Pure geometric, scaling, statistical, and simulation
 * utilities for 7-day stock card sparklines and interactive multi-series charts.
 */

export interface StockPricePoint {
  dayLabel: string;
  isoDate: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface StockCardAsset {
  symbol: string;
  name: string;
  sector: string;
  exchange: string;
  accent: string;
  series7d: StockPricePoint[];
}

export interface StockStats7D {
  currentPrice: number;
  open7d: number;
  deltaAbs: number;
  deltaPct: number;
  high7d: number;
  low7d: number;
  avgPrice: number;
  totalVolume: number;
  avgVolume: number;
  volatilityPct: number;
  isGain: boolean;
}

export interface ChartBounds {
  width: number;
  height: number;
  padTop: number;
  padRight: number;
  padBottom: number;
  padLeft: number;
}

export interface ChartCoordinatePoint {
  index: number;
  x: number;
  y: number;
  openY: number;
  highY: number;
  lowY: number;
  closeY: number;
  value: number;
  pctReturn: number;
  volHeight: number;
  point: StockPricePoint;
}

export interface ChartGridTick {
  value: number;
  y: number;
  label: string;
}

export interface StockChartSeriesLayout {
  symbol: string;
  name: string;
  accent: string;
  isGain: boolean;
  stats: StockStats7D;
  points: ChartCoordinatePoint[];
  linePath: string;
  areaPath: string;
}

export interface StockChartScene {
  mode: "area" | "candle" | "compare";
  minVal: number;
  maxVal: number;
  baselineY: number;
  gridTicks: ChartGridTick[];
  series: StockChartSeriesLayout[];
}

export function cloneStockAssets(assets: readonly StockCardAsset[]): StockCardAsset[] {
  return assets.map((asset) => ({
    ...asset,
    series7d: asset.series7d.map((pt) => ({ ...pt })),
  }));
}

/**
 * Compute 7-day summary performance metrics from an ordered daily series.
 */
export function computeStockStats7D(series: readonly StockPricePoint[]): StockStats7D {
  if (!series.length) {
    return {
      currentPrice: 0,
      open7d: 0,
      deltaAbs: 0,
      deltaPct: 0,
      high7d: 0,
      low7d: 0,
      avgPrice: 0,
      totalVolume: 0,
      avgVolume: 0,
      volatilityPct: 0,
      isGain: true,
    };
  }

  const first = series[0];
  const last = series[series.length - 1];
  const open7d = first.open;
  const currentPrice = last.close;
  const deltaAbs = currentPrice - open7d;
  const deltaPct = open7d > 0 ? (deltaAbs / open7d) * 100 : 0;

  let high7d = -Infinity;
  let low7d = Infinity;
  let sumClose = 0;
  let totalVolume = 0;
  const dailyReturns: number[] = [];

  for (let i = 0; i < series.length; i++) {
    const pt = series[i];
    if (pt.high > high7d) high7d = pt.high;
    if (pt.low < low7d) low7d = pt.low;
    sumClose += pt.close;
    totalVolume += pt.volume;
    if (i > 0 && series[i - 1].close > 0) {
      dailyReturns.push(((pt.close - series[i - 1].close) / series[i - 1].close) * 100);
    }
  }

  let volatilityPct = 0;
  if (dailyReturns.length > 0) {
    const meanRet =
      dailyReturns.reduce((acc, r) => acc + r, 0) / dailyReturns.length;
    const variance =
      dailyReturns.reduce((acc, r) => acc + (r - meanRet) ** 2, 0) /
      dailyReturns.length;
    volatilityPct = Math.sqrt(variance);
  }

  return {
    currentPrice,
    open7d,
    deltaAbs,
    deltaPct,
    high7d,
    low7d,
    avgPrice: sumClose / series.length,
    totalVolume,
    avgVolume: totalVolume / series.length,
    volatilityPct,
    isGain: deltaAbs >= 0,
  };
}

/**
 * Convert an array of 2D coordinates into either a smooth cubic Bezier
 * Catmull-Rom spline path or crisp polygonal segments.
 */
export function computeSmoothSplinePath(
  coords: ReadonlyArray<{ x: number; y: number }>,
  smooth = true,
  tension = 0.22
): string {
  if (!coords.length) return "";
  if (coords.length === 1) {
    return `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  }
  if (!smooth || coords.length === 2) {
    return coords
      .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
      .join(" ");
  }

  let d = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(coords.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(
      2
    )}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/**
 * Compute full 7-day interactive SVG layout for 1 or multiple selected stock cards.
 * - `area`: single/primary stock price curve + gradient area + volume height
 * - `candle`: OHLC candlesticks bounded accurately by daily high & low
 * - `compare`: percentage return normalized against each stock's Day-1 open price
 */
export function computeStockChartScene(
  selectedAssets: readonly StockCardAsset[],
  bounds: ChartBounds,
  options: {
    mode?: "area" | "candle" | "compare";
    smooth?: boolean;
    gridCount?: number;
  } = {}
): StockChartScene {
  const mode = options.mode ?? "area";
  const smooth = options.smooth ?? true;
  const gridCount = Math.max(2, Math.round(options.gridCount ?? 5));

  const plotW = Math.max(20, bounds.width - bounds.padLeft - bounds.padRight);
  const plotH = Math.max(20, bounds.height - bounds.padTop - bounds.padBottom);
  const baseBottomY = bounds.padTop + plotH;

  if (!selectedAssets.length) {
    return {
      mode,
      minVal: 0,
      maxVal: 100,
      baselineY: baseBottomY,
      gridTicks: [],
      series: [],
    };
  }

  const activeList =
    mode === "compare" ? selectedAssets : [selectedAssets[0]];

  let rawMin = Infinity;
  let rawMax = -Infinity;
  let maxVol = 1;

  for (const asset of activeList) {
    const baseOpen = asset.series7d[0]?.open || 1;
    for (const pt of asset.series7d) {
      if (pt.volume > maxVol) maxVol = pt.volume;
      if (mode === "compare") {
        const ret = ((pt.close - baseOpen) / baseOpen) * 100;
        if (ret < rawMin) rawMin = ret;
        if (ret > rawMax) rawMax = ret;
      } else if (mode === "candle") {
        if (pt.low < rawMin) rawMin = pt.low;
        if (pt.high > rawMax) rawMax = pt.high;
      } else {
        if (pt.close < rawMin) rawMin = pt.close;
        if (pt.close > rawMax) rawMax = pt.close;
      }
    }
  }

  if (mode === "compare") {
    rawMin = Math.min(rawMin, 0);
    rawMax = Math.max(rawMax, 0);
  }

  if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
    rawMin = 0;
    rawMax = 100;
  }

  const span = Math.max(mode === "compare" ? 1.5 : rawMax * 0.02 || 1, rawMax - rawMin);
  const pad = span * 0.14;
  const minVal = mode === "compare" ? rawMin - pad : Math.max(0, rawMin - pad);
  const maxVal = rawMax + pad;
  const valSpan = Math.max(1e-5, maxVal - minVal);

  const mapY = (v: number): number =>
    bounds.padTop + (1 - (v - minVal) / valSpan) * plotH;

  const gridTicks: ChartGridTick[] = [];
  for (let i = 0; i < gridCount; i++) {
    const t = i / (gridCount - 1);
    const val = minVal + t * (maxVal - minVal);
    gridTicks.push({
      value: val,
      y: mapY(val),
      label:
        mode === "compare"
          ? `${val >= 0 ? "+" : ""}${val.toFixed(1)}%`
          : `$${val >= 100 ? val.toFixed(0) : val.toFixed(2)}`,
    });
  }

  const baselineVal =
    mode === "compare" ? 0 : activeList[0].series7d[0]?.open ?? minVal;
  const baselineY = Math.max(
    bounds.padTop,
    Math.min(baseBottomY, mapY(baselineVal))
  );

  const series: StockChartSeriesLayout[] = activeList.map((asset) => {
    const stats = computeStockStats7D(asset.series7d);
    const count = asset.series7d.length;
    const baseOpen = asset.series7d[0]?.open || 1;
    const xInset = mode === "candle" && count > 1 ? plotW / (count * 2.4) : 0;
    const usableW = Math.max(10, plotW - xInset * 2);

    const coords: ChartCoordinatePoint[] = asset.series7d.map((pt, idx) => {
      const x =
        count > 1
          ? bounds.padLeft + xInset + (idx / (count - 1)) * usableW
          : bounds.padLeft + plotW / 2;
      const pctReturn = ((pt.close - baseOpen) / baseOpen) * 100;
      const plottedValue = mode === "compare" ? pctReturn : pt.close;
      const y = mapY(plottedValue);

      return {
        index: idx,
        x,
        y,
        openY: mapY(pt.open),
        highY: mapY(pt.high),
        lowY: mapY(pt.low),
        closeY: mapY(pt.close),
        value: plottedValue,
        pctReturn,
        volHeight: Math.max(2, (pt.volume / maxVol) * (plotH * 0.22)),
        point: pt,
      };
    });

    const linePath = computeSmoothSplinePath(coords, smooth);
    const areaPath =
      coords.length >= 2
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(
            2
          )} ${baseBottomY.toFixed(2)} L ${coords[0].x.toFixed(
            2
          )} ${baseBottomY.toFixed(2)} Z`
        : "";

    return {
      symbol: asset.symbol,
      name: asset.name,
      accent: asset.accent,
      isGain: stats.isGain,
      stats,
      points: coords,
      linePath,
      areaPath,
    };
  });

  return {
    mode,
    minVal,
    maxVal,
    baselineY,
    gridTicks,
    series,
  };
}

/**
 * Find the nearest day index (0..count-1) for pointer crosshair scrubbing.
 */
export function findNearestChartIndex(
  localX: number,
  points: ReadonlyArray<{ x: number }>
): number {
  if (!points.length) return -1;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < points.length; i++) {
    const dist = Math.abs(localX - points[i].x);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Advance the latest day's close/high/low/volume for realistic dynamic ticks.
 */
export function stepSimulatedMarketTick(
  asset: StockCardAsset,
  volatility = 0.0045,
  randomFn: () => number = Math.random
): StockCardAsset {
  if (!asset.series7d.length) return asset;
  const lastIdx = asset.series7d.length - 1;
  const last = asset.series7d[lastIdx];
  const signedStep = (randomFn() - 0.485) * 2 * Math.max(0.0005, volatility);
  const nextClose = Math.max(
    1,
    Number((last.close * (1 + signedStep)).toFixed(2))
  );
  const nextHigh = Math.max(last.high, nextClose);
  const nextLow = Math.min(last.low, nextClose);
  const volBoost = Math.round(80_000 + randomFn() * 360_000);

  const nextSeries = asset.series7d.map((pt, i) =>
    i === lastIdx
      ? {
          ...pt,
          close: nextClose,
          high: Number(nextHigh.toFixed(2)),
          low: Number(nextLow.toFixed(2)),
          volume: pt.volume + volBoost,
        }
      : pt
  );

  return {
    ...asset,
    series7d: nextSeries,
  };
}
