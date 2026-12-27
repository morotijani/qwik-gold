// app/_layout.tsx
import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../src/context/AppContext';
import { LoadingView, ToastBanner } from '../src/components/UI';
import { Colors } from '../src/theme';

function RootNavigator() {
  const { isReady, user, toast } = useApp();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isReady) return;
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
  }, [isReady, user, segments, router]);

  if (!isReady) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.bgMain }}>
        <LoadingView label="Starting Qwik Gold..." />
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
          headerTitleStyle: { fontWeight: '800', fontSize: 17 },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: Colors.bgMain },
        }}
      >
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="customer/[id]" options={{ title: 'Customer Profile' }} />
        <Stack.Screen name="loan/[id]" options={{ title: 'Loan Details' }} />
        <Stack.Screen name="keepers" options={{ title: 'Keepers Vault' }} />
        <Stack.Screen name="loans" options={{ title: 'Loans Management' }} />
        <Stack.Screen name="ledger" options={{ title: 'Capital Ledger & Vault' }} />
        <Stack.Screen name="transactions" options={{ title: 'Transactions History' }} />
        <Stack.Screen name="expenses" options={{ title: 'Expenditures' }} />
        <Stack.Screen name="users" options={{ title: 'System Admins & Staff' }} />
        <Stack.Screen name="audit" options={{ title: 'Global Audit Trail' }} />
        <Stack.Screen name="settings" options={{ title: 'System Settings' }} />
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
