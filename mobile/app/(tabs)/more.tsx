// app/(tabs)/more.tsx
import React from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../../src/context/AppContext';
import { roleDisplay } from '../../src/lib/format';
import { AppButton, Badge, Card } from '../../src/components/UI';
import { Colors, Fonts } from '../../src/theme';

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
      color: Colors.goldBright,
      bg: Colors.goldSoft,
      route: '/keepers',
    },
    {
      label: 'Expenditures',
      subtitle: 'Daily expenses & void refunds',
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
          label: 'Loans',
          subtitle: 'Active loans, repayments & collateral',
          icon: 'account-balance-wallet',
          color: Colors.purple,
          bg: Colors.purpleSoft,
          route: '/loans',
        },
        {
          label: 'Vault & Market Sales',
          subtitle: 'Physical vault, hold queue & conversions',
          icon: 'diamond',
          color: Colors.primary,
          bg: Colors.primarySoft,
          route: '/ledger',
        },
        {
          label: 'Cash Ledger',
          subtitle: 'Complete transaction history',
          icon: 'sync-alt',
          color: Colors.success,
          bg: Colors.successSoft,
          route: '/transactions',
        },
      ];

  const adminItems: MenuItem[] = isAdmin
    ? [
        {
          label: 'Team & Admins',
          subtitle: 'Manage staff & salesperson accounts',
          icon: 'admin-panel-settings',
          color: Colors.goldBright,
          bg: Colors.goldSoft,
          route: '/users',
        },
        {
          label: 'Audit Trail',
          subtitle: 'Immutable log of system activity',
          icon: 'shield',
          color: Colors.bgDark,
          bg: Colors.bgSubtle,
          route: '/audit',
        },
      ]
    : [];

  const preferences: MenuItem[] = [
    ...(isAdmin
      ? [
          {
            label: 'System Settings',
            subtitle: 'Branding, logo, formula & server URL',
            icon: 'tune' as const,
            color: Colors.primary,
            bg: Colors.primarySoft,
            route: '/settings',
          },
        ]
      : []),
    {
      label: 'Help & Formulas',
      subtitle: 'Mayrocy vs NWDGC formulas & guide',
      icon: 'help-outline',
      color: Colors.info,
      bg: Colors.infoSoft,
      route: '/help',
    },
  ];

  const renderSection = (title: string, items: MenuItem[]) => {
    if (items.length === 0) return null;
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Card style={{ paddingVertical: 4, paddingHorizontal: 16 }}>
          {items.map((item, idx) => (
            <TouchableOpacity
              key={item.route}
              activeOpacity={0.74}
              onPress={() => router.push(item.route as any)}
              style={[styles.menuRow, idx < items.length - 1 && styles.menuDivider]}
            >
              <View style={[styles.iconBox, { backgroundColor: item.bg }]}>
                <MaterialIcons name={item.icon} size={20} color={item.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Text style={styles.menuSub}>{item.subtitle}</Text>
              </View>
              <MaterialIcons name="chevron-right" size={20} color={Colors.textLight} />
            </TouchableOpacity>
          ))}
        </Card>
      </View>
    );
  };

  const confirmLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Profile & Role Header Card */}
      <TouchableOpacity activeOpacity={0.8} onPress={() => router.push('/profile')}>
        <Card style={styles.userCard}>
          <View style={styles.userAvatar}>
            <Text style={styles.userInitial}>{(user?.name || 'U').charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName} numberOfLines={1}>
              {user?.name || 'User'}
            </Text>
            <View style={{ marginTop: 5 }}>
              <Badge label={roleMeta.label} icon={roleMeta.icon} color={roleMeta.color} bg={roleMeta.bg} />
            </View>
          </View>
          <MaterialIcons name="chevron-right" size={22} color={Colors.textLight} />
        </Card>
      </TouchableOpacity>

      {renderSection('Operations', operations)}
      {renderSection('Finance & Vault', finance)}
      {renderSection('Administration', adminItems)}
      {renderSection('Preferences', preferences)}

      <AppButton
        title="Sign Out"
        icon="logout"
        variant="outline"
        onPress={confirmLogout}
        style={{ marginTop: 6 }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 40, gap: 20 },
  userCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18 },
  userAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.bgDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userInitial: { fontFamily: Fonts.displayBold, fontSize: 19, color: Colors.white },
  userName: { fontFamily: Fonts.displaySemi, fontSize: 17, color: Colors.textMain },
  section: { gap: 8 },
  sectionTitle: {
    fontFamily: Fonts.semi,
    fontSize: 12.5,
    color: Colors.textMuted,
    marginLeft: 4,
  },
  menuRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 14 },
  menuDivider: { borderBottomWidth: 1, borderBottomColor: Colors.divider },
  iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  menuLabel: { fontFamily: Fonts.semi, fontSize: 15, color: Colors.textMain },
  menuSub: { fontFamily: Fonts.regular, fontSize: 12.5, color: Colors.textMuted, marginTop: 2 },
});
