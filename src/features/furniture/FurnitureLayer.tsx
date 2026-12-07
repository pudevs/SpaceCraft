import { lazy, Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import type { Dimensions3D, FurnitureInstance, RoomConfig, SurfaceType, WallId } from '@/types/scene';
import { getCatalogItem } from '@/features/catalog/sampleCatalog';
import { ProceduralFurnitureMesh } from '@/features/furniture/ProceduralFurnitureMesh';
import { useSceneStore } from '@/stores/useSceneStore';

const GlbFurnitureMesh = lazy(() =>
  import('@/features/furniture/GlbFurnitureMesh').then((m) => ({ default: m.GlbFurnitureMesh })),
);
import { useEditorStore } from '@/stores/useEditorStore';
import { clampFurnitureToRoom, getScaledDimensions } from '@/engine/geometry/furnitureBounds';
import { validateFurniturePlacement } from '@/engine/collision/collisionEngine';
import {
  resolveSupportSurfacePlacement,
  resolveWallPlacement,
} from '@/engine/surface/surfacePlacement';
import {
  computeSnappedPosition,
  createEmptySnapMemory,
  snapRotationRadians,
  type SnapTargetObject,
} from '@/engine/snapping/snappingEngine';
import { clampNumber, formatDimensions, radToDeg } from '@/utils/units';

const HORIZONTAL_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const SCRATCH_NDC = new THREE.Vector2();
const SCRATCH_HIT = new THREE.Vector3();
const SCRATCH_RAYCASTER = new THREE.Raycaster();
const FALLBACK_DIMENSIONS: Dimensions3D = { width: 0.8, depth: 0.8, height: 0.8 };

function buildWireframeBoxPoints(w: number, h: number, d: number, pad = 0.03): Array<[number, number, number]> {
  const hw = w / 2 + pad;
  const hd = d / 2 + pad;
  const y0 = 0.015;
  const y1 = h + pad;
  // Continuous polyline tracing bottom loop, vertical posts, and top loop
  return [
    [-hw, y0, -hd],
    [hw, y0, -hd],
    [hw, y0, hd],
    [-hw, y0, hd],
    [-hw, y0, -hd],
    [-hw, y1, -hd],
    [hw, y1, -hd],
    [hw, y0, -hd],
    [hw, y1, -hd],
    [hw, y1, hd],
    [hw, y0, hd],
    [hw, y1, hd],
    [-hw, y1, hd],
    [-hw, y0, hd],
    [-hw, y1, hd],
    [-hw, y1, -hd],
  ];
}

function buildCirclePoints(radius: number, y: number, segments = 40): Array<[number, number, number]> {
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push([Math.cos(a) * radius, y, Math.sin(a) * radius]);
  }
  return pts;
}

interface FurnitureNodeProps {
  instance: FurnitureInstance;
  isSelected: boolean;
  room: RoomConfig;
  shadows: boolean;
}

