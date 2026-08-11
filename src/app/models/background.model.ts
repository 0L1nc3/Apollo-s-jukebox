export interface BackgroundConfig {
  /** Whether the background image overlay is active. */
  enabled: boolean;
  /** Full-screen background image stored as a compressed JPEG data URL. */
  image?: string;
  /** Image strength 0-1 (default 1 = fully visible). */
  opacity: number;
}

export const DEFAULT_BACKGROUND_CONFIG: BackgroundConfig = {
  enabled: false,
  opacity: 1,
};

export function clampBackgroundOpacity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_BACKGROUND_CONFIG.opacity;
  }
  return Math.min(1, Math.max(0, value));
}

export function isBackgroundImage(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('data:image/');
}

export function normalizeBackgroundConfig(value: unknown): BackgroundConfig {
  if (!value || typeof value !== 'object') return { ...DEFAULT_BACKGROUND_CONFIG };
  const raw = value as Record<string, unknown>;
  const image = isBackgroundImage(raw['image']) ? raw['image'] : undefined;
  return {
    enabled: raw['enabled'] === true && image !== undefined,
    ...(image ? { image } : {}),
    opacity: clampBackgroundOpacity(raw['opacity']),
  };
}