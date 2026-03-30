// Shared helpers for effect parameter safety.

export function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function clampInt(value, min, max) {
  return Math.round(clamp(value, min, max));
}
