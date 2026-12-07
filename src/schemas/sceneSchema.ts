import { z } from 'zod';
import type { SceneDocument } from '@/types/scene';

export const CURRENT_SCHEMA_VERSION = 2 as const;

const HexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code (e.g. #EAE6DF)');

export const WallIdSchema = z.enum(['north', 'south', 'east', 'west']);

export const WallMaterialSchema = z.enum([
  'matte-plaster',
  'paint',
  'warm-lime',
  'wood-slat',
  'wood-panel',
  'wallpaper',
  'concrete',
  'wainscot',
]);

export const FloorMaterialSchema = z.enum([
  'oak-parquet',
  'light-oak',
  'dark-wood',
  'ceramic-tile',
  'vinyl',
  'neutral-carpet',
  'warm-terrazzo',
  'polished-concrete',
]);

export const LightingPresetSchema = z.enum(['neutral-daylight', 'warm-indoor', 'cool-indoor']);
export const CurrencyCodeSchema = z.enum(['VND', 'USD', 'EUR']);
export const OwnershipStatusSchema = z.enum(['planned', 'owned']);

export const SurfaceTypeSchema = z.enum(['floor', 'rug', 'wall', 'tabletop', 'shelf']);

export const OpeningSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['door', 'window']),
  wall: WallIdSchema,
  offsetFromStart: z.number().finite().min(0).max(30),
  width: z.number().finite().min(0.4).max(8),
  height: z.number().finite().min(0.4).max(4.5),
  sillHeight: z.number().finite().min(0).max(3),
  hinge: z.enum(['left', 'right']).optional(),
  swing: z.enum(['inward', 'outward']).optional(),
  openAngleDeg: z.number().finite().min(30).max(120).optional(),
});

export const RoomConfigSchema = z.object({
  width: z.number().finite().min(1.8).max(20),
  length: z.number().finite().min(1.8).max(20),
  height: z.number().finite().min(2.0).max(6.0),
  wallThickness: z.number().finite().min(0.06).max(0.45),
  wallColor: HexColorSchema,
  wallMaterial: WallMaterialSchema,
  wallRoughness: z.number().finite().min(0.05).max(1).optional(),
  wallTextureRepeat: z.number().finite().min(0.2).max(6).optional(),
  floorColor: HexColorSchema,
  floorMaterial: FloorMaterialSchema,
  floorRoughness: z.number().finite().min(0.05).max(1).optional(),
  floorTextureRepeat: z.number().finite().min(0.2).max(6).optional(),
  lightingPreset: LightingPresetSchema.optional(),
  openings: z.array(OpeningSchema).max(24),
});

export const FurnitureInstanceSchema = z.object({
  id: z.string().min(1),
  catalogId: z.string().min(1),
  name: z.string().min(1).max(80),
  position: z.tuple([
    z.number().finite().min(-50).max(50),
    z.number().finite().min(-1).max(10),
    z.number().finite().min(-50).max(50),
  ]),
  rotationY: z.number().finite(),
  scale: z.tuple([
    z.number().finite().min(0.25).max(4),
    z.number().finite().min(0.25).max(4),
    z.number().finite().min(0.25).max(4),
  ]),
  color: HexColorSchema,
  locked: z.boolean().optional(),
  visible: z.boolean().optional(),
  surfaceType: SurfaceTypeSchema.optional(),
  parentId: z.string().min(1).nullable().optional(),
  hostWall: WallIdSchema.nullable().optional(),
  ownershipStatus: OwnershipStatusSchema.optional(),
  customPrice: z.number().finite().min(0).max(10_000_000_000).nullable().optional(),
});

export const CameraSettingsSchema = z.object({
  preset: z.enum(['isometric', 'top', 'front', 'corner']),
  viewMode: z.enum(['3d', '2d']),
  projection: z.enum(['perspective', 'orthographic']),
});

export const ProjectMetadataSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(100),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const ProjectBudgetConfigSchema = z.object({
  targetAmount: z.number().finite().min(0).max(100_000_000_000).nullable(),
  currency: CurrencyCodeSchema,
  includeOwnedInTotal: z.boolean().optional(),
});

export const AssetCreditEntrySchema = z.object({
  catalogId: z.string().min(1),
  name: z.string().min(1),
  modelType: z.enum(['procedural', 'glb']),
  source: z.string().min(1),
  license: z.string().min(1),
  attribution: z.string().nullable(),
});

