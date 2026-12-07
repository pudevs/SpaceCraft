import { beforeEach, describe, expect, it } from 'vitest';
import { useSceneStore } from '@/stores/useSceneStore';
import { createEmptyRoomScene } from '@/features/catalog/sampleCatalog';

describe('Undo/Redo domain engine & store integration', () => {
  beforeEach(() => {
    useSceneStore.getState().loadSceneDocument(createEmptyRoomScene(5.0, 4.0, 2.8), true);
  });

  it('supports undo and redo across add, move, rotate, color, resize, duplicate, and delete', () => {
    const store = useSceneStore.getState();

    // 1. Add adjustable table
    const table = store.addFurnitureFromCatalog('sim-coffee-table');
    expect(table).not.toBeNull();
    const tableId = table!.id;
    expect(useSceneStore.getState().furniture).toHaveLength(1);

    // 2. Move
    useSceneStore.getState().moveFurniture(tableId, [1.0, 0, -0.5]);
    expect(useSceneStore.getState().furniture[0]?.position).toEqual([1.0, 0, -0.5]);

    // 3. Rotate
    useSceneStore.getState().rotateFurnitureBy(tableId, Math.PI / 2);
    expect(useSceneStore.getState().furniture[0]?.rotationY).toBeCloseTo(Math.PI / 2, 4);

    // 4. Recolor
    useSceneStore.getState().updateFurniture(tableId, { color: '#4A4743' });
    expect(useSceneStore.getState().furniture[0]?.color).toBe('#4A4743');

    // 5. Resize (coffee-table allows resize)
    const resized = useSceneStore.getState().resizeFurnitureDimensions(tableId, { width: 1.5 });
    expect(resized).toBe(true);
    expect(useSceneStore.getState().furniture[0]?.scale[0]).toBeCloseTo(1.5 / 1.15, 3);

    // 6. Duplicate
    const copy = useSceneStore.getState().duplicateFurniture(tableId);
    expect(copy).not.toBeNull();
    expect(useSceneStore.getState().furniture).toHaveLength(2);

    // 7. Delete copy
    useSceneStore.getState().removeFurniture(copy!.id);
    expect(useSceneStore.getState().furniture).toHaveLength(1);

    // Undo Delete -> 2 items again
    expect(useSceneStore.getState().undo()).toBe(true);
    expect(useSceneStore.getState().furniture).toHaveLength(2);

    // Undo Duplicate -> 1 item
    expect(useSceneStore.getState().undo()).toBe(true);
    expect(useSceneStore.getState().furniture).toHaveLength(1);

    // Undo Resize -> scale back to 1
    expect(useSceneStore.getState().undo()).toBe(true);
    expect(useSceneStore.getState().furniture[0]?.scale[0]).toBeCloseTo(1, 3);

    // Undo Color -> original color
    expect(useSceneStore.getState().undo()).toBe(true);
    expect(useSceneStore.getState().furniture[0]?.color).toBe('#DFD7CA');

    // Undo Rotate -> 0 rad
    expect(useSceneStore.getState().undo()).toBe(true);
    expect(useSceneStore.getState().furniture[0]?.rotationY).toBeCloseTo(0, 4);

    // Undo Move -> initial position
    expect(useSceneStore.getState().undo()).toBe(true);
    expect(useSceneStore.getState().furniture[0]?.position).toEqual(table!.position);

    // Undo Add -> empty room
    expect(useSceneStore.getState().undo()).toBe(true);
    expect(useSceneStore.getState().furniture).toHaveLength(0);

    // Redo chain all 7 steps forward
    for (let i = 0; i < 7; i++) {
      expect(useSceneStore.getState().redo()).toBe(true);
    }
    expect(useSceneStore.getState().furniture).toHaveLength(1);
    expect(useSceneStore.getState().furniture[0]?.color).toBe('#4A4743');
    expect(useSceneStore.getState().isDirty).toBe(true);
  });

  it('blocks floor furniture from floating outside a room while allowing normal positioned furniture', () => {
    const curtains = useSceneStore.getState().addFurnitureFromCatalog('sim-curtains')!;
    useSceneStore.getState().updateFurniture(curtains.id, { position: [20, 4.5, -12] });
    expect(useSceneStore.getState().furniture[0]?.position).not.toEqual([20, 4.5, -12]);

    const plant = useSceneStore.getState().addFurnitureFromCatalog('sim-potted-plant')!;
    useSceneStore.getState().updateFurniture(plant.id, { position: [plant.position[0], 1.2, plant.position[2]] });
    expect(useSceneStore.getState().furniture.find((f) => f.id === plant.id)?.position[1]).not.toBe(1.2);
  });

  it('groups drag sessions into a single history entry and cancels cleanly', () => {
    const sofa = useSceneStore.getState().addFurnitureFromCatalog('sim-sofa-3seat')!;
    const beforeDragCount = useSceneStore.getState().history.past.length;

    useSceneStore.getState().beginHistoryBatch();
    useSceneStore.getState().moveFurniture(sofa.id, [0.2, 0, 0.1]);
    useSceneStore.getState().moveFurniture(sofa.id, [0.4, 0, 0.2]);
    useSceneStore.getState().moveFurniture(sofa.id, [0.6, 0, 0.3]);
    useSceneStore.getState().commitHistoryBatch();

    expect(useSceneStore.getState().history.past.length).toBe(beforeDragCount + 1);

    // Single undo reverts entire multi-step drag
    useSceneStore.getState().undo();
    expect(useSceneStore.getState().furniture[0]?.position).toEqual(sofa.position);

    // Canceling an active drag restores pre-drag pose without adding history
    const countBeforeCancel = useSceneStore.getState().history.past.length;
    useSceneStore.getState().beginHistoryBatch();
    useSceneStore.getState().moveFurniture(sofa.id, [1.1, 0, -0.8]);
    useSceneStore.getState().cancelHistoryBatch();
    expect(useSceneStore.getState().furniture[0]?.position).toEqual(sofa.position);
    expect(useSceneStore.getState().history.past.length).toBe(countBeforeCancel);
  });

  it('does not record selection, camera changes, or no-op updates, and caps stack at 50', () => {
    const sofa = useSceneStore.getState().addFurnitureFromCatalog('sim-sofa-3seat')!;
    const initialDepth = useSceneStore.getState().history.past.length;

    // Selection and camera changes must not pollute Undo history
    useSceneStore.getState().selectFurniture(sofa.id);
    useSceneStore.getState().selectFurniture(null);
    useSceneStore.getState().setViewMode('2d');
    useSceneStore.getState().setCameraPreset('front');
    // Identical position no-op
    useSceneStore.getState().moveFurniture(sofa.id, sofa.position);
    expect(useSceneStore.getState().history.past.length).toBe(initialDepth);

    // Fixed commercial item must reject arbitrary scale changes
    const fixedScaleAttempt = useSceneStore
      .getState()
      .resizeFurnitureDimensions(sofa.id, { width: 3.0 });
    expect(fixedScaleAttempt).toBe(false);

    // Push 60 distinct room width edits -> bounded at 50 entries
    for (let i = 1; i <= 60; i++) {
      useSceneStore.getState().updateRoom({ width: 4.0 + i * 0.05 });
    }
    expect(useSceneStore.getState().history.past.length).toBe(50);

    // Undo once, then perform a new opening edit -> redo stack must be cleared
    useSceneStore.getState().undo();
    expect(useSceneStore.getState().history.future.length).toBe(1);
    useSceneStore.getState().addOpening('window', 'north');
    expect(useSceneStore.getState().history.future.length).toBe(0);
  });
});
