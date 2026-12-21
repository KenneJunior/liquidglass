/**
 * Pure, DOM-free undo/redo snapshot history stack for tuning optical sliders,
 * toggles, and presets in the Liquid Glass playground.
 */

export interface OpticalSnapshot {
  vars: Record<string, string>;
  featureFlags: Record<string, boolean>;
  surfaceBg: string;
  surfaceBorder: string;
  presetKey?: string;
}

export interface TuningHistoryState<T> {
  past: T[];
  present: T | null;
  future: T[];
  maxSize: number;
}

export const DEFAULT_HISTORY_MAX_SIZE = 50;

export function cloneOpticalSnapshot(snap: OpticalSnapshot): OpticalSnapshot {
  return {
    vars: { ...snap.vars },
    featureFlags: { ...snap.featureFlags },
    surfaceBg: snap.surfaceBg,
    surfaceBorder: snap.surfaceBorder,
    presetKey: snap.presetKey,
  };
}

export function opticalSnapshotsEqual(
  a: OpticalSnapshot | null | undefined,
  b: OpticalSnapshot | null | undefined
): boolean {
  if (!a || !b) return a === b;
  if (a.surfaceBg !== b.surfaceBg || a.surfaceBorder !== b.surfaceBorder) {
    return false;
  }
  const aVarKeys = Object.keys(a.vars);
  const bVarKeys = Object.keys(b.vars);
  if (aVarKeys.length !== bVarKeys.length) return false;
  for (const k of aVarKeys) {
    if (a.vars[k] !== b.vars[k]) return false;
  }
  const aFlagKeys = Object.keys(a.featureFlags);
  const bFlagKeys = Object.keys(b.featureFlags);
  if (aFlagKeys.length !== bFlagKeys.length) return false;
  for (const k of aFlagKeys) {
    if (Boolean(a.featureFlags[k]) !== Boolean(b.featureFlags[k])) return false;
  }
  return true;
}

export function createTuningHistory<T>(
  initial: T | null = null,
  maxSize: number = DEFAULT_HISTORY_MAX_SIZE
): TuningHistoryState<T> {
  return {
    past: [],
    present: initial,
    future: [],
    maxSize: Math.max(2, Math.floor(maxSize)),
  };
}

export function pushHistorySnapshot<T>(
  state: TuningHistoryState<T>,
  next: T,
  isEqual: (a: T, b: T) => boolean = (a, b) => a === b
): TuningHistoryState<T> {
  if (state.present === null) {
    return { ...state, present: next, future: [] };
  }
  if (isEqual(state.present, next)) {
    return state;
  }
  const nextPast = [...state.past, state.present];
  const overflow = nextPast.length - state.maxSize;
  const trimmedPast = overflow > 0 ? nextPast.slice(overflow) : nextPast;
  return {
    ...state,
    past: trimmedPast,
    present: next,
    future: [],
  };
}

export function undoHistory<T>(
  state: TuningHistoryState<T>
): { state: TuningHistoryState<T>; snapshot: T | null } {
  if (state.past.length === 0 || state.present === null) {
    return { state, snapshot: null };
  }
  const prev = state.past[state.past.length - 1];
  const nextPast = state.past.slice(0, -1);
  return {
    state: {
      ...state,
      past: nextPast,
      present: prev,
      future: [state.present, ...state.future],
    },
    snapshot: prev,
  };
}

export function redoHistory<T>(
  state: TuningHistoryState<T>
): { state: TuningHistoryState<T>; snapshot: T | null } {
  if (state.future.length === 0) {
    return { state, snapshot: null };
  }
  const next = state.future[0];
  const nextFuture = state.future.slice(1);
  const nextPast =
    state.present !== null ? [...state.past, state.present] : state.past;
  return {
    state: {
      ...state,
      past: nextPast,
      present: next,
      future: nextFuture,
    },
    snapshot: next,
  };
}

export function getHistoryStats<T>(state: TuningHistoryState<T>): {
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
} {
  return {
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    undoCount: state.past.length,
    redoCount: state.future.length,
  };
}
