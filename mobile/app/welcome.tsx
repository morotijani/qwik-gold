// app/welcome.tsx
import React, { useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { PurchasePrefill, useApp } from '../src/context/AppContext';
import { api } from '../src/lib/api';
import { GoldCalculatorView } from '../src/components/GoldCalculatorView';
import { Colors, Fonts, Radii, Shadows } from '../src/theme';

const BRAND_LOGO = require('../assets/images/brand-logo.png');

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
      {/* Branded Top Header with Quick Sign In Button */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.logoTile}>
            {remoteLogoUri && !logoError ? (
              <Image
                source={{ uri: remoteLogoUri }}
                style={styles.logoImg}
                resizeMode="contain"
                onError={() => setLogoError(true)}
              />
            ) : (
              <Image source={BRAND_LOGO} style={styles.logoImg} resizeMode="contain" />
            )}
          </View>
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
          activeOpacity={0.82}
          onPress={() => handleOpenLogin()}
          style={styles.loginBtn}
        >
          <MaterialIcons name="login" size={16} color={Colors.white} />
          <Text style={styles.loginBtnText}>Sign In</Text>
        </TouchableOpacity>
      </View>

      {/* Live Refined Gold & Gold Balls Calculator */}
      <GoldCalculatorView
        primaryLabel="Sign In to Record Purchase"
        primaryIcon="login"
        primaryVariant="dark"
        onPrimaryAction={handleOpenLogin}
        footer={
          <View style={styles.footerWrap}>
            <Text style={styles.guestHint}>
              Sign in as Staff, Sales, or Admin to save purchases, manage customers, loans, and vault stock.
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
    paddingBottom: 12,
    gap: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
  },
  logoTile: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.card,
  },
  logoImg: {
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.bgDark,
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    ...Shadows.card,
  },
  loginBtnText: {
    fontFamily: Fonts.semi,
    fontSize: 13.5,
    color: Colors.white,
  },
  footerWrap: {
    alignItems: 'center',
    gap: 10,
  },
  guestHint: {
    fontFamily: Fonts.regular,
    fontSize: 12.5,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 10,
  },
  tourLink: {
    fontFamily: Fonts.semi,
    fontSize: 13,
    color: Colors.primary,
  },
});
