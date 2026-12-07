export type UnitSystem = 'm' | 'cm';
export type ViewMode = '3d' | '2d';
export type CameraProjection = 'perspective' | 'orthographic';
export type CameraPreset = 'isometric' | 'top' | 'front' | 'corner';
export type ThemeMode = 'light' | 'dark';
export type EditorTool = 'select' | 'move' | 'rotate' | 'scale' | 'measure';

export type SnapGridSize = 0.01 | 0.05 | 0.1 | 0.25 | 0.5;
export type RotationSnapAngle = 0 | 15 | 45 | 90;

export type WallId = 'north' | 'south' | 'east' | 'west';

export type WallMaterialType =
  | 'matte-plaster'
  | 'paint'
  | 'warm-lime'
  | 'wood-slat'
  | 'wood-panel'
  | 'wallpaper'
  | 'concrete'
  | 'wainscot';

export type FloorMaterialType =
  | 'oak-parquet'
  | 'light-oak'
  | 'dark-wood'
  | 'ceramic-tile'
  | 'vinyl'
  | 'neutral-carpet'
  | 'warm-terrazzo'
  | 'polished-concrete';

export type LightingPreset = 'neutral-daylight' | 'warm-indoor' | 'cool-indoor';
export type CurrencyCode = 'VND' | 'USD' | 'EUR';
export type OwnershipStatus = 'planned' | 'owned';
export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error';

export type OpeningType = 'door' | 'window';
export type DoorHingeSide = 'left' | 'right';
export type DoorSwingDirection = 'inward' | 'outward';

export interface Opening {
  id: string;
  type: OpeningType;
  wall: WallId;
  /** Distance from wall local start edge in meters */
  offsetFromStart: number;
  /** Opening width in meters */
  width: number;
  /** Opening height in meters */
  height: number;
  /** Bottom elevation from floor in meters (0 for doors) */
  sillHeight: number;
  /** Hinge side along wall local X axis (doors only; defaults to 'left') */
  hinge?: DoorHingeSide;
  /** Swing direction relative to room interior (doors only; defaults to 'inward') */
  swing?: DoorSwingDirection;
  /** Opening angle in degrees (doors only; defaults to 90) */
  openAngleDeg?: number;
}

export interface RoomConfig {
  /** Room interior width along X axis in meters */
  width: number;
  /** Room interior length/depth along Z axis in meters */
  length: number;
  /** Room interior height along Y axis in meters */
  height: number;
  /** Wall thickness in meters */
  wallThickness: number;
  wallColor: string;
  wallMaterial: WallMaterialType;
  wallRoughness?: number;
  wallTextureRepeat?: number;
  floorColor: string;
  floorMaterial: FloorMaterialType;
  floorRoughness?: number;
  floorTextureRepeat?: number;
  lightingPreset?: LightingPreset;
  openings: Opening[];
}

export type FurnitureCategory =
  | 'sofa'
  | 'bed'
  | 'table'
  | 'desk'
  | 'chair'
  | 'storage'
  | 'lighting'
  | 'rug'
  | 'plant'
  | 'decor';

export type ProceduralFurnitureKind =
  | 'sofa-3seat'
  | 'armchair'
  | 'coffee-table'
  | 'side-table'
  | 'tv-cabinet'
  | 'television'
  | 'single-bed'
  | 'queen-bed'
  | 'nightstand'
  | 'dresser'
  | 'work-desk'
  | 'standing-desk'
  | 'studio-chair'
  | 'office-chair'
  | 'gaming-chair'
  | 'wardrobe'
  | 'bookshelf'
  | 'wall-shelf'
  | 'storage-box'
  | 'floor-lamp'
  | 'area-rug'
  | 'curtains'
  | 'potted-plant'
  | 'desk-monitor'
  | 'monitor-arm'
  | 'pc-case'
  | 'laptop'
  | 'keyboard'
  | 'mouse'
  | 'speakers'
  | 'table-lamp'
  | 'shelf-decor'
  | 'wall-art'
  | 'wall-mirror';

export type SurfaceType = 'floor' | 'rug' | 'wall' | 'tabletop' | 'shelf';

export interface SupportSurfaceSpec {
  /** Primary surface type offered to child items */
  type: 'tabletop' | 'shelf';
  /** Normalized heights (0..1 of scaled height) where supported items can rest */
  normalizedLevels: readonly number[];
  /** Usable top/shelf inset margin in meters from outer edges */
  edgeInset: number;
}

