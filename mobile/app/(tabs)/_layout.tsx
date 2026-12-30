// app/(tabs)/_layout.tsx
import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../src/context/AppContext';
import { Colors, Fonts } from '../../src/theme';

export default function TabsLayout() {
  const { user, hasSeenOnboarding, isSalesperson, settings } = useApp();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 10);

  if (!user) {
    return <Redirect href={hasSeenOnboarding ? '/welcome' : '/onboarding'} />;
  }

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textLight,
        tabBarStyle: {
          backgroundColor: Colors.white,
          borderTopColor: Colors.borderLight,
          borderTopWidth: 1,
          height: 58 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontFamily: Fonts.semi,
          fontSize: 11,
          marginTop: 2,
        },
        headerStyle: {
          backgroundColor: Colors.bgMain,
        },
        headerTintColor: Colors.textMain,
        headerTitleStyle: {
          fontFamily: Fonts.displayBold,
          fontSize: 20,
          color: Colors.textMain,
        },
        headerTitleAlign: 'left',
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          headerTitle: settings.company_name || 'Qwik Gold',
          href: isSalesperson ? null : '/(tabs)',
          tabBarIcon: ({ color, size }) => <MaterialIcons name="grid-view" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="calculator"
        options={{
          title: 'Calculator',
          headerTitle: 'Gold Calculator',
          tabBarIcon: ({ color, size }) => <MaterialIcons name="calculate" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="purchases"
        options={{
          title: 'Purchases',
          headerTitle: 'Walk-In Purchases',
          tabBarIcon: ({ color, size }) => <MaterialIcons name="shopping-bag" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="customers"
        options={{
          title: 'Customers',
          headerTitle: 'Customers',
          tabBarIcon: ({ color, size }) => <MaterialIcons name="people-outline" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'Menu',
          headerTitle: 'Menu',
          tabBarIcon: ({ color, size }) => <MaterialIcons name="menu" size={size} color={String(color)} />,
        }}
      />
    </Tabs>
  );
}
