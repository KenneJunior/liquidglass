import { MathUtils } from "./Mathutils.ts";

export type Point2D = { x: number; y: number };

export type ShatterMode = "scattered" | "crumble" | "explosive";

export interface VoronoiCell {
  index: number;
  seed: Point2D;
  /** Counter-clockwise convex polygon vertices in element-local px */
  vertices: Point2D[];
  /** Edge `i` connects `vertices[i]` -> `vertices[(i + 1) % n]`; true if interior fracture cut */
  edgeIsCut: boolean[];
  /** Shoelace area in px^2 */
  area: number;
  /** Exact polygon centroid in element-local px */
  centroid: Point2D;
  /** Normalized relative mass (1.0 = average shard area) */
  mass: number;
  /** Normalized distance of centroid from impact epicenter [0, 1+] */
  normalizedDist: number;
}

export interface CrackSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Normalized distance from impact [0, 1] used to stagger propagation */
  order: number;
  /** Visual prominence: primary radial stress crack vs secondary Voronoi fracture seam */
  kind: "primary" | "secondary" | "ring";
}

export interface MicroSplinter {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  angle: number;
  spin: number;
  tilt: number;
  tiltSpeed: number;
  life: number;
  maxLife: number;
  sparklePhase: number;
  tint: "white" | "cyan" | "violet";
}

export interface ShardMotionConfig {
  mode: ShatterMode;
  velocity: number;
  gravity: number;
  drag: number;
  spinMax: number;
  depth3d: number;
  crackDurationMs: number;
  fadeDelayMs: number;
  fadeDurationMs: number;
  totalDurationMs: number;
  viewportW: number;
  viewportH: number;
}

export interface ShardPhysicsState {
  cell: VoronoiCell;
  /** Current translation relative to resting origin */
  x: number;
  y: number;
  z: number;
  /** Linear velocity in px/s */
  vx: number;
  vy: number;
  vz: number;
  /** Post-crack launch velocity vector */
  launchVx: number;
  launchVy: number;
  launchVz: number;
  /** Micro-tremor offset during crack propagation phase */
  tremorX: number;
  tremorY: number;
  /** 3D Euler angles in degrees */
  rx: number;
  ry: number;
  rz: number;
  /** 3D angular velocity in deg/s */
  wx: number;
  wy: number;
  wz: number;
  /** Crumble resting tilt angles in degrees */
  restRx: number;
  restRy: number;
  restRz: number;
  restX: number;
  restY: number;
  /** Individual opacity fade start time in ms */
  fadeStartMs: number;
  /** Individual fade duration in ms */
  fadeDurationMs: number;
  /** Scale multiplier */
  scale: number;
  /** Computed opacity [0, 1] */
  opacity: number;
  /** Computed specular glint intensity [0, 1] from 3D surface normal */
  glint: number;
  /** Current subtle gravity scale influenced by shard mass */
  gravityScale: number;
  /** Subtle lateral flutter amplitude & frequency for thin tumbling shards */
  flutterAmp: number;
  flutterFreq: number;
  flutterPhase: number;
  launched: boolean;
}

interface ClipEdge {
  p: Point2D;
  isCut: boolean;
}

const EPS = 1e-5;

/**
 * Resolve a concrete shatter mode from explicit `mode` or legacy `scattered` boolean.
 */
export function resolveShatterMode(
  mode?: ShatterMode,
  scattered = true
): ShatterMode {
  if (mode === "scattered" || mode === "crumble" || mode === "explosive") {
    return mode;
  }
  return scattered ? "scattered" : "crumble";
}

/**
 * Build a convex polygon approximating a rounded rectangle, pill, or circle.
 * Returns counter-clockwise vertices in element-local px coordinates.
 */
