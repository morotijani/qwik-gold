// app/(tabs)/_layout.tsx
import React from 'react';
import { Tabs } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../../src/context/AppContext';
import { Colors } from '../../src/theme';

export default function TabsLayout() {
  const { isSalesperson, settings } = useApp();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarStyle: {
          backgroundColor: Colors.bgPanel,
          borderTopColor: Colors.border,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
        headerStyle: {
          backgroundColor: Colors.bgPanel,
        },
        headerTintColor: Colors.textMain,
        headerTitleStyle: {
          fontWeight: '800',
          fontSize: 18,
        },
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          headerTitle: settings.company_name || 'Qwik Gold',
          href: isSalesperson ? null : '/(tabs)',
          tabBarIcon: ({ color, size }) => <MaterialIcons name="dashboard" size={size} color={String(color)} />,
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
          tabBarIcon: ({ color, size }) => <MaterialIcons name="add-shopping-cart" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="customers"
        options={{
          title: 'Customers',
          headerTitle: 'Customers & Keepers',
          tabBarIcon: ({ color, size }) => <MaterialIcons name="group" size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'Menu',
          headerTitle: 'Workspace Menu',
          tabBarIcon: ({ color, size }) => <MaterialIcons name="apps" size={size} color={String(color)} />,
        }}
      />
    </Tabs>
  );
}
