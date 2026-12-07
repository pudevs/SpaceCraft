import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Clock,
  Copy,
  Download,
  FolderPlus,
  HardDrive,
  Layers,
  Moon,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ROOM_TEMPLATES, type RoomTemplateId } from '@/features/project/roomTemplates';
import { createEmptyRoomScene, getCatalogItem } from '@/features/catalog/sampleCatalog';
import {
  createAndOpenProject,
  fetchDashboardProjects,
  openProjectInEditor,
} from '@/features/project/projectSession';
import { projectRepository, type ProjectSummary } from '@/features/project/projectRepository';
import { downloadSceneJson, parseAndValidateSceneJson } from '@/features/project/projectIO';
import { generatePlanPreviewSvgDataUrl } from '@/features/project/thumbnailPreview';
import { formatCurrencyAmount } from '@/engine/budget/budgetEngine';
import { useEditorStore } from '@/stores/useEditorStore';
import { useSceneStore } from '@/stores/useSceneStore';
import { NumericInput } from '@/components/ui/NumericInput';
import { formatArea } from '@/utils/units';
import { cn } from '@/utils/cn';

type SortField = 'updatedAt' | 'createdAt' | 'name';

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recently';
  const diffSec = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function ProjectDashboard() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [corruptedCount, setCorruptedCount] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortField>('updatedAt');

  // Modals: New Project Template Picker, Rename Dialog, Delete Confirmation
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<RoomTemplateId>('living-room');
  const [newProjectName, setNewProjectName] = useState('');
  const [blankWidth, setBlankWidth] = useState(4.5);
  const [blankLength, setBlankLength] = useState(4.0);
  const [blankHeight, setBlankHeight] = useState(2.8);

  const [renamingProject, setRenamingProject] = useState<ProjectSummary | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deletingProject, setDeletingProject] = useState<ProjectSummary | null>(null);

  const activeProjectId = useSceneStore((s) => s.metadata.id);
  const theme = useEditorStore((s) => s.theme);
  const toggleTheme = useEditorStore((s) => s.toggleTheme);
  const setActiveScreen = useEditorStore((s) => s.setActiveScreen);
  const isSessionFallback = useEditorStore((s) => s.isSessionStorageFallback);
  const pushToast = useEditorStore((s) => s.pushToast);

  const refreshList = useCallback(async () => {
    const res = await fetchDashboardProjects();
    setProjects(res.projects);
    setCorruptedCount(res.corruptedCount);
    setLoadError(res.error ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchDashboardProjects().then((res) => {
      if (!active) return;
      setProjects(res.projects);
      setCorruptedCount(res.corruptedCount);
      setLoadError(res.error ?? null);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deletingProject) setDeletingProject(null);
        else if (renamingProject) setRenamingProject(null);
        else if (newModalOpen) setNewModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deletingProject, renamingProject, newModalOpen]);

  const recentProject = useMemo(() => {
    if (projects.length === 0) return null;
    return [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => !q || p.name.toLowerCase().includes(q));
    list.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'createdAt') return b.createdAt.localeCompare(a.createdAt);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    return list;
  }, [projects, search, sortBy]);

  const handleCreateFromModal = async () => {
    const tpl = ROOM_TEMPLATES.find((t) => t.id === selectedTemplate) ?? ROOM_TEMPLATES[0]!;
    const trimmedName = newProjectName.trim();
    const doc =
      tpl.id === 'empty'
        ? createEmptyRoomScene(
            blankWidth,
            blankLength,
            blankHeight,
            trimmedName || 'Untitled Room',
          )
        : tpl.buildScene(trimmedName || undefined);

    const ok = await createAndOpenProject(doc);
    if (ok) {
      setNewModalOpen(false);
      setNewProjectName('');
      pushToast('Created new project', 'success', `Opened "${doc.metadata.name}".`);
    }
  };

  const handleQuickCreateTemplate = async (templateId: RoomTemplateId) => {
    const tpl = ROOM_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const doc = tpl.buildScene();
    const ok = await createAndOpenProject(doc);
    if (ok) {
      pushToast('Created from template', 'success', `Opened "${doc.metadata.name}".`);
    }
  };

  const handleDuplicate = async (project: ProjectSummary) => {
    const res = await projectRepository.duplicateProject(project.id);
    if (!res.ok) {
      pushToast('Duplicate failed', 'error', res.error);
      return;
    }
    pushToast('Project duplicated', 'success', `Created "${res.data.name}".`);
    await refreshList();
  };

  const handleExportProject = async (project: ProjectSummary) => {
    const res = await projectRepository.getProject(project.id);
    if (!res.ok) {
      pushToast('Export failed', 'error', res.error);
      return;
    }
    downloadSceneJson(res.data.scene);
    pushToast('Project exported', 'success', `Downloaded "${res.data.name}".`);
  };

  const handleConfirmRename = async () => {
    if (!renamingProject) return;
    const trimmed = renameDraft.trim();
    if (!trimmed) return;
    const res = await projectRepository.renameProject(renamingProject.id, trimmed);
    if (!res.ok) {
      pushToast('Rename failed', 'error', res.error);
      return;
    }
    if (renamingProject.id === activeProjectId) {
      useSceneStore.getState().loadSceneDocument(res.data.scene, true);
    }
    setRenamingProject(null);
    pushToast('Project renamed', 'success', `Renamed to "${res.data.name}".`);
    await refreshList();
  };

  const handleConfirmDelete = async () => {
    if (!deletingProject) return;
    const target = deletingProject;
    const res = await projectRepository.deleteProject(target.id);
    if (!res.ok) {
      pushToast('Delete failed', 'error', res.error);
      return;
    }
    setDeletingProject(null);
    pushToast('Project deleted', 'info', `Removed "${target.name}".`);
    const next = await fetchDashboardProjects();
    setProjects(next.projects);
    setCorruptedCount(next.corruptedCount);

    // If active project was deleted and another project exists, switch active project cleanly
    if (target.id === activeProjectId && next.projects[0]) {
      const replacement = await projectRepository.getProject(next.projects[0].id);
      if (replacement.ok) {
        useSceneStore.getState().loadSceneDocument(replacement.data.scene, true);
      }
    }
  };

  const handleImportJson = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseAndValidateSceneJson(text);
      if (!parsed.ok) {
        pushToast('Import rejected', 'error', parsed.error);
        return;
      }
      const thumb = generatePlanPreviewSvgDataUrl(parsed.data, getCatalogItem);
      const saved = await projectRepository.importProjectDocument(parsed.data, thumb);
      if (!saved.ok) {
        pushToast('Import storage failed', 'error', saved.error);
        return;
      }
      pushToast(
        'Project imported',
        'success',
        parsed.migratedFrom !== undefined
          ? `Migrated from schema v${parsed.migratedFrom} to v2 and saved "${saved.data.name}".`
          : `Imported "${saved.data.name}".`,
      );
      await refreshList();
    } catch {
      pushToast('Import failed', 'error', 'Could not read selected JSON file.');
    }
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#F5F6F8] text-neutral-900 dark:bg-[#0E1115] dark:text-neutral-100">
      {/* Top Studio Navigation Bar */}
      <header className="sticky top-0 z-20 border-b border-neutral-200/80 bg-white/88 px-4 py-3.5 backdrop-blur-xl dark:border-neutral-800/80 dark:bg-neutral-950/88 md:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-neutral-900 text-emerald-300 shadow-xs dark:bg-emerald-500/20 dark:text-emerald-300">
              <span className="text-sm font-bold">S</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight">
                  SpaceCraft<span className="text-emerald-500">.</span>
                </h1>
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                  Studio Projects
                </span>
              </div>
              <p className="hidden text-xs text-neutral-500 sm:block dark:text-neutral-400">
                Design, measure, and budget your living space locally in 2D & 3D
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {projects.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveScreen('editor')}
                className="hidden h-9 items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50 sm:inline-flex dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <span>Back to Studio</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-600 transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800"
              aria-label="Toggle color theme"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import JSON</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNewProjectName('');
                setSelectedTemplate('living-room');
                setNewModalOpen(true);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-400 px-4 text-xs font-semibold text-neutral-950 shadow-xs transition-colors hover:bg-emerald-300"
            >
              <Plus className="h-4 w-4" />
              <span>New Project</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-6 md:px-8 md:py-8">
        {/* Warnings for session fallback or corrupted items */}
        {(isSessionFallback || loadError || corruptedCount > 0) && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
            {loadError && <p className="font-semibold">{loadError}</p>}
            {isSessionFallback && (
              <p>
                IndexedDB is unavailable in this browser context (e.g. Private Browsing). Projects
                are stored in temporary session memory — use <strong>Export JSON</strong> to save
                files permanently.
              </p>
            )}
            {corruptedCount > 0 && (
              <p>
                Skipped {corruptedCount} corrupted local storage record(s) that failed schema
                validation.
              </p>
            )}
          </div>
        )}

        {/* Continue Most Recent Project Hero Banner */}
        {recentProject && (
          <section
            aria-label="Recent project"
            className="flex flex-col justify-between gap-4 rounded-3xl border border-neutral-200/90 bg-white p-5 shadow-xs sm:flex-row sm:items-center dark:border-neutral-800/90 dark:bg-neutral-900/90"
          >
            <div className="flex items-center gap-4">
              {recentProject.thumbnailDataUrl && (
                <img
                  src={recentProject.thumbnailDataUrl}
                  alt={recentProject.name}
                  className="hidden h-20 w-32 shrink-0 rounded-2xl border border-neutral-200/80 object-cover sm:block dark:border-neutral-800"
                />
              )}
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Clock className="h-3 w-3" /> Most Recent Project
                </span>
                <h2 className="mt-1.5 text-lg font-bold tracking-tight text-neutral-900 dark:text-white">
                  {recentProject.name}
                </h2>
                <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                  {formatArea(recentProject.roomWidth, recentProject.roomLength)} ·{' '}
                  {recentProject.furnitureCount} item{recentProject.furnitureCount === 1 ? '' : 's'}{' '}
                  · Edited {formatRelativeDate(recentProject.updatedAt)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void openProjectInEditor(recentProject.id)}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-neutral-900 px-5 text-xs font-semibold text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <span>Continue Designing</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </section>
        )}

        {/* Quick Room Templates Strip */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
              Start from a Room Template
            </h2>
            <span className="text-[11px] text-neutral-400">Single rectangular room · Metric 1:1</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-7">
            {ROOM_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => void handleQuickCreateTemplate(tpl.id)}
                className="group flex flex-col justify-between rounded-2xl border border-neutral-200/85 bg-white p-3 text-left transition-all hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-sm dark:border-neutral-800 dark:bg-neutral-900/85 dark:hover:border-emerald-600"
              >
                <div>
                  <span
                    className="mb-2 inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: tpl.accentColor }}
                  />
                  <div className="text-xs font-semibold text-neutral-900 group-hover:text-emerald-700 dark:text-neutral-100 dark:group-hover:text-emerald-300">
                    {tpl.name}
                  </div>
                </div>
                <div className="mt-2 font-mono text-[10px] text-neutral-400">
                  {tpl.dimensionsLabel}
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Saved Projects Section */}
        <section className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <h2 className="text-sm font-bold tracking-tight text-neutral-900 dark:text-white">
              Saved Projects ({projects.length})
            </h2>

            {projects.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search projects..."
                    aria-label="Search projects"
                    className="w-full rounded-full border border-neutral-200 bg-white py-1.5 pr-3 pl-8 text-xs text-neutral-800 placeholder:text-neutral-400 focus:border-emerald-400 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
                  />
                </div>

                <div className="flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-xs dark:border-neutral-800 dark:bg-neutral-900">
                  <ArrowUpDown className="h-3.5 w-3.5 text-neutral-400" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortField)}
                    aria-label="Sort projects"
                    className="bg-transparent text-xs font-medium text-neutral-700 focus:outline-none dark:text-neutral-200"
                  >
                    <option value="updatedAt">Last Updated</option>
                    <option value="createdAt">Date Created</option>
                    <option value="name">Name (A–Z)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {loading ? (
            <div className="rounded-3xl border border-neutral-200/80 bg-white p-12 text-center text-xs text-neutral-400 dark:border-neutral-800 dark:bg-neutral-900/60">
              Loading saved projects…
            </div>
          ) : projects.length === 0 ? (
            /* Friendly New-User Empty State */
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-neutral-300 bg-white/80 px-6 py-14 text-center dark:border-neutral-800 dark:bg-neutral-900/50">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                <FolderPlus className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                No Saved Projects Yet
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                Create a custom rectangular room from scratch, pick one of the curated starter
                templates above, or import an existing <code>.spacecraft.json</code> backup file.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setNewProjectName('');
                    setSelectedTemplate('empty');
                    setNewModalOpen(true);
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-emerald-400 px-5 text-xs font-semibold text-neutral-950 hover:bg-emerald-300"
                >
                  <Plus className="h-4 w-4" />
                  Create First Room
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-4 text-xs font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Import Backup JSON
                </button>
              </div>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-neutral-200 p-10 text-center text-xs text-neutral-400 dark:border-neutral-800">
              No projects match &ldquo;{search}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProjects.map((project) => {
                const isActive = project.id === activeProjectId;
                return (
                  <article
                    key={project.id}
                    className={cn(
                      'group flex flex-col overflow-hidden rounded-3xl border bg-white transition-all hover:shadow-md dark:bg-neutral-900/90',
                      isActive
                        ? 'border-emerald-400 ring-1 ring-emerald-400/40 dark:border-emerald-600'
                        : 'border-neutral-200/90 hover:border-neutral-300 dark:border-neutral-800 dark:hover:border-neutral-700',
                    )}
                  >
                    {/* Static Saved Thumbnail (Zero WebGL Canvas!) */}
                    <button
                      type="button"
                      onClick={() => void openProjectInEditor(project.id)}
                      className="relative aspect-[16/10] w-full overflow-hidden bg-neutral-100 text-left dark:bg-neutral-800"
                    >
                      {project.thumbnailDataUrl ? (
                        <img
                          src={project.thumbnailDataUrl}
                          alt={`${project.name} thumbnail`}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-neutral-400">
                          <Layers className="h-5 w-5" />
                        </div>
                      )}
                      {isActive && (
                        <span className="absolute top-3 left-3 rounded-full bg-emerald-400 px-2.5 py-0.5 text-[10px] font-bold text-neutral-950 shadow-xs">
                          Active
                        </span>
                      )}
                    </button>

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => void openProjectInEditor(project.id)}
                            className="truncate text-left text-sm font-bold text-neutral-900 hover:text-emerald-600 dark:text-white dark:hover:text-emerald-400"
                          >
                            {project.name}
                          </button>
                          <span className="shrink-0 text-[11px] text-neutral-400">
                            {formatRelativeDate(project.updatedAt)}
                          </span>
                        </div>

                        {/* Metrics Grid: Area, Furniture Count, Known Cost */}
                        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-2xl bg-neutral-50 p-2.5 text-[11px] dark:bg-neutral-800/60">
                          <div>
                            <div className="text-[9px] uppercase tracking-wider text-neutral-400">
                              Area
                            </div>
                            <div className="font-mono font-semibold text-neutral-800 dark:text-neutral-100">
                              {formatArea(project.roomWidth, project.roomLength)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] uppercase tracking-wider text-neutral-400">
                              Furniture
                            </div>
                            <div className="font-mono font-semibold text-neutral-800 dark:text-neutral-100">
                              {project.furnitureCount}
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] uppercase tracking-wider text-neutral-400">
                              Known Cost
                            </div>
                            <div
                              className="truncate font-mono font-semibold text-neutral-800 dark:text-neutral-100"
                              title={
                                project.unknownPriceCount > 0
                                  ? `${project.unknownPriceCount} item(s) without price`
                                  : 'All planned items priced'
                              }
                            >
                              {project.knownCostTotal > 0
                                ? formatCurrencyAmount(project.knownCostTotal, project.currency)
                                : project.furnitureCount === 0
                                  ? '0 ₫'
                                  : 'Unpriced'}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Card Actions */}
                      <div className="mt-3.5 flex items-center justify-between border-t border-neutral-100 pt-3 dark:border-neutral-800">
                        <button
                          type="button"
                          onClick={() => void openProjectInEditor(project.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-500 dark:text-emerald-400"
                        >
                          Open Studio
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingProject(project);
                              setRenameDraft(project.name);
                            }}
                            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                            title="Rename project"
                            aria-label={`Rename ${project.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDuplicate(project)}
                            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                            title="Duplicate project"
                            aria-label={`Duplicate ${project.name}`}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleExportProject(project)}
                            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                            title="Export project JSON"
                            aria-label={`Export ${project.name}`}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingProject(project)}
                            className="rounded-lg p-1.5 text-neutral-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                            title="Delete project"
                            aria-label={`Delete ${project.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Honest Local Storage Notice */}
        <footer className="flex items-start gap-2.5 rounded-2xl border border-neutral-200/80 bg-white/70 px-4 py-3 text-[11px] text-neutral-500 dark:border-neutral-800/80 dark:bg-neutral-900/50 dark:text-neutral-400">
          <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
          <span>
            <strong>Local-First Storage:</strong> Projects are saved privately inside this
            browser&apos;s IndexedDB. Clearing browser site data or using incognito mode can erase
            local storage — export <code>.spacecraft.json</code> backups for important designs.
          </span>
        </footer>
      </main>

      {/* New Project Modal */}
      {newModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-project-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-xl rounded-3xl border border-neutral-200 bg-white p-6 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
            <div className="flex items-center justify-between">
              <h2 id="new-project-title" className="text-base font-bold">
                Create New Project
              </h2>
              <button
                type="button"
                onClick={() => setNewModalOpen(false)}
                className="rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                  Project Name
                </span>
                <input
                  type="text"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="e.g. Master Bedroom Renovation"
                  autoFocus
                  className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium focus:border-emerald-400 focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:focus:bg-neutral-900"
                />
              </label>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                  Starting Template
                </span>
                <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                  {ROOM_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setSelectedTemplate(tpl.id)}
                      className={cn(
                        'rounded-2xl border p-3 text-left transition-colors',
                        selectedTemplate === tpl.id
                          ? 'border-emerald-400 bg-emerald-50/60 dark:border-emerald-600 dark:bg-emerald-950/40'
                          : 'border-neutral-200 hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-800/60',
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">{tpl.name}</span>
                        <span className="font-mono text-[10px] text-neutral-400">
                          {tpl.dimensionsLabel.split('·')[0]}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                        {tpl.subtitle}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {selectedTemplate === 'empty' && (
                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-neutral-50 p-3 dark:bg-neutral-800/60">
                  <label className="space-y-1">
                    <span className="text-[10px] text-neutral-500">Width (m)</span>
                    <NumericInput
                      min={1.8}
                      max={20}
                      step={0.1}
                      value={blankWidth}
                      onCommit={setBlankWidth}
                      className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1 text-xs font-semibold dark:border-neutral-700 dark:bg-neutral-900"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-neutral-500">Length (m)</span>
                    <NumericInput
                      min={1.8}
                      max={20}
                      step={0.1}
                      value={blankLength}
                      onCommit={setBlankLength}
                      className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1 text-xs font-semibold dark:border-neutral-700 dark:bg-neutral-900"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-neutral-500">Height (m)</span>
                    <NumericInput
                      min={2.0}
                      max={6.0}
                      step={0.1}
                      value={blankHeight}
                      onCommit={setBlankHeight}
                      className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1 text-xs font-semibold dark:border-neutral-700 dark:bg-neutral-900"
                    />
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewModalOpen(false)}
                  className="rounded-full border border-neutral-200 px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateFromModal()}
                  className="rounded-full bg-emerald-400 px-5 py-2 text-xs font-semibold text-neutral-950 hover:bg-emerald-300"
                >
                  Create & Open
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rename Project Modal */}
      {renamingProject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rename-project-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-3xl border border-neutral-200 bg-white p-5 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
            <h2 id="rename-project-title" className="text-sm font-bold">
              Rename Project
            </h2>
            <input
              type="text"
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleConfirmRename();
              }}
              autoFocus
              aria-label="New project name"
              className="mt-3 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium focus:border-emerald-400 focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-neutral-800"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingProject(null)}
                className="rounded-full border border-neutral-200 px-3.5 py-1.5 text-xs font-medium text-neutral-600 dark:border-neutral-700 dark:text-neutral-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRename()}
                className="rounded-full bg-emerald-400 px-4 py-1.5 text-xs font-semibold text-neutral-950 hover:bg-emerald-300"
              >
                Save Name
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingProject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-project-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-3xl border border-neutral-200 bg-white p-5 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
            <h2 id="delete-project-title" className="text-sm font-bold text-rose-600 dark:text-rose-400">
              Delete Project?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              Are you sure you want to permanently delete{' '}
              <strong>&ldquo;{deletingProject.name}&rdquo;</strong> from local browser storage? This
              action cannot be undone unless you exported a JSON backup.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingProject(null)}
                className="rounded-full border border-neutral-200 px-3.5 py-1.5 text-xs font-medium text-neutral-600 dark:border-neutral-700 dark:text-neutral-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="rounded-full bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Delete Project
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
