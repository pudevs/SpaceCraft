import { useRef, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Download,
  FolderKanban,
  Gauge,
  HelpCircle,
  Loader2,
  Moon,
  PanelLeft,
  PanelRight,
  Redo2,
  Save,
  Sun,
  Undo2,
  Upload,
} from 'lucide-react';
import { useSceneStore } from '@/stores/useSceneStore';
import { useEditorStore } from '@/stores/useEditorStore';
import { CURRENT_SCHEMA_VERSION } from '@/schemas/sceneSchema';
import {
  downloadSceneJson,
  parseAndValidateSceneJson,
} from '@/features/project/projectIO';
import {
  openProjectDashboard,
  saveActiveProjectNow,
} from '@/features/project/projectSession';
import { projectRepository } from '@/features/project/projectRepository';
import { generatePlanPreviewSvgDataUrl } from '@/features/project/thumbnailPreview';
import { getCatalogItem } from '@/features/catalog/sampleCatalog';
import { formatArea } from '@/utils/units';
import { cn } from '@/utils/cn';

export function TopBar() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const projectName = useSceneStore((s) => s.metadata.name);
  const roomWidth = useSceneStore((s) => s.room.width);
  const roomLength = useSceneStore((s) => s.room.length);
  const isDirty = useSceneStore((s) => s.isDirty);
  const setProjectName = useSceneStore((s) => s.setProjectName);
  const getSceneDocument = useSceneStore((s) => s.getSceneDocument);
  const loadSceneDocument = useSceneStore((s) => s.loadSceneDocument);
  const canUndo = useSceneStore((s) => s.history.past.length > 0);
  const canRedo = useSceneStore((s) => s.history.future.length > 0);
  const undo = useSceneStore((s) => s.undo);
  const redo = useSceneStore((s) => s.redo);

  const unit = useEditorStore((s) => s.unit);
  const setUnit = useEditorStore((s) => s.setUnit);
  const theme = useEditorStore((s) => s.theme);
  const toggleTheme = useEditorStore((s) => s.toggleTheme);
  const leftPanelOpen = useEditorStore((s) => s.leftPanelOpen);
  const setLeftPanelOpen = useEditorStore((s) => s.setLeftPanelOpen);
  const rightPanelOpen = useEditorStore((s) => s.rightPanelOpen);
  const setRightPanelOpen = useEditorStore((s) => s.setRightPanelOpen);
  const showPerfHud = useEditorStore((s) => s.showPerfHud);
  const togglePerfHud = useEditorStore((s) => s.togglePerfHud);
  const saveStatus = useEditorStore((s) => s.saveStatus);
  const saveError = useEditorStore((s) => s.saveError);
  const requestScreenshot = useEditorStore((s) => s.requestScreenshot);
  const setExportModalOpen = useEditorStore((s) => s.setExportModalOpen);
  const setGuideModalOpen = useEditorStore((s) => s.setGuideModalOpen);
  const pushToast = useEditorStore((s) => s.pushToast);

  const handleSave = async () => {
    const res = await saveActiveProjectNow();
    if (res.ok) {
      pushToast(
        'Project draft saved',
        'success',
        res.warning ?? 'Saved locally in your browser storage.',
      );
    } else {
      pushToast('Local storage save failed', 'error', res.error);
    }
  };

  const handleExportJson = () => {
    downloadSceneJson(getSceneDocument());
    pushToast('Scene Graph exported', 'success', 'Downloaded valid JSON project file.');
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = parseAndValidateSceneJson(text);
      if (!result.ok) {
        pushToast('Import rejected', 'error', result.error);
        return;
      }
      const preview = generatePlanPreviewSvgDataUrl(result.data, getCatalogItem);
      const saved = await projectRepository.importProjectDocument(result.data, preview);
      const docToLoad = saved.ok ? saved.data.scene : result.data;
      loadSceneDocument(docToLoad, saved.ok);
      pushToast(
        'Project imported',
        'success',
        result.migratedFrom !== undefined
          ? `Migrated from schema v${result.migratedFrom} to v${CURRENT_SCHEMA_VERSION} and loaded "${docToLoad.metadata.name}".`
          : `Loaded "${docToLoad.metadata.name}".`,
      );
    } catch {
      pushToast('Import failed', 'error', 'Could not read the selected file.');
    }
  };

  return (
    <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-neutral-200/80 bg-white/92 px-3 backdrop-blur-md dark:border-neutral-800/90 dark:bg-neutral-950/92 md:px-4">
      {/* Left: Brand & Catalog Sidebar toggle */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={() => setLeftPanelOpen(!leftPanelOpen)}
          className={cn(
            'hidden h-8 w-8 items-center justify-center rounded-xl border transition-colors md:inline-flex',
            leftPanelOpen
              ? 'border-neutral-200 bg-neutral-100 text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100'
              : 'border-transparent text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800',
          )}
          title={leftPanelOpen ? 'Collapse Catalog' : 'Open Catalog'}
          aria-label={leftPanelOpen ? 'Collapse Catalog' : 'Open Catalog'}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-1.5 select-none">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-neutral-900 text-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300">
            <span className="text-xs font-bold tracking-tight">S</span>
          </div>
          <span className="text-[15px] font-bold tracking-tight text-neutral-900 dark:text-white">
            SpaceCraft<span className="text-emerald-500">.</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => void openProjectDashboard()}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-50/90 px-2.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
          title="Open Project Dashboard"
          aria-label="Open Projects Dashboard"
        >
          <FolderKanban className="h-3.5 w-3.5 text-emerald-500" />
          <span className="hidden sm:inline">Projects</span>
        </button>
      </div>

      {/* Center: Editable Project Name + Save Status + Room Area badge */}
      <div className="flex min-w-0 flex-1 items-center justify-center gap-2 px-1">
        <div className="relative flex max-w-[210px] items-center sm:max-w-xs">
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            aria-label="Project name"
            className="w-full truncate rounded-lg border border-transparent bg-transparent px-2 py-1 text-center text-sm font-semibold text-neutral-800 transition-colors hover:border-neutral-200 focus:border-emerald-400 focus:bg-white focus:outline-none dark:text-neutral-100 dark:hover:border-neutral-700 dark:focus:bg-neutral-900"
          />
        </div>

        {/* Authentic Save Status Pill */}
        {saveStatus === 'error' ? (
          <button
            type="button"
            onClick={handleExportJson}
            className="hidden items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-100 md:inline-flex dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300"
            title={`${saveError ?? 'Save failed'} — Click to download JSON backup`}
          >
            <AlertTriangle className="h-3 w-3" />
            <span>Save Failed · Backup</span>
          </button>
        ) : saveStatus === 'saving' ? (
          <span className="hidden items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-medium text-neutral-500 md:inline-flex dark:bg-neutral-800 dark:text-neutral-400">
            <Loader2 className="h-2.5 w-2.5 animate-spin text-emerald-500" />
            <span>Saving…</span>
          </span>
        ) : isDirty || saveStatus === 'unsaved' ? (
          <span
            className="hidden items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 md:inline-flex dark:bg-amber-950/50 dark:text-amber-300"
            title="Unsaved changes"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            <span>Unsaved</span>
          </span>
        ) : (
          <span className="hidden items-center gap-1 rounded-full bg-emerald-50/80 px-2 py-0.5 text-[10px] font-medium text-emerald-700 md:inline-flex dark:bg-emerald-950/40 dark:text-emerald-300">
            <Check className="h-2.5 w-2.5" />
            <span>Saved</span>
          </span>
        )}

        <span className="hidden rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-500 lg:inline-flex dark:bg-neutral-800/90 dark:text-neutral-400">
          {formatArea(roomWidth, roomLength)}
        </span>
      </div>

      {/* Right: Undo/Redo, Unit, Theme, Perf, Import/Export, Save, Right Sidebar toggle */}
      <div className="flex items-center gap-1.5">
        {/* Undo / Redo pill */}
        <div
          className="flex items-center rounded-full border border-neutral-200 bg-white p-0.5 dark:border-neutral-800 dark:bg-neutral-900"
          role="group"
          aria-label="History controls"
        >
          <button
            type="button"
            disabled={!canUndo}
            onClick={() => undo()}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-neutral-600 transition-colors hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-35 dark:text-neutral-300 dark:hover:bg-neutral-800"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={() => redo()}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-neutral-600 transition-colors hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-35 dark:text-neutral-300 dark:hover:bg-neutral-800"
            title="Redo (Ctrl+Shift+Z / Ctrl+Y)"
            aria-label="Redo"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Unit toggle (m / cm) */}
        <div
          className="hidden items-center rounded-full border border-neutral-200 bg-neutral-100/80 p-0.5 text-[11px] font-medium sm:flex dark:border-neutral-800 dark:bg-neutral-900"
          role="group"
          aria-label="Display unit"
        >
          {(['m', 'cm'] as const).map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => setUnit(u)}
              className={cn(
                'rounded-full px-2 py-0.5 transition-colors',
                unit === u
                  ? 'bg-white text-neutral-900 shadow-xs dark:bg-neutral-700 dark:text-white'
                  : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400',
              )}
            >
              {u}
            </button>
          ))}
        </div>

        {/* Performance Telemetry HUD toggle */}
        <button
          type="button"
          onClick={togglePerfHud}
          className={cn(
            'inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors',
            showPerfHud
              ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800',
          )}
          title="Performance Monitor & Quality Presets"
          aria-label="Toggle Performance Monitor"
        >
          <Gauge className="h-3.5 w-3.5" />
        </button>

        {/* Light / Dark Theme toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-600 transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800"
          title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
          aria-label="Toggle color theme"
        >
          {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
        </button>

        {/* Quick Guide (?) */}
        <button
          type="button"
          onClick={() => setGuideModalOpen(true)}
          className="hidden h-8 w-8 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-600 transition-colors hover:bg-neutral-50 sm:inline-flex dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800"
          title="Quick Studio Guide & Shortcuts"
          aria-label="Open Quick Guide"
        >
          <HelpCircle className="h-3.5 w-3.5" />
        </button>

        {/* Snapshot PNG */}
        <button
          type="button"
          onClick={() => requestScreenshot()}
          className="hidden h-8 w-8 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-600 transition-colors hover:bg-neutral-50 sm:inline-flex dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800"
          title="Capture Clean Room Snapshot (PNG)"
          aria-label="Capture Snapshot"
        >
          <Camera className="h-3.5 w-3.5" />
        </button>

        {/* Import JSON */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleImportFile}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="hidden h-8 items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50 lg:inline-flex dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
          title="Import Scene Graph JSON"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>Import</span>
        </button>

        {/* Export & Share Modal (PNG / JSON / CSV) */}
        <button
          type="button"
          onClick={() => setExportModalOpen(true)}
          className="hidden h-8 items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50 sm:inline-flex dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
          title="Export PNG, Project JSON Backup, or Shopping List CSV"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export</span>
        </button>

        {/* Primary Save pill (Roomify soft mint aesthetic) */}
        <button
          type="button"
          onClick={handleSave}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-emerald-400 px-3.5 text-xs font-semibold text-neutral-950 shadow-xs transition-colors hover:bg-emerald-300 active:bg-emerald-500"
          title="Save local draft (Ctrl+S)"
        >
          <Save className="h-3.5 w-3.5" />
          <span>Save</span>
        </button>

        {/* Right sidebar collapse toggle */}
        <button
          type="button"
          onClick={() => setRightPanelOpen(!rightPanelOpen)}
          className={cn(
            'hidden h-8 w-8 items-center justify-center rounded-xl border transition-colors md:inline-flex',
            rightPanelOpen
              ? 'border-neutral-200 bg-neutral-100 text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100'
              : 'border-transparent text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800',
          )}
          title={rightPanelOpen ? 'Collapse Properties' : 'Open Properties'}
          aria-label={rightPanelOpen ? 'Collapse Properties' : 'Open Properties'}
        >
          <PanelRight className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
