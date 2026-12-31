// app/(tabs)/index.tsx
import React, { useCallback, useState } from 'react';
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../../src/context/AppContext';
import { api } from '../../src/lib/api';
import { formatDateTime, formatGHS, formatNum, txTypeDisplay } from '../../src/lib/format';
import {
  AppButton,
  Card,
  EmptyState,
  InputField,
  LoadingView,
  SectionTitle,
  SegmentedControl,
  SheetModal,
} from '../../src/components/UI';
import { Colors, Fonts, Radii, Shadows } from '../../src/theme';
import { LedgerTransaction } from '../../src/types';

const WHITE_EMBLEM = require('../../assets/images/splash-emblem-white.png');

interface VaultStatus {
  company_owned: { balls_grams: number; refined_grams: number };
  keeper_held: { balls_grams: number; refined_grams: number };
  total_physical_grams_in_safe: number;
}

export default function DashboardScreen() {
  const { user, hasSeenOnboarding, settings, isAdmin, isSalesperson, showToast } = useApp();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cashBalance, setCashBalance] = useState(0);
  const [vault, setVault] = useState<VaultStatus | null>(null);
  const [recentTx, setRecentTx] = useState<LedgerTransaction[]>([]);

  const [injectVisible, setInjectVisible] = useState(false);
  const [injectAmount, setInjectAmount] = useState('');
  const [injectDesc, setInjectDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [withdrawVisible, setWithdrawVisible] = useState(false);
  const [withdrawMode, setWithdrawMode] = useState<'partial' | 'all'>('partial');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawDesc, setWithdrawDesc] = useState('');

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (!user || isSalesperson) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const [cap, vaultData, hist] = await Promise.all([
          api.get<{ available_cash_ghs: number }>('/capital/balance.php'),
          api.get<VaultStatus>('/vault/status.php'),
          api.get<{ transactions: LedgerTransaction[] }>('/ledger/history.php?limit=6'),
        ]);
        setCashBalance(Number(cap?.available_cash_ghs) || 0);
        setVault(vaultData);
        setRecentTx((hist?.transactions || []).slice(0, 6));
      } catch (err: any) {
        showToast(err?.message || 'Failed to load dashboard', 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, isSalesperson, showToast]
  );

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  if (!user) {
    return <Redirect href={hasSeenOnboarding ? '/welcome' : '/onboarding'} />;
  }

  if (isSalesperson) {
    return <Redirect href="/(tabs)/calculator" />;
  }

  const companyTotal = (vault?.company_owned.balls_grams || 0) + (vault?.company_owned.refined_grams || 0);
  const keeperTotal = (vault?.keeper_held.balls_grams || 0) + (vault?.keeper_held.refined_grams || 0);

  const handleInjectCapital = async () => {
    const amount = parseFloat(injectAmount);
    if (isNaN(amount) || amount <= 0) return showToast('Enter a valid amount greater than 0', 'error');
    if (!injectDesc.trim()) return showToast('Enter a source description', 'error');
    setSubmitting(true);
    try {
      await api.post('/capital/inject.php', {
        amount_ghs: amount,
        source_description: injectDesc.trim(),
      });
      showToast('Capital injected successfully', 'success');
      setInjectVisible(false);
      setInjectAmount('');
      setInjectDesc('');
      loadData(true);
    } catch (err: any) {
      showToast(err?.message || 'Failed to inject capital', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdrawCapital = async () => {
    const payload: Record<string, any> = { mode: withdrawMode };
    if (withdrawMode === 'partial') {
      const amount = parseFloat(withdrawAmount);
      if (isNaN(amount) || amount <= 0) return showToast('Enter a valid withdrawal amount', 'error');
      if (amount > cashBalance + 0.001) return showToast(`Cannot exceed available balance (${formatGHS(cashBalance)})`, 'error');
      payload.amount_ghs = amount;
      payload.description = withdrawDesc.trim() || 'Partial Capital Withdrawal';
    } else {
      payload.description = withdrawDesc.trim() || 'Full Capital Withdrawal (Clear)';
    }

    setSubmitting(true);
    try {
      await api.post('/capital/withdraw_all.php', payload);
      showToast('Capital withdrawn successfully', 'success');
      setWithdrawVisible(false);
      setWithdrawAmount('');
      setWithdrawDesc('');
      loadData(true);
    } catch (err: any) {
      showToast(err?.message || 'Withdrawal failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingView label="Loading overview..." />;

  const firstName = (user?.name || 'there').split(' ')[0];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={Colors.cobalt} />
      }
    >
      {/* PayPal-Style Minimal Top Greeting */}
      <View style={styles.greetingRow}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => router.push('/profile')}
          style={styles.profileRow}
        >
          <View style={styles.profileCircle}>
            <Text style={styles.profileInitial}>{(user?.name || 'U').charAt(0).toUpperCase()}</Text>
          </View>
          <View>
            <Text style={styles.greetingSub}>Good day, {firstName}</Text>
            <Text style={styles.greetingTitle}>Overview</Text>
          </View>
        </TouchableOpacity>

        {isAdmin && (
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={() => router.push('/settings')}
            style={styles.iconCircleBtn}
          >
            <MaterialIcons name="tune" size={20} color={Colors.textMain} />
          </TouchableOpacity>
        )}
      </View>

      {/* PayPal Signature Pure-White Balance Card */}
      <Card style={styles.balanceCard}>
        <View style={styles.balanceTopRow}>
          <View style={styles.balanceBrandRow}>
            <View style={styles.miniCobaltMark}>
              <Image source={WHITE_EMBLEM} style={{ width: 21, height: 21 }} resizeMode="contain" />
            </View>
            <Text style={styles.balanceLabel}>Office balance</Text>
          </View>
          <View style={styles.standardPill}>
            <Text style={styles.standardPillText}>
              {settings.calculation_formula === 'nwdgc' ? 'NWDGC' : 'Mayrocy'} · {settings.purity_discount_percent ?? 0.7}%
            </Text>
          </View>
        </View>

        <Text style={styles.balanceAmount} numberOfLines={1} adjustsFontSizeToFit>
          {formatGHS(cashBalance)}
        </Text>
        <Text style={styles.balanceCaption}>Available cash liquidity</Text>

        {isAdmin && (
          <View style={styles.balanceActions}>
            <TouchableOpacity
              activeOpacity={0.82}
              style={styles.pillPrimaryBtn}
              onPress={() => setInjectVisible(true)}
            >
              <Text style={styles.pillPrimaryText}>Inject</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.82}
              style={styles.pillSecondaryBtn}
              onPress={() => setWithdrawVisible(true)}
            >
              <Text style={styles.pillSecondaryText}>Withdraw</Text>
            </TouchableOpacity>
          </View>
        )}
      </Card>

      {/* PayPal-Style Circular Quick Actions */}
      <View style={styles.actionsRow}>
        {[
          { label: 'Calculate', icon: 'calculate' as const, color: Colors.cobalt, path: '/(tabs)/calculator' },
          { label: 'Buy Gold', icon: 'add-shopping-cart' as const, color: Colors.success, path: '/(tabs)/purchases' },
          { label: 'Vault', icon: 'diamond' as const, color: Colors.goldBright, path: '/ledger' },
          { label: 'Loans', icon: 'account-balance-wallet' as const, color: Colors.textMain, path: '/loans' },
        ].map((item) => (
          <TouchableOpacity
            key={item.label}
            style={styles.quickBtn}
            activeOpacity={0.76}
            onPress={() => router.push(item.path as any)}
          >
            <View style={styles.quickCircle}>
              <MaterialIcons name={item.icon} size={23} color={item.color} />
            </View>
            <Text style={styles.quickLabel}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Unified Clean Physical Vault Card */}
      <SectionTitle
        title="Physical vault"
        right={
          <TouchableOpacity onPress={() => router.push('/ledger')} hitSlop={8}>
            <Text style={styles.seeAll}>Manage</Text>
          </TouchableOpacity>
        }
      />
      <Card style={styles.listCard}>
        <TouchableOpacity
          activeOpacity={0.74}
          onPress={() => router.push('/ledger')}
          style={[styles.vaultRow, styles.insetDivider]}
        >
          <View style={[styles.rowCircleIcon, { backgroundColor: Colors.goldSoft }]}>
            <MaterialIcons name="diamond" size={20} color={Colors.goldBright} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Company Vault</Text>
            <Text style={styles.rowSub}>
              Refined {formatNum(vault?.company_owned.refined_grams)}g · Balls {formatNum(vault?.company_owned.balls_grams)}g
            </Text>
          </View>
          <Text style={styles.vaultGramsVal}>{formatNum(companyTotal)} g</Text>
          <MaterialIcons name="chevron-right" size={20} color={Colors.textLight} />
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.74}
          onPress={() => router.push('/keepers')}
          style={styles.vaultRow}
        >
          <View style={[styles.rowCircleIcon, { backgroundColor: Colors.primarySoft }]}>
            <MaterialIcons name="inventory-2" size={20} color={Colors.cobalt} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Keeper Held</Text>
            <Text style={styles.rowSub}>
              Refined {formatNum(vault?.keeper_held.refined_grams)}g · Balls {formatNum(vault?.keeper_held.balls_grams)}g
            </Text>
          </View>
          <Text style={styles.vaultGramsVal}>{formatNum(keeperTotal)} g</Text>
          <MaterialIcons name="chevron-right" size={20} color={Colors.textLight} />
        </TouchableOpacity>
      </Card>

      {/* PayPal-Style Clean Activity List */}
      <SectionTitle
        title="Recent activity"
        right={
          <TouchableOpacity onPress={() => router.push('/transactions')} hitSlop={8}>
            <Text style={styles.seeAll}>See all</Text>
          </TouchableOpacity>
        }
      />
      <Card style={styles.listCard}>
        {recentTx.length === 0 ? (
          <EmptyState icon="receipt-long" title="No recent activity" />
        ) : (
          recentTx.map((tx, idx) => {
            const meta = txTypeDisplay(tx.type);
            const amt = Number(tx.amount_ghs) || 0;
            const isPositive = amt >= 0;
            return (
              <View
                key={tx.id}
                style={[styles.txRow, idx < recentTx.length - 1 && styles.insetDivider]}
              >
                <View style={[styles.rowCircleIcon, { backgroundColor: isPositive ? Colors.successSoft : Colors.bgSubtle }]}>
                  <MaterialIcons
                    name={isPositive ? 'south-west' : 'north-east'}
                    size={18}
                    color={isPositive ? Colors.success : Colors.textMain}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {tx.description || meta.label}
                  </Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {meta.label} · {formatDateTime(tx.date)}
                  </Text>
                </View>
                <Text style={[styles.txAmount, { color: isPositive ? Colors.success : Colors.textMain }]}>
                  {isPositive ? '+' : ''}
                  {formatGHS(amt, 0)}
                </Text>
              </View>
            );
          })
        )}
      </Card>

      {/* Inject Modal */}
      <SheetModal visible={injectVisible} title="Inject Office Capital" onClose={() => setInjectVisible(false)}>
        <InputField
          label="Amount"
          required
          keyboardType="decimal-pad"
          placeholder="0.00"
          suffix="GHS"
          value={injectAmount}
          onChangeText={setInjectAmount}
        />
        <InputField
          label="Source Description"
          required
          placeholder="e.g. Director Cash Injection"
          value={injectDesc}
          onChangeText={setInjectDesc}
        />
        <AppButton
          title="Confirm Injection"
          icon="check"
          variant="primary"
          loading={submitting}
          onPress={handleInjectCapital}
        />
      </SheetModal>

      {/* Withdraw Modal */}
      <SheetModal visible={withdrawVisible} title="Withdraw Capital" onClose={() => setWithdrawVisible(false)}>
        <View style={styles.availBox}>
          <Text style={styles.availLabel}>Available Balance</Text>
          <Text style={styles.availVal}>{formatGHS(cashBalance)}</Text>
        </View>
        <SegmentedControl
          value={withdrawMode}
          onChange={setWithdrawMode}
          options={[
            { label: 'Partial Amount', value: 'partial' },
            { label: 'Clear All', value: 'all' },
          ]}
          style={{ marginBottom: 16 }}
        />
        {withdrawMode === 'partial' && (
          <InputField
            label="Withdrawal Amount"
            required
            keyboardType="decimal-pad"
            placeholder="0.00"
            suffix="GHS"
            value={withdrawAmount}
            onChangeText={setWithdrawAmount}
          />
        )}
        <InputField
          label="Description"
          placeholder={withdrawMode === 'all' ? 'Full Capital Withdrawal (Clear)' : 'e.g. Bank deposit'}
          value={withdrawDesc}
          onChangeText={setWithdrawDesc}
        />
        <AppButton
          title={withdrawMode === 'all' ? 'Clear All Capital' : 'Withdraw Amount'}
          variant="danger"
          loading={submitting}
          onPress={handleWithdrawCapital}
        />
      </SheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  content: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 40, gap: 18 },
  greetingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  profileCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.cobalt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInitial: { fontFamily: Fonts.displayBold, fontSize: 17, color: Colors.white },
  greetingSub: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.textMuted },
  greetingTitle: { fontFamily: Fonts.displayBold, fontSize: 21, color: Colors.textMain, letterSpacing: -0.4 },
  iconCircleBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.card,
  },

  // PayPal Pure-White Signature Balance Card
  balanceCard: {
    padding: 24,
    borderRadius: Radii.xl,
    ...Shadows.elevated,
  },
  balanceTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  balanceBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  miniCobaltMark: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: Colors.cobalt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceLabel: { fontFamily: Fonts.semi, fontSize: 14, color: Colors.textSecondary },
  standardPill: {
    backgroundColor: Colors.bgSubtle,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  standardPillText: { fontFamily: Fonts.semi, fontSize: 11.5, color: Colors.textSecondary },
  balanceAmount: {
    fontFamily: Fonts.displayBold,
    fontSize: 38,
    color: Colors.textMain,
    letterSpacing: -1.1,
    fontVariant: ['tabular-nums'],
  },
  balanceCaption: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 4,
  },
  balanceActions: { flexDirection: 'row', gap: 10, marginTop: 22 },
  pillPrimaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillPrimaryText: { fontFamily: Fonts.bold, fontSize: 14.5, color: Colors.white },
  pillSecondaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: Radii.pill,
    backgroundColor: Colors.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillSecondaryText: { fontFamily: Fonts.bold, fontSize: 14.5, color: Colors.textMain },

  // PayPal Circular Quick Actions
  actionsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 2 },
  quickBtn: { flex: 1, alignItems: 'center', gap: 8 },
  quickCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.card,
  },
  quickLabel: { fontFamily: Fonts.semi, fontSize: 12.5, color: Colors.textSecondary },

  seeAll: { fontFamily: Fonts.bold, fontSize: 13.5, color: Colors.primary },
  listCard: { paddingVertical: 4, paddingHorizontal: 18, borderRadius: Radii.xl },
  vaultRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 15, gap: 13 },
  txRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 13 },
  insetDivider: { borderBottomWidth: 1, borderBottomColor: Colors.divider },
  rowCircleIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: Fonts.semi, fontSize: 15, color: Colors.textMain },
  rowSub: { fontFamily: Fonts.regular, fontSize: 12.5, color: Colors.textMuted, marginTop: 2 },
  vaultGramsVal: {
    fontFamily: Fonts.displaySemi,
    fontSize: 15.5,
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
  },
  txAmount: { fontFamily: Fonts.displaySemi, fontSize: 15.5, fontVariant: ['tabular-nums'] },

  availBox: {
    backgroundColor: Colors.bgMain,
    padding: 18,
    borderRadius: Radii.lg,
    alignItems: 'center',
    marginBottom: 18,
  },
  availLabel: { fontFamily: Fonts.medium, fontSize: 12.5, color: Colors.textMuted },
  availVal: {
    fontFamily: Fonts.displayBold,
    fontSize: 26,
    color: Colors.textMain,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
});
