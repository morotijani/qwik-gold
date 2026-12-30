// app/onboarding.tsx
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useApp } from '../src/context/AppContext';
import { Colors, Fonts, Radii } from '../src/theme';

const { width: SCREEN_W } = Dimensions.get('window');
const SLIDE_DURATION_MS = 4800;

interface SlideConfig {
  key: string;
  image: any;
  layout: 'brand-center' | 'top-left' | 'bottom-left';
  title: string;
  subtitle?: string;
  scrimTop?: number;
  scrimBottom?: number;
}

const SLIDES: SlideConfig[] = [
  {
    key: 'brand',
    image: require('../assets/images/onboarding-1.jpg'),
    layout: 'brand-center',
    title: 'Qwik Gold',
    subtitle: 'Powered by Mukhlisfarhan Farhan Trading',
    scrimTop: 0.14,
    scrimBottom: 0.34,
  },
  {
    key: 'assay',
    image: require('../assets/images/onboarding-2.jpg'),
    layout: 'top-left',
    title: 'Weigh, assay,\nand price\nsmarter.',
    subtitle: 'Instant Mayrocy & NWDGC valuation for refined gold and gold balls.',
    scrimTop: 0.32,
    scrimBottom: 0.42,
  },
  {
    key: 'vault',
    image: require('../assets/images/onboarding-3.jpg'),
    layout: 'bottom-left',
    title: 'Track vaults,\nloans, and\nevery cedi.',
    subtitle: 'Built for gold buyers, keepers, and trading desks.',
    scrimTop: 0.18,
    scrimBottom: 0.5,
  },
];

