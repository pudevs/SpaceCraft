import type { QualityPreset, ResolvedQualityTier } from '@/types/scene';

export interface QualityTierConfig {
  tier: ResolvedQualityTier;
  label: string;
  maxDpr: number;
  shadows: boolean;
  shadowMapSize: number;
  textureSize: number;
  ambientIntensity: number;
}

export const QUALITY_TIER_CONFIGS: Record<ResolvedQualityTier, QualityTierConfig> = {
  low: {
    tier: 'low',
    label: 'Low',
    maxDpr: 1,
    shadows: false,
    shadowMapSize: 512,
    textureSize: 256,
    ambientIntensity: 0.9,
  },
  medium: {
    tier: 'medium',
    label: 'Medium',
    maxDpr: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    textureSize: 512,
    ambientIntensity: 0.72,
  },
  high: {
    tier: 'high',
    label: 'High',
    maxDpr: 2,
    shadows: true,
    shadowMapSize: 2048,
    textureSize: 512,
    ambientIntensity: 0.65,
  },
};

export function resolveQualityConfig(
  preset: QualityPreset,
  autoTier: ResolvedQualityTier,
): QualityTierConfig {
  const tier = preset === 'auto' ? autoTier : preset;
  return QUALITY_TIER_CONFIGS[tier];
}

/**
 * Pure adaptive quality decision based on measured rolling active frame time (ms).
 * Uses hysteresis bands so Auto mode never oscillates rapidly.
 */
export function evaluateAutoQualityTier(
  currentTier: ResolvedQualityTier,
  averageFrameTimeMs: number,
  sampleCount: number,
): ResolvedQualityTier {
  if (sampleCount < 20 || !Number.isFinite(averageFrameTimeMs) || averageFrameTimeMs <= 0) {
    return currentTier;
  }

  // Consistently below ~35 FPS (> 28.5 ms/frame) -> step down
  if (averageFrameTimeMs > 28.5) {
    if (currentTier === 'high') return 'medium';
    if (currentTier === 'medium') return 'low';
    return 'low';
  }

  // Consistently smooth > ~80 FPS headroom (< 12.5 ms/frame) -> step up
  if (averageFrameTimeMs < 12.5) {
    if (currentTier === 'low') return 'medium';
    if (currentTier === 'medium') return 'high';
    return 'high';
  }

  return currentTier;
}
