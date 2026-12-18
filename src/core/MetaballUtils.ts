/**
 * Pure mathematics, smooth-min SDF, optical field baking, and droplet physics
 * for Liquid Glass Metaball / Droplet Merge clusters.
 */

export type MetaballMotionMode = "free" | "orbit" | "coalesce" | "scatter";

export interface MetaballDroplet {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  r: number;
  phase?: number;
  label?: string;
}

export interface MetaballSample {
  /** Signed distance in px (< 0 inside liquid, > 0 outside) */
  sd: number;
  /** Outward unit normal X */
  nx: number;
  /** Outward unit normal Y */
  ny: number;
}

export interface MetaballOpticalBuffers {
  width: number;
  height: number;
  disp: Uint8ClampedArray;
  spec: Uint8ClampedArray;
  mask: Uint8ClampedArray;
}

export interface MetaballPhysicsOptions {
  boundsWidth: number;
  boundsHeight: number;
  mode: MetaballMotionMode;
  timeSec: number;
  smoothK: number;
  cohesion: number;
  draggedId?: string | null;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), hi);
}

/**
 * Evaluate an order-independent N-body Log-Sum-Exp smooth-minimum SDF and its
 * exact analytical gradient at point `(px, py)` in pixels.
 *
 * Far from neighboring droplets, `sd` equals the exact Euclidean SDF of the nearest
 * droplet. Near another droplet within `smoothK`, the two surfaces pull smoothly
 * into a continuous curved meniscus bridge.
 */
export function evaluateMetaballField(
  px: number,
  py: number,
  droplets: readonly Pick<MetaballDroplet, "x" | "y" | "r">[],
  smoothK = 32
): MetaballSample {
  const n = droplets.length;
  if (n === 0) {
    return { sd: 1e6, nx: 0, ny: 0 };
  }

  const lambda = Math.max(1, smoothK * 0.42);
  let minD = Infinity;

  // Stack-friendly scratch via single pass min first (fast for typical 2..12 droplets)
  const dists = new Float64Array(n);
  const gxs = new Float64Array(n);
  const gys = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    const d = droplets[i];
    const dx = px - d.x;
    const dy = py - d.y;
    const len = Math.hypot(dx, dy);
    const sd = len - d.r;
    dists[i] = sd;
    if (len > 1e-6) {
      gxs[i] = dx / len;
      gys[i] = dy / len;
    } else {
      gxs[i] = 0;
      gys[i] = -1;
    }
    if (sd < minD) minD = sd;
  }

  let sumW = 0;
  let gradX = 0;
  let gradY = 0;

  for (let i = 0; i < n; i++) {
    const delta = (dists[i] - minD) / lambda;
    // Skip negligible terms (> ~18 scale lengths away)
    if (delta > 18) continue;
    const w = Math.exp(-delta);
    sumW += w;
    gradX += w * gxs[i];
    gradY += w * gys[i];
  }

  const sd = minD - lambda * Math.log(Math.max(1e-12, sumW));
  const gLen = Math.hypot(gradX, gradY);
  const nx = gLen > 1e-6 ? gradX / gLen : 0;
  const ny = gLen > 1e-6 ? gradY / gLen : -1;

  return { sd, nx, ny };
}

function sampleProfile(profile: Float32Array, edgeDist: number, bw: number): number {
  const profileLen = profile.length - 1;
  const exactIdx = clamp(edgeDist / Math.max(1, bw), 0, 1) * profileLen;
  const idxLow = Math.floor(exactIdx);
  const idxHigh = Math.min(idxLow + 1, profileLen);
  const fraction = exactIdx - idxLow;
  return profile[idxLow] * (1 - fraction) + profile[idxHigh] * fraction;
}

/**
 * Bake 2D Snell displacement, directional specular basis, and anti-aliased alpha silhouette
 * buffers for a metaball droplet cluster in a single pass.
 *
 * Operates cleanly on raw `Uint8ClampedArray`s without DOM/Canvas dependencies so it can
 * run both in browsers and pure unit tests.
 */
