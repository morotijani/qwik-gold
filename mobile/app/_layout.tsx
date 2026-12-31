// app/_layout.tsx
import React, { useCallback, useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import {
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
} from '@expo-google-fonts/outfit';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { AppProvider, useApp } from '../src/context/AppContext';
import { ToastBanner } from '../src/components/UI';
import { OfflineBanner } from '../src/components/OfflineBanner';
import { BiometricLockOverlay } from '../src/components/BiometricLockOverlay';
import { SPLASH_BG_BLUE, SplashOverlay } from '../src/components/SplashOverlay';
import { Colors, Fonts } from '../src/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const {
    isReady,
    hasSeenOnboarding,
    user,
    purchasePrefill,
    toast,
    isOffline,
    isSyncing,
    pendingCount,
    failedCount,
    isAppLocked,
  } = useApp();
  const segments = useSegments();
  const router = useRouter();
  const [showSplash, setShowSplash] = useState(true);

  const [fontsLoaded, fontError] = useFonts({
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  const fontsReady = fontsLoaded || Boolean(fontError);
  const appReady = isReady && fontsReady;

  useEffect(() => {
    if (fontsReady) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsReady]);

  useEffect(() => {
    if (!appReady) return;
    const currentRoot = segments[0];
    const inPublicRoute = currentRoot === 'onboarding' || currentRoot === 'welcome' || currentRoot === 'login';
    const inGuestOnlyRoute = currentRoot === 'welcome' || currentRoot === 'login';

    if (!user && !inPublicRoute) {
      router.replace(hasSeenOnboarding ? '/welcome' : '/onboarding');
    } else if (user && inGuestOnlyRoute) {
      if (purchasePrefill && purchasePrefill.grams.trim().length > 0) {
        router.replace('/(tabs)/purchases');
      } else if (user.role === 'salesperson') {
        router.replace('/(tabs)/calculator');
      } else {
        router.replace('/(tabs)');
      }
    }
  }, [appReady, hasSeenOnboarding, user, segments, router, purchasePrefill]);

  const handleSplashFinish = useCallback(() => {
    setShowSplash(false);
  }, []);

  if (!fontsReady) {
    return <View style={{ flex: 1, backgroundColor: SPLASH_BG_BLUE }} />;
  }

  const showBiometricLock = !showSplash && appReady && Boolean(user) && isAppLocked;
  const bannerActive =
    !showSplash &&
    !showBiometricLock &&
    appReady &&
    Boolean(user) &&
    segments[0] !== 'sync' &&
    (isOffline || isSyncing || pendingCount > 0 || failedCount > 0);
  const isLightStatusBar = showSplash || (!showBiometricLock && (segments[0] === 'onboarding' || bannerActive));

  return (
    <View style={{ flex: 1, backgroundColor: showSplash ? SPLASH_BG_BLUE : Colors.bgMain }}>
      <StatusBar style={isLightStatusBar ? 'light' : 'dark'} />
      {!showSplash && appReady ? <OfflineBanner /> : null}
      {appReady ? (
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: Colors.bgPanel },
            headerTintColor: Colors.textMain,
            headerTitleStyle: {
              fontFamily: Fonts.displaySemi,
              fontSize: 18,
              color: Colors.textMain,
            },
            headerBackTitle: 'Back',
            headerShadowVisible: false,
            contentStyle: { backgroundColor: Colors.bgMain },
          }}
        >
          <Stack.Screen name="onboarding" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="customer/[id]" options={{ title: 'Customer Profile' }} />
          <Stack.Screen name="loan/[id]" options={{ title: 'Loan Details' }} />
          <Stack.Screen name="keepers" options={{ title: 'Keepers Vault' }} />
          <Stack.Screen name="loans" options={{ title: 'Loans' }} />
          <Stack.Screen name="ledger" options={{ title: 'Vault & Market Sales' }} />
          <Stack.Screen name="transactions" options={{ title: 'Cash Ledger' }} />
          <Stack.Screen name="expenses" options={{ title: 'Expenditures' }} />
          <Stack.Screen name="users" options={{ title: 'Team & Admins' }} />
          <Stack.Screen name="audit" options={{ title: 'Audit Trail' }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
          <Stack.Screen name="sync" options={{ title: 'Offline & Sync' }} />
          <Stack.Screen name="profile" options={{ title: 'My Profile' }} />
          <Stack.Screen name="help" options={{ title: 'Help & Formulas' }} />
        </Stack>
      ) : (
        <View style={{ flex: 1, backgroundColor: SPLASH_BG_BLUE }} />
      )}

      {showBiometricLock && <BiometricLockOverlay />}

      {showSplash && <SplashOverlay ready={appReady} onFinish={handleSplashFinish} />}

      <ToastBanner toast={toast} />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <RootNavigator />
      </AppProvider>
    </SafeAreaProvider>
  );
}
