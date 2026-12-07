import { beforeEach, describe, expect, it } from 'vitest';
import {
  resolveSupportSurfacePlacement,
  resolveWallPlacement,
} from '@/engine/surface/surfacePlacement';
import { validateFurniturePlacement } from '@/engine/collision/collisionEngine';
import { createEmptyRoomScene, getCatalogItem } from '@/features/catalog/sampleCatalog';
import { useSceneStore } from '@/stores/useSceneStore';

describe('Surface Placement & Parent-Child Hierarchy', () => {
  const room = { width: 5.0, length: 4.0, height: 2.8 };

  beforeEach(() => {
    useSceneStore.getState().loadSceneDocument(createEmptyRoomScene(5.0, 4.0, 2.8), true);
  });

  it('mounts wall items flush onto interior walls with inward normal alignment', () => {
    const artItem = getCatalogItem('sim-wall-art')!;
    const northMount = resolveWallPlacement({
      fallbackXZ: [0.4, -1.95],
      currentElevation: 1.35,
      itemDimensions: artItem.dimensions,
      room,
      gridSize: 0.05,
      snapEnabled: true,
    });

    expect(northMount.hostWall).toBe('north');
    expect(northMount.surfaceType).toBe('wall');
    expect(northMount.rotationY).toBeCloseTo(0, 4);
    expect(northMount.position[2]).toBeCloseTo(-2.0 + artItem.dimensions.depth / 2 + 0.005, 3);

    const eastMount = resolveWallPlacement({
      fallbackXZ: [2.45, 0.2],
      currentElevation: 1.2,
      itemDimensions: artItem.dimensions,
      room,
      gridSize: 0.05,
      snapEnabled: true,
    });
    expect(eastMount.hostWall).toBe('east');
    expect(eastMount.rotationY).toBeCloseTo(-Math.PI / 2, 4);
  });

  it('places tabletop and shelf items onto supporting furniture and clamps overhang', () => {
    const desk = useSceneStore.getState().addFurnitureFromCatalog('sim-work-desk')!;
    useSceneStore.getState().moveFurniture(desk.id, [0, 0, -1.0]);
    const updatedDesk = useSceneStore.getState().furniture.find((f) => f.id === desk.id)!;

    const monitorItem = getCatalogItem('sim-desk-monitor')!;
    const resolved = resolveSupportSurfacePlacement({
      movingId: 'mon-test',
      itemDimensions: monitorItem.dimensions,
      itemRotationY: 0,
      allowedSurfaces: ['tabletop'],
      cursorXZ: [0.65, -1.0], // near right edge of 1.40m desk -> clamped so monitor doesn't overhang!
      furniture: [updatedDesk],
      getCatalogItem,
    });

    expect(resolved).not.toBeNull();
    expect(resolved!.parentId).toBe(desk.id);
    expect(resolved!.surfaceType).toBe('tabletop');
    expect(resolved!.position[1]).toBeCloseTo(0.75, 3);

    const validation = validateFurniturePlacement({
      candidate: {
        id: 'mon-test',
        catalogId: 'sim-desk-monitor',
        name: 'Monitor',
        position: resolved!.position,
        rotationY: resolved!.rotationY,
        scale: [1, 1, 1],
        color: '#23272E',
        surfaceType: resolved!.surfaceType,
        parentId: resolved!.parentId,
        hostWall: null,
      },
      furniture: [updatedDesk],
      room: useSceneStore.getState().room,
      getCatalogItem,
    });
    expect(validation.severity).toBe('valid');
  });

  it('propagates parent move and rotation to child objects and handles parent deletion cleanly', () => {
    const desk = useSceneStore.getState().addFurnitureFromCatalog('sim-work-desk')!;
    useSceneStore.getState().moveFurniture(desk.id, [0, 0, 0]);

    // Adding monitor automatically attaches to the compatible desk!
    const monitor = useSceneStore.getState().addFurnitureFromCatalog('sim-desk-monitor')!;
    expect(monitor.parentId).toBe(desk.id);
    expect(monitor.position[1]).toBeCloseTo(0.75, 3);

    // Move parent desk by (+0.8, 0, -0.5) -> child monitor must move by exact same delta!
    useSceneStore.getState().moveFurniture(desk.id, [0.8, 0, -0.5]);
    const movedMonitor = useSceneStore.getState().furniture.find((f) => f.id === monitor.id)!;
    expect(movedMonitor.position[0]).toBeCloseTo(0.8, 3);
    expect(movedMonitor.position[1]).toBeCloseTo(0.75, 3);
    expect(movedMonitor.position[2]).toBeCloseTo(-0.5, 3);

    // Delete parent desk with 'detach-to-floor' -> child drops to y=0 with parentId=null (never left floating)
    useSceneStore.getState().removeFurniture(desk.id, 'detach-to-floor');
    const detachedMonitor = useSceneStore.getState().furniture.find((f) => f.id === monitor.id)!;
    expect(detachedMonitor.parentId).toBeNull();
    expect(detachedMonitor.position[1]).toBe(0);

    // Undo restores both desk and parent-child relationship!
    useSceneStore.getState().undo();
    const restoredMonitor = useSceneStore.getState().furniture.find((f) => f.id === monitor.id)!;
    expect(restoredMonitor.parentId).toBe(desk.id);
    expect(restoredMonitor.position[1]).toBeCloseTo(0.75, 3);

    // Delete parent desk with 'delete-children' -> removes both parent and child cleanly
    useSceneStore.getState().removeFurniture(desk.id, 'delete-children');
    expect(useSceneStore.getState().furniture).toHaveLength(0);
  });
});
