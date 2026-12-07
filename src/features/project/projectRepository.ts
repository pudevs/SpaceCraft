import type { CurrencyCode, SceneDocument, ThemeMode, UnitSystem } from '@/types/scene';
import { CURRENT_SCHEMA_VERSION, migrateAndValidateScene } from '@/schemas/sceneSchema';

export const IDB_DATABASE_NAME = 'spacecraft3d_studio_db';
export const IDB_DATABASE_VERSION = 1;

export const LEGACY_DRAFT_KEYS = [
  'spacecraft3d.draft.v2',
  'spacecraft3d.draft.v1',
] as const;

export type StorageErrorCode =
  | 'quota-exceeded'
  | 'db-unavailable'
  | 'upgrade-blocked'
  | 'corrupted-data'
  | 'not-found'
  | 'conflict'
  | 'unknown';

export type RepoResult<T> =
  | { ok: true; data: T; warning?: string }
  | { ok: false; code: StorageErrorCode; error: string };

export interface ProjectRecord {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  schemaVersion: typeof CURRENT_SCHEMA_VERSION;
  scene: SceneDocument;
  thumbnailId: string | null;
}

export interface ProjectSummary {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  schemaVersion: typeof CURRENT_SCHEMA_VERSION;
  roomAreaSqm: number;
  roomWidth: number;
  roomLength: number;
  furnitureCount: number;
  knownCostTotal: number;
  unknownPriceCount: number;
  currency: CurrencyCode;
  thumbnailDataUrl: string | null;
}

export interface ThumbnailRecord {
  id: string;
  projectId: string;
  dataUrl: string;
  updatedAt: string;
}

export interface UserPreferencesRecord {
  key: 'user-preferences';
  theme?: ThemeMode;
  unit?: UnitSystem;
  favoriteCatalogIds: string[];
  lastOpenedProjectId: string | null;
  legacyDraftMigratedV2: boolean;
  onboardingDismissed: boolean;
}

export interface CatalogMetaRecord {
  id: string;
  lastUsedAt: string;
  useCount: number;
}

export interface ProjectBroadcastMessage {
  type: 'project-saved' | 'project-deleted';
  projectId: string;
  updatedAt: string;
  tabId: string;
}

/**
 * Abstract storage driver so repository logic is 100% React-independent and
 * deterministically testable in Node as well as resilient when IndexedDB is blocked
 * (e.g. strict Private Browsing).
 */
export interface ProjectStorageDriver {
  readonly isPersistent: boolean;
  getAllProjects(): Promise<unknown[]>;
  getProject(id: string): Promise<unknown | undefined>;
  putProject(record: ProjectRecord): Promise<void>;
  deleteProject(id: string): Promise<void>;
  getThumbnail(id: string): Promise<ThumbnailRecord | undefined>;
  getAllThumbnails(): Promise<ThumbnailRecord[]>;
  putThumbnail(record: ThumbnailRecord): Promise<void>;
  deleteThumbnail(id: string): Promise<void>;
  getPreferences(): Promise<UserPreferencesRecord | undefined>;
  putPreferences(prefs: UserPreferencesRecord): Promise<void>;
  getCatalogMeta(id: string): Promise<CatalogMetaRecord | undefined>;
  putCatalogMeta(meta: CatalogMetaRecord): Promise<void>;
}

export class StorageDriverError extends Error {
  readonly code: StorageErrorCode;

  constructor(code: StorageErrorCode, message: string) {
    super(message);
    this.name = 'StorageDriverError';
    this.code = code;
  }
}

function classifyDomError(err: unknown): StorageDriverError {
  if (err instanceof StorageDriverError) return err;
  if (err instanceof Error) {
    const name = err.name || '';
    const msg = err.message || '';
    if (
      name === 'QuotaExceededError' ||
      name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      msg.toLowerCase().includes('quota')
    ) {
      return new StorageDriverError(
        'quota-exceeded',
        'Browser storage quota exceeded. Export a JSON backup or delete unused projects.',
      );
    }
    if (name === 'SecurityError' || name === 'InvalidStateError') {
      return new StorageDriverError(
        'db-unavailable',
        'Browser storage is restricted (e.g. Private Browsing). Working in temporary session memory.',
      );
    }
    return new StorageDriverError('unknown', msg || 'Unexpected browser storage failure.');
  }
  return new StorageDriverError('unknown', 'Unexpected browser storage failure.');
}

