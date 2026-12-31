// src/components/BiometricLockOverlay.tsx
import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { AppButton } from './UI';
import { Colors, Fonts, Shadows } from '../theme';

const WHITE_EMBLEM = require('../../assets/images/splash-emblem-white.png');

export function BiometricLockOverlay() {
  const { user, settings, biometricLabel, unlockApp, logout } = useApp();
  const insets = useSafeAreaInsets();
  const [authenticating, setAuthenticating] = useState(false);
  const autoPromptedRef = useRef(false);

  const handleUnlock = async () => {
    if (authenticating) return;
    setAuthenticating(true);
    try {
      await unlockApp();
    } finally {
      setAuthenticating(false);
    }
  };

  useEffect(() => {
    if (autoPromptedRef.current) return;
    autoPromptedRef.current = true;
    const t = setTimeout(() => {
      handleUnlock();
    }, 180);
    return () => clearTimeout(t);
  }, []);

  const iconName: keyof typeof MaterialIcons.glyphMap =
    biometricLabel.toLowerCase().includes('face') ? 'face' : 'fingerprint';

  return (
    <View
      style={[
        styles.overlay,
        {
          paddingTop: Math.max(insets.top + 28, 48),
          paddingBottom: Math.max(insets.bottom + 24, 36),
        },
      ]}
    >
      <View style={styles.center}>
        <View style={styles.cobaltEmblem}>
          <Image source={WHITE_EMBLEM} style={styles.emblemImg} resizeMode="contain" />
        </View>

        <Text style={styles.company}>{settings.company_name || 'Qwik Gold'}</Text>
        <Text style={styles.title}>App Locked</Text>
        <Text style={styles.subtitle}>
          Verify with {biometricLabel} to continue as {user?.name || 'Staff'}.
        </Text>

        <View style={styles.btnWrap}>
          <AppButton
            title={`Unlock with ${biometricLabel}`}
            icon={iconName}
            variant="primary"
            loading={authenticating}
            onPress={handleUnlock}
          />
        </View>
      </View>

      <TouchableOpacity activeOpacity={0.75} onPress={() => logout()} style={styles.logoutLink} hitSlop={10}>
        <Text style={styles.logoutText}>Sign in with a different account</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9990,
    backgroundColor: Colors.white,
    justifyContent: 'space-between',
    paddingHorizontal: 28,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cobaltEmblem: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: Colors.cobalt,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
    ...Shadows.floating,
  },
  emblemImg: {
    width: 46,
    height: 46,
  },
  company: {
    fontFamily: Fonts.semi,
    fontSize: 13.5,
    color: Colors.textMuted,
    marginBottom: 6,
  },
  title: {
    fontFamily: Fonts.displayBold,
    fontSize: 28,
    color: Colors.textMain,
    letterSpacing: -0.6,
  },
  subtitle: {
    fontFamily: Fonts.regular,
    fontSize: 14.5,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 21,
    maxWidth: 280,
  },
  btnWrap: {
    width: '100%',
    marginTop: 30,
  },
  logoutLink: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  logoutText: {
    fontFamily: Fonts.semi,
    fontSize: 14,
    color: Colors.primary,
  },
});
