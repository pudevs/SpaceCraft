import { describe, expect, it } from 'vitest';
import {
  createOBB2D,
  intersectsAABB2D,
  intersectsOBB2D,
  intersectsVerticalRange,
} from '@/engine/geometry/obb2d';
import { validateFurniturePlacement } from '@/engine/collision/collisionEngine';
import { getCatalogItem } from '@/features/catalog/sampleCatalog';
import type { FurnitureInstance, RoomConfig } from '@/types/scene';

const TEST_ROOM: RoomConfig = {
  width: 5.0,
  length: 4.0,
  height: 2.5,
  wallThickness: 0.14,
  wallColor: '#EFECE6',
  wallMaterial: 'matte-plaster',
  floorColor: '#C69F73',
  floorMaterial: 'oak-parquet',
  openings: [
    {
      id: 'door-east',
      type: 'door',
      wall: 'east',
      offsetFromStart: 1.5,
      width: 0.9,
      height: 2.1,
      sillHeight: 0,
      hinge: 'left',
      swing: 'inward',
      openAngleDeg: 90,
    },
    {
      id: 'win-north',
      type: 'window',
      wall: 'north',
      offsetFromStart: 1.5,
      width: 1.8,
      height: 1.4,
      sillHeight: 0.85,
    },
  ],
};

function makeInstance(
  overrides: Partial<FurnitureInstance> & Pick<FurnitureInstance, 'id' | 'catalogId'>,
): FurnitureInstance {
  const cat = getCatalogItem(overrides.catalogId);
  return {
    name: cat?.name ?? 'Test Item',
    position: [0, 0, 0],
    rotationY: 0,
    scale: [1, 1, 1],
    color: cat?.defaultColor ?? '#6B7C73',
    locked: false,
    visible: true,
    surfaceType: cat?.placementSurface ?? 'floor',
    parentId: null,
    hostWall: null,
    ...overrides,
  };
}

