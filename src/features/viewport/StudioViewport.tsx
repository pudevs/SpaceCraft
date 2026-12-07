import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Grid } from '@react-three/drei';
import { AlertTriangle, Download, RefreshCw } from 'lucide-react';
import { useSceneStore } from '@/stores/useSceneStore';
import { useEditorStore } from '@/stores/useEditorStore';
import { resolveQualityConfig } from '@/engine/optimization/qualityPresets';
import { RoomMesh } from '@/features/room/RoomMesh';
import { FurnitureLayer } from '@/features/furniture/FurnitureLayer';
import { MeasurementLayer } from '@/features/measurement/MeasurementLayer';
import { CameraRig } from '@/features/viewport/CameraRig';
import { PerfProbe } from '@/features/viewport/PerfProbe';
import { downloadSceneJson } from '@/features/project/projectIO';
import { captureCompactCanvasThumbnail } from '@/features/project/thumbnailPreview';
import { projectRepository } from '@/features/project/projectRepository';

function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGL2RenderingContext && canvas.getContext('webgl2')
        ? true
        : canvas.getContext('webgl') || canvas.getContext('experimental-webgl'),
    );
  } catch {
    return false;
  }
}

/**
 * Triggers clean invalidation on Scene Graph updates and captures PNG screenshots
 * without enabling the costly preserveDrawingBuffer flag.
 */
function ViewportBridge() {
  const { gl, scene, camera, invalidate } = useThree();

  const room = useSceneStore((s) => s.room);
  const furniture = useSceneStore((s) => s.furniture);
  const selectedId = useSceneStore((s) => s.selectedFurnitureId);
  const viewMode = useSceneStore((s) => s.camera.viewMode);
  const projection = useSceneStore((s) => s.camera.projection);

  const activeTool = useEditorStore((s) => s.activeTool);
  const wallCutaway = useEditorStore((s) => s.wallCutaway);
  const showGrid = useEditorStore((s) => s.showGrid);
  const showDimensions = useEditorStore((s) => s.showDimensions);
  const showMeasurements = useEditorStore((s) => s.showMeasurements);
  const measurements = useEditorStore((s) => s.measurements);
  const pendingMeasureStart = useEditorStore((s) => s.pendingMeasureStart);
  const activeSnapGuides = useEditorStore((s) => s.activeSnapGuides);
  const dragPreview = useEditorStore((s) => s.dragPreview);
  const theme = useEditorStore((s) => s.theme);
  const unit = useEditorStore((s) => s.unit);
  const realtimeShadows = useEditorStore((s) => s.realtimeShadows);
  const isCleanExporting = useEditorStore((s) => s.isCleanExporting);
  const pngExportRequest = useEditorStore((s) => s.pngExportRequest);
  const thumbnailCaptureSeq = useEditorStore((s) => s.thumbnailCaptureSeq);

  const liveThreeRef = useRef({ gl, scene, camera });
  const handledExportSeqRef = useRef(0);

  useEffect(() => {
    liveThreeRef.current = { gl, scene, camera };
  }, [gl, scene, camera]);

  useEffect(() => {
    invalidate();
  }, [
    room,
    furniture,
    selectedId,
    viewMode,
    projection,
    activeTool,
    wallCutaway,
    showGrid,
    showDimensions,
    showMeasurements,
    measurements,
    pendingMeasureStart,
    activeSnapGuides,
    dragPreview,
    theme,
    unit,
    realtimeShadows,
    isCleanExporting,
    invalidate,
  ]);

  useEffect(() => {
    if (!pngExportRequest || pngExportRequest.seq <= handledExportSeqRef.current) return;
    handledExportSeqRef.current = pngExportRequest.seq;

    const runExport = async () => {
      const editor = useEditorStore.getState();
      const sceneStore = useSceneStore.getState();
      const prevViewMode = sceneStore.camera.viewMode;
      const prevPixelRatio = liveThreeRef.current.gl.getPixelRatio();
      const needsModeSwitch =
        pngExportRequest.viewTarget !== 'current' &&
        pngExportRequest.viewTarget !== prevViewMode;

      try {
        if (pngExportRequest.hideOverlays) {
          editor.setIsCleanExporting(true);
        }
        if (needsModeSwitch && pngExportRequest.viewTarget !== 'current') {
          sceneStore.setViewMode(pngExportRequest.viewTarget);
        }
        invalidate();

        // Allow React & CameraRig (including Perspective <-> Orthographic camera swap) to commit
        await new Promise<void>((resolve) => window.setTimeout(resolve, 65));

        const { gl: activeGl, scene: activeScene, camera: activeCam } = liveThreeRef.current;

        // Clamp export DPR safely within GPU maxTextureSize & 3840px ceiling
        const maxTex = Math.min(activeGl.capabilities.maxTextureSize || 4096, 3840);
        const cssW = Math.max(1, activeGl.domElement.clientWidth);
        const cssH = Math.max(1, activeGl.domElement.clientHeight);
        const maxSafeDpr = Math.max(1, Math.min(maxTex / cssW, maxTex / cssH));
        const targetDpr = Math.min(
          maxSafeDpr,
          prevPixelRatio * pngExportRequest.resolutionScale,
        );

        if (Math.abs(targetDpr - prevPixelRatio) > 0.01) {
          activeGl.setPixelRatio(targetDpr);
        }

        activeGl.render(activeScene, activeCam);
        const dataUrl = activeGl.domElement.toDataURL('image/png');
        const modeSuffix =
          pngExportRequest.viewTarget === 'current'
            ? useSceneStore.getState().camera.viewMode
            : pngExportRequest.viewTarget;
        const name = useSceneStore
          .getState()
          .metadata.name.trim()
          .toLowerCase()
          .replace(/[^a-z0-9-_]+/g, '-');
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = `${name || 'living-space'}-${modeSuffix}.png`;
        link.style.display = 'none';
        document.body.append(link);
        try {
          link.click();
        } finally {
          link.remove();
        }

        editor.pushToast(
          'PNG image exported',
          'success',
          `Captured ${modeSuffix.toUpperCase()} view${pngExportRequest.hideOverlays ? ' (clean)' : ''}.`,
        );
      } catch {
        editor.pushToast('Snapshot failed', 'error', 'Unable to capture WebGL canvas image.');
      } finally {
        liveThreeRef.current.gl.setPixelRatio(prevPixelRatio);
        if (needsModeSwitch) {
          useSceneStore.getState().setViewMode(prevViewMode);
        }
        useEditorStore.getState().setIsCleanExporting(false);
        invalidate();
      }
    };

    void runExport();
  }, [pngExportRequest, invalidate]);

  useEffect(() => {
    if (thumbnailCaptureSeq === 0) return;
    try {
      gl.render(scene, camera);
      const dataUrl = captureCompactCanvasThumbnail(gl.domElement);
      if (dataUrl) {
        const projectId = useSceneStore.getState().metadata.id;
        void projectRepository.saveThumbnail(projectId, dataUrl);
      }
    } catch {
      // Ignore thumbnail capture errors silently
    }
  }, [thumbnailCaptureSeq, gl, scene, camera]);

  return null;
}

