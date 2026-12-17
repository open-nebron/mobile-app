import { describe, expect, it } from 'vitest';
import { computeKeyboardLift } from '@/lib/keyboard-lift';

describe('computeKeyboardLift', () => {
  it('returns 0 when keyboard is hidden or zero height', () => {
    expect(
      computeKeyboardLift({
        keyboardHeight: 0,
        baseHeight: 800,
        currentHeight: 800,
        bottomInset: 24,
      }),
    ).toBe(0);
  });

  it('lifts inside modal dialogs when OS did not resize the modal', () => {
    expect(
      computeKeyboardLift({
        keyboardHeight: 310,
        baseHeight: 800,
        currentHeight: 800,
        bottomInset: 24,
        forceModalLift: true,
      }),
    ).toBe(310);
  });

  it('does not double-lift modal dialogs if the dialog window already shrank', () => {
    expect(
      computeKeyboardLift({
        keyboardHeight: 310,
        baseHeight: 800,
        currentHeight: 500,
        bottomInset: 24,
        forceModalLift: true,
      }),
    ).toBe(0);
  });

  it('returns 0 in screen mode when OS adjustResize already shrank the container', () => {
    expect(
      computeKeyboardLift({
        keyboardHeight: 320,
        baseHeight: 800,
        currentHeight: 500,
        bottomInset: 24,
      }),
    ).toBe(0);
  });

  it('lifts by full keyboardHeight on Android edge-to-edge when bottom safe area is already applied', () => {
    expect(
      computeKeyboardLift({
        keyboardHeight: 352,
        baseHeight: 905,
        currentHeight: 905,
        bottomInset: 20,
        hasBottomSafeArea: true,
        platform: 'android',
      }),
    ).toBe(352);
  });

  it('adds bottomInset on Android edge-to-edge when bottom safe area is not applied', () => {
    expect(
      computeKeyboardLift({
        keyboardHeight: 352,
        baseHeight: 925,
        currentHeight: 925,
        bottomInset: 48,
        hasBottomSafeArea: false,
        platform: 'android',
      }),
    ).toBe(400);
  });

  it('returns keyboardHeight minus bottomInset on iOS when bottom safe area is already applied', () => {
    expect(
      computeKeyboardLift({
        keyboardHeight: 320,
        baseHeight: 800,
        currentHeight: 800,
        bottomInset: 24,
        hasBottomSafeArea: true,
        platform: 'ios',
      }),
    ).toBe(296);
  });

  it('never returns a negative lift when bottomInset exceeds keyboardHeight on iOS', () => {
    expect(
      computeKeyboardLift({
        keyboardHeight: 16,
        baseHeight: 800,
        currentHeight: 800,
        bottomInset: 34,
        hasBottomSafeArea: true,
        platform: 'ios',
      }),
    ).toBe(0);
  });
});
