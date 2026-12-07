export interface GlbInspectionReport {
  ok: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    byteLength: number;
    triangleCount: number;
    materialCount: number;
    primitiveCount: number;
    imageCount: number;
    maxTexturePx: number;
    bbox: { width: number; height: number; depth: number; minY: number } | null;
  } | null;
}

export interface AssetValidationReport {
  ok: boolean;
  errors: string[];
  warnings: string[];
  summary: {
    totalCatalogItems: number;
    proceduralCount: number;
    glbCount: number;
    totalGlbKilobytes: number;
    totalGlbTriangles: number;
  } | null;
}

export function inspectGlbBuffer(buf: Uint8Array, sourceLabel?: string): GlbInspectionReport;
export function runAssetValidation(): AssetValidationReport;
