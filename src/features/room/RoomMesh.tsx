import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import type { RoomConfig, UnitSystem, ViewMode, WallId } from '@/types/scene';
import {
  CUTAWAY_CURB_HEIGHT,
  WALL_IDS,
  clampOpeningToWall,
  computeDoorClearanceZone,
  computeWallCutaway,
  computeWallSegments,
  getOpeningOffsetFromWorldPoint,
  getWallWorldTransform,
  type NormalizedOpening,
  type WallVisibilityState,
} from '@/engine/geometry/roomGeometry';
import {
  buildWallGlassGeometry,
  buildWallSegmentsGeometry,
  buildWallTrimGeometry,
} from '@/features/room/roomMeshBuilder';
import { getFloorTexture, getWallTexture } from '@/features/materials/proceduralTextures';
import { useSceneStore } from '@/stores/useSceneStore';
import { useEditorStore } from '@/stores/useEditorStore';
import { adjustHexBrightness } from '@/utils/color';
import { formatLength } from '@/utils/units';

const OPENING_DRAG_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const OPENING_DRAG_RAYCASTER = new THREE.Raycaster();
const OPENING_DRAG_NDC = new THREE.Vector2();
const OPENING_DRAG_POINT = new THREE.Vector3();

interface RoomMeshProps {
  room: RoomConfig;
  viewMode: ViewMode;
  wallCutaway: boolean;
  showDimensions: boolean;
  unit: UnitSystem;
  textureSize: number;
  shadows: boolean;
  isDark: boolean;
}

interface OpeningDragState {
  id: string;
  pointerId: number;
  opening: NormalizedOpening;
  offsetFromStart: number;
}

