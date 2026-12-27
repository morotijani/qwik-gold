// app/expenses.tsx
import React, { useCallback, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { api } from '../src/lib/api';
import { formatDate, formatGHS } from '../src/lib/format';
import {
  AppButton,
  Badge,
  Card,
  EmptyState,
  InputField,
  LoadingView,
  SegmentedControl,
  SheetModal,
} from '../src/components/UI';
import { Colors } from '../src/theme';
import { ExpenseItem } from '../src/types';

export default function ExpensesScreen() {
  const { isAdmin, isSalesperson, showToast } = useApp();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [status, setStatus] = useState<'active' | 'voided' | 'all'>('active');
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [totals, setTotals] = useState({ today: 0, month: 0, lifetime: 0 });

  // Log Expense Modal
  const [logVisible, setLogVisible] = useState(false);
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);

  const loadExpenses = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get<{
        total_today_ghs: number;
        total_month_ghs: number;
        total_lifetime_ghs: number;
        expenses: ExpenseItem[];
      }>(`/expenses/list.php?status=${status}&limit=100`);
      setExpenses(Array.isArray(res?.expenses) ? res.expenses : []);
      setTotals({
        today: Number(res?.total_today_ghs) || 0,
        month: Number(res?.total_month_ghs) || 0,
        lifetime: Number(res?.total_lifetime_ghs) || 0,
      });
    } catch (err: any) {
      showToast(err?.message || 'Failed to load expenses', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [status, showToast]);

  useFocusEffect(
    useCallback(() => {
      loadExpenses();
    }, [loadExpenses])
  );

  const handleCreate = async () => {
    const amt = parseFloat(amount);
    if (!desc.trim() || isNaN(amt) || amt <= 0) return showToast('Enter description and valid amount', 'error');
    setSubmitting(true);
    try {
      await api.post('/expenses/create.php', {
        description: desc.trim(),
        amount_ghs: amt,
        date: date.trim() || new Date().toISOString().slice(0, 10),
      });
      showToast('Expense logged and deducted from capital', 'success');
      setLogVisible(false);
      setDesc('');
      setAmount('');
      loadExpenses(true);
    } catch (err: any) {
      showToast(err?.message || 'Could not log expense', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoidOrDelete = (item: ExpenseItem) => {
    const isVoided = item.status === 'voided';
    if (isVoided && !isAdmin) return;
    Alert.alert(
      isVoided ? 'Permanently Delete Expense?' : 'Void Expense?',
      isVoided
        ? 'This removes the voided record permanently from the database.'
        : `Voiding "${item.description}" will refund ${formatGHS(item.amount_ghs)} back into Office Capital.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isVoided ? 'Delete Forever' : 'Void & Refund',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.post('/expenses/delete.php', {
                expense_id: item.id,
                permanent: isVoided,
              });
              showToast(isVoided ? 'Expense permanently deleted' : 'Expense voided & refunded', 'success');
              loadExpenses(true);
            } catch (err: any) {
              showToast(err?.message || 'Action failed', 'error');
            }
          },
        },
      ]
    );
  };

  if (loading) return <LoadingView label="Loading expenditures..." />;

  return (
    <View style={styles.container}>
      <View style={styles.topWrap}>
        <View style={styles.kpiRow}>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Today</Text>
            <Text style={styles.kpiVal}>{formatGHS(totals.today, 0)}</Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>This Month</Text>
            <Text style={styles.kpiVal}>{formatGHS(totals.month, 0)}</Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Lifetime</Text>
            <Text style={styles.kpiVal}>{formatGHS(totals.lifetime, 0)}</Text>
          </Card>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <SegmentedControl
            value={status}
            onChange={setStatus}
            options={[
              { label: 'Active', value: 'active' },
              { label: 'Voided', value: 'voided' },
              { label: 'All', value: 'all' },
            ]}
            style={{ flex: 1 }}
          />
          <AppButton title="Log" icon="add" compact onPress={() => setLogVisible(true)} />
        </View>
      </View>

      <FlatList
        data={expenses}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadExpenses(true)} tintColor={Colors.primary} />}
        ListEmptyComponent={<EmptyState icon="receipt-long" title="No expenses recorded" />}
        renderItem={({ item }) => {
          const isVoided = item.status === 'voided';
          const canAct = (!isVoided && !isSalesperson) || (isVoided && isAdmin);
          return (
            <Card style={[styles.rowCard, isVoided && { opacity: 0.7 }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.desc, isVoided && { textDecorationLine: 'line-through' }]}>
                    {item.description}
                  </Text>
                  <Text style={styles.meta}>
                    {formatDate(item.date)} {item.handler_name ? `· ${item.handler_name}` : ''}
                  </Text>
                  <View style={{ marginTop: 6 }}>
                    <Badge
                      label={isVoided ? 'VOIDED' : 'ACTIVE'}
                      color={isVoided ? Colors.textMuted : Colors.danger}
                      bg={isVoided ? Colors.bgSubtle : Colors.dangerSoft}
                    />
                  </View>
                </View>

                <View style={{ alignItems: 'flex-end', gap: 8 }}>
                  <Text style={[styles.amount, { color: isVoided ? Colors.textMuted : Colors.danger }]}>
                    {formatGHS(item.amount_ghs)}
                  </Text>
                  {canAct && (
                    <TouchableOpacity onPress={() => handleVoidOrDelete(item)} hitSlop={8}>
                      <MaterialIcons
                        name={isVoided ? 'delete-forever' : 'block'}
                        size={20}
                        color={Colors.danger}
                      />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </Card>
          );
        }}
      />

      <SheetModal visible={logVisible} title="Log Business Expense" onClose={() => setLogVisible(false)}>
        <InputField label="Description" required placeholder="e.g. Fuel, Electricity, Smelting supplies" value={desc} onChangeText={setDesc} />
        <InputField label="Amount (GHS)" required keyboardType="decimal-pad" placeholder="0.00" suffix="GHS" value={amount} onChangeText={setAmount} />
        <InputField label="Date (YYYY-MM-DD)" placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} />
        <AppButton title="Record Expense" icon="receipt-long" variant="danger" loading={submitting} onPress={handleCreate} />
      </SheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  topWrap: { padding: 14, paddingBottom: 8, gap: 10 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: { flex: 1, padding: 11 },
  kpiLabel: { fontSize: 10.5, fontWeight: '700', color: Colors.textMuted, textTransform: 'uppercase' },
  kpiVal: { fontSize: 14.5, fontWeight: '900', color: Colors.danger, marginTop: 3 },
  listContent: { padding: 14, paddingTop: 4, gap: 10, paddingBottom: 30 },
  rowCard: { padding: 14 },
  desc: { fontSize: 15, fontWeight: '800', color: Colors.textMain },
  meta: { fontSize: 12, color: Colors.textMuted, marginTop: 3 },
  amount: { fontSize: 16, fontWeight: '900' },
});
