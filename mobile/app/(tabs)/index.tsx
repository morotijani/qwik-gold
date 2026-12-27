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
import { LedgerTransaction } from '../../src/types';

interface VaultStatus {
  company_owned: { balls_grams: number; refined_grams: number };
  keeper_held: { balls_grams: number; refined_grams: number };
  total_physical_grams_in_safe: number;
}

export default function DashboardScreen() {
  const { settings, isAdmin, isSalesperson, showToast } = useApp();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cashBalance, setCashBalance] = useState(0);
  const [vault, setVault] = useState<VaultStatus | null>(null);
  const [recentTx, setRecentTx] = useState<LedgerTransaction[]>([]);

  // Inject Capital Modal
  const [injectVisible, setInjectVisible] = useState(false);
  const [injectAmount, setInjectAmount] = useState('');
  const [injectDesc, setInjectDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Withdraw Capital Modal
  const [withdrawVisible, setWithdrawVisible] = useState(false);
  const [withdrawMode, setWithdrawMode] = useState<'partial' | 'all'>('partial');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawDesc, setWithdrawDesc] = useState('');

  const loadData = useCallback(async (isRefresh = false) => {
    if (isSalesperson) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [cap, vaultData, hist] = await Promise.all([
        api.get<{ available_cash_ghs: number }>('/capital/balance.php'),
        api.get<VaultStatus>('/vault/status.php'),
        api.get<{ transactions: LedgerTransaction[] }>('/ledger/history.php?limit=8'),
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
  }, [isSalesperson, showToast]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  if (isSalesperson) {
    return <Redirect href="/(tabs)/calculator" />;
  }

  const companyTotal = (vault?.company_owned.balls_grams || 0) + (vault?.company_owned.refined_grams || 0);
  const keeperTotal = (vault?.keeper_held.balls_grams || 0) + (vault?.keeper_held.refined_grams || 0);

  const handleInjectCapital = async () => {
    const amount = parseFloat(injectAmount);
    if (isNaN(amount) || amount <= 0) {
      showToast('Enter a valid amount greater than 0', 'error');
      return;
    }
    if (!injectDesc.trim()) {
      showToast('Enter a source description', 'error');
      return;
    }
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
      if (isNaN(amount) || amount <= 0) {
        showToast('Enter a valid withdrawal amount', 'error');
        return;
      }
      if (amount > cashBalance + 0.001) {
        showToast(`Cannot exceed available capital (${formatGHS(cashBalance)})`, 'error');
        return;
      }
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

  if (loading) {
    return <LoadingView label="Loading executive overview..." />;
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={Colors.primary} />}
    >
      {/* Hero Banner */}
      <Card style={styles.heroCard}>
        <View style={styles.heroBadgeRow}>
          <Badge label="Executive Overview" icon="dashboard" color={Colors.primary} bg={Colors.primarySoft} />
          <Badge
            label={settings.calculation_formula === 'nwdgc' ? 'NWDGC' : 'Mayrocy'}
            color={Colors.success}
            bg={Colors.successSoft}
          />
        </View>
        <Text style={styles.heroTitle}>Welcome back to {settings.company_name || 'Qwik Gold'}</Text>
        <Text style={styles.heroSubtitle}>Live liquidity, physical gold vault inventory, and recent ledger activity.</Text>
        {isAdmin && (
          <View style={styles.heroActions}>
            <AppButton
              title="Inject Capital"
              icon="payments"
              compact
              onPress={() => setInjectVisible(true)}
              style={{ flex: 1 }}
            />
            <AppButton
              title="Withdraw"
              icon="account-balance-wallet"
              variant="outline"
              compact
              onPress={() => setWithdrawVisible(true)}
              style={{ flex: 1 }}
            />
          </View>
        )}
      </Card>

      {/* Liquidity Card */}
      <Card style={styles.liquidityCard}>
        <View style={styles.metricTop}>
          <View style={[styles.iconBox, { backgroundColor: Colors.successSoft }]}>
            <MaterialIcons name="account-balance" size={22} color={Colors.success} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.metricLabel}>Available Liquidity</Text>
            <Text style={[styles.metricValue, { color: Colors.success }]}>{formatGHS(cashBalance)}</Text>
          </View>
        </View>
      </Card>

      {/* Vault Split Grid */}
      <View style={styles.gridRow}>
        <Card style={[styles.gridCard, { flex: 1 }]}>
          <View style={[styles.iconBox, { backgroundColor: Colors.warningSoft, marginBottom: 10 }]}>
            <MaterialIcons name="diamond" size={20} color={Colors.gold} />
          </View>
          <Text style={styles.metricLabel}>Company Vault</Text>
          <Text style={styles.gridValue}>{formatNum(companyTotal)} g</Text>
          <Text style={styles.gridMeta}>
            Refined: {formatNum(vault?.company_owned.refined_grams)}g{'\n'}
            Balls: {formatNum(vault?.company_owned.balls_grams)}g
          </Text>
        </Card>

        <Card style={[styles.gridCard, { flex: 1 }]}>
          <View style={[styles.iconBox, { backgroundColor: Colors.infoSoft, marginBottom: 10 }]}>
            <MaterialIcons name="inventory-2" size={20} color={Colors.primary} />
          </View>
          <Text style={styles.metricLabel}>Keeper Held</Text>
          <Text style={styles.gridValue}>{formatNum(keeperTotal)} g</Text>
          <Text style={styles.gridMeta}>
            Refined: {formatNum(vault?.keeper_held.refined_grams)}g{'\n'}
            Balls: {formatNum(vault?.keeper_held.balls_grams)}g
          </Text>
        </Card>
      </View>

      {/* Quick Shortcuts */}
      <SectionTitle title="Quick Operations" />
      <View style={styles.shortcutsRow}>
        {[
          { label: 'Calculator', icon: 'calculate' as const, color: Colors.primary, bg: Colors.primarySoft, path: '/(tabs)/calculator' },
          { label: 'Walk-In Buy', icon: 'add-shopping-cart' as const, color: Colors.success, bg: Colors.successSoft, path: '/(tabs)/purchases' },
          { label: 'Vault & Sell', icon: 'menu-book' as const, color: Colors.gold, bg: Colors.warningSoft, path: '/ledger' },
          { label: 'Loans', icon: 'account-balance-wallet' as const, color: '#7C3AED', bg: '#EDE9FE', path: '/loans' },
        ].map((item) => (
          <TouchableOpacity
            key={item.label}
            style={styles.shortcutTile}
            activeOpacity={0.75}
            onPress={() => router.push(item.path as any)}
          >
            <View style={[styles.shortcutIcon, { backgroundColor: item.bg }]}>
              <MaterialIcons name={item.icon} size={22} color={item.color} />
            </View>
            <Text style={styles.shortcutLabel} numberOfLines={1}>
              {item.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Recent Activity */}
      <SectionTitle
        title="Recent Activity"
        subtitle="Latest capital ledger movements"
        right={
          <TouchableOpacity onPress={() => router.push('/transactions')}>
            <Text style={styles.linkText}>View All</Text>
          </TouchableOpacity>
        }
      />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {recentTx.length === 0 ? (
          <EmptyState icon="receipt-long" title="No ledger transactions yet" />
        ) : (
          recentTx.map((tx, idx) => {
            const meta = txTypeDisplay(tx.type);
            const amt = Number(tx.amount_ghs) || 0;
            return (
              <View
                key={tx.id}
                style={[styles.txRow, idx < recentTx.length - 1 && styles.txDivider]}
              >
                <View style={{ flex: 1 }}>
                  <Badge label={meta.label} color={meta.color} bg={meta.bg} />
                  {tx.description ? (
                    <Text style={styles.txDesc} numberOfLines={1}>
                      {tx.description}
                    </Text>
                  ) : null}
                  <Text style={styles.txDate}>{formatDateTime(tx.date)}</Text>
                </View>
                <Text style={[styles.txAmount, { color: amt >= 0 ? Colors.success : Colors.danger }]}>
                  {amt >= 0 ? '+' : ''}
                  {formatGHS(amt)}
                </Text>
              </View>
            );
          })
        )}
      </Card>

      {/* Inject Capital Modal */}
      <SheetModal visible={injectVisible} title="Inject Office Capital" onClose={() => setInjectVisible(false)}>
        <InputField
          label="Amount (GHS)"
          required
          keyboardType="decimal-pad"
          placeholder="e.g. 50000"
          suffix="GHS"
          value={injectAmount}
          onChangeText={setInjectAmount}
        />
        <InputField
          label="Source / Description"
          required
          placeholder="e.g. Director Cash Injection"
          value={injectDesc}
          onChangeText={setInjectDesc}
        />
        <AppButton
          title="Confirm Capital Injection"
          icon="payments"
          variant="success"
          loading={submitting}
          onPress={handleInjectCapital}
        />
      </SheetModal>

      {/* Withdraw Capital Modal */}
      <SheetModal visible={withdrawVisible} title="Withdraw Office Capital" onClose={() => setWithdrawVisible(false)}>
        <View style={styles.availBanner}>
          <Text style={styles.availBannerLabel}>Available Cash Balance</Text>
          <Text style={styles.availBannerVal}>{formatGHS(cashBalance)}</Text>
        </View>
        <SegmentedControl
          value={withdrawMode}
          onChange={setWithdrawMode}
          options={[
            { label: 'Partial Amount', value: 'partial' },
            { label: 'Clear All Capital', value: 'all' },
          ]}
          style={{ marginBottom: 16 }}
        />
        {withdrawMode === 'partial' && (
          <InputField
            label="Withdrawal Amount (GHS)"
            required
            keyboardType="decimal-pad"
            placeholder="0.00"
            suffix="GHS"
            value={withdrawAmount}
            onChangeText={setWithdrawAmount}
          />
        )}
        <InputField
          label="Reason / Description"
          placeholder={withdrawMode === 'all' ? 'Full Capital Withdrawal (Clear)' : 'e.g. Bank Deposit / Owner Draw'}
          value={withdrawDesc}
          onChangeText={setWithdrawDesc}
        />
        <AppButton
          title={withdrawMode === 'all' ? 'Clear All Capital' : 'Withdraw Amount'}
          icon="payments"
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
  content: { padding: 16, paddingBottom: 36, gap: 14 },
  heroCard: { padding: 18 },
  heroBadgeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  heroTitle: { fontSize: 20, fontWeight: '800', color: Colors.textMain, letterSpacing: -0.3 },
  heroSubtitle: { fontSize: 13, color: Colors.textMuted, marginTop: 4, lineHeight: 18 },
  heroActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  liquidityCard: { padding: 16 },
  metricTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  iconBox: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  metricLabel: { fontSize: 12, fontWeight: '700', color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.4 },
  metricValue: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, marginTop: 2 },
  gridRow: { flexDirection: 'row', gap: 12 },
  gridCard: { padding: 14 },
  gridValue: { fontSize: 20, fontWeight: '800', color: Colors.textMain, marginTop: 3 },
  gridMeta: { fontSize: 12, color: Colors.textMuted, marginTop: 6, lineHeight: 17 },
  shortcutsRow: { flexDirection: 'row', gap: 10 },
  shortcutTile: {
    flex: 1,
    backgroundColor: Colors.bgPanel,
    borderRadius: Radii.lg,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  shortcutIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  shortcutLabel: { fontSize: 11.5, fontWeight: '700', color: Colors.textMain },
  linkText: { fontSize: 13, fontWeight: '700', color: Colors.primary },
  txRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, gap: 10 },
  txDivider: { borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  txDesc: { fontSize: 13, fontWeight: '600', color: Colors.textMain, marginTop: 5 },
  txDate: { fontSize: 11.5, color: Colors.textLight, marginTop: 3 },
  txAmount: { fontSize: 14.5, fontWeight: '800' },
  availBanner: {
    backgroundColor: Colors.successSoft,
    padding: 14,
    borderRadius: Radii.md,
    alignItems: 'center',
    marginBottom: 16,
  },
  availBannerLabel: { fontSize: 12, fontWeight: '700', color: Colors.success, textTransform: 'uppercase' },
  availBannerVal: { fontSize: 22, fontWeight: '800', color: Colors.success, marginTop: 2 },
});
