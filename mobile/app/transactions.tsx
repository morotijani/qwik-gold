// app/transactions.tsx
import React, { useCallback, useState } from 'react';
import { Alert, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { api } from '../src/lib/api';
import { formatDateTime, formatGHS, txTypeDisplay } from '../src/lib/format';
import { AppButton, Badge, Card, EmptyState, InputField, LoadingView, SheetModal } from '../src/components/UI';
import { Colors, Radii } from '../src/theme';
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

  // Edit Injection Modal (Admin)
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
      <View style={styles.headerWrap}>
        <Card style={{ padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={styles.kpiLabel}>Current Running Balance</Text>
          <Text style={styles.kpiVal}>{formatGHS(balance)}</Text>
        </Card>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {TYPE_FILTERS.map((f) => {
            const active = f.key === typeFilter;
            return (
              <TouchableOpacity
                key={f.key}
                onPress={() => setTypeFilter(f.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={transactions}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadHistory(true)} tintColor={Colors.primary} />}
        ListEmptyComponent={<EmptyState icon="sync-alt" title="No ledger entries found" />}
        renderItem={({ item }) => {
          const meta = txTypeDisplay(item.type);
          const amt = Number(item.amount_ghs) || 0;
          const canEdit = isAdmin && item.type === 'external_capital_in';
          return (
            <Card style={styles.rowCard}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Badge label={meta.label} color={meta.color} bg={meta.bg} />
                  {item.description ? <Text style={styles.desc}>{item.description}</Text> : null}
                  <Text style={styles.date}>{formatDateTime(item.date)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.amount, { color: amt >= 0 ? Colors.success : Colors.danger }]}>
                    {amt >= 0 ? '+' : ''}
                    {formatGHS(amt)}
                  </Text>
                  {canEdit && (
                    <TouchableOpacity onPress={() => openEditInjection(item)} style={styles.editTag}>
                      <MaterialIcons name="edit" size={14} color={Colors.primary} />
                      <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.primary }}>Edit</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </Card>
          );
        }}
      />

      <SheetModal visible={!!editTx} title="Edit Capital Injection" onClose={() => setEditTx(null)}>
        <InputField label="Amount (GHS)" required keyboardType="decimal-pad" value={editAmount} onChangeText={setEditAmount} suffix="GHS" />
        <InputField label="Source Description" required value={editDesc} onChangeText={setEditDesc} />
        <AppButton title="Save Changes" icon="save" loading={submitting} onPress={handleUpdateInjection} />
        {editTx && (
          <AppButton
            title="Delete Injection"
            icon="delete-outline"
            variant="danger"
            compact
            onPress={() => handleDeleteInjection(editTx)}
            style={{ marginTop: 10 }}
          />
        )}
      </SheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  headerWrap: { padding: 14, paddingBottom: 6, gap: 10 },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: Colors.textMuted, textTransform: 'uppercase' },
  kpiVal: { fontSize: 18, fontWeight: '900', color: Colors.success },
  chipsRow: { gap: 8, paddingVertical: 4 },
  chip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: Radii.pill, backgroundColor: Colors.white, borderWidth: 1, borderColor: Colors.border },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 12.5, fontWeight: '700', color: Colors.textSecondary },
  chipTextActive: { color: Colors.white },
  listContent: { padding: 14, paddingTop: 4, gap: 10, paddingBottom: 30 },
  rowCard: { padding: 14 },
  desc: { fontSize: 13.5, fontWeight: '600', color: Colors.textMain, marginTop: 6 },
  date: { fontSize: 11.5, color: Colors.textLight, marginTop: 3 },
  amount: { fontSize: 15.5, fontWeight: '900' },
  editTag: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 6, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: Colors.primarySoft, borderRadius: Radii.pill },
});
