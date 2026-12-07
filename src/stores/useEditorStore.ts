import { create } from 'zustand';
import type {
  EditorTool,
  MeasurementLine,
  PerfMetrics,
  QualityPreset,
  ResolvedQualityTier,
  RotationSnapAngle,
  SnapGridSize,
  SnapGuideLine,
  SaveStatus,
  ThemeMode,
  ToastMessage,
  ToastTone,
  UnitSystem,
  ValidationSeverity,
} from '@/types/scene';

export type WorkspaceScreen = 'editor' | 'dashboard';
export type MobileSheetTab = 'none' | 'room' | 'catalog' | 'inspector' | 'budget' | 'view';
export type RightPanelTab = 'room' | 'inspector' | 'budget';

export interface CameraActionCommand {
  seq: number;
  type:
    | 'reset'
    | 'top'
    | 'isometric'
    | 'front'
    | 'zoomIn'
    | 'zoomOut'
    | 'orbitLeft'
    | 'orbitRight'
    | 'orbitUp'
    | 'orbitDown'
    | 'focusSelected';
}

export interface PngExportRequest {
  seq: number;
  viewTarget: 'current' | '3d' | '2d';
  hideOverlays: boolean;
  resolutionScale: 1 | 2;
}

export interface DragPreviewFeedback {
  itemId: string;
  severity: ValidationSeverity;
  message?: string;
}

interface EditorState {
  activeScreen: WorkspaceScreen;
  unit: UnitSystem;
  theme: ThemeMode;
  activeTool: EditorTool;
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  rightPanelTab: RightPanelTab;
  mobileSheet: MobileSheetTab;
  /** Persistence & multi-tab state */
  saveStatus: SaveStatus;
  saveError: string | null;
  isSessionStorageFallback: boolean;
  multiTabConflict: { projectId: string; updatedAt: string } | null;
  favoriteCatalogIds: string[];
  onboardingDismissed: boolean;
  thumbnailCaptureSeq: number;
  /** On touch screens, clearly separates camera orbit/pan from editing furniture */
  touchInteractionMode: 'camera' | 'move';
  wallCutaway: boolean;
  showGrid: boolean;
  showDimensions: boolean;
  showMeasurements: boolean;
  showPerfHud: boolean;
  continuousBenchmark: boolean;
  realtimeShadows: boolean;
  qualityPreset: QualityPreset;
  autoQualityTier: ResolvedQualityTier;
  zoomPercent: number;
  isDraggingFurniture: boolean;
  isDraggingOpening: boolean;
  webglContextLost: boolean;
  perfMetrics: PerfMetrics;
  cameraCommand: CameraActionCommand | null;
  screenshotSeq: number;
  pngExportRequest: PngExportRequest | null;
  isCleanExporting: boolean;
  exportModalOpen: boolean;
  guideModalOpen: boolean;
  cancelInteractionSeq: number;

  // Snapping configuration
  snapEnabled: boolean;
  gridSnapSize: SnapGridSize;
  wallSnapEnabled: boolean;
  wallSnapOffset: number;
  objectSnapEnabled: boolean;
  rotationSnapAngle: RotationSnapAngle;
  activeSnapGuides: SnapGuideLine[];

  // Live placement feedback during drag
  dragPreview: DragPreviewFeedback | null;

  // Measurement state
  measurements: MeasurementLine[];
  pendingMeasureStart: [number, number, number] | null;

  toasts: ToastMessage[];