export function buildShapeBoundaryPolygon(
  width: number,
  height: number,
  borderRadius = 0,
  segmentsPerCorner = 6
): Point2D[] {
  const w = Math.max(2, width);
  const h = Math.max(2, height);
  const r = MathUtils.clamp(borderRadius, 0, Math.min(w, h) * 0.5);

  if (r <= 1.5) {
    return [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ];
  }

  // Adaptive smoothness for circles and capsules
  const isCircular = Math.abs(r - Math.min(w, h) * 0.5) <= 2;
  const segs = isCircular ? Math.max(8, segmentsPerCorner + 2) : Math.max(3, segmentsPerCorner);
  const pts: Point2D[] = [];

  const corners: Array<{ cx: number; cy: number; start: number; end: number }> = [
    { cx: w - r, cy: r, start: -Math.PI * 0.5, end: 0 },
    { cx: w - r, cy: h - r, start: 0, end: Math.PI * 0.5 },
    { cx: r, cy: h - r, start: Math.PI * 0.5, end: Math.PI },
    { cx: r, cy: r, start: Math.PI, end: Math.PI * 1.5 },
  ];

  for (const corner of corners) {
    for (let i = 0; i <= segs; i++) {
      const ang = corner.start + ((corner.end - corner.start) * i) / segs;
      const x = corner.cx + Math.cos(ang) * r;
      const y = corner.cy + Math.sin(ang) * r;
      const prev = pts[pts.length - 1];
      if (!prev || Math.hypot(x - prev.x, y - prev.y) > 0.35) {
        pts.push({ x, y });
      }
    }
  }

  // Dedupe wrap-around point
  if (pts.length > 2) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) <= 0.35) {
      pts.pop();
    }
  }

  return ensureWinding(pts);
}

/**
 * Compute shoelace signed area (positive for screen-space clockwise winding).
 */
export function computeSignedArea(vertices: Point2D[]): number {
  const n = vertices.length;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

function ensureWinding(vertices: Point2D[]): Point2D[] {
  return computeSignedArea(vertices) < 0 ? [...vertices].reverse() : vertices;
}

/**
 * Exact polygon centroid and area using the shoelace formula.
 */
export function computePolygonMetrics(vertices: Point2D[]): {
  area: number;
  centroid: Point2D;
} {
  const n = vertices.length;
  if (n < 3) {
    const avg = vertices.reduce(
      (acc, v) => ({ x: acc.x + v.x / Math.max(1, n), y: acc.y + v.y / Math.max(1, n) }),
      { x: 0, y: 0 }
    );
    return { area: 0, centroid: avg };
  }

  let twiceArea = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    const cross = a.x * b.y - b.x * a.y;
    twiceArea += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }

  if (Math.abs(twiceArea) < EPS) {
    const avgX = vertices.reduce((s, v) => s + v.x, 0) / n;
    const avgY = vertices.reduce((s, v) => s + v.y, 0) / n;
    return { area: 0, centroid: { x: avgX, y: avgY } };
  }

  return {
    area: Math.abs(twiceArea) * 0.5,
    centroid: {
      x: cx / (3 * twiceArea),
      y: cy / (3 * twiceArea),
    },
  };
}

/**
 * Check if a point lies inside a convex polygon (with optional inward inset margin).
 */
export function pointInConvexPolygon(point: Point2D, poly: Point2D[]): boolean {
  const n = poly.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const cross = (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
    if (cross < -EPS) return false;
  }
  return true;
}

/**
 * Clamp a point safely inside the element bounding box.
 */
export function clampImpactPoint(point: Point2D, width: number, height: number): Point2D {
  const margin = Math.min(4, Math.min(width, height) * 0.08);
  return {
    x: MathUtils.clamp(point.x, margin, Math.max(margin, width - margin)),
    y: MathUtils.clamp(point.y, margin, Math.max(margin, height - margin)),
  };
}

/**
 * Generate organic radial stress-ring Voronoi seeds centered around the impact point.
 * Produces dense sharp dagger shards near impact and broader plates near outer edges.
 */
