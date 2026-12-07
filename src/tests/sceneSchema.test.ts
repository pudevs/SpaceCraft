import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION, migrateAndValidateScene } from '@/schemas/sceneSchema';
import { createDefaultLivingRoomScene } from '@/features/catalog/sampleCatalog';
import { parseAndValidateSceneJson, serializeSceneToJson } from '@/features/project/projectIO';

describe('Scene Graph schema & migration (v0 -> v1 -> v2)', () => {
  it('validates a standard v2 SceneDocument cleanly', () => {
    const doc = createDefaultLivingRoomScene();
    const json = serializeSceneToJson(doc);
    const parsed = parseAndValidateSceneJson(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
      expect(parsed.data.room.width).toBe(doc.room.width);
      expect(parsed.data.furniture.length).toBe(doc.furniture.length);
    }
  });

  it('migrates legacy v0 scene payloads cleanly to v2', () => {
    const legacyV0 = {
      metadata: { name: 'Legacy Studio' },
      room: {
        width: 4.5,
        length: 3.8,
        height: 2.7,
        wallColor: '#FFFFFF',
        floorColor: '#C5A27B',
      },
      furniture: [],
    };

    const result = migrateAndValidateScene(legacyV0);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.migratedFrom).toBe(0);
      expect(result.data.schemaVersion).toBe(2);
      expect(result.data.room.wallMaterial).toBe('matte-plaster');
      expect(result.data.camera.viewMode).toBe('3d');
    }
  });

  it('migrates Phase 1 (schemaVersion: 1) scene files seamlessly to v2', () => {
    const phase1Payload = {
      schemaVersion: 1,
      metadata: {
        id: 'phase1-room',
        name: 'Phase 1 Apartment',
        createdAt: '2026-12-06T00:00:00.000Z',
        updatedAt: '2026-12-06T00:00:00.000Z',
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
            id: 'door-1',
            type: 'door',
            wall: 'east',
            offsetFromStart: 2.0,
            width: 0.9,
            height: 2.1,
            sillHeight: 0,
          },
        ],
      },
      furniture: [
        {
          id: 'furn-1',
          catalogId: 'sim-area-rug',
          name: 'Woven Area Rug',
          position: [0, 0, 0],
          rotationY: 0,
          scale: [1, 1, 1],
          color: '#DDD4C7',
        },
        {
          id: 'furn-2',
          catalogId: 'sim-sofa-3seat',
          name: 'Nordic 3-Seat Sofa',
          position: [0, 0, -1],
          rotationY: 0,
          scale: [1, 1, 1],
          color: '#63756C',
        },
      ],
      camera: {
        preset: 'isometric',
        viewMode: '3d',
        projection: 'perspective',
      },
    };

    const result = migrateAndValidateScene(phase1Payload);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.migratedFrom).toBe(1);
      expect(result.data.schemaVersion).toBe(2);
      expect(result.data.room.openings[0]?.hinge).toBe('left');
      expect(result.data.room.openings[0]?.swing).toBe('inward');
      expect(result.data.room.openings[0]?.openAngleDeg).toBe(90);
      expect(result.data.furniture[0]?.surfaceType).toBe('rug');
      expect(result.data.furniture[0]?.locked).toBe(false);
      expect(result.data.furniture[0]?.visible).toBe(true);
      expect(result.data.furniture[1]?.surfaceType).toBe('floor');
    }
  });

  it('rejects unsupported future schema versions and malformed colors', () => {
    const future = { schemaVersion: 99, room: {} };
    const futureRes = migrateAndValidateScene(future);
    expect(futureRes.ok).toBe(false);

    const doc = createDefaultLivingRoomScene();
    const badColor = {
      ...doc,
      room: { ...doc.room, wallColor: 'not-a-hex' },
    };
    const badRes = migrateAndValidateScene(badColor);
    expect(badRes.ok).toBe(false);

    const syntaxErr = parseAndValidateSceneJson('{invalid-json');
    expect(syntaxErr.ok).toBe(false);
  });
});
