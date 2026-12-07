import type { SaveStatus, SceneDocument } from '@/types/scene';
import type { ProjectRecord, RepoResult, StorageErrorCode } from '@/features/project/projectRepository';

export interface AutoSaveSnapshotState {
  status: SaveStatus;
  lastSavedAt: string | null;
  errorMessage: string | null;
  errorCode: StorageErrorCode | null;
  warningMessage: string | null;
}

export interface AutoSaveControllerOptions {
  debounceMs?: number;
  saveFn: (doc: SceneDocument) => Promise<RepoResult<ProjectRecord>>;
  onStateChange?: (state: AutoSaveSnapshotState) => void;
}

/**
 * Deterministic, single-flight Auto-Save coordinator:
 * - Debounces rapid mutations so continuous edits never spam IndexedDB.
 * - Strictly serializes async writes (`inFlightPromise` + `queuedJob`) so two saves
 *   NEVER overlap or overwrite newer edits out of order.
 * - Supports explicit `flush()` before switching projects or navigating to Dashboard.
 */
export class AutoSaveController {
  private readonly debounceMs: number;
  private readonly saveFn: (doc: SceneDocument) => Promise<RepoResult<ProjectRecord>>;
  private readonly onStateChange?: (state: AutoSaveSnapshotState) => void;

  private timer: ReturnType<typeof globalThis.setTimeout> | null = null;
  private latestScheduledSeq = 0;
  private pendingJob: { seq: number; doc: SceneDocument } | null = null;
  private inFlightPromise: Promise<RepoResult<ProjectRecord> | null> | null = null;

  private state: AutoSaveSnapshotState = {
    status: 'saved',
    lastSavedAt: null,
    errorMessage: null,
    errorCode: null,
    warningMessage: null,
  };

  constructor(options: AutoSaveControllerOptions) {
    this.debounceMs = options.debounceMs ?? 900;
    this.saveFn = options.saveFn;
    this.onStateChange = options.onStateChange;
  }

  getState(): AutoSaveSnapshotState {
    return { ...this.state };
  }

  private emit(patch: Partial<AutoSaveSnapshotState>): void {
    this.state = { ...this.state, ...patch };
    this.onStateChange?.(this.getState());
  }

  markClean(savedAt: string | null): void {
    if (this.timer !== null) {
      globalThis.clearTimeout(this.timer);
      this.timer = null;
    }
    this.pendingJob = null;
    this.emit({
      status: 'saved',
      lastSavedAt: savedAt,
      errorMessage: null,
      errorCode: null,
    });
  }

  schedule(doc: SceneDocument): void {
    this.latestScheduledSeq += 1;
    const seq = this.latestScheduledSeq;
    this.pendingJob = { seq, doc: structuredClone(doc) };

    if (this.state.status !== 'saving') {
      this.emit({ status: 'unsaved', errorMessage: null, errorCode: null });
    }

    if (this.timer !== null) {
      globalThis.clearTimeout(this.timer);
    }

    this.timer = globalThis.setTimeout(() => {
      this.timer = null;
      void this.drainQueue();
    }, this.debounceMs);
  }

  async saveNow(doc: SceneDocument): Promise<RepoResult<ProjectRecord> | null> {
    if (this.timer !== null) {
      globalThis.clearTimeout(this.timer);
      this.timer = null;
    }
    this.latestScheduledSeq += 1;
    this.pendingJob = { seq: this.latestScheduledSeq, doc: structuredClone(doc) };
    return this.drainQueue();
  }

  async flush(): Promise<RepoResult<ProjectRecord> | null> {
    if (this.timer !== null) {
      globalThis.clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.pendingJob && !this.inFlightPromise) {
      return null;
    }
    return this.drainQueue();
  }

  dispose(): void {
    if (this.timer !== null) {
      globalThis.clearTimeout(this.timer);
      this.timer = null;
    }
    this.pendingJob = null;
  }

  private drainQueue(): Promise<RepoResult<ProjectRecord> | null> {
    if (this.inFlightPromise) {
      // Existing loop will pick up `this.pendingJob` in strict sequence after current write resolves
      return this.inFlightPromise;
    }

    this.inFlightPromise = this.runLoop().finally(() => {
      this.inFlightPromise = null;
    });
    return this.inFlightPromise;
  }

  private async runLoop(): Promise<RepoResult<ProjectRecord> | null> {
    let lastResult: RepoResult<ProjectRecord> | null = null;

    while (this.pendingJob !== null) {
      const job = this.pendingJob;
      this.pendingJob = null;
      this.emit({ status: 'saving', errorMessage: null, errorCode: null });

      const res = await this.saveFn(job.doc);
      lastResult = res;

      // If another newer save was queued while `saveFn` awaited, loop immediately!
      if (this.pendingJob !== null) {
        continue;
      }

      if (res.ok) {
        if (job.seq >= this.latestScheduledSeq) {
          this.emit({
            status: 'saved',
            lastSavedAt: res.data.updatedAt,
            errorMessage: null,
            errorCode: null,
            warningMessage: res.warning ?? null,
          });
        }
      } else {
        this.emit({
          status: 'error',
          errorMessage: res.error,
          errorCode: res.code,
        });
      }
    }

    return lastResult;
  }
}