export function generateImpactSeeds(
  width: number,
  height: number,
  shardCount: number,
  impact: Point2D,
  boundary?: Point2D[],
  seedSalt = 0
): Point2D[] {
  const count = Math.max(3, Math.round(shardCount));
  const safeImpact = clampImpactPoint(impact, width, height);
  const hash =
    ((Math.round(width) * 73856093) ^
      (Math.round(height) * 19349663) ^
      (Math.round(safeImpact.x) * 83492791) ^
      (Math.round(safeImpact.y) * 2654435761) ^
      (seedSalt | 0)) |
    0;
  const rng = MathUtils._mkRng(hash === 0 ? 0x51f15e : hash);
  const poly = boundary ?? buildShapeBoundaryPolygon(width, height, 0);

  // Max distance from impact to any corner so rings cover the full silhouette
  const maxR = Math.max(
    Math.hypot(safeImpact.x, safeImpact.y),
    Math.hypot(width - safeImpact.x, safeImpact.y),
    Math.hypot(safeImpact.x, height - safeImpact.y),
    Math.hypot(width - safeImpact.x, height - safeImpact.y),
    Math.min(width, height) * 0.5
  );
  const minDim = Math.min(width, height);
  const seeds: Point2D[] = [];

  // Ring plan scales naturally with shard count
  const innerCount = Math.min(
    Math.max(3, Math.round(count * 0.34)),
    count - 1
  );
  const midCount = Math.min(
    Math.max(0, Math.round(count * 0.38)),
    Math.max(0, count - 1 - innerCount)
  );
  const outerCount = Math.max(0, count - 1 - innerCount - midCount);

  const pushIfValid = (cand: Point2D, minDist: number): boolean => {
    const cx = MathUtils.clamp(cand.x, 1.5, Math.max(1.5, width - 1.5));
    const cy = MathUtils.clamp(cand.y, 1.5, Math.max(1.5, height - 1.5));
    const p = { x: cx, y: cy };
    if (!pointInConvexPolygon(p, poly)) return false;
    const minDistSq = minDist * minDist;
    for (let i = 0; i < seeds.length; i++) {
      const dx = p.x - seeds[i].x;
      const dy = p.y - seeds[i].y;
      if (dx * dx + dy * dy < minDistSq) return false;
    }
    seeds.push(p);
    return true;
  };

  // Slight offset epicenter seed creates a crisp central impact wedge
  const epicAngle = rng() * Math.PI * 2;
  const epicOffset = minDim * 0.025;
  seeds.push({
    x: MathUtils.clamp(safeImpact.x + Math.cos(epicAngle) * epicOffset, 2, Math.max(2, width - 2)),
    y: MathUtils.clamp(safeImpact.y + Math.sin(epicAngle) * epicOffset, 2, Math.max(2, height - 2)),
  });

  const baseAngle = rng() * Math.PI * 2;

  const populateRing = (
    target: number,
    rMinFrac: number,
    rMaxFrac: number,
    minDistFrac: number,
    phaseOffset: number
  ) => {
    if (target <= 0) return;
    let added = 0;
    for (let i = 0; i < target; i++) {
      const nominalAngle = baseAngle + phaseOffset + (i / target) * Math.PI * 2;
      for (let attempt = 0; attempt < 8; attempt++) {
        const angleJitter = (rng() - 0.5) * ((Math.PI * 2) / Math.max(3, target)) * 0.62;
        const ang = nominalAngle + angleJitter;
        const r =
          maxR * (rMinFrac + (rMaxFrac - rMinFrac) * Math.pow(rng(), 0.9));
        const px = safeImpact.x + Math.cos(ang) * r;
        const py = safeImpact.y + Math.sin(ang) * r;
        if (pushIfValid({ x: px, y: py }, minDim * minDistFrac * (1 - attempt * 0.08))) {
          added++;
          break;
        }
      }
    }
    // Fill any clipped ring slots (e.g., corner impact points) uniformly inside the polygon
    let guard = 0;
    while (added < target && guard < target * 24) {
      guard++;
      const ang = rng() * Math.PI * 2;
      const r = maxR * (rMinFrac * 0.65 + (rMaxFrac - rMinFrac * 0.35) * Math.sqrt(rng()));
      const px = safeImpact.x + Math.cos(ang) * r;
      const py = safeImpact.y + Math.sin(ang) * r;
      if (pushIfValid({ x: px, y: py }, minDim * minDistFrac * 0.68)) {
        added++;
      }
    }
  };

  populateRing(innerCount, 0.14, 0.32, 0.085, 0.17);
  populateRing(midCount, 0.34, 0.64, 0.125, Math.PI / Math.max(3, innerCount));
  populateRing(outerCount, 0.62, 0.94, 0.16, 0.41);

  // Final deterministic fill if shard count is still short
  let fallbackGuard = 0;
  while (seeds.length < count && fallbackGuard < count * 40) {
    fallbackGuard++;
    const p = {
      x: 2 + rng() * Math.max(1, width - 4),
      y: 2 + rng() * Math.max(1, height - 4),
    };
    const relaxedMin = fallbackGuard > count * 20 ? minDim * 0.04 : minDim * 0.09;
    pushIfValid(p, relaxedMin);
  }

  return seeds;
}