  setActiveScreen: (screen: WorkspaceScreen) => void;
  setSaveState: (patch: {
    saveStatus?: SaveStatus;
    saveError?: string | null;
    isSessionStorageFallback?: boolean;
  }) => void;
  setMultiTabConflict: (conflict: { projectId: string; updatedAt: string } | null) => void;
  setFavoriteCatalogIds: (ids: string[]) => void;
  toggleFavoriteCatalogId: (id: string) => string[];
  setOnboardingDismissed: (dismissed: boolean) => void;
  requestThumbnailCapture: () => void;
  setUnit: (unit: UnitSystem) => void;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  setActiveTool: (tool: EditorTool) => void;
  setLeftPanelOpen: (open: boolean) => void;
  setRightPanelOpen: (open: boolean) => void;
  setRightPanelTab: (tab: RightPanelTab) => void;
  setMobileSheet: (tab: MobileSheetTab) => void;
  setTouchInteractionMode: (mode: 'camera' | 'move') => void;
  toggleWallCutaway: () => void;
  toggleShowGrid: () => void;
  toggleShowDimensions: () => void;
  toggleShowMeasurements: () => void;
  setShowMeasurements: (show: boolean) => void;
  togglePerfHud: () => void;
  setContinuousBenchmark: (active: boolean) => void;
  setRealtimeShadows: (enabled: boolean) => void;
  recordAssetTiming: (loadMs: number, decodeMs: number) => void;
  setQualityPreset: (preset: QualityPreset) => void;
  setAutoQualityTier: (tier: ResolvedQualityTier) => void;
  setZoomPercent: (percent: number) => void;
  setIsDraggingFurniture: (dragging: boolean) => void;
  setIsDraggingOpening: (dragging: boolean) => void;
  setWebglContextLost: (lost: boolean) => void;
  updatePerfMetrics: (metrics: PerfMetrics) => void;
  dispatchCameraCommand: (type: CameraActionCommand['type']) => void;
  requestScreenshot: (options?: Partial<Omit<PngExportRequest, 'seq'>>) => void;
  setIsCleanExporting: (active: boolean) => void;
  setExportModalOpen: (open: boolean) => void;
  setGuideModalOpen: (open: boolean) => void;
  requestCancelInteraction: () => void;

  // Snapping actions
  toggleSnapEnabled: () => void;
  setSnapEnabled: (enabled: boolean) => void;
  setGridSnapSize: (size: SnapGridSize) => void;
  setWallSnapEnabled: (enabled: boolean) => void;
  setWallSnapOffset: (offsetMeters: number) => void;
  setObjectSnapEnabled: (enabled: boolean) => void;
  setRotationSnapAngle: (angle: RotationSnapAngle) => void;
  setActiveSnapGuides: (guides: SnapGuideLine[]) => void;
  setDragPreview: (preview: DragPreviewFeedback | null) => void;

  // Measurement actions
  handleMeasureClickPoint: (point: [number, number, number]) => void;
  cancelPendingMeasurement: () => void;
  removeMeasurement: (id: string) => void;
  clearMeasurements: () => void;

  pushToast: (title: string, tone?: ToastTone, description?: string) => void;
  dismissToast: (id: string) => void;
}

const DEFAULT_METRICS: PerfMetrics = {
  activeFps: 60,
  frameTimeMs: 0,
  drawCalls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
  isIdle: true,
  dpr: 1,
  effectiveTier: 'medium',
};

function getInitialTheme(): ThemeMode {
  if (typeof window !== 'undefined') {
    const saved = window.localStorage.getItem('spacecraft3d.theme');
    if (saved === 'dark' || saved === 'light') return saved;
  }
  return 'light';
}

