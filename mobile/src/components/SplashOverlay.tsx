// src/components/SplashOverlay.tsx
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fonts } from '../theme';

export const SPLASH_BG_BLUE = '#003087';
const WHITE_EMBLEM = require('../../assets/images/splash-emblem-white.png');

interface SplashOverlayProps {
  ready: boolean;
  onFinish: () => void;
}

export function SplashOverlay({ ready, onFinish }: SplashOverlayProps) {
  const insets = useSafeAreaInsets();
  const [minElapsed, setMinElapsed] = useState(false);
  const finishedRef = useRef(false);

  const containerOpacity = useRef(new Animated.Value(1)).current;
  const logoScale = useRef(new Animated.Value(0.88)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const footerOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 8,
        tension: 50,
        useNativeDriver: true,
      }),
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(180),
        Animated.timing(footerOpacity, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    const timer = setTimeout(() => setMinElapsed(true), 1250);
    return () => clearTimeout(timer);
  }, [footerOpacity, logoOpacity, logoScale]);

  useEffect(() => {
    if (!ready || !minElapsed || finishedRef.current) return;
    finishedRef.current = true;

    Animated.timing(containerOpacity, {
      toValue: 0,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      onFinish();
    });
  }, [ready, minElapsed, containerOpacity, onFinish]);

  return (
    <Animated.View
      pointerEvents="auto"
      style={[
        styles.overlay,
        {
          opacity: containerOpacity,
        },
      ]}
    >
      {/* Centered minimalist emblem — exact PayPal splash composition */}
      <View style={styles.center}>
        <Animated.View
          style={{
            opacity: logoOpacity,
            transform: [{ scale: logoScale }],
          }}
        >
          <Image source={WHITE_EMBLEM} style={styles.emblem} resizeMode="contain" />
        </Animated.View>
      </View>

      {/* Subtle footer attribution */}
      <Animated.View
        style={[
          styles.footer,
          {
            opacity: footerOpacity,
            paddingBottom: Math.max(insets.bottom + 24, 38),
          },
        ]}
      >
        <Text style={styles.poweredByLabel}>Powered by</Text>
        <Text style={styles.poweredByBrand}>Mukhlisfarhan Farhan Trading</Text>
      </Animated.View>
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
    backgroundColor: SPLASH_BG_BLUE,
    justifyContent: 'space-between',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblem: {
    width: 118,
    height: 118,
  },
  footer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 2,
  },
  poweredByLabel: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.66)',
    letterSpacing: 0.4,
  },
  poweredByBrand: {
    fontFamily: Fonts.displaySemi,
    fontSize: 14.5,
    color: 'rgba(255, 255, 255, 0.94)',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
});