/**
 * Sutherland-Hodgman clip of a polygon against half-plane:
 * dot(p - mid, normal) <= 0, where normal points toward the OTHER seed.
 * Tracks which output edges come from the interior Voronoi cut plane.
 */
function clipPolygonByBisector(
  poly: ClipEdge[],
  seedA: Point2D,
  seedB: Point2D
): ClipEdge[] {
  const n = poly.length;
  if (n < 3) return [];

  const nx = seedB.x - seedA.x;
  const ny = seedB.y - seedA.y;
  if (nx * nx + ny * ny < EPS) return poly;

  const mx = (seedA.x + seedB.x) * 0.5;
  const my = (seedA.y + seedB.y) * 0.5;
  const signedDist = (p: Point2D): number => (p.x - mx) * nx + (p.y - my) * ny;

  const out: ClipEdge[] = [];
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const da = signedDist(a.p);
    const db = signedDist(b.p);
    const aIn = da <= EPS;
    const bIn = db <= EPS;

    if (aIn && bIn) {
      out.push({ p: a.p, isCut: a.isCut });
    } else if (aIn && !bIn) {
      const t = da / (da - db);
      const inter: Point2D = {
        x: a.p.x + (b.p.x - a.p.x) * t,
        y: a.p.y + (b.p.y - a.p.y) * t,
      };
      out.push({ p: a.p, isCut: a.isCut });
      out.push({ p: inter, isCut: true });
    } else if (!aIn && bIn) {
      const t = da / (da - db);
      const inter: Point2D = {
        x: a.p.x + (b.p.x - a.p.x) * t,
        y: a.p.y + (b.p.y - a.p.y) * t,
      };
      out.push({ p: inter, isCut: a.isCut });
    }
  }

  const cleaned: ClipEdge[] = [];
  for (let i = 0; i < out.length; i++) {
    const curr = out[i];
    const prev = cleaned[cleaned.length - 1];
    if (prev && Math.hypot(curr.p.x - prev.p.x, curr.p.y - prev.p.y) < 0.25) {
      cleaned[cleaned.length - 1] = { p: prev.p, isCut: curr.isCut };
    } else {
      cleaned.push(curr);
    }
  }

  if (cleaned.length > 2) {
    const first = cleaned[0];
    const last = cleaned[cleaned.length - 1];
    if (Math.hypot(first.p.x - last.p.x, first.p.y - last.p.y) < 0.25) {
      cleaned.pop();
    }
  }

  return cleaned.length >= 3 ? cleaned : [];
}

/**
 * Compute exact, watertight, convex Voronoi cells clipped to the element's boundary polygon.
 * Zero gaps, zero overlaps, razor-sharp fracture edges.
 */
export function computeVoronoiCells(
  seeds: Point2D[],
  boundary: Point2D[],
  impact: Point2D,
  width: number,
  height: number
): VoronoiCell[] {
  const safeBoundary = ensureWinding(boundary);
  const initialEdges: ClipEdge[] = safeBoundary.map((p) => ({ p, isCut: false }));
  const maxDist = Math.max(1, Math.hypot(width, height));

  const rawCells: Array<{
    index: number;
    seed: Point2D;
    vertices: Point2D[];
    edgeIsCut: boolean[];
    area: number;
    centroid: Point2D;
  }> = [];

  for (let i = 0; i < seeds.length; i++) {
    let cell = initialEdges;
    const seedA = seeds[i];

    for (let j = 0; j < seeds.length; j++) {
      if (i === j) continue;
      cell = clipPolygonByBisector(cell, seedA, seeds[j]);
      if (cell.length < 3) break;
    }

    if (cell.length < 3) continue;
    const vertices = cell.map((c) => c.p);
    const edgeIsCut = cell.map((c) => c.isCut);
    const { area, centroid } = computePolygonMetrics(vertices);
    if (area < 4) continue;

    rawCells.push({
      index: rawCells.length,
      seed: seedA,
      vertices,
      edgeIsCut,
      area,
      centroid,
    });
  }

  const totalArea = rawCells.reduce((s, c) => s + c.area, 0) || 1;
  const avgArea = totalArea / Math.max(1, rawCells.length);

  return rawCells.map((c) => {
    const dist = Math.hypot(c.centroid.x - impact.x, c.centroid.y - impact.y);
    return {
      ...c,
      mass: MathUtils.clamp(Math.pow(c.area / avgArea, 0.72), 0.35, 2.2),
      normalizedDist: MathUtils.clamp(dist / (maxDist * 0.75), 0, 1.25),
    };
  });
}

