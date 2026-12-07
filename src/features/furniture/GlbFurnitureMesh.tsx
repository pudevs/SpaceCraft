import { memo, useEffect, useMemo, useState } from 'react';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import type {
  Dimensions3D,
  ProceduralFurnitureKind,
  ValidationSeverity,
} from '@/types/scene';
import { computeGlbNormalizationTransform } from '@/engine/geometry/glbNormalization';
import { ProceduralFurnitureMesh } from '@/features/furniture/ProceduralFurnitureMesh';
import { useEditorStore } from '@/stores/useEditorStore';
import {
  acquireGlbAsset,
  instantiateSharedGlbClone,
  releaseGlbAsset,
  type CachedGlbEntry,
} from '@/features/furniture/glbLoaderCache';

interface GlbFurnitureMeshProps {
  modelUrl: string;
  fallbackKind: ProceduralFurnitureKind;
  dimensions: Dimensions3D;
  allowResize: boolean;
  color: string;
  accentColor: string;
  shadows: boolean;
  validationState?: ValidationSeverity;
}

/**
 * Lazy-loads, normalizes, and renders a cached `.glb` furniture model:
 * - Shows an exact-metric placeholder box + progress badge while downloading.
 * - Normalizes origin/floor Y=0 and uniform commercial scale so models never distort.
 * - Reuses GPU BufferGeometries, Textures, and Materials via reference-counted cache.
 * - Falls back cleanly to `ProceduralFurnitureMesh` if the GLB asset fails to load.
 */
export const GlbFurnitureMesh = memo(function GlbFurnitureMesh({
  modelUrl,
  fallbackKind,
  dimensions,
  allowResize,
  color,
  accentColor,
  shadows,
  validationState = 'valid',
}: GlbFurnitureMeshProps) {
  const { gl, invalidate } = useThree();
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [entry, setEntry] = useState<CachedGlbEntry | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);

  useEffect(() => {
    let active = true;
    let acquired = false;

    acquireGlbAsset(modelUrl, {
      renderer: gl,
      onProgress: (pct) => {
        if (active) {
          setProgress(pct);
        }
      },
    })
      .then((res) => {
        if (!active) {
          releaseGlbAsset(modelUrl);
          return;
        }
        acquired = true;
        setEntry(res);
        setLoadedUrl(modelUrl);
        useEditorStore.getState().recordAssetTiming(res.loadMs, res.decodeMs);
        invalidate();
      })
      .catch(() => {
        if (!active) return;
        setFailedUrl(modelUrl);
        invalidate();
      });

    return () => {
      active = false;
      if (acquired) {
        releaseGlbAsset(modelUrl);
      }
    };
  }, [modelUrl, gl, invalidate]);

  const isFailed = failedUrl === modelUrl;
  const activeEntry = loadedUrl === modelUrl ? entry : null;

  const normalization = useMemo(() => {
    if (!activeEntry) return null;
    return computeGlbNormalizationTransform(activeEntry.rawBounds, dimensions, {
      allowNonUniformFit: allowResize,
    });
  }, [activeEntry, dimensions, allowResize]);

  const clonedObject = useMemo(() => {
    if (!activeEntry) return null;
    return instantiateSharedGlbClone(activeEntry, {
      primaryColor: color,
      shadows,
      validationState,
    });
  }, [activeEntry, color, shadows, validationState]);

  if (isFailed) {
    return (
      <group>
        <ProceduralFurnitureMesh
          kind={fallbackKind}
          dimensions={dimensions}
          color={color}
          accentColor={accentColor}
          shadows={shadows}
          validationState={validationState}
        />
        <Html position={[0, dimensions.height + 0.08, 0]} center zIndexRange={[8, 0]}>
          <span className="pointer-events-none select-none whitespace-nowrap rounded-full border border-amber-300/80 bg-amber-50/92 px-2 py-0.5 text-[9px] font-semibold text-amber-800 shadow-xs dark:border-amber-800 dark:bg-amber-950/85 dark:text-amber-200">
            Fallback 3D
          </span>
        </Html>
      </group>
    );
  }

  if (!activeEntry || !normalization || !clonedObject) {
    // Exact-dimension metric placeholder while GLB downloads lazily
    return (
      <group>
        <mesh position={[0, dimensions.height / 2, 0]}>
          <boxGeometry args={[dimensions.width, dimensions.height, dimensions.depth]} />
          <meshStandardMaterial
            color={color}
            transparent
            opacity={0.32}
            roughness={0.85}
          />
        </mesh>
        <Html position={[0, dimensions.height * 0.55, 0]} center zIndexRange={[8, 0]}>
          <span className="pointer-events-none select-none whitespace-nowrap rounded-full border border-neutral-200/90 bg-white/92 px-2 py-0.5 font-mono text-[9px] font-semibold text-neutral-600 shadow-xs dark:border-neutral-700 dark:bg-neutral-900/90 dark:text-neutral-300">
            3D {progress}%
          </span>
        </Html>
      </group>
    );
  }

  return (
    <group position={normalization.offset} scale={normalization.scale}>
      <primitive object={clonedObject} />
    </group>
  );
});
