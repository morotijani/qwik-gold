// app/keepers.tsx
import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { api } from '../src/lib/api';
import { formatDateTime, formatGHS, formatNum } from '../src/lib/format';
import { AppButton, Card, EmptyState, LoadingView, SheetModal } from '../src/components/UI';
import { Colors, Fonts, Radii } from '../src/theme';
import { CustomerItem } from '../src/types';

interface KeeperRow extends CustomerItem {
  balls_grams: number;
  refined_grams: number;
}

interface KeeperHistoryItem {
  created_at: string;
  action: 'deposit' | 'liquidate' | 'convert';
  grams: number;
  refined_grams?: number;
  gold_type: string;
  payout_ghs?: number;
  transaction_ref?: string;
}

export default function KeepersScreen() {
  const { showToast } = useApp();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [keepers, setKeepers] = useState<KeeperRow[]>([]);

  const [historyKeeper, setHistoryKeeper] = useState<KeeperRow | null>(null);
  const [historyItems, setHistoryItems] = useState<KeeperHistoryItem[]>([]);
  const [loadingHist, setLoadingHist] = useState(false);

  const loadKeepers = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const list = await api.get<CustomerItem[]>('/customers/list.php');
      const onlyKeepers = (Array.isArray(list) ? list : []).filter((c) => c.type === 'keeper');
      const enriched = await Promise.all(
        onlyKeepers.map(async (k) => {
          try {
            const bal = await api.get<{ vault_totals: { balls_grams: number; refined_grams: number } }>(
              `/keepers/balance.php?customer_id=${k.id}`
            );
            return {
              ...k,
              balls_grams: Number(bal?.vault_totals?.balls_grams) || 0,
              refined_grams: Number(bal?.vault_totals?.refined_grams) || 0,
            };
          } catch {
            return { ...k, balls_grams: 0, refined_grams: 0 };
          }
        })
      );
      setKeepers(enriched);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load keepers', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      loadKeepers();
    }, [loadKeepers])
  );

  const openHistory = async (keeper: KeeperRow) => {
    setHistoryKeeper(keeper);
    setLoadingHist(true);
    try {
      const hist = await api.get<KeeperHistoryItem[]>(`/keepers/history.php?customer_id=${keeper.id}`);
      setHistoryItems(Array.isArray(hist) ? hist : []);
    } catch (err: any) {
      showToast(err?.message || 'Could not load keeper history', 'error');
    } finally {
      setLoadingHist(false);
    }
  };

  if (loading) return <LoadingView label="Loading keepers vault..." />;

  const totalRef = keepers.reduce((s, k) => s + k.refined_grams, 0);
  const totalBalls = keepers.reduce((s, k) => s + k.balls_grams, 0);

  return (
    <View style={styles.container}>
      <FlatList
        data={keepers}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadKeepers(true)} tintColor={Colors.primary} />
        }
        ListHeaderComponent={
          <View style={styles.summaryRow}>
            <Card style={styles.kpiCard}>
              <View style={[styles.kpiIcon, { backgroundColor: Colors.primarySoft }]}>
                <MaterialIcons name="auto-awesome" size={18} color={Colors.primary} />
              </View>
              <Text style={styles.kpiLabel}>Keeper Refined</Text>
              <Text style={styles.kpiVal}>{formatNum(totalRef)} g</Text>
            </Card>
            <Card style={styles.kpiCard}>
              <View style={[styles.kpiIcon, { backgroundColor: Colors.goldSoft }]}>
                <MaterialIcons name="lens" size={18} color={Colors.goldBright} />
              </View>
              <Text style={styles.kpiLabel}>Keeper Balls</Text>
              <Text style={styles.kpiVal}>{formatNum(totalBalls)} g</Text>
            </Card>
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon="inventory-2"
            title="No Keepers registered"
            subtitle="Create or promote a customer to Keeper from the Customers tab."
          />
        }
        renderItem={({ item }) => {
          const totalGrams = item.refined_grams + item.balls_grams;
          return (
            <Card style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{(item.name || 'K').charAt(0).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.meta}>{item.phone || 'No phone number'}</Text>
                </View>
                <View style={styles.totalPill}>
                  <Text style={styles.totalPillText}>{formatNum(totalGrams)} g</Text>
                </View>
              </View>

              <View style={styles.vaultSplit}>
                <View style={styles.splitCol}>
                  <Text style={styles.splitLabel}>Refined Gold</Text>
                  <Text style={styles.splitVal}>{formatNum(item.refined_grams)} g</Text>
                </View>
                <View style={styles.splitDivider} />
                <View style={styles.splitCol}>
                  <Text style={styles.splitLabel}>Gold Balls</Text>
                  <Text style={styles.splitVal}>{formatNum(item.balls_grams)} g</Text>
                </View>
              </View>

              <View style={styles.btnRow}>
                <AppButton
                  title="Manage Vault"
                  icon="open-in-new"
                  compact
                  onPress={() => router.push({ pathname: '/customer/[id]', params: { id: String(item.id) } })}
                  style={{ flex: 1 }}
                />
                <AppButton
                  title="History"
                  icon="history"
                  variant="outline"
                  compact
                  onPress={() => openHistory(item)}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          );
        }}
      />

      <SheetModal
        visible={!!historyKeeper}
        title={`Vault History · ${historyKeeper?.name || ''}`}
        onClose={() => setHistoryKeeper(null)}
      >
        {loadingHist ? (
          <LoadingView label="Loading keeper history..." />
        ) : historyItems.length === 0 ? (
          <EmptyState icon="history" title="No vault activity yet" />
        ) : (
          historyItems.map((h, i) => {
            const actionStyle =
              h.action === 'deposit'
                ? { icon: 'south-west' as const, color: Colors.primary, bg: Colors.primarySoft, label: 'Deposit' }
                : h.action === 'liquidate'
                ? { icon: 'payments' as const, color: Colors.success, bg: Colors.successSoft, label: 'Liquidate' }
                : { icon: 'local-fire-department' as const, color: Colors.goldBright, bg: Colors.goldSoft, label: 'Convert' };
            return (
              <View key={i} style={[styles.histRow, i < historyItems.length - 1 && styles.divider]}>
                <View style={[styles.histIcon, { backgroundColor: actionStyle.bg }]}>
                  <MaterialIcons name={actionStyle.icon} size={18} color={actionStyle.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.histTitle}>
                    {actionStyle.label} · {h.gold_type === 'refined' ? 'Refined' : 'Balls'}
                  </Text>
                  <Text style={styles.histMeta}>
                    {formatNum(h.grams)} g
                    {h.refined_grams ? ` → ${formatNum(h.refined_grams)} g refined` : ''}
                  </Text>
                  <Text style={styles.histDate}>{formatDateTime(h.created_at)}</Text>
                </View>
                {h.payout_ghs && Number(h.payout_ghs) > 0 ? (
                  <Text style={styles.histPayout}>{formatGHS(h.payout_ghs)}</Text>
                ) : null}
              </View>
            );
          })
        )}
      </SheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  listContent: { padding: 20, gap: 14, paddingBottom: 36 },
  summaryRow: { flexDirection: 'row', gap: 12, marginBottom: 4 },
  kpiCard: { flex: 1, padding: 16 },
  kpiIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  kpiLabel: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: Colors.textMuted,
  },
  kpiVal: {
    fontFamily: Fonts.displayBold,
    fontSize: 21,
    color: Colors.textMain,
    marginTop: 3,
    fontVariant: ['tabular-nums'],
  },
  card: { padding: 18 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: Fonts.displayBold,
    fontSize: 17,
    color: Colors.gold,
  },
  name: {
    fontFamily: Fonts.semi,
    fontSize: 15.5,
    color: Colors.textMain,
  },
  meta: {
    fontFamily: Fonts.regular,
    fontSize: 12.5,
    color: Colors.textMuted,
    marginTop: 2,
  },
  totalPill: {
    backgroundColor: Colors.goldSoft,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radii.pill,
  },
  totalPillText: {
    fontFamily: Fonts.displaySemi,
    fontSize: 13,
    color: Colors.gold,
    fontVariant: ['tabular-nums'],
  },
  vaultSplit: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgMain,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: Radii.md,
    marginVertical: 14,
  },
  splitCol: { flex: 1 },
  splitDivider: { width: 1, height: 28, backgroundColor: Colors.border, marginHorizontal: 14 },
  splitLabel: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted },
  splitVal: {
    fontFamily: Fonts.displaySemi,
    fontSize: 15,
    color: Colors.textMain,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  btnRow: { flexDirection: 'row', gap: 10 },
  histRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: Colors.divider },
  histIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  histTitle: { fontFamily: Fonts.semi, fontSize: 14, color: Colors.textMain },
  histMeta: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  histDate: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textLight, marginTop: 2 },
  histPayout: {
    fontFamily: Fonts.displaySemi,
    fontSize: 14.5,
    color: Colors.danger,
    fontVariant: ['tabular-nums'],
  },
});