/**
 * Format polygon vertices as a CSS `clip-path: polygon(...)` string.
 */
export function toClipPathPolygon(
  vertices: Point2D[],
  width: number,
  height: number
): string {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  return `polygon(${vertices
    .map(
      (v) =>
        `${((v.x / safeW) * 100).toFixed(3)}% ${((v.y / safeH) * 100).toFixed(3)}%`
    )
    .join(", ")})`;
}

/**
 * Format polygon vertices as an SVG `points` attribute.
 */
export function toSvgPoints(vertices: Point2D[]): string {
  return vertices
    .map((v) => `${v.x.toFixed(2)},${v.y.toFixed(2)}`)
    .join(" ");
}

/**
 * Extract deduplicated interior fracture edges + organic radial stress rays for the
 * crack-propagation beat immediately after click impact.
 */
export function buildCrackLines(
  cells: VoronoiCell[],
  impact: Point2D,
  width: number,
  height: number,
  seedSalt = 0
): CrackSegment[] {
  const maxR = Math.max(1, Math.hypot(width, height) * 0.75);
  const seen = new Set<string>();
  const segments: CrackSegment[] = [];

  const keyPt = (p: Point2D) => `${Math.round(p.x * 2)}:${Math.round(p.y * 2)}`;

  // 1. Exact interior Voronoi fracture seams
  for (const cell of cells) {
    const n = cell.vertices.length;
    for (let i = 0; i < n; i++) {
      if (!cell.edgeIsCut[i]) continue;
      const a = cell.vertices[i];
      const b = cell.vertices[(i + 1) % n];
      const ka = keyPt(a);
      const kb = keyPt(b);
      const edgeKey = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      if (seen.has(edgeKey)) continue;
      seen.add(edgeKey);

      const da = Math.hypot(a.x - impact.x, a.y - impact.y);
      const db = Math.hypot(b.x - impact.x, b.y - impact.y);
      // Orient every crack segment outward from impact so stroke-dashoffset races outward!
      const [p1, p2, dStart] = da <= db ? [a, b, da] : [b, a, db];
      const order = MathUtils.clamp(dStart / maxR, 0, 1);

      segments.push({
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        order,
        kind: dStart < maxR * 0.28 ? "primary" : "secondary",
      });
    }
  }

  // 2. Crisp short radial micro-fractures near the impact epicenter
  const rng = MathUtils._mkRng((seedSalt ^ 0x9e3779b9) | 0);
  const rayCount = 6;
  const baseAng = rng() * Math.PI * 2;
  const stressLen = Math.min(width, height) * 0.22;
  for (let i = 0; i < rayCount; i++) {
    const ang = baseAng + (i / rayCount) * Math.PI * 2 + (rng() - 0.5) * 0.42;
    const len = stressLen * (0.45 + rng() * 0.85);
    const midX = impact.x + Math.cos(ang + (rng() - 0.5) * 0.14) * len * 0.5;
    const midY = impact.y + Math.sin(ang + (rng() - 0.5) * 0.14) * len * 0.5;
    const endX = MathUtils.clamp(impact.x + Math.cos(ang) * len, 2, width - 2);
    const endY = MathUtils.clamp(impact.y + Math.sin(ang) * len, 2, height - 2);
    segments.push({
      x1: impact.x,
      y1: impact.y,
      x2: midX,
      y2: midY,
      order: 0,
      kind: "primary",
    });
    segments.push({
      x1: midX,
      y1: midY,
      x2: endX,
      y2: endY,
      order: 0.08,
      kind: "ring",
    });
  }

  return segments.sort((a, b) => a.order - b.order);
}

/**
 * Compute normalized directional specular glint [0, 1] from a shard's 3D tilt angles
 * against an overhead-left key light direction.
 */
