/** How to shrink a w x h photo so its longer side is at most maxSide; null when it is already small enough. */
export function resizePlan(width: number, height: number, maxSide: number): { width: number } | { height: number } | null {
  if (!(width > 0) || !(height > 0) || Math.max(width, height) <= maxSide) return null;
  return width >= height ? { width: maxSide } : { height: maxSide };
}