function DoorClearanceOverlay({
  opening,
  room,
  is2D,
}: {
  opening: NormalizedOpening;
  room: RoomConfig;
  is2D: boolean;
}) {
  const doorZone = useMemo(
    () => computeDoorClearanceZone(opening, room),
    [opening, room],
  );

  const sectorShapeGeometry = useMemo(() => {
    if (!is2D) return null;
    const pts = doorZone.localArcPoints;
    if (pts.length < 3) return null;
    const shape = new THREE.Shape();
    const first = pts[0]!;
    shape.moveTo(first[0], -first[2]);
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i]!;
      shape.lineTo(p[0], -p[2]);
    }
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, [is2D, doorZone.localArcPoints]);

  useEffect(() => {
    return () => {
      sectorShapeGeometry?.dispose();
    };
  }, [sectorShapeGeometry]);

  return (
    <group position={[opening.centerU, 0, 0]}>
      {is2D && sectorShapeGeometry && (
        <mesh position={[0, 0.016, 0]} geometry={sectorShapeGeometry}>
          <meshBasicMaterial
            color="#10B981"
            transparent
            opacity={0.14}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
      <Line
        points={doorZone.localArcPoints}
        color={is2D ? '#10B981' : '#94A3B8'}
        lineWidth={is2D ? 1.8 : 1.1}
        transparent
        opacity={is2D ? 0.9 : 0.5}
      />
    </group>
  );
}

function RoomWall({
  room,
  wall,
  visibility,
  viewMode,
  wallTexture,
  shadows,
  onOpeningPointerDown,
}: {
  room: RoomConfig;
  wall: WallId;
  visibility: WallVisibilityState;
  viewMode: ViewMode;
  wallTexture: ReturnType<typeof getWallTexture>;
  shadows: boolean;
  onOpeningPointerDown: (
    event: ThreeEvent<PointerEvent>,
    opening: NormalizedOpening,
  ) => void;
}) {
  const transform = useMemo(() => getWallWorldTransform(room, wall), [room, wall]);
  const { segments, openings } = useMemo(() => computeWallSegments(room, wall), [room, wall]);

  const is2D = viewMode === '2d';
  const isCutaway = !is2D && visibility === 'cutaway';
  const capColor = useMemo(() => adjustHexBrightness(room.wallColor, -0.08), [room.wallColor]);

  // Batched wall segments (3D full wall or 2D low plan wall)
  const wallSegmentsGeo = useMemo(() => {
    if (isCutaway) return null;
    const uvScale = (room.wallTextureRepeat ?? 1) / 2.4;
    if (is2D) {
      const planHeight = 0.28;
      const planSegments = segments
        .filter((seg) => seg.centerY - seg.height / 2 < 0.05)
        .map((seg) => ({
          ...seg,
          height: planHeight,
          centerY: planHeight / 2,
        }));
      return buildWallSegmentsGeometry(planSegments, transform.span, room.wallThickness, uvScale);
    }
    return buildWallSegmentsGeometry(segments, transform.span, room.wallThickness, uvScale);
  }, [isCutaway, is2D, segments, transform.span, room.wallThickness, room.wallTextureRepeat]);

  // Batched static trim (cap, baseboards, window frames & mullions, door jambs & leaf)
  const wallTrimGeo = useMemo(() => {
    if (isCutaway) return null;
    return buildWallTrimGeometry({
      room,
      wallSpan: transform.span,
      segments,
      openings,
      is2D,
    });
  }, [isCutaway, room, transform.span, segments, openings, is2D]);

  // Batched translucent window glass panes
  const wallGlassGeo = useMemo(() => {
    if (isCutaway) return null;
    return buildWallGlassGeometry(openings);
  }, [isCutaway, openings]);

  useEffect(() => {
    return () => {
      wallSegmentsGeo?.dispose();
    };
  }, [wallSegmentsGeo]);

  useEffect(() => {
    return () => {
      wallTrimGeo?.dispose();
    };
  }, [wallTrimGeo]);

  useEffect(() => {
    return () => {
      wallGlassGeo?.dispose();
    };
  }, [wallGlassGeo]);

  if (isCutaway) {
    return (
      <group position={transform.position} rotation={[0, transform.rotationY, 0]}>
        <mesh position={[0, CUTAWAY_CURB_HEIGHT / 2, 0]} receiveShadow={shadows}>
          <boxGeometry args={[transform.span, CUTAWAY_CURB_HEIGHT, room.wallThickness]} />
          <meshStandardMaterial color={capColor} roughness={0.88} />
        </mesh>
      </group>
    );
  }

  const doors = openings.filter((op) => op.type === 'door');

  return (
    <group position={transform.position} rotation={[0, transform.rotationY, 0]}>
      {wallSegmentsGeo && (
        <mesh
          geometry={wallSegmentsGeo}
          castShadow={!is2D && shadows}
          receiveShadow={!is2D && shadows}
        >
          {is2D ? (
            <meshStandardMaterial color="#334155" roughness={0.85} />
          ) : (
            <meshStandardMaterial
              map={wallTexture ?? undefined}
              color={wallTexture ? '#FFFFFF' : room.wallColor}
              roughness={room.wallRoughness ?? 0.88}
              metalness={0.02}
            />
          )}
        </mesh>
      )}

      {wallTrimGeo && (
        <mesh geometry={wallTrimGeo} castShadow={!is2D && shadows} receiveShadow={!is2D && shadows}>
          <meshStandardMaterial vertexColors roughness={0.65} metalness={0.05} />
        </mesh>
      )}

      {wallGlassGeo && (
        <mesh geometry={wallGlassGeo}>
          <meshStandardMaterial
            color="#DCEEF8"
            transparent
            opacity={0.34}
            roughness={0.12}
            metalness={0.08}
          />
        </mesh>
      )}

      {/* Door swing clearance arcs & 2D sector fills */}
      {doors.map((door) => (
        <DoorClearanceOverlay key={door.id} opening={door} room={room} is2D={is2D} />
      ))}

      {/* Invisible 2D plan drag handles for doors & windows */}
      {is2D &&
        openings.map((op) => (
          <mesh
            key={`hit-${op.id}`}
            position={[op.centerU, 0.31, 0]}
            onPointerDown={(event) => onOpeningPointerDown(event, op)}
          >
            <boxGeometry args={[op.width, 0.06, room.wallThickness + 0.06]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        ))}
    </group>
  );
}

export function RoomMesh({
  room,
  viewMode,
  wallCutaway,
  showDimensions,
  unit,
  textureSize,
  shadows,
  isDark,
}: RoomMeshProps) {
  const [cutawayState, setCutawayState] = useState<Record<WallId, WallVisibilityState>>({
    north: 'full',
    south: 'cutaway',
    west: 'full',
    east: 'cutaway',
  });
  const lastKeyRef = useRef<string>('full|cutaway|full|cutaway');
  const [openingDrag, setOpeningDrag] = useState<OpeningDragState | null>(null);
  const openingDragRef = useRef<OpeningDragState | null>(null);
  const openingDragCleanupRef = useRef<(() => void) | null>(null);
  const { camera, gl } = useThree();
  const updateOpening = useSceneStore((s) => s.updateOpening);
  const activeTool = useEditorStore((s) => s.activeTool);

  const displayRoom = useMemo(() => {
    if (!openingDrag) return room;
    return {
      ...room,
      openings: room.openings.map((opening) =>
        opening.id === openingDrag.id
          ? clampOpeningToWall(
              { ...opening, offsetFromStart: openingDrag.offsetFromStart },
              room,
            )
          : opening,
      ),
    };
  }, [room, openingDrag]);

  const startOpeningDrag = (
    event: ThreeEvent<PointerEvent>,
    opening: NormalizedOpening,
  ) => {
    if (viewMode !== '2d' || activeTool === 'measure' || event.button !== 0) return;
    event.stopPropagation();
    if (openingDragRef.current) return;

    const canvas = gl.domElement;
    const initialDrag: OpeningDragState = {
      id: opening.id,
      pointerId: event.pointerId,
      opening,
      offsetFromStart: opening.offsetFromStart,
    };
    openingDragRef.current = initialDrag;
    setOpeningDrag(initialDrag);
    useEditorStore.getState().setIsDraggingOpening(true);
    canvas.setPointerCapture(event.pointerId);

    const handlePointerMove = (pointerEvent: PointerEvent) => {
      const current = openingDragRef.current;
      if (!current || pointerEvent.pointerId !== current.pointerId) return;

      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      OPENING_DRAG_NDC.set(
        ((pointerEvent.clientX - rect.left) / rect.width) * 2 - 1,
        -((pointerEvent.clientY - rect.top) / rect.height) * 2 + 1,
      );
      OPENING_DRAG_RAYCASTER.setFromCamera(OPENING_DRAG_NDC, camera);
      const point = OPENING_DRAG_RAYCASTER.ray.intersectPlane(
        OPENING_DRAG_PLANE,
        OPENING_DRAG_POINT,
      );
      if (!point) return;

      const offsetFromStart = clampOpeningToWall(
        {
          ...current.opening,
          offsetFromStart: getOpeningOffsetFromWorldPoint(
            current.opening,
            [point.x, point.y, point.z],
            room,
          ),
        },
        room,
      ).offsetFromStart;
      if (Math.abs(offsetFromStart - current.offsetFromStart) < 0.001) return;

      const nextDrag = { ...current, offsetFromStart };
      openingDragRef.current = nextDrag;
      setOpeningDrag(nextDrag);
    };

    const finishDrag = (pointerEvent: PointerEvent, commit: boolean) => {
      const current = openingDragRef.current;
      if (!current || pointerEvent.pointerId !== current.pointerId) return;
      if (commit && Math.abs(current.offsetFromStart - opening.offsetFromStart) > 0.001) {
        updateOpening(current.id, { offsetFromStart: current.offsetFromStart });
      }
      openingDragRef.current = null;
      setOpeningDrag(null);
      useEditorStore.getState().setIsDraggingOpening(false);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointercancel', handlePointerCancel);
      canvas.removeEventListener('lostpointercapture', handlePointerCancel);
      if (canvas.hasPointerCapture(current.pointerId)) {
        canvas.releasePointerCapture(current.pointerId);
      }
      openingDragCleanupRef.current = null;
    };

    const handlePointerUp = (pointerEvent: PointerEvent) => finishDrag(pointerEvent, true);
    const handlePointerCancel = (pointerEvent: PointerEvent) => finishDrag(pointerEvent, false);

    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointercancel', handlePointerCancel);
    canvas.addEventListener('lostpointercapture', handlePointerCancel);
    openingDragCleanupRef.current = () => {
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointercancel', handlePointerCancel);
      canvas.removeEventListener('lostpointercapture', handlePointerCancel);
      if (canvas.hasPointerCapture(initialDrag.pointerId)) {
        canvas.releasePointerCapture(initialDrag.pointerId);
      }
      openingDragRef.current = null;
      useEditorStore.getState().setIsDraggingOpening(false);
    };
  };

  // Recompute wall cutaway cleanly only when the visibility bitmask changes (zero per-frame setState)
  useFrame(({ camera }) => {
    const next = computeWallCutaway(
      [camera.position.x, camera.position.y, camera.position.z],
      room,
      wallCutaway && viewMode === '3d',
    );
    const key = `${next.north}|${next.south}|${next.west}|${next.east}`;
    if (key !== lastKeyRef.current) {
      lastKeyRef.current = key;
      setCutawayState(next);
    }
  });

  useEffect(() => {
    return () => openingDragCleanupRef.current?.();
  }, []);

  const floorTexture = useMemo(() => {
    const tex = getFloorTexture(room.floorMaterial, room.floorColor, textureSize);
    if (tex) {
      const rep = room.floorTextureRepeat ?? 1;
      tex.repeat.set(
        Math.max(0.5, (room.width / 2.2) * rep),
        Math.max(0.5, (room.length / 2.2) * rep),
      );
    }
    return tex;
  }, [
    room.floorMaterial,
    room.floorColor,
    room.width,
    room.length,
    room.floorTextureRepeat,
    textureSize,
  ]);

  const wallTexture = useMemo(
    () => getWallTexture(room.wallMaterial, room.wallColor, textureSize),
    [room.wallMaterial, room.wallColor, textureSize],
  );

  const compassRingPoints = useMemo(() => {
    const radius = Math.hypot(room.width, room.length) * 0.56 + 0.35;
    const pts: Array<[number, number, number]> = [];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      pts.push([Math.cos(angle) * radius, -0.055, Math.sin(angle) * radius]);
    }
    return pts;
  }, [room.width, room.length]);

  const slabW = room.width + room.wallThickness * 2;
  const slabL = room.length + room.wallThickness * 2;
  const slabThickness = 0.08;

  return (
    <group name="room-assembly">
      {/* Architectural plinth base slab */}
      <mesh position={[0, -slabThickness / 2 - 0.002, 0]} receiveShadow={shadows}>
        <boxGeometry args={[slabW, slabThickness, slabL]} />
        <meshStandardMaterial color={isDark ? '#1F2937' : '#E5E7EB'} roughness={0.92} />
      </mesh>

      {/* Finished interior floor plane (y = 0) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow={shadows}>
        <planeGeometry args={[room.width, room.length]} />
        <meshStandardMaterial
          map={floorTexture ?? undefined}
          color={floorTexture ? '#FFFFFF' : room.floorColor}
          roughness={
            room.floorRoughness ??
            (room.floorMaterial === 'ceramic-tile'
              ? 0.45
              : room.floorMaterial === 'neutral-carpet'
                ? 0.96
                : 0.74)
          }
          metalness={0.04}
        />
      </mesh>

      {/* Subtle studio compass ring around diorama */}
      {viewMode === '3d' && (
        <Line
          points={compassRingPoints}
          color={isDark ? '#34D399' : '#5EEAD4'}
          lineWidth={1.25}
          transparent
          opacity={isDark ? 0.35 : 0.65}
        />
      )}

      {/* 4 parametric walls */}
      {WALL_IDS.map((wall) => (
        <RoomWall
          key={wall}
          room={displayRoom}
          wall={wall}
          visibility={cutawayState[wall]}
          viewMode={viewMode}
          wallTexture={wallTexture}
          shadows={shadows}
          onOpeningPointerDown={startOpeningDrag}
        />
      ))}

      {/* Exterior room dimension annotations */}
      {showDimensions && (
        <group>
          <Line
            points={[
              [-room.width / 2, 0.01, room.length / 2 + room.wallThickness + 0.35],
              [room.width / 2, 0.01, room.length / 2 + room.wallThickness + 0.35],
            ]}
            color={isDark ? '#6EE7B7' : '#059669'}
            lineWidth={1.2}
          />
          <Html
            position={[0, 0.04, room.length / 2 + room.wallThickness + 0.56]}
            center
            zIndexRange={[10, 0]}
          >
            <div className="pointer-events-none select-none whitespace-nowrap rounded-full border border-neutral-200/90 bg-white/90 px-2 py-0.5 text-[11px] font-medium text-neutral-700 shadow-xs backdrop-blur-xs dark:border-neutral-700 dark:bg-neutral-900/90 dark:text-neutral-200">
              W {formatLength(room.width, unit)}
            </div>
          </Html>

          <Line
            points={[
              [room.width / 2 + room.wallThickness + 0.35, 0.01, -room.length / 2],
              [room.width / 2 + room.wallThickness + 0.35, 0.01, room.length / 2],
            ]}
            color={isDark ? '#6EE7B7' : '#059669'}
            lineWidth={1.2}
          />
          <Html
            position={[room.width / 2 + room.wallThickness + 0.68, 0.04, 0]}
            center
            zIndexRange={[10, 0]}
          >
            <div className="pointer-events-none select-none whitespace-nowrap rounded-full border border-neutral-200/90 bg-white/90 px-2 py-0.5 text-[11px] font-medium text-neutral-700 shadow-xs backdrop-blur-xs dark:border-neutral-700 dark:bg-neutral-900/90 dark:text-neutral-200">
              L {formatLength(room.length, unit)}
            </div>
          </Html>
        </group>
      )}
    </group>
  );
}
