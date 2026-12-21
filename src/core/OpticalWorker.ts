/**
 * Off-thread Web Worker + OffscreenCanvas optical map & PNG baker.
 *
 * Moves Snell's-law 2D SDF ray-tracing, 2-pass Euclidean Distance Transforms (for
 * custom alpha masks), IGN sub-pixel dithering, directional specular basis packing,
 * and PNG encoding off the main UI thread. Automatically falls back to null when
 * Worker or OffscreenCanvas is unavailable or restricted by CSP.
 */

import { safeRevokeObjectUrl } from "./LruCache.ts";
import { computeOptimalWorkerCount } from "./RuntimeScheduler.ts";

export interface OpticalBakeJob {
  W: number;
  H: number;
  R: number;
  shape: "circle" | "pill" | "card";
  curvature: number;
  cornerSmoothing: number;
  glassThickness: number;
  bezelWidth: number;
  refractiveIndex: number;
  maskBuffer?: ArrayBuffer;
}

export interface OpticalBakeWorkerResult {
  dispBlob: Blob;
  specBlob: Blob;
  maxDisp: number;
}

const WORKER_SOURCE = /* js */ `
"use strict";

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function calculateDisplacementMap1D(gt, bw, ri, samples, curvature) {
  const safeRi = Math.max(1, ri);
  const eta = 1 / safeRi;
  const etaSq = eta * eta;
  const p = Math.max(1.2, curvature);
  const f0 = Math.pow((safeRi - 1) / (safeRi + 1), 2);
  const result = new Float32Array(samples);

  for (let i = 0; i < samples; i++) {
    const x = i / samples;
    if (x <= 1e-5) continue;

    const u = 1 - x;
    const y = Math.pow(1 - Math.pow(u, p), 1 / p);
    if (y <= 1e-5) continue;

    const dy = u <= 1e-6 ? 0 : Math.pow(u / Math.max(y, 1e-4), p - 1);
    const dySq = dy * dy;
    const cosISq = 1 / (dySq + 1);
    const k = 1 - etaSq * (1 - cosISq);

    if (k > 0) {
      const mag = Math.sqrt(dySq + 1);
      const nx = -dy / mag;
      const ny = -1 / mag;
      const c = eta * ny + Math.sqrt(k);
      const rf0 = -c * nx;
      const rf1 = eta - c * ny;

      if (rf1 !== 0) {
        const cosI = 1 / mag;
        const fresnelReflect = f0 + (1 - f0) * Math.pow(1 - cosI, 5);
        const transmission = 1 - fresnelReflect * 0.55;
        const tirFade = smoothstep(0, 0.085, k);
        const boundaryFeather = smoothstep(0, 0.035, x);

        const rawDisp = rf0 * ((y * bw + gt) / rf1);
        const maxAllowed = Math.max(gt * 1.5, bw * 1.5);
        result[i] =
          clamp(rawDisp, -maxAllowed, maxAllowed) *
          tirFade *
          transmission *
          boundaryFeather;
      }
    }
  }
  return result;
}

function sampleProfile(profile, edgeDist, bw) {
  const profileLen = profile.length - 1;
  const exactIdx = clamp(edgeDist / Math.max(1, bw), 0, 1) * profileLen;
  const idxLow = Math.floor(exactIdx);
  const idxHigh = Math.min(idxLow + 1, profileLen);
  const frac = exactIdx - idxLow;
  return profile[idxLow] * (1 - frac) + profile[idxHigh] * frac;
}

function ignTriangular(x, y) {
  const f1 = (0.06711056 * x + 0.00583715 * y) % 1;
  const n1 = (52.9829189 * f1) % 1;
  const f2 = (0.06711056 * (x + 17) + 0.00583715 * (y + 31)) % 1;
  const n2 = (52.9829189 * f2) % 1;
  return (n1 + n2 - 1) * 0.5;
}

function writeDispPixel(data, idx, inx, iny, dVal, safeMaxD, op, px, py) {
  if (Math.abs(dVal) < 1e-4 || op <= 0) {
    data[idx] = 128;
    data[idx + 1] = 128;
    return;
  }
  const normDisp = dVal / safeMaxD;
  const dX = inx * normDisp;
  const dY = iny * normDisp;
  const dither = ignTriangular(px, py);
  data[idx] = clamp(Math.round(128 + dX * 127 * op + dither), 0, 255);
  data[idx + 1] = clamp(Math.round(128 + dY * 127 * op - dither), 0, 255);
}

function writeDirectionalSpecPixel(data, idx, onx, ony, edgeDist, rimWidth, op, cornerBoost) {
  const t = clamp(1 - edgeDist / rimWidth, 0, 1);
  const fresnel = Math.min(1, Math.pow(t, 2.25) * cornerBoost);
  data[idx] = Math.min(255, Math.round(255 * fresnel * (0.5 + 0.5 * onx)));
  data[idx + 1] = Math.min(255, Math.round(255 * fresnel * (0.5 + 0.5 * ony)));
  data[idx + 2] = Math.min(255, Math.round(255 * fresnel));
  data[idx + 3] = Math.min(255, Math.round(255 * op));
}

function edt1D(f, out, n, v, z) {
  const INF = 1e12;
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    const fq = f[q] + q * q;
    let vk = v[k];
    let s = (fq - (f[vk] + vk * vk)) / (2 * q - 2 * vk);
    while (k > 0 && s <= z[k]) {
      k--;
      vk = v[k];
      s = (fq - (f[vk] + vk * vk)) / (2 * q - 2 * vk);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dx = q - v[k];
    out[q] = dx * dx + f[v[k]];
  }
}

function computeAlphaDistanceField(srcData, W, H) {
  const INF = 1e12;
  const size = W * H;
  const dist = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    dist[i] = srcData[i * 4 + 3] >= 128 ? INF : 0;
  }
  const maxDim = Math.max(W, H);
  const f = new Float32Array(maxDim);
  const out = new Float32Array(maxDim);
  const v = new Int32Array(maxDim);
  const z = new Float32Array(maxDim + 1);

  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) f[y] = dist[y * W + x];
    edt1D(f, out, H, v, z);
    for (let y = 0; y < H; y++) dist[y * W + x] = out[y];
  }
  for (let y = 0; y < H; y++) {
    const rowOff = y * W;
    for (let x = 0; x < W; x++) f[x] = dist[rowOff + x];
    edt1D(f, out, W, v, z);
    for (let x = 0; x < W; x++) {
      const rawDist = Math.sqrt(out[x]);
      const borderDist = Math.min(x + 0.5, W - x - 0.5, y + 0.5, H - y - 0.5);
      const a = srcData[(rowOff + x) * 4 + 3];
      const subPixelBias = a > 0 && a < 255 ? (a / 255 - 0.5) * 0.65 : 0;
      dist[rowOff + x] = Math.max(0, Math.min(rawDist, borderDist) + subPixelBias);
    }
  }
  return dist;
}

function bakeCircle(W, H, bw, maxDisp, profile) {
  const disp = new ImageData(W, H);
  new Uint32Array(disp.data.buffer).fill(0xff808080);
  const spec = new ImageData(W, H);
  const dispData = disp.data;
  const specData = spec.data;

  const rx = Math.max(1, W * 0.5);
  const ry = Math.max(1, H * 0.5);
  const minR = Math.min(rx, ry);
  const safeBw = Math.min(Math.max(1, bw), minR);
  const rimWidth = Math.max(3, Math.min(12, minR * 0.16));
  const safeMaxD = maxDisp || 1;
  const invRx2 = 1 / (rx * rx);
  const invRy2 = 1 / (ry * ry);

  for (let y = 0; y < H; y++) {
    const py = y + 0.5 - ry;
    const nyNorm = py / ry;
    for (let x = 0; x < W; x++) {
      const px = x + 0.5 - rx;
      const nxNorm = px / rx;
      const sd = (Math.hypot(nxNorm, nyNorm) - 1) * minR;
      if (sd > 1) continue;

      const edgeDist = Math.max(0, -sd);
      if (edgeDist > safeBw && edgeDist > rimWidth) continue;

      const op = sd <= 0 ? 1 : 1 - sd;
      const gx = px * invRx2;
      const gy = py * invRy2;
      const gLen = Math.hypot(gx, gy);
      const onx = gLen > 1e-8 ? gx / gLen : 0;
      const ony = gLen > 1e-8 ? gy / gLen : 0;
      const idx = (y * W + x) * 4;

      if (edgeDist <= safeBw) {
        const dVal = sampleProfile(profile, edgeDist, safeBw);
        writeDispPixel(dispData, idx, -onx, -ony, dVal, safeMaxD, op, x, y);
      }
      if (edgeDist <= rimWidth) {
        writeDirectionalSpecPixel(specData, idx, onx, ony, edgeDist, rimWidth, op, 1);
      }
    }
  }
  return { disp, spec };
}

function bakePill(W, H, bw, maxDisp, profile) {
  const disp = new ImageData(W, H);
  new Uint32Array(disp.data.buffer).fill(0xff808080);
  const spec = new ImageData(W, H);
  const dispData = disp.data;
  const specData = spec.data;

  const hx = W * 0.5;
  const hy = H * 0.5;
  const horizontal = W >= H;
  const capR = Math.max(1, Math.min(hx, hy));
  const spineHalf = Math.max(0, Math.max(hx, hy) - capR);
  const safeBw = Math.min(Math.max(1, bw), capR);
  const rimWidth = Math.max(3, Math.min(10, capR * 0.16));
  const safeMaxD = maxDisp || 1;

  for (let y = 0; y < H; y++) {
    const py = y + 0.5 - hy;
    const sy = horizontal ? 0 : clamp(py, -spineHalf, spineHalf);
    const dy = py - sy;

    for (let x = 0; x < W; x++) {
      const px = x + 0.5 - hx;
      const sx = horizontal ? clamp(px, -spineHalf, spineHalf) : 0;
      const dx = px - sx;
      const distFromSpine = Math.hypot(dx, dy);
      const sd = distFromSpine - capR;
      if (sd > 1) continue;

      const edgeDist = Math.max(0, -sd);
      if (edgeDist > safeBw && edgeDist > rimWidth) continue;

      const op = sd <= 0 ? 1 : 1 - sd;
      const invLen = distFromSpine > 1e-6 ? 1 / distFromSpine : 0;
      const onx = dx * invLen;
      const ony = dy * invLen;
      const idx = (y * W + x) * 4;

      if (edgeDist <= safeBw) {
        const dVal = sampleProfile(profile, edgeDist, safeBw);
        writeDispPixel(dispData, idx, -onx, -ony, dVal, safeMaxD, op, x, y);
      }
      if (edgeDist <= rimWidth) {
        writeDirectionalSpecPixel(specData, idx, onx, ony, edgeDist, rimWidth, op, 1);
      }
    }
  }
  return { disp, spec };
}

function bakeCard(W, H, rad, bw, maxDisp, profile, cornerSmoothing) {
  const disp = new ImageData(W, H);
  new Uint32Array(disp.data.buffer).fill(0xff808080);
  const spec = new ImageData(W, H);
  const dispData = disp.data;
  const specData = spec.data;

  const hx = W * 0.5;
  const hy = H * 0.5;
  const safeRad = Math.min(Math.max(0, rad), Math.min(hx, hy));
  const bx = hx - safeRad;
  const by = hy - safeRad;
  const safeBw = Math.max(1, bw);
  const rimWidth = Math.max(2.5, Math.min(10, Math.min(W, H) * 0.12));
  const p = Math.max(2, cornerSmoothing);
  const invP = 1 / p;
  const safeMaxD = maxDisp || 1;

  for (let y = 0; y < H; y++) {
    const py = y + 0.5 - hy;
    const sy = py >= 0 ? 1 : -1;
    const qy = Math.abs(py) - by;

    for (let x = 0; x < W; x++) {
      const px = x + 0.5 - hx;
      const sx = px >= 0 ? 1 : -1;
      const qx = Math.abs(px) - bx;

      const outX = qx > 0 ? qx : 0;
      const outY = qy > 0 ? qy : 0;
      const outLen =
        p === 2
          ? Math.hypot(outX, outY)
          : Math.pow(Math.pow(outX, p) + Math.pow(outY, p), invP);
      const sd = outLen + Math.min(Math.max(qx, qy), 0) - safeRad;
      if (sd > 1) continue;

      const edgeDist = Math.max(0, -sd);
      if (edgeDist > safeBw && edgeDist > rimWidth) continue;

      const op = sd <= 0 ? 1 : 1 - sd;
      let onx = 0;
      let ony = 0;
      let cornerBoost = 1;
      if (qx > 0 && qy > 0) {
        cornerBoost = 1.12;
        if (p === 2) {
          const invLen = outLen > 1e-6 ? 1 / outLen : 0;
          onx = sx * qx * invLen;
          ony = sy * qy * invLen;
        } else {
          const gx = sx * Math.pow(outX, p - 1);
          const gy = sy * Math.pow(outY, p - 1);
          const gLen = Math.hypot(gx, gy);
          onx = gLen > 1e-6 ? gx / gLen : 0;
          ony = gLen > 1e-6 ? gy / gLen : 0;
        }
      } else if (qx > qy) {
        onx = sx;
      } else {
        ony = sy;
      }

      const idx = (y * W + x) * 4;
      if (edgeDist <= safeBw) {
        const dVal = sampleProfile(profile, edgeDist, safeBw);
        writeDispPixel(dispData, idx, -onx, -ony, dVal, safeMaxD, op, x, y);
      }
      if (edgeDist <= rimWidth) {
        writeDirectionalSpecPixel(specData, idx, onx, ony, edgeDist, rimWidth, op, cornerBoost);
      }
    }
  }
  return { disp, spec };
}

function bakeMask(srcData, W, H, bw, maxDisp, profile) {
  const disp = new ImageData(W, H);
  new Uint32Array(disp.data.buffer).fill(0xff808080);
  const spec = new ImageData(W, H);
  const dispData = disp.data;
  const specData = spec.data;

  const distField = computeAlphaDistanceField(srcData, W, H);
  const safeBw = Math.max(1, bw || 24);
  const rimWidth = Math.max(3, Math.min(11, Math.min(W, H) * 0.12));
  const safeMaxD = maxDisp || 1;

  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const pIdx = y * W + x;
      const alpha = srcData[pIdx * 4 + 3];
      if (alpha === 0) continue;

      const edgeDist = distField[pIdx];
      if (edgeDist > safeBw && edgeDist > rimWidth) continue;

      const gx = distField[pIdx + 1] - distField[pIdx - 1];
      const gy = distField[pIdx + W] - distField[pIdx - W];
      const gLen = Math.hypot(gx, gy);
      if (gLen < 1e-5) continue;

      const inx = gx / gLen;
      const iny = gy / gLen;
      const op = alpha / 255;
      const idx = pIdx * 4;

      if (edgeDist <= safeBw) {
        const dVal = sampleProfile(profile, edgeDist, safeBw);
        writeDispPixel(dispData, idx, inx, iny, dVal, safeMaxD, op, x, y);
      }
      if (edgeDist <= rimWidth) {
        writeDirectionalSpecPixel(specData, idx, -inx, -iny, edgeDist, rimWidth, op, 1);
      }
    }
  }
  return { disp, spec };
}

const PNG_CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function pngCrc32(bytes, start, length) {
  let c = 0xffffffff;
  const end = start + length;
  for (let i = start; i < end; i++) {
    c = PNG_CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function writeU32BE(buf, offset, val) {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
}

function encodeRgbaToPngBytes(rgba, width, height) {
  const rowBytes = width * 4;
  const rawLen = height * (1 + rowBytes);
  const blockCount = Math.max(1, Math.ceil(rawLen / 65535));
  const idatPayloadLen = 2 + rawLen + blockCount * 5 + 4;
  const totalLen = 8 + (12 + 13) + (12 + idatPayloadLen) + 12;
  const out = new Uint8Array(totalLen);

  // PNG signature
  out.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  let pos = 8;

  // IHDR chunk
  writeU32BE(out, pos, 13);
  out.set([73, 72, 68, 82], pos + 4);
  writeU32BE(out, pos + 8, width);
  writeU32BE(out, pos + 12, height);
  out[pos + 16] = 8; // bit depth
  out[pos + 17] = 6; // RGBA
  out[pos + 18] = 0; // compression
  out[pos + 19] = 0; // filter
  out[pos + 20] = 0; // interlace
  writeU32BE(out, pos + 21, pngCrc32(out, pos + 4, 17));
  pos += 25;

  // IDAT chunk header
  const idatStart = pos;
  writeU32BE(out, pos, idatPayloadLen);
  out.set([73, 68, 65, 84], pos + 4);
  pos += 8;

  // zlib header (CM=8, CINFO=7, no dict, fastest)
  out[pos++] = 0x78;
  out[pos++] = 0x01;

  // Stream scanlines into stored DEFLATE blocks while tracking Adler-32
  let s1 = 1;
  let s2 = 0;
  let remainingRaw = rawLen;
  let currentBlockRem = Math.min(65535, remainingRaw);

  const openBlock = (len, isLast) => {
    out[pos++] = isLast ? 0x01 : 0x00;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
  };

  openBlock(currentBlockRem, remainingRaw <= 65535);

  const pushByte = (b) => {
    if (currentBlockRem === 0) {
      currentBlockRem = Math.min(65535, remainingRaw);
      openBlock(currentBlockRem, remainingRaw <= 65535);
    }
    out[pos++] = b;
    s1 = (s1 + b) % 65521;
    s2 = (s2 + s1) % 65521;
    currentBlockRem--;
    remainingRaw--;
  };

  for (let y = 0; y < height; y++) {
    pushByte(0); // filter type 0 (None)
    const rowStart = y * rowBytes;
    const rowEnd = rowStart + rowBytes;
    for (let i = rowStart; i < rowEnd; ) {
      if (currentBlockRem >= 4) {
        const take = Math.min(currentBlockRem, rowEnd - i);
        for (let k = 0; k < take; k++) {
          const b = rgba[i + k];
          out[pos++] = b;
          s1 += b;
          s2 += s1;
        }
        s1 %= 65521;
        s2 %= 65521;
        i += take;
        currentBlockRem -= take;
        remainingRaw -= take;
      } else {
        pushByte(rgba[i++]);
      }
    }
  }

  const adler = ((s2 << 16) | s1) >>> 0;
  writeU32BE(out, pos, adler);
  pos += 4;
  writeU32BE(out, pos, pngCrc32(out, idatStart + 4, 4 + idatPayloadLen));
  pos += 4;

  // IEND chunk
  writeU32BE(out, pos, 0);
  out.set([73, 69, 78, 68], pos + 4);
  writeU32BE(out, pos + 8, pngCrc32(out, pos + 4, 4));
  return out;
}

let _workerCanvas = null;
let _workerCtx = null;

async function encodePngAsync(imgData) {
  if (typeof OffscreenCanvas !== "undefined") {
    try {
      if (!_workerCanvas) {
        _workerCanvas = new OffscreenCanvas(imgData.width, imgData.height);
        _workerCtx = _workerCanvas.getContext("2d");
      } else if (
        _workerCanvas.width !== imgData.width ||
        _workerCanvas.height !== imgData.height
      ) {
        _workerCanvas.width = imgData.width;
        _workerCanvas.height = imgData.height;
      }
      if (_workerCtx && typeof _workerCanvas.convertToBlob === "function") {
        _workerCtx.putImageData(imgData, 0, 0);
        return await _workerCanvas.convertToBlob({ type: "image/png" });
      }
    } catch {
      // Fall back to pure JS encoder if OffscreenCanvas export is blocked
    }
  }
  const bytes = encodeRgbaToPngBytes(imgData.data, imgData.width, imgData.height);
  return new Blob([bytes], { type: "image/png" });
}

self.onmessage = async (ev) => {
  const { id, job } = ev.data;
  try {
    const profile = calculateDisplacementMap1D(
      job.glassThickness,
      job.bezelWidth,
      job.refractiveIndex,
      128,
      job.curvature
    );
    let maxDisp = 1;
    for (let i = 0; i < profile.length; i++) {
      const a = Math.abs(profile[i]);
      if (a > maxDisp) maxDisp = a;
    }

    let maps;
    if (job.maskBuffer) {
      const srcData = new Uint8ClampedArray(job.maskBuffer);
      maps = bakeMask(srcData, job.W, job.H, job.bezelWidth, maxDisp, profile);
    } else if (job.shape === "circle") {
      maps = bakeCircle(job.W, job.H, job.bezelWidth, maxDisp, profile);
    } else if (job.shape === "pill") {
      maps = bakePill(job.W, job.H, job.bezelWidth, maxDisp, profile);
    } else {
      maps = bakeCard(
        job.W,
        job.H,
        job.R,
        job.bezelWidth,
        maxDisp,
        profile,
        job.cornerSmoothing
      );
    }

    const dispBlob = await encodePngAsync(maps.disp);
    const specBlob = await encodePngAsync(maps.spec);

    self.postMessage({ id, ok: true, dispBlob, specBlob, maxDisp });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
};
`;

