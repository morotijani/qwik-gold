// app/(tabs)/index.tsx
import React, { useCallback, useState } from 'react';
import {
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
        <RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={Colors.primary} />
      }
    >
      {/* Clean Greeting */}
      <View style={styles.greetingRow}>
        <View>
          <Text style={styles.greetingSub}>Good day, {firstName}</Text>
          <Text style={styles.greetingTitle}>Executive Overview</Text>
        </View>
        <TouchableOpacity style={styles.profilePill} onPress={() => router.push('/profile')}>
          <Text style={styles.profileInitial}>{(user?.name || 'U').charAt(0).toUpperCase()}</Text>
        </TouchableOpacity>
      </View>

      {/* Signature Dark Navy Liquidity Hero Card */}
      <View style={styles.heroBalanceCard}>
        <View style={styles.heroTopRow}>
          <Text style={styles.heroLabel}>Available Liquidity</Text>
          <View style={styles.standardChip}>
            <Text style={styles.standardChipText}>
              {settings.calculation_formula === 'nwdgc' ? 'NWDGC' : 'Mayrocy'} · {settings.purity_discount_percent ?? 0.7}%
            </Text>
          </View>
        </View>

        <Text style={styles.heroBalance}>{formatGHS(cashBalance)}</Text>

        {isAdmin && (
          <View style={styles.heroActionRow}>
            <TouchableOpacity
              activeOpacity={0.82}
              style={styles.heroPrimaryBtn}
              onPress={() => setInjectVisible(true)}
            >
              <MaterialIcons name="add" size={18} color={Colors.white} />
              <Text style={styles.heroPrimaryBtnText}>Inject Capital</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.82}
              style={styles.heroGhostBtn}
              onPress={() => setWithdrawVisible(true)}
            >
              <MaterialIcons name="south-west" size={16} color={Colors.white} />
              <Text style={styles.heroGhostBtnText}>Withdraw</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Quick Actions */}
      <View style={styles.actionsRow}>
        {[
          { label: 'Calculator', icon: 'calculate' as const, color: Colors.primary, bg: Colors.primarySoft, path: '/(tabs)/calculator' },
          { label: 'Buy Gold', icon: 'add-shopping-cart' as const, color: Colors.success, bg: Colors.successSoft, path: '/(tabs)/purchases' },
          { label: 'Vault', icon: 'diamond' as const, color: Colors.goldBright, bg: Colors.goldSoft, path: '/ledger' },
          { label: 'Loans', icon: 'account-balance-wallet' as const, color: Colors.purple, bg: Colors.purpleSoft, path: '/loans' },
        ].map((item) => (
          <TouchableOpacity
            key={item.label}
            style={styles.quickBtn}
            activeOpacity={0.75}
            onPress={() => router.push(item.path as any)}
          >
            <View style={[styles.quickIcon, { backgroundColor: item.bg }]}>
              <MaterialIcons name={item.icon} size={22} color={item.color} />
            </View>
            <Text style={styles.quickLabel}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Physical Gold Vault Cards */}
      <SectionTitle
        title="Physical Vault"
        right={
          <TouchableOpacity onPress={() => router.push('/ledger')}>
            <Text style={styles.seeAll}>Manage</Text>
          </TouchableOpacity>
        }
      />
      <View style={styles.vaultRow}>
        <Card style={styles.vaultCard}>
          <View style={styles.vaultHead}>
            <View style={[styles.vaultIcon, { backgroundColor: Colors.goldSoft }]}>
              <MaterialIcons name="diamond" size={18} color={Colors.goldBright} />
            </View>
            <Text style={styles.vaultName}>Company Vault</Text>
          </View>
          <Text style={styles.vaultGrams}>{formatNum(companyTotal)} g</Text>
          <View style={styles.vaultFooter}>
            <Text style={styles.vaultLine}>Refined · {formatNum(vault?.company_owned.refined_grams)}g</Text>
            <Text style={styles.vaultLine}>Balls · {formatNum(vault?.company_owned.balls_grams)}g</Text>
          </View>
        </Card>

        <Card style={styles.vaultCard}>
          <View style={styles.vaultHead}>
            <View style={[styles.vaultIcon, { backgroundColor: Colors.primarySoft }]}>
              <MaterialIcons name="inventory-2" size={18} color={Colors.primary} />
            </View>
            <Text style={styles.vaultName}>Keeper Held</Text>
          </View>
          <Text style={styles.vaultGrams}>{formatNum(keeperTotal)} g</Text>
          <View style={styles.vaultFooter}>
            <Text style={styles.vaultLine}>Refined · {formatNum(vault?.keeper_held.refined_grams)}g</Text>
            <Text style={styles.vaultLine}>Balls · {formatNum(vault?.keeper_held.balls_grams)}g</Text>
          </View>
        </Card>
      </View>

      {/* Clean Minimal Recent Activity */}
      <SectionTitle
        title="Recent Activity"
        right={
          <TouchableOpacity onPress={() => router.push('/transactions')}>
            <Text style={styles.seeAll}>See All</Text>
          </TouchableOpacity>
        }
      />
      <Card style={{ paddingVertical: 4, paddingHorizontal: 16 }}>
        {recentTx.length === 0 ? (
          <EmptyState icon="receipt-long" title="No activity yet" />
        ) : (
          recentTx.map((tx, idx) => {
            const meta = txTypeDisplay(tx.type);
            const amt = Number(tx.amount_ghs) || 0;
            const isPositive = amt >= 0;
            return (
              <View
                key={tx.id}
                style={[styles.txRow, idx < recentTx.length - 1 && styles.txDivider]}
              >
                <View style={[styles.txAvatar, { backgroundColor: isPositive ? Colors.successSoft : Colors.dangerSoft }]}>
                  <MaterialIcons
                    name={isPositive ? 'south-west' : 'north-east'}
                    size={17}
                    color={isPositive ? Colors.success : Colors.danger}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.txTitle} numberOfLines={1}>
                    {tx.description || meta.label}
                  </Text>
                  <Text style={styles.txSub}>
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
          variant="success"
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
          icon="south-west"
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
  content: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 36, gap: 18 },
  greetingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greetingSub: { fontFamily: Fonts.medium, fontSize: 13.5, color: Colors.textMuted },
  greetingTitle: { fontFamily: Fonts.displayBold, fontSize: 22, color: Colors.textMain, letterSpacing: -0.4, marginTop: 2 },
  profilePill: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.bgDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInitial: { fontFamily: Fonts.displayBold, fontSize: 16, color: Colors.white },

  heroBalanceCard: {
    backgroundColor: Colors.bgDark,
    borderRadius: Radii.xl,
    padding: 22,
    ...Shadows.elevated,
  },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroLabel: { fontFamily: Fonts.medium, fontSize: 13, color: 'rgba(255,255,255,0.7)' },
  standardChip: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  standardChipText: { fontFamily: Fonts.semi, fontSize: 11, color: '#FDE68A' },
  heroBalance: {
    fontFamily: Fonts.displayBold,
    fontSize: 32,
    color: Colors.white,
    letterSpacing: -0.8,
    marginTop: 10,
    fontVariant: ['tabular-nums'],
  },
  heroActionRow: { flexDirection: 'row', gap: 10, marginTop: 20 },
  heroPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingVertical: 11,
    borderRadius: Radii.md,
  },
  heroPrimaryBtnText: { fontFamily: Fonts.semi, fontSize: 13.5, color: Colors.white },
  heroGhostBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 11,
    borderRadius: Radii.md,
  },
  heroGhostBtnText: { fontFamily: Fonts.semi, fontSize: 13.5, color: Colors.white },

  actionsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  quickBtn: { flex: 1, alignItems: 'center', gap: 8 },
  quickIcon: {
    width: 54,
    height: 54,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.card,
  },
  quickLabel: { fontFamily: Fonts.semi, fontSize: 12, color: Colors.textSecondary },

  seeAll: { fontFamily: Fonts.semi, fontSize: 13, color: Colors.primary },
  vaultRow: { flexDirection: 'row', gap: 12 },
  vaultCard: { flex: 1, padding: 16 },
  vaultHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  vaultIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  vaultName: { fontFamily: Fonts.semi, fontSize: 13, color: Colors.textSecondary, flex: 1 },
  vaultGrams: {
    fontFamily: Fonts.displayBold,
    fontSize: 22,
    color: Colors.textMain,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
  },
  vaultFooter: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.divider, gap: 3 },
  vaultLine: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.textMuted },

  txRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 12 },
  txDivider: { borderBottomWidth: 1, borderBottomColor: Colors.divider },
  txAvatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  txTitle: { fontFamily: Fonts.semi, fontSize: 14, color: Colors.textMain },
  txSub: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  txAmount: { fontFamily: Fonts.displaySemi, fontSize: 15, fontVariant: ['tabular-nums'] },

  availBox: {
    backgroundColor: Colors.successSoft,
    padding: 16,
    borderRadius: Radii.md,
    alignItems: 'center',
    marginBottom: 16,
  },
  availLabel: { fontFamily: Fonts.semi, fontSize: 12, color: Colors.success },
  availVal: { fontFamily: Fonts.displayBold, fontSize: 24, color: Colors.success, marginTop: 4 },
});
