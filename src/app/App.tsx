import { lazy, Suspense, useEffect } from 'react';
import { AlertTriangle, Home, Loader2, RefreshCw, SlidersHorizontal, Wallet } from 'lucide-react';
import { TopBar } from '@/components/layout/TopBar';
import { StatusBar } from '@/components/layout/StatusBar';
import { MobileDock } from '@/components/layout/MobileDock';
import { ToastContainer } from '@/components/feedback/ToastContainer';
import { QuickGuideModal } from '@/components/feedback/QuickGuideModal';
import { ExportDialog } from '@/features/project/ExportDialog';
import { CatalogPanel } from '@/features/catalog/CatalogPanel';
import { RoomBuilderPanel } from '@/features/room/RoomBuilderPanel';
import { InspectorPanel } from '@/features/furniture/InspectorPanel';
import { BudgetPanel } from '@/features/budget/BudgetPanel';
import { ViewportControls } from '@/features/viewport/ViewportControls';
import { PerfHudOverlay } from '@/features/viewport/PerformanceMonitor';
import {
  initializeProjectPersistence,
  openProjectInEditor,
  saveActiveProjectNow,
  studioAutoSave,
} from '@/features/project/projectSession';
import { getCatalogItem } from '@/features/catalog/sampleCatalog';
import { useSceneStore } from '@/stores/useSceneStore';
import { useEditorStore } from '@/stores/useEditorStore';
import { cn } from '@/utils/cn';

const StudioViewport = lazy(() =>
  import('@/features/viewport/StudioViewport').then((mod) => ({ default: mod.StudioViewport })),
);

const ProjectDashboard = lazy(() =>
  import('@/features/project/ProjectDashboard').then((mod) => ({ default: mod.ProjectDashboard })),
);