interface PendingTask {
  resolve: (value: OpticalBakeWorkerResult | null) => void;
  slotIndex: number;
}

interface WorkerSlot {
  worker: Worker;
  inFlight: number;
}

class OpticalWorkerPool {
  private slots: WorkerSlot[] = [];
  private workerUrl: string | null = null;
  private disabled = false;
  private nextId = 1;
  private pending = new Map<number, PendingTask>();

  private getTargetPoolSize(): number {
    const cores =
      typeof navigator !== "undefined" ? navigator.hardwareConcurrency : undefined;
    return computeOptimalWorkerCount(cores);
  }

  private ensureWorkerUrl(): string | null {
    if (this.workerUrl) return this.workerUrl;
    if (
      typeof window === "undefined" ||
      typeof Worker === "undefined" ||
      typeof URL === "undefined" ||
      typeof Blob === "undefined"
    ) {
      this.disabled = true;
      return null;
    }
    try {
      const blob = new Blob([WORKER_SOURCE], { type: "application/javascript" });
      this.workerUrl = URL.createObjectURL(blob);
      return this.workerUrl;
    } catch {
      this.disabled = true;
      return null;
    }
  }

  private spawnSlot(): WorkerSlot | null {
    const url = this.ensureWorkerUrl();
    if (!url) return null;
    try {
      const worker = new Worker(url);
      const slotIndex = this.slots.length;
      const slot: WorkerSlot = { worker, inFlight: 0 };

      worker.onmessage = (ev: MessageEvent) => {
        const data = ev.data;
        if (!data || typeof data.id !== "number") return;
        const task = this.pending.get(data.id);
        if (!task) return;
        this.pending.delete(data.id);
        if (this.slots[task.slotIndex]) {
          this.slots[task.slotIndex].inFlight = Math.max(
            0,
            this.slots[task.slotIndex].inFlight - 1
          );
        }
        if (data.ok && data.dispBlob && data.specBlob) {
          task.resolve({
            dispBlob: data.dispBlob,
            specBlob: data.specBlob,
            maxDisp: data.maxDisp,
          });
        } else {
          task.resolve(null);
        }
      };

      worker.onerror = () => {
        this.disabled = true;
        this.flushPendingAsNull();
        this.dispose();
      };

      this.slots.push(slot);
      void slotIndex;
      return slot;
    } catch {
      this.disabled = true;
      return null;
    }
  }

