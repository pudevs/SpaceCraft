import type { AssetCreditEntry, SceneDocument } from '@/types/scene';
import { migrateAndValidateScene, type SceneValidationResult } from '@/schemas/sceneSchema';
import { getCatalogItem } from '@/features/catalog/sampleCatalog';

const DRAFT_STORAGE_KEY_V2 = 'spacecraft3d.draft.v2';
const LEGACY_DRAFT_STORAGE_KEY_V1 = 'spacecraft3d.draft.v1';

/**
 * Collects unique product provenance & license credits for all catalog items used in a scene
 * so exported `.spacecraft.json` backups retain full attribution metadata.
 */
export function buildSceneAssetCredits(doc: SceneDocument): AssetCreditEntry[] {
  const seen = new Set<string>();
  const credits: AssetCreditEntry[] = [];
  for (const inst of doc.furniture) {
    if (seen.has(inst.catalogId)) continue;
    seen.add(inst.catalogId);
    const cat = getCatalogItem(inst.catalogId);
    if (!cat) continue;
    credits.push({
      catalogId: cat.id,
      name: cat.name,
      modelType: cat.modelType ?? 'procedural',
      source: cat.source,
      license: cat.license,
      attribution: cat.attribution ?? null,
    });
  }
  return credits;
}

export function serializeSceneToJson(doc: SceneDocument): string {
  const enriched: SceneDocument = {
    ...doc,
    assetCredits: buildSceneAssetCredits(doc),
  };
  return JSON.stringify(enriched, null, 2);
}

export function parseAndValidateSceneJson(jsonText: string): SceneValidationResult {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Malformed JSON syntax';
    return { ok: false, error: `Could not parse JSON file: ${message}` };
  }
  return migrateAndValidateScene(raw);
}

export function downloadSceneJson(doc: SceneDocument): void {
  const json = serializeSceneToJson(doc);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeName = doc.metadata.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const filename = `${safeName || 'living-space'}.spacecraft.json`;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(url);
  }
}

export function downloadShoppingListCsvFile(csvText: string, projectName: string): void {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const safeName = projectName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeName || 'living-space'}-shopping-list.csv`;
  anchor.style.display = 'none';
  document.body.append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(url);
  }
}

export function saveDraftToLocalStorage(
  doc: SceneDocument,
): { ok: true } | { ok: false; error: string } {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY_V2, serializeSceneToJson(doc));
    return { ok: true };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Browser storage is unavailable or full. Export JSON to keep a backup.';
    return { ok: false, error: message };
  }
}

export function loadDraftFromLocalStorage(): SceneDocument | null {
  try {
    const raw =
      localStorage.getItem(DRAFT_STORAGE_KEY_V2) ??
      localStorage.getItem(LEGACY_DRAFT_STORAGE_KEY_V1);
    if (!raw) return null;
    const result = parseAndValidateSceneJson(raw);
    return result.ok ? result.data : null;
  } catch {
    return null;
  }
}
