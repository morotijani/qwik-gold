// app/sync.tsx
import React, { useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { api } from '../src/lib/api';
import { formatDateTime } from '../src/lib/format';
import { OfflineCategory, OfflineQueueItem } from '../src/lib/offlineSync';
import { AppButton, Badge, Card, EmptyState, SectionTitle } from '../src/components/UI';
import { Colors, Fonts, Radii, Shadows } from '../src/theme';

function categoryStyle(cat: OfflineCategory): {
  icon: keyof typeof MaterialIcons.glyphMap;
  color: string;
  bg: string;
} {
  switch (cat) {
    case 'purchase':
      return { icon: 'shopping-bag', color: Colors.cobalt, bg: Colors.primarySoft };
    case 'customer':
      return { icon: 'person-add', color: Colors.success, bg: Colors.successSoft };
    case 'expense':
      return { icon: 'receipt-long', color: Colors.danger, bg: Colors.dangerSoft };
    case 'loan':
      return { icon: 'account-balance-wallet', color: Colors.purple, bg: Colors.purpleSoft };
    case 'keeper':
      return { icon: 'inventory-2', color: Colors.goldBright, bg: Colors.goldSoft };
    case 'capital':
      return { icon: 'payments', color: Colors.success, bg: Colors.successSoft };
    case 'vault':
      return { icon: 'diamond', color: Colors.goldBright, bg: Colors.goldSoft };
    default:
      return { icon: 'cloud-upload', color: Colors.textSecondary, bg: Colors.bgSubtle };
  }
}

export default function SyncCenterScreen() {
  const {
    apiUrl,
    isOffline,
    isSyncing,
    offlineQueue,
    pendingCount,
    failedCount,
    lastSyncedAt,
    syncNow,
    preloadForOffline,
    retryQueueItem,
    discardQueueItem,
    showToast,
  } = useApp();

  const [checking, setChecking] = useState(false);
  const [preloading, setPreloading] = useState(false);

  const handleSyncAll = async () => {
    setChecking(true);
    try {
      const online = await api.testConnection();
      if (!online) {
        showToast('Still offline — records remain safely queued on this phone.', 'error');
        return;
      }
      if (offlineQueue.length === 0) {
        showToast('Connected! Everything is already synced with the online server.', 'success');
        return;
      }
      const res = await syncNow(true);
      if (res.failed > 0) {
        showToast(`Synced ${res.synced}, ${res.failed} need review.`, 'error');
      } else if (res.synced === 0 && res.remaining > 0) {
        showToast('Could not complete sync. Check your connection.', 'error');
      }
    } finally {
      setChecking(false);
    }
  };

  const handlePreload = async () => {
    setPreloading(true);
    try {
      const online = await api.testConnection();
      if (!online) {
        showToast('Connect to the internet first to preload offline data.', 'error');
        return;
      }
      const count = await preloadForOffline();
      showToast(`Cached ${count} data screens for offline use!`, 'success');
    } finally {
      setPreloading(false);
    }
  };

  const confirmDiscard = (item: OfflineQueueItem) => {
    Alert.alert(
      'Discard Offline Record?',
      `Remove "${item.label}" (${item.subtitle || ''}) from the sync queue? It will not be sent to the online server.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: async () => {
            await discardQueueItem(item.id);
            showToast('Offline record removed from queue', 'info');
          },
        },
      ]
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={checking || isSyncing} onRefresh={handleSyncAll} tintColor={Colors.cobalt} />
      }
    >
      {/* Connection & Sync Hero Card */}
      <Card style={styles.heroCard}>
        <View style={styles.statusRow}>
          <View style={styles.statusLeft}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: isOffline ? Colors.goldBright : Colors.success },
              ]}
            />
            <Text style={styles.statusTitle}>{isOffline ? 'Offline Mode' : 'Online & Connected'}</Text>
          </View>
          <Badge
            label={isSyncing ? 'Syncing...' : isOffline ? 'Local Queue' : 'Live'}
            color={isOffline ? Colors.gold : Colors.success}
            bg={isOffline ? Colors.goldSoft : Colors.successSoft}
          />
        </View>

        <Text style={styles.serverCaption} numberOfLines={1}>
          Server: {apiUrl}
        </Text>

        <View style={styles.metricsRow}>
          <View style={styles.metricTile}>
            <Text style={styles.metricNum}>{pendingCount}</Text>
            <Text style={styles.metricLbl}>Pending</Text>
          </View>
          <View style={styles.metricTile}>
            <Text style={[styles.metricNum, failedCount > 0 && { color: Colors.danger }]}>{failedCount}</Text>
            <Text style={styles.metricLbl}>Needs Review</Text>
          </View>
          <View style={[styles.metricTile, { flex: 1.4 }]}>
            <Text style={styles.metricTime} numberOfLines={2}>
              {lastSyncedAt ? formatDateTime(lastSyncedAt) : 'Not synced yet'}
            </Text>
            <Text style={styles.metricLbl}>Last Synced</Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <AppButton
            title={isSyncing ? 'Syncing...' : 'Sync Now'}
            icon="cloud-upload"
            variant="primary"
            loading={checking || isSyncing}
            onPress={handleSyncAll}
            style={{ flex: 1 }}
          />
          <AppButton
            title="Preload Offline"
            icon="download"
            variant="ghost"
            loading={preloading}
            onPress={handlePreload}
            style={{ flex: 1 }}
          />
        </View>
      </Card>

      {/* Queued Offline Records */}
      <SectionTitle
        title="Offline Sync Queue"
        subtitle={
          offlineQueue.length > 0
            ? `${offlineQueue.length} ${offlineQueue.length === 1 ? 'record' : 'records'} stored on this phone`
            : 'All phone records synced to server'
        }
      />

      {offlineQueue.length === 0 ? (
        <Card style={{ paddingVertical: 8 }}>
          <EmptyState
            icon="cloud-done"
            title="Everything is synced"
            subtitle="Any purchases, customers, expenses, loans, or keeper actions recorded without internet will appear here and sync automatically when signal returns."
          />
        </Card>
      ) : (
        <View style={{ gap: 12 }}>
          {offlineQueue.map((item) => {
            const cat = categoryStyle(item.category);
            const isFailed = item.status === 'failed';
            const isActiveSync = item.status === 'syncing';
            return (
              <Card key={item.id} style={styles.itemCard}>
                <View style={styles.itemTop}>
                  <View style={[styles.itemIcon, { backgroundColor: cat.bg }]}>
                    <MaterialIcons name={cat.icon} size={20} color={cat.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle} numberOfLines={2}>
                      {item.label}
                    </Text>
                    {item.subtitle ? (
                      <Text style={styles.itemSub} numberOfLines={2}>
                        {item.subtitle}
                      </Text>
                    ) : null}
                    <Text style={styles.itemDate}>{formatDateTime(item.createdAt)}</Text>
                  </View>
                  <Badge
                    label={isFailed ? 'Failed' : isActiveSync ? 'Syncing' : 'Pending'}
                    color={isFailed ? Colors.danger : isActiveSync ? Colors.cobalt : Colors.gold}
                    bg={isFailed ? Colors.dangerSoft : isActiveSync ? Colors.primarySoft : Colors.goldSoft}
                  />
                </View>

                {isFailed && item.lastError ? (
                  <View style={styles.errorBox}>
                    <MaterialIcons name="error-outline" size={16} color={Colors.danger} />
                    <Text style={styles.errorText}>{item.lastError}</Text>
                  </View>
                ) : null}

                <View style={styles.itemActions}>
                  <AppButton
                    title="Retry Now"
                    icon="refresh"
                    variant="outline"
                    compact
                    disabled={isSyncing}
                    onPress={() => retryQueueItem(item.id)}
                    style={{ flex: 1 }}
                  />
                  <AppButton
                    title="Discard"
                    icon="delete-outline"
                    variant="ghost"
                    compact
                    disabled={isSyncing}
                    onPress={() => confirmDiscard(item)}
                    style={{ flex: 1 }}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      )}

      {/* How It Works Info Card */}
      <Card style={styles.infoCard}>
        <View style={styles.infoHead}>
          <MaterialIcons name="info-outline" size={18} color={Colors.cobalt} />
          <Text style={styles.infoTitle}>How Offline Sync Works</Text>
        </View>
        <Text style={styles.infoBody}>
          • Tap <Text style={styles.infoBold}>Preload Offline</Text> while you have internet before heading to a low-signal area so Customers, Vault, Balance, and Loans stay available offline.{'\n\n'}
          • When internet drops, every Walk-In Purchase, New Customer, Expense, Safe-Keep Deposit/Liquidation, or Loan action saves securely on this phone and updates your local cash & vault preview immediately.{'\n\n'}
          • As soon as internet returns, the app automatically uploads records in exact order to the online server so Admins see everything live on the web dashboard.
        </Text>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  content: { padding: 20, paddingBottom: 40, gap: 16 },
  heroCard: { padding: 22, borderRadius: Radii.xl, ...Shadows.elevated },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  statusLeft: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1 },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  statusTitle: { fontFamily: Fonts.displayBold, fontSize: 20, color: Colors.textMain, letterSpacing: -0.3 },
  serverCaption: {
    fontFamily: Fonts.mono,
    fontSize: 11.5,
    color: Colors.textMuted,
    marginTop: 6,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
    marginBottom: 18,
  },
  metricTile: {
    flex: 1,
    backgroundColor: Colors.bgMain,
    borderRadius: Radii.md,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricNum: {
    fontFamily: Fonts.displayBold,
    fontSize: 22,
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
  },
  metricTime: {
    fontFamily: Fonts.semi,
    fontSize: 12,
    color: Colors.textMain,
    textAlign: 'center',
  },
  metricLbl: { fontFamily: Fonts.medium, fontSize: 11.5, color: Colors.textMuted, marginTop: 3 },
  actionsRow: { flexDirection: 'row', gap: 10 },
  itemCard: { padding: 18, borderRadius: Radii.lg, gap: 12 },
  itemTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  itemIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: { fontFamily: Fonts.semi, fontSize: 15, color: Colors.textMain },
  itemSub: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.textSecondary, marginTop: 2 },
  itemDate: { fontFamily: Fonts.regular, fontSize: 11.5, color: Colors.textLight, marginTop: 3 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: Colors.dangerSoft,
    borderRadius: Radii.sm,
    padding: 11,
  },
  errorText: { flex: 1, fontFamily: Fonts.medium, fontSize: 12.5, color: Colors.danger, lineHeight: 18 },
  itemActions: { flexDirection: 'row', gap: 10 },
  infoCard: { padding: 18, borderRadius: Radii.lg, gap: 8 },
  infoHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  infoTitle: { fontFamily: Fonts.displaySemi, fontSize: 15.5, color: Colors.textMain },
  infoBody: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textSecondary, lineHeight: 20 },
  infoBold: { fontFamily: Fonts.semi, color: Colors.textMain },
});
