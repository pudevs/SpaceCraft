import type { FurnitureInstance, ProjectBudgetConfig, RoomConfig } from '@/types/scene';

/**
 * Pure domain snapshot for Undo/Redo history.
 * Strictly excludes transient editor state (selection, camera orbit, Three.js refs).
 */
export interface SceneHistorySnapshot {
  projectName: string;
  room: RoomConfig;
  furniture: FurnitureInstance[];
  budget?: ProjectBudgetConfig;
}

export interface HistoryStackState {
  past: SceneHistorySnapshot[];
  future: SceneHistorySnapshot[];
  maxEntries: number;
}

export const DEFAULT_HISTORY_LIMIT = 50;

export function cloneHistorySnapshot(snapshot: SceneHistorySnapshot): SceneHistorySnapshot {
  return {
    projectName: snapshot.projectName,
    room: {
      ...snapshot.room,
      openings: snapshot.room.openings.map((op) => ({ ...op })),
    },
    furniture: snapshot.furniture.map((inst) => ({
      ...inst,
      position: [inst.position[0], inst.position[1], inst.position[2]],
      scale: [inst.scale[0], inst.scale[1], inst.scale[2]],
    })),
    ...(snapshot.budget ? { budget: { ...snapshot.budget } } : {}),
  };
}

function numbersClose(a: number, b: number, eps = 1e-5): boolean {
  return Math.abs(a - b) <= eps;
}

/**
 * Fast deterministic structural equality check so non-mutating gestures
 * (e.g. clicking without moving, entering identical value) never pollute Undo history.
 */
export function snapshotsAreEqual(a: SceneHistorySnapshot, b: SceneHistorySnapshot): boolean {
  if (a.projectName !== b.projectName) return false;
  if (
    !numbersClose(a.room.width, b.room.width) ||
    !numbersClose(a.room.length, b.room.length) ||
    !numbersClose(a.room.height, b.room.height) ||
    !numbersClose(a.room.wallThickness, b.room.wallThickness) ||
    a.room.wallColor !== b.room.wallColor ||
    a.room.wallMaterial !== b.room.wallMaterial ||
    !numbersClose(a.room.wallRoughness ?? 0.88, b.room.wallRoughness ?? 0.88) ||
    !numbersClose(a.room.wallTextureRepeat ?? 1, b.room.wallTextureRepeat ?? 1) ||
    a.room.floorColor !== b.room.floorColor ||
    a.room.floorMaterial !== b.room.floorMaterial ||
    !numbersClose(a.room.floorRoughness ?? 0.74, b.room.floorRoughness ?? 0.74) ||
    !numbersClose(a.room.floorTextureRepeat ?? 1, b.room.floorTextureRepeat ?? 1) ||
    (a.room.lightingPreset ?? 'neutral-daylight') !== (b.room.lightingPreset ?? 'neutral-daylight')
  ) {
    return false;
  }

  const ba = a.budget;
  const bb = b.budget;
  if (
    (ba?.targetAmount ?? null) !== (bb?.targetAmount ?? null) ||
    (ba?.currency ?? 'VND') !== (bb?.currency ?? 'VND') ||
    Boolean(ba?.includeOwnedInTotal) !== Boolean(bb?.includeOwnedInTotal)
  ) {
    return false;
  }

  if (a.room.openings.length !== b.room.openings.length) return false;
  for (let i = 0; i < a.room.openings.length; i++) {
    const oa = a.room.openings[i];
    const ob = b.room.openings[i];
    if (!oa || !ob) return false;
    if (
      oa.id !== ob.id ||
      oa.type !== ob.type ||
      oa.wall !== ob.wall ||
      !numbersClose(oa.offsetFromStart, ob.offsetFromStart) ||
      !numbersClose(oa.width, ob.width) ||
      !numbersClose(oa.height, ob.height) ||
      !numbersClose(oa.sillHeight, ob.sillHeight) ||
      (oa.hinge ?? 'left') !== (ob.hinge ?? 'left') ||
      (oa.swing ?? 'inward') !== (ob.swing ?? 'inward') ||
      !numbersClose(oa.openAngleDeg ?? 90, ob.openAngleDeg ?? 90)
    ) {
      return false;
    }
  }

  if (a.furniture.length !== b.furniture.length) return false;
  for (let i = 0; i < a.furniture.length; i++) {
    const fa = a.furniture[i];
    const fb = b.furniture[i];
    if (!fa || !fb) return false;
    if (
      fa.id !== fb.id ||
      fa.catalogId !== fb.catalogId ||
      fa.name !== fb.name ||
      fa.color !== fb.color ||
      !numbersClose(fa.rotationY, fb.rotationY) ||
      !numbersClose(fa.position[0], fb.position[0]) ||
      !numbersClose(fa.position[1], fb.position[1]) ||
      !numbersClose(fa.position[2], fb.position[2]) ||
      !numbersClose(fa.scale[0], fb.scale[0]) ||
      !numbersClose(fa.scale[1], fb.scale[1]) ||
      !numbersClose(fa.scale[2], fb.scale[2]) ||
      Boolean(fa.locked) !== Boolean(fb.locked) ||
      (fa.visible ?? true) !== (fb.visible ?? true) ||
      (fa.surfaceType ?? 'floor') !== (fb.surfaceType ?? 'floor') ||
      (fa.parentId ?? null) !== (fb.parentId ?? null) ||
      (fa.hostWall ?? null) !== (fb.hostWall ?? null) ||
      (fa.ownershipStatus ?? 'planned') !== (fb.ownershipStatus ?? 'planned') ||
      (fa.customPrice ?? null) !== (fb.customPrice ?? null)
    ) {
      return false;
    }
  }

  return true;
}