export function computeGlintIntensity(rxDeg: number, ryDeg: number): number {
  const rx = (rxDeg * Math.PI) / 180;
  const ry = (ryDeg * Math.PI) / 180;

  // Approximate rotated face normal of a plane initially pointing along +Z
  const nx = Math.sin(ry) * Math.cos(rx);
  const ny = -Math.sin(rx);
  const nz = Math.cos(rx) * Math.cos(ry);

  // Normalized key light coming slightly from top-left toward viewer
  const lx = -0.36;
  const ly = -0.58;
  const lz = 0.73;

  // Half-vector with viewer at (0, 0, 1)
  const hx = lx;
  const hy = ly;
  const hz = lz + 1;
  const hLen = Math.hypot(hx, hy, hz) || 1;

  const ndh = Math.abs(nx * (hx / hLen) + ny * (hy / hLen) + nz * (hz / hLen));
  const rim = 1 - Math.abs(nz);
  return MathUtils.clamp(Math.pow(ndh, 5.5) * 0.92 + rim * 0.34, 0, 1);
}

/**
 * Initialize physically grounded shard motion state from exact Voronoi cells.
 */
export function initializeShardStates(
  cells: VoronoiCell[],
  impact: Point2D,
  config: ShardMotionConfig,
  seedSalt = 0
): ShardPhysicsState[] {
  const rng = MathUtils._mkRng((seedSalt ^ 0x85ebca6b) | 0);
  const isExplosive = config.mode === "explosive";
  const isCrumble = config.mode === "crumble";
  const velocityScale = isExplosive ? 1.38 : 1.0;

  return cells.map((cell) => {
    const dx = cell.centroid.x - impact.x;
    const dy = cell.centroid.y - impact.y;
    const dist = Math.hypot(dx, dy);
    const ux = dist > 1 ? dx / dist : Math.cos(rng() * Math.PI * 2);
    const uy = dist > 1 ? dy / dist : Math.sin(rng() * Math.PI * 2);

    // Slight organic angular deflection away from pure radial ray
    const baseAngle = Math.atan2(uy, ux) + (rng() - 0.5) * 0.38;
    const dirX = Math.cos(baseAngle);
    const dirY = Math.sin(baseAngle);

    // Lighter shards near epicenter explode fastest; outer slabs carry heavier inertia
    const massInv = 1 / Math.sqrt(MathUtils.clamp(cell.mass, 0.35, 2.2));
    const proximityBoost = MathUtils.clamp(1.22 - cell.normalizedDist * 0.55, 0.52, 1.25);
    const speedJitter = 0.72 + rng() * 0.58;
    const launchSpeed = config.velocity * velocityScale * massInv * proximityBoost * speedJitter;

    // Slight upward pop so clicks near the bottom still burst vividly before gravity wins
    const upwardPop = isExplosive ? -120 - rng() * 140 : -75 - rng() * 95;
    const launchVx = dirX * launchSpeed;
    const launchVy = dirY * launchSpeed + upwardPop * proximityBoost;
    const launchVz = (rng() - 0.25) * (isExplosive ? 240 : 140) * massInv;

    const spinBase = config.spinMax * (isExplosive ? 4.2 : 2.9) * massInv;
    const depth = MathUtils.clamp(config.depth3d, 0, 1.6);

    const wx = (rng() - 0.5) * 2 * spinBase * 0.85 * depth;
    const wy = (rng() - 0.5) * 2 * spinBase * 0.85 * depth;
    const wz = (dirX >= 0 ? 1 : -1) * (0.4 + rng() * 0.9) * spinBase * 0.7;

    // Crumble resting state: tight fractured mosaic catching tilted reflections
    const crumbleGap = 4 + rng() * 11;
    const restX = dirX * crumbleGap * (1.1 - cell.normalizedDist * 0.35);
    const restY = dirY * crumbleGap * 0.85 + 6 + rng() * 14;
    const restRx = (rng() - 0.5) * 28 * depth;
    const restRy = (rng() - 0.5) * 28 * depth;
    const restRz = (rng() - 0.5) * 18;

    // Micro-tremor along outward normal during the crack propagation tension beat
    const tremorMag = (0.7 + rng() * 1.4) * proximityBoost;

    // Stagger fade: tiny inner fragments dissolve slightly earlier; heavy slabs linger
    const stagger = isCrumble
      ? cell.normalizedDist * 160 + rng() * 90
      : (1 - MathUtils.clamp(cell.normalizedDist, 0, 1)) * 110 + (cell.mass > 1.2 ? 90 : 0) + rng() * 80;
    const fadeStartMs = config.crackDurationMs + config.fadeDelayMs + stagger;

    return {
      cell,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      launchVx,
      launchVy,
      launchVz,
      tremorX: ux * tremorMag,
      tremorY: uy * tremorMag,
      rx: 0,
      ry: 0,
      rz: 0,
      wx,
      wy,
      wz,
      restRx,
      restRy,
      restRz,
      restX,
      restY,
      fadeStartMs,
      fadeDurationMs: Math.max(180, config.fadeDurationMs * (0.85 + rng() * 0.35)),
      scale: 1,
      opacity: 1,
      glint: computeGlintIntensity(0, 0),
      gravityScale: 0.78 + MathUtils.clamp(cell.mass, 0.35, 2.2) * 0.28,
      flutterAmp: (8 + rng() * 18) * massInv,
      flutterFreq: 5.5 + rng() * 5.5,
      flutterPhase: rng() * Math.PI * 2,
      launched: false,
    };
  });
}

