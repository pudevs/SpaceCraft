import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertOctagon, Download, RefreshCw } from 'lucide-react';
import { useSceneStore } from '@/stores/useSceneStore';
import { downloadSceneJson } from '@/features/project/projectIO';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[SpaceCraft 3D ErrorBoundary]', error, info.componentStack);
  }

  handleExportBackup = (): void => {
    try {
      const doc = useSceneStore.getState().getSceneDocument();
      downloadSceneJson(doc);
    } catch {
      // Best-effort backup
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex h-full w-full items-center justify-center bg-[#F4F5F7] p-6 dark:bg-[#111418]">
        <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 text-center shadow-lg dark:border-neutral-800 dark:bg-neutral-900">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
            <AlertOctagon className="h-6 w-6" />
          </div>
          <h1 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            Something went wrong in the Studio
          </h1>
          <p className="mt-2 rounded-xl bg-neutral-100 px-3 py-2 font-mono text-[11px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
            {this.state.errorMessage}
          </p>
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            Your scene state is preserved in memory. Download a JSON backup before reloading so no
            work is lost.
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={this.handleExportBackup}
              className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
            >
              <Download className="h-3.5 w-3.5" />
              Export Backup JSON
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-600"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload App
            </button>
          </div>
        </div>
      </div>
    );
  }
}
