/**
 * Pure helper deciding whether the host window already shrank (Android adjustResize)
 * or whether we need to apply explicit bottom lift equal to keyboard height.
 */
export function computeKeyboardLift(params: {
  keyboardHeight: number;
  baseHeight: number | null;
  currentHeight: number;
  bottomInset: number;
  forceModalLift?: boolean;
}): number {
  const { keyboardHeight, baseHeight, currentHeight, bottomInset, forceModalLift } = params;
  if (keyboardHeight <= 0) return 0;
  if (forceModalLift) {
    return Math.max(0, keyboardHeight);
  }
  if (baseHeight !== null && currentHeight > 0) {
    const osShrank = baseHeight - currentHeight;
    if (osShrank >= keyboardHeight * 0.45) {
      return 0;
    }
  }
  return Math.max(0, keyboardHeight - bottomInset);
}
