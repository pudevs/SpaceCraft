import { describe, expect, it } from 'vitest';
import {
  InMemoryProjectStorageDriver,
  ProjectRepository,
  StorageDriverError,
} from '@/features/project/projectRepository';
import { AutoSaveController } from '@/features/project/autoSaveController';
import { createDefaultLivingRoomScene, createEmptyRoomScene } from '@/features/catalog/sampleCatalog';

describe('ProjectRepository & AutoSaveController', () => {
  it('creates, lists, renames, duplicates, and deletes projects independently', async () => {
    const driver = new InMemoryProjectStorageDriver();
    const repo = new ProjectRepository(driver);

    const created = await repo.createProject(createEmptyRoomScene(4.5, 4.0, 2.8, 'Studio Alpha'));
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const renamed = await repo.renameProject(created.data.id, 'Studio Alpha Renamed');
    expect(renamed.ok).toBe(true);
    if (renamed.ok) {
      expect(renamed.data.name).toBe('Studio Alpha Renamed');
      expect(renamed.data.scene.metadata.name).toBe('Studio Alpha Renamed');
    }

    const duplicated = await repo.duplicateProject(created.data.id);
    expect(duplicated.ok).toBe(true);
    if (!duplicated.ok) return;
    expect(duplicated.data.id).not.toBe(created.data.id);
    expect(duplicated.data.name).toContain('(Copy)');

    const listed = await repo.listProjects();
    expect(listed.ok).toBe(true);
    if (listed.ok) {
      expect(listed.data.projects.length).toBe(2);
    }

    const deleted = await repo.deleteProject(created.data.id);
    expect(deleted.ok).toBe(true);

    const afterDelete = await repo.listProjects();
    expect(afterDelete.ok).toBe(true);
    if (afterDelete.ok) {
      expect(afterDelete.data.projects.length).toBe(1);
      expect(afterDelete.data.projects[0]?.id).toBe(duplicated.data.id);
    }
  });

  it('migrates Phase 1 (v1) and Phase 2 (v2) localStorage drafts idempotently without deleting legacy data', async () => {
    const driver = new InMemoryProjectStorageDriver();
    const repo = new ProjectRepository(driver);

    const phase1Draft = {
      schemaVersion: 1,
      metadata: {
        id: 'legacy-p1',
        name: 'Legacy Phase 1 Room',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      room: {
        width: 4.6,
        length: 3.9,
        height: 2.8,
        wallThickness: 0.14,
        wallColor: '#EFECE6',
        wallMaterial: 'matte-plaster',
        floorColor: '#C69F73',
        floorMaterial: 'oak-parquet',
        openings: [],
      },
      furniture: [],
      camera: {
        preset: 'isometric',
        viewMode: '3d',
        projection: 'perspective',
      },
    };

    const fakeStorage = new Map<string, string>([
      ['spacecraft3d.draft.v1', JSON.stringify(phase1Draft)],
    ]);
    const storageAdapter = {
      getItem: (k: string) => fakeStorage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        fakeStorage.set(k, v);
      },
    };

    const firstRun = await repo.migrateLegacyLocalStorageDraft(storageAdapter);
    expect(firstRun.ok).toBe(true);
    if (firstRun.ok) {
      expect(firstRun.data.migrated).toBe(true);
      expect(firstRun.data.project?.schemaVersion).toBe(2);
      expect(firstRun.data.project?.name).toBe('Legacy Phase 1 Room');
    }

    // Legacy key in localStorage is NOT deleted prematurely
    expect(fakeStorage.has('spacecraft3d.draft.v1')).toBe(true);

    // Second run is strictly idempotent (does not duplicate project)
    const secondRun = await repo.migrateLegacyLocalStorageDraft(storageAdapter);
    expect(secondRun.ok).toBe(true);
    if (secondRun.ok) {
      expect(secondRun.data.migrated).toBe(false);
    }

    const listed = await repo.listProjects();
    expect(listed.ok && listed.data.projects.length).toBe(1);
  });

  it('isolates corrupted records and surfaces QuotaExceededError cleanly', async () => {
    const driver = new InMemoryProjectStorageDriver();
    const repo = new ProjectRepository(driver);

    await repo.createProject(createDefaultLivingRoomScene());
    driver.injectRawProjectForTest('bad-record', { broken: true, room: 'invalid' });

    const listed = await repo.listProjects();
    expect(listed.ok).toBe(true);
    if (listed.ok) {
      expect(listed.data.projects.length).toBe(1);
      expect(listed.data.corruptedCount).toBe(1);
    }

    driver.simulatedFailure = new StorageDriverError(
      'quota-exceeded',
      'QuotaExceededError: storage full',
    );
    const failedSave = await repo.createProject(createEmptyRoomScene());
    expect(failedSave.ok).toBe(false);
    if (!failedSave.ok) {
      expect(failedSave.code).toBe('quota-exceeded');
    }
  });

  it('serializes async saves in strict order so slow earlier writes never overwrite newer edits', async () => {
    const savedNames: string[] = [];
    let persistedName = '';
    let callCount = 0;

    const controller = new AutoSaveController({
      debounceMs: 10,
      saveFn: async (doc) => {
        callCount += 1;
        // First write is artificially slow (60ms), second write is fast (5ms)
        const delay = callCount === 1 ? 60 : 5;
        await new Promise((r) => setTimeout(r, delay));
        persistedName = doc.metadata.name;
        savedNames.push(doc.metadata.name);
        return {
          ok: true,
          data: {
            id: doc.metadata.id,
            name: doc.metadata.name,
            createdAt: doc.metadata.createdAt,
            updatedAt: new Date().toISOString(),
            schemaVersion: 2,
            scene: doc,
            thumbnailId: null,
          },
        };
      },
    });

    const doc1 = createEmptyRoomScene(4, 4, 2.8, 'Edit One');
    const doc2 = { ...doc1, metadata: { ...doc1.metadata, name: 'Edit Two' } };
    const doc3 = { ...doc1, metadata: { ...doc1.metadata, name: 'Edit Three (Latest)' } };

    // Start Save #1 immediately
    const p1 = controller.saveNow(doc1);
    // While Save #1 is still in flight, schedule Edit Two and Edit Three
    controller.schedule(doc2);
    controller.schedule(doc3);

    await p1;
    await controller.flush();

    // Edit Two was coalesced into Edit Three, and Edit Three ran strictly AFTER Edit One!
    expect(savedNames).toEqual(['Edit One', 'Edit Three (Latest)']);
    expect(persistedName).toBe('Edit Three (Latest)');
    expect(controller.getState().status).toBe('saved');
    controller.dispose();
  });
});
