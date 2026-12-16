import { useColorScheme } from 'react-native';

export const SHARED_COLORS = {
  storyUnviewed: '#10B981',
  storyViewed: '#52525B',
  likeActive: '#F43F5E',
  infoBlue: '#2563EB',
  onInfoBlue: '#FFFFFF',
  success: '#10B981',
  warning: '#F59E0B',
  online: '#22C55E',
} as const;

export interface ThemePalette {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  background: string;
  onBackground: string;
  surface: string;
  surfaceDim: string;
  surfaceBright: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
  onSurface: string;
  surfaceVariant: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
  inverseSurface: string;
  inverseOnSurface: string;
  inversePrimary: string;
  tabBarFloatingBg: string;
  tabBarBorder: string;
  headerGlassBg: string;
}

export const PALETTES: Record<'light' | 'dark', ThemePalette> = {
  light: {
    primary: '#059669',
    onPrimary: '#FFFFFF',
    primaryContainer: '#D1FAE5',
    onPrimaryContainer: '#064E3B',
    secondary: '#D97706',
    onSecondary: '#2A2A2A',
    secondaryContainer: '#FEF3C7',
    onSecondaryContainer: '#78350F',
    tertiary: '#E11D48',
    onTertiary: '#FFFFFF',
    tertiaryContainer: '#FFE4E6',
    onTertiaryContainer: '#881337',
    error: '#DC2626',
    onError: '#FFFFFF',
    errorContainer: '#FEE2E2',
    onErrorContainer: '#7F1D1D',
    background: '#F8FAFC',
    onBackground: '#0F172A',
    surface: '#F8FAFC',
    surfaceDim: '#E2E8F0',
    surfaceBright: '#FFFFFF',
    surfaceContainerLowest: '#FFFFFF',
    surfaceContainerLow: '#F1F5F9',
    surfaceContainer: '#E2E8F0',
    surfaceContainerHigh: '#CBD5E1',
    surfaceContainerHighest: '#94A3B8',
    onSurface: '#0F172A',
    surfaceVariant: '#D1FAE5',
    onSurfaceVariant: '#475569',
    outline: '#64748B',
    outlineVariant: '#CBD5E1',
    inverseSurface: '#0F172A',
    inverseOnSurface: '#F8FAFC',
    inversePrimary: '#34D399',
    tabBarFloatingBg: 'rgba(255, 255, 255, 0.90)',
    tabBarBorder: 'rgba(203, 213, 225, 0.85)',
    headerGlassBg: 'rgba(248, 250, 252, 0.90)',
  },
  dark: {
    primary: '#FAFAFA',
    onPrimary: '#111113',
    primaryContainer: '#27272A',
    onPrimaryContainer: '#FAFAFA',
    secondary: '#F97316',
    onSecondary: '#111113',
    secondaryContainer: '#7C2D12',
    onSecondaryContainer: '#FFEDD5',
    tertiary: '#FB7185',
    onTertiary: '#4C0519',
    tertiaryContainer: '#881337',
    onTertiaryContainer: '#FFE4E6',
    error: '#FCA5A5',
    onError: '#450A0A',
    errorContainer: '#7F1D1D',
    onErrorContainer: '#FEE2E2',
    background: '#111113',
    onBackground: '#FAFAFA',
    surface: '#111113',
    surfaceDim: '#09090B',
    surfaceBright: '#27272C',
    surfaceContainerLowest: '#0C0C0E',
    surfaceContainerLow: '#18181B',
    surfaceContainer: '#1F1F23',
    surfaceContainerHigh: '#27272C',
    surfaceContainerHighest: '#303036',
    onSurface: '#FAFAFA',
    surfaceVariant: '#27272A',
    onSurfaceVariant: '#A1A1AA',
    outline: '#71717A',
    outlineVariant: '#2E2E34',
    inverseSurface: '#FAFAFA',
    inverseOnSurface: '#111113',
    inversePrimary: '#18181B',
    tabBarFloatingBg: 'rgba(39, 39, 44, 0.90)',
    tabBarBorder: 'rgba(46, 46, 52, 0.90)',
    headerGlassBg: 'rgba(17, 17, 19, 0.90)',
  },
};

export const GUTTER = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  section: 32,
  pageMargin: 16,
} as const;

export const RADII = {
  sm: 6,
  default: 12,
  md: 14,
  lg: 20,
  xl: 28,
  full: 9999,
} as const;

export type AppTheme = {
  isDark: boolean;
  palette: ThemePalette;
  shared: typeof SHARED_COLORS;
  gutter: typeof GUTTER;
  radii: typeof RADII;
};

export function getTheme(scheme: 'light' | 'dark' | null | undefined): AppTheme {
  const isDark = scheme === 'dark';
  return {
    isDark,
    palette: isDark ? PALETTES.dark : PALETTES.light,
    shared: SHARED_COLORS,
    gutter: GUTTER,
    radii: RADII,
  };
}

export function useAppTheme(): AppTheme {
  const scheme = useColorScheme();
  return getTheme(scheme);
}
