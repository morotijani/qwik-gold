// app/loan/[id].tsx
import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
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
import { Colors, Fonts, Radii, Shadows } from '../../src/theme';
import { GoldType, LoanItem, LoanSettlement } from '../../src/types';

export default function LoanDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { settings, showToast } = useApp();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loan, setLoan] = useState<LoanItem | null>(null);
  const [settlements, setSettlements] = useState<LoanSettlement[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [activeModal, setActiveModal] = useState<null | 'cash' | 'gold' | 'collateral' | 'sell_collateral'>(null);
  const [cashAmount, setCashAmount] = useState('');
  const [comment, setComment] = useState('');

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
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => loadDetails(true)} tintColor={Colors.primary} />
      }
    >
      {/* Hero Summary */}
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <Text style={styles.uid}>{loan.loan_uid || `LN-${loan.id}`}</Text>
          <Badge
            label={isActive ? 'Active' : 'Settled'}
            color={isActive ? Colors.goldBorder : '#6EE7B7'}
            bg={isActive ? 'rgba(217,119,6,0.22)' : 'rgba(5,150,105,0.24)'}
          />
        </View>

        <Text style={styles.custName}>{loan.customer_name}</Text>
        <Text style={styles.heroSub}>
          Issued {formatDateTime(loan.created_at)}
          {loan.issuer_name ? ` · ${loan.issuer_name}` : ''}
        </Text>

        <View style={styles.principalRow}>
          <View>
            <Text style={styles.heroMetricLabel}>Remaining Principal</Text>
            <Text style={styles.heroPrincipal}>{formatGHS(loan.principal_amount)}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.heroMetricLabel}>Original</Text>
            <Text style={styles.origVal}>{formatGHS(loan.original_principal || loan.principal_amount)}</Text>
          </View>
        </View>

        {loan.type === 'collateral' && (
          <View style={styles.colBox}>
            <MaterialIcons name="verified-user" size={18} color={Colors.goldBorder} />
            <View style={{ flex: 1 }}>
              <Text style={styles.colTitle}>Collateral Held</Text>
              <Text style={styles.colText}>
                {(loan.collateral_gold_type || 'gold') === 'refined' ? 'Refined Gold' : 'Gold Balls'} ·{' '}
                {formatNum(loan.collateral_weight, 4)} g
                {loan.collateral_volume ? ` · Vol ${formatNum(loan.collateral_volume, 4)}` : ''}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Actions */}
      {isActive && (
        <View style={styles.actionGrid}>
          <AppButton
            title="Repay Cash"
            icon="payments"
            variant="success"
            compact
            onPress={() => openModal('cash')}
            style={styles.actionBtn}
          />
          <AppButton
            title="Offset w/ Gold"
            icon="diamond"
            compact
            onPress={() => openModal('gold')}
            style={styles.actionBtn}
          />
          {loan.type === 'collateral' && (
            <>
              <AppButton
                title="Offset Collateral"
                icon="swap-horiz"
                variant="warning"
                compact
                onPress={() => openModal('collateral')}
                style={styles.actionBtn}
              />
              <AppButton
                title="Buy Collateral"
                icon="sell"
                variant="outline"
                compact
                onPress={() => openModal('sell_collateral')}
                style={styles.actionBtn}
              />
            </>
          )}
        </View>
      )}

      {/* Settlement History */}
      <SectionTitle title="Settlement History" subtitle={`${settlements.length} transaction(s)`} />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {settlements.length === 0 ? (
          <EmptyState icon="receipt-long" title="No settlements yet" />
        ) : (
          settlements.map((st, idx) => (
            <View key={st.id} style={[styles.stRow, idx < settlements.length - 1 && styles.divider]}>
              <View style={styles.stIcon}>
                <MaterialIcons name="check" size={18} color={Colors.success} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stType}>{st.settlement_type.replace(/_/g, ' ')}</Text>
                <Text style={styles.stMeta}>
                  {formatGHS(st.principal_before)} → {formatGHS(st.principal_after)}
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
        <AppButton
          title="Apply Cash Payment"
          icon="check-circle"
          variant="success"
          loading={submitting}
          onPress={handleSubmitCash}
        />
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
          style={{ marginBottom: 16 }}
        />
        <InputField
          label="Weight (Grams)"
          required
          keyboardType="decimal-pad"
          placeholder="0.00"
          value={gGrams}
          onChangeText={setGGrams}
          suffix="g"
        />
        {gType === 'refined' && (
          <InputField
            label="Water Volume"
            required
            keyboardType="decimal-pad"
            placeholder="0.00"
            value={gVol}
            onChangeText={setGVol}
            suffix="v"
          />
        )}
        <InputField
          label={gType === 'refined' ? 'Price (23kt / Pound)' : 'Price per Blade'}
          required
          keyboardType="decimal-pad"
          placeholder="0.00"
          value={gPrice}
          onChangeText={setGPrice}
          suffix="GHS"
        />

        <View style={styles.previewCard}>
          <Text style={styles.previewLabel}>Calculated Gold Value</Text>
          <Text style={styles.previewVal}>{formatGHS(goldCalc.totalPayout)}</Text>
          {gType === 'refined' && 'payableKarat' in goldCalc && (
            <Text style={styles.previewSub}>
              {goldCalc.pounds.toFixed(2)} lbs · Density {goldCalc.density.toFixed(2)} ·{' '}
              {goldCalc.payableKarat.toFixed(2)} kt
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
  content: { padding: 20, paddingBottom: 40, gap: 16 },
  heroCard: {
    backgroundColor: Colors.bgDark,
    borderRadius: Radii.xl,
    padding: 20,
    ...Shadows.elevated,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  uid: {
    fontFamily: Fonts.mono,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.62)',
  },
  custName: {
    fontFamily: Fonts.displayBold,
    fontSize: 22,
    color: Colors.white,
    marginTop: 8,
    letterSpacing: -0.4,
  },
  heroSub: {
    fontFamily: Fonts.regular,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.58)',
    marginTop: 4,
  },
  principalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  heroMetricLabel: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
  },
  heroPrincipal: {
    fontFamily: Fonts.displayBold,
    fontSize: 26,
    color: Colors.white,
    marginTop: 3,
    fontVariant: ['tabular-nums'],
  },
  origVal: {
    fontFamily: Fonts.displaySemi,
    fontSize: 16,
    color: 'rgba(255,255,255,0.78)',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  colBox: {
    marginTop: 16,
    backgroundColor: 'rgba(217,119,6,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(253,230,138,0.28)',
    padding: 13,
    borderRadius: Radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  colTitle: {
    fontFamily: Fonts.semi,
    fontSize: 12,
    color: Colors.goldBorder,
  },
  colText: {
    fontFamily: Fonts.medium,
    fontSize: 13.5,
    color: Colors.white,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionBtn: { flexGrow: 1, minWidth: '46%' },
  stRow: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: Colors.divider },
  stIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: Colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stType: {
    fontFamily: Fonts.semi,
    fontSize: 14,
    color: Colors.textMain,
    textTransform: 'capitalize',
  },
  stMeta: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: Colors.textSecondary,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  stSub: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  stDate: { fontFamily: Fonts.regular, fontSize: 11.5, color: Colors.textLight, marginTop: 2 },
  stAmt: {
    fontFamily: Fonts.displaySemi,
    fontSize: 15,
    color: Colors.success,
    fontVariant: ['tabular-nums'],
  },
  previewCard: {
    backgroundColor: Colors.goldCardBg,
    borderRadius: Radii.lg,
    padding: 16,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
  },
  previewLabel: { fontFamily: Fonts.semi, fontSize: 12.5, color: Colors.gold },
  previewVal: {
    fontFamily: Fonts.displayBold,
    fontSize: 24,
    color: Colors.textMain,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  previewSub: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: Colors.textSecondary,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
});
