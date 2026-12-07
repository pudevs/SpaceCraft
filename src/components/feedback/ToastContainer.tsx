import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { useEditorStore } from '@/stores/useEditorStore';
import { cn } from '@/utils/cn';

export function ToastContainer() {
  const toasts = useEditorStore((s) => s.toasts);
  const dismissToast = useEditorStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed right-4 bottom-20 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 md:bottom-12"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            'pointer-events-auto flex items-start gap-2.5 rounded-2xl border bg-white/95 px-3.5 py-2.5 shadow-lg backdrop-blur-md transition-all dark:bg-neutral-900/95',
            toast.tone === 'success' && 'border-emerald-200 dark:border-emerald-900/60',
            toast.tone === 'error' && 'border-rose-200 dark:border-rose-900/60',
            toast.tone === 'warning' && 'border-amber-200 dark:border-amber-900/60',
            toast.tone === 'info' && 'border-neutral-200 dark:border-neutral-800',
          )}
        >
          <div className="mt-0.5 shrink-0">
            {toast.tone === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
            {toast.tone === 'error' && <AlertCircle className="h-4 w-4 text-rose-500" />}
            {toast.tone === 'warning' && <TriangleAlert className="h-4 w-4 text-amber-500" />}
            {toast.tone === 'info' && <Info className="h-4 w-4 text-sky-500" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              {toast.title}
            </div>
            {toast.description && (
              <div className="mt-0.5 text-[11px] leading-snug text-neutral-500 dark:text-neutral-400">
                {toast.description}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            className="rounded-lg p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600 dark:hover:bg-neutral-800"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
