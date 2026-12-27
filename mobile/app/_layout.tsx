// app/_layout.tsx
import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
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
import { LoadingView, ToastBanner } from '../src/components/UI';
import { Colors, Fonts } from '../src/theme';

function RootNavigator() {
  const { isReady, user, toast } = useApp();
  const segments = useSegments();
  const router = useRouter();

  const [fontsLoaded] = useFonts({
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  useEffect(() => {
    if (!isReady || !fontsLoaded) return;
    const inLogin = segments[0] === 'login';

    if (!user && !inLogin) {
      router.replace('/login');
    } else if (user && inLogin) {
      if (user.role === 'salesperson') {
        router.replace('/(tabs)/calculator');
      } else {
        router.replace('/(tabs)');
      }
    }
  }, [isReady, fontsLoaded, user, segments, router]);

  if (!isReady || !fontsLoaded) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.bgMain }}>
        <LoadingView label="Loading Qwik Gold..." />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bgMain }}>
      <StatusBar style="dark" />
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
        <Stack.Screen name="profile" options={{ title: 'My Profile' }} />
        <Stack.Screen name="help" options={{ title: 'Help & Formulas' }} />
      </Stack>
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
