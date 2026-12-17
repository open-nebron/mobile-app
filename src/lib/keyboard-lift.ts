/**
 * Pure helper deciding whether the host window already shrank (Android adjustResize)
 * or whether we need to apply explicit bottom lift equal to keyboard height.
 *
 * On Android, React Native's ReactRootView computes `endCoordinates.height` as
 * `imeInsets.bottom - barInsets.bottom`. When a screen already reserves `bottomInset`
 * via SafeAreaView (`hasBottomSafeArea: true`), lifting by `keyboardHeight` aligns
 * flush with the IME top; subtracting `bottomInset` again clips the composer behind
 * the keyboard on Android 15/16 edge-to-edge devices.
 */
export function computeKeyboardLift(params: {
  keyboardHeight: number;
  baseHeight: number | null;
  currentHeight: number;
  bottomInset: number;
  hasBottomSafeArea?: boolean;
  platform?: string;
  forceModalLift?: boolean;
}): number {
  const {
    keyboardHeight,
    baseHeight,
    currentHeight,
    bottomInset,
    hasBottomSafeArea = true,
    platform = 'android',
    forceModalLift,
  } = params;
  if (keyboardHeight <= 0) return 0;
  if (baseHeight !== null && currentHeight > 0) {
    const osShrank = baseHeight - currentHeight;
    if (osShrank >= keyboardHeight * 0.45) {
      return 0;
    }
  }
  if (forceModalLift) {
    return Math.max(0, keyboardHeight);
  }
  if (platform === 'android') {
    return hasBottomSafeArea
      ? Math.max(0, keyboardHeight)
      : Math.max(0, keyboardHeight + Math.max(0, bottomInset));
  }
  return hasBottomSafeArea
    ? Math.max(0, keyboardHeight - bottomInset)
    : Math.max(0, keyboardHeight);
}