export const SceneDocumentSchema = z.object({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  metadata: ProjectMetadataSchema,
  room: RoomConfigSchema,
  furniture: z.array(FurnitureInstanceSchema).max(200),
  camera: CameraSettingsSchema,
  budget: ProjectBudgetConfigSchema.optional(),
  assetCredits: z.array(AssetCreditEntrySchema).max(200).optional(),
});

export type SceneValidationResult =
  | { ok: true; data: SceneDocument; migratedFrom?: number }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function inferDefaultSurfaceType(catalogId: unknown): 'floor' | 'rug' | 'wall' | 'tabletop' | 'shelf' {
  if (typeof catalogId !== 'string') return 'floor';
  if (catalogId.includes('rug')) return 'rug';
  if (catalogId.includes('wall-')) return 'wall';
  if (catalogId.includes('monitor') || catalogId.includes('table-lamp')) return 'tabletop';
  if (catalogId.includes('shelf-decor')) return 'shelf';
  return 'floor';
}

/**
 * Validates and migrates raw JSON into the current v2 SceneDocument schema.
 * Legacy v0 (missing schemaVersion) and Phase 1 v1 payloads are upgraded deterministically.
 */
export function migrateAndValidateScene(raw: unknown): SceneValidationResult {
  if (!isRecord(raw)) {
    return { ok: false, error: 'Invalid project file: root JSON value must be an object.' };
  }

  let candidate: Record<string, unknown> = { ...raw };
  let migratedFrom: number | undefined;

  const rawVersion = candidate.schemaVersion;
  if (rawVersion === undefined || rawVersion === 0) {
    migratedFrom = 0;
    const now = new Date().toISOString();
    const rawRoom = isRecord(candidate.room) ? candidate.room : {};
    const rawMeta = isRecord(candidate.metadata) ? candidate.metadata : {};
    const rawCamera = isRecord(candidate.camera) ? candidate.camera : {};

    candidate = {
      schemaVersion: 1,
      metadata: {
        id: typeof rawMeta.id === 'string' && rawMeta.id ? rawMeta.id : 'migrated-project',
        name: typeof rawMeta.name === 'string' && rawMeta.name ? rawMeta.name : 'Imported Room',
        createdAt: typeof rawMeta.createdAt === 'string' ? rawMeta.createdAt : now,
        updatedAt: typeof rawMeta.updatedAt === 'string' ? rawMeta.updatedAt : now,
      },
      room: {
        wallThickness: 0.14,
        wallMaterial: 'matte-plaster',
        floorMaterial: 'oak-parquet',
        openings: [],
        ...rawRoom,
      },
      furniture: Array.isArray(candidate.furniture) ? candidate.furniture : [],
      camera: {
        preset: 'isometric',
        viewMode: '3d',
        projection: 'perspective',
        ...rawCamera,
      },
    };
  }

  if (candidate.schemaVersion === 1) {
    if (migratedFrom === undefined) {
      migratedFrom = 1;
    }
    const rawRoom = isRecord(candidate.room) ? candidate.room : {};
    const rawOpenings = Array.isArray(rawRoom.openings) ? rawRoom.openings : [];
    const upgradedOpenings = rawOpenings.map((op) => {
      if (!isRecord(op)) return op;
      if (op.type === 'door') {
        return {
          hinge: 'left',
          swing: 'inward',
          openAngleDeg: 90,
          ...op,
        };
      }
      return op;
    });

    const rawFurniture = Array.isArray(candidate.furniture) ? candidate.furniture : [];
    const upgradedFurniture = rawFurniture.map((item) => {
      if (!isRecord(item)) return item;
      return {
        locked: false,
        visible: true,
        surfaceType: inferDefaultSurfaceType(item.catalogId),
        parentId: null,
        hostWall: null,
        ...item,
      };
    });

    candidate = {
      ...candidate,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      room: {
        ...rawRoom,
        openings: upgradedOpenings,
      },
      furniture: upgradedFurniture,
    };
  } else if (typeof rawVersion !== 'number' || rawVersion > CURRENT_SCHEMA_VERSION || rawVersion < 0) {
    return {
      ok: false,
      error: `Unsupported scene schemaVersion "${String(rawVersion)}". Max supported version is ${CURRENT_SCHEMA_VERSION}.`,
    };
  }

  const parsed = SceneDocumentSchema.safeParse(candidate);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const path = firstIssue ? firstIssue.path.join('.') : 'root';
    const message = firstIssue ? firstIssue.message : 'Schema validation failed';
    return {
      ok: false,
      error: `Invalid scene data at "${path || 'root'}": ${message}`,
    };
  }

  return migratedFrom !== undefined
    ? { ok: true, data: parsed.data, migratedFrom }
    : { ok: true, data: parsed.data };
}