function FurnitureItemNode({ instance, isSelected, room, shadows }: FurnitureNodeProps) {
  const groupRef = useRef<THREE.Group>(null);
  const catalogItem = getCatalogItem(instance.catalogId);
  const { camera, gl, invalidate } = useThree();

  const selectFurniture = useSceneStore((s) => s.selectFurniture);
  const commitFurniturePlacement = useSceneStore((s) => s.commitFurniturePlacement);
  const resizeFurnitureDimensions = useSceneStore((s) => s.resizeFurnitureDimensions);

  const activeTool = useEditorStore((s) => s.activeTool);
  const unit = useEditorStore((s) => s.unit);
  const dragPreview = useEditorStore((s) => s.dragPreview);
  const isCleanExporting = useEditorStore((s) => s.isCleanExporting);
  const setIsDraggingFurniture = useEditorStore((s) => s.setIsDraggingFurniture);
  const setRightPanelTab = useEditorStore((s) => s.setRightPanelTab);

  // Sync ref transform when store updates externally (Undo/Redo, Inspector numeric input, room resize)
  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    group.position.set(instance.position[0], instance.position[1], instance.position[2]);
    group.rotation.set(0, instance.rotationY, 0);
    group.scale.set(1, 1, 1);
  }, [instance.position, instance.rotationY, instance.scale]);

  const baseDimensions = catalogItem?.dimensions ?? FALLBACK_DIMENSIONS;
  const scaledDims = useMemo(
    () => getScaledDimensions(baseDimensions, instance.scale),
    [baseDimensions, instance.scale],
  );

  const wireframePoints = useMemo(
    () => buildWireframeBoxPoints(scaledDims.width, scaledDims.height, scaledDims.depth),
    [scaledDims.width, scaledDims.height, scaledDims.depth],
  );

  const frontIndicatorPoints = useMemo(() => {
    const hd = scaledDims.depth / 2 + 0.05;
    const y = 0.028;
    return [
      [-0.08, y, hd + 0.04],
      [0, y, hd + 0.14],
      [0.08, y, hd + 0.04],
    ] as Array<[number, number, number]>;
  }, [scaledDims.depth]);

  const rotateRingRadius = Math.max(0.45, Math.hypot(scaledDims.width, scaledDims.depth) * 0.56 + 0.12);
  const rotateRingPoints = useMemo(
    () => buildCirclePoints(rotateRingRadius, 0.03),
    [rotateRingRadius],
  );

  const startMoveOrRotateOrScale = (
    event: ThreeEvent<PointerEvent>,
    forcedMode?: 'move' | 'rotate' | 'scale',
  ) => {
    event.stopPropagation();

    const editorState = useEditorStore.getState();
    if (editorState.activeTool === 'measure') {
      editorState.handleMeasureClickPoint([
        Number(event.point.x.toFixed(3)),
        Number(Math.max(0, event.point.y).toFixed(3)),
        Number(event.point.z.toFixed(3)),
      ]);
      return;
    }

    const isTouch = event.nativeEvent.pointerType === 'touch';

    // Always select closest visible object on tap/click
    selectFurniture(instance.id);
    if (!isTouch) {
      setRightPanelTab('inspector');
    }

    if (instance.locked) {
      return;
    }

    if (isTouch && editorState.touchInteractionMode !== 'move') {
      return;
    }

    const mode = forcedMode ?? (isTouch ? 'move' : editorState.activeTool);
    if (mode === 'select') {
      return;
    }

    if (event.nativeEvent.button !== 0 && !isTouch) {
      return;
    }

    const group = groupRef.current;
    if (!group) return;

    const allowedSurfaces = catalogItem?.allowedSurfaces ?? [
      catalogItem?.placementSurface ?? 'floor',
    ];
    const isWallItem = allowedSurfaces.includes('wall') && !allowedSurfaces.includes('floor');
    const usesSupportSurface =
      allowedSurfaces.includes('tabletop') || allowedSurfaces.includes('shelf');

    const planeElevation = isWallItem ? 0 : instance.position[1];
    HORIZONTAL_PLANE.constant = -planeElevation;

    const hitPoint = new THREE.Vector3();
    if (!event.ray.intersectPlane(HORIZONTAL_PLANE, hitPoint)) {
      hitPoint.copy(event.point);
    }

    const initialPos: [number, number, number] = [
      instance.position[0],
      instance.position[1],
      instance.position[2],
    ];
    const initialRotY = instance.rotationY;
    const initialSurface: SurfaceType =
      instance.surfaceType ?? catalogItem?.placementSurface ?? 'floor';
    const initialParentId: string | null = instance.parentId ?? null;
    const initialHostWall: WallId | null = instance.hostWall ?? null;
    const startCancelSeq = editorState.cancelInteractionSeq;

    const dragOffsetX = group.position.x - hitPoint.x;
    const dragOffsetZ = group.position.z - hitPoint.z;
    const startAngle = Math.atan2(hitPoint.x - initialPos[0], hitPoint.z - initialPos[2]);
    const startDist = Math.max(
      0.15,
      Math.hypot(hitPoint.x - initialPos[0], hitPoint.z - initialPos[2]),
    );

    let hasChanged = false;
    let cancelled = false;
    let pendingScaleRatio = 1;
    let snapMemory = createEmptySnapMemory();
    let lastGuidesKey = '';
    let lastPreviewKey = '';
    let activeSurfaceType: SurfaceType = initialSurface;
    let activeParentId: string | null = initialParentId;
    let activeHostWall: WallId | null = initialHostWall;
    let lastValidPos: [number, number, number] = [initialPos[0], initialPos[1], initialPos[2]];
    let lastValidRotY = initialRotY;
    let lastValidSurface: SurfaceType = initialSurface;
    let lastValidParentId: string | null = initialParentId;
    let lastValidHostWall: WallId | null = initialHostWall;
    let latestSeverity: 'valid' | 'warning' | 'invalid' = 'valid';
    let latestInvalidMsg: string | undefined;

    const allSceneFurniture = useSceneStore.getState().furniture;
    const publishPreviewValidation = (
      candPos: [number, number, number],
      candRotY: number,
      candScale: [number, number, number] = instance.scale,
      candSurface: SurfaceType = activeSurfaceType,
      candParent: string | null = activeParentId,
      candWall: WallId | null = activeHostWall,
    ) => {
      const candidate: FurnitureInstance = {
        ...instance,
        position: candPos,
        rotationY: candRotY,
        scale: candScale,
        surfaceType: candSurface,
        parentId: candParent,
        hostWall: candWall,
      };
      const check = validateFurniturePlacement({
        candidate,
        furniture: allSceneFurniture,
        room,
        getCatalogItem,
      });
      latestSeverity = check.severity;
      const topIssue = check.issues[0];
      latestInvalidMsg = topIssue?.message;
      if (check.severity !== 'invalid') {
        lastValidPos = [candPos[0], candPos[1], candPos[2]];
        lastValidRotY = candRotY;
        lastValidSurface = candSurface;
        lastValidParentId = candParent;
        lastValidHostWall = candWall;
      }
      const key = `${check.severity}:${topIssue?.message ?? ''}`;
      if (key !== lastPreviewKey) {
        lastPreviewKey = key;
        useEditorStore.getState().setDragPreview({
          itemId: instance.id,
          severity: check.severity,
          message: topIssue?.message,
        });
      }
    };
    const snapNeighbors: SnapTargetObject[] = allSceneFurniture
      .filter((f) => f.id !== instance.id && f.parentId !== instance.id && f.visible !== false)
      .map((f) => {
        const cat = getCatalogItem(f.catalogId);
        return {
          id: f.id,
          position: f.position,
          dimensions: cat ? getScaledDimensions(cat.dimensions, f.scale) : FALLBACK_DIMENSIONS,
          rotationY: f.rotationY,
        };
      });

    setIsDraggingFurniture(true);
    document.body.style.cursor = mode === 'rotate' ? 'ew-resize' : mode === 'scale' ? 'nwse-resize' : 'grabbing';

    const cleanupListeners = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('blur', onPointerCancel);
      document.body.style.cursor = '';
      setIsDraggingFurniture(false);
      useEditorStore.getState().setActiveSnapGuides([]);
      useEditorStore.getState().setDragPreview(null);
    };

    const restoreInitialTransform = () => {
      cancelled = true;
      group.position.set(initialPos[0], initialPos[1], initialPos[2]);
      group.rotation.set(0, initialRotY, 0);
      group.scale.set(1, 1, 1);
      cleanupListeners();
      invalidate();
    };

    const onPointerMove = (moveEvent: PointerEvent) => {
      const liveEditor = useEditorStore.getState();
      if (liveEditor.cancelInteractionSeq !== startCancelSeq) {
        restoreInitialTransform();
        return;
      }

      const rect = gl.domElement.getBoundingClientRect();
      SCRATCH_NDC.x = ((moveEvent.clientX - rect.left) / rect.width) * 2 - 1;
      SCRATCH_NDC.y = -((moveEvent.clientY - rect.top) / rect.height) * 2 + 1;

      SCRATCH_RAYCASTER.setFromCamera(SCRATCH_NDC, camera);

      // Wall-mounted items snap directly onto the 4 interior room walls in 3D & 2D
      if (mode === 'move' && isWallItem) {
        HORIZONTAL_PLANE.constant = 0;
        const hasFloorFallback = SCRATCH_RAYCASTER.ray.intersectPlane(HORIZONTAL_PLANE, SCRATCH_HIT);
        const wallResolved = resolveWallPlacement({
          ray: {
            origin: [
              SCRATCH_RAYCASTER.ray.origin.x,
              SCRATCH_RAYCASTER.ray.origin.y,
              SCRATCH_RAYCASTER.ray.origin.z,
            ],
            direction: [
              SCRATCH_RAYCASTER.ray.direction.x,
              SCRATCH_RAYCASTER.ray.direction.y,
              SCRATCH_RAYCASTER.ray.direction.z,
            ],
          },
          fallbackXZ: hasFloorFallback
            ? [SCRATCH_HIT.x, SCRATCH_HIT.z]
            : [group.position.x, group.position.z],
          currentElevation: group.position.y,
          itemDimensions: scaledDims,
          room,
          gridSize: liveEditor.gridSnapSize,
          snapEnabled: liveEditor.snapEnabled,
        });

        activeSurfaceType = 'wall';
        activeParentId = null;
        activeHostWall = wallResolved.hostWall;
        group.position.set(
          wallResolved.position[0],
          wallResolved.position[1],
          wallResolved.position[2],
        );
        group.rotation.y = wallResolved.rotationY;
        publishPreviewValidation(
          wallResolved.position,
          wallResolved.rotationY,
          instance.scale,
          'wall',
          null,
          wallResolved.hostWall,
        );
        hasChanged = true;
        invalidate();
        return;
      }

      HORIZONTAL_PLANE.constant = -planeElevation;
      if (!SCRATCH_RAYCASTER.ray.intersectPlane(HORIZONTAL_PLANE, SCRATCH_HIT)) return;

      if (mode === 'rotate') {
        if (instance.surfaceType === 'wall') return;
        const currentAngle = Math.atan2(
          SCRATCH_HIT.x - initialPos[0],
          SCRATCH_HIT.z - initialPos[2],
        );
        const rawRot = initialRotY + (currentAngle - startAngle);
        const nextRot = snapRotationRadians(
          rawRot,
          liveEditor.rotationSnapAngle,
          liveEditor.snapEnabled,
        );
        const rotClamped = clampFurnitureToRoom(
          [group.position.x, initialPos[1], group.position.z],
          scaledDims,
          nextRot,
          room,
        );
        group.rotation.y = nextRot;
        group.position.set(rotClamped[0], rotClamped[1], rotClamped[2]);
        publishPreviewValidation([rotClamped[0], rotClamped[1], rotClamped[2]], nextRot);
        hasChanged = true;
        invalidate();
        return;
      }

      if (mode === 'scale') {
        if (!catalogItem?.allowResize) return;
        const dist = Math.hypot(SCRATCH_HIT.x - initialPos[0], SCRATCH_HIT.z - initialPos[2]);
        pendingScaleRatio = clampNumber(dist / startDist, 0.5, 2.2);
        group.scale.set(pendingScaleRatio, 1, pendingScaleRatio);
        const trialScale: [number, number, number] = [
          clampNumber(instance.scale[0] * pendingScaleRatio, 0.4, 2.5),
          instance.scale[1],
          clampNumber(instance.scale[2] * pendingScaleRatio, 0.4, 2.5),
        ];
        publishPreviewValidation(initialPos, initialRotY, trialScale);
        hasChanged = true;
        invalidate();
        return;
      }

      // Move mode with Grid, Wall, and Neighbor-Object Snapping + Anti-Jitter Hysteresis
      const rawX = SCRATCH_HIT.x + dragOffsetX;
      const rawZ = SCRATCH_HIT.z + dragOffsetZ;

      // Tabletop & Shelf items detect supporting furniture surfaces dynamically
      if (usesSupportSurface) {
        const supportHit = resolveSupportSurfacePlacement({
          movingId: instance.id,
          itemDimensions: scaledDims,
          itemRotationY: group.rotation.y,
          allowedSurfaces,
          cursorXZ: [rawX, rawZ],
          preferredElevation: initialPos[1],
          furniture: allSceneFurniture,
          getCatalogItem,
        });

        if (supportHit) {
          activeSurfaceType = supportHit.surfaceType;
          activeParentId = supportHit.parentId;
          activeHostWall = null;
          if (lastGuidesKey !== '') {
            lastGuidesKey = '';
            liveEditor.setActiveSnapGuides([]);
          }
          group.position.set(
            supportHit.position[0],
            supportHit.position[1],
            supportHit.position[2],
          );
          publishPreviewValidation(
            supportHit.position,
            group.rotation.y,
            instance.scale,
            supportHit.surfaceType,
            supportHit.parentId,
            null,
          );
          hasChanged = true;
          invalidate();
          return;
        }

        // Off all compatible tables/shelves -> drop preview to floor so validation highlights unsupported state
        activeSurfaceType = 'floor';
        activeParentId = null;
        activeHostWall = null;
      }

      const snapped = computeSnappedPosition({
        rawPosition: [rawX, usesSupportSurface ? 0 : initialPos[1], rawZ],
        movingId: instance.id,
        dimensions: scaledDims,
        rotationY: group.rotation.y,
        room,
        neighbors: snapNeighbors,
        config: {
          enabled: liveEditor.snapEnabled,
          gridSize: liveEditor.gridSnapSize,
          wallSnapEnabled: liveEditor.wallSnapEnabled,
          wallOffset: liveEditor.wallSnapOffset,
          objectSnapEnabled: liveEditor.objectSnapEnabled,
        },
        previousMemory: snapMemory,
      });
      snapMemory = snapped.memory;

      const nextGuidesKey = snapped.guides
        .map((g) => `${g.axis}:${g.start[0].toFixed(2)},${g.start[2].toFixed(2)}->${g.end[0].toFixed(2)},${g.end[2].toFixed(2)}`)
        .join('|');
      if (nextGuidesKey !== lastGuidesKey) {
        lastGuidesKey = nextGuidesKey;
        liveEditor.setActiveSnapGuides(snapped.guides);
      }

      group.position.set(snapped.position[0], snapped.position[1], snapped.position[2]);
      publishPreviewValidation(snapped.position, group.rotation.y);
      hasChanged = true;
      invalidate();
    };

    const onPointerCancel = () => {
      restoreInitialTransform();
    };

    const onPointerUp = () => {
      if (cancelled) return;
      const liveCancelSeq = useEditorStore.getState().cancelInteractionSeq;
      if (liveCancelSeq !== startCancelSeq) {
        restoreInitialTransform();
        return;
      }

      cleanupListeners();

      if (!hasChanged) {
        invalidate();
        return;
      }

      if (mode === 'scale' && catalogItem?.allowResize) {
        group.scale.set(1, 1, 1);
        if (latestSeverity === 'invalid') {
          useEditorStore
            .getState()
            .pushToast('Resize blocked', 'warning', latestInvalidMsg ?? 'Target size collides with room or furniture.');
          invalidate();
          return;
        }
        const targetW = clampNumber(
          scaledDims.width * pendingScaleRatio,
          catalogItem.dimensions.width * 0.4,
          catalogItem.dimensions.width * 2.5,
        );
        const targetD = clampNumber(
          scaledDims.depth * pendingScaleRatio,
          catalogItem.dimensions.depth * 0.4,
          catalogItem.dimensions.depth * 2.5,
        );
        resizeFurnitureDimensions(instance.id, { width: targetW, depth: targetD });
        invalidate();
        return;
      }

      // If released on an invalid placement, snap back cleanly to nearest valid pose (or initial pose)
      if (latestSeverity === 'invalid') {
        group.position.set(lastValidPos[0], lastValidPos[1], lastValidPos[2]);
        group.rotation.set(0, lastValidRotY, 0);
        activeSurfaceType = lastValidSurface;
        activeParentId = lastValidParentId;
        activeHostWall = lastValidHostWall;
        useEditorStore
          .getState()
          .pushToast(
            'Placement blocked',
            'warning',
            latestInvalidMsg ?? 'Restored to nearest valid position.',
          );
        const movedFromStart =
          Math.hypot(lastValidPos[0] - initialPos[0], lastValidPos[2] - initialPos[2]) > 0.002 ||
          Math.abs(lastValidPos[1] - initialPos[1]) > 0.002 ||
          Math.abs(lastValidRotY - initialRotY) > 0.002;
        if (!movedFromStart) {
          invalidate();
          return;
        }
      }

      // Propagate delta to children if moving/rotating a supporting parent
      const finalPos: [number, number, number] = [
        Number(group.position.x.toFixed(3)),
        Number(group.position.y.toFixed(3)),
        Number(group.position.z.toFixed(3)),
      ];
      const finalRot = Number(group.rotation.y.toFixed(4));
      const dx = finalPos[0] - initialPos[0];
      const dy = finalPos[1] - initialPos[1];
      const dz = finalPos[2] - initialPos[2];
      const dRot = finalRot - initialRotY;
      const cos = Math.cos(dRot);
      const sin = Math.sin(dRot);

      const allFurniture = useSceneStore.getState().furniture;
      const updates: Array<{
        id: string;
        position: [number, number, number];
        rotationY?: number;
        surfaceType?: SurfaceType;
        parentId?: string | null;
        hostWall?: WallId | null;
      }> = [
        {
          id: instance.id,
          position: finalPos,
          rotationY: finalRot,
          surfaceType: activeSurfaceType,
          parentId: activeParentId,
          hostWall: activeHostWall,
        },
      ];

      for (const child of allFurniture) {
        if (child.parentId !== instance.id) continue;
        const rx = child.position[0] - initialPos[0];
        const rz = child.position[2] - initialPos[2];
        updates.push({
          id: child.id,
          position: [
            Number((initialPos[0] + dx + rx * cos + rz * sin).toFixed(3)),
            Number((child.position[1] + dy).toFixed(3)),
            Number((initialPos[2] + dz - rx * sin + rz * cos).toFixed(3)),
          ],
          rotationY: Number((child.rotationY + dRot).toFixed(4)),
        });
      }

      commitFurniturePlacement(instance.id, updates);
      invalidate();
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('blur', onPointerCancel);
  };

  const activeValidation =
    dragPreview?.itemId === instance.id ? dragPreview.severity : 'valid';
  const outlineColor =
    activeValidation === 'invalid'
      ? '#EF4444'
      : activeValidation === 'warning'
        ? '#F59E0B'
        : instance.locked
          ? '#D97706'
          : '#10B981';

  return (
    <group
      ref={groupRef}
      position={instance.position}
      rotation={[0, instance.rotationY, 0]}
      onPointerDown={(e) => startMoveOrRotateOrScale(e)}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (!useEditorStore.getState().isDraggingFurniture) {
          document.body.style.cursor = instance.locked ? 'pointer' : 'grab';
        }
      }}
      onPointerOut={() => {
        if (!useEditorStore.getState().isDraggingFurniture) {
          document.body.style.cursor = '';
        }
      }}
    >
      {catalogItem ? (
        catalogItem.modelType === 'glb' && catalogItem.modelUrl ? (
          <Suspense
            fallback={
              <mesh position={[0, scaledDims.height / 2, 0]}>
                <boxGeometry args={[scaledDims.width, scaledDims.height, scaledDims.depth]} />
                <meshStandardMaterial color={instance.color} transparent opacity={0.32} />
              </mesh>
            }
          >
            <GlbFurnitureMesh
              modelUrl={catalogItem.modelUrl}
              fallbackKind={catalogItem.proceduralKind}
              dimensions={scaledDims}
              allowResize={catalogItem.allowResize}
              color={instance.color}
              accentColor={catalogItem.accentColor}
              shadows={shadows}
              validationState={activeValidation}
            />
          </Suspense>
        ) : (
          <ProceduralFurnitureMesh
            kind={catalogItem.proceduralKind}
            dimensions={scaledDims}
            color={instance.color}
            accentColor={catalogItem.accentColor}
            shadows={shadows}
            validationState={activeValidation}
          />
        )
      ) : (
        <mesh position={[0, 0.4, 0]} castShadow={shadows}>
          <boxGeometry args={[0.8, 0.8, 0.8]} />
          <meshStandardMaterial color="#F59E0B" roughness={0.7} />
        </mesh>
      )}

      {isSelected && !isCleanExporting && (
        <group>
          <Line
            points={wireframePoints}
            color={outlineColor}
            lineWidth={1.6}
            dashed={activeValidation === 'invalid'}
            dashSize={0.08}
            gapSize={0.05}
          />
          <Line points={frontIndicatorPoints} color={outlineColor} lineWidth={2.2} />

          {/* Interactive Rotate Handle Ring when Rotate tool is active */}
          {activeTool === 'rotate' && !instance.locked && instance.surfaceType !== 'wall' && (
            <group>
              <Line points={rotateRingPoints} color="#0EA5E9" lineWidth={2} />
              <mesh
                position={[0, 0.04, rotateRingRadius]}
                onPointerDown={(e) => startMoveOrRotateOrScale(e, 'rotate')}
              >
                <sphereGeometry args={[0.065, 12, 12]} />
                <meshBasicMaterial color="#0EA5E9" />
              </mesh>
            </group>
          )}

          {/* Interactive Corner Scale Handles when Scale tool is active & allowed */}
          {activeTool === 'scale' && !instance.locked && catalogItem?.allowResize && (
            <group>
              {[
                [-scaledDims.width / 2 - 0.04, scaledDims.depth / 2 + 0.04],
                [scaledDims.width / 2 + 0.04, scaledDims.depth / 2 + 0.04],
                [scaledDims.width / 2 + 0.04, -scaledDims.depth / 2 - 0.04],
                [-scaledDims.width / 2 - 0.04, -scaledDims.depth / 2 - 0.04],
              ].map(([hx, hz], idx) => (
                <mesh
                  key={idx}
                  position={[hx ?? 0, 0.04, hz ?? 0]}
                  onPointerDown={(e) => startMoveOrRotateOrScale(e, 'scale')}
                >
                  <boxGeometry args={[0.09, 0.09, 0.09]} />
                  <meshBasicMaterial color="#10B981" />
                </mesh>
              ))}
            </group>
          )}

          {/* Lightweight contextual floating object tag */}
          <Html
            position={[0, scaledDims.height + 0.16, 0]}
            center
            zIndexRange={[12, 0]}
          >
            <div className="pointer-events-none select-none whitespace-nowrap rounded-full border border-neutral-200/90 bg-white/92 px-2.5 py-0.5 text-[10px] font-medium text-neutral-800 shadow-xs backdrop-blur-xs dark:border-neutral-700 dark:bg-neutral-900/92 dark:text-neutral-100">
              <span className="font-semibold">{instance.name}</span>
              <span className="mx-1 text-neutral-400">·</span>
              <span className="font-mono text-neutral-500 dark:text-neutral-300">
                {formatDimensions(scaledDims.width, scaledDims.depth, scaledDims.height, unit)}
              </span>
              {instance.locked && (
                <span className="ml-1 text-amber-600 dark:text-amber-400">· Locked</span>
              )}
              {activeValidation === 'invalid' && (
                <span className="ml-1 font-bold text-rose-600 dark:text-rose-400">
                  · ⚠ Collision Blocked
                </span>
              )}
              {activeValidation === 'warning' && (
                <span className="ml-1 font-semibold text-amber-600 dark:text-amber-400">
                  · ! Clearance Warning
                </span>
              )}
              {activeTool === 'rotate' && (
                <span className="ml-1 font-mono text-sky-600 dark:text-sky-400">
                  · {radToDeg(instance.rotationY)}°
                </span>
              )}
            </div>
          </Html>
        </group>
      )}
    </group>
  );
}

export function FurnitureLayer({ shadows }: { shadows: boolean }) {
  const furniture = useSceneStore((s) => s.furniture);
  const room = useSceneStore((s) => s.room);
  const selectedId = useSceneStore((s) => s.selectedFurnitureId);
  const activeSnapGuides = useEditorStore((s) => s.activeSnapGuides);

  const visibleFurniture = useMemo(
    () => furniture.filter((inst) => inst.visible !== false),
    [furniture],
  );

  return (
    <group name="furniture-layer">
      {visibleFurniture.map((inst) => (
        <FurnitureItemNode
          key={inst.id}
          instance={inst}
          isSelected={inst.id === selectedId}
          room={room}
          shadows={shadows}
        />
      ))}

      {activeSnapGuides.map((guide, idx) => (
        <Line
          key={`snap-guide-${idx}`}
          points={[guide.start, guide.end]}
          color={guide.axis === 'wall' ? '#10B981' : '#0EA5E9'}
          lineWidth={1.8}
          dashed
          dashSize={0.12}
          gapSize={0.06}
        />
      ))}
    </group>
  );
}
