// app/(tabs)/more.tsx
import React from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../../src/context/AppContext';
import { roleDisplay } from '../../src/lib/format';
import { AppButton, Badge, Card } from '../../src/components/UI';
import { Colors, Radii } from '../../src/theme';

interface MenuItem {
  label: string;
  subtitle: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  color: string;
  bg: string;
  route: string;
}

export default function MoreScreen() {
  const { user, isAdmin, isSalesperson, logout } = useApp();
  const router = useRouter();
  const roleMeta = roleDisplay(user?.role);

  const operations: MenuItem[] = [
    {
      label: 'Keepers Vault',
      subtitle: 'Safe-keep deposits, liquidations & smelting',
      icon: 'inventory-2',
      color: Colors.gold,
      bg: Colors.warningSoft,
      route: '/keepers',
    },
    {
      label: 'Expenditures',
      subtitle: 'Log daily operational expenses & refunds',
      icon: 'receipt-long',
      color: Colors.danger,
      bg: Colors.dangerSoft,
      route: '/expenses',
    },
  ];

  const finance: MenuItem[] = isSalesperson
    ? []
    : [
        {
          label: 'Loans Management',
          subtitle: 'Active & settled loans, repayments & offsets',
          icon: 'account-balance-wallet',
          color: '#7C3AED',
          bg: '#EDE9FE',
          route: '/loans',
        },
        {
          label: 'Capital Ledger & Vault',
          subtitle: 'Physical vault, hold queue & market sales',
          icon: 'menu-book',
          color: Colors.primary,
          bg: Colors.primarySoft,
          route: '/ledger',
        },
        {
          label: 'Transactions History',
          subtitle: 'Full cash ledger history & filters',
          icon: 'sync-alt',
          color: Colors.success,
          bg: Colors.successSoft,
          route: '/transactions',
        },
      ];

  const preferences: MenuItem[] = [
    {
      label: 'My Profile',
      subtitle: 'Update name, username & password',
      icon: 'manage-accounts',
      color: Colors.primary,
      bg: Colors.primarySoft,
      route: '/profile',
    },
    ...(isAdmin
      ? [
          {
            label: 'System Settings',
            subtitle: 'Company branding, logo, formula & server URL',
            icon: 'settings' as const,
            color: Colors.gold,
            bg: Colors.warningSoft,
            route: '/settings',
          },
        ]
      : []),
    {
      label: 'Help & Formulas',
      subtitle: 'User guide, Mayrocy vs NWDGC formulas',
      icon: 'help',
      color: '#0284C7',
      bg: '#E0F2FE',
      route: '/help',
    },
  ];

  const adminItems: MenuItem[] = isAdmin
    ? [
        {
          label: 'System Admins & Staff',
          subtitle: 'Create accounts & manage access',
          icon: 'admin-panel-settings',
          color: '#D97706',
          bg: '#FEF3C7',
          route: '/users',
        },
        {
          label: 'Global Audit Trail',
          subtitle: 'Immutable log of all user actions',
          icon: 'shield',
          color: '#0F172A',
          bg: '#E2E8F0',
          route: '/audit',
        },
      ]
    : [];

  const renderSection = (title: string, items: MenuItem[]) => {
    if (items.length === 0) return null;
    return (
      <View style={{ marginBottom: 18 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {items.map((item, idx) => (
            <TouchableOpacity
              key={item.route}
              activeOpacity={0.75}
              onPress={() => router.push(item.route as any)}
              style={[styles.menuRow, idx < items.length - 1 && styles.menuDivider]}
            >
              <View style={[styles.iconBox, { backgroundColor: item.bg }]}>
                <MaterialIcons name={item.icon} size={21} color={item.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Text style={styles.menuSub}>{item.subtitle}</Text>
              </View>
              <MaterialIcons name="chevron-right" size={22} color={Colors.textLight} />
            </TouchableOpacity>
          ))}
        </Card>
      </View>
    );
  };

  const confirmLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of Qwik Gold?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {renderSection('Operations', operations)}
      {renderSection('Finance & Vault', finance)}
      {renderSection('Administration', adminItems)}
      {renderSection('Preferences', preferences)}

      {/* Bottom User Role Card (mirrors web sidebar footer) */}
      <TouchableOpacity activeOpacity={0.8} onPress={() => router.push('/profile')}>
        <Card style={styles.userCard}>
          <View style={styles.userAvatar}>
            <Text style={styles.userInitial}>{(user?.name || 'U').charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName} numberOfLines={1}>
              {user?.name || 'User'}
            </Text>
            <View style={{ marginTop: 4 }}>
              <Badge label={roleMeta.label} icon={roleMeta.icon} color={roleMeta.color} bg={roleMeta.bg} />
            </View>
          </View>
          <MaterialIcons name="chevron-right" size={22} color={Colors.textMuted} />
        </Card>
      </TouchableOpacity>

      <AppButton
        title="Sign Out"
        icon="logout"
        variant="danger"
        onPress={confirmLogout}
        style={{ marginTop: 14 }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  content: { padding: 16, paddingBottom: 40 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 8,
    marginLeft: 4,
  },
  menuRow: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  menuDivider: { borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  menuLabel: { fontSize: 15, fontWeight: '700', color: Colors.textMain },
  menuSub: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  userCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  userAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userInitial: { fontSize: 18, fontWeight: '800', color: Colors.white },
  userName: { fontSize: 15.5, fontWeight: '800', color: Colors.textMain },
});
