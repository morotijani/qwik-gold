// src/theme.ts
import { Platform, TextStyle } from 'react-native';

export const Fonts = {
  // Display / headings & big financial figures
  displayMedium: 'Outfit_500Medium',
  displaySemi: 'Outfit_600SemiBold',
  displayBold: 'Outfit_700Bold',

  // Clean UI body & labels
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semi: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',

  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) as string,
};

export const Colors = {
  // Surfaces
  bgMain: '#F6F7F9',
  bgPanel: '#FFFFFF',
  bgSubtle: '#F1F3F7',
  bgDark: '#0F172A',
  bgDarkElevated: '#1E293B',

  // Hairlines & Borders
  border: '#E5E7EB',
  borderLight: 'rgba(15, 23, 42, 0.06)',
  divider: '#F1F5F9',

  // Brand Accents
  primary: '#2563EB',
  primaryDark: '#1D4ED8',
  primarySoft: '#EFF6FF',

  gold: '#B45309',
  goldBright: '#D97706',
  goldSoft: '#FFFBEB',
  goldCardBg: '#FEFCE8',
  goldBorder: '#FDE68A',

  // Semantic
  success: '#059669',
  successSoft: '#ECFDF5',
  danger: '#E11D48',
  dangerSoft: '#FFF1F2',
  warning: '#D97706',
  warningSoft: '#FFFBEB',
  info: '#0284C7',
  infoSoft: '#F0F9FF',
  purple: '#7C3AED',
  purpleSoft: '#F5F3FF',

  // Typography
  textMain: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  textLight: '#94A3B8',
  white: '#FFFFFF',
};

export const Spacing = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
};

export const Radii = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 9999,
};

export const Shadows = {
  card: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.035,
    shadowRadius: 10,
    elevation: 1,
  },
  elevated: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },
  floating: {
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 14,
    elevation: 5,
  },
};

export const Type: Record<string, TextStyle> = {
  heroNumber: {
    fontFamily: Fonts.displayBold,
    fontSize: 32,
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  h1: {
    fontFamily: Fonts.displayBold,
    fontSize: 24,
    letterSpacing: -0.5,
    color: Colors.textMain,
  },
  h2: {
    fontFamily: Fonts.displaySemi,
    fontSize: 18,
    letterSpacing: -0.3,
    color: Colors.textMain,
  },
  h3: {
    fontFamily: Fonts.semi,
    fontSize: 15,
    color: Colors.textMain,
  },
  body: {
    fontFamily: Fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: Colors.textSecondary,
  },
  caption: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: Colors.textMuted,
  },
  label: {
    fontFamily: Fonts.semi,
    fontSize: 12.5,
    color: Colors.textSecondary,
  },
  amount: {
    fontFamily: Fonts.displaySemi,
    fontSize: 15.5,
    fontVariant: ['tabular-nums'],
  },
};
