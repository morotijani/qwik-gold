// app/transactions.tsx
import React, { useCallback, useState } from 'react';
import { Alert, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { api } from '../src/lib/api';
import { formatDateTime, formatGHS, txTypeDisplay } from '../src/lib/format';
import { AppButton, Card, EmptyState, InputField, LoadingView, SheetModal } from '../src/components/UI';
import { Colors, Fonts, Radii, Shadows } from '../src/theme';
import { LedgerTransaction } from '../src/types';

const TYPE_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'external_capital_in', label: 'Capital In' },
  { key: 'gold_purchase', label: 'Purchases' },
  { key: 'out_sale_revenue', label: 'Market Sales' },
  { key: 'loan_issued', label: 'Loans Out' },
  { key: 'loan_repaid', label: 'Repayments' },
  { key: 'expense', label: 'Expenses' },
  { key: 'capital_withdrawal', label: 'Withdrawals' },
];

export default function TransactionsScreen() {
  const { isAdmin, showToast } = useApp();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [typeFilter, setTypeFilter] = useState('all');

  const [editTx, setEditTx] = useState<LedgerTransaction | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadHistory = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const qs = typeFilter === 'all' ? '?limit=100' : `?limit=100&type=${encodeURIComponent(typeFilter)}`;
      const res = await api.get<{ current_running_balance_ghs: number; transactions: LedgerTransaction[] }>(
        `/ledger/history.php${qs}`
      );
      setBalance(Number(res?.current_running_balance_ghs) || 0);
      setTransactions(Array.isArray(res?.transactions) ? res.transactions : []);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load transactions', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [typeFilter, showToast]);

  useFocusEffect(
    useCallback(() => {
      loadHistory();
    }, [loadHistory])
  );

  const openEditInjection = (tx: LedgerTransaction) => {
    setEditTx(tx);
    setEditAmount(String(tx.amount_ghs));
    setEditDesc(tx.description || '');
  };

  const handleUpdateInjection = async () => {
    if (!editTx) return;
    const amt = parseFloat(editAmount);
    if (isNaN(amt) || amt <= 0 || !editDesc.trim()) return showToast('Enter valid amount and description', 'error');
    setSubmitting(true);
    try {
      await api.post('/capital/update_injection.php', {
        ledger_id: editTx.id,
        amount_ghs: amt,
        source_description: editDesc.trim(),
      });
      showToast('Capital injection updated', 'success');
      setEditTx(null);
      loadHistory(true);
    } catch (err: any) {
      showToast(err?.message || 'Update failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteInjection = (tx: LedgerTransaction) => {
    Alert.alert('Delete Capital Injection?', `Remove ${formatGHS(tx.amount_ghs)} injection and recalculate running balances?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.post('/capital/delete_injection.php', { ledger_id: tx.id });
            showToast('Capital injection deleted', 'success');
            setEditTx(null);
            loadHistory(true);
          } catch (err: any) {
            showToast(err?.message || 'Delete failed', 'error');
          }
        },
      },
    ]);
  };

  if (loading) return <LoadingView label="Loading transactions..." />;

  return (
    <View style={styles.container}>
      <FlatList
        data={transactions}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadHistory(true)} tintColor={Colors.primary} />
        }
        ListHeaderComponent={
          <View style={styles.headerWrap}>
            <View style={styles.heroCard}>
              <Text style={styles.heroLabel}>Current Running Balance</Text>
              <Text style={styles.heroVal}>{formatGHS(balance)}</Text>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
              {TYPE_FILTERS.map((f) => {
                const active = f.key === typeFilter;
                return (
                  <TouchableOpacity
                    key={f.key}
                    activeOpacity={0.8}
                    onPress={() => setTypeFilter(f.key)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={<EmptyState icon="sync-alt" title="No ledger entries found" />}
        renderItem={({ item }) => {
          const meta = txTypeDisplay(item.type);
          const amt = Number(item.amount_ghs) || 0;
          const canEdit = isAdmin && item.type === 'external_capital_in';
          return (
            <Card style={styles.rowCard}>
              <View style={styles.rowTop}>
                <View style={[styles.iconTile, { backgroundColor: meta.bg }]}>
                  <MaterialIcons
                    name={amt >= 0 ? 'south-west' : 'north-east'}
                    size={18}
                    color={meta.color}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.typeLabel} numberOfLines={1}>
                    {meta.label}
                  </Text>
                  {item.description ? (
                    <Text style={styles.desc} numberOfLines={2}>
                      {item.description}
                    </Text>
                  ) : null}
                  <Text style={styles.date}>{formatDateTime(item.date)}</Text>
                </View>

                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.amount, { color: amt >= 0 ? Colors.success : Colors.textMain }]}>
                    {amt >= 0 ? '+' : ''}
                    {formatGHS(amt)}
                  </Text>
                  {canEdit && (
                    <TouchableOpacity onPress={() => openEditInjection(item)} style={styles.editTag} hitSlop={6}>
                      <MaterialIcons name="edit" size={13} color={Colors.primary} />
                      <Text style={styles.editTagText}>Edit</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </Card>
          );
        }}
      />

      <SheetModal visible={!!editTx} title="Edit Capital Injection" onClose={() => setEditTx(null)}>
        <InputField
          label="Amount"
          required
          keyboardType="decimal-pad"
          value={editAmount}
          onChangeText={setEditAmount}
          suffix="GHS"
        />
        <InputField label="Source Description" required value={editDesc} onChangeText={setEditDesc} />
        <AppButton title="Save Changes" icon="save" loading={submitting} onPress={handleUpdateInjection} />
        {editTx && (
          <AppButton
            title="Delete Injection"
            icon="delete-outline"
            variant="danger"
            compact
            onPress={() => handleDeleteInjection(editTx)}
            style={{ marginTop: 12 }}
          />
        )}
      </SheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  listContent: { padding: 20, gap: 12, paddingBottom: 36 },
  headerWrap: { gap: 14, marginBottom: 4 },
  heroCard: {
    backgroundColor: Colors.white,
    borderRadius: Radii.xl,
    padding: 22,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.elevated,
  },
  heroLabel: {
    fontFamily: Fonts.semi,
    fontSize: 13.5,
    color: Colors.textMuted,
  },
  heroVal: {
    fontFamily: Fonts.displayBold,
    fontSize: 32,
    color: Colors.textMain,
    letterSpacing: -0.8,
    marginTop: 5,
    fontVariant: ['tabular-nums'],
  },
  chipsRow: { gap: 8, paddingVertical: 2 },
  chip: {
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  chipActive: { backgroundColor: Colors.bgDark, borderColor: Colors.bgDark },
  chipText: { fontFamily: Fonts.semi, fontSize: 13, color: Colors.textSecondary },
  chipTextActive: { color: Colors.white },
  rowCard: { padding: 18, borderRadius: Radii.lg },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  iconTile: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeLabel: { fontFamily: Fonts.semi, fontSize: 14.5, color: Colors.textMain },
  desc: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textSecondary, marginTop: 2, lineHeight: 18 },
  date: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textLight, marginTop: 3 },
  amount: {
    fontFamily: Fonts.displaySemi,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  editTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    backgroundColor: Colors.primarySoft,
    borderRadius: Radii.pill,
  },
  editTagText: { fontFamily: Fonts.semi, fontSize: 11.5, color: Colors.primary },
});