/**
 * In-memory storage driver used for unit tests and graceful Private Browsing fallback.
 */
export class InMemoryProjectStorageDriver implements ProjectStorageDriver {
  readonly isPersistent = false;
  private projects = new Map<string, unknown>();
  private thumbnails = new Map<string, ThumbnailRecord>();
  private preferences: UserPreferencesRecord | undefined;
  private catalogMeta = new Map<string, CatalogMetaRecord>();
  public simulatedFailure: StorageDriverError | null = null;

  private checkFailure(): void {
    if (this.simulatedFailure) {
      throw this.simulatedFailure;
    }
  }

  async getAllProjects(): Promise<unknown[]> {
    this.checkFailure();
    return Array.from(this.projects.values());
  }

  async getProject(id: string): Promise<unknown | undefined> {
    this.checkFailure();
    return this.projects.get(id);
  }

  async putProject(record: ProjectRecord): Promise<void> {
    this.checkFailure();
    this.projects.set(record.id, structuredClone(record));
  }

  async deleteProject(id: string): Promise<void> {
    this.checkFailure();
    this.projects.delete(id);
  }

  async getThumbnail(id: string): Promise<ThumbnailRecord | undefined> {
    this.checkFailure();
    return this.thumbnails.get(id);
  }

  async getAllThumbnails(): Promise<ThumbnailRecord[]> {
    this.checkFailure();
    return Array.from(this.thumbnails.values());
  }

  async putThumbnail(record: ThumbnailRecord): Promise<void> {
    this.checkFailure();
    this.thumbnails.set(record.id, { ...record });
  }

  async deleteThumbnail(id: string): Promise<void> {
    this.checkFailure();
    this.thumbnails.delete(id);
  }

  async getPreferences(): Promise<UserPreferencesRecord | undefined> {
    this.checkFailure();
    return this.preferences ? { ...this.preferences, favoriteCatalogIds: [...this.preferences.favoriteCatalogIds] } : undefined;
  }

  async putPreferences(prefs: UserPreferencesRecord): Promise<void> {
    this.checkFailure();
    this.preferences = { ...prefs, favoriteCatalogIds: [...prefs.favoriteCatalogIds] };
  }

  async getCatalogMeta(id: string): Promise<CatalogMetaRecord | undefined> {
    this.checkFailure();
    return this.catalogMeta.get(id);
  }

  async putCatalogMeta(meta: CatalogMetaRecord): Promise<void> {
    this.checkFailure();
    this.catalogMeta.set(meta.id, { ...meta });
  }

  /** Test helper to inject corrupted raw payloads */
  injectRawProjectForTest(id: string, raw: unknown): void {
    this.projects.set(id, raw);
  }
}

/**
 * Native browser IndexedDB driver with explicit upgrade-blocked timeout and error classification.
 */
