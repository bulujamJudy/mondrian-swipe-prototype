export const DEFAULT_STROKE_WIDTH = 11;
export const MIN_STROKE_WIDTH = 4;
export const MAX_STROKE_WIDTH = 32;

export function normalizeStrokeWidth(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return DEFAULT_STROKE_WIDTH;

  return Math.min(MAX_STROKE_WIDTH, Math.max(MIN_STROKE_WIDTH, parsed));
}

export function formatStrokeWidth(value) {
  return `${normalizeStrokeWidth(value)}px`;
}