describe('OBB/SAT, Vertical Overlap, Collision & Door Clearance Engine', () => {
  it('detects two rotated OBBs overlapping via SAT while rejecting AABB false-positives', () => {
    // Overlapping rotated boxes at 45° and -30°
    const obbA = createOBB2D(0, 0, 2.0, 0.8, Math.PI / 4);
    const obbB = createOBB2D(0.3, 0.1, 1.8, 0.8, -Math.PI / 6);
    expect(intersectsAABB2D(obbA.aabb, obbB.aabb)).toBe(true);
    expect(intersectsOBB2D(obbA, obbB).intersects).toBe(true);

    // Parallel diagonal boxes whose AABBs overlap, but SAT finds a clear gap between them!
    const diag1 = createOBB2D(0, 0, 2.0, 0.4, Math.PI / 4);
    const diag2 = createOBB2D(0.65, 0.65, 2.0, 0.4, Math.PI / 4);
    expect(intersectsAABB2D(diag1.aabb, diag2.aabb)).toBe(true);
    expect(intersectsOBB2D(diag1, diag2).intersects).toBe(false);
  });

  it('allows two objects touching edge-to-edge without false collision', () => {
    // Two 1.0 x 1.0 boxes at x = -0.5 and x = +0.5 touch exactly at x = 0
    const left = createOBB2D(-0.5, 0, 1.0, 1.0, 0);
    const right = createOBB2D(0.5, 0, 1.0, 1.0, 0);
    expect(intersectsAABB2D(left.aabb, right.aabb)).toBe(false);
    expect(intersectsOBB2D(left, right).intersects).toBe(false);
    expect(intersectsVerticalRange(0, 0.75, 0.75, 1.19)).toBe(false);
  });

  it('allows an area rug underneath a bed or sofa (Valid)', () => {
    const rug = makeInstance({
      id: 'rug-1',
      catalogId: 'sim-area-rug',
      position: [0, 0, 0],
      surfaceType: 'rug',
    });
    const bed = makeInstance({
      id: 'bed-1',
      catalogId: 'sim-queen-bed',
      position: [0, 0, 0],
      surfaceType: 'floor',
    });

    const res = validateFurniturePlacement({
      candidate: bed,
      furniture: [rug, bed],
      room: TEST_ROOM,
      getCatalogItem,
    });
    expect(res.severity).toBe('valid');
  });

  it('allows a monitor placed on top of a work desk, while catching two colliding items on the same desk', () => {
    const desk = makeInstance({
      id: 'desk-1',
      catalogId: 'sim-work-desk', // 1.40 x 0.70 x 0.75m
      position: [-0.8, 0, 0],
      surfaceType: 'floor',
    });
    const monitor = makeInstance({
      id: 'mon-1',
      catalogId: 'sim-desk-monitor',
      position: [-0.8, 0.75, 0],
      surfaceType: 'tabletop',
      parentId: 'desk-1',
    });

    const validOnDesk = validateFurniturePlacement({
      candidate: monitor,
      furniture: [desk, monitor],
      room: TEST_ROOM,
      getCatalogItem,
    });
    expect(validOnDesk.severity).toBe('valid');

    // Lamp placed at the exact same spot as the monitor on the desk MUST be invalid!
    const collidingLamp = makeInstance({
      id: 'lamp-1',
      catalogId: 'sim-table-lamp',
      position: [-0.8, 0.75, 0],
      surfaceType: 'tabletop',
      parentId: 'desk-1',
    });
    const overlapOnDesk = validateFurniturePlacement({
      candidate: collidingLamp,
      furniture: [desk, monitor, collidingLamp],
      room: TEST_ROOM,
      getCatalogItem,
    });
    expect(overlapOnDesk.severity).toBe('invalid');
    expect(overlapOnDesk.issues.some((i) => i.code === 'furniture-overlap')).toBe(true);
  });

  it('blocks a sofa obstructing the inward door swing clearance zone (Invalid)', () => {
    // East wall is at x = +2.5; door is centered around z = -2.0 + 1.5 + 0.45 = -0.05, swinging inward ~0.81m
    const blockingSofa = makeInstance({
      id: 'sofa-door',
      catalogId: 'sim-armchair',
      position: [2.0, 0, -0.05],
    });

    const res = validateFurniturePlacement({
      candidate: blockingSofa,
      furniture: [blockingSofa],
      room: TEST_ROOM,
      getCatalogItem,
    });
    expect(res.severity).toBe('invalid');
    expect(res.issues.some((i) => i.code === 'door-blocked')).toBe(true);
  });

  it('blocks a wardrobe exceeding room ceiling height and an item outside room walls (Invalid)', () => {
    // TEST_ROOM height is 2.5m; wardrobe base height is 2.1m * 1.3 scaleY = 2.73m > 2.5m
    const tallWardrobe = makeInstance({
      id: 'wardrobe-tall',
      catalogId: 'sim-wardrobe',
      position: [-1.0, 0, 0],
      scale: [1, 1.3, 1],
    });
    const tallRes = validateFurniturePlacement({
      candidate: tallWardrobe,
      furniture: [tallWardrobe],
      room: TEST_ROOM,
      getCatalogItem,
    });
    expect(tallRes.severity).toBe('invalid');
    expect(tallRes.issues.some((i) => i.code === 'ceiling-exceeded')).toBe(true);

    // Item outside room boundary
    const outsideChair = makeInstance({
      id: 'chair-out',
      catalogId: 'sim-armchair',
      position: [4.0, 0, 0],
    });
    const outRes = validateFurniturePlacement({
      candidate: outsideChair,
      furniture: [outsideChair],
      room: TEST_ROOM,
      getCatalogItem,
    });
    expect(outRes.severity).toBe('invalid');
    expect(outRes.issues.some((i) => i.code === 'out-of-bounds')).toBe(true);
  });

  it('distinguishes window sill height: low desk under sill is Valid, tall shelf covering window is Warning', () => {
    // North wall window has sillHeight = 0.85m at z = -2.0
    const lowDeskUnderWindow = makeInstance({
      id: 'desk-win',
      catalogId: 'sim-work-desk', // height 0.75m <= 0.85m sill!
      position: [0, 0, -1.6],
    });
    const lowRes = validateFurniturePlacement({
      candidate: lowDeskUnderWindow,
      furniture: [lowDeskUnderWindow],
      room: TEST_ROOM,
      getCatalogItem,
    });
    expect(lowRes.severity).toBe('valid');

    const tallShelfAtWindow = makeInstance({
      id: 'shelf-win',
      catalogId: 'sim-bookshelf', // height 1.85m > 0.85m sill!
      position: [0, 0, -1.8],
    });
    const tallWinRes = validateFurniturePlacement({
      candidate: tallShelfAtWindow,
      furniture: [tallShelfAtWindow],
      room: TEST_ROOM,
      getCatalogItem,
    });
    expect(tallWinRes.severity).toBe('warning');
    expect(tallWinRes.issues.some((i) => i.code === 'window-obstruction')).toBe(true);
  });
});
