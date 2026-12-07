import { useEffect } from 'react';
import { Compass, Keyboard, Layers, Ruler, Wallet, X } from 'lucide-react';
import { useEditorStore } from '@/stores/useEditorStore';
import { projectRepository } from '@/features/project/projectRepository';

export function QuickGuideModal() {
  const open = useEditorStore((s) => s.guideModalOpen);
  const setOpen = useEditorStore((s) => s.setGuideModalOpen);
  const setOnboardingDismissed = useEditorStore((s) => s.setOnboardingDismissed);

  const handleClose = () => {
    setOpen(false);
    setOnboardingDismissed(true);
    void projectRepository.updatePreferences({ onboardingDismissed: true });
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setOnboardingDismissed(true);
        void projectRepository.updatePreferences({ onboardingDismissed: true });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen, setOnboardingDismissed]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg space-y-4 rounded-3xl border border-neutral-200 bg-white p-6 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center justify-between">
          <div>
            <h2 id="quick-guide-title" className="text-base font-bold text-neutral-900 dark:text-white">
              SpaceCraft 3D — Quick Studio Guide
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Verify fit, clearance, style, and budget before buying furniture
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            aria-label="Close quick guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-2xl border border-neutral-200/80 bg-neutral-50/70 p-3 dark:border-neutral-800 dark:bg-neutral-950/60">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-white">
              <Compass className="h-3.5 w-3.5 text-emerald-500" />
              1. Set Room &amp; Openings
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              Enter exact room Width, Length &amp; Height in <strong>m</strong> or{' '}
              <strong>cm</strong>. Switch to <strong>2D</strong> to drag doors and windows along
              walls and inspect door swing arcs.
            </p>
          </div>

          <div className="rounded-2xl border border-neutral-200/80 bg-neutral-50/70 p-3 dark:border-neutral-800 dark:bg-neutral-950/60">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-white">
              <Layers className="h-3.5 w-3.5 text-sky-500" />
              2. Place &amp; Stack 1:1 Models
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              Add 1:1 metric GLB &amp; procedural furniture. Monitors/lamps snap onto desks, wall
              art snaps onto walls, and invalid collisions automatically snap back.
            </p>
          </div>

          <div className="rounded-2xl border border-neutral-200/80 bg-neutral-50/70 p-3 dark:border-neutral-800 dark:bg-neutral-950/60">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-white">
              <Ruler className="h-3.5 w-3.5 text-amber-500" />
              3. Measure Clearances
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              Press <strong>M</strong> for the 2-point distance tape, or select any object to see
              live orthogonal clearances to all 4 walls and nearby items.
            </p>
          </div>

          <div className="rounded-2xl border border-neutral-200/80 bg-neutral-50/70 p-3 dark:border-neutral-800 dark:bg-neutral-950/60">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-white">
              <Wallet className="h-3.5 w-3.5 text-purple-500" />
              4. Budget &amp; Backup
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              Track VNĐ target budget, mark owned items, export CSV Shopping Lists, and save{' '}
              <code>.spacecraft.json</code> backups from the <strong>Projects</strong> dashboard.
            </p>
          </div>
        </div>

        {/* Compact Shortcut Cheat-Sheet */}
        <div className="rounded-2xl border border-neutral-200/80 bg-neutral-50/70 p-3 dark:border-neutral-800 dark:bg-neutral-950/60">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-100">
            <Keyboard className="h-3.5 w-3.5 text-neutral-500" />
            Desktop Shortcuts
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-neutral-600 sm:grid-cols-3 dark:text-neutral-300">
            <span>
              <kbd className="font-mono font-bold">V / G / R / S</kbd> Tools
            </span>
            <span>
              <kbd className="font-mono font-bold">M</kbd> Measure Tape
            </span>
            <span>
              <kbd className="font-mono font-bold">F</kbd> Focus Item
            </span>
            <span>
              <kbd className="font-mono font-bold">Ctrl+Z / Y</kbd> Undo/Redo
            </span>
            <span>
              <kbd className="font-mono font-bold">Ctrl+D</kbd> Duplicate
            </span>
            <span>
              <kbd className="font-mono font-bold">Esc</kbd> Cancel Drag
            </span>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-full bg-emerald-400 px-5 py-2 text-xs font-semibold text-neutral-950 hover:bg-emerald-300"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
