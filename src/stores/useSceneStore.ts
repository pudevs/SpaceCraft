import { create } from 'zustand';
import type {
  CameraProjection,
  CameraPreset,
  CameraSettings,
  Dimensions3D,
  FurnitureInstance,
  Opening,
  OpeningType,
  OwnershipStatus,
  ProjectBudgetConfig,
  ProjectMetadata,
  RoomConfig,
  SceneDocument,
  ViewMode,
  WallId,
} from '@/types/scene';
import { CURRENT_SCHEMA_VERSION } from '@/schemas/sceneSchema';
import {
  createDefaultLivingRoomScene,
  createEmptyRoomScene,
  createGlbMixedBenchmarkScene,
  createStressBenchmarkScene,
  getCatalogItem,
} from '@/features/catalog/sampleCatalog';
import { clampOpeningToWall, getWallSpan } from '@/engine/geometry/roomGeometry';
import { clampFurnitureToRoom, getScaledDimensions } from '@/engine/geometry/furnitureBounds';
import { validateFurniturePlacement } from '@/engine/collision/collisionEngine';
import {
  cloneHistorySnapshot,
  createHistoryStack,
  recordHistoryTransition,
  stepRedo,
  stepUndo,
  type HistoryStackState,
  type SceneHistorySnapshot,
} from '@/engine/history/historyStack';
import { clampNumber } from '@/utils/units';
import { loadDraftFromLocalStorage } from '@/features/project/projectIO';

function createUniqueId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const DEFAULT_BUDGET: ProjectBudgetConfig = {
  targetAmount: null,
  currency: 'VND',
  includeOwnedInTotal: false,
};

function extractSnapshot(state: {
  metadata: ProjectMetadata;
  room: RoomConfig;
  furniture: FurnitureInstance[];
  budget?: ProjectBudgetConfig;
}): SceneHistorySnapshot {
  return cloneHistorySnapshot({
    projectName: state.metadata.name,
    room: state.room,
    furniture: state.furniture,
    budget: state.budget ?? DEFAULT_BUDGET,
  });
}

export type ParentRemovalMode = 'detach-to-floor' | 'delete-children';

interface SceneState {
  metadata: ProjectMetadata;
  room: RoomConfig;
  furniture: FurnitureInstance[];
  camera: CameraSettings;
  budget: ProjectBudgetConfig;
  selectedFurnitureId: string | null;
  lastSavedAt: string | null;
  isDirty: boolean;
  revision: number;

  // Undo/Redo domain history
  history: HistoryStackState;
  activeBatchStart: SceneHistorySnapshot | null;
  isApplyingHistory: boolean;

  // Project actions
  setProjectName: (name: string) => void;
  loadSceneDocument: (doc: SceneDocument, markSaved?: boolean) => void;
  resetToNewRoom: (width?: number, length?: number, height?: number) => void;
  loadDefaultLivingRoom: () => void;
  loadBenchmarkScene: () => void;
  loadGlbBenchmarkScene: () => void;
  markSaved: () => void;
  getSceneDocument: () => SceneDocument;

  // History actions
  undo: () => boolean;
  redo: () => boolean;
  clearHistory: () => void;
  beginHistoryBatch: () => void;
  commitHistoryBatch: () => void;
  cancelHistoryBatch: () => void;

  // Room actions
  updateRoom: (patch: Partial<Omit<RoomConfig, 'openings'>>) => void;
  addOpening: (type: OpeningType, wall: WallId) => void;
  updateOpening: (id: string, patch: Partial<Omit<Opening, 'id'>>) => void;
  removeOpening: (id: string) => void;

  // Furniture actions
  selectFurniture: (id: string | null) => void;
  addFurnitureFromCatalog: (catalogId: string) => FurnitureInstance | null;
  updateFurniture: (
    id: string,
    patch: Partial<Omit<FurnitureInstance, 'id' | 'catalogId'>>,
  ) => void;
  commitFurniturePlacement: (
    id: string,
    updates: Array<{
      id: string;
      position: [number, number, number];
      rotationY?: number;
      scale?: [number, number, number];
      surfaceType?: FurnitureInstance['surfaceType'];
      parentId?: string | null;
      hostWall?: WallId | null;
    }>,
  ) => void;
  resizeFurnitureDimensions: (id: string, dims: Partial<Dimensions3D>) => boolean;
  moveFurniture: (id: string, position: [number, number, number]) => void;
  rotateFurnitureBy: (id: string, deltaRadians: number) => void;
  toggleFurnitureLock: (id: string) => void;
  toggleFurnitureVisibility: (id: string) => void;
  duplicateFurniture: (id: string) => FurnitureInstance | null;
  removeFurniture: (id: string, childMode?: ParentRemovalMode) => void;
  clearFurniture: () => void;