function SceneContent() {
  const room = useSceneStore((s) => s.room);
  const viewMode = useSceneStore((s) => s.camera.viewMode);
  const unit = useEditorStore((s) => s.unit);
  const theme = useEditorStore((s) => s.theme);
  const wallCutaway = useEditorStore((s) => s.wallCutaway);
  const showGrid = useEditorStore((s) => s.showGrid);
  const showDimensions = useEditorStore((s) => s.showDimensions);
  const isCleanExporting = useEditorStore((s) => s.isCleanExporting);
  const qualityPreset = useEditorStore((s) => s.qualityPreset);
  const autoQualityTier = useEditorStore((s) => s.autoQualityTier);
  const realtimeShadows = useEditorStore((s) => s.realtimeShadows);

  const qualityConfig = useMemo(
    () => resolveQualityConfig(qualityPreset, autoQualityTier),
    [qualityPreset, autoQualityTier],
  );
  const shadowsActive = realtimeShadows && qualityConfig.shadows;

  const isDark = theme === 'dark';
  const bgColor = isDark ? '#111418' : '#F4F5F7';
  const lightingPreset = room.lightingPreset ?? 'neutral-daylight';

  const lightColors =
    lightingPreset === 'warm-indoor'
      ? {
          sky: isDark ? '#E6D5BE' : '#FFF3E0',
          ground: isDark ? '#2E2620' : '#DFD0BC',
          sun: '#FFE4BC',
          fill: '#F5DEC4',
          sunIntensity: isDark ? 1.05 : 1.2,
        }
      : lightingPreset === 'cool-indoor'
        ? {
            sky: isDark ? '#D2E4F8' : '#F0F7FF',
            ground: isDark ? '#212A36' : '#CFD9E6',
            sun: '#EEF6FF',
            fill: '#D0E4FF',
            sunIntensity: isDark ? 1.08 : 1.26,
          }
        : {
            sky: isDark ? '#D8E3F0' : '#FFFFFF',
            ground: isDark ? '#272C35' : '#DCD7CE',
            sun: '#FFF9F0',
            fill: '#E2ECFA',
            sunIntensity: isDark ? 1.05 : 1.25,
          };

  return (
    <>
      <color attach="background" args={[bgColor]} />
      {viewMode === '3d' && <fog attach="fog" args={[bgColor, 18, 46]} />}

      {/* Balanced interior lighting presets (Neutral Daylight / Warm Indoor / Cool Indoor) */}
      <hemisphereLight
        args={[lightColors.sky, lightColors.ground, qualityConfig.ambientIntensity]}
      />
      <directionalLight
        position={[7, 11, 6]}
        intensity={lightColors.sunIntensity}
        color={lightColors.sun}
        castShadow={shadowsActive}
        shadow-mapSize={[qualityConfig.shadowMapSize, qualityConfig.shadowMapSize]}
        shadow-camera-near={1}
        shadow-camera-far={30}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-6, 6, -5]} intensity={0.35} color={lightColors.fill} />

      {/* Subtle architectural infinite studio grid (1m major / 0.5m minor) */}
      {showGrid && !isCleanExporting && (
        <Grid
          position={[0, -0.075, 0]}
          args={[40, 40]}
          cellSize={0.5}
          cellThickness={0.5}
          cellColor={isDark ? '#242A33' : '#E2E5EA'}
          sectionSize={1}
          sectionThickness={0.9}
          sectionColor={isDark ? '#323A46' : '#CFD5DE'}
          fadeDistance={26}
          fadeStrength={1.2}
          infiniteGrid
        />
      )}

      <RoomMesh
        room={room}
        viewMode={viewMode}
        wallCutaway={wallCutaway}
        showDimensions={showDimensions && !isCleanExporting}
        unit={unit}
        textureSize={qualityConfig.textureSize}
        shadows={shadowsActive}
        isDark={isDark}
      />

      <FurnitureLayer shadows={shadowsActive} />
      <MeasurementLayer />
      <CameraRig />
      <ViewportBridge />
      <PerfProbe />
    </>
  );
}

