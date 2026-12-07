import type {
  CatalogItem,
  FurnitureCategory,
  FurnitureInstance,
  SceneDocument,
} from '@/types/scene';
import { CURRENT_SCHEMA_VERSION } from '@/schemas/sceneSchema';
import rawCatalogData from '@/features/catalog/catalogData.json';

export const CATEGORY_LABELS: Record<FurnitureCategory, string> = {
  sofa: 'Sofas & Seating',
  bed: 'Beds',
  table: 'Tables',
  desk: 'Desks',
  chair: 'Chairs',
  storage: 'Storage',
  lighting: 'Lighting',
  rug: 'Rugs',
  plant: 'Plants',
  decor: 'Decor & Tech',
};

export const SAMPLE_CATALOG: readonly CatalogItem[] = rawCatalogData as unknown as readonly CatalogItem[];

const CATALOG_MAP = new Map<string, CatalogItem>(SAMPLE_CATALOG.map((item) => [item.id, item]));

export function getCatalogItem(catalogId: string): CatalogItem | undefined {
  return CATALOG_MAP.get(catalogId);
}

export function createDefaultLivingRoomScene(): SceneDocument {
  const now = new Date().toISOString();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    metadata: {
      id: 'project-villa-living',
      name: 'Villa Living Room',
      createdAt: now,
      updatedAt: now,
    },
    room: {
      width: 5.0,
      length: 4.2,
      height: 2.8,
      wallThickness: 0.14,
      wallColor: '#EFECE6',
      wallMaterial: 'matte-plaster',
      floorColor: '#C69F73',
      floorMaterial: 'oak-parquet',
      openings: [
        {
          id: 'open-win-west',
          type: 'window',
          wall: 'west',
          offsetFromStart: 1.0,
          width: 2.1,
          height: 1.55,
          sillHeight: 0.72,
        },
        {
          id: 'open-win-north',
          type: 'window',
          wall: 'north',
          offsetFromStart: 2.55,
          width: 1.7,
          height: 1.55,
          sillHeight: 0.72,
        },
        {
          id: 'open-door-east',
          type: 'door',
          wall: 'east',
          offsetFromStart: 2.8,
          width: 0.9,
          height: 2.12,
          sillHeight: 0,
          hinge: 'left',
          swing: 'inward',
          openAngleDeg: 90,
        },
      ],
    },
    furniture: [
      {
        id: 'furn-rug-1',
        catalogId: 'sim-area-rug',
        name: 'Woven Area Rug',
        position: [-0.35, 0, 0.25],
        rotationY: 0,
        scale: [1, 1, 1],
        color: '#DDD4C7',
        locked: false,
        visible: true,
        surfaceType: 'rug',
        parentId: null,
        hostWall: null,
      },
      {
        id: 'furn-sofa-1',
        catalogId: 'sim-sofa-3seat',
        name: 'Nordic 3-Seat Sofa',
        position: [-0.45, 0, -1.25],
        rotationY: 0,
        scale: [1, 1, 1],
        color: '#63756C',
        locked: false,
        visible: true,
        surfaceType: 'floor',
        parentId: null,
        hostWall: null,
      },
      {
        id: 'furn-table-1',
        catalogId: 'sim-coffee-table',
        name: 'Organic Coffee Table',
        position: [-0.35, 0, 0.15],
        rotationY: 0,
        scale: [1, 1, 1],
        color: '#E5DDD0',
        locked: false,
        visible: true,
        surfaceType: 'floor',
        parentId: null,
        hostWall: null,
      },
      {
        id: 'furn-chair-1',
        catalogId: 'sim-armchair',
        name: 'Lounge Armchair',
        position: [1.35, 0, 0.1],
        rotationY: -Math.PI / 2.3,
        scale: [1, 1, 1],
        color: '#5B6B62',
        locked: false,
        visible: true,
        surfaceType: 'floor',
        parentId: null,
        hostWall: null,
      },
      {
        id: 'furn-shelf-1',
        catalogId: 'sim-bookshelf',
        name: 'Open Bookshelf',
        position: [-2.18, 0, -1.62],
        rotationY: Math.PI / 2,
        scale: [1, 1, 1],
        color: '#BA946D',
        locked: false,
        visible: true,
        surfaceType: 'floor',
        parentId: null,
        hostWall: null,
      },
      {
        id: 'furn-lamp-1',
        catalogId: 'sim-floor-lamp',
        name: 'Arc Floor Lamp',
        position: [1.2, 0, -1.52],
        rotationY: 0,
        scale: [1, 1, 1],
        color: '#2E3436',
        locked: false,
        visible: true,
        surfaceType: 'floor',
        parentId: null,
        hostWall: null,
      },
      {
        id: 'furn-plant-1',
        catalogId: 'sim-potted-plant',
        name: 'Indoor Ficus Plant',
        position: [-1.95, 0, 1.48],
        rotationY: 0.4,
        scale: [1, 1, 1],
        color: '#4E7553',
        locked: false,
        visible: true,
        surfaceType: 'floor',
        parentId: null,
        hostWall: null,
      },
    ],
    camera: {
      preset: 'isometric',
      viewMode: '3d',
      projection: 'perspective',
    },
  };
}