export const useEditorStore = create<EditorState>((set, get) => ({
  activeScreen: 'editor',
  unit: 'm',
  theme: getInitialTheme(),
  activeTool: 'move',
  leftPanelOpen: true,
  rightPanelOpen: true,
  rightPanelTab: 'room',
  mobileSheet: 'none',
  saveStatus: 'saved',
  saveError: null,
  isSessionStorageFallback: false,
  multiTabConflict: null,
  favoriteCatalogIds: [],
  onboardingDismissed: true,
  thumbnailCaptureSeq: 0,
  touchInteractionMode: 'camera',
  wallCutaway: true,
  showGrid: true,
  showDimensions: true,
  showMeasurements: true,
  showPerfHud: false,
  continuousBenchmark: false,
  realtimeShadows: false,
  qualityPreset: 'auto',
  autoQualityTier: 'medium',
  zoomPercent: 100,
  isDraggingFurniture: false,
  isDraggingOpening: false,
  webglContextLost: false,
  perfMetrics: DEFAULT_METRICS,
  cameraCommand: null,
  screenshotSeq: 0,
  pngExportRequest: null,
  isCleanExporting: false,
  exportModalOpen: false,
  guideModalOpen: false,
  cancelInteractionSeq: 0,

  snapEnabled: true,
  gridSnapSize: 0.1,
  wallSnapEnabled: true,
  wallSnapOffset: 0,
  objectSnapEnabled: true,
  rotationSnapAngle: 15,
  activeSnapGuides: [],
  dragPreview: null,

  measurements: [],
  pendingMeasureStart: null,

  toasts: [],

  setActiveScreen: (activeScreen) => set({ activeScreen }),
  setSaveState: (patch) =>
    set((state) => ({
      saveStatus: patch.saveStatus ?? state.saveStatus,
      saveError: patch.saveError !== undefined ? patch.saveError : state.saveError,
      isSessionStorageFallback:
        patch.isSessionStorageFallback ?? state.isSessionStorageFallback,
    })),
  setMultiTabConflict: (multiTabConflict) => set({ multiTabConflict }),
  setFavoriteCatalogIds: (favoriteCatalogIds) => set({ favoriteCatalogIds }),
  toggleFavoriteCatalogId: (id) => {
    const current = get().favoriteCatalogIds;
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    set({ favoriteCatalogIds: next });
    return next;
  },
  setOnboardingDismissed: (onboardingDismissed) => set({ onboardingDismissed }),
  requestThumbnailCapture: () =>
    set((state) => ({ thumbnailCaptureSeq: state.thumbnailCaptureSeq + 1 })),
  setUnit: (unit) => set({ unit }),

  toggleTheme: () =>
    set((state) => {
      const next: ThemeMode = state.theme === 'light' ? 'dark' : 'light';
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('spacecraft3d.theme', next);
      }
      return { theme: next };
    }),

  setTheme: (theme) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('spacecraft3d.theme', theme);
    }
    set({ theme });
  },

  setActiveTool: (activeTool) =>
    set((state) => ({
      activeTool,
      pendingMeasureStart: activeTool === 'measure' ? state.pendingMeasureStart : null,
      showMeasurements: activeTool === 'measure' ? true : state.showMeasurements,
    })),

  setLeftPanelOpen: (leftPanelOpen) => set({ leftPanelOpen }),
  setRightPanelOpen: (rightPanelOpen) => set({ rightPanelOpen }),
  setRightPanelTab: (rightPanelTab) => set({ rightPanelTab }),
  setMobileSheet: (mobileSheet) => set({ mobileSheet }),
  setTouchInteractionMode: (touchInteractionMode) => set({ touchInteractionMode }),
  toggleWallCutaway: () => set((s) => ({ wallCutaway: !s.wallCutaway })),
  toggleShowGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  toggleShowDimensions: () => set((s) => ({ showDimensions: !s.showDimensions })),
  toggleShowMeasurements: () => set((s) => ({ showMeasurements: !s.showMeasurements })),
  setShowMeasurements: (showMeasurements) => set({ showMeasurements }),
  togglePerfHud: () => set((s) => ({ showPerfHud: !s.showPerfHud })),
  setContinuousBenchmark: (continuousBenchmark) => set({ continuousBenchmark }),
  setRealtimeShadows: (realtimeShadows) => set({ realtimeShadows }),
  recordAssetTiming: (loadMs, decodeMs) =>
    set((s) => ({
      perfMetrics: {
        ...s.perfMetrics,
        lastAssetLoadMs: Number(loadMs.toFixed(1)),
        lastAssetDecodeMs: Number(decodeMs.toFixed(1)),
      },
    })),
  setQualityPreset: (qualityPreset) => set({ qualityPreset }),
  setAutoQualityTier: (autoQualityTier) => set({ autoQualityTier }),
  setZoomPercent: (zoomPercent) => set({ zoomPercent }),
  setIsDraggingFurniture: (isDraggingFurniture) => set({ isDraggingFurniture }),
  setIsDraggingOpening: (isDraggingOpening) => set({ isDraggingOpening }),
  setWebglContextLost: (webglContextLost) => set({ webglContextLost }),
  updatePerfMetrics: (perfMetrics) => set({ perfMetrics }),

  dispatchCameraCommand: (type) =>
    set((state) => ({
      cameraCommand: { seq: (state.cameraCommand?.seq ?? 0) + 1, type },
    })),

  requestScreenshot: (options) =>
    set((state) => {
      const seq = state.screenshotSeq + 1;
      return {
        screenshotSeq: seq,
        pngExportRequest: {
          seq,
          viewTarget: options?.viewTarget ?? 'current',
          hideOverlays: options?.hideOverlays ?? true,
          resolutionScale: options?.resolutionScale ?? 1,
        },
      };
    }),
  setIsCleanExporting: (isCleanExporting) => set({ isCleanExporting }),
  setExportModalOpen: (exportModalOpen) => set({ exportModalOpen }),
  setGuideModalOpen: (guideModalOpen) => set({ guideModalOpen }),
  requestCancelInteraction: () =>
    set((state) => ({
      cancelInteractionSeq: state.cancelInteractionSeq + 1,
      pendingMeasureStart: null,
      activeSnapGuides: [],
      dragPreview: null,
    })),

  toggleSnapEnabled: () => set((s) => ({ snapEnabled: !s.snapEnabled })),
  setSnapEnabled: (snapEnabled) => set({ snapEnabled }),
  setGridSnapSize: (gridSnapSize) => set({ gridSnapSize }),
  setWallSnapEnabled: (wallSnapEnabled) => set({ wallSnapEnabled }),
  setWallSnapOffset: (offsetMeters) =>
    set({ wallSnapOffset: Math.max(0, Math.min(1.0, Number(offsetMeters.toFixed(3)))) }),
  setObjectSnapEnabled: (objectSnapEnabled) => set({ objectSnapEnabled }),
  setRotationSnapAngle: (rotationSnapAngle) => set({ rotationSnapAngle }),
  setActiveSnapGuides: (activeSnapGuides) => set({ activeSnapGuides }),
  setDragPreview: (dragPreview) => set({ dragPreview }),

  handleMeasureClickPoint: (point) =>
    set((state) => {
      if (!state.pendingMeasureStart) {
        return { pendingMeasureStart: point, showMeasurements: true };
      }
      const dx = point[0] - state.pendingMeasureStart[0];
      const dy = point[1] - state.pendingMeasureStart[1];
      const dz = point[2] - state.pendingMeasureStart[2];
      if (Math.hypot(dx, dy, dz) < 0.01) {
        return { pendingMeasureStart: null };
      }
      const line: MeasurementLine = {
        id: `meas-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        start: state.pendingMeasureStart,
        end: point,
      };
      return {
        measurements: [...state.measurements.slice(-19), line],
        pendingMeasureStart: null,
        showMeasurements: true,
      };
    }),

  cancelPendingMeasurement: () => set({ pendingMeasureStart: null }),

  removeMeasurement: (id) =>
    set((state) => ({
      measurements: state.measurements.filter((m) => m.id !== id),
    })),

  clearMeasurements: () => set({ measurements: [], pendingMeasureStart: null }),

  pushToast: (title, tone = 'info', description) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((state) => ({
      toasts: [...state.toasts.slice(-3), { id, title, tone, description }],
    }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
      }, 3600);
    }
  },

  dismissToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));