  private pickSlot(): { slot: WorkerSlot; index: number } | null {
    if (this.disabled) return null;
    const targetSize = this.getTargetPoolSize();

    // Grow pool lazily only when concurrent jobs need extra parallelism
    if (
      this.slots.length === 0 ||
      (this.slots.length < targetSize && this.slots.every((s) => s.inFlight > 0))
    ) {
      const created = this.spawnSlot();
      if (created) {
        return { slot: created, index: this.slots.length - 1 };
      }
      if (this.slots.length === 0) return null;
    }

    let bestIdx = 0;
    for (let i = 1; i < this.slots.length; i++) {
      if (this.slots[i].inFlight < this.slots[bestIdx].inFlight) {
        bestIdx = i;
      }
    }
    return { slot: this.slots[bestIdx], index: bestIdx };
  }

  private flushPendingAsNull(): void {
    this.pending.forEach((task) => task.resolve(null));
    this.pending.clear();
  }

  bake(job: OpticalBakeJob): Promise<OpticalBakeWorkerResult | null> {
    const picked = this.pickSlot();
    if (!picked) return Promise.resolve(null);

    const { slot, index } = picked;
    const id = this.nextId++;
    slot.inFlight++;

    return new Promise((resolve) => {
      const timeoutId = setTimeout(() => {
        const task = this.pending.get(id);
        if (task) {
          this.pending.delete(id);
          if (this.slots[task.slotIndex]) {
            this.slots[task.slotIndex].inFlight = Math.max(
              0,
              this.slots[task.slotIndex].inFlight - 1
            );
          }
          resolve(null);
        }
      }, 3000);
      this.pending.set(id, {
        slotIndex: index,
        resolve: (value) => {
          clearTimeout(timeoutId);
          resolve(value);
        },
      });
      try {
        if (job.maskBuffer) {
          slot.worker.postMessage({ id, job }, [job.maskBuffer]);
        } else {
          slot.worker.postMessage({ id, job });
        }
      } catch {
        this.pending.delete(id);
        slot.inFlight = Math.max(0, slot.inFlight - 1);
        clearTimeout(timeoutId);
        this.disabled = true;
        resolve(null);
      }
    });
  }

