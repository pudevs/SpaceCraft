import { DoorOpen, Plus, RotateCcw, Sparkles, SunMedium, Trash2, Grid2X2 } from 'lucide-react';
import { useSceneStore } from '@/stores/useSceneStore';
import { useEditorStore } from '@/stores/useEditorStore';
import type {
  DoorHingeSide,
  DoorSwingDirection,
  FloorMaterialType,
  LightingPreset,
  WallId,
  WallMaterialType,
} from '@/types/scene';
import { NumericInput } from '@/components/ui/NumericInput';
import { getWallSpan } from '@/engine/geometry/roomGeometry';
import { formatArea, metersToUnit, unitToMeters } from '@/utils/units';
import { cn } from '@/utils/cn';

const WALL_MATERIALS: ReadonlyArray<{
  id: WallMaterialType;
  label: string;
  preview: string;
}> = [
  { id: 'paint', label: 'Paint', preview: '#F6F5F2' },
  { id: 'matte-plaster', label: 'Plaster', preview: '#EFECE6' },
  { id: 'concrete', label: 'Concrete', preview: '#C5C8CC' },
  { id: 'wood-panel', label: 'Wood Panel', preview: '#C7A27A' },
  { id: 'wallpaper', label: 'Wallpaper', preview: '#E5E0D5' },
];

const FLOOR_MATERIALS: ReadonlyArray<{
  id: FloorMaterialType;
  label: string;
  preview: string;
}> = [
  { id: 'light-oak', label: 'Light Oak', preview: '#D7BC9A' },
  { id: 'dark-wood', label: 'Dark Wood', preview: '#7F5C3F' },
  { id: 'ceramic-tile', label: 'Ceramic Tile', preview: '#E5E7EB' },
  { id: 'polished-concrete', label: 'Concrete', preview: '#A8ADB4' },
  { id: 'vinyl', label: 'Vinyl', preview: '#C9B396' },
  { id: 'neutral-carpet', label: 'Carpet', preview: '#D6D1C7' },
];

const LIGHTING_PRESETS: ReadonlyArray<{
  id: LightingPreset;
  label: string;
}> = [
  { id: 'neutral-daylight', label: 'Daylight' },
  { id: 'warm-indoor', label: 'Warm Indoor' },
  { id: 'cool-indoor', label: 'Cool Indoor' },
];

const WALL_SWATCHES = ['#EFECE6', '#FFFFFF', '#E6DFD3', '#D6DDD7', '#CBD5DF', '#3A4D44'];
const FLOOR_SWATCHES = ['#C69F73', '#D9BF9D', '#9B7552', '#E5E3DE', '#B9BDC2', '#6C665E'];
const WALL_SIDES: readonly WallId[] = ['north', 'east', 'south', 'west'] as const;

