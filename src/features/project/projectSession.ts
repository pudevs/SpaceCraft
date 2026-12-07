import type { SceneDocument } from '@/types/scene';
import { getCatalogItem } from '@/features/catalog/sampleCatalog';
import { evaluateProjectBudget } from '@/engine/budget/budgetEngine';
import { AutoSaveController } from '@/features/project/autoSaveController';
import {
  projectRepository,
  type ProjectRecord,
  type ProjectSummary,
  type RepoResult,
} from '@/features/project/projectRepository';
import { generatePlanPreviewSvgDataUrl } from '@/features/project/thumbnailPreview';
import { saveDraftToLocalStorage } from '@/features/project/projectIO';
import { useSceneStore } from '@/stores/useSceneStore';
import { useEditorStore } from '@/stores/useEditorStore';

function computeCostSummary(doc: SceneDocument) {
  const summary = evaluateProjectBudget({
    furniture: doc.furniture,
    budget: doc.budget,
    getCatalogItem,
  });
  return {
    knownTotal: summary.effectiveKnownTotal,
    unknownPriceCount: summary.unknownPlannedCount,
    currency: summary.currency,
  };
}

export const studioAutoSave = new AutoSaveController({
  debounceMs: 900,
  saveFn: async (doc) => {
    const existing = await projectRepository.getProject(doc.metadata.id);
    const fallbackThumb =
      !existing.ok || !existing.data.thumbnailId
        ? generatePlanPreviewSvgDataUrl(doc, getCatalogItem)
        : undefined;

    const res = await projectRepository.saveProject(doc, {
      thumbnailDataUrl: fallbackThumb,
    });
    if (res.ok) {
      // Best-effort secondary mirror to localStorage for extra resilience
      saveDraftToLocalStorage(res.data.scene);
    }
    return res;
  },
  onStateChange: (snap) => {
    const editor = useEditorStore.getState();
    editor.setSaveState({
      saveStatus: snap.status,
      saveError: snap.errorMessage,
      isSessionStorageFallback: projectRepository.isUsingSessionFallback,
    });
    if (snap.status === 'saved') {
      useSceneStore.getState().markSaved();
    }
  },
});

let initialized = false;

export async function initializeProjectPersistence(): Promise<void> {
  if (initialized) return;
  initialized = true;

  const prefs = await projectRepository.getPreferences();
  const editor = useEditorStore.getState();
  editor.setFavoriteCatalogIds(prefs.favoriteCatalogIds);
  editor.setOnboardingDismissed(prefs.onboardingDismissed);
  if (prefs.unit) editor.setUnit(prefs.unit);
  if (prefs.theme) editor.setTheme(prefs.theme);

  // 1. Idempotent migration from Phase 1 / Phase 2 localStorage draft
  const mig = await projectRepository.migrateLegacyLocalStorageDraft();
  if (!mig.ok) {
    editor.pushToast('Legacy draft warning', 'warning', mig.error);
  }

  // 2. Load active / most recent project from IndexedDB
  const listRes = await projectRepository.listProjects(computeCostSummary);
  if (listRes.ok && listRes.data.projects.length > 0) {
    const targetId =
      (prefs.lastOpenedProjectId &&
      listRes.data.projects.some((p) => p.id === prefs.lastOpenedProjectId)
        ? prefs.lastOpenedProjectId
        : listRes.data.projects[0]?.id) ?? null;

    if (targetId) {
      const loaded = await projectRepository.getProject(targetId);
      if (loaded.ok) {
        // Only hydrate if the user hasn't already started mutating the canvas during async boot
        if (!useSceneStore.getState().isDirty) {
          useSceneStore.getState().loadSceneDocument(loaded.data.scene, true);
          studioAutoSave.markClean(loaded.data.updatedAt);
        }
      }
    }
  } else {
    // First-time visitor: persist initial default room into IndexedDB
    const initialDoc = useSceneStore.getState().getSceneDocument();
    const preview = generatePlanPreviewSvgDataUrl(initialDoc, getCatalogItem);
    const created = await projectRepository.saveProject(initialDoc, {
      thumbnailDataUrl: preview,
      touchUpdatedAt: false,
    });
    if (created.ok) {
      studioAutoSave.markClean(created.data.updatedAt);
    }
  }

  editor.setSaveState({
    isSessionStorageFallback: projectRepository.isUsingSessionFallback,
  });

  // 3. Multi-tab conflict listener
  projectRepository.onExternalTabChange((msg) => {
    const currentId = useSceneStore.getState().metadata.id;
    if (msg.projectId === currentId) {
      useEditorStore.getState().setMultiTabConflict({
        projectId: msg.projectId,
        updatedAt: msg.updatedAt,
      });
    }
  });
}