export class IndexedDbProjectStorageDriver implements ProjectStorageDriver {
  readonly isPersistent = true;
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    if (typeof indexedDB === 'undefined' || indexedDB === null) {
      return Promise.reject(
        new StorageDriverError(
          'db-unavailable',
          'IndexedDB is unavailable in this browser context.',
        ),
      );
    }

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      let settled = false;
      const timer = globalThis.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.dbPromise = null;
          reject(
            new StorageDriverError(
              'upgrade-blocked',
              'Database connection timed out or is blocked by another open tab.',
            ),
          );
        }
      }, 4500);

      let request: IDBOpenDBRequest;
      try {
        request = indexedDB.open(IDB_DATABASE_NAME, IDB_DATABASE_VERSION);
      } catch (err) {
        globalThis.clearTimeout(timer);
        settled = true;
        this.dbPromise = null;
        reject(classifyDomError(err));
        return;
      }

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('projects')) {
          const projectStore = db.createObjectStore('projects', { keyPath: 'id' });
          projectStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          projectStore.createIndex('name', 'name', { unique: false });
        }
        if (!db.objectStoreNames.contains('thumbnails')) {
          db.createObjectStore('thumbnails', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('preferences')) {
          db.createObjectStore('preferences', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('catalogMeta')) {
          db.createObjectStore('catalogMeta', { keyPath: 'id' });
        }
      };

      request.onblocked = () => {
        if (!settled) {
          settled = true;
          globalThis.clearTimeout(timer);
          this.dbPromise = null;
          reject(
            new StorageDriverError(
              'upgrade-blocked',
              'Database upgrade is blocked by an older SpaceCraft 3D tab. Please close other tabs.',
            ),
          );
        }
      };

      request.onerror = () => {
        if (!settled) {
          settled = true;
          globalThis.clearTimeout(timer);
          this.dbPromise = null;
          reject(classifyDomError(request.error));
        }
      };

      request.onsuccess = () => {
        if (!settled) {
          settled = true;
          globalThis.clearTimeout(timer);
          const db = request.result;
          db.onversionchange = () => {
            db.close();
            this.dbPromise = null;
          };
          resolve(db);
        }
      };
    });

    return this.dbPromise;
  }

  private async runTx<T>(
    storeName: 'projects' | 'thumbnails' | 'preferences' | 'catalogMeta',
    mode: IDBTransactionMode,
    op: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await this.openDb();
    return new Promise<T>((resolve, reject) => {
      let tx: IDBTransaction;
      try {
        tx = db.transaction(storeName, mode);
      } catch (err) {
        this.dbPromise = null;
        reject(classifyDomError(err));
        return;
      }
      const store = tx.objectStore(storeName);
      const req = op(store);
      let reqResult: T;

      req.onsuccess = () => {
        reqResult = req.result;
      };
      req.onerror = () => {
        reject(classifyDomError(req.error));
      };
      tx.oncomplete = () => {
        resolve(reqResult);
      };
      tx.onabort = () => {
        reject(classifyDomError(tx.error ?? req.error));
      };
      tx.onerror = () => {
        reject(classifyDomError(tx.error ?? req.error));
      };
    });
  }

  async getAllProjects(): Promise<unknown[]> {
    return this.runTx('projects', 'readonly', (s) => s.getAll());
  }

  async getProject(id: string): Promise<unknown | undefined> {
    return this.runTx('projects', 'readonly', (s) => s.get(id));
  }

  async putProject(record: ProjectRecord): Promise<void> {
    await this.runTx('projects', 'readwrite', (s) => s.put(record));
  }

  async deleteProject(id: string): Promise<void> {
    await this.runTx('projects', 'readwrite', (s) => s.delete(id));
  }

  async getThumbnail(id: string): Promise<ThumbnailRecord | undefined> {
    return this.runTx('thumbnails', 'readonly', (s) => s.get(id));
  }

  async getAllThumbnails(): Promise<ThumbnailRecord[]> {
    return this.runTx('thumbnails', 'readonly', (s) => s.getAll());
  }

  async putThumbnail(record: ThumbnailRecord): Promise<void> {
    await this.runTx('thumbnails', 'readwrite', (s) => s.put(record));
  }

  async deleteThumbnail(id: string): Promise<void> {
    await this.runTx('thumbnails', 'readwrite', (s) => s.delete(id));
  }

  async getPreferences(): Promise<UserPreferencesRecord | undefined> {
    return this.runTx('preferences', 'readonly', (s) => s.get('user-preferences'));
  }

  async putPreferences(prefs: UserPreferencesRecord): Promise<void> {
    await this.runTx('preferences', 'readwrite', (s) => s.put(prefs));
  }

  async getCatalogMeta(id: string): Promise<CatalogMetaRecord | undefined> {
    return this.runTx('catalogMeta', 'readonly', (s) => s.get(id));
  }

  async putCatalogMeta(meta: CatalogMetaRecord): Promise<void> {
    await this.runTx('catalogMeta', 'readwrite', (s) => s.put(meta));
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function createProjectId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `proj-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const DEFAULT_PREFERENCES: UserPreferencesRecord = {
  key: 'user-preferences',
  favoriteCatalogIds: [],
  lastOpenedProjectId: null,
  legacyDraftMigratedV2: false,
  onboardingDismissed: false,
};

/**
 * React-independent Multi-Project Repository with:
 * - Zod validation & v0 -> v1 -> v2 schema migration on every read & write
 * - Idempotent migration from Phase 1/2 localStorage drafts (verified before marking migrated)
 * - Automatic session-memory fallback when IndexedDB is unavailable/blocked
 * - Multi-tab BroadcastChannel conflict notifications
 */
export class ProjectRepository {
  private primaryDriver: ProjectStorageDriver;
  private fallbackDriver = new InMemoryProjectStorageDriver();
  private usingFallback = false;
  public readonly tabId: string;
  private channel: BroadcastChannel | null = null;
  private conflictListeners = new Set<(msg: ProjectBroadcastMessage) => void>();

  constructor(driver?: ProjectStorageDriver) {
    this.primaryDriver = driver ?? new IndexedDbProjectStorageDriver();
    this.tabId = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel('spacecraft3d_projects_sync');
        this.channel.onmessage = (event: MessageEvent<ProjectBroadcastMessage>) => {
          const data = event.data;
          if (data && typeof data === 'object' && data.tabId && data.tabId !== this.tabId) {
            for (const listener of this.conflictListeners) {
              listener(data);
            }
          }
        };
      } catch {
        this.channel = null;
      }
    }
  }

  get isUsingSessionFallback(): boolean {
    return this.usingFallback || !this.primaryDriver.isPersistent;
  }

  onExternalTabChange(listener: (msg: ProjectBroadcastMessage) => void): () => void {
    this.conflictListeners.add(listener);
    return () => {
      this.conflictListeners.delete(listener);
    };
  }

  private broadcast(type: ProjectBroadcastMessage['type'], projectId: string, updatedAt: string): void {
    try {
      this.channel?.postMessage({
        type,
        projectId,
        updatedAt,
        tabId: this.tabId,
      } satisfies ProjectBroadcastMessage);
    } catch {
      // Ignore broadcast errors in restricted contexts
    }
  }

  private get activeDriver(): ProjectStorageDriver {
    return this.usingFallback ? this.fallbackDriver : this.primaryDriver;
  }

  private parseStoredRecord(raw: unknown): RepoResult<ProjectRecord> {
    if (!isRecord(raw)) {
      return {
        ok: false,
        code: 'corrupted-data',
        error: 'Corrupted project entry: record is not an object.',
      };
    }

    const sceneRaw = isRecord(raw.scene) ? raw.scene : raw;
    const validated = migrateAndValidateScene(sceneRaw);
    if (!validated.ok) {
      return {
        ok: false,
        code: 'corrupted-data',
        error: validated.error,
      };
    }

    const doc = validated.data;
    const id = typeof raw.id === 'string' && raw.id.length > 0 ? raw.id : doc.metadata.id;
    const name = typeof raw.name === 'string' && raw.name.length > 0 ? raw.name : doc.metadata.name;
    const createdAt =
      typeof raw.createdAt === 'string' && raw.createdAt.length > 0
        ? raw.createdAt
        : doc.metadata.createdAt;
    const updatedAt =
      typeof raw.updatedAt === 'string' && raw.updatedAt.length > 0
        ? raw.updatedAt
        : doc.metadata.updatedAt;
    const thumbnailId = typeof raw.thumbnailId === 'string' ? raw.thumbnailId : null;

    return {
      ok: true,
      data: {
        id,
        name,
        createdAt,
        updatedAt,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        scene: {
          ...doc,
          metadata: {
            id,
            name,
            createdAt,
            updatedAt,
          },
        },
        thumbnailId,
      },
    };
  }

  async getPreferences(): Promise<UserPreferencesRecord> {
    try {
      const existing = await this.activeDriver.getPreferences();
      return existing ? { ...DEFAULT_PREFERENCES, ...existing } : { ...DEFAULT_PREFERENCES };
    } catch (err) {
      const classified = classifyDomError(err);
      if (classified.code === 'db-unavailable' && !this.usingFallback) {
        this.usingFallback = true;
      }
      return { ...DEFAULT_PREFERENCES };
    }
  }

  async updatePreferences(patch: Partial<Omit<UserPreferencesRecord, 'key'>>): Promise<RepoResult<UserPreferencesRecord>> {
    try {
      const current = await this.getPreferences();
      const next: UserPreferencesRecord = {
        ...current,
        ...patch,
        key: 'user-preferences',
      };
      await this.activeDriver.putPreferences(next);
      return { ok: true, data: next };
    } catch (err) {
      const classified = classifyDomError(err);
      return { ok: false, code: classified.code, error: classified.message };
    }
  }

  /**
   * Idempotently migrates Phase 1 (`spacecraft3d.draft.v1`) and Phase 2 (`spacecraft3d.draft.v2`)
   * localStorage drafts into IndexedDB.
   * Never deletes original localStorage data before read-back verification succeeds.
   */
  async migrateLegacyLocalStorageDraft(
    storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null,
  ): Promise<RepoResult<{ migrated: boolean; project: ProjectRecord | null }>> {
    if (!storage) {
      return { ok: true, data: { migrated: false, project: null } };
    }

    const prefs = await this.getPreferences();
    if (prefs.legacyDraftMigratedV2) {
      return { ok: true, data: { migrated: false, project: null } };
    }

    let rawJson: string | null = null;
    for (const key of LEGACY_DRAFT_KEYS) {
      try {
        const candidate = storage.getItem(key);
        if (candidate && candidate.trim().length > 0) {
          rawJson = candidate;
          break;
        }
      } catch {
        return { ok: true, data: { migrated: false, project: null } };
      }
    }

    if (!rawJson) {
      await this.updatePreferences({ legacyDraftMigratedV2: true });
      return { ok: true, data: { migrated: false, project: null } };
    }

    let parsedRaw: unknown;
    try {
      parsedRaw = JSON.parse(rawJson);
    } catch {
      return {
        ok: false,
        code: 'corrupted-data',
        error: 'Legacy localStorage draft contains malformed JSON; left untouched for manual recovery.',
      };
    }

    const validated = migrateAndValidateScene(parsedRaw);
    if (!validated.ok) {
      return {
        ok: false,
        code: 'corrupted-data',
        error: `Legacy localStorage draft failed validation: ${validated.error}`,
      };
    }

    const doc = validated.data;
    // Idempotency check: if a project with this exact ID already exists, do not duplicate it
    const existingRes = await this.getProject(doc.metadata.id);
    if (existingRes.ok) {
      await this.updatePreferences({
        legacyDraftMigratedV2: true,
        lastOpenedProjectId: existingRes.data.id,
      });
      return { ok: true, data: { migrated: false, project: existingRes.data } };
    }

    const saveRes = await this.saveProject(doc);
    if (!saveRes.ok) {
      return saveRes;
    }

    // Read-back verification before marking migration complete
    const verifiedRes = await this.getProject(saveRes.data.id);
    if (!verifiedRes.ok) {
      return {
        ok: false,
        code: verifiedRes.code,
        error: 'Migration verification read-back failed; original localStorage draft preserved.',
      };
    }

    await this.updatePreferences({
      legacyDraftMigratedV2: true,
      lastOpenedProjectId: verifiedRes.data.id,
    });

    return { ok: true, data: { migrated: true, project: verifiedRes.data } };
  }

  async listProjects(
    computeCostSummary?: (doc: SceneDocument) => {
      knownTotal: number;
      unknownPriceCount: number;
      currency: CurrencyCode;
    },
  ): Promise<RepoResult<{ projects: ProjectSummary[]; corruptedCount: number }>> {
    try {
      const [rawRecords, thumbs] = await Promise.all([
        this.activeDriver.getAllProjects(),
        this.activeDriver.getAllThumbnails(),
      ]);

      const thumbMap = new Map<string, string>();
      for (const t of thumbs) {
        thumbMap.set(t.id, t.dataUrl);
        thumbMap.set(t.projectId, t.dataUrl);
      }

      const summaries: ProjectSummary[] = [];
      let corruptedCount = 0;

      for (const raw of rawRecords) {
        const parsed = this.parseStoredRecord(raw);
        if (!parsed.ok) {
          corruptedCount++;
          continue;
        }
        const rec = parsed.data;
        const cost = computeCostSummary
          ? computeCostSummary(rec.scene)
          : {
              knownTotal: 0,
              unknownPriceCount: rec.scene.furniture.length,
              currency: rec.scene.budget?.currency ?? ('VND' as const),
            };

        summaries.push({
          id: rec.id,
          name: rec.name,
          createdAt: rec.createdAt,
          updatedAt: rec.updatedAt,
          schemaVersion: rec.schemaVersion,
          roomAreaSqm: Number((rec.scene.room.width * rec.scene.room.length).toFixed(2)),
          roomWidth: rec.scene.room.width,
          roomLength: rec.scene.room.length,
          furnitureCount: rec.scene.furniture.length,
          knownCostTotal: cost.knownTotal,
          unknownPriceCount: cost.unknownPriceCount,
          currency: cost.currency,
          thumbnailDataUrl:
            (rec.thumbnailId ? thumbMap.get(rec.thumbnailId) : undefined) ??
            thumbMap.get(rec.id) ??
            null,
        });
      }

      summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return { ok: true, data: { projects: summaries, corruptedCount } };
    } catch (err) {
      const classified = classifyDomError(err);
      if (classified.code === 'db-unavailable' && !this.usingFallback) {
        this.usingFallback = true;
        return this.listProjects(computeCostSummary);
      }
      return { ok: false, code: classified.code, error: classified.message };
    }
  }

  async getProject(id: string): Promise<RepoResult<ProjectRecord>> {
    try {
      const raw = await this.activeDriver.getProject(id);
      if (raw === undefined) {
        return { ok: false, code: 'not-found', error: `Project "${id}" was not found.` };
      }
      return this.parseStoredRecord(raw);
    } catch (err) {
      const classified = classifyDomError(err);
      if (classified.code === 'db-unavailable' && !this.usingFallback) {
        this.usingFallback = true;
        return this.getProject(id);
      }
      return { ok: false, code: classified.code, error: classified.message };
    }
  }

  async saveProject(
    doc: SceneDocument,
    options?: { thumbnailDataUrl?: string | null; touchUpdatedAt?: boolean },
  ): Promise<RepoResult<ProjectRecord>> {
    const validated = migrateAndValidateScene(doc);
    if (!validated.ok) {
      return { ok: false, code: 'corrupted-data', error: validated.error };
    }

    const cleanDoc = validated.data;
    const now = new Date().toISOString();
    const updatedAt = options?.touchUpdatedAt === false ? cleanDoc.metadata.updatedAt : now;
    const syncedDoc: SceneDocument = {
      ...cleanDoc,
      metadata: {
        ...cleanDoc.metadata,
        updatedAt,
      },
    };

    try {
      let existingThumbId: string | null = null;
      const existingRaw = await this.activeDriver.getProject(syncedDoc.metadata.id);
      if (isRecord(existingRaw) && typeof existingRaw.thumbnailId === 'string') {
        existingThumbId = existingRaw.thumbnailId;
      }

      const thumbId =
        options?.thumbnailDataUrl !== undefined
          ? options.thumbnailDataUrl
            ? `thumb-${syncedDoc.metadata.id}`
            : null
          : existingThumbId;

      const record: ProjectRecord = {
        id: syncedDoc.metadata.id,
        name: syncedDoc.metadata.name,
        createdAt: syncedDoc.metadata.createdAt,
        updatedAt,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        scene: syncedDoc,
        thumbnailId: thumbId,
      };

      await this.activeDriver.putProject(record);

      if (options?.thumbnailDataUrl) {
        await this.activeDriver.putThumbnail({
          id: `thumb-${syncedDoc.metadata.id}`,
          projectId: syncedDoc.metadata.id,
          dataUrl: options.thumbnailDataUrl,
          updatedAt: now,
        });
      }

      await this.updatePreferences({ lastOpenedProjectId: record.id });
      this.broadcast('project-saved', record.id, updatedAt);

      return this.usingFallback
        ? {
            ok: true,
            data: record,
            warning:
              'Browser storage is restricted; changes are held in temporary session memory. Export JSON to keep a permanent copy.',
          }
        : { ok: true, data: record };
    } catch (err) {
      const classified = classifyDomError(err);
      if (classified.code === 'db-unavailable' && !this.usingFallback) {
        this.usingFallback = true;
        return this.saveProject(doc, options);
      }
      return { ok: false, code: classified.code, error: classified.message };
    }
  }

  async saveThumbnail(projectId: string, dataUrl: string): Promise<RepoResult<void>> {
    try {
      const thumbId = `thumb-${projectId}`;
      const now = new Date().toISOString();
      await this.activeDriver.putThumbnail({
        id: thumbId,
        projectId,
        dataUrl,
        updatedAt: now,
      });
      const existing = await this.getProject(projectId);
      if (existing.ok && existing.data.thumbnailId !== thumbId) {
        await this.activeDriver.putProject({
          ...existing.data,
          thumbnailId: thumbId,
        });
      }
      return { ok: true, data: undefined };
    } catch (err) {
      const classified = classifyDomError(err);
      return { ok: false, code: classified.code, error: classified.message };
    }
  }

  async createProject(
    initialDoc: SceneDocument,
    thumbnailDataUrl?: string | null,
  ): Promise<RepoResult<ProjectRecord>> {
    const now = new Date().toISOString();
    const freshDoc: SceneDocument = {
      ...initialDoc,
      metadata: {
        ...initialDoc.metadata,
        id: createProjectId(),
        createdAt: now,
        updatedAt: now,
      },
    };
    return this.saveProject(freshDoc, { thumbnailDataUrl, touchUpdatedAt: false });
  }

  async renameProject(id: string, nextName: string): Promise<RepoResult<ProjectRecord>> {
    const trimmed = nextName.trim().slice(0, 100);
    if (!trimmed) {
      return { ok: false, code: 'corrupted-data', error: 'Project name cannot be empty.' };
    }
    const existing = await this.getProject(id);
    if (!existing.ok) return existing;

    const updatedDoc: SceneDocument = {
      ...existing.data.scene,
      metadata: {
        ...existing.data.scene.metadata,
        name: trimmed,
        updatedAt: new Date().toISOString(),
      },
    };
    return this.saveProject(updatedDoc);
  }

  async duplicateProject(id: string): Promise<RepoResult<ProjectRecord>> {
    const existing = await this.getProject(id);
    if (!existing.ok) return existing;

    let thumbDataUrl: string | null = null;
    if (existing.data.thumbnailId) {
      try {
        const thumb = await this.activeDriver.getThumbnail(existing.data.thumbnailId);
        thumbDataUrl = thumb?.dataUrl ?? null;
      } catch {
        thumbDataUrl = null;
      }
    }

    const now = new Date().toISOString();
    const copyName = `${existing.data.name} (Copy)`.slice(0, 100);
    const clonedDoc: SceneDocument = structuredClone(existing.data.scene);
    clonedDoc.metadata = {
      id: createProjectId(),
      name: copyName,
      createdAt: now,
      updatedAt: now,
    };

    return this.saveProject(clonedDoc, {
      thumbnailDataUrl: thumbDataUrl,
      touchUpdatedAt: false,
    });
  }

  async deleteProject(id: string): Promise<RepoResult<void>> {
    try {
      await this.activeDriver.deleteProject(id);
      await this.activeDriver.deleteThumbnail(`thumb-${id}`);

      const prefs = await this.getPreferences();
      if (prefs.lastOpenedProjectId === id) {
        await this.updatePreferences({ lastOpenedProjectId: null });
      }
      this.broadcast('project-deleted', id, new Date().toISOString());
      return { ok: true, data: undefined };
    } catch (err) {
      const classified = classifyDomError(err);
      return { ok: false, code: classified.code, error: classified.message };
    }
  }

  async importProjectDocument(
    doc: SceneDocument,
    thumbnailDataUrl?: string | null,
  ): Promise<RepoResult<ProjectRecord>> {
    // Always assign a unique storage ID if another project already occupies doc.metadata.id
    const existing = await this.getProject(doc.metadata.id);
    const now = new Date().toISOString();
    const targetId = existing.ok ? createProjectId() : doc.metadata.id;
    const readyDoc: SceneDocument = {
      ...doc,
      metadata: {
        ...doc.metadata,
        id: targetId,
        updatedAt: now,
      },
    };
    return this.saveProject(readyDoc, { thumbnailDataUrl, touchUpdatedAt: false });
  }
}

export const projectRepository = new ProjectRepository();
