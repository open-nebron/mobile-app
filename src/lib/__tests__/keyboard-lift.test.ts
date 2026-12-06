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

  it('always lifts by full keyboard height inside modal dialogs', () => {
    expect(
      computeKeyboardLift({
        keyboardHeight: 310,
        baseHeight: 800,
        currentHeight: 500,
        bottomInset: 24,
        forceModalLift: true,
      }),
    ).toBe(310);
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

  it('returns keyboardHeight minus bottomInset when OS did not resize the screen', () => {
    expect(
      computeKeyboardLift({
        keyboardHeight: 320,
        baseHeight: 800,
        currentHeight: 800,
        bottomInset: 24,
      }),
    ).toBe(296);
  });

  it('never returns a negative lift when bottomInset exceeds keyboardHeight', () => {
    expect(
      computeKeyboardLift({
        keyboardHeight: 16,
        baseHeight: 800,
        currentHeight: 800,
        bottomInset: 34,
      }),
    ).toBe(0);
  });
});
