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
  Card,
  EmptyState,
  InputField,
  LoadingView,
  SegmentedControl,
  SheetModal,
} from '../src/components/UI';
import { Colors, Fonts, Radii } from '../src/theme';
import { ExpenseItem } from '../src/types';

export default function ExpensesScreen() {
  const { isAdmin, isSalesperson, showToast } = useApp();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [status, setStatus] = useState<'active' | 'voided' | 'all'>('active');
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [totals, setTotals] = useState({ today: 0, month: 0, lifetime: 0 });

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
      <FlatList
        data={expenses}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadExpenses(true)} tintColor={Colors.primary} />
        }
        ListHeaderComponent={
          <View style={styles.topWrap}>
            <View style={styles.kpiRow}>
              <Card style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Today</Text>
                <Text style={styles.kpiVal} numberOfLines={1} adjustsFontSizeToFit>
                  {formatGHS(totals.today, 0)}
                </Text>
              </Card>
              <Card style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>This Month</Text>
                <Text style={styles.kpiVal} numberOfLines={1} adjustsFontSizeToFit>
                  {formatGHS(totals.month, 0)}
                </Text>
              </Card>
              <Card style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Lifetime</Text>
                <Text style={styles.kpiVal} numberOfLines={1} adjustsFontSizeToFit>
                  {formatGHS(totals.lifetime, 0)}
                </Text>
              </Card>
            </View>

            <View style={styles.controlsRow}>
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
        }
        ListEmptyComponent={<EmptyState icon="receipt-long" title="No expenses recorded" />}
        renderItem={({ item }) => {
          const isVoided = item.status === 'voided';
          const canAct = (!isVoided && !isSalesperson) || (isVoided && isAdmin);
          return (
            <Card style={[styles.rowCard, isVoided && { opacity: 0.65 }]}>
              <View style={styles.rowInner}>
                <View
                  style={[
                    styles.iconTile,
                    { backgroundColor: isVoided ? Colors.bgSubtle : Colors.dangerSoft },
                  ]}
                >
                  <MaterialIcons
                    name={isVoided ? 'block' : 'receipt-long'}
                    size={18}
                    color={isVoided ? Colors.textMuted : Colors.danger}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.desc, isVoided && { textDecorationLine: 'line-through', color: Colors.textMuted }]}
                    numberOfLines={2}
                  >
                    {item.description}
                  </Text>
                  <Text style={styles.meta}>
                    {formatDate(item.date)}
                    {item.handler_name ? ` · ${item.handler_name}` : ''}
                    {isVoided ? ' · Voided' : ''}
                  </Text>
                </View>

                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <Text style={[styles.amount, { color: isVoided ? Colors.textMuted : Colors.danger }]}>
                    {formatGHS(item.amount_ghs)}
                  </Text>
                  {canAct && (
                    <TouchableOpacity onPress={() => handleVoidOrDelete(item)} style={styles.actionPill} hitSlop={8}>
                      <MaterialIcons
                        name={isVoided ? 'delete-forever' : 'block'}
                        size={14}
                        color={Colors.danger}
                      />
                      <Text style={styles.actionPillText}>{isVoided ? 'Delete' : 'Void'}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </Card>
          );
        }}
      />

      <SheetModal visible={logVisible} title="Log Business Expense" onClose={() => setLogVisible(false)}>
        <InputField
          label="Description"
          required
          placeholder="e.g. Fuel, Electricity, Smelting supplies"
          value={desc}
          onChangeText={setDesc}
        />
        <InputField
          label="Amount"
          required
          keyboardType="decimal-pad"
          placeholder="0.00"
          suffix="GHS"
          value={amount}
          onChangeText={setAmount}
        />
        <InputField label="Date (YYYY-MM-DD)" placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} />
        <AppButton
          title="Record Expense"
          icon="receipt-long"
          variant="danger"
          loading={submitting}
          onPress={handleCreate}
        />
      </SheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  listContent: { padding: 20, gap: 12, paddingBottom: 36 },
  topWrap: { gap: 14, marginBottom: 4 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1, padding: 14 },
  kpiLabel: { fontFamily: Fonts.medium, fontSize: 11.5, color: Colors.textMuted },
  kpiVal: {
    fontFamily: Fonts.displayBold,
    fontSize: 17,
    color: Colors.textMain,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  controlsRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  rowCard: { padding: 18, borderRadius: Radii.lg },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconTile: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desc: { fontFamily: Fonts.semi, fontSize: 14.5, color: Colors.textMain, lineHeight: 20 },
  meta: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted, marginTop: 3 },
  amount: {
    fontFamily: Fonts.displaySemi,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.dangerSoft,
  },
  actionPillText: { fontFamily: Fonts.semi, fontSize: 11, color: Colors.danger },
});