export function App() {
  const activeScreen = useEditorStore((s) => s.activeScreen);
  const theme = useEditorStore((s) => s.theme);
  const leftPanelOpen = useEditorStore((s) => s.leftPanelOpen);
  const rightPanelOpen = useEditorStore((s) => s.rightPanelOpen);
  const rightPanelTab = useEditorStore((s) => s.rightPanelTab);
  const setRightPanelTab = useEditorStore((s) => s.setRightPanelTab);
  const multiTabConflict = useEditorStore((s) => s.multiTabConflict);
  const setMultiTabConflict = useEditorStore((s) => s.setMultiTabConflict);

  const selectedFurnitureId = useSceneStore((s) => s.selectedFurnitureId);
  const isDirty = useSceneStore((s) => s.isDirty);
  const revision = useSceneStore((s) => s.revision);

  // Sync Tailwind dark class on root html element
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Boot IndexedDB repository + idempotent Phase 1/2 localStorage draft migration
  useEffect(() => {
    void initializeProjectPersistence();
  }, []);

  // Debounced, strictly ordered IndexedDB Auto-Save on scene mutations
  useEffect(() => {
    if (!isDirty) return;
    const doc = useSceneStore.getState().getSceneDocument();
    studioAutoSave.schedule(doc);
  }, [isDirty, revision]);

  // Flush pending auto-save cleanly when tab becomes hidden (without relying solely on beforeunload)
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && useSceneStore.getState().isDirty) {
        void studioAutoSave.saveNow(useSceneStore.getState().getSceneDocument());
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Studio keyboard shortcuts (strictly ignored when typing inside form controls)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditingText =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      const hasMod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      // Save shortcut works globally
      if (hasMod && !event.shiftKey && key === 's') {
        event.preventDefault();
        void saveActiveProjectNow().then((res) => {
          if (res.ok) {
            useEditorStore.getState().pushToast('Project saved locally', 'success');
          } else {
            useEditorStore.getState().pushToast('Save failed', 'error', res.error);
          }
        });
        return;
      }

      if (useEditorStore.getState().activeScreen !== 'editor') return;

      if (isEditingText) return;

      // Undo: Ctrl/Cmd + Z
      if (hasMod && !event.shiftKey && key === 'z') {
        event.preventDefault();
        useSceneStore.getState().undo();
        return;
      }

      // Redo: Ctrl/Cmd + Shift + Z or Ctrl/Cmd + Y
      if ((hasMod && event.shiftKey && key === 'z') || (hasMod && !event.shiftKey && key === 'y')) {
        event.preventDefault();
        useSceneStore.getState().redo();
        return;
      }

      // Duplicate: Ctrl/Cmd + D
      if (hasMod && !event.shiftKey && key === 'd') {
        event.preventDefault();
        const selectedId = useSceneStore.getState().selectedFurnitureId;
        if (selectedId) {
          const dup = useSceneStore.getState().duplicateFurniture(selectedId);
          if (dup) {
            useEditorStore.getState().pushToast(`Duplicated ${dup.name}`, 'info');
          }
        }
        return;
      }

      if (hasMod || event.altKey) return;

      // Escape: cancel active drag / measurement first, otherwise clear selection
      if (event.key === 'Escape') {
        const editor = useEditorStore.getState();
        if (editor.isDraggingFurniture || editor.pendingMeasureStart !== null) {
          event.preventDefault();
          editor.requestCancelInteraction();
          return;
        }
        if (editor.activeTool === 'measure') {
          editor.setActiveTool('move');
          return;
        }
        useSceneStore.getState().selectFurniture(null);
        return;
      }

      // Tool switching shortcuts: V, G, R, S, M
      if (key === 'v') {
        event.preventDefault();
        useEditorStore.getState().setActiveTool('select');
        return;
      }
      if (key === 'g') {
        event.preventDefault();
        useEditorStore.getState().setActiveTool('move');
        return;
      }
      if (key === 'r') {
        event.preventDefault();
        useEditorStore.getState().setActiveTool('rotate');
        return;
      }
      if (key === 's') {
        event.preventDefault();
        const scene = useSceneStore.getState();
        const selected = scene.furniture.find((f) => f.id === scene.selectedFurnitureId);
        if (selected) {
          const cat = getCatalogItem(selected.catalogId);
          if (!cat?.allowResize) {
            useEditorStore
              .getState()
              .pushToast('Fixed commercial size', 'info', `${selected.name} has locked real-world dimensions.`);
            return;
          }
        }
        useEditorStore.getState().setActiveTool('scale');
        return;
      }
      if (key === 'm') {
        event.preventDefault();
        useEditorStore.getState().setActiveTool('measure');
        return;
      }

      // Focus selected object: F
      if (key === 'f') {
        const selectedId = useSceneStore.getState().selectedFurnitureId;
        if (selectedId) {
          event.preventDefault();
          useEditorStore.getState().dispatchCameraCommand('focusSelected');
        }
        return;
      }

      // Delete selected object: Delete / Backspace
      if (event.key === 'Delete' || event.key === 'Backspace') {
        const scene = useSceneStore.getState();
        const selected = scene.furniture.find((f) => f.id === scene.selectedFurnitureId);
        if (!selected) return;
        event.preventDefault();
        if (selected.locked) {
          useEditorStore
            .getState()
            .pushToast('Object is locked', 'warning', 'Unlock the object in the Inspector before deleting.');
          return;
        }
        scene.removeFurniture(selected.id, 'detach-to-floor');
        useEditorStore.getState().pushToast(`Removed ${selected.name}`, 'info');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (activeScreen === 'dashboard') {
    return (
      <div className="flex h-full w-full flex-col bg-[#F5F6F8] text-neutral-900 dark:bg-[#0E1115] dark:text-neutral-100">
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center gap-2 text-xs text-neutral-500">
              <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
              <span>Loading Project Dashboard…</span>
            </div>
          }
        >
          <ProjectDashboard />
        </Suspense>
        <ToastContainer />
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col bg-[#F4F5F7] text-neutral-900 dark:bg-[#111418] dark:text-neutral-100">
      <TopBar />

      {/* Multi-tab conflict banner */}
      {multiTabConflict && (
        <div className="z-30 flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/70 dark:text-amber-200">
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            This project was updated in another browser tab.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void openProjectInEditor(multiTabConflict.projectId)}
              className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-amber-700"
            >
              <RefreshCw className="h-3 w-3" />
              Reload Latest
            </button>
            <button
              type="button"
              onClick={() => setMultiTabConflict(null)}
              className="text-[11px] font-medium underline"
            >
              Keep Editing Here
            </button>
          </div>
        </div>
      )}

      {/* Main Workspace Area */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden pb-16 md:pb-0">
        {/* Left Collapsible Catalog Sidebar (Desktop & Tablet) */}
        {leftPanelOpen && (
          <aside className="z-20 hidden w-72 shrink-0 flex-col border-r border-neutral-200/80 bg-white/95 backdrop-blur-md md:flex dark:border-neutral-800/90 dark:bg-neutral-950/95">
            <CatalogPanel />
          </aside>
        )}

        {/* Center 2D/3D Interactive Viewport */}
        <main className="relative min-w-0 flex-1">
          <Suspense
            fallback={
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#F4F5F7] text-neutral-500 dark:bg-[#111418] dark:text-neutral-400">
                <Loader2 className="h-6 w-6 animate-spin text-emerald-500" />
                <span className="text-xs font-medium">Loading 3D Studio Engine…</span>
              </div>
            }
          >
            <StudioViewport />
          </Suspense>
          <ViewportControls />
          <PerfHudOverlay />
        </main>

        {/* Right Collapsible Properties Sidebar (Room & Materials + Object Inspector) */}
        {rightPanelOpen && (
          <aside className="z-20 hidden w-80 shrink-0 flex-col border-l border-neutral-200/80 bg-white/95 backdrop-blur-md md:flex dark:border-neutral-800/90 dark:bg-neutral-950/95">
            {/* Segmented Tab Switcher (Room | Inspector | Budget) */}
            <div className="shrink-0 border-b border-neutral-200/80 p-2.5 dark:border-neutral-800">
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-900">
                <button
                  type="button"
                  onClick={() => setRightPanelTab('room')}
                  className={cn(
                    'flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition-colors',
                    rightPanelTab === 'room'
                      ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200',
                  )}
                >
                  <Home className="h-3.5 w-3.5" />
                  Room
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelTab('inspector')}
                  className={cn(
                    'relative flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition-colors',
                    rightPanelTab === 'inspector'
                      ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200',
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Inspector
                  {selectedFurnitureId && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelTab('budget')}
                  className={cn(
                    'flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition-colors',
                    rightPanelTab === 'budget'
                      ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200',
                  )}
                >
                  <Wallet className="h-3.5 w-3.5" />
                  Budget
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {rightPanelTab === 'room' ? (
                <RoomBuilderPanel />
              ) : rightPanelTab === 'inspector' ? (
                <InspectorPanel />
              ) : (
                <BudgetPanel />
              )}
            </div>
          </aside>
        )}
      </div>

      <StatusBar />
      <MobileDock />
      <ExportDialog />
      <QuickGuideModal />
      <ToastContainer />
    </div>
  );
}