/**
 * Advance a single shard by `dt` seconds at elapsed time `elapsedMs`.
 */
export function stepShardPhysics(
  shard: ShardPhysicsState,
  elapsedMs: number,
  dtSec: number,
  config: ShardMotionConfig
): void {
  const dt = MathUtils.clamp(dtSec, 0, 0.032);
  const crackMs = Math.max(0, config.crackDurationMs);

  // Phase 0: Crisp stress-crack propagation tension beat
  if (elapsedMs < crackMs) {
    const p = crackMs > 0 ? elapsedMs / crackMs : 1;
    // Ease-out micro-separation + subtle surface jitter so the glass visibly fractures
    const ease = 1 - Math.pow(1 - p, 2);
    const micro = shard.cell.normalizedDist < 0.45 ? ease : ease * 0.45;
    shard.x = shard.tremorX * micro;
    shard.y = shard.tremorY * micro;
    shard.z = micro * 4 * config.depth3d;
    shard.rx = (shard.tremorY * 1.4) * micro * config.depth3d;
    shard.ry = (-shard.tremorX * 1.4) * micro * config.depth3d;
    shard.rz = (shard.restRz * 0.08) * micro;
    shard.glint = computeGlintIntensity(shard.rx, shard.ry) * (0.65 + 0.35 * ease);
    shard.opacity = 1;
    shard.scale = 1 + 0.008 * micro;
    return;
  }

  // Trigger instantaneous impulse on exact launch frame
  if (!shard.launched) {
    shard.launched = true;
    if (config.mode !== "crumble") {
      shard.vx = shard.launchVx;
      shard.vy = shard.launchVy;
      shard.vz = shard.launchVz;
    }
  }

  const flightSec = (elapsedMs - crackMs) / 1000;

  if (config.mode === "crumble") {
    // Damped mosaic fracture, pause catching light, then gentle cascading slide
    const settleP = 1 - Math.exp(-flightSec * 9.5);
    const cascadeStart = Math.max(0.18, config.fadeDelayMs * 0.00065);
    const cascadeSec = Math.max(0, flightSec - cascadeStart - shard.cell.normalizedDist * 0.08);
    const drop = 0.5 * config.gravity * 0.42 * cascadeSec * cascadeSec * shard.gravityScale;

    shard.x = shard.restX * settleP;
    shard.y = shard.restY * settleP + drop;
    shard.z = Math.min(28, cascadeSec * 22) * config.depth3d;
    shard.rx = shard.restRx * settleP + cascadeSec * shard.wx * 0.25;
    shard.ry = shard.restRy * settleP + cascadeSec * shard.wy * 0.25;
    shard.rz = shard.restRz * settleP + cascadeSec * shard.wz * 0.22;
    shard.scale = MathUtils.clamp(1 - cascadeSec * 0.14, 0.72, 1);
  } else {
    // Ballistic burst with exponential aerodynamic drag, flutter, and gravity
    const dragFactor = Math.exp(-Math.max(0, config.drag) * dt);
    shard.vx *= dragFactor;
    shard.vy *= dragFactor;
    shard.vz *= dragFactor;

    shard.vy += config.gravity * shard.gravityScale * dt;

    // Gentle lateral flutter as flat shards tumble through air
    const flutter = Math.sin(flightSec * shard.flutterFreq + shard.flutterPhase) * shard.flutterAmp;
    shard.x += (shard.vx + flutter * Math.min(1, flightSec * 3)) * dt;
    shard.y += shard.vy * dt;
    shard.z += shard.vz * dt;

    // Rotational drag keeps fast spins crisp without buzzing unrealistically
    const rotDrag = Math.exp(-Math.max(0.35, config.drag * 0.36) * dt);
    shard.wx *= rotDrag;
    shard.wy *= rotDrag;
    shard.wz *= rotDrag;

    shard.rx += shard.wx * dt;
    shard.ry += shard.wy * dt;
    shard.rz += shard.wz * dt;

    const travel = Math.hypot(shard.x, shard.y);
    const travelNorm = travel / Math.max(240, Math.hypot(config.viewportW, config.viewportH) * 0.55);
    shard.scale = MathUtils.clamp(1 - travelNorm * 0.22, 0.55, 1.03);
  }

  // Smooth specular glint shifting as the 3D shard face tumbles past the overhead key light
  shard.glint = computeGlintIntensity(shard.rx, shard.ry);

  // Deterministic ease-out dissolve
  if (elapsedMs >= shard.fadeStartMs) {
    const u = MathUtils.clamp(
      (elapsedMs - shard.fadeStartMs) / shard.fadeDurationMs,
      0,
      1
    );
    shard.opacity = Math.max(0, 1 - u * u * (3 - 2 * u));
  } else {
    shard.opacity = 1;
  }
}

