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
  SegmentedControl,
  SheetModal,
} from '../../src/components/UI';
import { Colors, Fonts, Radii } from '../../src/theme';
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

  const [loanModal, setLoanModal] = useState(false);
  const [principal, setPrincipal] = useState('');
  const [hasCollateral, setHasCollateral] = useState<'no' | 'yes'>('no');
  const [colType, setColType] = useState<GoldType>('refined');
  const [colGrams, setColGrams] = useState('');
  const [colVol, setColVol] = useState('');
  const [loanNotes, setLoanNotes] = useState('');

  const [depositModal, setDepositModal] = useState(false);
  const [depType, setDepType] = useState<GoldType>('refined');
  const [depGrams, setDepGrams] = useState('');
  const [depVol, setDepVol] = useState('');

  const [liqModal, setLiqModal] = useState(false);
  const [liqStep, setLiqStep] = useState<1 | 2>(1);
  const [liqType, setLiqType] = useState<GoldType>('refined');
  const [liqGrams, setLiqGrams] = useState('');
  const [liqVol, setLiqVol] = useState('');
  const [liqPrice, setLiqPrice] = useState('');
  const [availableCash, setAvailableCash] = useState<number | null>(null);
  const [loadingCash, setLoadingCash] = useState(false);

  const [convModal, setConvModal] = useState(false);
  const [convBallsUsed, setConvBallsUsed] = useState('');
  const [convRefGrams, setConvRefGrams] = useState('');
  const [convRefVol, setConvRefVol] = useState('');

  const loadProfile = useCallback(
    async (isRefresh = false) => {
      if (!id) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const [res, capRes] = await Promise.all([
          api.get<CustomerViewData>(`/customers/view.php?customer_id=${id}`),
          api.get<{ available_cash_ghs: number }>('/capital/balance.php').catch(() => null),
        ]);
        setData(res);
        if (capRes && capRes.available_cash_ghs !== undefined) {
          setAvailableCash(Number(capRes.available_cash_ghs) || 0);
        }
      } catch (err: any) {
        showToast(err?.message || 'Failed to load profile', 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id, showToast]
  );

  const refreshAvailableCash = useCallback(async () => {
    setLoadingCash(true);
    try {
      const capRes = await api.get<{ available_cash_ghs: number }>('/capital/balance.php');
      setAvailableCash(Number(capRes?.available_cash_ghs) || 0);
    } catch {
      // Keep last known value or null
    } finally {
      setLoadingCash(false);
    }
  }, []);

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
      const v = parseFloat(liqVol) || 0;
      return calculateRefinedGold({
        grams: g,
        volume: v,
        pricePerPound: p,
        discountPercent: settings.purity_discount_percent,
        formula: settings.calculation_formula,
      });
    }
    return calculateGoldBalls(g, p);
  }, [liqType, liqGrams, liqVol, liqPrice, settings]);

  const openLiquidateModal = () => {
    const defaultType: GoldType = safeKeep.refined_grams > 0 ? 'refined' : 'balls';
    setLiqStep(1);
    setLiqType(defaultType);
    setLiqGrams(
      defaultType === 'refined'
        ? safeKeep.refined_grams > 0
          ? String(Number(safeKeep.refined_grams.toFixed(4)))
          : ''
        : safeKeep.balls_grams > 0
        ? String(Number(safeKeep.balls_grams.toFixed(4)))
        : ''
    );
    setLiqVol(safeKeep.refined_volume > 0 ? String(Number(safeKeep.refined_volume.toFixed(4))) : '');
    setLiqPrice('');
    setLiqModal(true);
    refreshAvailableCash();
  };

  const handleLiqTypeChange = (nextType: GoldType) => {
    setLiqType(nextType);
    if (nextType === 'refined') {
      setLiqGrams(safeKeep.refined_grams > 0 ? String(Number(safeKeep.refined_grams.toFixed(4))) : '');
      setLiqVol(safeKeep.refined_volume > 0 ? String(Number(safeKeep.refined_volume.toFixed(4))) : '');
    } else {
      setLiqGrams(safeKeep.balls_grams > 0 ? String(Number(safeKeep.balls_grams.toFixed(4))) : '');
    }
  };

  const isInsufficientLiquidity =
    availableCash !== null && liqCalc.totalPayout > availableCash + 0.001;
  const liquidityShortfall =
    isInsufficientLiquidity && availableCash !== null
      ? Math.max(0, liqCalc.totalPayout - availableCash)
      : 0;
  const balanceAfterLiq =
    availableCash !== null ? availableCash - liqCalc.totalPayout : null;

  const handleProceedLiqSummary = () => {
    const g = parseFloat(liqGrams);
    const p = parseFloat(liqPrice);
    const maxAvail = liqType === 'refined' ? safeKeep.refined_grams : safeKeep.balls_grams;

    if (isNaN(g) || g <= 0) return showToast('Enter valid grams to liquidate', 'error');
    if (g > maxAvail + 0.0001) {
      return showToast(`Exceeds available safe-keep balance (${formatNum(maxAvail, 4)} g)`, 'error');
    }
    if (liqType === 'refined') {
      const v = parseFloat(liqVol);
      if (isNaN(v) || v <= 0) return showToast('Enter valid water displacement volume', 'error');
    }
    if (isNaN(p) || p <= 0) {
      return showToast(liqType === 'refined' ? 'Enter valid 23kt price per pound' : 'Enter valid price per blade', 'error');
    }
    if (liqCalc.totalPayout <= 0) return showToast('Calculated payout must be greater than 0', 'error');
    if (availableCash === null) {
      return showToast('Could not verify available liquidity. Try reopening the modal.', 'error');
    }
    if (liqCalc.totalPayout > availableCash + 0.001) {
      return showToast(
        `Insufficient liquidity. Available: ${formatGHS(availableCash)}, Payout: ${formatGHS(liqCalc.totalPayout)}`,
        'error'
      );
    }

    setLiqStep(2);
  };

  const handleMakeKeeper = () => {
    if (!data) return;
    Alert.alert('Upgrade to Keeper?', `Promote ${data.profile.name} to a Keeper account?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Promote',
        onPress: async () => {
          try {
            await api.post('/customers/make_keeper.php', { customer_id: data.profile.id });
            showToast('Promoted to Keeper!', 'success');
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
    Alert.alert('Clear Profile History?', 'Hides settled loans and past walk-in purchases from this profile.', [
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
    ]);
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
      showToast('Loan issued!', 'success');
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
      showToast('Deposited into Safe-Keep!', 'success');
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
    if (availableCash === null) {
      return showToast('Available liquidity could not be verified.', 'error');
    }
    if (liqCalc.totalPayout > availableCash + 0.001) {
      return showToast(
        `Insufficient liquidity (${formatGHS(availableCash)} available). Inject capital first.`,
        'error'
      );
    }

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
      showToast('Kept gold liquidated!', 'success');
      setLiqModal(false);
      setLiqStep(1);
      setLiqGrams('');
      setLiqVol('');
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
      showToast('Keeper balls converted to refined gold!', 'success');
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

  if (loading || !data) return <LoadingView label="Loading profile..." />;

  const { profile, active_debt, current_kept_gold } = data;
  const isKeeper = profile.type === 'keeper';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => loadProfile(true)} tintColor={Colors.primary} />
      }
    >
      <Card style={styles.headerCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={[styles.avatar, { backgroundColor: isKeeper ? Colors.goldSoft : Colors.primarySoft }]}>
            <Text style={[styles.avatarText, { color: isKeeper ? Colors.goldBright : Colors.primary }]}>
              {(profile.name || 'C').charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{profile.name}</Text>
            <Text style={styles.meta}>
              {profile.phone || 'No phone'}
              {profile.customer_uid ? ` · ${profile.customer_uid}` : ''}
            </Text>
            <View style={{ marginTop: 6 }}>
              <Badge
                label={isKeeper ? 'Keeper' : profile.type === 'group' ? 'Group' : 'Individual'}
                color={isKeeper ? Colors.goldBright : Colors.primary}
                bg={isKeeper ? Colors.goldSoft : Colors.primarySoft}
              />
            </View>
          </View>
        </View>

        {!isKeeper && (
          <AppButton
            title="Promote to Keeper"
            icon="star-outline"
            variant="outline"
            compact
            onPress={handleMakeKeeper}
            style={{ marginTop: 14 }}
          />
        )}
      </Card>

      <View style={styles.twoCol}>
        <Card style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Active Debt</Text>
          <Text
            style={[
              styles.kpiVal,
              { color: (active_debt?.total_amount_ghs || 0) > 0 ? Colors.danger : Colors.success },
            ]}
          >
            {formatGHS(active_debt?.total_amount_ghs || 0, 0)}
          </Text>
          <Text style={styles.kpiSub}>Settled · {formatGHS(data.total_settled_ghs || 0, 0)}</Text>
        </Card>

        <Card style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Kept Gold</Text>
          <Text style={styles.kpiVal}>
            {formatNum((current_kept_gold?.refined_grams || 0) + (current_kept_gold?.balls_grams || 0))} g
          </Text>
          <Text style={styles.kpiSub}>
            Ref {formatNum(safeKeep.refined_grams)}g · Balls {formatNum(safeKeep.balls_grams)}g
          </Text>
        </Card>
      </View>

      <View style={styles.actionGrid}>
        {!isSalesperson && (
          <AppButton title="Issue Loan" icon="account-balance-wallet" compact onPress={() => setLoanModal(true)} style={styles.actionBtn} />
        )}
        <AppButton title="Safe-Keep" icon="inventory-2" variant="outline" compact onPress={() => setDepositModal(true)} style={styles.actionBtn} />
        <AppButton
          title="Liquidate"
          icon="payments"
          variant="success"
          compact
          onPress={openLiquidateModal}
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

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { label: `Loans (${data.all_loans?.length || 0})`, value: 'loans' },
          { label: `Buys (${data.all_purchases?.length || 0})`, value: 'purchases' },
          { label: `Vault (${data.all_safe_keeps?.length || 0})`, value: 'safekeep' },
        ]}
      />

      {tab === 'loans' && (
        <Card style={{ paddingVertical: 4, paddingHorizontal: 16 }}>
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
                  <Text style={styles.rowTitle}>{loan.loan_uid || `Loan #${loan.id}`}</Text>
                  <Text style={styles.rowSub}>
                    {loan.type === 'collateral' ? 'Collateral' : 'Standard'} · {loan.status} · {formatDate(loan.created_at)}
                  </Text>
                </View>
                <Text style={[styles.rowAmount, { color: loan.status === 'active' ? Colors.danger : Colors.success }]}>
                  {formatGHS(loan.principal_amount, 0)}
                </Text>
              </TouchableOpacity>
            ))
          )}
        </Card>
      )}

      {tab === 'purchases' && (
        <Card style={{ paddingVertical: 4, paddingHorizontal: 16 }}>
          {!data.all_purchases || data.all_purchases.length === 0 ? (
            <EmptyState icon="shopping-bag" title="No walk-in purchases" />
          ) : (
            data.all_purchases.map((p, idx) => (
              <View key={p.id} style={[styles.listRow, idx < data.all_purchases.length - 1 && styles.divider]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{p.transaction_ref || `#PUR-${p.id}`}</Text>
                  <Text style={styles.rowSub}>
                    {p.gold_type} · {formatNum(p.weight_grams)} g · {formatDateTime(p.created_at)}
                  </Text>
                </View>
                <Text style={styles.rowAmount}>{formatGHS(p.total_paid_ghs, 0)}</Text>
              </View>
            ))
          )}
        </Card>
      )}

      {tab === 'safekeep' && (
        <Card style={{ paddingVertical: 4, paddingHorizontal: 16 }}>
          {!data.all_safe_keeps || data.all_safe_keeps.length === 0 ? (
            <EmptyState icon="inventory-2" title="No active safe-keep gold" />
          ) : (
            data.all_safe_keeps.map((sk, idx) => (
              <View key={sk.id} style={[styles.listRow, idx < data.all_safe_keeps.length - 1 && styles.divider]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { textTransform: 'capitalize' }]}>{sk.gold_type} Gold</Text>
                  <Text style={styles.rowSub}>{formatDateTime(sk.created_at)}</Text>
                </View>
                <Text style={styles.rowAmount}>{formatNum(sk.weight_grams, 4)} g</Text>
              </View>
            ))
          )}
        </Card>
      )}

      {!isSalesperson && (
        <AppButton title="Clear Settled History" icon="cleaning-services" variant="outline" compact onPress={handleClearHistory} />
      )}

      {/* Modals */}
      <SheetModal visible={loanModal} title={`Issue Loan · ${profile.name}`} onClose={() => setLoanModal(false)}>
        <InputField label="Principal Amount" required keyboardType="decimal-pad" placeholder="0.00" suffix="GHS" value={principal} onChangeText={setPrincipal} />
        <SegmentedControl
          value={hasCollateral}
          onChange={setHasCollateral}
          options={[
            { label: 'Standard', value: 'no' },
            { label: 'With Collateral', value: 'yes' },
          ]}
          style={{ marginBottom: 16 }}
        />
        {hasCollateral === 'yes' && (
          <>
            <SegmentedControl
              value={colType}
              onChange={setColType}
              options={[
                { label: 'Refined', value: 'refined' },
                { label: 'Gold Balls', value: 'balls' },
              ]}
              style={{ marginBottom: 14 }}
            />
            <InputField label="Collateral Weight" required keyboardType="decimal-pad" suffix="g" value={colGrams} onChangeText={setColGrams} />
            {colType === 'refined' && (
              <InputField label="Collateral Volume" keyboardType="decimal-pad" suffix="v" value={colVol} onChangeText={setColVol} />
            )}
          </>
        )}
        <InputField label="Notes" placeholder="Optional remarks" value={loanNotes} onChangeText={setLoanNotes} />
        <AppButton title="Issue Loan" icon="check" loading={submitting} onPress={handleIssueLoan} />
      </SheetModal>

      <SheetModal visible={depositModal} title="Safe-Keep Deposit" onClose={() => setDepositModal(false)}>
        <SegmentedControl
          value={depType}
          onChange={setDepType}
          options={[
            { label: 'Refined', value: 'refined' },
            { label: 'Gold Balls', value: 'balls' },
          ]}
          style={{ marginBottom: 16 }}
        />
        <InputField label="Weight" required keyboardType="decimal-pad" suffix="g" value={depGrams} onChangeText={setDepGrams} />
        {depType === 'refined' && (
          <InputField label="Water Volume" keyboardType="decimal-pad" suffix="v" value={depVol} onChangeText={setDepVol} />
        )}
        <AppButton title="Confirm Deposit" icon="inventory-2" loading={submitting} onPress={handleDeposit} />
      </SheetModal>

      <SheetModal
        visible={liqModal}
        title={`Liquidate Safe-Keep · Step ${liqStep} of 2`}
        dismissOnBackdrop={false}
        onClose={() => {
          setLiqModal(false);
          setLiqStep(1);
        }}
      >
        {liqStep === 1 ? (
          <View>
            <View
              style={[
                styles.liquidityBanner,
                isInsufficientLiquidity && styles.liquidityBannerDanger,
              ]}
            >
              <View style={styles.liquidityTopRow}>
                <Text style={styles.liquidityLabel}>Company Available Liquidity</Text>
                <Text
                  style={[
                    styles.liquidityVal,
                    isInsufficientLiquidity && { color: Colors.danger },
                  ]}
                >
                  {loadingCash && availableCash === null
                    ? 'Checking...'
                    : availableCash !== null
                    ? formatGHS(availableCash)
                    : 'Unavailable'}
                </Text>
              </View>
              {isInsufficientLiquidity && (
                <View style={styles.liquidityWarnRow}>
                  <MaterialIcons name="error-outline" size={16} color={Colors.danger} />
                  <Text style={styles.liquidityWarnText}>
                    Insufficient cash by {formatGHS(liquidityShortfall)}. Inject capital before liquidating.
                  </Text>
                </View>
              )}
            </View>

            <SegmentedControl
              value={liqType}
              onChange={handleLiqTypeChange}
              options={[
                { label: `Refined (${formatNum(safeKeep.refined_grams)}g)`, value: 'refined' },
                { label: `Balls (${formatNum(safeKeep.balls_grams)}g)`, value: 'balls' },
              ]}
              style={{ marginBottom: 16 }}
            />

            <InputField
              label={`Grams to Liquidate (Max ${formatNum(
                liqType === 'refined' ? safeKeep.refined_grams : safeKeep.balls_grams,
                4
              )}g)`}
              required
              keyboardType="decimal-pad"
              placeholder="0.00"
              suffix="g"
              value={liqGrams}
              onChangeText={setLiqGrams}
            />

            {liqType === 'refined' && (
              <InputField
                label={`Water Volume (Sum: ${formatNum(safeKeep.refined_volume, 4)})`}
                required
                keyboardType="decimal-pad"
                placeholder="0.00"
                suffix="v"
                value={liqVol}
                onChangeText={setLiqVol}
              />
            )}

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
              <Text style={styles.previewAmt}>{formatGHS(liqCalc.totalPayout)}</Text>
              {liqType === 'refined' && 'payableKarat' in liqCalc ? (
                <Text style={styles.previewSub}>
                  {liqCalc.pounds.toFixed(2)} lbs · Den {liqCalc.density.toFixed(2)} · {liqCalc.payableKarat.toFixed(2)} kt ({liqCalc.purityPercent.toFixed(2)}%)
                </Text>
              ) : 'totalBlades' in liqCalc ? (
                <Text style={styles.previewSub}>
                  {liqCalc.totalBlades.toFixed(4)} blades
                </Text>
              ) : null}
            </View>

            <AppButton
              title={isInsufficientLiquidity ? 'Insufficient Liquidity' : 'Review Summary'}
              icon={isInsufficientLiquidity ? 'block' : 'arrow-forward'}
              variant={isInsufficientLiquidity ? 'danger' : 'primary'}
              disabled={isInsufficientLiquidity || loadingCash}
              onPress={handleProceedLiqSummary}
            />
          </View>
        ) : (
          <View>
            {isInsufficientLiquidity && (
              <View style={[styles.liquidityBanner, styles.liquidityBannerDanger]}>
                <View style={styles.liquidityWarnRow}>
                  <MaterialIcons name="error-outline" size={17} color={Colors.danger} />
                  <Text style={styles.liquidityWarnText}>
                    Insufficient cash by {formatGHS(liquidityShortfall)}. Liquidation is blocked to prevent a negative balance.
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.summaryBox}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Customer</Text>
                <Text style={styles.summaryVal}>{profile.name}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Gold Type</Text>
                <Text style={styles.summaryVal}>{liqType === 'refined' ? 'Refined Gold' : 'Gold Balls'}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Weight to Liquidate</Text>
                <Text style={styles.summaryVal}>{formatNum(parseFloat(liqGrams) || 0, 4)} g</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Remaining Safe-Keep</Text>
                <Text style={styles.summaryVal}>
                  {formatNum(
                    Math.max(
                      0,
                      (liqType === 'refined' ? safeKeep.refined_grams : safeKeep.balls_grams) -
                        (parseFloat(liqGrams) || 0)
                    ),
                    4
                  )}{' '}
                  g
                </Text>
              </View>

              {liqType === 'refined' && 'payableKarat' in liqCalc ? (
                <>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Water Volume</Text>
                    <Text style={styles.summaryVal}>{formatNum(parseFloat(liqVol) || 0, 4)}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Pounds / Density</Text>
                    <Text style={styles.summaryVal}>
                      {liqCalc.pounds.toFixed(2)} lbs · {liqCalc.density.toFixed(2)}
                    </Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Payable Karat / Purity</Text>
                    <Text style={styles.summaryVal}>
                      {liqCalc.payableKarat.toFixed(2)} kt ({liqCalc.purityPercent.toFixed(2)}%)
                    </Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Price (23kt / lb)</Text>
                    <Text style={styles.summaryVal}>{formatGHS(parseFloat(liqPrice) || 0)}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Adjusted Price / lb</Text>
                    <Text style={styles.summaryVal}>{formatGHS(liqCalc.adjustedPricePerPound)}</Text>
                  </View>
                  {liqCalc.discountSaved > 0 && (
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryKey}>Without Discount</Text>
                      <Text style={styles.summaryVal}>{formatGHS(liqCalc.grossPayout)}</Text>
                    </View>
                  )}
                </>
              ) : 'totalBlades' in liqCalc ? (
                <>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Total Blades</Text>
                    <Text style={styles.summaryVal}>{liqCalc.totalBlades.toFixed(4)}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Price per Blade</Text>
                    <Text style={styles.summaryVal}>{formatGHS(parseFloat(liqPrice) || 0)}</Text>
                  </View>
                </>
              ) : null}

              <View style={[styles.summaryRow, styles.summaryTotalRow]}>
                <Text style={styles.summaryTotalLabel}>Cash Payout</Text>
                <Text
                  style={[
                    styles.summaryTotalAmt,
                    isInsufficientLiquidity && { color: Colors.danger },
                  ]}
                >
                  {formatGHS(liqCalc.totalPayout)}
                </Text>
              </View>

              {availableCash !== null && (
                <>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Available Liquidity</Text>
                    <Text style={styles.summaryVal}>{formatGHS(availableCash)}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Balance After Payout</Text>
                    <Text
                      style={[
                        styles.summaryVal,
                        { color: (balanceAfterLiq ?? 0) < 0 ? Colors.danger : Colors.success },
                      ]}
                    >
                      {formatGHS(balanceAfterLiq ?? 0)}
                    </Text>
                  </View>
                </>
              )}
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <AppButton
                title="Back"
                variant="ghost"
                onPress={() => setLiqStep(1)}
                style={{ flex: 1 }}
              />
              <AppButton
                title="Confirm Liquidate"
                icon="check"
                variant="success"
                disabled={isInsufficientLiquidity || availableCash === null}
                loading={submitting}
                onPress={handleLiquidate}
                style={{ flex: 1.8 }}
              />
            </View>
          </View>
        )}
      </SheetModal>

      <SheetModal visible={convModal} title="Smelt Balls to Refined" onClose={() => setConvModal(false)}>
        <InputField label={`Balls Used (Max ${formatNum(safeKeep.balls_grams)}g)`} required keyboardType="decimal-pad" suffix="g" value={convBallsUsed} onChangeText={setConvBallsUsed} />
        <InputField label="Refined Grams Produced" required keyboardType="decimal-pad" suffix="g" value={convRefGrams} onChangeText={setConvRefGrams} />
        <InputField label="Refined Water Volume" required keyboardType="decimal-pad" suffix="v" value={convRefVol} onChangeText={setConvRefVol} />
        <AppButton title="Confirm Smelt" icon="local-fire-department" variant="warning" loading={submitting} onPress={handleConvertBalls} />
      </SheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40, gap: 16 },
  headerCard: { padding: 20, borderRadius: Radii.xl },
  avatar: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: Fonts.displayBold, fontSize: 22 },
  name: { fontFamily: Fonts.displaySemi, fontSize: 20, color: Colors.textMain },
  meta: { fontFamily: Fonts.regular, fontSize: 13.5, color: Colors.textMuted, marginTop: 3 },
  twoCol: { flexDirection: 'row', gap: 12 },
  kpiCard: { flex: 1, padding: 18, borderRadius: Radii.lg },
  kpiLabel: { fontFamily: Fonts.semi, fontSize: 12.5, color: Colors.textMuted },
  kpiVal: { fontFamily: Fonts.displayBold, fontSize: 22, color: Colors.textMain, marginTop: 6, fontVariant: ['tabular-nums'] },
  kpiSub: { fontFamily: Fonts.regular, fontSize: 12.5, color: Colors.textMuted, marginTop: 4 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionBtn: { flexGrow: 1, minWidth: '46%' },
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, gap: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: Colors.divider },
  rowTitle: { fontFamily: Fonts.semi, fontSize: 14.5, color: Colors.textMain },
  rowSub: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted, marginTop: 3 },
  rowAmount: { fontFamily: Fonts.displaySemi, fontSize: 15, color: Colors.textMain, fontVariant: ['tabular-nums'] },
  previewCard: { backgroundColor: Colors.bgMain, borderRadius: Radii.lg, padding: 18, alignItems: 'center', marginBottom: 18 },
  previewAmt: { fontFamily: Fonts.displayBold, fontSize: 28, color: Colors.textMain, marginTop: 4, fontVariant: ['tabular-nums'] },
  previewSub: { fontFamily: Fonts.medium, fontSize: 12.5, color: Colors.textMuted, marginTop: 5, textAlign: 'center', fontVariant: ['tabular-nums'] },
  summaryBox: { backgroundColor: Colors.bgMain, borderRadius: Radii.lg, padding: 18, marginBottom: 18, gap: 6 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4, gap: 12 },
  summaryKey: { fontFamily: Fonts.medium, fontSize: 13.5, color: Colors.textMuted },
  summaryVal: { fontFamily: Fonts.semi, fontSize: 14, color: Colors.textMain, fontVariant: ['tabular-nums'], textAlign: 'right', flexShrink: 1 },
  summaryTotalRow: { marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border },
  summaryTotalLabel: { fontFamily: Fonts.semi, fontSize: 15, color: Colors.textMain },
  summaryTotalAmt: { fontFamily: Fonts.displayBold, fontSize: 24, color: Colors.success, fontVariant: ['tabular-nums'] },
  liquidityBanner: {
    backgroundColor: Colors.bgMain,
    borderRadius: Radii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: 16,
    gap: 6,
  },
  liquidityBannerDanger: {
    backgroundColor: Colors.dangerSoft,
    borderColor: '#FECACA',
  },
  liquidityTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  liquidityLabel: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  liquidityVal: {
    fontFamily: Fonts.displaySemi,
    fontSize: 15.5,
    color: Colors.success,
    fontVariant: ['tabular-nums'],
  },
  liquidityWarnRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liquidityWarnText: { flex: 1, fontFamily: Fonts.semi, fontSize: 12.5, color: Colors.danger, lineHeight: 17 },
});
