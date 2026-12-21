/**
 * Off-thread Web Worker + OffscreenCanvas optical map & PNG baker.
 *
 * Generates the worker kernel directly from `createOpticalKernel()` so there is
 * zero duplicated Snell ray-tracing, SDF, EDT, or PNG encoding math between
 * the main thread and off-thread worker pool while remaining fully compatible
 * with ESM, CJS, and bundler/SSR environments.
 */

import { safeRevokeObjectUrl } from "./LruCache.ts";
import { createOpticalKernel, opticalKernel } from "./OpticalKernel.ts";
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

function buildWorkerSource(): string {
  return /* js */ `
"use strict";
const kernel = (${createOpticalKernel.toString()})();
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
  const bytes = kernel.encodeRgbaToPngBytes(imgData.data, imgData.width, imgData.height);
  return new Blob([bytes], { type: "image/png" });
}

self.onmessage = async (ev) => {
  const { id, job } = ev.data;
  try {
    const profile = kernel.calculateDisplacementMap1D(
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
      maps = kernel.bakeMask(srcData, job.W, job.H, job.bezelWidth, maxDisp, profile);
    } else if (job.shape === "circle") {
      maps = kernel.bakeCircle(job.W, job.H, job.bezelWidth, maxDisp, profile);
    } else if (job.shape === "pill") {
      maps = kernel.bakePill(job.W, job.H, job.bezelWidth, maxDisp, profile);
    } else {
      maps = kernel.bakeCard(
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
}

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
      const blob = new Blob([buildWorkerSource()], {
        type: "application/javascript",
      });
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
      return slot;
    } catch {
      this.disabled = true;
      return null;
    }
  }

  private pickSlot(): { slot: WorkerSlot; index: number } | null {
    if (this.disabled) return null;
    const targetSize = this.getTargetPoolSize();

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
 * Expose generated worker source for deterministic parity & bundle verification.
 */
export function getOpticalWorkerSource(): string {
  return buildWorkerSource();
}

/**
 * Encode raw RGBA pixel bytes into a valid PNG byte stream (delegates to shared
 * kernel with cached CRC-32 lookup table).
 */
export function encodeRgbaToPng(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): Uint8Array {
  return opticalKernel.encodeRgbaToPngBytes(rgba, width, height);
}