export default function OnboardingScreen() {
  const { user, settings, completeOnboarding } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [index, setIndex] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;
  const textFade = useRef(new Animated.Value(0)).current;
  const textSlide = useRef(new Animated.Value(16)).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  const slide = SLIDES[index];
  const displayBrand = (settings.company_name || 'Qwik Gold').trim();

  const finishTo = useCallback(
    async (target: '/welcome' | '/login') => {
      animRef.current?.stop();
      await completeOnboarding();
      if (user) {
        if (router.canGoBack()) router.back();
        else router.replace(user.role === 'salesperson' ? '/(tabs)/calculator' : '/(tabs)');
        return;
      }
      if (target === '/login') {
        router.replace('/welcome');
        setTimeout(() => router.push('/login'), 30);
      } else {
        router.replace('/welcome');
      }
    },
    [completeOnboarding, router, user]
  );

  // Story bar auto-advance & text entrance
  useEffect(() => {
    progress.setValue(0);
    textFade.setValue(0);
    textSlide.setValue(16);

    Animated.parallel([
      Animated.timing(textFade, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(textSlide, {
        toValue: 0,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    const barAnim = Animated.timing(progress, {
      toValue: 1,
      duration: SLIDE_DURATION_MS,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animRef.current = barAnim;

    barAnim.start(({ finished }) => {
      if (!finished) return;
      if (index < SLIDES.length - 1) {
        setIndex((i) => i + 1);
      }
    });

    return () => {
      barAnim.stop();
    };
  }, [index, progress, textFade, textSlide]);

  const handleTapStory = (evt: { nativeEvent: { locationX: number } }) => {
    const x = evt.nativeEvent.locationX;
    if (x < SCREEN_W * 0.32) {
      if (index > 0) {
        setIndex((i) => i - 1);
      } else {
        progress.setValue(0);
      }
    } else {
      if (index < SLIDES.length - 1) {
        setIndex((i) => i + 1);
      } else {
        finishTo('/welcome');
      }
    }
  };

  return (
    <View style={styles.root}>
      <ImageBackground source={slide.image} style={styles.bg} resizeMode="cover">
        {/* Top subtle scrim for story bars & upper typography contrast */}
        <View
          pointerEvents="none"
          style={[
            styles.topScrim,
            { backgroundColor: `rgba(10, 16, 30, ${slide.scrimTop ?? 0.22})` },
          ]}
        />
        {/* Bottom subtle scrim for lower typography & dual buttons */}
        <View
          pointerEvents="none"
          style={[
            styles.bottomScrim,
            { backgroundColor: `rgba(10, 16, 30, ${slide.scrimBottom ?? 0.42})` },
          ]}
        />

        {/* Full-screen story tap surface (left = prev, right = next) */}
        <Pressable style={StyleSheet.absoluteFill} onPress={handleTapStory} />

        {/* Top Chrome: Story Progress Bars + White Skip Pill */}
        <View style={[styles.topChrome, { paddingTop: Math.max(insets.top + 12, 24) }]}>
          <View style={styles.barsRow}>
            {SLIDES.map((s, i) => {
              const barWidth =
                i < index
                  ? '100%'
                  : i > index
                  ? '0%'
                  : progress.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0%', '100%'],
                    });
              return (
                <View key={s.key} style={styles.barTrack}>
                  <Animated.View style={[styles.barFill, { width: barWidth }]} />
                </View>
              );
            })}
          </View>

          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => finishTo('/welcome')}
            style={styles.skipPill}
            hitSlop={8}
          >
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        </View>

        {/* Editorial Headline Layer */}
        <View
          pointerEvents="none"
          style={[
            styles.contentArea,
            slide.layout === 'brand-center' && styles.contentBrandCenter,
            slide.layout === 'top-left' && styles.contentTopLeft,
            slide.layout === 'bottom-left' && styles.contentBottomLeft,
          ]}
        >
          <Animated.View
            style={{
              opacity: textFade,
              transform: [{ translateY: textSlide }],
              alignItems: slide.layout === 'brand-center' ? 'center' : 'flex-start',
            }}
          >
            {slide.layout === 'brand-center' ? (
              <>
                <Text style={styles.heroWordmark} numberOfLines={2} adjustsFontSizeToFit>
                  {displayBrand.length <= 14 ? displayBrand : 'Qwik Gold'}
                </Text>
                {slide.subtitle ? <Text style={styles.heroSub}>{slide.subtitle}</Text> : null}
              </>
            ) : (
              <>
                <Text style={styles.editorialHeadline}>{slide.title}</Text>
                {slide.subtitle ? <Text style={styles.editorialSub}>{slide.subtitle}</Text> : null}
              </>
            )}
          </Animated.View>
        </View>

        {/* Signature Dual Pill Buttons (Exact PayPal Reference Layout) */}
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom + 20, 32) }]}>
          <TouchableOpacity
            activeOpacity={0.84}
            onPress={() => finishTo('/login')}
            style={styles.loginPill}
          >
            <Text style={styles.loginPillText}>Log In</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.84}
            onPress={() => finishTo('/welcome')}
            style={styles.calcPill}
          >
            <Text style={styles.calcPillText}>Calculator</Text>
          </TouchableOpacity>
        </View>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0A101E',
  },
  bg: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '45%',
  },
  bottomScrim: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '48%',
  },
  topChrome: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 14,
    zIndex: 10,
  },
  barsRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  barTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.38)',
    overflow: 'hidden',
  },
  barFill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.white,
  },
  skipPill: {
    backgroundColor: Colors.white,
    paddingHorizontal: 15,
    paddingVertical: 7,
    borderRadius: Radii.pill,
  },
  skipText: {
    fontFamily: Fonts.bold,
    fontSize: 13,
    color: '#0A0A0A',
  },
  contentArea: {
    flex: 1,
    paddingHorizontal: 26,
    zIndex: 5,
  },
  contentBrandCenter: {
    justifyContent: 'flex-start',
    paddingTop: '24%',
    alignItems: 'center',
  },
  contentTopLeft: {
    justifyContent: 'flex-start',
    paddingTop: 28,
  },
  contentBottomLeft: {
    justifyContent: 'flex-end',
    paddingBottom: 34,
  },
  heroWordmark: {
    fontFamily: Fonts.displayBold,
    fontSize: 60,
    color: Colors.white,
    letterSpacing: -2,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.24)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 16,
  },
  heroSub: {
    fontFamily: Fonts.medium,
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.9)',
    marginTop: 8,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  editorialHeadline: {
    fontFamily: Fonts.displayBold,
    fontSize: 44,
    lineHeight: 49,
    color: Colors.white,
    letterSpacing: -1.2,
    textShadowColor: 'rgba(0, 0, 0, 0.28)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 14,
  },
  editorialSub: {
    fontFamily: Fonts.medium,
    fontSize: 15,
    lineHeight: 22,
    color: 'rgba(255, 255, 255, 0.88)',
    marginTop: 14,
    maxWidth: 300,
    textShadowColor: 'rgba(0, 0, 0, 0.28)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  bottomBar: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 22,
    zIndex: 10,
  },
  loginPill: {
    flex: 1,
    height: 54,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(240, 240, 242, 0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginPillText: {
    fontFamily: Fonts.bold,
    fontSize: 16,
    color: '#0A0A0A',
  },
  calcPill: {
    flex: 1,
    height: 54,
    borderRadius: Radii.pill,
    backgroundColor: '#0A0A0A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calcPillText: {
    fontFamily: Fonts.bold,
    fontSize: 16,
    color: Colors.white,
  },
});