  dispose(): void {
    for (const slot of this.slots) {
      slot.worker.terminate();
    }
    this.slots = [];
    if (this.workerUrl) {
      safeRevokeObjectUrl(this.workerUrl);
      this.workerUrl = null;
    }
  }
}

export const sharedOpticalWorker = new OpticalWorkerPool();

/**
 * Encode raw RGBA pixel bytes into a valid PNG byte stream (uncompressed stored DEFLATE).
 */
export function encodeRgbaToPng(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): Uint8Array {
  const rowBytes = width * 4;
  const rawLen = height * (1 + rowBytes);
  const blockCount = Math.max(1, Math.ceil(rawLen / 65535));
  const idatPayloadLen = 2 + rawLen + blockCount * 5 + 4;
  const totalLen = 8 + (12 + 13) + (12 + idatPayloadLen) + 12;
  const out = new Uint8Array(totalLen);

  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[n] = c >>> 0;
  }
  const crc32 = (start: number, length: number) => {
    let c = 0xffffffff;
    for (let i = start; i < start + length; i++) {
      c = crcTable[(c ^ out[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const writeU32 = (offset: number, val: number) => {
    out[offset] = (val >>> 24) & 0xff;
    out[offset + 1] = (val >>> 16) & 0xff;
    out[offset + 2] = (val >>> 8) & 0xff;
    out[offset + 3] = val & 0xff;
  };

  out.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  let pos = 8;

  writeU32(pos, 13);
  out.set([73, 72, 68, 82], pos + 4);
  writeU32(pos + 8, width);
  writeU32(pos + 12, height);
  out[pos + 16] = 8;
  out[pos + 17] = 6;
  out[pos + 18] = 0;
  out[pos + 19] = 0;
  out[pos + 20] = 0;
  writeU32(pos + 21, crc32(pos + 4, 17));
  pos += 25;

  const idatStart = pos;
  writeU32(pos, idatPayloadLen);
  out.set([73, 68, 65, 84], pos + 4);
  pos += 8;

  out[pos++] = 0x78;
  out[pos++] = 0x01;

  let s1 = 1;
  let s2 = 0;
  let remainingRaw = rawLen;
  let currentBlockRem = Math.min(65535, remainingRaw);

  const openBlock = (len: number, isLast: boolean) => {
    out[pos++] = isLast ? 0x01 : 0x00;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    const nlen = ~len & 0xffff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
  };

  openBlock(currentBlockRem, remainingRaw <= 65535);

  const pushByte = (b: number) => {
    if (currentBlockRem === 0) {
      currentBlockRem = Math.min(65535, remainingRaw);
      openBlock(currentBlockRem, remainingRaw <= 65535);
    }
    out[pos++] = b;
    s1 = (s1 + b) % 65521;
    s2 = (s2 + s1) % 65521;
    currentBlockRem--;
    remainingRaw--;
  };

  for (let y = 0; y < height; y++) {
    pushByte(0);
    const rowStart = y * rowBytes;
    const rowEnd = rowStart + rowBytes;
    for (let i = rowStart; i < rowEnd; ) {
      if (currentBlockRem >= 4) {
        const take = Math.min(currentBlockRem, rowEnd - i);
        for (let k = 0; k < take; k++) {
          const b = rgba[i + k];
          out[pos++] = b;
          s1 += b;
          s2 += s1;
        }
        s1 %= 65521;
        s2 %= 65521;
        i += take;
        currentBlockRem -= take;
        remainingRaw -= take;
      } else {
        pushByte(rgba[i++]);
      }
    }
  }

  writeU32(pos, ((s2 << 16) | s1) >>> 0);
  pos += 4;
  writeU32(pos, crc32(idatStart + 4, 4 + idatPayloadLen));
  pos += 4;

  writeU32(pos, 0);
  out.set([73, 69, 78, 68], pos + 4);
  writeU32(pos + 8, crc32(pos + 4, 4));
  return out;
}