export function RoomBuilderPanel() {
  const room = useSceneStore((s) => s.room);
  const updateRoom = useSceneStore((s) => s.updateRoom);
  const addOpening = useSceneStore((s) => s.addOpening);
  const updateOpening = useSceneStore((s) => s.updateOpening);
  const removeOpening = useSceneStore((s) => s.removeOpening);
  const resetToNewRoom = useSceneStore((s) => s.resetToNewRoom);
  const loadDefaultLivingRoom = useSceneStore((s) => s.loadDefaultLivingRoom);

  const unit = useEditorStore((s) => s.unit);
  const pushToast = useEditorStore((s) => s.pushToast);

  const step = unit === 'cm' ? 5 : 0.1;

  const handleDimCommit = (field: 'width' | 'length' | 'height', valInUnit: number) => {
    updateRoom({ [field]: unitToMeters(valInUnit, unit) });
  };

  return (
    <div className="space-y-5 p-3.5">
      {/* Room Dimensions */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-neutral-800 dark:text-neutral-100">
            Room Dimensions
          </h3>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            {formatArea(room.width, room.length)}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { key: 'width', label: 'Width (X)', minM: 1.8, maxM: 20 },
              { key: 'length', label: 'Length (Z)', minM: 1.8, maxM: 20 },
              { key: 'height', label: 'Height (Y)', minM: 2.0, maxM: 6.0 },
            ] as const
          ).map(({ key, label, minM, maxM }) => (
            <label key={key} className="block space-y-1">
              <span className="text-[10px] font-medium text-neutral-500 dark:text-neutral-400">
                {label}
              </span>
              <div className="relative">
                <NumericInput
                  step={step}
                  min={metersToUnit(minM, unit)}
                  max={metersToUnit(maxM, unit)}
                  value={metersToUnit(room[key], unit)}
                  onCommit={(v) => handleDimCommit(key, v)}
                  className="w-full rounded-xl border border-neutral-200 bg-neutral-50/80 py-1.5 pr-7 pl-2 text-xs font-semibold text-neutral-800 focus:border-emerald-400 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
                />
                <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] text-neutral-400">
                  {unit}
                </span>
              </div>
            </label>
          ))}
        </div>

        {/* Templates / Quick reset */}
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => {
              resetToNewRoom(room.width, room.length, room.height);
              pushToast('Created blank room', 'info', 'Kept your current dimensions.');
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <RotateCcw className="h-3 w-3" />
            Empty Room
          </button>
          <button
            type="button"
            onClick={() => {
              loadDefaultLivingRoom();
              pushToast('Loaded sample living room', 'info');
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <Sparkles className="h-3 w-3 text-emerald-500" />
            Sample Villa
          </button>
        </div>
      </section>

      {/* Wall Material & Color (Roomify swatch style) */}
      <section className="space-y-2.5 border-t border-neutral-200/80 pt-4 dark:border-neutral-800">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-neutral-800 dark:text-neutral-100">
            Wall Material
          </h3>
          <input
            type="color"
            value={room.wallColor}
            onChange={(e) => updateRoom({ wallColor: e.target.value.toUpperCase() })}
            className="h-5 w-7 cursor-pointer rounded-md border border-neutral-200 bg-transparent dark:border-neutral-700"
            title="Custom wall color"
            aria-label="Custom wall color"
          />
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {WALL_MATERIALS.map((mat) => (
            <button
              key={mat.id}
              type="button"
              onClick={() => updateRoom({ wallMaterial: mat.id })}
              className={cn(
                'flex flex-col items-center gap-1 rounded-xl border p-1.5 transition-all',
                room.wallMaterial === mat.id
                  ? 'border-emerald-400 bg-emerald-50/50 ring-1 ring-emerald-400/50 dark:bg-emerald-950/30'
                  : 'border-neutral-200 hover:border-neutral-300 dark:border-neutral-800 dark:hover:border-neutral-700',
              )}
            >
              <span
                className="h-7 w-full rounded-lg border border-black/10"
                style={{ backgroundColor: mat.preview }}
              />
              <span className="text-[10px] font-medium text-neutral-600 dark:text-neutral-300">
                {mat.label}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 pt-0.5">
          {WALL_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => updateRoom({ wallColor: hex })}
              className={cn(
                'h-6 w-6 rounded-full border transition-transform hover:scale-105',
                room.wallColor.toUpperCase() === hex
                  ? 'border-emerald-500 ring-2 ring-emerald-400/40'
                  : 'border-black/15',
              )}
              style={{ backgroundColor: hex }}
              aria-label={`Set wall color ${hex}`}
            />
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <label className="space-y-0.5">
            <span className="flex justify-between text-[10px] text-neutral-500">
              <span>Roughness</span>
              <span>{(room.wallRoughness ?? 0.88).toFixed(2)}</span>
            </span>
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              value={room.wallRoughness ?? 0.88}
              onChange={(e) => updateRoom({ wallRoughness: Number(e.target.value) })}
              className="w-full accent-emerald-500"
              aria-label="Wall roughness"
            />
          </label>
          <label className="space-y-0.5">
            <span className="flex justify-between text-[10px] text-neutral-500">
              <span>Repeat</span>
              <span>{(room.wallTextureRepeat ?? 1).toFixed(1)}×</span>
            </span>
            <input
              type="range"
              min={0.5}
              max={3}
              step={0.25}
              value={room.wallTextureRepeat ?? 1}
              onChange={(e) => updateRoom({ wallTextureRepeat: Number(e.target.value) })}
              className="w-full accent-emerald-500"
              aria-label="Wall texture repeat"
            />
          </label>
        </div>
      </section>

      {/* Floor Material & Color */}
      <section className="space-y-2.5 border-t border-neutral-200/80 pt-4 dark:border-neutral-800">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-neutral-800 dark:text-neutral-100">
            Floor Material
          </h3>
          <input
            type="color"
            value={room.floorColor}
            onChange={(e) => updateRoom({ floorColor: e.target.value.toUpperCase() })}
            className="h-5 w-7 cursor-pointer rounded-md border border-neutral-200 bg-transparent dark:border-neutral-700"
            title="Custom floor color"
            aria-label="Custom floor color"
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {FLOOR_MATERIALS.map((mat) => (
            <button
              key={mat.id}
              type="button"
              onClick={() => updateRoom({ floorMaterial: mat.id })}
              className={cn(
                'flex flex-col items-center gap-1 rounded-xl border p-1.5 transition-all',
                room.floorMaterial === mat.id
                  ? 'border-emerald-400 bg-emerald-50/50 ring-1 ring-emerald-400/50 dark:bg-emerald-950/30'
                  : 'border-neutral-200 hover:border-neutral-300 dark:border-neutral-800 dark:hover:border-neutral-700',
              )}
            >
              <span
                className="h-7 w-full rounded-lg border border-black/10"
                style={{ backgroundColor: mat.preview }}
              />
              <span className="text-[10px] font-medium text-neutral-600 dark:text-neutral-300">
                {mat.label}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 pt-0.5">
          {FLOOR_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => updateRoom({ floorColor: hex })}
              className={cn(
                'h-6 w-6 rounded-full border transition-transform hover:scale-105',
                room.floorColor.toUpperCase() === hex
                  ? 'border-emerald-500 ring-2 ring-emerald-400/40'
                  : 'border-black/15',
              )}
              style={{ backgroundColor: hex }}
              aria-label={`Set floor color ${hex}`}
            />
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <label className="space-y-0.5">
            <span className="flex justify-between text-[10px] text-neutral-500">
              <span>Roughness</span>
              <span>
                {(
                  room.floorRoughness ??
                  (room.floorMaterial === 'ceramic-tile' ? 0.45 : 0.74)
                ).toFixed(2)}
              </span>
            </span>
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              value={room.floorRoughness ?? (room.floorMaterial === 'ceramic-tile' ? 0.45 : 0.74)}
              onChange={(e) => updateRoom({ floorRoughness: Number(e.target.value) })}
              className="w-full accent-emerald-500"
              aria-label="Floor roughness"
            />
          </label>
          <label className="space-y-0.5">
            <span className="flex justify-between text-[10px] text-neutral-500">
              <span>Repeat</span>
              <span>{(room.floorTextureRepeat ?? 1).toFixed(1)}×</span>
            </span>
            <input
              type="range"
              min={0.5}
              max={3}
              step={0.25}
              value={room.floorTextureRepeat ?? 1}
              onChange={(e) => updateRoom({ floorTextureRepeat: Number(e.target.value) })}
              className="w-full accent-emerald-500"
              aria-label="Floor texture repeat"
            />
          </label>
        </div>
      </section>

      {/* Interior Lighting Presets */}
      <section className="space-y-2 border-t border-neutral-200/80 pt-4 dark:border-neutral-800">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-100">
          <SunMedium className="h-3.5 w-3.5 text-amber-500" />
          Interior Lighting
        </h3>
        <div className="grid grid-cols-3 gap-1.5">
          {LIGHTING_PRESETS.map((lp) => {
            const active = (room.lightingPreset ?? 'neutral-daylight') === lp.id;
            return (
              <button
                key={lp.id}
                type="button"
                onClick={() => updateRoom({ lightingPreset: lp.id })}
                className={cn(
                  'rounded-xl border px-2 py-1.5 text-[10px] font-semibold transition-colors',
                  active
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-200'
                    : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300',
                )}
              >
                {lp.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Doors & Windows Manager */}
      <section className="space-y-2.5 border-t border-neutral-200/80 pt-4 dark:border-neutral-800">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-neutral-800 dark:text-neutral-100">
            Doors & Windows ({room.openings.length})
          </h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => addOpening('door', 'south')}
              className="inline-flex items-center gap-1 rounded-lg bg-neutral-100 px-2 py-1 text-[10px] font-semibold text-neutral-700 hover:bg-emerald-400 hover:text-neutral-950 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-emerald-400 dark:hover:text-neutral-950"
            >
              <Plus className="h-3 w-3" /> Door
            </button>
            <button
              type="button"
              onClick={() => addOpening('window', 'north')}
              className="inline-flex items-center gap-1 rounded-lg bg-neutral-100 px-2 py-1 text-[10px] font-semibold text-neutral-700 hover:bg-emerald-400 hover:text-neutral-950 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-emerald-400 dark:hover:text-neutral-950"
            >
              <Plus className="h-3 w-3" /> Window
            </button>
          </div>
        </div>
        <p className="text-[10px] leading-relaxed text-neutral-500 dark:text-neutral-400">
          In 2D plan view, drag a door or window along its wall. Use the wall menu to move it to
          another wall.
        </p>

        {room.openings.length === 0 ? (
          <p className="rounded-xl border border-dashed border-neutral-200 p-3 text-center text-[11px] text-neutral-400 dark:border-neutral-800">
            No doors or windows yet. Add one above to carve real openings in your walls.
          </p>
        ) : (
          <div className="space-y-2">
            {room.openings.map((op) => (
              <div
                key={op.id}
                className="space-y-2 rounded-2xl border border-neutral-200/85 bg-neutral-50/70 p-2.5 dark:border-neutral-800 dark:bg-neutral-900/60"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                    {op.type === 'door' ? (
                      <DoorOpen className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Grid2X2 className="h-3.5 w-3.5 text-sky-500" />
                    )}
                    <span className="capitalize">{op.type}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={op.wall}
                      onChange={(e) => updateOpening(op.id, { wall: e.target.value as WallId })}
                      aria-label="Opening wall"
                      className="rounded-lg border border-neutral-200 bg-white px-1.5 py-0.5 text-[11px] font-medium capitalize text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                    >
                      {WALL_SIDES.map((w) => (
                        <option key={w} value={w}>
                          {w} wall
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => removeOpening(op.id)}
                      className="rounded-lg p-1 text-neutral-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/40"
                      aria-label={`Remove ${op.type}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-neutral-500">Offset ({unit})</span>
                    <NumericInput
                      step={step}
                      min={metersToUnit(0.12, unit)}
                      max={metersToUnit(getWallSpan(room, op.wall) - op.width - 0.12, unit)}
                      value={metersToUnit(op.offsetFromStart, unit)}
                      onCommit={(v) =>
                        updateOpening(op.id, { offsetFromStart: unitToMeters(v, unit) })
                      }
                      aria-label="Opening offset"
                      className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-neutral-500">Width ({unit})</span>
                    <NumericInput
                      step={step}
                      min={metersToUnit(0.45, unit)}
                      max={metersToUnit(getWallSpan(room, op.wall) - 0.24, unit)}
                      value={metersToUnit(op.width, unit)}
                      onCommit={(v) => updateOpening(op.id, { width: unitToMeters(v, unit) })}
                      aria-label="Opening width"
                      className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-neutral-500">Height ({unit})</span>
                    <NumericInput
                      step={step}
                      min={metersToUnit(0.5, unit)}
                      max={metersToUnit(room.height - op.sillHeight - 0.12, unit)}
                      value={metersToUnit(op.height, unit)}
                      onCommit={(v) => updateOpening(op.id, { height: unitToMeters(v, unit) })}
                      aria-label="Opening height"
                      className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                    />
                  </label>
                </div>

                {op.type === 'door' && (
                  <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-neutral-500">Hinge</span>
                      <select
                        value={op.hinge ?? 'left'}
                        onChange={(e) =>
                          updateOpening(op.id, { hinge: e.target.value as DoorHingeSide })
                        }
                        className="w-full rounded-lg border border-neutral-200 bg-white px-1.5 py-1 text-[11px] font-medium text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                      >
                        <option value="left">Left</option>
                        <option value="right">Right</option>
                      </select>
                    </label>
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-neutral-500">Swing</span>
                      <select
                        value={op.swing ?? 'inward'}
                        onChange={(e) =>
                          updateOpening(op.id, { swing: e.target.value as DoorSwingDirection })
                        }
                        className="w-full rounded-lg border border-neutral-200 bg-white px-1.5 py-1 text-[11px] font-medium text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                      >
                        <option value="inward">Inward</option>
                        <option value="outward">Outward</option>
                      </select>
                    </label>
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-neutral-500">Arc (°)</span>
                      <NumericInput
                        min={30}
                        max={120}
                        step={5}
                        value={op.openAngleDeg ?? 90}
                        onCommit={(v) => updateOpening(op.id, { openAngleDeg: v })}
                        aria-label="Door swing angle"
                        className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                      />
                    </label>
                  </div>
                )}

                {op.type === 'window' && (
                  <label className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[10px] text-neutral-500">Sill height ({unit})</span>
                    <NumericInput
                      step={step}
                      min={metersToUnit(0.2, unit)}
                      max={metersToUnit(room.height - 0.6, unit)}
                      value={metersToUnit(op.sillHeight, unit)}
                      onCommit={(v) => updateOpening(op.id, { sillHeight: unitToMeters(v, unit) })}
                      aria-label="Window sill height"
                      className="w-24 rounded-lg border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                    />
                  </label>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
