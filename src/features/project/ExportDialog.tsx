import { useEffect, useState } from 'react';
import { Camera, Download, FileJson, FileSpreadsheet, Sparkles, X } from 'lucide-react';
import {
  buildShoppingListGroups,
  evaluateProjectBudget,
  serializeShoppingListToCsv,
} from '@/engine/budget/budgetEngine';
import { getCatalogItem } from '@/features/catalog/sampleCatalog';
import { downloadSceneJson, downloadShoppingListCsvFile } from '@/features/project/projectIO';
import { useSceneStore } from '@/stores/useSceneStore';
import { useEditorStore } from '@/stores/useEditorStore';
import { cn } from '@/utils/cn';

export function ExportDialog() {
  const open = useEditorStore((s) => s.exportModalOpen);
  const setOpen = useEditorStore((s) => s.setExportModalOpen);
  const requestScreenshot = useEditorStore((s) => s.requestScreenshot);
  const pushToast = useEditorStore((s) => s.pushToast);

  const projectName = useSceneStore((s) => s.metadata.name);
  const furniture = useSceneStore((s) => s.furniture);
  const budget = useSceneStore((s) => s.budget);
  const getSceneDocument = useSceneStore((s) => s.getSceneDocument);

  const [viewTarget, setViewTarget] = useState<'current' | '3d' | '2d'>('current');
  const [hideOverlays, setHideOverlays] = useState(true);
  const [resolutionScale, setResolutionScale] = useState<1 | 2>(2);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  if (!open) return null;

  const handleCapturePng = () => {
    setOpen(false);
    requestScreenshot({
      viewTarget,
      hideOverlays,
      resolutionScale,
    });
  };

  const handleDownloadJson = () => {
    downloadSceneJson(getSceneDocument());
    pushToast(
      'Project backup exported',
      'success',
      'Saved Scene Graph JSON with budget & asset licenses.',
    );
    setOpen(false);
  };

  const handleDownloadCsv = () => {
    const summary = evaluateProjectBudget({
      furniture,
      budget,
      getCatalogItem,
    });
    const groups = buildShoppingListGroups(summary);
    const csv = serializeShoppingListToCsv(groups, summary);
    downloadShoppingListCsvFile(csv, projectName);
    pushToast('Shopping List exported', 'success', 'Downloaded UTF-8 CSV spreadsheet.');
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md space-y-4 rounded-3xl border border-neutral-200 bg-white p-5 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center justify-between">
          <div>
            <h2 id="export-dialog-title" className="text-base font-bold text-neutral-900 dark:text-white">
              Export &amp; Backup
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Share studio renders, Shopping Lists, or offline project backups
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            aria-label="Close export dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 1. Studio PNG Render */}
        <section className="space-y-3 rounded-2xl border border-neutral-200/90 bg-neutral-50/70 p-3.5 dark:border-neutral-800 dark:bg-neutral-950/60">
          <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-white">
            <Camera className="h-4 w-4 text-emerald-500" />
            <span>Room Image (PNG)</span>
          </div>

          <div className="space-y-1.5">
            <div className="text-[10px] font-medium text-neutral-500">Camera Angle</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'current', label: 'Current View' },
                  { id: '3d', label: '3D Room' },
                  { id: '2d', label: '2D Plan' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setViewTarget(opt.id)}
                  className={cn(
                    'rounded-xl border py-1.5 text-[11px] font-semibold transition-colors',
                    viewTarget === opt.id
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-200'
                      : 'border-neutral-200 bg-white text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[10px] font-medium text-neutral-500">
              Resolution (Clamped safely to device GPU limit)
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { scale: 1 as const, label: 'Standard (1×)' },
                  { scale: 2 as const, label: 'High-Res HD (2×)' },
                ] as const
              ).map((res) => (
                <button
                  key={res.scale}
                  type="button"
                  onClick={() => setResolutionScale(res.scale)}
                  className={cn(
                    'rounded-xl border py-1.5 text-[11px] font-semibold transition-colors',
                    resolutionScale === res.scale
                      ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                      : 'border-neutral-200 bg-white text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300',
                  )}
                >
                  {res.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between text-xs text-neutral-700 dark:text-neutral-300">
            <span>Hide selection gizmos, grid &amp; measurements</span>
            <input
              type="checkbox"
              checked={hideOverlays}
              onChange={(e) => setHideOverlays(e.target.checked)}
              className="accent-emerald-500"
            />
          </label>

          <button
            type="button"
            onClick={handleCapturePng}
            className="flex w-full items-center justify-center gap-1.5 rounded-full bg-emerald-400 py-2 text-xs font-semibold text-neutral-950 hover:bg-emerald-300"
          >
            <Download className="h-3.5 w-3.5" />
            Export PNG Image
          </button>
        </section>

        {/* 2. Project JSON Backup & 3. CSV Shopping List */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="flex flex-col items-start gap-1 rounded-2xl border border-neutral-200 bg-white p-3 text-left transition-colors hover:border-emerald-400 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-950/60 dark:hover:border-emerald-600"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-white">
              <FileJson className="h-4 w-4 text-sky-500" />
              <span>Project JSON</span>
            </div>
            <span className="text-[10px] leading-snug text-neutral-500 dark:text-neutral-400">
              Full Scene Graph, budget &amp; CC0 license manifest
            </span>
          </button>

          <button
            type="button"
            disabled={furniture.length === 0}
            onClick={handleDownloadCsv}
            className="flex flex-col items-start gap-1 rounded-2xl border border-neutral-200 bg-white p-3 text-left transition-colors hover:border-emerald-400 hover:bg-neutral-50 disabled:opacity-45 dark:border-neutral-800 dark:bg-neutral-950/60 dark:hover:border-emerald-600"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-white">
              <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
              <span>Shopping CSV</span>
            </div>
            <span className="text-[10px] leading-snug text-neutral-500 dark:text-neutral-400">
              Grouped item quantities, dimensions &amp; prices
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-[10px] text-neutral-400">
          <Sparkles className="h-3 w-3 shrink-0 text-emerald-500" />
          <span>
            100% local-first privacy — files download directly to your device without cloud uploads.
          </span>
        </div>
      </div>
    </div>
  );
}