export function bakeMetaballOpticalBuffers(
  mapW: number,
  mapH: number,
  worldW: number,
  worldH: number,
  droplets: readonly Pick<MetaballDroplet, "x" | "y" | "r">[],
  options: {
    bezelWidth: number;
    maxDisp: number;
    profile: Float32Array;
    smoothK: number;
  }
): MetaballOpticalBuffers {
  const w = Math.max(8, Math.round(mapW));
  const h = Math.max(8, Math.round(mapH));
  const size = w * h * 4;

  const disp = new Uint8ClampedArray(size);
  const spec = new Uint8ClampedArray(size);
  const mask = new Uint8ClampedArray(size);

  // Neutral displacement baseline (R=128, G=128, B=128, A=255)
  for (let i = 0; i < size; i += 4) {
    disp[i] = 128;
    disp[i + 1] = 128;
    disp[i + 2] = 128;
    disp[i + 3] = 255;
  }

  if (droplets.length === 0) {
    return { width: w, height: h, disp, spec, mask };
  }

  const sx = worldW / w;
  const sy = worldH / h;
  const pxScale = (sx + sy) * 0.5;
  const aaWidth = Math.max(1.2, pxScale * 1.15);
  const safeBw = Math.max(2, options.bezelWidth);
  const safeMaxD = Math.max(1e-3, options.maxDisp);
  const rimWidth = Math.max(3.5, Math.min(13, safeBw * 0.45));
  const smoothK = Math.max(2, options.smoothK);

  // Compute tight bounding box across all droplets + smoothK margin to skip empty pixels
  let minX = w;
  let maxX = 0;
  let minY = h;
  let maxY = 0;
  const margin = smoothK * 1.4 + aaWidth + 4;
  for (let i = 0; i < droplets.length; i++) {
    const d = droplets[i];
    const span = d.r + margin;
    minX = Math.min(minX, Math.floor((d.x - span) / sx));
    maxX = Math.max(maxX, Math.ceil((d.x + span) / sx));
    minY = Math.min(minY, Math.floor((d.y - span) / sy));
    maxY = Math.max(maxY, Math.ceil((d.y + span) / sy));
  }
  const x0 = Math.max(0, minX);
  const x1 = Math.min(w - 1, maxX);
  const y0 = Math.max(0, minY);
  const y1 = Math.min(h - 1, maxY);

  for (let my = y0; my <= y1; my++) {
    const wy = (my + 0.5) * sy;
    for (let mx = x0; mx <= x1; mx++) {
      const wx = (mx + 0.5) * sx;
      const { sd, nx, ny } = evaluateMetaballField(wx, wy, droplets, smoothK);
      if (sd > aaWidth) continue;

      const idx = (my * w + mx) * 4;
      const op = sd <= 0 ? 1 : clamp(1 - sd / aaWidth, 0, 1);

      // Alpha silhouette mask (white opaque inside, anti-aliased rim)
      const alphaByte = Math.round(op * 255);
      mask[idx] = 255;
      mask[idx + 1] = 255;
      mask[idx + 2] = 255;
      mask[idx + 3] = alphaByte;

      const edgeDist = Math.max(0, -sd);

      // Snell inward displacement within bezelWidth
      if (edgeDist <= safeBw) {
        const dVal = sampleProfile(options.profile, edgeDist, safeBw);
        if (Math.abs(dVal) >= 1e-4) {
          const normDisp = dVal / safeMaxD;
          const dX = -nx * normDisp;
          const dY = -ny * normDisp;
          disp[idx] = Math.max(0, Math.min(255, Math.round(128 + dX * 127 * op)));
          disp[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + dY * 127 * op)));
        }
      }

      // Directional normal-encoded Fresnel specular rim highlight
      if (edgeDist <= rimWidth) {
        const t = clamp(1 - edgeDist / rimWidth, 0, 1);
        const fresnel = Math.min(1, Math.pow(t, 2.2));
        spec[idx] = Math.min(255, Math.round(255 * fresnel * (0.5 + 0.5 * nx)));
        spec[idx + 1] = Math.min(255, Math.round(255 * fresnel * (0.5 + 0.5 * ny)));
        spec[idx + 2] = Math.min(255, Math.round(255 * fresnel));
        spec[idx + 3] = alphaByte;
      }
    }
  }

  return { width: w, height: h, disp, spec, mask };
}

/**
 * Count how many distinct connected droplet clusters exist given the current `smoothK`
 * meniscus bridge threshold (used for telemetry and merge events).
 */
export function countConnectedDropletGroups(
  droplets: readonly Pick<MetaballDroplet, "x" | "y" | "r">[],
  smoothK: number
): number {
  const n = droplets.length;
  if (n === 0) return 0;

  // Approximate bridge distance: two droplets visibly bridge when gap <= smoothK * 0.58
  const bridgeSlack = Math.max(2, smoothK * 0.58);
  const visited = new Uint8Array(n);
  let groups = 0;

  for (let i = 0; i < n; i++) {
    if (visited[i]) continue;
    groups++;
    const stack = [i];
    visited[i] = 1;

    while (stack.length > 0) {
      const currIdx = stack.pop()!;
      const a = droplets[currIdx];
      for (let j = 0; j < n; j++) {
        if (visited[j]) continue;
        const b = droplets[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist <= a.r + b.r + bridgeSlack) {
          visited[j] = 1;
          stack.push(j);
        }
      }
    }
  }

  return groups;
}

/**
 * Advance droplet physics by `dt` seconds with spring anchoring, orbit choreography,
 * soft mutual liquid cohesion, soft-core overlap cushion, and viscous damping.
 * Returns `true` if any droplet still has significant velocity or offset.
 */
