import { useMemo, useState } from 'react';
import { type ThreeEvent } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import { X } from 'lucide-react';
import { useSceneStore } from '@/stores/useSceneStore';
import { useEditorStore } from '@/stores/useEditorStore';
import { getCatalogItem } from '@/features/catalog/sampleCatalog';
import {
  computeNearestObjectClearances,
  computeObjectWallClearances,
  computePointToPointMeasurement,
} from '@/engine/measurement/measurementEngine';
import { snapValueToGrid } from '@/engine/snapping/snappingEngine';
import { formatLength } from '@/utils/units';

export function MeasurementLayer() {
  const [hoverPoint, setHoverPoint] = useState<[number, number, number] | null>(null);

  const room = useSceneStore((s) => s.room);
  const furniture = useSceneStore((s) => s.furniture);
  const selectedId = useSceneStore((s) => s.selectedFurnitureId);

  const unit = useEditorStore((s) => s.unit);
  const activeTool = useEditorStore((s) => s.activeTool);
  const showDimensions = useEditorStore((s) => s.showDimensions);
  const showMeasurements = useEditorStore((s) => s.showMeasurements);
  const isCleanExporting = useEditorStore((s) => s.isCleanExporting);
  const snapEnabled = useEditorStore((s) => s.snapEnabled);
  const gridSnapSize = useEditorStore((s) => s.gridSnapSize);
  const measurements = useEditorStore((s) => s.measurements);
  const pendingMeasureStart = useEditorStore((s) => s.pendingMeasureStart);
  const handleMeasureClickPoint = useEditorStore((s) => s.handleMeasureClickPoint);
  const removeMeasurement = useEditorStore((s) => s.removeMeasurement);

  const selectedObject = useMemo(
    () => furniture.find((f) => f.id === selectedId && f.visible !== false) ?? null,
    [furniture, selectedId],
  );

  const wallClearances = useMemo(() => {
    if (!selectedObject || !showDimensions || selectedObject.surfaceType === 'wall') return null;
    return computeObjectWallClearances(selectedObject, room, getCatalogItem);
  }, [selectedObject, room, showDimensions]);

  const neighborClearances = useMemo(() => {
    if (
      !selectedObject ||
      !showDimensions ||
      selectedObject.surfaceType === 'wall' ||
      selectedObject.surfaceType === 'rug'
    ) {
      return [];
    }
    return computeNearestObjectClearances(selectedObject, furniture, getCatalogItem, 1);
  }, [selectedObject, furniture, showDimensions]);

  const snapFloorPoint = (e: ThreeEvent<PointerEvent>): [number, number, number] => {
    const x = snapEnabled ? snapValueToGrid(e.point.x, gridSnapSize) : Number(e.point.x.toFixed(3));
    const z = snapEnabled ? snapValueToGrid(e.point.z, gridSnapSize) : Number(e.point.z.toFixed(3));
    return [x, 0.02, z];
  };

  const liveMeasurement = useMemo(() => {
    if (!pendingMeasureStart || !hoverPoint) return null;
    return computePointToPointMeasurement(pendingMeasureStart, hoverPoint);
  }, [pendingMeasureStart, hoverPoint]);

  if (isCleanExporting) return null;

  return (
    <group name="measurement-layer">
      {/* Interactive floor capture plane active ONLY when Measure tool is selected */}
      {activeTool === 'measure' && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.008, 0]}
          onPointerMove={(e) => {
            e.stopPropagation();
            if (pendingMeasureStart) {
              setHoverPoint(snapFloorPoint(e));
            }
          }}
          onPointerDown={(e) => {
            if (e.nativeEvent.button !== 0 && e.nativeEvent.pointerType !== 'touch') return;
            e.stopPropagation();
            const pt = snapFloorPoint(e);
            handleMeasureClickPoint(pt);
            setHoverPoint(null);
          }}
        >
          <planeGeometry args={[room.width + 6, room.length + 6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}

      {/* Selected Object Live Wall & Nearest-Neighbor Clearances */}
      {wallClearances &&
        (['north', 'south', 'west', 'east'] as const).map((w) => {
          const line = wallClearances[w];
          if (line.distance < 0.03) return null;
          return (
            <group key={`wall-clr-${w}`}>
              <Line
                points={[line.from, line.to]}
                color="#64748B"
                lineWidth={1.2}
                dashed
                dashSize={0.08}
                gapSize={0.05}
              />
              <Html position={line.midpoint} center zIndexRange={[8, 0]}>
                <div className="pointer-events-none select-none whitespace-nowrap rounded-md border border-neutral-200/90 bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-neutral-600 shadow-2xs dark:border-neutral-700 dark:bg-neutral-900/90 dark:text-neutral-300">
                  {formatLength(line.distance, unit)}
                </div>
              </Html>
            </group>
          );
        })}

      {neighborClearances.map((nc) => (
        <group key={`nbr-clr-${nc.neighborId}`}>
          <Line
            points={[nc.from, nc.to]}
            color={nc.gapEstimate === 'narrow-gap' ? '#F59E0B' : '#0EA5E9'}
            lineWidth={1.4}
            dashed
            dashSize={0.07}
            gapSize={0.04}
          />
          <Html position={nc.midpoint} center zIndexRange={[9, 0]}>
            <div className="pointer-events-none select-none whitespace-nowrap rounded-md border border-sky-200/90 bg-sky-50/92 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-800 shadow-2xs dark:border-sky-800 dark:bg-sky-950/90 dark:text-sky-200">
              Gap {formatLength(nc.distance, unit)}
            </div>
          </Html>
        </group>
      ))}

      {/* Pending Start Anchor + Rubber-band Live Tape Line */}
      {activeTool === 'measure' && pendingMeasureStart && (
        <group>
          <mesh position={pendingMeasureStart}>
            <sphereGeometry args={[0.045, 12, 12]} />
            <meshBasicMaterial color="#10B981" />
          </mesh>
          {hoverPoint && liveMeasurement && (
            <>
              <Line
                points={[pendingMeasureStart, hoverPoint]}
                color="#10B981"
                lineWidth={2}
                dashed
                dashSize={0.08}
                gapSize={0.04}
              />
              <mesh position={hoverPoint}>
                <sphereGeometry args={[0.04, 12, 12]} />
                <meshBasicMaterial color="#10B981" />
              </mesh>
              <Html position={liveMeasurement.midpoint} center zIndexRange={[15, 0]}>
                <div className="pointer-events-none select-none whitespace-nowrap rounded-full bg-emerald-500 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white shadow-sm">
                  {formatLength(liveMeasurement.euclideanDistance, unit)}
                </div>
              </Html>
            </>
          )}
        </group>
      )}

      {/* Saved User 2-Point Measurements */}
      {showMeasurements &&
        measurements.map((m) => {
          const calc = computePointToPointMeasurement(m.start, m.end);
          return (
            <group key={m.id}>
              <Line points={[m.start, m.end]} color="#059669" lineWidth={2} />
              <mesh position={m.start}>
                <sphereGeometry args={[0.038, 10, 10]} />
                <meshBasicMaterial color="#059669" />
              </mesh>
              <mesh position={m.end}>
                <sphereGeometry args={[0.038, 10, 10]} />
                <meshBasicMaterial color="#059669" />
              </mesh>
              <Html position={calc.midpoint} center zIndexRange={[14, 0]}>
                <div className="pointer-events-auto flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-300 bg-white/95 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 shadow-sm dark:border-emerald-800 dark:bg-neutral-900/95 dark:text-emerald-300">
                  <span>{formatLength(calc.euclideanDistance, unit)}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeMeasurement(m.id);
                    }}
                    className="rounded-full p-0.5 text-neutral-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950"
                    title="Delete measurement"
                    aria-label="Delete measurement"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              </Html>
            </group>
          );
        })}
    </group>
  );
}