/**
 * Generate sharp triangular glass micro-splinters and diamond dust sparkles bursting from impact.
 */
export function generateMicroSplinters(
  impact: Point2D,
  width: number,
  height: number,
  count: number,
  velocity: number,
  mode: ShatterMode,
  seedSalt = 0
): MicroSplinter[] {
  const rng = MathUtils._mkRng((seedSalt ^ 0xc2b2ae35) | 0);
  const tints: Array<"white" | "cyan" | "violet"> = ["white", "white", "white", "cyan", "violet"];
  const n = Math.max(0, Math.round(count));
  const out: MicroSplinter[] = [];

  for (let i = 0; i < n; i++) {
    const angle = rng() * Math.PI * 2;
    const isDust = i > n * 0.58;
    const speedScale = mode === "crumble" ? 0.26 : mode === "explosive" ? 1.55 : 1.08;
    const spd =
      velocity * speedScale * (isDust ? 0.45 + rng() * 0.7 : 0.7 + rng() * 1.15);
    const spawnR = rng() * Math.min(width, height) * 0.16;

    out.push({
      x: impact.x + Math.cos(angle) * spawnR,
      y: impact.y + Math.sin(angle) * spawnR,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - (mode === "crumble" ? 30 : 120 + rng() * 150),
      size: isDust ? 1.8 + rng() * 2.6 : 4 + rng() * 6.5,
      aspect: isDust ? 1 : 0.35 + rng() * 0.45,
      angle: rng() * Math.PI * 2,
      spin: (rng() - 0.5) * (isDust ? 18 : 26),
      tilt: rng() * Math.PI,
      tiltSpeed: 8 + rng() * 14,
      life: 0,
      maxLife: isDust ? 0.42 + rng() * 0.38 : 0.58 + rng() * 0.44,
      sparklePhase: rng() * Math.PI * 2,
      tint: tints[Math.floor(rng() * tints.length)],
    });
  }

  return out;
}

/**
 * Step micro-splinter particles forward by `dt` seconds.
 */
export function stepMicroSplinters(
  splinters: MicroSplinter[],
  dtSec: number,
  gravity: number,
  drag: number
): boolean {
  const dt = MathUtils.clamp(dtSec, 0, 0.032);
  const dragF = Math.exp(-Math.max(1.2, drag * 1.15) * dt);
  let alive = false;

  for (const p of splinters) {
    if (p.life >= p.maxLife) continue;
    p.life += dt;
    if (p.life >= p.maxLife) continue;
    alive = true;

    p.vx *= dragF;
    p.vy *= dragF;
    p.vy += gravity * 0.58 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.angle += p.spin * dt;
    p.tilt += p.tiltSpeed * dt;
  }

  return alive;
}
