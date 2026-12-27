// app/loans.tsx
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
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
import { Colors, Radii } from '../src/theme';
import { CustomerItem, GoldType, LoanItem } from '../src/types';

export default function LoansScreen() {
  const { showToast } = useApp();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loans, setLoans] = useState<LoanItem[]>([]);
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'active' | 'settled' | 'all'>('active');
  const [search, setSearch] = useState('');

  // Issue Loan Modal
  const [issueVisible, setIssueVisible] = useState(false);
  const [selectedCustId, setSelectedCustId] = useState<number | null>(null);
  const [custQuery, setCustQuery] = useState('');
  const [principal, setPrincipal] = useState('');
  const [hasCol, setHasCol] = useState<'no' | 'yes'>('no');
  const [colType, setColType] = useState<GoldType>('refined');
  const [colGrams, setColGrams] = useState('');
  const [colVol, setColVol] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [loanList, custList] = await Promise.all([
        api.get<LoanItem[]>('/loans/list.php'),
        api.get<CustomerItem[]>('/customers/list.php'),
      ]);
      setLoans(Array.isArray(loanList) ? loanList : []);
      setCustomers(Array.isArray(custList) ? custList : []);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load loans', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loans.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (l.customer_name || '').toLowerCase().includes(q) ||
        (l.loan_uid || '').toLowerCase().includes(q) ||
        (l.contact_info || '').toLowerCase().includes(q)
      );
    });
  }, [loans, statusFilter, search]);

  const totalActive = useMemo(
    () => loans.filter((l) => l.status === 'active').reduce((s, l) => s + (Number(l.principal_amount) || 0), 0),
    [loans]
  );

  const handleIssue = async () => {
    if (!selectedCustId) return showToast('Select a customer', 'error');
    const amt = parseFloat(principal);
    if (isNaN(amt) || amt <= 0) return showToast('Enter valid principal amount', 'error');
    const payload: Record<string, any> = {
      customer_id: selectedCustId,
      principal_amount: amt,
      has_collateral: hasCol === 'yes',
      notes: notes.trim() || null,
    };
    if (hasCol === 'yes') {
      const g = parseFloat(colGrams);
      if (isNaN(g) || g <= 0) return showToast('Enter collateral weight', 'error');
      payload.gold_type = colType;
      payload.weight_grams = g;
      if (colType === 'refined') payload.volume = parseFloat(colVol) || null;
      else payload.total_blades = g / 0.8;
    }
    setSubmitting(true);
    try {
      await api.post('/loans/issue.php', payload);
      showToast('Loan issued successfully', 'success');
      setIssueVisible(false);
      setPrincipal('');
      setColGrams('');
      setColVol('');
      setNotes('');
      loadData(true);
    } catch (err: any) {
      showToast(err?.message || 'Failed to issue loan', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingView label="Loading loans..." />;

  const matchingCusts = customers
    .filter((c) => !custQuery.trim() || c.name.toLowerCase().includes(custQuery.trim().toLowerCase()))
    .slice(0, 10);

  return (
    <View style={styles.container}>
      <View style={styles.topStats}>
        <Card style={{ padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={styles.kpiLabel}>Total Active Loans</Text>
            <Text style={styles.kpiVal}>{formatGHS(totalActive)}</Text>
          </View>
          <AppButton title="Issue Loan" icon="add" compact onPress={() => setIssueVisible(true)} />
        </Card>
      </View>

      <View style={styles.filterWrap}>
        <View style={styles.searchBox}>
          <MaterialIcons name="search" size={18} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search borrower or loan ID..."
            placeholderTextColor={Colors.textLight}
            value={search}
            onChangeText={setSearch}
          />
        </View>
        <SegmentedControl
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { label: 'Active', value: 'active' },
            { label: 'Settled', value: 'settled' },
            { label: 'All', value: 'all' },
          ]}
        />
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={Colors.primary} />}
        ListEmptyComponent={<EmptyState icon="account-balance-wallet" title="No loans match this filter" />}
        renderItem={({ item }) => {
          const isActive = item.status === 'active';
          return (
            <TouchableOpacity
              activeOpacity={0.78}
              onPress={() => router.push({ pathname: '/loan/[id]', params: { id: String(item.id) } })}
            >
              <Card style={styles.card}>
                <View style={styles.rowTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.uid}>{item.loan_uid || `LN-${item.id}`}</Text>
                    <Text style={styles.custName}>{item.customer_name || 'Customer'}</Text>
                  </View>
                  <Badge
                    label={item.status.toUpperCase()}
                    color={isActive ? Colors.warning : Colors.success}
                    bg={isActive ? Colors.warningSoft : Colors.successSoft}
                  />
                </View>

                <View style={styles.rowBottom}>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <Badge
                      label={item.type === 'collateral' ? 'Collateral' : 'Standard'}
                      color={item.type === 'collateral' ? Colors.primary : Colors.textSecondary}
                      bg={item.type === 'collateral' ? Colors.primarySoft : Colors.bgSubtle}
                    />
                    <Text style={styles.dateText}>{formatDate(item.created_at)}</Text>
                  </View>
                  <Text style={[styles.amount, { color: isActive ? Colors.danger : Colors.success }]}>
                    {formatGHS(item.principal_amount)}
                  </Text>
                </View>
              </Card>
            </TouchableOpacity>
          );
        }}
      />

      <SheetModal visible={issueVisible} title="Issue New Loan" onClose={() => setIssueVisible(false)}>
        <InputField label="Search Customer" placeholder="Filter customers..." value={custQuery} onChangeText={setCustQuery} />
        <View style={styles.pickerList}>
          {matchingCusts.map((c) => {
            const active = c.id === selectedCustId;
            return (
              <TouchableOpacity
                key={c.id}
                style={[styles.pickerItem, active && { backgroundColor: Colors.primarySoft }]}
                onPress={() => setSelectedCustId(c.id)}
              >
                <Text style={[styles.pickerName, active && { color: Colors.primary }]}>{c.name}</Text>
                <Text style={styles.pickerMeta}>{c.phone || c.type}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <InputField
          label="Principal Amount (GHS)"
          required
          keyboardType="decimal-pad"
          placeholder="0.00"
          suffix="GHS"
          value={principal}
          onChangeText={setPrincipal}
          containerStyle={{ marginTop: 12 }}
        />
        <SegmentedControl
          value={hasCol}
          onChange={setHasCol}
          options={[
            { label: 'Standard Loan', value: 'no' },
            { label: 'With Collateral', value: 'yes' },
          ]}
          style={{ marginBottom: 14 }}
        />
        {hasCol === 'yes' && (
          <>
            <SegmentedControl
              value={colType}
              onChange={setColType}
              options={[
                { label: 'Refined Gold', value: 'refined' },
                { label: 'Gold Balls', value: 'balls' },
              ]}
              style={{ marginBottom: 14 }}
            />
            <InputField label="Collateral Grams" required keyboardType="decimal-pad" value={colGrams} onChangeText={setColGrams} suffix="g" />
            {colType === 'refined' && (
              <InputField label="Collateral Volume" keyboardType="decimal-pad" value={colVol} onChangeText={setColVol} suffix="v" />
            )}
          </>
        )}
        <InputField label="Notes" placeholder="Optional remarks" value={notes} onChangeText={setNotes} />
        <AppButton title="Confirm & Issue Loan" icon="check" loading={submitting} onPress={handleIssue} />
      </SheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  topStats: { padding: 14, paddingBottom: 8 },
  kpiLabel: { fontSize: 11.5, fontWeight: '700', color: Colors.textMuted, textTransform: 'uppercase' },
  kpiVal: { fontSize: 22, fontWeight: '900', color: Colors.danger, marginTop: 2 },
  filterWrap: { paddingHorizontal: 14, gap: 10, paddingBottom: 8 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 9, fontSize: 14, color: Colors.textMain },
  listContent: { padding: 14, paddingTop: 4, gap: 10, paddingBottom: 30 },
  card: { padding: 14 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  uid: { fontSize: 12, fontWeight: '700', color: Colors.textMuted, fontFamily: 'monospace' },
  custName: { fontSize: 15.5, fontWeight: '800', color: Colors.textMain, marginTop: 2 },
  rowBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  dateText: { fontSize: 12, color: Colors.textLight },
  amount: { fontSize: 16.5, fontWeight: '900' },
  pickerList: { maxHeight: 150, borderWidth: 1, borderColor: Colors.border, borderRadius: Radii.md, overflow: 'hidden' },
  pickerItem: { padding: 10, borderBottomWidth: 1, borderBottomColor: Colors.borderLight, flexDirection: 'row', justifyContent: 'space-between' },
  pickerName: { fontSize: 14, fontWeight: '700', color: Colors.textMain },
  pickerMeta: { fontSize: 12, color: Colors.textMuted },
});
