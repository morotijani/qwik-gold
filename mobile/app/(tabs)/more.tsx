// app/(tabs)/more.tsx
import React from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../../src/context/AppContext';
import { roleDisplay } from '../../src/lib/format';
import { AppButton, Badge, Card } from '../../src/components/UI';
import { Colors, Fonts, Radii } from '../../src/theme';

interface MenuItem {
  label: string;
  subtitle: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  color: string;
  bg: string;
  route: string;
}

export default function MoreScreen() {
  const {
    user,
    isAdmin,
    isSalesperson,
    isOffline,
    pendingCount,
    failedCount,
    biometricEnabled,
    biometricLabel,
    logout,
  } = useApp();
  const router = useRouter();
  const roleMeta = roleDisplay(user?.role);
  const totalQueued = pendingCount + failedCount;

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
          color: Colors.cobalt,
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
          color: Colors.textMain,
          bg: Colors.bgSubtle,
          route: '/audit',
        },
      ]
    : [];

  const preferences: MenuItem[] = [
    {
      label: 'Offline & Sync Center',
      subtitle:
        totalQueued > 0
          ? `${totalQueued} offline ${totalQueued === 1 ? 'record' : 'records'} waiting to sync`
          : isOffline
          ? 'Offline mode · Tap to check sync status'
          : 'Preload data for offline field work & auto-sync',
      icon: isOffline ? 'cloud-off' : 'cloud-sync',
      color: totalQueued > 0 || isOffline ? Colors.goldBright : Colors.success,
      bg: totalQueued > 0 || isOffline ? Colors.goldSoft : Colors.successSoft,
      route: '/sync',
    },
    {
      label: biometricLabel,
      subtitle: biometricEnabled ? 'Enabled · Locks on app open & resume' : 'Off · Enable Face ID or Fingerprint lock',
      icon: biometricLabel.toLowerCase().includes('face') ? 'face' : 'fingerprint',
      color: biometricEnabled ? Colors.cobalt : Colors.textMuted,
      bg: biometricEnabled ? Colors.primarySoft : Colors.bgSubtle,
      route: '/profile',
    },
    ...(isAdmin
      ? [
          {
            label: 'System Settings',
            subtitle: 'Branding, logo, formula & server URL',
            icon: 'tune' as const,
            color: Colors.cobalt,
            bg: Colors.primarySoft,
            route: '/settings',
          },
        ]
      : []),
    {
      label: 'Help & Formulas',
      subtitle: 'Mayrocy vs NWDGC formulas & guide',
      icon: 'help-outline',
      color: Colors.primary,
      bg: Colors.infoSoft,
      route: '/help',
    },
    {
      label: 'App Tour',
      subtitle: 'Replay welcome & onboarding slides',
      icon: 'auto-awesome',
      color: Colors.goldBright,
      bg: Colors.goldSoft,
      route: '/onboarding',
    },
  ];

  const renderSection = (title: string, items: MenuItem[]) => {
    if (items.length === 0) return null;
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Card style={styles.groupCard}>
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
    if (totalQueued > 0) {
      Alert.alert(
        'Unsynced Offline Records',
        `You have ${totalQueued} offline ${
          totalQueued === 1 ? 'record' : 'records'
        } that ${totalQueued === 1 ? 'has' : 'have'} not uploaded to the online server yet. Please sync first so nothing is delayed.`,
        [
          { text: 'Open Sync Center', onPress: () => router.push('/sync') },
          { text: 'Cancel', style: 'cancel' },
          { text: 'Log Out Anyway', style: 'destructive', onPress: () => logout() },
        ]
      );
      return;
    }

    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* PayPal-Style Profile Card */}
      <TouchableOpacity activeOpacity={0.8} onPress={() => router.push('/profile')}>
        <Card style={styles.userCard}>
          <View style={styles.userAvatar}>
            <Text style={styles.userInitial}>{(user?.name || 'U').charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName} numberOfLines={1}>
              {user?.name || 'User'}
            </Text>
            <View style={{ marginTop: 6 }}>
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
        title="Log Out"
        icon="logout"
        variant="ghost"
        onPress={confirmLogout}
        style={{ marginTop: 6 }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 42, gap: 20 },
  userCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 20, borderRadius: Radii.xl },
  userAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.cobalt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userInitial: { fontFamily: Fonts.displayBold, fontSize: 20, color: Colors.white },
  userName: { fontFamily: Fonts.displaySemi, fontSize: 18, color: Colors.textMain },
  section: { gap: 8 },
  sectionTitle: {
    fontFamily: Fonts.semi,
    fontSize: 13,
    color: Colors.textMuted,
    marginLeft: 6,
  },
  groupCard: { paddingVertical: 4, paddingHorizontal: 18, borderRadius: Radii.xl },
  menuRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 15, gap: 14 },
  menuDivider: { borderBottomWidth: 1, borderBottomColor: Colors.divider },
  iconBox: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  menuLabel: { fontFamily: Fonts.semi, fontSize: 15.5, color: Colors.textMain },
  menuSub: { fontFamily: Fonts.regular, fontSize: 12.5, color: Colors.textMuted, marginTop: 2 },
});