  // Budget & Shopping List actions
  updateBudget: (patch: Partial<ProjectBudgetConfig>) => void;
  setGroupOwnership: (instanceIds: readonly string[], status: OwnershipStatus) => void;
  setGroupCustomPrice: (instanceIds: readonly string[], customPrice: number | null) => void;

  // Camera state
  setViewMode: (mode: ViewMode) => void;
  setProjection: (projection: CameraProjection) => void;
  setCameraPreset: (preset: CameraPreset) => void;
}

function getInitialScene(): SceneDocument {
  if (typeof window !== 'undefined') {
    const draft = loadDraftFromLocalStorage();
    if (draft) return draft;
  }
  return createDefaultLivingRoomScene();
}

const initialDoc = getInitialScene();

function recordIfAllowed(
  state: SceneState,
  prevSnapshot: SceneHistorySnapshot,
  nextSnapshot: SceneHistorySnapshot,
): HistoryStackState {
  if (state.isApplyingHistory || state.activeBatchStart !== null) {
    return state.history;
  }
  return recordHistoryTransition(state.history, prevSnapshot, nextSnapshot);
}

/** Propagates delta X/Y/Z and delta rotationY to any child objects resting on `parentId` */
function propagateDeltaToChildren(
  furniture: FurnitureInstance[],
  parentId: string,
  prevParent: FurnitureInstance,
  nextParent: FurnitureInstance,
): FurnitureInstance[] {
  const dx = nextParent.position[0] - prevParent.position[0];
  const dy = nextParent.position[1] - prevParent.position[1];
  const dz = nextParent.position[2] - prevParent.position[2];
  const dRot = nextParent.rotationY - prevParent.rotationY;
  const parentCatalog = getCatalogItem(nextParent.catalogId);
  const prevTop =
    prevParent.position[1] +
    (parentCatalog ? getScaledDimensions(parentCatalog.dimensions, prevParent.scale).height : 0);
  const nextTop =
    nextParent.position[1] +
    (parentCatalog ? getScaledDimensions(parentCatalog.dimensions, nextParent.scale).height : 0);
  const scaleTopDelta = nextTop - prevTop - dy;

  if (
    Math.abs(dx) < 1e-6 &&
    Math.abs(dy) < 1e-6 &&
    Math.abs(dz) < 1e-6 &&
    Math.abs(dRot) < 1e-6 &&
    Math.abs(scaleTopDelta) < 1e-6
  ) {
    return furniture;
  }

  const cos = Math.cos(dRot);
  const sin = Math.sin(dRot);

  return furniture.map((child) => {
    if (child.parentId !== parentId) return child;
    const relX = child.position[0] - prevParent.position[0];
    const relZ = child.position[2] - prevParent.position[2];
    const rotRelX = relX * cos + relZ * sin;
    const rotRelZ = -relX * sin + relZ * cos;

    // Maintain proportional elevation on shelf/tabletop if parent scaled vertically
    const relHeightRatio =
      parentCatalog && prevTop > prevParent.position[1] + 0.01
        ? (child.position[1] - prevParent.position[1]) / (prevTop - prevParent.position[1])
        : 1;
    const nextChildY =
      Math.abs(scaleTopDelta) > 1e-5
        ? nextParent.position[1] + relHeightRatio * (nextTop - nextParent.position[1])
        : child.position[1] + dy;

    return {
      ...child,
      position: [
        Number((nextParent.position[0] + rotRelX).toFixed(4)),
        Number(Math.max(0, nextChildY).toFixed(4)),
        Number((nextParent.position[2] + rotRelZ).toFixed(4)),
      ],
      rotationY: child.rotationY + dRot,
    };
  });
}

