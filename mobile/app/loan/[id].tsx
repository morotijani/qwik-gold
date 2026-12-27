// app/loan/[id].tsx
import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../src/context/AppContext';
import { api } from '../../src/lib/api';
import { calculateGoldBalls, calculateRefinedGold } from '../../src/lib/goldMath';
import { formatDateTime, formatGHS, formatNum } from '../../src/lib/format';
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
import { GoldType, LoanItem, LoanSettlement } from '../../src/types';

export default function LoanDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { settings, showToast } = useApp();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loan, setLoan] = useState<LoanItem | null>(null);
  const [settlements, setSettlements] = useState<LoanSettlement[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Modals: 'cash' | 'gold' | 'collateral' | 'sell_collateral'
  const [activeModal, setActiveModal] = useState<null | 'cash' | 'gold' | 'collateral' | 'sell_collateral'>(null);
  const [cashAmount, setCashAmount] = useState('');
  const [comment, setComment] = useState('');

  // Gold Valuation fields
  const [gType, setGType] = useState<GoldType>('refined');
  const [gGrams, setGGrams] = useState('');
  const [gVol, setGVol] = useState('');
  const [gPrice, setGPrice] = useState('');

  const loadDetails = useCallback(async (isRefresh = false) => {
    if (!id) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get<{ loan: LoanItem; settlements: LoanSettlement[] }>(`/loans/details.php?loan_id=${id}`);
      setLoan(res.loan);
      setSettlements(Array.isArray(res.settlements) ? res.settlements : []);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load loan details', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id, showToast]);

  useFocusEffect(
    useCallback(() => {
      loadDetails();
    }, [loadDetails])
  );

  const goldCalc = useMemo(() => {
    if (gType === 'refined') {
      return calculateRefinedGold({
        grams: gGrams,
        volume: gVol,
        pricePerPound: gPrice,
        discountPercent: settings.purity_discount_percent,
        formula: settings.calculation_formula,
      });
    }
    return calculateGoldBalls(gGrams, gPrice);
  }, [gType, gGrams, gVol, gPrice, settings]);

  const openModal = (kind: 'cash' | 'gold' | 'collateral' | 'sell_collateral') => {
    setComment('');
    setCashAmount('');
    if (kind === 'collateral' || kind === 'sell_collateral') {
      setGType(loan?.collateral_gold_type || 'refined');
      setGGrams(String(loan?.collateral_weight || ''));
      setGVol(String(loan?.collateral_volume || ''));
      setGPrice('');
    } else {
      setGType('refined');
      setGGrams('');
      setGVol('');
      setGPrice('');
    }
    setActiveModal(kind);
  };

  const handleSubmitCash = async () => {
    if (!loan) return;
    const amt = parseFloat(cashAmount);
    if (isNaN(amt) || amt <= 0) return showToast('Enter valid payment amount', 'error');
    setSubmitting(true);
    try {
      await api.post('/loans/repay_cash.php', {
        loan_id: loan.id,
        amount_paid_ghs: amt,
        comment: comment.trim() || null,
      });
      showToast('Cash repayment applied!', 'success');
      setActiveModal(null);
      loadDetails(true);
    } catch (err: any) {
      showToast(err?.message || 'Repayment failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitGoldAction = async () => {
    if (!loan) return;
    const grams = parseFloat(gGrams);
    const price = parseFloat(gPrice);
    if (isNaN(grams) || grams <= 0 || isNaN(price) || price <= 0) {
      return showToast('Enter valid weight and price', 'error');
    }
    if (goldCalc.totalPayout <= 0) return showToast('Calculated gold value must be > 0', 'error');

    const basePayload: Record<string, any> = {
      loan_id: loan.id,
      customer_id: loan.customer_id,
      gold_type: gType,
      comment: comment.trim() || null,
    };

    if (gType === 'refined' && 'density' in goldCalc) {
      basePayload.volume = parseFloat(gVol) || null;
      basePayload.current_local_price = price;
      basePayload.pounds = goldCalc.pounds;
      basePayload.density = goldCalc.density;
      basePayload.karat = goldCalc.payableKarat;
    } else if ('totalBlades' in goldCalc) {
      basePayload.price_per_blade = price;
      basePayload.total_blades = goldCalc.totalBlades;
    }

    setSubmitting(true);
    try {
      if (activeModal === 'gold') {
        await api.post('/loans/offset.php', {
          ...basePayload,
          weight_grams: grams,
          gold_value_ghs: goldCalc.totalPayout,
        });
        showToast('Loan offset with gold!', 'success');
      } else if (activeModal === 'collateral') {
        await api.post('/loans/offset_collateral.php', {
          ...basePayload,
          grams_to_use: grams,
          agreed_value_ghs: goldCalc.totalPayout,
        });
        showToast('Loan offset with collateral!', 'success');
      } else if (activeModal === 'sell_collateral') {
        await api.post('/loans/sell_collateral_keep_loan.php', {
          ...basePayload,
          grams_to_use: grams,
          agreed_value_ghs: goldCalc.totalPayout,
        });
        showToast('Collateral purchased & loan converted to standard!', 'success');
      }
      setActiveModal(null);
      loadDetails(true);
    } catch (err: any) {
      showToast(err?.message || 'Action failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !loan) return <LoadingView label="Loading loan details..." />;

  const isActive = loan.status === 'active';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadDetails(true)} tintColor={Colors.primary} />}
    >
      <Card style={styles.heroCard}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={styles.uid}>{loan.loan_uid || `LN-${loan.id}`}</Text>
          <Badge
            label={loan.status.toUpperCase()}
            color={isActive ? Colors.warning : Colors.success}
            bg={isActive ? Colors.warningSoft : Colors.successSoft}
          />
        </View>
        <Text style={styles.custName}>{loan.customer_name}</Text>
        <Text style={styles.sub}>
          Issued {formatDateTime(loan.created_at)} {loan.issuer_name ? `by ${loan.issuer_name}` : ''}
        </Text>

        <View style={styles.principalRow}>
          <View>
            <Text style={styles.kpiLabel}>Remaining Principal</Text>
            <Text style={[styles.kpiVal, { color: isActive ? Colors.danger : Colors.success }]}>
              {formatGHS(loan.principal_amount)}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.kpiLabel}>Original Loan</Text>
            <Text style={styles.origVal}>{formatGHS(loan.original_principal || loan.principal_amount)}</Text>
          </View>
        </View>

        {loan.type === 'collateral' && (
          <View style={styles.colBox}>
            <Text style={styles.colTitle}>Collateral Held</Text>
            <Text style={styles.colText}>
              {(loan.collateral_gold_type || 'gold').toUpperCase()} · {formatNum(loan.collateral_weight, 4)} g
              {loan.collateral_volume ? ` · Vol: ${formatNum(loan.collateral_volume, 4)}` : ''}
            </Text>
          </View>
        )}
      </Card>

      {isActive && (
        <View style={styles.actionGrid}>
          <AppButton title="Repay Cash" icon="payments" variant="success" compact onPress={() => openModal('cash')} style={styles.actionBtn} />
          <AppButton title="Offset w/ Gold" icon="diamond" compact onPress={() => openModal('gold')} style={styles.actionBtn} />
          {loan.type === 'collateral' && (
            <>
              <AppButton title="Offset Collateral" icon="swap-horiz" variant="warning" compact onPress={() => openModal('collateral')} style={styles.actionBtn} />
              <AppButton title="Buy Collateral" icon="sell" variant="outline" compact onPress={() => openModal('sell_collateral')} style={styles.actionBtn} />
            </>
          )}
        </View>
      )}

      <SectionTitle title="Settlement History" subtitle={`${settlements.length} transaction(s)`} />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {settlements.length === 0 ? (
          <EmptyState icon="receipt-long" title="No settlements yet" />
        ) : (
          settlements.map((st, idx) => (
            <View key={st.id} style={[styles.stRow, idx < settlements.length - 1 && styles.divider]}>
              <View style={{ flex: 1 }}>
                <Badge label={st.settlement_type.replace('_', ' ').toUpperCase()} color={Colors.primary} bg={Colors.primarySoft} />
                <Text style={styles.stMeta}>
                  {formatGHS(st.principal_before)} &rarr; {formatGHS(st.principal_after)}
                </Text>
                {st.gold_grams_used ? (
                  <Text style={styles.stSub}>
                    Gold: {formatNum(st.gold_grams_used)} g ({st.gold_type})
                  </Text>
                ) : null}
                <Text style={styles.stDate}>{formatDateTime(st.created_at)}</Text>
              </View>
              <Text style={styles.stAmt}>{formatGHS(st.amount_paid)}</Text>
            </View>
          ))
        )}
      </Card>

      {/* REPAY CASH MODAL */}
      <SheetModal visible={activeModal === 'cash'} title="Cash Repayment" onClose={() => setActiveModal(null)}>
        <InputField
          label={`Amount Paid (Max ${formatGHS(loan.principal_amount)})`}
          required
          keyboardType="decimal-pad"
          placeholder="0.00"
          suffix="GHS"
          value={cashAmount}
          onChangeText={setCashAmount}
        />
        <InputField label="Comment" placeholder="Optional note" value={comment} onChangeText={setComment} />
        <AppButton title="Apply Cash Payment" icon="check-circle" variant="success" loading={submitting} onPress={handleSubmitCash} />
      </SheetModal>

      {/* GOLD / COLLATERAL ACTION MODAL */}
      <SheetModal
        visible={activeModal === 'gold' || activeModal === 'collateral' || activeModal === 'sell_collateral'}
        title={
          activeModal === 'gold'
            ? 'Offset Loan with Walk-In Gold'
            : activeModal === 'collateral'
            ? 'Offset Loan with Collateral'
            : 'Buy Collateral & Keep Loan'
        }
        onClose={() => setActiveModal(null)}
      >
        <SegmentedControl
          value={gType}
          onChange={setGType}
          options={[
            { label: 'Refined Gold', value: 'refined' },
            { label: 'Gold Balls', value: 'balls' },
          ]}
          style={{ marginBottom: 14 }}
        />
        <InputField label="Weight (Grams)" required keyboardType="decimal-pad" value={gGrams} onChangeText={setGGrams} suffix="g" />
        {gType === 'refined' && (
          <InputField label="Water Volume" required keyboardType="decimal-pad" value={gVol} onChangeText={setGVol} suffix="v" />
        )}
        <InputField
          label={gType === 'refined' ? 'Price (23kt / Pound)' : 'Price per Blade'}
          required
          keyboardType="decimal-pad"
          value={gPrice}
          onChangeText={setGPrice}
          suffix="GHS"
        />
        <View style={styles.previewCard}>
          <Text style={styles.kpiLabel}>Calculated Gold Value</Text>
          <Text style={{ fontSize: 22, fontWeight: '900', color: Colors.primary, marginTop: 4 }}>
            {formatGHS(goldCalc.totalPayout)}
          </Text>
          {gType === 'refined' && 'payableKarat' in goldCalc && (
            <Text style={styles.sub}>
              {goldCalc.pounds.toFixed(2)} lbs · Density {goldCalc.density.toFixed(2)} · {goldCalc.payableKarat.toFixed(2)} kt
            </Text>
          )}
        </View>
        {activeModal !== 'sell_collateral' && (
          <InputField label="Comment" placeholder="Optional note" value={comment} onChangeText={setComment} />
        )}
        <AppButton title="Confirm Transaction" icon="check-circle" loading={submitting} onPress={handleSubmitGoldAction} />
      </SheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  content: { padding: 16, paddingBottom: 36, gap: 14 },
  heroCard: { padding: 16 },
  uid: { fontSize: 12.5, fontWeight: '700', color: Colors.textMuted, fontFamily: 'monospace' },
  custName: { fontSize: 20, fontWeight: '800', color: Colors.textMain, marginTop: 4 },
  sub: { fontSize: 12, color: Colors.textMuted, marginTop: 3 },
  principalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: Colors.borderLight },
  kpiLabel: { fontSize: 11.5, fontWeight: '700', color: Colors.textMuted, textTransform: 'uppercase' },
  kpiVal: { fontSize: 22, fontWeight: '900', marginTop: 2 },
  origVal: { fontSize: 16, fontWeight: '700', color: Colors.textSecondary, marginTop: 4 },
  colBox: { marginTop: 12, backgroundColor: Colors.warningSoft, padding: 12, borderRadius: Radii.md },
  colTitle: { fontSize: 11.5, fontWeight: '800', color: Colors.gold, textTransform: 'uppercase' },
  colText: { fontSize: 13.5, fontWeight: '700', color: Colors.textMain, marginTop: 3 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionBtn: { flexGrow: 1, minWidth: '46%' },
  stRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, gap: 10 },
  divider: { borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  stMeta: { fontSize: 13.5, fontWeight: '700', color: Colors.textMain, marginTop: 5 },
  stSub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  stDate: { fontSize: 11.5, color: Colors.textLight, marginTop: 2 },
  stAmt: { fontSize: 15.5, fontWeight: '900', color: Colors.success },
  previewCard: { backgroundColor: Colors.bgMain, borderRadius: Radii.md, padding: 14, alignItems: 'center', marginBottom: 14, borderWidth: 1, borderColor: Colors.border },
});
