// app/welcome.tsx
import React, { useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { PurchasePrefill, useApp } from '../src/context/AppContext';
import { api } from '../src/lib/api';
import { GoldCalculatorView } from '../src/components/GoldCalculatorView';
import { Colors, Fonts, Radii, Shadows } from '../src/theme';

const WHITE_EMBLEM = require('../assets/images/splash-emblem-white.png');

export default function PublicCalculatorEntryScreen() {
  const { settings, setPurchasePrefill } = useApp();
  const router = useRouter();
  const [logoError, setLogoError] = useState(false);

  const isCustomLogo =
    Boolean(settings.company_logo) &&
    settings.company_logo !== 'assets/img/logo.png' &&
    settings.company_logo !== 'assets/img/icon-512x512.png';
  const remoteLogoUri = isCustomLogo ? api.resolveAssetUrl(settings.company_logo) : null;

  const handleOpenLogin = (prefill?: PurchasePrefill) => {
    if (prefill && prefill.grams.trim().length > 0) {
      setPurchasePrefill(prefill);
    } else {
      setPurchasePrefill(null);
    }
    router.push('/login');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* Clean PayPal-style Top Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          {remoteLogoUri && !logoError ? (
            <View style={styles.customLogoTile}>
              <Image
                source={{ uri: remoteLogoUri }}
                style={styles.customLogoImg}
                resizeMode="contain"
                onError={() => setLogoError(true)}
              />
            </View>
          ) : (
            <View style={styles.cobaltTile}>
              <Image source={WHITE_EMBLEM} style={styles.emblemImg} resizeMode="contain" />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.companyName} numberOfLines={1}>
              {settings.company_name || 'Qwik Gold'}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              Gold Calculator
            </Text>
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => handleOpenLogin()}
          style={styles.loginBtn}
        >
          <Text style={styles.loginBtnText}>Log In</Text>
        </TouchableOpacity>
      </View>

      {/* Live Refined Gold & Gold Balls Calculator */}
      <GoldCalculatorView
        primaryLabel="Log In to Record Purchase"
        primaryIcon="arrow-forward"
        primaryVariant="primary"
        onPrimaryAction={handleOpenLogin}
        footer={
          <View style={styles.footerWrap}>
            <Text style={styles.guestHint}>
              Log in as Staff, Sales, or Admin to record purchases, manage customers, loans, and vault balances.
            </Text>
            <TouchableOpacity onPress={() => router.push('/onboarding')} hitSlop={8}>
              <Text style={styles.tourLink}>View App Tour</Text>
            </TouchableOpacity>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bgMain,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  cobaltTile: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: Colors.cobalt,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.card,
  },
  emblemImg: {
    width: 26,
    height: 26,
  },
  customLogoTile: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.card,
  },
  customLogoImg: {
    width: 30,
    height: 30,
  },
  companyName: {
    fontFamily: Fonts.displayBold,
    fontSize: 18,
    color: Colors.textMain,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: Colors.textMuted,
    marginTop: 1,
  },
  loginBtn: {
    backgroundColor: Colors.bgDark,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: Radii.pill,
  },
  loginBtnText: {
    fontFamily: Fonts.bold,
    fontSize: 14,
    color: Colors.white,
  },
  footerWrap: {
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  guestHint: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 19,
    paddingHorizontal: 10,
  },
  tourLink: {
    fontFamily: Fonts.bold,
    fontSize: 13.5,
    color: Colors.primary,
  },
});