export const useSceneStore = create<SceneState>((set, get) => ({
  metadata: initialDoc.metadata,
  room: initialDoc.room,
  furniture: initialDoc.furniture,
  camera: initialDoc.camera,
  budget: initialDoc.budget ?? { ...DEFAULT_BUDGET },
  selectedFurnitureId: null,
  lastSavedAt: initialDoc.metadata.updatedAt,
  isDirty: false,
  revision: 0,

  history: createHistoryStack(),
  activeBatchStart: null,
  isApplyingHistory: false,

  setProjectName: (name) =>
    set((state) => {
      const trimmed = name.slice(0, 100);
      if (trimmed === state.metadata.name) return state;
      const prev = extractSnapshot(state);
      const nextMeta: ProjectMetadata = {
        ...state.metadata,
        name: trimmed,
        updatedAt: new Date().toISOString(),
      };
      const nextSnap: SceneHistorySnapshot = {
        projectName: trimmed,
        room: state.room,
        furniture: state.furniture,
        budget: state.budget,
      };
      return {
        metadata: nextMeta,
        history: recordIfAllowed(state, prev, nextSnap),
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  loadSceneDocument: (doc, markSaved = false) =>
    set((state) => ({
      metadata: doc.metadata,
      room: doc.room,
      furniture: doc.furniture,
      camera: doc.camera,
      budget: doc.budget ?? { ...DEFAULT_BUDGET },
      selectedFurnitureId: null,
      history: createHistoryStack(),
      activeBatchStart: null,
      isApplyingHistory: false,
      isDirty: !markSaved,
      lastSavedAt: markSaved ? doc.metadata.updatedAt : doc.metadata.updatedAt,
      revision: markSaved ? state.revision : state.revision + 1,
    })),

  resetToNewRoom: (width = 4.5, length = 4.0, height = 2.8) => {
    const doc = createEmptyRoomScene(width, length, height);
    set((state) => {
      const prev = extractSnapshot(state);
      const nextDoc: SceneDocument = {
        ...doc,
        metadata: {
          ...state.metadata,
          updatedAt: new Date().toISOString(),
        },
        budget: state.budget,
      };
      const nextSnap = extractSnapshot(nextDoc);
      return {
        metadata: nextDoc.metadata,
        room: nextDoc.room,
        furniture: nextDoc.furniture,
        camera: nextDoc.camera,
        selectedFurnitureId: null,
        history: recordIfAllowed(state, prev, nextSnap),
        activeBatchStart: null,
        isDirty: true,
        revision: state.revision + 1,
      };
    });
  },

  loadDefaultLivingRoom: () => {
    const doc = createDefaultLivingRoomScene();
    set((state) => ({
      metadata: {
        ...state.metadata,
        name: doc.metadata.name,
        updatedAt: new Date().toISOString(),
      },
      room: doc.room,
      furniture: doc.furniture,
      camera: doc.camera,
      budget: doc.budget ?? { ...DEFAULT_BUDGET },
      selectedFurnitureId: null,
      history: createHistoryStack(),
      activeBatchStart: null,
      isDirty: true,
      revision: state.revision + 1,
    }));
  },

  loadBenchmarkScene: () => {
    const doc = createStressBenchmarkScene();
    set((state) => ({
      metadata: {
        ...state.metadata,
        name: doc.metadata.name,
        updatedAt: new Date().toISOString(),
      },
      room: doc.room,
      furniture: doc.furniture,
      camera: doc.camera,
      budget: doc.budget ?? { ...DEFAULT_BUDGET },
      selectedFurnitureId: null,
      history: createHistoryStack(),
      activeBatchStart: null,
      isDirty: false,
      revision: state.revision,
    }));
  },

  loadGlbBenchmarkScene: () => {
    const doc = createGlbMixedBenchmarkScene();
    set((state) => ({
      metadata: {
        ...state.metadata,
        name: doc.metadata.name,
        updatedAt: new Date().toISOString(),
      },
      room: doc.room,
      furniture: doc.furniture,
      camera: doc.camera,
      budget: doc.budget ?? { ...DEFAULT_BUDGET },
      selectedFurnitureId: null,
      history: createHistoryStack(),
      activeBatchStart: null,
      isDirty: false,
      revision: state.revision,
    }));
  },

  markSaved: () =>
    set((state) => {
      const now = new Date().toISOString();
      return {
        metadata: { ...state.metadata, updatedAt: now },
        lastSavedAt: now,
        isDirty: false,
      };
    }),

  getSceneDocument: () => {
    const state = get();
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      metadata: state.metadata,
      room: state.room,
      furniture: state.furniture,
      camera: state.camera,
      budget: state.budget,
    };
  },

  undo: () => {
    const state = get();
    if (state.history.past.length === 0) return false;
    const current = extractSnapshot(state);
    const { stack, target } = stepUndo(state.history, current);
    if (!target) return false;

    const stillExists =
      state.selectedFurnitureId !== null &&
      target.furniture.some((f) => f.id === state.selectedFurnitureId);

    set({
      isApplyingHistory: true,
      history: stack,
      activeBatchStart: null,
      room: target.room,
      furniture: target.furniture,
      budget: target.budget ?? state.budget,
      metadata: {
        ...state.metadata,
        name: target.projectName,
        updatedAt: new Date().toISOString(),
      },
      selectedFurnitureId: stillExists ? state.selectedFurnitureId : null,
      isDirty: true,
      revision: state.revision + 1,
    });
    set({ isApplyingHistory: false });
    return true;
  },

  redo: () => {
    const state = get();
    if (state.history.future.length === 0) return false;
    const current = extractSnapshot(state);
    const { stack, target } = stepRedo(state.history, current);
    if (!target) return false;

    const stillExists =
      state.selectedFurnitureId !== null &&
      target.furniture.some((f) => f.id === state.selectedFurnitureId);

    set({
      isApplyingHistory: true,
      history: stack,
      activeBatchStart: null,
      room: target.room,
      furniture: target.furniture,
      budget: target.budget ?? state.budget,
      metadata: {
        ...state.metadata,
        name: target.projectName,
        updatedAt: new Date().toISOString(),
      },
      selectedFurnitureId: stillExists ? state.selectedFurnitureId : null,
      isDirty: true,
      revision: state.revision + 1,
    });
    set({ isApplyingHistory: false });
    return true;
  },

  clearHistory: () => set({ history: createHistoryStack(), activeBatchStart: null }),

  beginHistoryBatch: () =>
    set((state) => {
      if (state.activeBatchStart !== null) return state;
      return { activeBatchStart: extractSnapshot(state) };
    }),

  commitHistoryBatch: () =>
    set((state) => {
      if (!state.activeBatchStart) return state;
      const current = extractSnapshot(state);
      const nextHistory = recordHistoryTransition(state.history, state.activeBatchStart, current);
      return {
        history: nextHistory,
        activeBatchStart: null,
      };
    }),

  cancelHistoryBatch: () =>
    set((state) => {
      if (!state.activeBatchStart) return state;
      const snap = state.activeBatchStart;
      return {
        room: snap.room,
        furniture: snap.furniture,
        budget: snap.budget ?? state.budget,
        metadata: {
          ...state.metadata,
          name: snap.projectName,
          updatedAt: new Date().toISOString(),
        },
        activeBatchStart: null,
      };
    }),

  updateRoom: (patch) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const nextRoomBase: RoomConfig = {
        ...state.room,
        ...patch,
        width: clampNumber(patch.width ?? state.room.width, 1.8, 20),
        length: clampNumber(patch.length ?? state.room.length, 1.8, 20),
        height: clampNumber(patch.height ?? state.room.height, 2.0, 6.0),
        wallThickness: clampNumber(patch.wallThickness ?? state.room.wallThickness, 0.08, 0.4),
      };

      const clampedOpenings = nextRoomBase.openings.map((op) =>
        clampOpeningToWall(op, nextRoomBase),
      );

      // Keep floor furniture smoothly inside resized room bounds & adjust wall-mounted items
      const clampedFurniture: FurnitureInstance[] = state.furniture.map((inst): FurnitureInstance => {
        const item = getCatalogItem(inst.catalogId);
        if (!item) return inst;
        const dims = getScaledDimensions(item.dimensions, inst.scale);

        if (inst.surfaceType === 'wall' && inst.hostWall) {
          const halfW = nextRoomBase.width / 2;
          const halfL = nextRoomBase.length / 2;
          const maxY = Math.max(0.1, nextRoomBase.height - dims.height - 0.05);
          const nextY = clampNumber(inst.position[1], 0.1, maxY);
          const halfSpanX = Math.max(0, halfW - dims.width / 2 - 0.05);
          const halfSpanZ = Math.max(0, halfL - dims.width / 2 - 0.05);
          if (inst.hostWall === 'north') {
            return {
              ...inst,
              position: [clampNumber(inst.position[0], -halfSpanX, halfSpanX), nextY, -halfL + dims.depth / 2 + 0.005],
              rotationY: 0,
            };
          }
          if (inst.hostWall === 'south') {
            return {
              ...inst,
              position: [clampNumber(inst.position[0], -halfSpanX, halfSpanX), nextY, halfL - dims.depth / 2 - 0.005],
              rotationY: Math.PI,
            };
          }
          if (inst.hostWall === 'west') {
            return {
              ...inst,
              position: [-halfW + dims.depth / 2 + 0.005, nextY, clampNumber(inst.position[2], -halfSpanZ, halfSpanZ)],
              rotationY: Math.PI / 2,
            };
          }
          return {
            ...inst,
            position: [halfW - dims.depth / 2 - 0.005, nextY, clampNumber(inst.position[2], -halfSpanZ, halfSpanZ)],
            rotationY: -Math.PI / 2,
          };
        }

        if (inst.parentId) {
          return inst;
        }

        const clampedPos = clampFurnitureToRoom(inst.position, dims, inst.rotationY, nextRoomBase);
        return { ...inst, position: clampedPos };
      });

      const nextRoom: RoomConfig = { ...nextRoomBase, openings: clampedOpenings };
      const nextSnap: SceneHistorySnapshot = {
        projectName: state.metadata.name,
        room: nextRoom,
        furniture: clampedFurniture,
        budget: state.budget,
      };

      return {
        room: nextRoom,
        furniture: clampedFurniture,
        history: recordIfAllowed(state, prev, nextSnap),
        metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  addOpening: (type, wall) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const span = getWallSpan(state.room, wall);
      const defaultWidth = type === 'door' ? 0.9 : Math.min(1.5, Math.max(0.8, span * 0.35));
      const defaultHeight = type === 'door' ? Math.min(2.1, state.room.height - 0.25) : 1.35;
      const defaultSill = type === 'door' ? 0 : 0.78;
      const newOpening = clampOpeningToWall(
        {
          id: createUniqueId(type),
          type,
          wall,
          offsetFromStart: Math.max(0.2, (span - defaultWidth) / 2),
          width: defaultWidth,
          height: defaultHeight,
          sillHeight: defaultSill,
          ...(type === 'door'
            ? { hinge: 'left' as const, swing: 'inward' as const, openAngleDeg: 90 }
            : {}),
        },
        state.room,
      );

      const nextRoom: RoomConfig = {
        ...state.room,
        openings: [...state.room.openings, newOpening],
      };
      const nextSnap: SceneHistorySnapshot = {
        projectName: state.metadata.name,
        room: nextRoom,
        furniture: state.furniture,
        budget: state.budget,
      };

      return {
        room: nextRoom,
        history: recordIfAllowed(state, prev, nextSnap),
        metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  updateOpening: (id, patch) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const nextRoom: RoomConfig = {
        ...state.room,
        openings: state.room.openings.map((op) =>
          op.id === id ? clampOpeningToWall({ ...op, ...patch }, state.room) : op,
        ),
      };
      const nextSnap: SceneHistorySnapshot = {
        projectName: state.metadata.name,
        room: nextRoom,
        furniture: state.furniture,
        budget: state.budget,
      };
      return {
        room: nextRoom,
        history: recordIfAllowed(state, prev, nextSnap),
        metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  removeOpening: (id) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const nextRoom: RoomConfig = {
        ...state.room,
        openings: state.room.openings.filter((op) => op.id !== id),
      };
      const nextSnap: SceneHistorySnapshot = {
        projectName: state.metadata.name,
        room: nextRoom,
        furniture: state.furniture,
        budget: state.budget,
      };
      return {
        room: nextRoom,
        history: recordIfAllowed(state, prev, nextSnap),
        metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  selectFurniture: (id) => set({ selectedFurnitureId: id }),

  addFurnitureFromCatalog: (catalogId) => {
    const item = getCatalogItem(catalogId);
    if (!item) return null;

    const state = get();
    const prev = extractSnapshot(state);
    const offsetIndex = state.furniture.length % 5;
    const stagger = (offsetIndex - 2) * 0.22;

    let position: [number, number, number];
    let rotationY = 0;
    let surfaceType = item.placementSurface;
    let parentId: string | null = null;
    let hostWall: WallId | null = null;

    if (item.placementSurface === 'wall') {
      // Mount cleanly onto north interior wall by default
      const y = clampNumber(
        item.defaultElevation ?? 1.25,
        0.2,
        Math.max(0.2, state.room.height - item.dimensions.height - 0.1),
      );
      const x = clampNumber(
        stagger,
        -(state.room.width / 2 - item.dimensions.width / 2 - 0.1),
        state.room.width / 2 - item.dimensions.width / 2 - 0.1,
      );
      position = [x, y, -state.room.length / 2 + item.dimensions.depth / 2 + 0.005];
      rotationY = 0;
      hostWall = 'north';
    } else if (item.placementSurface === 'tabletop' || item.placementSurface === 'shelf') {
      // Automatically find a compatible supporting item in the room if available
      const allowed = item.allowedSurfaces ?? [item.placementSurface];
      const hostCandidate = state.furniture.find((f) => {
        if (f.visible === false) return false;
        const hostCat = getCatalogItem(f.catalogId);
        if (!hostCat?.supportSurface) return false;
        return allowed.includes(hostCat.supportSurface.type);
      });

      if (hostCandidate) {
        const hostCat = getCatalogItem(hostCandidate.catalogId)!;
        const hostDims = getScaledDimensions(hostCat.dimensions, hostCandidate.scale);
        const levels = hostCat.supportSurface!.normalizedLevels;
        const chosenRatio = levels[Math.min(2, levels.length - 1)] ?? 1.0;
        const supportY = hostCandidate.position[1] + hostDims.height * chosenRatio;
        position = [hostCandidate.position[0], Number(supportY.toFixed(3)), hostCandidate.position[2]];
        rotationY = hostCandidate.rotationY;
        parentId = hostCandidate.id;
        surfaceType = hostCat.supportSurface!.type;
      } else {
        position = clampFurnitureToRoom(
          [stagger, 0, stagger * 0.7],
          item.dimensions,
          0,
          state.room,
        );
      }
    } else {
      const candidateOffsets: Array<[number, number]> = [
        [0, 0],
        [stagger, stagger * 0.7],
        [-0.8, 0.5],
        [0.8, 0.5],
        [-0.8, -0.6],
        [0.8, -0.6],
        [0, 0.9],
        [0, -0.9],
        [-1.3, 0],
        [1.3, 0],
      ];

      position = clampFurnitureToRoom(
        [stagger, 0, stagger * 0.7],
        item.dimensions,
        0,
        state.room,
      );

      for (const [ox, oz] of candidateOffsets) {
        const trialPos = clampFurnitureToRoom([ox, 0, oz], item.dimensions, 0, state.room);
        const trialInst: FurnitureInstance = {
          id: '__trial__',
          catalogId: item.id,
          name: item.name,
          position: trialPos,
          rotationY: 0,
          scale: [1, 1, 1],
          color: item.defaultColor,
          surfaceType,
          parentId: null,
          hostWall: null,
        };
        const check = validateFurniturePlacement({
          candidate: trialInst,
          furniture: state.furniture,
          room: state.room,
          getCatalogItem,
        });
        if (check.severity !== 'invalid') {
          position = trialPos;
          break;
        }
      }
    }

    const instance: FurnitureInstance = {
      id: createUniqueId('furn'),
      catalogId: item.id,
      name: item.name,
      position,
      rotationY,
      scale: [1, 1, 1],
      color: item.defaultColor,
      locked: false,
      visible: true,
      surfaceType,
      parentId,
      hostWall,
    };

    const nextFurniture = [...state.furniture, instance];
    const nextSnap: SceneHistorySnapshot = {
      projectName: state.metadata.name,
      room: state.room,
      furniture: nextFurniture,
      budget: state.budget,
    };

    set({
      furniture: nextFurniture,
      selectedFurnitureId: instance.id,
      history: recordIfAllowed(state, prev, nextSnap),
      metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
      isDirty: true,
      revision: state.revision + 1,
    });

    return instance;
  },

  updateFurniture: (id, patch) =>
    set((state) => {
      const target = state.furniture.find((f) => f.id === id);
      if (!target) return state;

      // Respect locked state except when toggling lock or visibility or name
      const isTransformPatch =
        patch.position !== undefined ||
        patch.rotationY !== undefined ||
        patch.scale !== undefined ||
        patch.color !== undefined;
      if (target.locked && isTransformPatch && patch.locked !== false) {
        return state;
      }

      const prev = extractSnapshot(state);
      const item = getCatalogItem(target.catalogId);
      const canScale = item?.allowResize ?? false;

      const nextTarget: FurnitureInstance = {
        ...target,
        ...patch,
        scale:
          patch.scale && canScale
            ? [
                clampNumber(patch.scale[0], 0.4, 2.5),
                clampNumber(patch.scale[1], 0.4, 2.5),
                clampNumber(patch.scale[2], 0.4, 2.5),
              ]
            : target.scale,
      };

      if (item && nextTarget.surfaceType !== 'wall') {
        const dims = getScaledDimensions(item.dimensions, nextTarget.scale);
        const clampedXZ = clampFurnitureToRoom(
          nextTarget.position,
          dims,
          nextTarget.rotationY,
          state.room,
        );
        nextTarget.position = [
          clampedXZ[0],
          clampNumber(nextTarget.position[1], 0, Math.max(0, state.room.height - dims.height)),
          clampedXZ[2],
        ];
      }

      if (
        isTransformPatch &&
        (patch.position !== undefined || patch.rotationY !== undefined || patch.scale !== undefined)
      ) {
        const check = validateFurniturePlacement({
          candidate: nextTarget,
          furniture: state.furniture,
          room: state.room,
          getCatalogItem,
        });
        if (check.severity === 'invalid') {
          return state;
        }
      }

      let nextFurniture = state.furniture.map((inst) => (inst.id === id ? nextTarget : inst));
      nextFurniture = propagateDeltaToChildren(nextFurniture, id, target, nextTarget);

      const nextSnap: SceneHistorySnapshot = {
        projectName: state.metadata.name,
        room: state.room,
        furniture: nextFurniture,
        budget: state.budget,
      };

      return {
        furniture: nextFurniture,
        history: recordIfAllowed(state, prev, nextSnap),
        metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  commitFurniturePlacement: (id, updates) =>
    set((state) => {
      const target = state.furniture.find((f) => f.id === id);
      if (!target || target.locked) return state;

      const prev = extractSnapshot(state);
      const updateMap = new Map(updates.map((u) => [u.id, u]));

      const nextFurniture = state.furniture.map((inst) => {
        const u = updateMap.get(inst.id);
        if (!u) return inst;
        const item = getCatalogItem(inst.catalogId);
        const canScale = item?.allowResize ?? false;
        return {
          ...inst,
          position: u.position,
          rotationY: u.rotationY ?? inst.rotationY,
          scale: u.scale && canScale ? u.scale : inst.scale,
          surfaceType: u.surfaceType !== undefined ? u.surfaceType : inst.surfaceType,
          parentId: u.parentId !== undefined ? u.parentId : inst.parentId,
          hostWall: u.hostWall !== undefined ? u.hostWall : inst.hostWall,
        };
      });

      const nextSnap: SceneHistorySnapshot = {
        projectName: state.metadata.name,
        room: state.room,
        furniture: nextFurniture,
        budget: state.budget,
      };

      return {
        furniture: nextFurniture,
        history: recordIfAllowed(state, prev, nextSnap),
        metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  resizeFurnitureDimensions: (id, dims) => {
    const state = get();
    const target = state.furniture.find((f) => f.id === id);
    if (!target || target.locked) return false;
    const item = getCatalogItem(target.catalogId);
    if (!item || !item.allowResize) return false;

    const sx =
      dims.width !== undefined
        ? clampNumber(dims.width / item.dimensions.width, 0.4, 2.5)
        : target.scale[0];
    const sy =
      dims.height !== undefined
        ? clampNumber(dims.height / item.dimensions.height, 0.4, 2.5)
        : target.scale[1];
    const sz =
      dims.depth !== undefined
        ? clampNumber(dims.depth / item.dimensions.depth, 0.4, 2.5)
        : target.scale[2];

    get().updateFurniture(id, {
      scale: [Number(sx.toFixed(4)), Number(sy.toFixed(4)), Number(sz.toFixed(4))],
    });
    return true;
  },

  moveFurniture: (id, position) => {
    const target = get().furniture.find((f) => f.id === id);
    if (!target || target.locked) return;
    get().updateFurniture(id, { position });
  },

  rotateFurnitureBy: (id, deltaRadians) =>
    set((state) => {
      const target = state.furniture.find((f) => f.id === id);
      if (!target || target.locked || target.surfaceType === 'wall') return state;

      const prev = extractSnapshot(state);
      const nextRot = target.rotationY + deltaRadians;
      const item = getCatalogItem(target.catalogId);
      const clamped = item
        ? clampFurnitureToRoom(
            target.position,
            getScaledDimensions(item.dimensions, target.scale),
            nextRot,
            state.room,
          )
        : target.position;

      const nextTarget: FurnitureInstance = {
        ...target,
        rotationY: nextRot,
        position: [clamped[0], target.position[1], clamped[2]],
      };

      const check = validateFurniturePlacement({
        candidate: nextTarget,
        furniture: state.furniture,
        room: state.room,
        getCatalogItem,
      });
      if (check.severity === 'invalid') {
        return state;
      }

      let nextFurniture = state.furniture.map((inst) => (inst.id === id ? nextTarget : inst));
      nextFurniture = propagateDeltaToChildren(nextFurniture, id, target, nextTarget);

      const nextSnap: SceneHistorySnapshot = {
        projectName: state.metadata.name,
        room: state.room,
        furniture: nextFurniture,
        budget: state.budget,
      };

      return {
        furniture: nextFurniture,
        history: recordIfAllowed(state, prev, nextSnap),
        metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  toggleFurnitureLock: (id) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const nextFurniture = state.furniture.map((f) =>
        f.id === id ? { ...f, locked: !f.locked } : f,
      );
      const nextSnap: SceneHistorySnapshot = {
        projectName: state.metadata.name,
        room: state.room,
        furniture: nextFurniture,
        budget: state.budget,
      };
      return {
        furniture: nextFurniture,
        history: recordIfAllowed(state, prev, nextSnap),
        metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  toggleFurnitureVisibility: (id) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const target = state.furniture.find((f) => f.id === id);
      if (!target) return state;
      const nextVisible = target.visible === false;
      const nextFurniture = state.furniture.map((f) =>
        f.id === id || f.parentId === id ? { ...f, visible: nextVisible } : f,
      );
      const nextSnap: SceneHistorySnapshot = {
        projectName: state.metadata.name,
        room: state.room,
        furniture: nextFurniture,
        budget: state.budget,
      };
      return {
        furniture: nextFurniture,
        selectedFurnitureId:
          !nextVisible && state.selectedFurnitureId === id ? null : state.selectedFurnitureId,
        history: recordIfAllowed(state, prev, nextSnap),
        metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  duplicateFurniture: (id) => {
    const state = get();
    const source = state.furniture.find((f) => f.id === id);
    if (!source) return null;

    const prev = extractSnapshot(state);
    const item = getCatalogItem(source.catalogId);
    const dims = item
      ? getScaledDimensions(item.dimensions, source.scale)
      : { width: 1, depth: 1, height: 1 };

    let nextPos: [number, number, number];
    if (source.surfaceType === 'wall' && source.hostWall) {
      const shift = 0.35;
      if (source.hostWall === 'north' || source.hostWall === 'south') {
        const limit = Math.max(0, state.room.width / 2 - dims.width / 2 - 0.08);
        nextPos = [
          clampNumber(source.position[0] + shift, -limit, limit),
          source.position[1],
          source.position[2],
        ];
      } else {
        const limit = Math.max(0, state.room.length / 2 - dims.width / 2 - 0.08);
        nextPos = [
          source.position[0],
          source.position[1],
          clampNumber(source.position[2] + shift, -limit, limit),
        ];
      }
    } else if (source.parentId) {
      nextPos = [source.position[0] + 0.2, source.position[1], source.position[2] + 0.1];
    } else {
      nextPos = clampFurnitureToRoom(
        [source.position[0] + 0.35, source.position[1], source.position[2] + 0.35],
        dims,
        source.rotationY,
        state.room,
      );
      nextPos[1] = source.position[1];
    }

    const copy: FurnitureInstance = {
      ...source,
      id: createUniqueId('furn'),
      position: nextPos,
      locked: false,
      visible: true,
    };

    const nextFurniture = [...state.furniture, copy];
    const nextSnap: SceneHistorySnapshot = {
      projectName: state.metadata.name,
      room: state.room,
      furniture: nextFurniture,
      budget: state.budget,
    };

    set({
      furniture: nextFurniture,
      selectedFurnitureId: copy.id,
      history: recordIfAllowed(state, prev, nextSnap),
      metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
      isDirty: true,
      revision: state.revision + 1,
    });

    return copy;
  },

  removeFurniture: (id, childMode = 'detach-to-floor') =>
    set((state) => {
      const target = state.furniture.find((f) => f.id === id);
      if (!target || target.locked) return state;

      const prev = extractSnapshot(state);
      let nextFurniture: FurnitureInstance[];

      if (childMode === 'delete-children') {
        nextFurniture = state.furniture.filter((f) => f.id !== id && f.parentId !== id);
      } else {
        nextFurniture = state.furniture
          .filter((f) => f.id !== id)
          .map((f): FurnitureInstance => {
            if (f.parentId !== id) return f;
            // Drop supported child cleanly onto the floor instead of leaving it floating in mid-air
            return {
              ...f,
              parentId: null,
              surfaceType: 'floor',
              position: [f.position[0], 0, f.position[2]],
            };
          });
      }

      const nextSnap: SceneHistorySnapshot = {
        projectName: state.metadata.name,
        room: state.room,
        furniture: nextFurniture,
        budget: state.budget,
      };

      const selectedStillExists =
        state.selectedFurnitureId !== null &&
        nextFurniture.some((f) => f.id === state.selectedFurnitureId);

      return {
        furniture: nextFurniture,
        selectedFurnitureId: selectedStillExists ? state.selectedFurnitureId : null,
        history: recordIfAllowed(state, prev, nextSnap),
        metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  clearFurniture: () =>
    set((state) => {
      if (state.furniture.length === 0) return state;
      const prev = extractSnapshot(state);
      const remainingLocked = state.furniture.filter((f) => f.locked);
      const nextSnap: SceneHistorySnapshot = {
        projectName: state.metadata.name,
        room: state.room,
        furniture: remainingLocked,
        budget: state.budget,
      };
      return {
        furniture: remainingLocked,
        selectedFurnitureId: null,
        history: recordIfAllowed(state, prev, nextSnap),
        metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  updateBudget: (patch) =>
    set((state) => {
      const prev = extractSnapshot(state);
      const nextBudget: ProjectBudgetConfig = {
        ...state.budget,
        ...patch,
      };
      const nextSnap: SceneHistorySnapshot = {
        projectName: state.metadata.name,
        room: state.room,
        furniture: state.furniture,
        budget: nextBudget,
      };
      return {
        budget: nextBudget,
        history: recordIfAllowed(state, prev, nextSnap),
        metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  setGroupOwnership: (instanceIds, status) =>
    set((state) => {
      const idSet = new Set(instanceIds);
      if (idSet.size === 0) return state;
      const prev = extractSnapshot(state);
      const nextFurniture = state.furniture.map((inst) =>
        idSet.has(inst.id) ? { ...inst, ownershipStatus: status } : inst,
      );
      const nextSnap: SceneHistorySnapshot = {
        projectName: state.metadata.name,
        room: state.room,
        furniture: nextFurniture,
        budget: state.budget,
      };
      return {
        furniture: nextFurniture,
        history: recordIfAllowed(state, prev, nextSnap),
        metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  setGroupCustomPrice: (instanceIds, customPrice) =>
    set((state) => {
      const idSet = new Set(instanceIds);
      if (idSet.size === 0) return state;
      const prev = extractSnapshot(state);
      const cleanPrice =
        customPrice !== null && Number.isFinite(customPrice) ? Math.max(0, customPrice) : null;
      const nextFurniture = state.furniture.map((inst) =>
        idSet.has(inst.id) ? { ...inst, customPrice: cleanPrice } : inst,
      );
      const nextSnap: SceneHistorySnapshot = {
        projectName: state.metadata.name,
        room: state.room,
        furniture: nextFurniture,
        budget: state.budget,
      };
      return {
        furniture: nextFurniture,
        history: recordIfAllowed(state, prev, nextSnap),
        metadata: { ...state.metadata, updatedAt: new Date().toISOString() },
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  setViewMode: (viewMode) =>
    set((state) => ({
      camera: {
        ...state.camera,
        viewMode,
        preset: viewMode === '2d' ? 'top' : state.camera.preset === 'top' ? 'isometric' : state.camera.preset,
      },
    })),

  setProjection: (projection) =>
    set((state) => ({
      camera: { ...state.camera, projection },
    })),

  setCameraPreset: (preset) =>
    set((state) => ({
      camera: {
        ...state.camera,
        preset,
        viewMode: preset === 'top' ? state.camera.viewMode : '3d',
      },
    })),
}));
