// app/loans.tsx
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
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
  SearchBar,
  SegmentedControl,
  SheetModal,
} from '../src/components/UI';
import { Colors, Fonts, Radii, Shadows } from '../src/theme';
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

  const activeCount = useMemo(() => loans.filter((l) => l.status === 'active').length, [loans]);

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

  const matchingCusts = customers.filter((c) => {
    const q = custQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q) ||
      (c.customer_uid || '').toLowerCase().includes(q)
    );
  });

  return (
    <View style={styles.container}>
      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={Colors.primary} />
        }
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <View style={styles.heroBanner}>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroLabel}>Active Loan Principal</Text>
                <Text style={styles.heroValue}>{formatGHS(totalActive)}</Text>
                <Text style={styles.heroMeta}>
                  {activeCount} active {activeCount === 1 ? 'account' : 'accounts'}
                </Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => setIssueVisible(true)}
                style={styles.issueBtn}
              >
                <MaterialIcons name="add" size={18} color={Colors.white} />
                <Text style={styles.issueBtnText}>Issue</Text>
              </TouchableOpacity>
            </View>

            <SearchBar
              value={search}
              onChangeText={setSearch}
              placeholder="Search borrower or loan ID..."
              style={{ flex: undefined }}
            />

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
        }
        ListEmptyComponent={<EmptyState icon="account-balance-wallet" title="No loans match this filter" />}
        renderItem={({ item }) => {
          const isActive = item.status === 'active';
          const isCollateral = item.type === 'collateral';
          return (
            <TouchableOpacity
              activeOpacity={0.78}
              onPress={() => router.push({ pathname: '/loan/[id]', params: { id: String(item.id) } })}
            >
              <Card style={styles.card}>
                <View style={styles.rowTop}>
                  <View
                    style={[
                      styles.iconTile,
                      { backgroundColor: isCollateral ? Colors.goldSoft : Colors.primarySoft },
                    ]}
                  >
                    <MaterialIcons
                      name={isCollateral ? 'verified-user' : 'account-balance-wallet'}
                      size={20}
                      color={isCollateral ? Colors.goldBright : Colors.primary}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.custName} numberOfLines={1}>
                      {item.customer_name || 'Customer'}
                    </Text>
                    <Text style={styles.subMeta} numberOfLines={1}>
                      {item.loan_uid || `LN-${item.id}`} · {isCollateral ? 'Collateral' : 'Standard'} ·{' '}
                      {formatDate(item.created_at)}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.amount, { color: isActive ? Colors.danger : Colors.success }]}>
                      {formatGHS(item.principal_amount)}
                    </Text>
                    <Text
                      style={[
                        styles.statusText,
                        { color: isActive ? Colors.goldBright : Colors.success },
                      ]}
                    >
                      {isActive ? 'Active' : 'Settled'}
                    </Text>
                  </View>
                </View>
              </Card>
            </TouchableOpacity>
          );
        }}
      />

      <SheetModal visible={issueVisible} title="Issue New Loan" onClose={() => setIssueVisible(false)}>
        <InputField
          label={`Search Customer (${matchingCusts.length})`}
          placeholder="Filter by name, phone, or ID..."
          value={custQuery}
          onChangeText={setCustQuery}
          containerStyle={{ marginBottom: 10 }}
        />
        <ScrollView
          style={styles.pickerList}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator
        >
          {matchingCusts.length === 0 ? (
            <View style={{ padding: 18, alignItems: 'center' }}>
              <Text style={styles.pickerMeta}>No matching customers found</Text>
            </View>
          ) : (
            matchingCusts.map((c, i) => {
              const active = c.id === selectedCustId;
              return (
                <TouchableOpacity
                  key={c.id}
                  activeOpacity={0.75}
                  style={[
                    styles.pickerItem,
                    i < matchingCusts.length - 1 && styles.pickerDivider,
                    active && styles.pickerItemActive,
                  ]}
                  onPress={() => setSelectedCustId(c.id)}
                >
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={[styles.pickerName, active && { color: Colors.cobalt }]} numberOfLines={1}>
                      {c.name}
                    </Text>
                    <Text style={styles.pickerMeta} numberOfLines={1}>
                      {c.phone || c.type}
                    </Text>
                  </View>
                  {active ? <MaterialIcons name="check-circle" size={20} color={Colors.cobalt} /> : null}
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
        <InputField
          label="Principal Amount"
          required
          keyboardType="decimal-pad"
          placeholder="0.00"
          suffix="GHS"
          value={principal}
          onChangeText={setPrincipal}
          containerStyle={{ marginTop: 16 }}
        />
        <SegmentedControl
          value={hasCol}
          onChange={setHasCol}
          options={[
            { label: 'Standard Loan', value: 'no' },
            { label: 'With Collateral', value: 'yes' },
          ]}
          style={{ marginBottom: 16 }}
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
              style={{ marginBottom: 16 }}
            />
            <InputField
              label="Collateral Weight"
              required
              keyboardType="decimal-pad"
              placeholder="0.00"
              value={colGrams}
              onChangeText={setColGrams}
              suffix="g"
            />
            {colType === 'refined' && (
              <InputField
                label="Collateral Water Volume"
                keyboardType="decimal-pad"
                placeholder="0.00"
                value={colVol}
                onChangeText={setColVol}
                suffix="v"
              />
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
  listContent: { padding: 20, gap: 12, paddingBottom: 36 },
  headerBlock: { gap: 14, marginBottom: 4 },
  heroBanner: {
    backgroundColor: Colors.white,
    borderRadius: Radii.xl,
    padding: 22,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    ...Shadows.elevated,
  },
  heroLabel: {
    fontFamily: Fonts.semi,
    fontSize: 13.5,
    color: Colors.textMuted,
  },
  heroValue: {
    fontFamily: Fonts.displayBold,
    fontSize: 30,
    color: Colors.textMain,
    letterSpacing: -0.8,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  heroMeta: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 4,
  },
  issueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.bgDark,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: Radii.pill,
  },
  issueBtnText: {
    fontFamily: Fonts.bold,
    fontSize: 14,
    color: Colors.white,
  },
  card: { padding: 18, borderRadius: Radii.lg },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  custName: {
    fontFamily: Fonts.semi,
    fontSize: 15,
    color: Colors.textMain,
  },
  subMeta: {
    fontFamily: Fonts.regular,
    fontSize: 12.5,
    color: Colors.textMuted,
    marginTop: 3,
  },
  amount: {
    fontFamily: Fonts.displaySemi,
    fontSize: 15.5,
    fontVariant: ['tabular-nums'],
  },
  statusText: {
    fontFamily: Fonts.semi,
    fontSize: 11.5,
    marginTop: 3,
  },
  pickerList: {
    maxHeight: 220,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
  },
  pickerItem: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pickerDivider: { borderBottomWidth: 1, borderBottomColor: Colors.divider },
  pickerItemActive: { backgroundColor: Colors.primarySoft },
  pickerName: { fontFamily: Fonts.semi, fontSize: 14, color: Colors.textMain },
  pickerMeta: { fontFamily: Fonts.regular, fontSize: 12.5, color: Colors.textMuted },
});