export function StudioViewport() {
  const pointerDownScreenRef = useRef<{ x: number; y: number } | null>(null);
  const [webglSupported] = useState<boolean>(() => detectWebGLSupport());

  const selectFurniture = useSceneStore((s) => s.selectFurniture);
  const getSceneDocument = useSceneStore((s) => s.getSceneDocument);
  const qualityPreset = useEditorStore((s) => s.qualityPreset);
  const autoQualityTier = useEditorStore((s) => s.autoQualityTier);
  const realtimeShadows = useEditorStore((s) => s.realtimeShadows);
  const webglContextLost = useEditorStore((s) => s.webglContextLost);
  const setWebglContextLost = useEditorStore((s) => s.setWebglContextLost);
  const pushToast = useEditorStore((s) => s.pushToast);

  const qualityConfig = resolveQualityConfig(qualityPreset, autoQualityTier);
  const shadowsActive = realtimeShadows && qualityConfig.shadows;

  if (!webglSupported) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#F4F5F7] p-6 dark:bg-[#111418]">
        <div className="max-w-md rounded-3xl border border-neutral-200 bg-white p-6 text-center shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
            WebGL Graphics Unavailable
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
            SpaceCraft 3D requires hardware-accelerated WebGL to render interactive 2D/3D rooms.
            Enable hardware acceleration in your browser settings, or export your project data
            below.
          </p>
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => downloadSceneJson(getSceneDocument())}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400 px-4 py-2 text-xs font-semibold text-neutral-950 hover:bg-emerald-300"
            >
              <Download className="h-3.5 w-3.5" />
              Export Project JSON Backup
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative h-full w-full touch-none select-none overflow-hidden bg-[#F4F5F7] dark:bg-[#111418]"
      onPointerDownCapture={(e) => {
        pointerDownScreenRef.current = { x: e.clientX, y: e.clientY };
      }}
    >
      <Canvas
        frameloop="demand"
        dpr={[1, qualityConfig.maxDpr]}
        shadows={shadowsActive}
        gl={{
          antialias: qualityConfig.tier !== 'low',
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
        }}
        onPointerMissed={(event) => {
          // Only deselect on true tap/click (< 6px travel), never after camera orbit/pan
          const start = pointerDownScreenRef.current;
          if (start) {
            const dist = Math.hypot(event.clientX - start.x, event.clientY - start.y);
            if (dist > 6) return;
          }
          if (useEditorStore.getState().activeTool !== 'measure') {
            selectFurniture(null);
          }
        }}
        onCreated={({ gl }) => {
          const canvas = gl.domElement;
          const handleLost = (event: Event) => {
            event.preventDefault();
            setWebglContextLost(true);
            pushToast(
              'WebGL context lost',
              'error',
              'Your room data is still safe in memory. Export a JSON backup or reload to restore 3D.',
            );
          };
          const handleRestored = () => {
            setWebglContextLost(false);
            pushToast('3D viewport restored', 'success');
          };
          canvas.addEventListener('webglcontextlost', handleLost, false);
          canvas.addEventListener('webglcontextrestored', handleRestored, false);
        }}
      >
        <SceneContent />
      </Canvas>

      {/* Graceful WebGL context loss recovery screen */}
      {webglContextLost && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-white/92 p-6 backdrop-blur-sm dark:bg-neutral-950/92">
          <div className="max-w-md rounded-2xl border border-neutral-200 bg-white p-6 text-center shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              3D Graphics Context Interrupted
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
              Your browser paused or reset WebGL graphics. None of your room layout or furniture edits
              were lost — you can export a JSON backup right now or reload the viewport.
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => downloadSceneJson(getSceneDocument())}
                className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
              >
                <Download className="h-3.5 w-3.5" />
                Backup JSON
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-600"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reload Studio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
