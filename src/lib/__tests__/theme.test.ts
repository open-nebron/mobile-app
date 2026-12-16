import { describe, expect, it } from 'vitest';
import { getTheme, GUTTER, PALETTES, RADII, SHARED_COLORS } from '../theme';

describe('global theme tokens', () => {
  it('returns dark palette when scheme is dark', () => {
    const theme = getTheme('dark');
    expect(theme.isDark).toBe(true);
    expect(theme.palette).toBe(PALETTES.dark);
    expect(theme.palette.surface).toBe('#111113');
    expect(theme.palette.secondary).toBe('#F97316');
  });

  it('returns light palette when scheme is light or null', () => {
    const light = getTheme('light');
    const fallback = getTheme(null);
    expect(light.isDark).toBe(false);
    expect(light.palette).toBe(PALETTES.light);
    expect(light.palette.surface).toBe('#F8FAFC');
    expect(light.palette.primary).toBe('#059669');
    expect(fallback.palette).toBe(PALETTES.light);
  });

  it('exposes shared semantic colors, gutters, and radii', () => {
    expect(SHARED_COLORS.storyUnviewed).toBe('#10B981');
    expect(SHARED_COLORS.storyViewed).toBe('#52525B');
    expect(SHARED_COLORS.likeActive).toBe('#F43F5E');
    expect(SHARED_COLORS.infoBlue).toBe('#2563EB');
    expect(GUTTER.lg).toBe(16);
    expect(RADII.full).toBe(9999);
  });
});