export function createEmptyRoomScene(
  width = 4.5,
  length = 4.0,
  height = 2.8,
  name = 'Untitled Room',
): SceneDocument {
  const now = new Date().toISOString();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    metadata: {
      id: `project-${Date.now()}`,
      name,
      createdAt: now,
      updatedAt: now,
    },
    room: {
      width,
      length,
      height,
      wallThickness: 0.14,
      wallColor: '#F1EEE9',
      wallMaterial: 'matte-plaster',
      floorColor: '#C9A782',
      floorMaterial: 'light-oak',
      openings: [
        {
          id: `open-door-${Date.now()}`,
          type: 'door',
          wall: 'south',
          offsetFromStart: Math.max(0.3, width / 2 - 0.45),
          width: 0.9,
          height: 2.1,
          sillHeight: 0,
          hinge: 'left',
          swing: 'inward',
          openAngleDeg: 90,
        },
      ],
    },
    furniture: [],
    camera: {
      preset: 'isometric',
      viewMode: '3d',
      projection: 'perspective',
    },
  };
}

/**
 * Deterministic 36-item procedural stress benchmark scene.
 */
export function createStressBenchmarkScene(): SceneDocument {
  const now = new Date().toISOString();
  const roomW = 10.0;
  const roomL = 8.0;
  const benchmarkKinds = [
    'sim-sofa-3seat',
    'sim-armchair',
    'sim-coffee-table',
    'sim-work-desk',
    'sim-studio-chair',
    'sim-bookshelf',
    'sim-floor-lamp',
    'sim-potted-plant',
    'sim-wardrobe',
  ];

  const furniture: FurnitureInstance[] = [];
  const cols = 6;
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const catalogId = benchmarkKinds[idx % benchmarkKinds.length] ?? 'sim-armchair';
      const item = getCatalogItem(catalogId);
      const x = -roomW / 2 + 1.15 + c * ((roomW - 2.3) / (cols - 1));
      const z = -roomL / 2 + 1.15 + r * ((roomL - 2.3) / (rows - 1));
      furniture.push({
        id: `bench-${idx + 1}`,
        catalogId,
        name: `${item?.name ?? 'Item'} #${idx + 1}`,
        position: [Number(x.toFixed(2)), 0, Number(z.toFixed(2))],
        rotationY: ((idx % 4) * Math.PI) / 2,
        scale: [1, 1, 1],
        color: item?.defaultColor ?? '#6B7C73',
        locked: false,
        visible: true,
        surfaceType: 'floor',
        parentId: null,
        hostWall: null,
      });
    }
  }

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    metadata: {
      id: 'benchmark-36-items',
      name: 'Performance Benchmark (36 Items)',
      createdAt: now,
      updatedAt: now,
    },
    room: {
      width: roomW,
      length: roomL,
      height: 3.0,
      wallThickness: 0.14,
      wallColor: '#EFECE6',
      wallMaterial: 'matte-plaster',
      floorColor: '#C69F73',
      floorMaterial: 'oak-parquet',
      openings: [
        {
          id: 'bench-win-1',
          type: 'window',
          wall: 'north',
          offsetFromStart: 1.5,
          width: 2.2,
          height: 1.6,
          sillHeight: 0.7,
        },
        {
          id: 'bench-win-2',
          type: 'window',
          wall: 'north',
          offsetFromStart: 6.0,
          width: 2.2,
          height: 1.6,
          sillHeight: 0.7,
        },
        {
          id: 'bench-door-1',
          type: 'door',
          wall: 'east',
          offsetFromStart: 3.5,
          width: 1.0,
          height: 2.15,
          sillHeight: 0,
          hinge: 'left',
          swing: 'inward',
          openAngleDeg: 90,
        },
      ],
    },
    furniture,
    camera: {
      preset: 'isometric',
      viewMode: '3d',
      projection: 'perspective',
    },
  };
}

