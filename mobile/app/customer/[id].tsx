// app/customer/[id].tsx
import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../../src/context/AppContext';
import { api } from '../../src/lib/api';
import { calculateGoldBalls, calculateRefinedGold } from '../../src/lib/goldMath';
import { formatDate, formatDateTime, formatGHS, formatNum } from '../../src/lib/format';
import {
  AppButton,
  Badge,
  Card,
  EmptyState,
  InputField,
  LoadingView,
  SectionTitle,
  SegmentedControl,
  SheetModal,
} from '../../src/components/UI';
import { Colors, Radii } from '../../src/theme';
import { CustomerItem, GoldType, LoanItem } from '../../src/types';

interface CustomerViewData {
  profile: CustomerItem;
  active_debt: { total_amount_ghs: number; loans: LoanItem[] };
  all_loans: LoanItem[];
  all_purchases: { id: number; transaction_ref?: string; gold_type: GoldType; weight_grams: number; total_paid_ghs: number; created_at: string }[];
  all_safe_keeps: { id: number; gold_type: GoldType; weight_grams: number; volume?: number; total_blades?: number; created_at: string }[];
  total_settled_ghs: number;
  current_kept_gold: { balls_grams: number; balls_blades: number; refined_grams: number; refined_volume: number };
  collateral_gold: { balls_grams: number; balls_blades: number; refined_grams: number; refined_volume: number };
  safe_keep_gold: { balls_grams: number; balls_blades: number; refined_grams: number; refined_volume: number };
}