export function stepDropletPhysics(
  droplets: MetaballDroplet[],
  dtRaw: number,
  opts: MetaballPhysicsOptions
): boolean {
  const dt = clamp(dtRaw, 0.001, 0.032);
  const cx = opts.boundsWidth * 0.5;
  const cy = opts.boundsHeight * 0.5;
  const n = droplets.length;
  let active = false;

  // Compute target positions per motion mode
  for (let i = 0; i < n; i++) {
    const d = droplets[i];
    if (d.id === opts.draggedId) continue;

    let goalX = d.tx;
    let goalY = d.ty;
    let kSpring = 18;

    if (opts.mode === "orbit") {
      const angle = opts.timeSec * (0.95 + (i % 3) * 0.22) + (d.phase ?? i * ((Math.PI * 2) / Math.max(1, n)));
      const orbitRx = Math.min(opts.boundsWidth * 0.27, 130);
      const orbitRy = Math.min(opts.boundsHeight * 0.22, 68);
      const breath = 0.62 + 0.38 * Math.sin(opts.timeSec * 1.4 + i * 1.3);
      goalX = cx + Math.cos(angle) * orbitRx * breath;
      goalY = cy + Math.sin(angle * (i % 2 === 0 ? 1 : 2)) * orbitRy * breath;
      kSpring = 42;
    } else if (opts.mode === "coalesce") {
      const clusterAngle = (i / Math.max(1, n)) * Math.PI * 2 + opts.timeSec * 0.35;
      const spread = Math.min(28, d.r * 0.55);
      goalX = cx + Math.cos(clusterAngle) * spread;
      goalY = cy + Math.sin(clusterAngle) * spread;
      kSpring = 52;
    } else if (opts.mode === "scatter") {
      const angle = (i / Math.max(1, n)) * Math.PI * 2 - Math.PI * 0.25;
      goalX = cx + Math.cos(angle) * Math.min(opts.boundsWidth * 0.32, 150);
      goalY = cy + Math.sin(angle) * Math.min(opts.boundsHeight * 0.28, 72);
      kSpring = 46;
    } else {
      // "free" mode gently anchors to resting targets so dragged blobs glide smoothly when released
      kSpring = 0;
    }

    if (kSpring > 0) {
      d.vx += (goalX - d.x) * kSpring * dt;
      d.vy += (goalY - d.y) * kSpring * dt;
    }
  }

  // Pairwise liquid surface-tension cohesion & soft core separation
  const cohesionFactor = clamp(opts.cohesion, 0, 1);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = droplets[i];
      const b = droplets[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-4) continue;
      const nx = dx / dist;
      const ny = dy / dist;

      const touchDist = a.r + b.r;
      const pullRange = touchDist + opts.smoothK * 1.15;

      // Soft core separation so droplets stay distinct puddles rather than collapsing to one pixel
      const minCore = touchDist * 0.52;
      if (dist < minCore) {
        const push = (minCore - dist) * 190 * dt;
        if (a.id !== opts.draggedId) {
          a.vx -= nx * push;
          a.vy -= ny * push;
        }
        if (b.id !== opts.draggedId) {
          b.vx += nx * push;
          b.vy += ny * push;
        }
      } else if (cohesionFactor > 0.01 && dist < pullRange && opts.mode === "free") {
        // Gentle meniscus attraction when within bridge proximity
        const proximity = 1 - (dist - minCore) / Math.max(1, pullRange - minCore);
        const pull = proximity * cohesionFactor * 145 * dt;
        if (a.id !== opts.draggedId) {
          a.vx += nx * pull;
          a.vy += ny * pull;
        }
        if (b.id !== opts.draggedId) {
          b.vx -= nx * pull;
          b.vy -= ny * pull;
        }
      }
    }
  }

  // Integrate velocity, damping, and soft bounds containment
  const damping = Math.exp(-7.5 * dt);
  for (let i = 0; i < n; i++) {
    const d = droplets[i];
    if (d.id === opts.draggedId) {
      d.vx = 0;
      d.vy = 0;
      active = true;
      continue;
    }

    d.vx *= damping;
    d.vy *= damping;
    d.x += d.vx * dt;
    d.y += d.vy * dt;

    const pad = d.r + 14;
    const minX = pad;
    const maxX = Math.max(pad, opts.boundsWidth - pad);
    const minY = pad;
    const maxY = Math.max(pad, opts.boundsHeight - pad);

    if (d.x < minX) {
      d.x = minX;
      d.vx = Math.abs(d.vx) * 0.45;
    } else if (d.x > maxX) {
      d.x = maxX;
      d.vx = -Math.abs(d.vx) * 0.45;
    }
    if (d.y < minY) {
      d.y = minY;
      d.vy = Math.abs(d.vy) * 0.45;
    } else if (d.y > maxY) {
      d.y = maxY;
      d.vy = -Math.abs(d.vy) * 0.45;
    }

    if (opts.mode === "orbit" || Math.hypot(d.vx, d.vy) > 0.35) {
      active = true;
    }
  }

  return active;
}