/**
 * Deterministic Mixed GLB + Procedural Stress Scene (24 items: 12 GLB instances + 12 Procedural instances)
 * for benchmarking GLB GPU buffer sharing, draw calls, triangles, and loading/decoding telemetry.
 */
export function createGlbMixedBenchmarkScene(): SceneDocument {
  const now = new Date().toISOString();
  const roomW = 9.6;
  const roomL = 7.6;
  const mixedIds = [
    'glb-scandi-sofa-3seat',
    'glb-oak-standing-desk',
    'glb-ergonomic-office-chair',
    'glb-nordic-queen-bed',
    'glb-walnut-tv-console',
    'glb-ceramic-monstera-plant',
    'sim-coffee-table',
    'sim-bookshelf',
    'sim-floor-lamp',
    'sim-armchair',
    'sim-wardrobe',
    'sim-potted-plant',
  ];

  const furniture: FurnitureInstance[] = [];
  const cols = 6;
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const catalogId = mixedIds[idx % mixedIds.length] ?? 'glb-scandi-sofa-3seat';
      const item = getCatalogItem(catalogId);
      const x = -roomW / 2 + 1.2 + c * ((roomW - 2.4) / (cols - 1));
      const z = -roomL / 2 + 1.2 + r * ((roomL - 2.4) / (rows - 1));
      furniture.push({
        id: `glb-bench-${idx + 1}`,
        catalogId,
        name: `${item?.name ?? 'Item'} #${idx + 1}`,
        position: [Number(x.toFixed(2)), 0, Number(z.toFixed(2))],
        rotationY: ((idx % 4) * Math.PI) / 2,
        scale: [1, 1, 1],
        color: item?.defaultColor ?? '#7D8B82',
        locked: false,
        visible: true,
        surfaceType: 'floor',
        parentId: null,
        hostWall: null,
      });
    }
  }

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    metadata: {
      id: 'benchmark-glb-mixed',
      name: 'GLB + Procedural Benchmark (24 Items)',
      createdAt: now,
      updatedAt: now,
    },
    room: {
      width: roomW,
      length: roomL,
      height: 3.0,
      wallThickness: 0.14,
      wallColor: '#EFECE6',
      wallMaterial: 'matte-plaster',
      floorColor: '#C69F73',
      floorMaterial: 'oak-parquet',
      openings: [
        {
          id: 'glb-bench-win-1',
          type: 'window',
          wall: 'north',
          offsetFromStart: 2.0,
          width: 2.4,
          height: 1.6,
          sillHeight: 0.72,
        },
        {
          id: 'glb-bench-door-1',
          type: 'door',
          wall: 'east',
          offsetFromStart: 3.2,
          width: 0.95,
          height: 2.12,
          sillHeight: 0,
          hinge: 'left',
          swing: 'inward',
          openAngleDeg: 90,
        },
      ],
    },
    furniture,
    camera: {
      preset: 'isometric',
      viewMode: '3d',
      projection: 'perspective',
    },
  };
}