export async function saveActiveProjectNow(): Promise<RepoResult<ProjectRecord>> {
  const doc = useSceneStore.getState().getSceneDocument();
  useEditorStore.getState().requestThumbnailCapture();
  const res = await studioAutoSave.saveNow(doc);
  if (res) return res;
  return projectRepository.saveProject(doc);
}

export async function openProjectDashboard(): Promise<void> {
  const editor = useEditorStore.getState();
  if (editor.activeScreen === 'editor') {
    editor.requestThumbnailCapture();
    // Allow ViewportBridge microtask/effect to capture thumbnail before unmounting Canvas
    await new Promise((r) => globalThis.setTimeout(r, 45));
    if (useSceneStore.getState().isDirty) {
      await studioAutoSave.saveNow(useSceneStore.getState().getSceneDocument());
    } else {
      await studioAutoSave.flush();
    }
  }
  editor.setActiveScreen('dashboard');
}

export async function openProjectInEditor(projectId: string): Promise<boolean> {
  if (useSceneStore.getState().isDirty) {
    await studioAutoSave.saveNow(useSceneStore.getState().getSceneDocument());
  } else {
    await studioAutoSave.flush();
  }

  const res = await projectRepository.getProject(projectId);
  const editor = useEditorStore.getState();
  if (!res.ok) {
    editor.pushToast('Could not open project', 'error', res.error);
    return false;
  }

  await projectRepository.updatePreferences({ lastOpenedProjectId: res.data.id });
  useSceneStore.getState().loadSceneDocument(res.data.scene, true);
  studioAutoSave.markClean(res.data.updatedAt);
  editor.clearMeasurements();
  editor.setMultiTabConflict(null);
  editor.setActiveScreen('editor');
  return true;
}

export async function createAndOpenProject(doc: SceneDocument): Promise<boolean> {
  if (useSceneStore.getState().isDirty) {
    await studioAutoSave.saveNow(useSceneStore.getState().getSceneDocument());
  } else {
    await studioAutoSave.flush();
  }

  const preview = generatePlanPreviewSvgDataUrl(doc, getCatalogItem);
  const res = await projectRepository.createProject(doc, preview);
  const editor = useEditorStore.getState();
  if (!res.ok) {
    editor.pushToast('Could not create project', 'error', res.error);
    return false;
  }

  useSceneStore.getState().loadSceneDocument(res.data.scene, true);
  studioAutoSave.markClean(res.data.updatedAt);
  editor.clearMeasurements();
  editor.setMultiTabConflict(null);
  editor.setActiveScreen('editor');
  return true;
}

export async function fetchDashboardProjects(): Promise<{
  projects: ProjectSummary[];
  corruptedCount: number;
  error?: string;
}> {
  const res = await projectRepository.listProjects(computeCostSummary);
  if (!res.ok) {
    return { projects: [], corruptedCount: 0, error: res.error };
  }
  // Ensure every summary has a fallback SVG floorplan if no WebGL thumbnail was captured yet
  const hydrated = await Promise.all(
    res.data.projects.map(async (summary) => {
      if (summary.thumbnailDataUrl) return summary;
      const full = await projectRepository.getProject(summary.id);
      if (!full.ok) return summary;
      return {
        ...summary,
        thumbnailDataUrl: generatePlanPreviewSvgDataUrl(full.data.scene, getCatalogItem),
      };
    }),
  );
  return { projects: hydrated, corruptedCount: res.data.corruptedCount };
}
