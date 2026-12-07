import { describe, expect, it } from 'vitest';
import { SAMPLE_CATALOG, getCatalogItem } from '@/features/catalog/sampleCatalog';
import { ROOM_TEMPLATES } from '@/features/project/roomTemplates';
import { migrateAndValidateScene } from '@/schemas/sceneSchema';
import { inspectGlbExtensions } from '@/features/furniture/glbLoaderCache';
import { inspectGlbBuffer, runAssetValidation } from '../../scripts/validate-assets.mjs';

describe('Catalog & Binary GLB Asset Validation', () => {
  it('passes full production asset & catalog validation with zero errors', () => {
    const report = runAssetValidation();
    expect(report.errors).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.summary?.totalCatalogItems).toBe(SAMPLE_CATALOG.length);
    expect(report.summary?.glbCount).toBeGreaterThanOrEqual(6);
  });

  it('guarantees unique catalog IDs, positive metric dimensions, and honest simulation metadata', () => {
    const ids = new Set<string>();
    for (const item of SAMPLE_CATALOG) {
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      expect(getCatalogItem(item.id)).toBeDefined();
      expect(item.dimensions.width).toBeGreaterThan(0);
      expect(item.dimensions.depth).toBeGreaterThan(0);
      expect(item.dimensions.height).toBeGreaterThan(0);
      if (item.isSimulated) {
        expect(item.price).toBeNull();
        expect(item.purchaseUrl).toBeNull();
      }
    }
  });

  it('rejects malformed GLB headers and detects glTF compression extensions cleanly', () => {
    const badBuf = Buffer.from('not-a-valid-glb-file-at-all');
    const badReport = inspectGlbBuffer(badBuf, 'bad.glb');
    expect(badReport.ok).toBe(false);
    expect(badReport.errors[0]).toContain('Invalid GLB magic header');

    const jsonPayload = JSON.stringify({
      asset: { version: '2.0' },
      extensionsUsed: ['EXT_meshopt_compression'],
      extensionsRequired: ['KHR_draco_mesh_compression'],
    });
    const paddedLen = jsonPayload.length + ((4 - (jsonPayload.length % 4)) % 4);
    const glbHeader = Buffer.alloc(20 + paddedLen, 0x20);
    glbHeader.writeUInt32LE(0x46546c67, 0);
    glbHeader.writeUInt32LE(2, 4);
    glbHeader.writeUInt32LE(20 + paddedLen, 8);
    glbHeader.writeUInt32LE(paddedLen, 12);
    glbHeader.writeUInt32LE(0x4e4f534a, 16);
    glbHeader.write(jsonPayload, 20, 'utf8');

    const exts = inspectGlbExtensions(
      glbHeader.buffer.slice(glbHeader.byteOffset, glbHeader.byteOffset + glbHeader.byteLength),
    );
    expect(exts).toContain('EXT_meshopt_compression');
    expect(exts).toContain('KHR_draco_mesh_compression');
  });

  it('validates all starter Room Templates against Scene Graph schema and Catalog IDs', () => {
    expect(ROOM_TEMPLATES.length).toBeGreaterThanOrEqual(7);
    for (const tpl of ROOM_TEMPLATES) {
      const doc = tpl.buildScene(`Test ${tpl.name}`);
      const validated = migrateAndValidateScene(doc);
      expect(validated.ok).toBe(true);
      for (const inst of doc.furniture) {
        expect(getCatalogItem(inst.catalogId)).toBeDefined();
      }
    }
  });
});
