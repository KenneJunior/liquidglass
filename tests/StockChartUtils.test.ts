import test from "node:test";
import assert from "node:assert/strict";
import {
  cloneStockAssets,
  computeStockStats7D,
  computeSmoothSplinePath,
  computeStockChartScene,
  findNearestChartIndex,
  stepSimulatedMarketTick,
  type StockCardAsset,
} from "../src/core/StockChartUtils.ts";

const SAMPLE_STOCKS: StockCardAsset[] = [
  {
    symbol: "NVDA",
    name: "NVIDIA Corp",
    sector: "Semis",
    exchange: "NASDAQ",
    accent: "#34D399",
    series7d: [
      { dayLabel: "Dec 12", isoDate: "2026-12-12", open: 100, high: 104, low: 98, close: 102, volume: 1000000 },
      { dayLabel: "Dec 13", isoDate: "2026-12-13", open: 102, high: 105, low: 101, close: 104, volume: 1200000 },
      { dayLabel: "Dec 14", isoDate: "2026-12-14", open: 104, high: 106, low: 102, close: 103, volume: 900000 },
      { dayLabel: "Dec 15", isoDate: "2026-12-15", open: 103, high: 108, low: 102, close: 107, volume: 1500000 },
      { dayLabel: "Dec 16", isoDate: "2026-12-16", open: 107, high: 109, low: 105, close: 108, volume: 1100000 },
      { dayLabel: "Dec 17", isoDate: "2026-12-17", open: 108, high: 111, low: 106, close: 110, volume: 1400000 },
      { dayLabel: "Dec 18", isoDate: "2026-12-18", open: 110, high: 114, low: 109, close: 112, volume: 1800000 },
    ],
  },
  {
    symbol: "TSLA",
    name: "Tesla, Inc.",
    sector: "Mobility",
    exchange: "NASDAQ",
    accent: "#FBBF24",
    series7d: [
      { dayLabel: "Dec 12", isoDate: "2026-12-12", open: 200, high: 202, low: 196, close: 198, volume: 2000000 },
      { dayLabel: "Dec 13", isoDate: "2026-12-13", open: 198, high: 199, low: 192, close: 194, volume: 2100000 },
      { dayLabel: "Dec 14", isoDate: "2026-12-14", open: 194, high: 196, low: 190, close: 192, volume: 1950000 },
      { dayLabel: "Dec 15", isoDate: "2026-12-15", open: 192, high: 195, low: 189, close: 191, volume: 2200000 },
      { dayLabel: "Dec 16", isoDate: "2026-12-16", open: 191, high: 193, low: 187, close: 188, volume: 2300000 },
      { dayLabel: "Dec 17", isoDate: "2026-12-17", open: 188, high: 192, low: 186, close: 190, volume: 2050000 },
      { dayLabel: "Dec 18", isoDate: "2026-12-18", open: 190, high: 191, low: 185, close: 186, volume: 2400000 },
    ],
  },
];

test("computeStockStats7D calculates exact 7-day open/close delta, high/low, volume, and volatility", () => {
  const stats = computeStockStats7D(SAMPLE_STOCKS[0].series7d);
  assert.equal(stats.open7d, 100);
  assert.equal(stats.currentPrice, 112);
  assert.equal(stats.deltaAbs, 12);
  assert.equal(Number(stats.deltaPct.toFixed(2)), 12);
  assert.equal(stats.high7d, 114);
  assert.equal(stats.low7d, 98);
  assert.equal(stats.totalVolume, 8900000);
  assert.equal(stats.isGain, true);
  assert.ok(stats.volatilityPct > 0);

  const lossStats = computeStockStats7D(SAMPLE_STOCKS[1].series7d);
  assert.equal(lossStats.deltaAbs, -14);
  assert.equal(Number(lossStats.deltaPct.toFixed(2)), -7);
  assert.equal(lossStats.isGain, false);

  const emptyStats = computeStockStats7D([]);
  assert.equal(emptyStats.currentPrice, 0);
  assert.equal(emptyStats.totalVolume, 0);
});

test("computeSmoothSplinePath emits cubic Bezier curves when smooth=true and straight L segments when false", () => {
  const pts = [
    { x: 0, y: 100 },
    { x: 50, y: 60 },
    { x: 100, y: 80 },
    { x: 150, y: 40 },
  ];
  const curved = computeSmoothSplinePath(pts, true);
  assert.ok(curved.startsWith("M 0.00 100.00"));
  assert.ok(curved.includes(" C "));

  const linear = computeSmoothSplinePath(pts, false);
  assert.ok(!linear.includes(" C "));
  assert.ok(linear.includes(" L 50.00 60.00"));
});

test("computeStockChartScene supports single-stock area, OHLC candles, and normalized multi-stock compare", () => {
  const bounds = { width: 840, height: 280, padTop: 20, padRight: 64, padBottom: 34, padLeft: 18 };

  const areaScene = computeStockChartScene([SAMPLE_STOCKS[0]], bounds, { mode: "area", smooth: true });
  assert.equal(areaScene.series.length, 1);
  assert.equal(areaScene.series[0].points.length, 7);
  assert.ok(areaScene.series[0].areaPath.endsWith("Z"));
  assert.equal(areaScene.gridTicks.length, 5);

  const candleScene = computeStockChartScene([SAMPLE_STOCKS[0]], bounds, { mode: "candle" });
  assert.equal(candleScene.mode, "candle");
  // Highest price must map to smallest Y pixel coordinate
  for (const pt of candleScene.series[0].points) {
    assert.ok(pt.highY <= pt.openY);
    assert.ok(pt.highY <= pt.closeY);
    assert.ok(pt.lowY >= pt.openY);
    assert.ok(pt.lowY >= pt.closeY);
  }

  const compareScene = computeStockChartScene(SAMPLE_STOCKS, bounds, { mode: "compare", smooth: true });
  assert.equal(compareScene.series.length, 2);
  assert.ok(compareScene.gridTicks.some((t) => t.label.endsWith("%")));
  // NVDA (+12%) should finish higher (smaller Y) than TSLA (-7%)
  assert.ok(compareScene.series[0].points[6].y < compareScene.series[1].points[6].y);
});

test("findNearestChartIndex and stepSimulatedMarketTick handle scrubbing and immutable live updates", () => {
  const pts = [{ x: 20 }, { x: 140 }, { x: 260 }, { x: 380 }];
  assert.equal(findNearestChartIndex(132, pts), 1);
  assert.equal(findNearestChartIndex(-50, pts), 0);
  assert.equal(findNearestChartIndex(999, pts), 3);
  assert.equal(findNearestChartIndex(50, []), -1);

  const cloned = cloneStockAssets(SAMPLE_STOCKS);
  const ticked = stepSimulatedMarketTick(cloned[0], 0.01, () => 0.9);
  assert.notEqual(ticked, cloned[0]);
  assert.ok(ticked.series7d[6].close > cloned[0].series7d[6].close);
  assert.ok(ticked.series7d[6].volume > cloned[0].series7d[6].volume);
  assert.ok(ticked.series7d[6].high >= ticked.series7d[6].close);
});