export default function CustomerProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { settings, isSalesperson, showToast } = useApp();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState<CustomerViewData | null>(null);
  const [tab, setTab] = useState<'loans' | 'purchases' | 'safekeep'>('loans');
  const [submitting, setSubmitting] = useState(false);

  // Issue Loan Modal
  const [loanModal, setLoanModal] = useState(false);
  const [principal, setPrincipal] = useState('');
  const [hasCollateral, setHasCollateral] = useState<'no' | 'yes'>('no');
  const [colType, setColType] = useState<GoldType>('refined');
  const [colGrams, setColGrams] = useState('');
  const [colVol, setColVol] = useState('');
  const [loanNotes, setLoanNotes] = useState('');

  // Deposit Safe-Keep Modal
  const [depositModal, setDepositModal] = useState(false);
  const [depType, setDepType] = useState<GoldType>('refined');
  const [depGrams, setDepGrams] = useState('');
  const [depVol, setDepVol] = useState('');

  // Liquidate Kept Gold Modal
  const [liqModal, setLiqModal] = useState(false);
  const [liqType, setLiqType] = useState<GoldType>('refined');
  const [liqGrams, setLiqGrams] = useState('');
  const [liqPrice, setLiqPrice] = useState('');

  // Smelt / Convert Keeper Balls Modal
  const [convModal, setConvModal] = useState(false);
  const [convBallsUsed, setConvBallsUsed] = useState('');
  const [convRefGrams, setConvRefGrams] = useState('');
  const [convRefVol, setConvRefVol] = useState('');

  const loadProfile = useCallback(async (isRefresh = false) => {
    if (!id) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get<CustomerViewData>(`/customers/view.php?customer_id=${id}`);
      setData(res);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load profile', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id, showToast]);

  useFocusEffect(
    useCallback(() => {
      loadProfile();
    }, [loadProfile])
  );

  const safeKeep = data?.safe_keep_gold || { balls_grams: 0, balls_blades: 0, refined_grams: 0, refined_volume: 0 };

  const liqCalc = useMemo(() => {
    const g = parseFloat(liqGrams) || 0;
    const p = parseFloat(liqPrice) || 0;
    if (liqType === 'refined') {
      const ratioVol = safeKeep.refined_grams > 0 ? (g / safeKeep.refined_grams) * safeKeep.refined_volume : 0;
      return calculateRefinedGold({
        grams: g,
        volume: ratioVol,
        pricePerPound: p,
        discountPercent: settings.purity_discount_percent,
        formula: settings.calculation_formula,
      });
    }
    return calculateGoldBalls(g, p);
  }, [liqType, liqGrams, liqPrice, safeKeep, settings]);

  const handleMakeKeeper = () => {
    if (!data) return;
    Alert.alert('Upgrade to Keeper?', `Promote ${data.profile.name} to a Keeper account?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Promote',
        onPress: async () => {
          try {
            await api.post('/customers/make_keeper.php', { customer_id: data.profile.id });
            showToast('Customer promoted to Keeper!', 'success');
            loadProfile(true);
          } catch (err: any) {
            showToast(err?.message || 'Failed to promote', 'error');
          }
        },
      },
    ]);
  };

  const handleClearHistory = () => {
    if (!data) return;
    Alert.alert(
      'Clear Profile History?',
      'Hides settled loans and past walk-in purchases from this customer profile (keeps financial ledger intact).',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear History',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.post('/customers/clear_history.php', { customer_id: data.profile.id });
              showToast('Profile history cleared', 'success');
              loadProfile(true);
            } catch (err: any) {
              showToast(err?.message || 'Failed to clear history', 'error');
            }
          },
        },
      ]
    );
  };

  const handleIssueLoan = async () => {
    if (!data) return;
    const amt = parseFloat(principal);
    if (isNaN(amt) || amt <= 0) return showToast('Enter valid loan principal', 'error');
    const payload: Record<string, any> = {
      customer_id: data.profile.id,
      principal_amount: amt,
      has_collateral: hasCollateral === 'yes',
      notes: loanNotes.trim() || null,
    };
    if (hasCollateral === 'yes') {
      const g = parseFloat(colGrams);
      if (isNaN(g) || g <= 0) return showToast('Enter valid collateral weight', 'error');
      payload.gold_type = colType;
      payload.weight_grams = g;
      if (colType === 'refined') payload.volume = parseFloat(colVol) || null;
      else payload.total_blades = g / 0.8;
    }
    setSubmitting(true);
    try {
      await api.post('/loans/issue.php', payload);
      showToast('Loan issued successfully!', 'success');
      setLoanModal(false);
      setPrincipal('');
      setColGrams('');
      setColVol('');
      setLoanNotes('');
      loadProfile(true);
    } catch (err: any) {
      showToast(err?.message || 'Could not issue loan', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeposit = async () => {
    if (!data) return;
    const g = parseFloat(depGrams);
    if (isNaN(g) || g <= 0) return showToast('Enter valid gold weight', 'error');
    setSubmitting(true);
    try {
      await api.post('/keepers/deposit.php', {
        customer_id: data.profile.id,
        gold_type: depType,
        weight_grams: g,
        volume: depType === 'refined' ? parseFloat(depVol) || null : null,
        total_blades: depType === 'balls' ? g / 0.8 : null,
      });
      showToast('Gold deposited into Safe-Keep vault!', 'success');
      setDepositModal(false);
      setDepGrams('');
      setDepVol('');
      loadProfile(true);
    } catch (err: any) {
      showToast(err?.message || 'Deposit failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLiquidate = async () => {
    if (!data) return;
    const g = parseFloat(liqGrams);
    const p = parseFloat(liqPrice);
    if (isNaN(g) || g <= 0 || isNaN(p) || p <= 0) return showToast('Enter valid grams and price', 'error');
    if (liqCalc.totalPayout <= 0) return showToast('Calculated payout must be > 0', 'error');

    const payload: Record<string, any> = {
      customer_id: data.profile.id,
      gold_type: liqType,
      total_grams_sold: g,
      total_payout_ghs: liqCalc.totalPayout,
      local_price: p,
    };
    if (liqType === 'refined' && 'density' in liqCalc) {
      payload.density = liqCalc.density;
      payload.karat = liqCalc.payableKarat;
      payload.pounds = liqCalc.pounds;
    } else if ('totalBlades' in liqCalc) {
      payload.total_blades = liqCalc.totalBlades;
    }
    setSubmitting(true);
    try {
      await api.post('/keepers/liquidate.php', payload);
      showToast('Kept gold liquidated & paid out!', 'success');
      setLiqModal(false);
      setLiqGrams('');
      setLiqPrice('');
      loadProfile(true);
    } catch (err: any) {
      showToast(err?.message || 'Liquidation failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConvertBalls = async () => {
    if (!data) return;
    const bUsed = parseFloat(convBallsUsed);
    const rGrams = parseFloat(convRefGrams);
    const rVol = parseFloat(convRefVol);
    if (!bUsed || !rGrams || !rVol) return showToast('Fill in balls used, refined grams, and volume', 'error');
    setSubmitting(true);
    try {
      await api.post('/vault/convert_balls.php', {
        ownership_status: 'keeper_held',
        customer_id: data.profile.id,
        balls_grams: bUsed,
        refined_grams: rGrams,
        refined_volume: rVol,
      });
      showToast('Keeper balls smelted to refined gold!', 'success');
      setConvModal(false);
      setConvBallsUsed('');
      setConvRefGrams('');
      setConvRefVol('');
      loadProfile(true);
    } catch (err: any) {
      showToast(err?.message || 'Conversion failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !data) return <LoadingView label="Loading customer profile..." />;

  const { profile, active_debt, current_kept_gold } = data;
  const isKeeper = profile.type === 'keeper';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadProfile(true)} tintColor={Colors.primary} />}
    >
      {/* Header Card */}
      <Card style={styles.headerCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={[styles.avatar, { backgroundColor: isKeeper ? Colors.warningSoft : Colors.primarySoft }]}>
            <Text style={[styles.avatarText, { color: isKeeper ? Colors.gold : Colors.primary }]}>
              {(profile.name || 'C').charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{profile.name}</Text>
            <Text style={styles.meta}>
              {profile.phone || 'No phone'}
              {profile.customer_uid ? ` · ${profile.customer_uid}` : ''}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
              <Badge
                label={profile.type.toUpperCase()}
                color={isKeeper ? Colors.gold : Colors.primary}
                bg={isKeeper ? Colors.warningSoft : Colors.primarySoft}
              />
              {profile.business_name ? <Badge label={profile.business_name} color={Colors.textSecondary} bg={Colors.bgSubtle} /> : null}
            </View>
          </View>
        </View>

        {!isKeeper && (
          <AppButton
            title="Promote to Keeper"
            icon="star"
            variant="outline"
            compact
            onPress={handleMakeKeeper}
            style={{ marginTop: 14 }}
          />
        )}
      </Card>

      {/* Financial & Vault Summary */}
      <View style={styles.twoCol}>
        <Card style={{ flex: 1, padding: 14 }}>
          <Text style={styles.kpiLabel}>Active Debt</Text>
          <Text style={[styles.kpiVal, { color: (active_debt?.total_amount_ghs || 0) > 0 ? Colors.danger : Colors.success }]}>
            {formatGHS(active_debt?.total_amount_ghs || 0)}
          </Text>
          <Text style={styles.kpiSub}>Settled: {formatGHS(data.total_settled_ghs || 0)}</Text>
        </Card>

        <Card style={{ flex: 1, padding: 14 }}>
          <Text style={styles.kpiLabel}>Kept Gold Vault</Text>
          <Text style={styles.kpiVal}>
            {formatNum((current_kept_gold?.refined_grams || 0) + (current_kept_gold?.balls_grams || 0))} g
          </Text>
          <Text style={styles.kpiSub}>
            Ref: {formatNum(safeKeep.refined_grams)}g · Balls: {formatNum(safeKeep.balls_grams)}g
          </Text>
        </Card>
      </View>

      {/* Quick Action Bar */}
      <View style={styles.actionGrid}>
        {!isSalesperson && (
          <AppButton
            title="Issue Loan"
            icon="account-balance-wallet"
            compact
            onPress={() => setLoanModal(true)}
            style={styles.actionBtn}
          />
        )}
        <AppButton
          title="Safe-Keep"
          icon="inventory-2"
          variant="outline"
          compact
          onPress={() => setDepositModal(true)}
          style={styles.actionBtn}
        />
        <AppButton
          title="Liquidate"
          icon="payments"
          variant="success"
          compact
          onPress={() => {
            setLiqType(safeKeep.refined_grams > 0 ? 'refined' : 'balls');
            setLiqGrams(String(safeKeep.refined_grams > 0 ? safeKeep.refined_grams : safeKeep.balls_grams || ''));
            setLiqModal(true);
          }}
          style={styles.actionBtn}
        />
        {safeKeep.balls_grams > 0 && (
          <AppButton
            title="Smelt Balls"
            icon="local-fire-department"
            variant="warning"
            compact
            onPress={() => {
              setConvBallsUsed(String(safeKeep.balls_grams));
              setConvModal(true);
            }}
            style={styles.actionBtn}
          />
        )}
      </View>

      {/* Journey Tabs */}
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { label: `Loans (${data.all_loans?.length || 0})`, value: 'loans' },
          { label: `Purchases (${data.all_purchases?.length || 0})`, value: 'purchases' },
          { label: `Safe-Keep (${data.all_safe_keeps?.length || 0})`, value: 'safekeep' },
        ]}
      />

      {tab === 'loans' && (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {!data.all_loans || data.all_loans.length === 0 ? (
            <EmptyState icon="account-balance-wallet" title="No loans recorded" />
          ) : (
            data.all_loans.map((loan, idx) => (
              <TouchableOpacity
                key={loan.id}
                disabled={isSalesperson}
                onPress={() => router.push({ pathname: '/loan/[id]', params: { id: String(loan.id) } })}
                style={[styles.listRow, idx < data.all_loans.length - 1 && styles.divider]}
              >
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.rowTitle}>{loan.loan_uid || `Loan #${loan.id}`}</Text>
                    <Badge
                      label={loan.status.toUpperCase()}
                      color={loan.status === 'active' ? Colors.warning : Colors.success}
                      bg={loan.status === 'active' ? Colors.warningSoft : Colors.successSoft}
                    />
                  </View>
                  <Text style={styles.rowSub}>
                    {loan.type === 'collateral' ? 'Collateral Loan' : 'Standard Loan'} · {formatDate(loan.created_at)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.rowAmount, { color: loan.status === 'active' ? Colors.danger : Colors.success }]}>
                    {formatGHS(loan.principal_amount)}
                  </Text>
                  <Text style={styles.rowSub}>Orig: {formatGHS(loan.original_principal || loan.principal_amount)}</Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </Card>
      )}

      {tab === 'purchases' && (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {!data.all_purchases || data.all_purchases.length === 0 ? (
            <EmptyState icon="shopping-cart" title="No walk-in purchases" />
          ) : (
            data.all_purchases.map((p, idx) => (
              <View key={p.id} style={[styles.listRow, idx < data.all_purchases.length - 1 && styles.divider]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{p.transaction_ref || `#PUR-${p.id}`}</Text>
                  <Text style={styles.rowSub}>
                    {p.gold_type.toUpperCase()} · {formatNum(p.weight_grams)} g · {formatDateTime(p.created_at)}
                  </Text>
                </View>
                <Text style={[styles.rowAmount, { color: Colors.danger }]}>{formatGHS(p.total_paid_ghs)}</Text>
              </View>
            ))
          )}
        </Card>
      )}

      {tab === 'safekeep' && (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {!data.all_safe_keeps || data.all_safe_keeps.length === 0 ? (
            <EmptyState icon="inventory-2" title="No active safe-keep gold" />
          ) : (
            data.all_safe_keeps.map((sk, idx) => (
              <View key={sk.id} style={[styles.listRow, idx < data.all_safe_keeps.length - 1 && styles.divider]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{sk.gold_type.toUpperCase()} Gold</Text>
                  <Text style={styles.rowSub}>{formatDateTime(sk.created_at)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.rowAmount}>{formatNum(sk.weight_grams, 4)} g</Text>
                  {sk.volume ? <Text style={styles.rowSub}>Vol: {formatNum(sk.volume, 4)}</Text> : null}
                </View>
              </View>
            ))
          )}
        </Card>
      )}

      {!isSalesperson && (
        <AppButton
          title="Clear Settled Profile History"
          icon="cleaning-services"
          variant="outline"
          compact
          onPress={handleClearHistory}
          style={{ marginTop: 6 }}
        />
      )}

      {/* ISSUE LOAN MODAL */}
      <SheetModal visible={loanModal} title={`Issue Loan · ${profile.name}`} onClose={() => setLoanModal(false)}>
        <InputField
          label="Loan Principal (GHS)"
          required
          keyboardType="decimal-pad"
          placeholder="0.00"
          suffix="GHS"
          value={principal}
          onChangeText={setPrincipal}
        />
        <Text style={styles.fieldLabel}>Collateral Attached?</Text>
        <SegmentedControl
          value={hasCollateral}
          onChange={setHasCollateral}
          options={[
            { label: 'Standard (No)', value: 'no' },
            { label: 'With Gold Collateral', value: 'yes' },
          ]}
          style={{ marginBottom: 14 }}
        />
        {hasCollateral === 'yes' && (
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
            <InputField
              label="Collateral Weight (g)"
              required
              keyboardType="decimal-pad"
              placeholder="0.00"
              suffix="g"
              value={colGrams}
              onChangeText={setColGrams}
            />
            {colType === 'refined' && (
              <InputField
                label="Collateral Water Volume"
                keyboardType="decimal-pad"
                placeholder="0.00"
                suffix="v"
                value={colVol}
                onChangeText={setColVol}
              />
            )}
          </>
        )}
        <InputField label="Notes" placeholder="Optional remarks" value={loanNotes} onChangeText={setLoanNotes} />
        <AppButton title="Issue Loan" icon="check-circle" loading={submitting} onPress={handleIssueLoan} />
      </SheetModal>

      {/* DEPOSIT SAFE-KEEP MODAL */}
      <SheetModal visible={depositModal} title="Safe-Keep Gold Deposit" onClose={() => setDepositModal(false)}>
        <SegmentedControl
          value={depType}
          onChange={setDepType}
          options={[
            { label: 'Refined Gold', value: 'refined' },
            { label: 'Gold Balls', value: 'balls' },
          ]}
          style={{ marginBottom: 14 }}
        />
        <InputField
          label="Weight (Grams)"
          required
          keyboardType="decimal-pad"
          placeholder="0.00"
          suffix="g"
          value={depGrams}
          onChangeText={setDepGrams}
        />
        {depType === 'refined' && (
          <InputField
            label="Water Volume"
            keyboardType="decimal-pad"
            placeholder="0.00"
            suffix="v"
            value={depVol}
            onChangeText={setDepVol}
          />
        )}
        <AppButton title="Deposit to Safe-Keep" icon="inventory-2" loading={submitting} onPress={handleDeposit} />
      </SheetModal>

      {/* LIQUIDATE MODAL */}
      <SheetModal visible={liqModal} title="Liquidate Keeper Gold" onClose={() => setLiqModal(false)}>
        <SegmentedControl
          value={liqType}
          onChange={setLiqType}
          options={[
            { label: `Refined (${formatNum(safeKeep.refined_grams)}g)`, value: 'refined' },
            { label: `Balls (${formatNum(safeKeep.balls_grams)}g)`, value: 'balls' },
          ]}
          style={{ marginBottom: 14 }}
        />
        <InputField
          label="Grams to Liquidate"
          required
          keyboardType="decimal-pad"
          placeholder="0.00"
          suffix="g"
          value={liqGrams}
          onChangeText={setLiqGrams}
        />
        <InputField
          label={liqType === 'refined' ? 'Price (23kt / Pound)' : 'Price per Blade'}
          required
          keyboardType="decimal-pad"
          placeholder="0"
          suffix="GHS"
          value={liqPrice}
          onChangeText={setLiqPrice}
        />
        <View style={styles.previewCard}>
          <Text style={styles.kpiLabel}>Calculated Payout</Text>
          <Text style={{ fontSize: 22, fontWeight: '900', color: Colors.danger, marginTop: 4 }}>
            {formatGHS(liqCalc.totalPayout)}
          </Text>
        </View>
        <AppButton
          title="Confirm Liquidation & Pay"
          icon="payments"
          variant="success"
          loading={submitting}
          onPress={handleLiquidate}
        />
      </SheetModal>

      {/* SMELT / CONVERT KEEPER BALLS MODAL */}
      <SheetModal visible={convModal} title="Smelt Keeper Balls to Refined" onClose={() => setConvModal(false)}>
        <InputField
          label={`Balls Used (Max ${formatNum(safeKeep.balls_grams)}g)`}
          required
          keyboardType="decimal-pad"
          placeholder="0.00"
          suffix="g"
          value={convBallsUsed}
          onChangeText={setConvBallsUsed}
        />
        <InputField
          label="Refined Grams Produced"
          required
          keyboardType="decimal-pad"
          placeholder="0.00"
          suffix="g"
          value={convRefGrams}
          onChangeText={setConvRefGrams}
        />
        <InputField
          label="Refined Water Volume"
          required
          keyboardType="decimal-pad"
          placeholder="0.00"
          suffix="v"
          value={convRefVol}
          onChangeText={setConvRefVol}
        />
        <AppButton
          title="Confirm Smelt & Convert"
          icon="local-fire-department"
          variant="warning"
          loading={submitting}
          onPress={handleConvertBalls}
        />
      </SheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  content: { padding: 16, paddingBottom: 36, gap: 12 },
  headerCard: { padding: 16 },
  avatar: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 22, fontWeight: '800' },
  name: { fontSize: 18, fontWeight: '800', color: Colors.textMain },
  meta: { fontSize: 13, color: Colors.textMuted, marginTop: 2 },
  twoCol: { flexDirection: 'row', gap: 10 },
  kpiLabel: { fontSize: 11.5, fontWeight: '700', color: Colors.textMuted, textTransform: 'uppercase' },
  kpiVal: { fontSize: 19, fontWeight: '900', color: Colors.textMain, marginTop: 4 },
  kpiSub: { fontSize: 11.5, color: Colors.textMuted, marginTop: 4 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionBtn: { flexGrow: 1, minWidth: '46%' },
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, gap: 10 },
  divider: { borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  rowTitle: { fontSize: 14.5, fontWeight: '800', color: Colors.textMain },
  rowSub: { fontSize: 12, color: Colors.textMuted, marginTop: 3 },
  rowAmount: { fontSize: 15, fontWeight: '800', color: Colors.textMain },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', marginBottom: 6 },
  previewCard: { backgroundColor: Colors.bgMain, borderRadius: Radii.md, padding: 14, alignItems: 'center', marginBottom: 14, borderWidth: 1, borderColor: Colors.border },
});
