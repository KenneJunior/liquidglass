/**
 * Single-source, zero-DOM optical math, SDF ray-tracing, EDT distance-field,
 * and pure-JS PNG encoding kernel.
 *
 * All helpers live inside `createOpticalKernel()` with zero external references
 * so the exact same implementation powers:
 *   1. Main-thread fallback baking (`MathUtils` & `encodeRgbaToPng`)
 *   2. Off-thread Web Worker baking (`OpticalWorker` via `createOpticalKernel.toString()`)
 *
 * Keeping the factory self-contained guarantees ESM/CJS/minifier safety across
 * downstream bundlers with zero duplicated math.
 */

export interface RgbaImageLike {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface OpticalKernel {
  clamp: (v: number, lo: number, hi: number) => number;
  smoothstep: (e0: number, e1: number, x: number) => number;
  calculateDisplacementMap1D: (
    gt: number,
    bw: number,
    ri: number,
    samples?: number,
    curvature?: number
  ) => Float32Array;
  sampleProfile: (profile: Float32Array, edgeDist: number, bw: number) => number;
  ignTriangular: (x: number, y: number) => number;
  writeDispPixel: (
    data: Uint8ClampedArray,
    idx: number,
    inx: number,
    iny: number,
    dVal: number,
    safeMaxD: number,
    op: number,
    px: number,
    py: number
  ) => void;
  writeDirectionalSpecPixel: (
    data: Uint8ClampedArray,
    idx: number,
    onx: number,
    ony: number,
    edgeDist: number,
    rimWidth: number,
    op: number,
    cornerBoost: number
  ) => void;
  computeAlphaDistanceField: (
    srcData: Uint8ClampedArray,
    W: number,
    H: number
  ) => Float32Array;
  bakeCircle: (
    W: number,
    H: number,
    bw: number,
    maxDisp: number,
    profile: Float32Array
  ) => { disp: RgbaImageLike; spec: RgbaImageLike };
  bakePill: (
    W: number,
    H: number,
    bw: number,
    maxDisp: number,
    profile: Float32Array
  ) => { disp: RgbaImageLike; spec: RgbaImageLike };
  bakeCard: (
    W: number,
    H: number,
    rad: number,
    bw: number,
    maxDisp: number,
    profile: Float32Array,
    cornerSmoothing: number
  ) => { disp: RgbaImageLike; spec: RgbaImageLike };
  bakeMask: (
    srcData: Uint8ClampedArray,
    W: number,
    H: number,
    bw: number,
    maxDisp: number,
    profile: Float32Array
  ) => { disp: RgbaImageLike; spec: RgbaImageLike };
  pngCrc32: (bytes: Uint8Array, start: number, length: number) => number;
  encodeRgbaToPngBytes: (
    rgba: Uint8ClampedArray | Uint8Array,
    width: number,
    height: number
  ) => Uint8Array;
}

export function createOpticalKernel(): OpticalKernel {
  const PNG_CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    PNG_CRC_TABLE[n] = c >>> 0;
  }

  let edtCap = 0;
  let edtF = new Float32Array(0);
  let edtOut = new Float32Array(0);
  let edtV = new Int32Array(0);
  let edtZ = new Float32Array(0);

  function ensureEdtScratch(maxDim: number): void {
    if (maxDim <= edtCap) return;
    edtCap = maxDim;
    edtF = new Float32Array(maxDim);
    edtOut = new Float32Array(maxDim);
    edtV = new Int32Array(maxDim);
    edtZ = new Float32Array(maxDim + 1);
  }