export interface Dimensions3D {
  /** Width along local X in meters */
  width: number;
  /** Depth along local Z in meters */
  depth: number;
  /** Height along local Y in meters */
  height: number;
}

export interface MaterialVariantSpec {
  id: string;
  label: string;
  color: string;
  roughness?: number;
}

export interface CatalogItem {
  id: string;
  name: string;
  category: FurnitureCategory;
  modelType?: 'procedural' | 'glb';
  proceduralKind: ProceduralFurnitureKind;
  dimensions: Dimensions3D;
  defaultColor: string;
  accentColor: string;
  allowedColors: string[];
  materialVariants?: readonly MaterialVariantSpec[];
  allowResize: boolean;
  /** Explicitly marks procedural/simulated placeholders vs real commercial models */
  isSimulated: boolean;
  modelUrl: string | null;
  thumbnailUrl?: string | null;
  collisionFootprint?: 'obb' | 'pass-through';
  price: number | null;
  currency: CurrencyCode;
  priceSource?: string | null;
  priceUpdatedAt?: string | null;
  purchaseUrl: string | null;
  source: string;
  license: string;
  attribution?: string | null;
  placementSurface: SurfaceType;
  allowedSurfaces?: readonly SurfaceType[];
  supportSurface?: SupportSurfaceSpec;
  defaultElevation?: number;
  description: string;
}

export interface FurnitureInstance {
  id: string;
  catalogId: string;
  name: string;
  /** [x, y, z] in meters; y=0 is floor plane */
  position: [number, number, number];
  /** Rotation around Y axis in radians */
  rotationY: number;
  /** Scale multiplier [sx, sy, sz] */
  scale: [number, number, number];
  /** Primary finish/upholstery hex color */
  color: string;
  /** Prevents accidental move/rotate/scale/delete while true */
  locked?: boolean;
  /** Controls viewport visibility while preserving item in Scene Graph */
  visible?: boolean;
  /** Active placement surface type */
  surfaceType?: SurfaceType;
  /** Supporting parent FurnitureInstance ID for tabletop/shelf items (never Object3D) */
  parentId?: string | null;
  /** Host wall ID when surfaceType === 'wall' */
  hostWall?: WallId | null;
  /** Item acquisition status for Budget & Shopping List */
  ownershipStatus?: OwnershipStatus;
  /** Optional user-specified manual unit price override in project currency */
  customPrice?: number | null;
}

export interface CameraSettings {
  preset: CameraPreset;
  viewMode: ViewMode;
  projection: CameraProjection;
}

export interface ProjectMetadata {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectBudgetConfig {
  targetAmount: number | null;
  currency: CurrencyCode;
  includeOwnedInTotal?: boolean;
}

export interface AssetCreditEntry {
  catalogId: string;
  name: string;
  modelType: 'procedural' | 'glb';
  source: string;
  license: string;
  attribution: string | null;
}

export interface SceneDocument {
  schemaVersion: 2;
  metadata: ProjectMetadata;
  room: RoomConfig;
  furniture: FurnitureInstance[];
  camera: CameraSettings;
  budget?: ProjectBudgetConfig;
  assetCredits?: AssetCreditEntry[];
}

export type ValidationSeverity = 'valid' | 'warning' | 'invalid';

export type ValidationIssueCode =
  | 'out-of-bounds'
  | 'ceiling-exceeded'
  | 'furniture-overlap'
  | 'door-blocked'
  | 'unsupported-surface'
  | 'window-obstruction'
  | 'narrow-clearance'
  | 'rug-overlap';

export interface ValidationIssue {
  code: ValidationIssueCode;
  severity: 'warning' | 'invalid';
  message: string;
  targetId: string;
  relatedId?: string;
}

export interface SnapGuideLine {
  axis: 'x' | 'z' | 'wall';
  start: [number, number, number];
  end: [number, number, number];
  label?: string;
}

export interface MeasurementLine {
  id: string;
  start: [number, number, number];
  end: [number, number, number];
}

export type QualityPreset = 'auto' | 'low' | 'medium' | 'high';
export type ResolvedQualityTier = 'low' | 'medium' | 'high';

export interface PerfMetrics {
  activeFps: number;
  frameTimeMs: number;
  medianFrameTimeMs?: number;
  p95FrameTimeMs?: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  estimatedGpuMemoryMb?: number;
  lastAssetLoadMs?: number;
  lastAssetDecodeMs?: number;
  isIdle: boolean;
  dpr: number;
  effectiveTier: ResolvedQualityTier;
}

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}
