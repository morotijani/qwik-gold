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
  // Surfaces — PayPal soft alabaster canvas + pure white cards
  bgMain: '#F5F7FA',
  bgPanel: '#FFFFFF',
  bgSubtle: '#EFF2F5',
  bgDark: '#0D0D0D',
  bgDarkElevated: '#1F242D',

  // Hairlines & Borders
  border: '#DCE2EA',
  borderLight: 'rgba(13, 13, 13, 0.055)',
  divider: '#EEF1F5',

  // PayPal Brand Cobalt & Action Blue
  cobalt: '#003087',
  primary: '#0070E0',
  primaryDark: '#003087',
  primarySoft: '#EAF4FF',

  // Warm Luxury Gold (used tastefully for gold assays & vault accents)
  gold: '#9A6700',
  goldBright: '#C88A16',
  goldSoft: '#FDF7E7',
  goldCardBg: '#FBF7EE',
  goldBorder: '#F2DFA8',

  // Calm Semantic Tints
  success: '#008A5E',
  successSoft: '#E8F7F1',
  danger: '#D92D20',
  dangerSoft: '#FEF3F2',
  warning: '#C88A16',
  warningSoft: '#FDF7E7',
  info: '#0070E0',
  infoSoft: '#EAF4FF',
  purple: '#6941C6',
  purpleSoft: '#F4F3FF',

  // Crisp High-Readability Typography
  textMain: '#0D0D0D',
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
  textLight: '#9CA3AF',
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
  sm: 12,
  md: 16,
  lg: 22,
  xl: 26,
  pill: 9999,
};

export const Shadows = {
  card: {
    shadowColor: '#0A192F',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 1,
  },
  elevated: {
    shadowColor: '#0A192F',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.07,
    shadowRadius: 22,
    elevation: 3,
  },
  floating: {
    shadowColor: '#003087',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 4,
  },
};

export const Type: Record<string, TextStyle> = {
  heroNumber: {
    fontFamily: Fonts.displayBold,
    fontSize: 36,
    letterSpacing: -1.1,
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
  },
  h1: {
    fontFamily: Fonts.displayBold,
    fontSize: 26,
    letterSpacing: -0.6,
    color: Colors.textMain,
  },
  h2: {
    fontFamily: Fonts.displaySemi,
    fontSize: 19,
    letterSpacing: -0.3,
    color: Colors.textMain,
  },
  h3: {
    fontFamily: Fonts.semi,
    fontSize: 15.5,
    color: Colors.textMain,
  },
  body: {
    fontFamily: Fonts.regular,
    fontSize: 14.5,
    lineHeight: 22,
    color: Colors.textSecondary,
  },
  caption: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: Colors.textMuted,
  },
  label: {
    fontFamily: Fonts.semi,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  amount: {
    fontFamily: Fonts.displaySemi,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
};
