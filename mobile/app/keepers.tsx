// app/keepers.tsx
import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { api } from '../src/lib/api';
import { formatDateTime, formatGHS, formatNum } from '../src/lib/format';
import { AppButton, Badge, Card, EmptyState, LoadingView, SheetModal } from '../src/components/UI';
import { Colors, Radii } from '../src/theme';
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
      <View style={styles.summaryRow}>
        <Card style={{ flex: 1, padding: 14 }}>
          <Text style={styles.kpiLabel}>Keeper Refined</Text>
          <Text style={styles.kpiVal}>{formatNum(totalRef)} g</Text>
        </Card>
        <Card style={{ flex: 1, padding: 14 }}>
          <Text style={styles.kpiLabel}>Keeper Balls</Text>
          <Text style={styles.kpiVal}>{formatNum(totalBalls)} g</Text>
        </Card>
      </View>

      <FlatList
        data={keepers}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadKeepers(true)} tintColor={Colors.primary} />}
        ListEmptyComponent={
          <EmptyState
            icon="inventory-2"
            title="No Keepers registered"
            subtitle="Create or promote a customer to Keeper from the Customers tab."
          />
        }
        renderItem={({ item }) => (
          <Card style={styles.card}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{(item.name || 'K').charAt(0).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.meta}>{item.phone || 'No phone'}</Text>
              </View>
              <Badge label={`${formatNum(item.refined_grams + item.balls_grams)} g`} color={Colors.gold} bg={Colors.warningSoft} />
            </View>

            <View style={styles.vaultSplit}>
              <Text style={styles.splitText}>Refined: {formatNum(item.refined_grams)} g</Text>
              <Text style={styles.splitText}>Balls: {formatNum(item.balls_grams)} g</Text>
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
        )}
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
          historyItems.map((h, i) => (
            <View key={i} style={[styles.histRow, i < historyItems.length - 1 && styles.divider]}>
              <View style={{ flex: 1 }}>
                <Badge
                  label={h.action.toUpperCase()}
                  color={h.action === 'deposit' ? Colors.primary : h.action === 'liquidate' ? Colors.success : Colors.gold}
                  bg={h.action === 'deposit' ? Colors.primarySoft : h.action === 'liquidate' ? Colors.successSoft : Colors.warningSoft}
                />
                <Text style={styles.histMeta}>
                  {h.gold_type} · {formatNum(h.grams)} g
                  {h.refined_grams ? ` -> ${formatNum(h.refined_grams)} g refined` : ''}
                </Text>
                <Text style={styles.histDate}>{formatDateTime(h.created_at)}</Text>
              </View>
              {h.payout_ghs && Number(h.payout_ghs) > 0 ? (
                <Text style={{ fontWeight: '800', color: Colors.danger }}>{formatGHS(h.payout_ghs)}</Text>
              ) : null}
            </View>
          ))
        )}
      </SheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  summaryRow: { flexDirection: 'row', gap: 10, padding: 14, paddingBottom: 6 },
  kpiLabel: { fontSize: 11.5, fontWeight: '700', color: Colors.textMuted, textTransform: 'uppercase' },
  kpiVal: { fontSize: 20, fontWeight: '800', color: Colors.textMain, marginTop: 2 },
  listContent: { padding: 14, gap: 12, paddingBottom: 32 },
  card: { padding: 14 },
  avatar: { width: 42, height: 42, borderRadius: 12, backgroundColor: Colors.warningSoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 17, fontWeight: '800', color: Colors.gold },
  name: { fontSize: 15.5, fontWeight: '800', color: Colors.textMain },
  meta: { fontSize: 12.5, color: Colors.textMuted, marginTop: 2 },
  vaultSplit: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: Colors.bgMain, padding: 10, borderRadius: Radii.md, marginVertical: 12 },
  splitText: { fontSize: 13, fontWeight: '700', color: Colors.textSecondary },
  btnRow: { flexDirection: 'row', gap: 10 },
  histRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, gap: 10 },
  divider: { borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  histMeta: { fontSize: 13.5, fontWeight: '700', color: Colors.textMain, marginTop: 5 },
  histDate: { fontSize: 11.5, color: Colors.textLight, marginTop: 2 },
});
