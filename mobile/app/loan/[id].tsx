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

type LoanActionModal = null | 'cash' | 'gold' | 'collateral' | 'sell_collateral';

export default function LoanDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { settings, showToast } = useApp();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loan, setLoan] = useState<LoanItem | null>(null);
  const [settlements, setSettlements] = useState<LoanSettlement[]>([]);
  const [availableCash, setAvailableCash] = useState<number | null>(null);
  const [loadingCash, setLoadingCash] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [activeModal, setActiveModal] = useState<LoanActionModal>(null);
  const [modalStep, setModalStep] = useState<1 | 2>(1);
  const [cashAmount, setCashAmount] = useState('');
  const [comment, setComment] = useState('');

  const [gType, setGType] = useState<GoldType>('refined');
  const [gGrams, setGGrams] = useState('');
  const [gVol, setGVol] = useState('');
  const [gPrice, setGPrice] = useState('');

  const loadDetails = useCallback(
    async (isRefresh = false) => {
      if (!id) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const [res, capRes] = await Promise.all([
          api.get<{ loan: LoanItem; settlements: LoanSettlement[] }>(`/loans/details.php?loan_id=${id}`),
          api.get<{ available_cash_ghs: number }>('/capital/balance.php').catch(() => null),
        ]);
        setLoan(res.loan);
        setSettlements(Array.isArray(res.settlements) ? res.settlements : []);
        if (capRes && capRes.available_cash_ghs !== undefined) {
          setAvailableCash(Number(capRes.available_cash_ghs) || 0);
        }
      } catch (err: any) {
        showToast(err?.message || 'Failed to load loan details', 'error');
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
      // keep last known value
    } finally {
      setLoadingCash(false);
    }
  }, []);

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

  const currentPrincipal = Number(loan?.principal_amount) || 0;

  // Cash repayment figures (supports showing change back to borrower if cash tendered > principal)
  const cashTendered = parseFloat(cashAmount) || 0;
  const cashApplied = Math.min(cashTendered, currentPrincipal);
  const cashChangeDue = Math.max(0, cashTendered - currentPrincipal);
  const cashRemainingAfter = Math.max(0, currentPrincipal - cashApplied);

  // Gold / Collateral figures
  const goldValue = goldCalc.totalPayout;
  const isSellKeepLoan = activeModal === 'sell_collateral';
  const goldAppliedToLoan = isSellKeepLoan ? 0 : Math.min(goldValue, currentPrincipal);
  const goldRemainingAfter = isSellKeepLoan
    ? currentPrincipal
    : Math.max(0, currentPrincipal - goldValue);
  const goldBalanceBackToBorrower = isSellKeepLoan
    ? goldValue
    : Math.max(0, goldValue - currentPrincipal);

  // Liquidity check whenever cash must be paid OUT from office capital
  const officeCashOutflow =
    activeModal === 'gold' || activeModal === 'collateral' || activeModal === 'sell_collateral'
      ? goldBalanceBackToBorrower
      : 0;
  const needsOfficeCashCheck = officeCashOutflow > 0.001;
  const isInsufficientLiquidity =
    needsOfficeCashCheck && availableCash !== null && officeCashOutflow > availableCash + 0.001;
  const liquidityShortfall =
    isInsufficientLiquidity && availableCash !== null
      ? Math.max(0, officeCashOutflow - availableCash)
      : 0;

  const openModal = (kind: Exclude<LoanActionModal, null>) => {
    setComment('');
    setCashAmount('');
    setModalStep(1);
    if (kind === 'collateral' || kind === 'sell_collateral') {
      setGType(loan?.collateral_gold_type || 'refined');
      setGGrams(loan?.collateral_weight ? String(loan.collateral_weight) : '');
      setGVol(loan?.collateral_volume ? String(loan.collateral_volume) : '');
      setGPrice('');
    } else {
      setGType('refined');
      setGGrams('');
      setGVol('');
      setGPrice('');
    }
    setActiveModal(kind);
    refreshAvailableCash();
  };

  const closeModal = () => {
    setActiveModal(null);
    setModalStep(1);
  };

  const handleProceedCashReview = () => {
    if (!loan) return;
    if (isNaN(cashTendered) || cashTendered <= 0) {
      return showToast('Enter a valid payment amount', 'error');
    }
    setModalStep(2);
  };

  const handleProceedGoldReview = () => {
    if (!loan) return;
    const grams = parseFloat(gGrams);
    const price = parseFloat(gPrice);
    if (isNaN(grams) || grams <= 0) return showToast('Enter valid weight in grams', 'error');
    if (gType === 'refined') {
      const vol = parseFloat(gVol);
      if (isNaN(vol) || vol <= 0) return showToast('Enter valid water displacement volume', 'error');
    }
    if (isNaN(price) || price <= 0) {
      return showToast(gType === 'refined' ? 'Enter valid 23kt price per pound' : 'Enter valid price per blade', 'error');
    }
    if (goldCalc.totalPayout <= 0) return showToast('Calculated gold value must be greater than 0', 'error');
    if (needsOfficeCashCheck && availableCash === null) {
      return showToast('Could not verify company available liquidity.', 'error');
    }
    if (isInsufficientLiquidity && availableCash !== null) {
      return showToast(
        `Insufficient liquidity (${formatGHS(availableCash)} available) to pay borrower balance (${formatGHS(officeCashOutflow)}).`,
        'error'
      );
    }
    setModalStep(2);
  };

  const handleSubmitCash = async () => {
    if (!loan) return;
    if (cashApplied <= 0) return showToast('Enter valid payment amount', 'error');
    setSubmitting(true);
    try {
      await api.post('/loans/repay_cash.php', {
        loan_id: loan.id,
        amount_paid_ghs: Number(cashApplied.toFixed(2)),
        comment: comment.trim() || null,
      });
      showToast(
        cashChangeDue > 0
          ? `Loan settled! Return ${formatGHS(cashChangeDue)} balance to borrower.`
          : 'Cash repayment applied!',
        'success'
      );
      closeModal();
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
    if (isInsufficientLiquidity) {
      return showToast('Insufficient company liquidity to pay borrower balance.', 'error');
    }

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
        showToast(
          goldBalanceBackToBorrower > 0
            ? `Loan settled! Balance back to borrower: ${formatGHS(goldBalanceBackToBorrower)}`
            : 'Loan offset with gold!',
          'success'
        );
      } else if (activeModal === 'collateral') {
        await api.post('/loans/offset_collateral.php', {
          ...basePayload,
          grams_to_use: grams,
          agreed_value_ghs: goldCalc.totalPayout,
        });
        showToast(
          goldBalanceBackToBorrower > 0
            ? `Collateral settled! Balance back to borrower: ${formatGHS(goldBalanceBackToBorrower)}`
            : 'Loan offset with collateral!',
          'success'
        );
      } else if (activeModal === 'sell_collateral') {
        await api.post('/loans/sell_collateral_keep_loan.php', {
          ...basePayload,
          grams_to_use: grams,
          agreed_value_ghs: goldCalc.totalPayout,
        });
        showToast('Collateral purchased & loan converted to standard!', 'success');
      }
      closeModal();
      loadDetails(true);
    } catch (err: any) {
      showToast(err?.message || 'Action failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !loan) return <LoadingView label="Loading loan details..." />;

  const isActive = loan.status === 'active';
  const goldModalTitle =
    activeModal === 'gold'
      ? `Offset w/ Gold · Step ${modalStep} of 2`
      : activeModal === 'collateral'
      ? `Offset Collateral · Step ${modalStep} of 2`
      : `Buy Collateral · Step ${modalStep} of 2`;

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
            color={isActive ? Colors.gold : Colors.success}
            bg={isActive ? Colors.goldSoft : Colors.successSoft}
          />
        </View>

        <Text style={styles.custName}>{loan.customer_name}</Text>
        <Text style={styles.heroSub}>
          Issued {formatDateTime(loan.created_at)}
          {loan.issuer_name ? ` · ${loan.issuer_name}` : ''}
        </Text>

        <View style={styles.principalBlock}>
          <Text style={styles.heroMetricLabel}>Remaining Principal</Text>
          <Text style={styles.heroPrincipal} numberOfLines={1} adjustsFontSizeToFit>
            {formatGHS(loan.principal_amount)}
          </Text>
          <View style={styles.originalRow}>
            <Text style={styles.originalLabel}>Original Principal</Text>
            <Text style={styles.origVal} numberOfLines={1} adjustsFontSizeToFit>
              {formatGHS(loan.original_principal || loan.principal_amount)}
            </Text>
          </View>
        </View>

        {loan.type === 'collateral' && (
          <View style={styles.colBox}>
            <MaterialIcons name="verified-user" size={18} color={Colors.goldBright} />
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

      {/* REPAY CASH MODAL (2-STEP) */}
      <SheetModal
        visible={activeModal === 'cash'}
        title={`Cash Repayment · Step ${modalStep} of 2`}
        dismissOnBackdrop={false}
        onClose={closeModal}
      >
        {modalStep === 1 ? (
          <View>
            <View style={styles.principalBanner}>
              <Text style={styles.principalBannerLabel}>Outstanding Principal</Text>
              <Text style={styles.principalBannerVal}>{formatGHS(currentPrincipal)}</Text>
            </View>

            <InputField
              label="Cash Received from Borrower"
              required
              keyboardType="decimal-pad"
              placeholder="0.00"
              suffix="GHS"
              value={cashAmount}
              onChangeText={setCashAmount}
            />

            {cashTendered > 0 && (
              <View style={[styles.outcomeCard, cashChangeDue > 0 && styles.outcomeCardHighlight]}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>Applied to Loan</Text>
                  <Text style={styles.summaryVal}>{formatGHS(cashApplied)}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>Remaining Principal</Text>
                  <Text
                    style={[
                      styles.summaryVal,
                      { color: cashRemainingAfter <= 0.001 ? Colors.success : Colors.textMain },
                    ]}
                  >
                    {cashRemainingAfter <= 0.001 ? 'GH₵ 0.00 (Settled)' : formatGHS(cashRemainingAfter)}
                  </Text>
                </View>
                {cashChangeDue > 0 && (
                  <View style={styles.balanceBackBox}>
                    <Text style={styles.balanceBackLabel}>Balance Back to Borrower</Text>
                    <Text style={styles.balanceBackAmt}>{formatGHS(cashChangeDue)}</Text>
                  </View>
                )}
              </View>
            )}

            <InputField label="Comment" placeholder="Optional note" value={comment} onChangeText={setComment} />

            <AppButton
              title="Review Summary"
              icon="arrow-forward"
              variant="primary"
              onPress={handleProceedCashReview}
            />
          </View>
        ) : (
          <View>
            <View style={styles.summaryBox}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Borrower</Text>
                <Text style={styles.summaryVal}>{loan.customer_name}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Loan Reference</Text>
                <Text style={styles.summaryVal}>{loan.loan_uid || `LN-${loan.id}`}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Current Principal</Text>
                <Text style={styles.summaryVal}>{formatGHS(currentPrincipal)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Cash Received</Text>
                <Text style={styles.summaryVal}>{formatGHS(cashTendered)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Applied to Principal</Text>
                <Text style={[styles.summaryVal, { color: Colors.success }]}>{formatGHS(cashApplied)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>New Principal</Text>
                <Text
                  style={[
                    styles.summaryVal,
                    { color: cashRemainingAfter <= 0.001 ? Colors.success : Colors.textMain },
                  ]}
                >
                  {cashRemainingAfter <= 0.001 ? 'GH₵ 0.00 (Settled)' : formatGHS(cashRemainingAfter)}
                </Text>
              </View>
              {comment.trim() ? (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>Comment</Text>
                  <Text style={styles.summaryVal}>{comment.trim()}</Text>
                </View>
              ) : null}
            </View>

            {cashChangeDue > 0 && (
              <View style={styles.balanceBackCallout}>
                <View style={styles.balanceBackCalloutHeader}>
                  <MaterialIcons name="account-balance-wallet" size={18} color={Colors.gold} />
                  <Text style={styles.balanceBackCalloutTitle}>Balance Back to Borrower</Text>
                </View>
                <Text style={styles.balanceBackCalloutAmt} numberOfLines={1} adjustsFontSizeToFit>
                  {formatGHS(cashChangeDue)}
                </Text>
                <Text style={styles.balanceBackCalloutSub}>
                  Cash exceeds principal — return this change to {loan.customer_name}.
                </Text>
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <AppButton title="Back" variant="ghost" onPress={() => setModalStep(1)} style={{ flex: 1 }} />
              <AppButton
                title="Confirm Payment"
                icon="check"
                variant="success"
                loading={submitting}
                onPress={handleSubmitCash}
                style={{ flex: 1.8 }}
              />
            </View>
          </View>
        )}
      </SheetModal>

      {/* GOLD / COLLATERAL ACTION MODAL (2-STEP) */}
      <SheetModal
        visible={activeModal === 'gold' || activeModal === 'collateral' || activeModal === 'sell_collateral'}
        title={goldModalTitle}
        dismissOnBackdrop={false}
        onClose={closeModal}
      >
        {modalStep === 1 ? (
          <View>
            <View style={styles.principalBanner}>
              <View style={{ flex: 1 }}>
                <Text style={styles.principalBannerLabel}>
                  {isSellKeepLoan ? 'Loan Principal (Stays Open)' : 'Outstanding Principal'}
                </Text>
                <Text style={styles.principalBannerVal} numberOfLines={1} adjustsFontSizeToFit>
                  {formatGHS(currentPrincipal)}
                </Text>
              </View>
              {availableCash !== null && (
                <View style={{ flex: 1, alignItems: 'flex-end' }}>
                  <Text style={styles.principalBannerLabel}>Office Cash</Text>
                  <Text
                    style={[
                      styles.officeCashSmall,
                      isInsufficientLiquidity && { color: Colors.danger },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {loadingCash ? '...' : formatGHS(availableCash, 0)}
                  </Text>
                </View>
              )}
            </View>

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
              {gType === 'refined' && 'payableKarat' in goldCalc ? (
                <Text style={styles.previewSub}>
                  {goldCalc.pounds.toFixed(2)} lbs · Density {goldCalc.density.toFixed(2)} ·{' '}
                  {goldCalc.payableKarat.toFixed(2)} kt ({goldCalc.purityPercent.toFixed(2)}%)
                </Text>
              ) : 'totalBlades' in goldCalc ? (
                <Text style={styles.previewSub}>{goldCalc.totalBlades.toFixed(4)} blades</Text>
              ) : null}

              {goldValue > 0 && (
                <View style={styles.previewSplit}>
                  {!isSellKeepLoan && (
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryKey}>Remaining Principal</Text>
                      <Text
                        style={[
                          styles.summaryVal,
                          { color: goldRemainingAfter <= 0.001 ? Colors.success : Colors.textMain },
                        ]}
                      >
                        {goldRemainingAfter <= 0.001 ? 'GH₵ 0.00 (Settled)' : formatGHS(goldRemainingAfter)}
                      </Text>
                    </View>
                  )}

                  {goldBalanceBackToBorrower > 0 && (
                    <View style={styles.balanceBackBox}>
                      <Text style={styles.balanceBackLabel}>
                        {isSellKeepLoan ? 'Cash Payout to Borrower' : 'Balance Back to Borrower'}
                      </Text>
                      <Text style={styles.balanceBackAmt}>{formatGHS(goldBalanceBackToBorrower)}</Text>
                    </View>
                  )}
                </View>
              )}
            </View>

            {isInsufficientLiquidity && (
              <View style={styles.dangerBanner}>
                <MaterialIcons name="error-outline" size={17} color={Colors.danger} />
                <Text style={styles.dangerBannerText}>
                  Insufficient company liquidity by {formatGHS(liquidityShortfall)} to pay borrower balance.
                </Text>
              </View>
            )}

            {activeModal !== 'sell_collateral' && (
              <InputField label="Comment" placeholder="Optional note" value={comment} onChangeText={setComment} />
            )}

            <AppButton
              title={isInsufficientLiquidity ? 'Insufficient Liquidity' : 'Review Summary'}
              icon={isInsufficientLiquidity ? 'block' : 'arrow-forward'}
              variant={isInsufficientLiquidity ? 'danger' : 'primary'}
              disabled={isInsufficientLiquidity || loadingCash}
              onPress={handleProceedGoldReview}
            />
          </View>
        ) : (
          <View>
            {isInsufficientLiquidity && (
              <View style={styles.dangerBanner}>
                <MaterialIcons name="error-outline" size={17} color={Colors.danger} />
                <Text style={styles.dangerBannerText}>
                  Insufficient company liquidity by {formatGHS(liquidityShortfall)} to pay borrower balance.
                </Text>
              </View>
            )}

            <View style={styles.summaryBox}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Borrower</Text>
                <Text style={styles.summaryVal}>{loan.customer_name}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Action</Text>
                <Text style={styles.summaryVal}>
                  {activeModal === 'gold'
                    ? 'Walk-In Gold Offset'
                    : activeModal === 'collateral'
                    ? 'Collateral Offset'
                    : 'Buy Collateral (Keep Loan)'}
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Gold Type & Weight</Text>
                <Text style={styles.summaryVal}>
                  {gType === 'refined' ? 'Refined' : 'Balls'} · {formatNum(parseFloat(gGrams) || 0, 4)} g
                </Text>
              </View>

              {gType === 'refined' && 'payableKarat' in goldCalc ? (
                <>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Water Volume</Text>
                    <Text style={styles.summaryVal}>{formatNum(parseFloat(gVol) || 0, 4)}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Pounds / Density</Text>
                    <Text style={styles.summaryVal}>
                      {goldCalc.pounds.toFixed(2)} lbs · {goldCalc.density.toFixed(2)}
                    </Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Payable Karat / Purity</Text>
                    <Text style={styles.summaryVal}>
                      {goldCalc.payableKarat.toFixed(2)} kt ({goldCalc.purityPercent.toFixed(2)}%)
                    </Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Price (23kt / lb)</Text>
                    <Text style={styles.summaryVal}>{formatGHS(parseFloat(gPrice) || 0)}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Adjusted Price / lb</Text>
                    <Text style={styles.summaryVal}>{formatGHS(goldCalc.adjustedPricePerPound)}</Text>
                  </View>
                  {goldCalc.discountSaved > 0 && (
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryKey}>Without Discount</Text>
                      <Text style={styles.summaryVal}>{formatGHS(goldCalc.grossPayout)}</Text>
                    </View>
                  )}
                </>
              ) : 'totalBlades' in goldCalc ? (
                <>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Total Blades</Text>
                    <Text style={styles.summaryVal}>{goldCalc.totalBlades.toFixed(4)}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Price per Blade</Text>
                    <Text style={styles.summaryVal}>{formatGHS(parseFloat(gPrice) || 0)}</Text>
                  </View>
                </>
              ) : null}

              <View style={[styles.summaryRow, styles.summaryDividerTop]}>
                <Text style={styles.summaryKey}>Calculated Gold Value</Text>
                <Text style={styles.summaryVal}>{formatGHS(goldValue)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Current Principal</Text>
                <Text style={styles.summaryVal}>{formatGHS(currentPrincipal)}</Text>
              </View>
              {!isSellKeepLoan && (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>Applied to Loan</Text>
                  <Text style={[styles.summaryVal, { color: Colors.success }]}>{formatGHS(goldAppliedToLoan)}</Text>
                </View>
              )}
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>New Principal</Text>
                <Text
                  style={[
                    styles.summaryVal,
                    { color: goldRemainingAfter <= 0.001 ? Colors.success : Colors.textMain },
                  ]}
                >
                  {goldRemainingAfter <= 0.001 ? 'GH₵ 0.00 (Settled)' : formatGHS(goldRemainingAfter)}
                </Text>
              </View>

              {needsOfficeCashCheck && availableCash !== null && (
                <>
                  <View style={[styles.summaryRow, styles.summaryDividerTop]}>
                    <Text style={styles.summaryKey}>Company Liquidity</Text>
                    <Text style={styles.summaryVal}>{formatGHS(availableCash)}</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Liquidity After Payout</Text>
                    <Text
                      style={[
                        styles.summaryVal,
                        { color: availableCash - officeCashOutflow < 0 ? Colors.danger : Colors.success },
                      ]}
                    >
                      {formatGHS(availableCash - officeCashOutflow)}
                    </Text>
                  </View>
                </>
              )}

              {comment.trim() ? (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>Comment</Text>
                  <Text style={styles.summaryVal}>{comment.trim()}</Text>
                </View>
              ) : null}
            </View>

            {/* Prominent Balance Back to Borrower Callout */}
            {goldBalanceBackToBorrower > 0 && (
              <View style={styles.balanceBackCallout}>
                <View style={styles.balanceBackCalloutHeader}>
                  <MaterialIcons name="account-balance-wallet" size={18} color={Colors.gold} />
                  <Text style={styles.balanceBackCalloutTitle}>
                    {isSellKeepLoan ? 'Cash Payout to Borrower' : 'Balance Back to Borrower'}
                  </Text>
                </View>
                <Text style={styles.balanceBackCalloutAmt} numberOfLines={1} adjustsFontSizeToFit>
                  {formatGHS(goldBalanceBackToBorrower)}
                </Text>
                <Text style={styles.balanceBackCalloutSub}>
                  {isSellKeepLoan
                    ? 'Paid from office cash; loan remains active as standard.'
                    : 'Gold value exceeds loan — pay this balance back to borrower.'}
                </Text>
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <AppButton title="Back" variant="ghost" onPress={() => setModalStep(1)} style={{ flex: 1 }} />
              <AppButton
                title="Confirm"
                icon="check"
                variant="success"
                disabled={isInsufficientLiquidity || (needsOfficeCashCheck && availableCash === null)}
                loading={submitting}
                onPress={handleSubmitGoldAction}
                style={{ flex: 1.8 }}
              />
            </View>
          </View>
        )}
      </SheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  content: { padding: 20, paddingBottom: 40, gap: 16 },
  heroCard: {
    backgroundColor: Colors.white,
    borderRadius: Radii.xl,
    padding: 22,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.elevated,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  uid: {
    fontFamily: Fonts.mono,
    fontSize: 12.5,
    color: Colors.textMuted,
  },
  custName: {
    fontFamily: Fonts.displayBold,
    fontSize: 23,
    color: Colors.textMain,
    marginTop: 8,
    letterSpacing: -0.4,
  },
  heroSub: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 4,
  },
  principalBlock: {
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  heroMetricLabel: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: Colors.textMuted,
  },
  heroPrincipal: {
    fontFamily: Fonts.displayBold,
    fontSize: 34,
    color: Colors.textMain,
    letterSpacing: -0.9,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  originalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.bgMain,
    borderRadius: Radii.sm,
    paddingHorizontal: 13,
    paddingVertical: 10,
    marginTop: 12,
    gap: 12,
  },
  originalLabel: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: Colors.textMuted,
  },
  origVal: {
    fontFamily: Fonts.displaySemi,
    fontSize: 15,
    color: Colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  colBox: {
    marginTop: 16,
    backgroundColor: Colors.goldSoft,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
    padding: 14,
    borderRadius: Radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  colTitle: {
    fontFamily: Fonts.semi,
    fontSize: 12,
    color: Colors.gold,
  },
  colText: {
    fontFamily: Fonts.semi,
    fontSize: 13.5,
    color: Colors.textMain,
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
    borderRadius: 18,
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
  principalBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.bgMain,
    borderRadius: Radii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  principalBannerLabel: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.textMuted },
  principalBannerVal: {
    fontFamily: Fonts.displayBold,
    fontSize: 18,
    color: Colors.textMain,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  officeCashSmall: {
    fontFamily: Fonts.displaySemi,
    fontSize: 15.5,
    color: Colors.success,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  outcomeCard: {
    backgroundColor: Colors.bgMain,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 16,
    gap: 4,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  outcomeCardHighlight: {
    backgroundColor: Colors.goldCardBg,
    borderColor: Colors.goldBorder,
  },
  previewCard: {
    backgroundColor: Colors.bgMain,
    borderRadius: Radii.lg,
    padding: 18,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  previewLabel: { fontFamily: Fonts.semi, fontSize: 12.5, color: Colors.textMuted },
  previewVal: {
    fontFamily: Fonts.displayBold,
    fontSize: 28,
    color: Colors.textMain,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  previewSub: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: Colors.textMuted,
    marginTop: 4,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  previewSplit: {
    width: '100%',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: 6,
  },
  balanceBackBox: {
    marginTop: 6,
    backgroundColor: Colors.goldSoft,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 13,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  balanceBackLabel: { fontFamily: Fonts.semi, fontSize: 13, color: Colors.gold },
  balanceBackAmt: {
    fontFamily: Fonts.displayBold,
    fontSize: 17,
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
  },
  balanceBackCallout: {
    backgroundColor: Colors.goldSoft,
    borderWidth: 1.5,
    borderColor: Colors.goldBorder,
    borderRadius: Radii.lg,
    padding: 16,
    marginBottom: 18,
    gap: 4,
  },
  balanceBackCalloutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  balanceBackCalloutTitle: { fontFamily: Fonts.semi, fontSize: 13, color: Colors.gold },
  balanceBackCalloutSub: { fontFamily: Fonts.regular, fontSize: 12.5, color: Colors.textSecondary, marginTop: 2, lineHeight: 18 },
  balanceBackCalloutAmt: {
    fontFamily: Fonts.displayBold,
    fontSize: 26,
    color: Colors.textMain,
    letterSpacing: -0.6,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  dangerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.dangerSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: Radii.md,
    padding: 12,
    marginBottom: 16,
  },
  dangerBannerText: { flex: 1, fontFamily: Fonts.semi, fontSize: 12.5, color: Colors.danger, lineHeight: 18 },
  summaryBox: {
    backgroundColor: Colors.bgMain,
    borderRadius: Radii.lg,
    padding: 18,
    marginBottom: 16,
    gap: 5,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    gap: 12,
  },
  summaryDividerTop: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  summaryKey: { fontFamily: Fonts.medium, fontSize: 13.5, color: Colors.textMuted },
  summaryVal: {
    fontFamily: Fonts.semi,
    fontSize: 14,
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    flexShrink: 1,
  },
});