export function createHistoryStack(maxEntries = DEFAULT_HISTORY_LIMIT): HistoryStackState {
  return {
    past: [],
    future: [],
    maxEntries,
  };
}

/**
 * Records `previous` into `past` ONLY if `next` actually differs,
 * enforces `maxEntries` cap, and clears `future` redo history.
 */
export function recordHistoryTransition(
  stack: HistoryStackState,
  previous: SceneHistorySnapshot,
  next: SceneHistorySnapshot,
): HistoryStackState {
  if (snapshotsAreEqual(previous, next)) {
    return stack;
  }

  const clonedPrev = cloneHistorySnapshot(previous);
  const nextPast = [...stack.past, clonedPrev];
  if (nextPast.length > stack.maxEntries) {
    nextPast.splice(0, nextPast.length - stack.maxEntries);
  }

  return {
    past: nextPast,
    future: [],
    maxEntries: stack.maxEntries,
  };
}

export function stepUndo(
  stack: HistoryStackState,
  current: SceneHistorySnapshot,
): { stack: HistoryStackState; target: SceneHistorySnapshot | null } {
  if (stack.past.length === 0) {
    return { stack, target: null };
  }

  const previous = stack.past[stack.past.length - 1];
  if (!previous) {
    return { stack, target: null };
  }

  const nextPast = stack.past.slice(0, -1);
  const nextFuture = [cloneHistorySnapshot(current), ...stack.future].slice(0, stack.maxEntries);

  return {
    stack: {
      past: nextPast,
      future: nextFuture,
      maxEntries: stack.maxEntries,
    },
    target: cloneHistorySnapshot(previous),
  };
}

export function stepRedo(
  stack: HistoryStackState,
  current: SceneHistorySnapshot,
): { stack: HistoryStackState; target: SceneHistorySnapshot | null } {
  if (stack.future.length === 0) {
    return { stack, target: null };
  }

  const next = stack.future[0];
  if (!next) {
    return { stack, target: null };
  }

  const nextFuture = stack.future.slice(1);
  const nextPast = [...stack.past, cloneHistorySnapshot(current)].slice(-stack.maxEntries);

  return {
    stack: {
      past: nextPast,
      future: nextFuture,
      maxEntries: stack.maxEntries,
    },
    target: cloneHistorySnapshot(next),
  };
}