  function makeImage(W: number, H: number, fillNeutralDisp: boolean): RgbaImageLike {
    const img: RgbaImageLike =
      typeof ImageData !== "undefined"
        ? new ImageData(W, H)
        : { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) };
    if (fillNeutralDisp) {
      new Uint32Array(img.data.buffer).fill(0xff808080);
    }
    return img;
  }

  function clamp(v: number, lo: number, hi: number): number {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(e0: number, e1: number, x: number): number {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function calculateDisplacementMap1D(
    gt: number,
    bw: number,
    ri: number,
    samples = 128,
    curvature = 4
  ): Float32Array {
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

  function sampleProfile(profile: Float32Array, edgeDist: number, bw: number): number {
    const profileLen = profile.length - 1;
    const exactIdx = clamp(edgeDist / Math.max(1, bw), 0, 1) * profileLen;
    const idxLow = Math.floor(exactIdx);
    const idxHigh = Math.min(idxLow + 1, profileLen);
    const frac = exactIdx - idxLow;
    return profile[idxLow] * (1 - frac) + profile[idxHigh] * frac;
  }

  function ignTriangular(x: number, y: number): number {
    const f1 = (0.06711056 * x + 0.00583715 * y) % 1;
    const n1 = (52.9829189 * f1) % 1;
    const f2 = (0.06711056 * (x + 17) + 0.00583715 * (y + 31)) % 1;
    const n2 = (52.9829189 * f2) % 1;
    return (n1 + n2 - 1) * 0.5;
  }

  function writeDispPixel(
    data: Uint8ClampedArray,
    idx: number,
    inx: number,
    iny: number,
    dVal: number,
    safeMaxD: number,
    op: number,
    px: number,
    py: number
  ): void {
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

  function writeDirectionalSpecPixel(
    data: Uint8ClampedArray,
    idx: number,
    onx: number,
    ony: number,
    edgeDist: number,
    rimWidth: number,
    op: number,
    cornerBoost: number
  ): void {
    const t = clamp(1 - edgeDist / rimWidth, 0, 1);
    const fresnel = Math.min(1, Math.pow(t, 2.25) * cornerBoost);
    data[idx] = Math.min(255, Math.round(255 * fresnel * (0.5 + 0.5 * onx)));
    data[idx + 1] = Math.min(255, Math.round(255 * fresnel * (0.5 + 0.5 * ony)));
    data[idx + 2] = Math.min(255, Math.round(255 * fresnel));
    data[idx + 3] = Math.min(255, Math.round(255 * op));
  }

  function edt1D(
    f: Float32Array,
    out: Float32Array,
    n: number,
    v: Int32Array,
    z: Float32Array
  ): void {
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

  function computeAlphaDistanceField(
    srcData: Uint8ClampedArray,
    W: number,
    H: number
  ): Float32Array {
    const INF = 1e12;
    const size = W * H;
    const dist = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      dist[i] = srcData[i * 4 + 3] >= 128 ? INF : 0;
    }
    ensureEdtScratch(Math.max(W, H));

    for (let x = 0; x < W; x++) {
      for (let y = 0; y < H; y++) edtF[y] = dist[y * W + x];
      edt1D(edtF, edtOut, H, edtV, edtZ);
      for (let y = 0; y < H; y++) dist[y * W + x] = edtOut[y];
    }
    for (let y = 0; y < H; y++) {
      const rowOff = y * W;
      for (let x = 0; x < W; x++) edtF[x] = dist[rowOff + x];
      edt1D(edtF, edtOut, W, edtV, edtZ);
      for (let x = 0; x < W; x++) {
        const rawDist = Math.sqrt(edtOut[x]);
        const borderDist = Math.min(x + 0.5, W - x - 0.5, y + 0.5, H - y - 0.5);
        const a = srcData[(rowOff + x) * 4 + 3];
        const subPixelBias = a > 0 && a < 255 ? (a / 255 - 0.5) * 0.65 : 0;
        dist[rowOff + x] = Math.max(0, Math.min(rawDist, borderDist) + subPixelBias);
      }
    }
    return dist;
  }

  function bakeCircle(
    W: number,
    H: number,
    bw: number,
    maxDisp: number,
    profile: Float32Array
  ): { disp: RgbaImageLike; spec: RgbaImageLike } {
    const disp = makeImage(W, H, true);
    const spec = makeImage(W, H, false);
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

  function bakePill(
    W: number,
    H: number,
    bw: number,
    maxDisp: number,
    profile: Float32Array
  ): { disp: RgbaImageLike; spec: RgbaImageLike } {
    const disp = makeImage(W, H, true);
    const spec = makeImage(W, H, false);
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

  function bakeCard(
    W: number,
    H: number,
    rad: number,
    bw: number,
    maxDisp: number,
    profile: Float32Array,
    cornerSmoothing: number
  ): { disp: RgbaImageLike; spec: RgbaImageLike } {
    const disp = makeImage(W, H, true);
    const spec = makeImage(W, H, false);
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

  function bakeMask(
    srcData: Uint8ClampedArray,
    W: number,
    H: number,
    bw: number,
    maxDisp: number,
    profile: Float32Array
  ): { disp: RgbaImageLike; spec: RgbaImageLike } {
    const disp = makeImage(W, H, true);
    const spec = makeImage(W, H, false);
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

  function pngCrc32(bytes: Uint8Array, start: number, length: number): number {
    let c = 0xffffffff;
    const end = start + length;
    for (let i = start; i < end; i++) {
      c = PNG_CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function writeU32BE(buf: Uint8Array, offset: number, val: number): void {
    buf[offset] = (val >>> 24) & 0xff;
    buf[offset + 1] = (val >>> 16) & 0xff;
    buf[offset + 2] = (val >>> 8) & 0xff;
    buf[offset + 3] = val & 0xff;
  }

  function encodeRgbaToPngBytes(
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

    out.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
    let pos = 8;

    writeU32BE(out, pos, 13);
    out.set([73, 72, 68, 82], pos + 4);
    writeU32BE(out, pos + 8, width);
    writeU32BE(out, pos + 12, height);
    out[pos + 16] = 8;
    out[pos + 17] = 6;
    out[pos + 18] = 0;
    out[pos + 19] = 0;
    out[pos + 20] = 0;
    writeU32BE(out, pos + 21, pngCrc32(out, pos + 4, 17));
    pos += 25;

    const idatStart = pos;
    writeU32BE(out, pos, idatPayloadLen);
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

    writeU32BE(out, pos, ((s2 << 16) | s1) >>> 0);
    pos += 4;
    writeU32BE(out, pos, pngCrc32(out, idatStart + 4, 4 + idatPayloadLen));
    pos += 4;

    writeU32BE(out, pos, 0);
    out.set([73, 69, 78, 68], pos + 4);
    writeU32BE(out, pos + 8, pngCrc32(out, pos + 4, 4));
    return out;
  }

  return {
    clamp,
    smoothstep,
    calculateDisplacementMap1D,
    sampleProfile,
    ignTriangular,
    writeDispPixel,
    writeDirectionalSpecPixel,
    computeAlphaDistanceField,
    bakeCircle,
    bakePill,
    bakeCard,
    bakeMask,
    pngCrc32,
    encodeRgbaToPngBytes,
  };
}

export const opticalKernel: OpticalKernel = createOpticalKernel();
