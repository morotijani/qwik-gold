// src/components/SplashOverlay.tsx
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts } from '../theme';
import { api } from '../lib/api';

const BRAND_LOGO = require('../../assets/images/brand-logo.png');

interface SplashOverlayProps {
  ready: boolean;
  companyName?: string;
  companyTagline?: string;
  companyLogo?: string;
  onFinish: () => void;
}

export function SplashOverlay({
  ready,
  companyName,
  companyTagline,
  companyLogo,
  onFinish,
}: SplashOverlayProps) {
  const insets = useSafeAreaInsets();
  const [minElapsed, setMinElapsed] = useState(false);
  const [remoteLogoError, setRemoteLogoError] = useState(false);
  const finishedRef = useRef(false);

  // Animations
  const containerOpacity = useRef(new Animated.Value(1)).current;
  const containerScale = useRef(new Animated.Value(1)).current;
  const logoScale = useRef(new Animated.Value(0.86)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const textTranslateY = useRef(new Animated.Value(14)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const haloScale = useRef(new Animated.Value(0.92)).current;
  const shimmerX = useRef(new Animated.Value(-80)).current;

  const isCustomLogo =
    Boolean(companyLogo) &&
    companyLogo !== 'assets/img/logo.png' &&
    companyLogo !== 'assets/img/icon-512x512.png';
  const remoteLogoUri = isCustomLogo ? api.resolveAssetUrl(companyLogo) : null;

  useEffect(() => {
    // Entrance animation
    Animated.parallel([
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 7,
        tension: 55,
        useNativeDriver: true,
      }),
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(140),
        Animated.parallel([
          Animated.timing(textOpacity, {
            toValue: 1,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(textTranslateY, {
            toValue: 0,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]).start();

    // Subtle ambient halo breathing loop
    const haloLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(haloScale, {
          toValue: 1.07,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(haloScale, {
          toValue: 0.94,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    haloLoop.start();

    // Sleek gold shimmer bar loop
    const shimmerLoop = Animated.loop(
      Animated.timing(shimmerX, {
        toValue: 150,
        duration: 1050,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );
    shimmerLoop.start();

    const timer = setTimeout(() => setMinElapsed(true), 1150);

    return () => {
      clearTimeout(timer);
      haloLoop.stop();
      shimmerLoop.stop();
    };
  }, [haloScale, logoOpacity, logoScale, shimmerX, textOpacity, textTranslateY]);

  useEffect(() => {
    if (!ready || !minElapsed || finishedRef.current) return;
    finishedRef.current = true;

    Animated.parallel([
      Animated.timing(containerOpacity, {
        toValue: 0,
        duration: 360,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(containerScale, {
        toValue: 1.04,
        duration: 360,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      onFinish();
    });
  }, [ready, minElapsed, containerOpacity, containerScale, onFinish]);

  const title = (companyName || 'Qwik Gold').trim();
  const tagline = (companyTagline || 'Enterprise Precious Metals Ledger').trim();
  const isCustomCompany = title.toLowerCase() !== 'qwik gold';

  return (
    <Animated.View
      pointerEvents="auto"
      style={[
        styles.overlay,
        {
          opacity: containerOpacity,
          transform: [{ scale: containerScale }],
        },
      ]}
    >
      {/* Subtle decorative ambient circles */}
      <View style={styles.bgGlowTop} pointerEvents="none" />
      <View style={styles.bgGlowBottom} pointerEvents="none" />

      <View style={styles.center}>
        <View style={styles.emblemWrap}>
          <Animated.View style={[styles.haloOuter, { transform: [{ scale: haloScale }] }]} />
          <Animated.View
            style={[
              styles.emblemTile,
              {
                opacity: logoOpacity,
                transform: [{ scale: logoScale }],
              },
            ]}
          >
            {remoteLogoUri && !remoteLogoError ? (
              <Image
                source={{ uri: remoteLogoUri }}
                style={styles.logoImage}
                resizeMode="contain"
                onError={() => setRemoteLogoError(true)}
              />
            ) : (
              <Image source={BRAND_LOGO} style={styles.logoImage} resizeMode="contain" />
            )}
          </Animated.View>
        </View>

        <Animated.View
          style={[
            styles.textBlock,
            {
              opacity: textOpacity,
              transform: [{ translateY: textTranslateY }],
            },
          ]}
        >
          <Text style={styles.brandName} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.brandTagline} numberOfLines={2}>
            {tagline}
          </Text>
        </Animated.View>

        <View style={styles.progressTrack}>
          <Animated.View
            style={[
              styles.progressBar,
              {
                transform: [{ translateX: shimmerX }],
              },
            ]}
          />
        </View>
      </View>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom + 20, 32) }]}>
        <View style={styles.footerDot} />
        <Text style={styles.footerText}>
          {isCustomCompany ? 'Powered by Mukhlisfarhan Farhan Trading' : 'Gold Valuation & Vault Ledger'}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    backgroundColor: Colors.bgDark,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  bgGlowTop: {
    position: 'absolute',
    top: -120,
    right: -90,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: 'rgba(217, 119, 6, 0.08)',
  },
  bgGlowBottom: {
    position: 'absolute',
    bottom: -140,
    left: -100,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emblemWrap: {
    width: 152,
    height: 152,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  haloOuter: {
    position: 'absolute',
    width: 148,
    height: 148,
    borderRadius: 44,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.22)',
    backgroundColor: 'rgba(245, 158, 11, 0.06)',
  },
  emblemTile: {
    width: 112,
    height: 112,
    borderRadius: 30,
    backgroundColor: Colors.white,
    borderWidth: 2,
    borderColor: 'rgba(217, 119, 6, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 22,
    elevation: 8,
  },
  logoImage: {
    width: 82,
    height: 82,
  },
  textBlock: {
    alignItems: 'center',
    maxWidth: 300,
  },
  brandName: {
    fontFamily: Fonts.displayBold,
    fontSize: 28,
    color: Colors.white,
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  brandTagline: {
    fontFamily: Fonts.regular,
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.62)',
    marginTop: 7,
    textAlign: 'center',
    lineHeight: 20,
  },
  progressTrack: {
    width: 136,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    overflow: 'hidden',
    marginTop: 32,
  },
  progressBar: {
    width: 64,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#F59E0B',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  footerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F59E0B',
  },
  footerText: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: 'rgba(255, 255, 255, 0.48)',
    letterSpacing: 0.3,
  },
});
