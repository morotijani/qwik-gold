// app/(tabs)/purchases.tsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../../src/context/AppContext';
import { api } from '../../src/lib/api';
import { calculateGoldBalls, calculateRefinedGold } from '../../src/lib/goldMath';
import { formatDate, formatDateTime, formatGHS, formatNum } from '../../src/lib/format';
import { printPurchaseReceipt, sharePurchaseReceipt } from '../../src/lib/receipt';
import {
  AppButton,
  Card,
  EmptyState,
  InputField,
  LoadingView,
  SearchBar,
  SegmentedControl,
  SheetModal,
} from '../../src/components/UI';
import { Colors, Fonts, Radii } from '../../src/theme';
import { CustomerItem, GoldType, PurchaseItem } from '../../src/types';

export default function PurchasesScreen() {
  const { settings, showToast, purchasePrefill, setPurchasePrefill } = useApp();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [purchases, setPurchases] = useState<PurchaseItem[]>([]);
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [search, setSearch] = useState('');

  // Wizard Modal State
  const [wizardVisible, setWizardVisible] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [sellerType, setSellerType] = useState<'walk_in' | 'registered'>('walk_in');
  const [walkinName, setWalkinName] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [custSearch, setCustSearch] = useState('');
  const [goldType, setGoldType] = useState<GoldType>('refined');
  const [grams, setGrams] = useState('');
  const [volume, setVolume] = useState('');
  const [pricePound, setPricePound] = useState('');
  const [priceBlade, setPriceBlade] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [availableCash, setAvailableCash] = useState<number | null>(null);
  const [loadingCash, setLoadingCash] = useState(false);

  const [selectedReceipt, setSelectedReceipt] = useState<PurchaseItem | null>(null);

  const loadPurchases = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const [list, custList, capRes] = await Promise.all([
          api.get<PurchaseItem[]>('/purchases/list.php'),
          api.get<CustomerItem[]>('/customers/list.php'),
          api.get<{ available_cash_ghs: number }>('/capital/balance.php').catch(() => null),
        ]);
        setPurchases(Array.isArray(list) ? list : []);
        setCustomers(Array.isArray(custList) ? custList : []);
        if (capRes && capRes.available_cash_ghs !== undefined) {
          setAvailableCash(Number(capRes.available_cash_ghs) || 0);
        }
      } catch (err: any) {
        showToast(err?.message || 'Failed to load purchases', 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast]
  );

  const refreshAvailableCash = useCallback(async () => {
    setLoadingCash(true);
    try {
      const capRes = await api.get<{ available_cash_ghs: number }>('/capital/balance.php');
      if (capRes && capRes.available_cash_ghs !== undefined) {
        setAvailableCash(Number(capRes.available_cash_ghs) || 0);
      }
    } catch {
      // Keep cached/last-known balance
    } finally {
      setLoadingCash(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadPurchases();
    }, [loadPurchases])
  );

  useEffect(() => {
    if (!purchasePrefill) return;
    setGoldType(purchasePrefill.goldType);
    setGrams(purchasePrefill.grams || '');
    setVolume(purchasePrefill.volume || '');
    setPricePound(purchasePrefill.pricePerPound || '');
    setPriceBlade(purchasePrefill.pricePerBlade || '');
    setStep(1);
    setWizardVisible(true);
    setPurchasePrefill(null);
    refreshAvailableCash();
  }, [purchasePrefill, setPurchasePrefill, refreshAvailableCash]);

  const discountPercent = settings.purity_discount_percent ?? 0.7;
  const formula = settings.calculation_formula || 'mayrocy';

  const refinedCalc = useMemo(
    () =>
      calculateRefinedGold({
        grams,
        volume,
        pricePerPound: pricePound,
        discountPercent,
        formula,
      }),
    [grams, volume, pricePound, discountPercent, formula]
  );

  const ballsCalc = useMemo(() => calculateGoldBalls(grams, priceBlade), [grams, priceBlade]);
  const totalPayout = goldType === 'refined' ? refinedCalc.totalPayout : ballsCalc.totalPayout;
  const isInsufficientLiquidity =
    availableCash !== null && totalPayout > availableCash + 0.001;
  const liquidityShortfall =
    isInsufficientLiquidity && availableCash !== null
      ? Math.max(0, totalPayout - availableCash)
      : 0;
  const balanceAfterPurchase =
    availableCash !== null ? availableCash - totalPayout : null;

  const filteredPurchases = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return purchases;
    return purchases.filter(
      (p) =>
        (p.transaction_ref || '').toLowerCase().includes(q) ||
        (p.seller_display || '').toLowerCase().includes(q) ||
        (p.gold_type || '').toLowerCase().includes(q) ||
        (p.notes || '').toLowerCase().includes(q)
    );
  }, [purchases, search]);

  const filteredCustomers = useMemo(() => {
    const q = custSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.customer_uid || '').toLowerCase().includes(q)
    );
  }, [customers, custSearch]);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const openFreshWizard = () => {
    setStep(1);
    setSellerType('walk_in');
    setWalkinName('');
    setSelectedCustomerId(null);
    setCustSearch('');
    setGoldType('refined');
    setGrams('');
    setVolume('');
    setPricePound('');
    setPriceBlade('');
    setNotes('');
    setWizardVisible(true);
    refreshAvailableCash();
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (sellerType === 'registered' && !selectedCustomerId) return showToast('Select a registered customer', 'error');
      if (sellerType === 'walk_in' && !walkinName.trim()) return showToast('Enter walk-in seller name', 'error');
      setStep(2);
    } else if (step === 2) {
      if ((parseFloat(grams) || 0) <= 0) return showToast('Enter valid weight in grams', 'error');
      if (goldType === 'refined' && (parseFloat(volume) || 0) <= 0) return showToast('Enter valid water volume', 'error');
      if (totalPayout <= 0) return showToast('Total payout must be greater than 0', 'error');
      if (availableCash === null) {
        return showToast('Could not verify available liquidity. Reopen modal or preload offline data.', 'error');
      }
      if (isInsufficientLiquidity) {
        return showToast(
          `Insufficient office liquidity (${formatGHS(availableCash)} available).`,
          'error'
        );
      }
      setStep(3);
    }
  };

  const handleConfirmPurchase = async () => {
    if (availableCash !== null && totalPayout > availableCash + 0.001) {
      return showToast(
        `Insufficient office liquidity (${formatGHS(availableCash)} available).`,
        'error'
      );
    }
    setSubmitting(true);
    try {
      const sellerNote =
        sellerType === 'walk_in'
          ? notes.trim()
            ? `${walkinName.trim()} - ${notes.trim()}`
            : walkinName.trim()
          : notes.trim() || null;

      const payload: Record<string, any> = {
        gold_type: goldType,
        weight_grams: parseFloat(grams),
        total_paid_ghs: totalPayout,
        customer_id: sellerType === 'registered' ? selectedCustomerId : null,
        notes: sellerNote,
        local_price: goldType === 'refined' ? parseFloat(pricePound) || null : parseFloat(priceBlade) || null,
      };

      if (goldType === 'refined') {
        payload.volume = parseFloat(volume) || null;
        payload.density = refinedCalc.density;
        payload.raw_karat = refinedCalc.rawKarat;
        payload.karat = refinedCalc.payableKarat;
        payload.discount_percent = refinedCalc.discountPercent;
        payload.pounds = refinedCalc.pounds;
      } else {
        payload.total_blades = ballsCalc.totalBlades;
      }

      const res = await api.post<{ transaction_id: string; handled_by: string }>('/purchases/create.php', payload);

      const newReceipt: PurchaseItem = {
        id: Date.now(),
        transaction_ref: res.transaction_id,
        gold_type: goldType,
        weight_grams: parseFloat(grams),
        volume: goldType === 'refined' ? parseFloat(volume) : null,
        total_paid_ghs: totalPayout,
        local_price: payload.local_price,
        density: goldType === 'refined' ? refinedCalc.density : null,
        raw_karat: goldType === 'refined' ? refinedCalc.rawKarat : null,
        karat: goldType === 'refined' ? refinedCalc.payableKarat : null,
        discount_percent: goldType === 'refined' ? refinedCalc.discountPercent : null,
        pounds: goldType === 'refined' ? refinedCalc.pounds : null,
        total_blades: goldType === 'balls' ? ballsCalc.totalBlades : null,
        handled_by: res.handled_by,
        notes: sellerNote,
        created_at: new Date().toISOString(),
        seller_display:
          sellerType === 'registered'
            ? `${selectedCustomer?.name || 'Customer'} (Registered)`
            : `${walkinName.trim()} (Walk-In)`,
      };

      showToast(`Purchase ${res.transaction_id} saved!`, 'success');
      setWizardVisible(false);
      setSelectedReceipt(newReceipt);
      loadPurchases(true);
    } catch (err: any) {
      showToast(err?.message || 'Failed to record purchase', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePurchase = (item: PurchaseItem) => {
    Alert.alert(
      'Reverse & Delete Purchase?',
      `Deletes ${item.transaction_ref || `#${item.id}`}, removes gold from vault, and refunds ${formatGHS(item.total_paid_ghs)} to office capital.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete & Refund',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.post('/purchases/delete.php', { id: item.id });
              showToast('Purchase deleted and refunded', 'success');
              setSelectedReceipt(null);
              loadPurchases(true);
            } catch (err: any) {
              showToast(err?.message || 'Cannot delete purchase', 'error');
            }
          },
        },
      ]
    );
  };

  if (loading) return <LoadingView label="Loading purchases..." />;

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search ref, seller..." />
        <AppButton title="New" icon="add" compact onPress={openFreshWizard} style={{ height: 44 }} />
      </View>

      <FlatList
        data={filteredPurchases}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadPurchases(true)} tintColor={Colors.primary} />
        }
        ListEmptyComponent={
          <EmptyState
            icon="shopping-bag"
            title="No walk-in purchases yet"
            subtitle="Tap New to record a refined gold or gold balls purchase."
          />
        }
        renderItem={({ item }) => {
          const isRefined = item.gold_type === 'refined';
          return (
            <TouchableOpacity activeOpacity={0.76} onPress={() => setSelectedReceipt(item)}>
              <Card style={styles.rowCard}>
                <View style={styles.rowInner}>
                  <View
                    style={[
                      styles.iconTile,
                      { backgroundColor: isRefined ? Colors.primarySoft : Colors.goldSoft },
                    ]}
                  >
                    <MaterialIcons
                      name={isRefined ? 'diamond' : 'scatter-plot'}
                      size={20}
                      color={isRefined ? Colors.primary : Colors.goldBright}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.sellerName} numberOfLines={1}>
                      {item.seller_display || item.customer_name || 'Walk-In Seller'}
                    </Text>
                    <Text style={styles.metaText} numberOfLines={1}>
                      {formatNum(item.weight_grams, 2)} g
                      {isRefined && item.karat ? ` · ${Number(item.karat).toFixed(2)} kt` : ''}
                      {!isRefined && item.total_blades ? ` · ${Number(item.total_blades).toFixed(2)} bld` : ''}
                      {' · '}
                      {formatDate(item.created_at)}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.paidAmount}>{formatGHS(item.total_paid_ghs, 0)}</Text>
                    <Text style={styles.txnRef}>{item.transaction_ref || `#${item.id}`}</Text>
                  </View>
                </View>
              </Card>
            </TouchableOpacity>
          );
        }}
      />

      {/* WIZARD MODAL */}
      <SheetModal
        visible={wizardVisible}
        title={`New Purchase · Step ${step} of 3`}
        dismissOnBackdrop={false}
        onClose={() => setWizardVisible(false)}
      >
        {step === 1 && (
          <View>
            <Text style={styles.fieldLabel}>Seller Type</Text>
            <SegmentedControl
              value={sellerType}
              onChange={setSellerType}
              options={[
                { label: 'Walk-In', value: 'walk_in' },
                { label: 'Registered', value: 'registered' },
              ]}
              style={{ marginBottom: 16 }}
            />

            {sellerType === 'walk_in' ? (
              <InputField
                label="Walk-In Seller Name"
                required
                placeholder="Enter seller full name"
                value={walkinName}
                onChangeText={setWalkinName}
              />
            ) : (
              <View style={{ marginBottom: 16 }}>
                <InputField
                  label={`Select Registered Customer (${filteredCustomers.length})`}
                  required
                  placeholder="Search by name, phone, or ID..."
                  value={custSearch}
                  onChangeText={setCustSearch}
                  containerStyle={{ marginBottom: 10 }}
                />
                <ScrollView
                  style={styles.pickerList}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator
                >
                  {filteredCustomers.length === 0 ? (
                    <View style={styles.pickerEmpty}>
                      <Text style={styles.pickerMeta}>No matching customers found</Text>
                    </View>
                  ) : (
                    filteredCustomers.map((c, idx) => {
                      const selected = c.id === selectedCustomerId;
                      return (
                        <TouchableOpacity
                          key={c.id}
                          activeOpacity={0.75}
                          style={[
                            styles.pickerItem,
                            idx < filteredCustomers.length - 1 && styles.pickerDivider,
                            selected && { backgroundColor: Colors.primarySoft },
                          ]}
                          onPress={() => setSelectedCustomerId(c.id)}
                        >
                          <View style={{ flex: 1, marginRight: 8 }}>
                            <Text
                              style={[styles.pickerName, selected && { color: Colors.cobalt }]}
                              numberOfLines={1}
                            >
                              {c.name}
                            </Text>
                            <Text style={styles.pickerMeta} numberOfLines={1}>
                              {c.phone || c.type}
                            </Text>
                          </View>
                          {selected ? (
                            <MaterialIcons name="check-circle" size={20} color={Colors.cobalt} />
                          ) : null}
                        </TouchableOpacity>
                      );
                    })
                  )}
                </ScrollView>
              </View>
            )}

            <Text style={styles.fieldLabel}>Gold Type</Text>
            <SegmentedControl
              value={goldType}
              onChange={setGoldType}
              options={[
                { label: 'Refined Gold', value: 'refined' },
                { label: 'Gold Balls', value: 'balls' },
              ]}
              style={{ marginBottom: 22 }}
            />

            <AppButton title="Continue to Valuation" icon="arrow-forward" onPress={handleNextStep} />
          </View>
        )}

        {step === 2 && (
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
                    Insufficient cash by {formatGHS(liquidityShortfall)}. Inject capital before purchasing.
                  </Text>
                </View>
              )}
            </View>

            <InputField
              label="Weight (Grams)"
              required
              keyboardType="decimal-pad"
              placeholder="0.00"
              suffix="g"
              value={grams}
              onChangeText={setGrams}
            />

            {goldType === 'refined' ? (
              <>
                <InputField
                  label="Water Displacement Volume"
                  required
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  suffix="v"
                  value={volume}
                  onChangeText={setVolume}
                />
                <InputField
                  label="Price (23kt / Pound)"
                  required
                  keyboardType="decimal-pad"
                  placeholder="0"
                  suffix="GHS"
                  value={pricePound}
                  onChangeText={setPricePound}
                />
                <View style={styles.previewBox}>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewKey}>Pounds / Density</Text>
                    <Text style={styles.previewVal}>
                      {refinedCalc.pounds.toFixed(2)} lbs · {refinedCalc.density.toFixed(2)}
                    </Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewKey}>Payable Karat / Purity</Text>
                    <Text style={styles.previewVal}>
                      {refinedCalc.payableKarat.toFixed(2)} kt · {refinedCalc.purityPercent.toFixed(2)}%
                    </Text>
                  </View>
                  <View style={[styles.previewRow, styles.previewTotal]}>
                    <Text style={styles.previewTotalLabel}>Total Payout</Text>
                    <Text style={styles.previewTotalAmt}>{formatGHS(refinedCalc.totalPayout)}</Text>
                  </View>
                </View>
              </>
            ) : (
              <>
                <InputField
                  label="Price per Blade"
                  required
                  keyboardType="decimal-pad"
                  placeholder="0"
                  suffix="GHS"
                  value={priceBlade}
                  onChangeText={setPriceBlade}
                />
                <View style={styles.previewBox}>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewKey}>Total Blades</Text>
                    <Text style={styles.previewVal}>{ballsCalc.totalBlades.toFixed(4)}</Text>
                  </View>
                  <View style={[styles.previewRow, styles.previewTotal]}>
                    <Text style={styles.previewTotalLabel}>Total Payout</Text>
                    <Text style={styles.previewTotalAmt}>{formatGHS(ballsCalc.totalPayout)}</Text>
                  </View>
                </View>
              </>
            )}

            <InputField label="Notes (Optional)" placeholder="Remarks..." value={notes} onChangeText={setNotes} />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <AppButton title="Back" variant="ghost" onPress={() => setStep(1)} style={{ flex: 1 }} />
              <AppButton
                title={isInsufficientLiquidity ? 'Insufficient Cash' : 'Review Order'}
                icon={isInsufficientLiquidity ? 'block' : 'arrow-forward'}
                variant={isInsufficientLiquidity ? 'danger' : 'primary'}
                disabled={isInsufficientLiquidity || loadingCash}
                onPress={handleNextStep}
                style={{ flex: 2 }}
              />
            </View>
          </View>
        )}

        {step === 3 && (
          <View>
            {isInsufficientLiquidity && (
              <View style={[styles.liquidityBanner, styles.liquidityBannerDanger]}>
                <View style={styles.liquidityWarnRow}>
                  <MaterialIcons name="error-outline" size={17} color={Colors.danger} />
                  <Text style={styles.liquidityWarnText}>
                    Insufficient cash by {formatGHS(liquidityShortfall)}. Purchase is blocked to prevent negative liquidity.
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.previewBox}>
              <View style={styles.previewRow}>
                <Text style={styles.previewKey}>Seller</Text>
                <Text style={styles.previewVal}>
                  {sellerType === 'registered' ? selectedCustomer?.name : `${walkinName} (Walk-In)`}
                </Text>
              </View>
              <View style={styles.previewRow}>
                <Text style={styles.previewKey}>Gold Type</Text>
                <Text style={[styles.previewVal, { textTransform: 'capitalize' }]}>{goldType}</Text>
              </View>
              <View style={styles.previewRow}>
                <Text style={styles.previewKey}>Weight</Text>
                <Text style={styles.previewVal}>{parseFloat(grams).toFixed(4)} g</Text>
              </View>
              {goldType === 'refined' ? (
                <View style={styles.previewRow}>
                  <Text style={styles.previewKey}>Payable Karat / Purity</Text>
                  <Text style={styles.previewVal}>
                    {refinedCalc.payableKarat.toFixed(2)} kt ({refinedCalc.purityPercent.toFixed(2)}%)
                  </Text>
                </View>
              ) : (
                <View style={styles.previewRow}>
                  <Text style={styles.previewKey}>Total Blades</Text>
                  <Text style={styles.previewVal}>{ballsCalc.totalBlades.toFixed(4)}</Text>
                </View>
              )}
              <View style={[styles.previewRow, styles.previewTotal]}>
                <Text style={styles.previewTotalLabel}>Cash Payout</Text>
                <Text
                  style={[
                    styles.previewTotalAmt,
                    isInsufficientLiquidity && { color: Colors.danger },
                  ]}
                >
                  {formatGHS(totalPayout)}
                </Text>
              </View>

              {availableCash !== null && (
                <>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewKey}>Available Liquidity</Text>
                    <Text style={styles.previewVal}>{formatGHS(availableCash)}</Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewKey}>Balance After Payout</Text>
                    <Text
                      style={[
                        styles.previewVal,
                        { color: (balanceAfterPurchase ?? 0) < 0 ? Colors.danger : Colors.success },
                      ]}
                    >
                      {formatGHS(balanceAfterPurchase ?? 0)}
                    </Text>
                  </View>
                </>
              )}
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <AppButton title="Back" variant="ghost" onPress={() => setStep(2)} style={{ flex: 1 }} />
              <AppButton
                title="Confirm & Pay"
                icon="check"
                variant="success"
                disabled={isInsufficientLiquidity || availableCash === null}
                loading={submitting}
                onPress={handleConfirmPurchase}
                style={{ flex: 2 }}
              />
            </View>
          </View>
        )}
      </SheetModal>

      {/* RECEIPT SHEET */}
      <SheetModal
        visible={!!selectedReceipt}
        title="Purchase Receipt"
        onClose={() => setSelectedReceipt(null)}
      >
        {selectedReceipt && (
          <View>
            <View style={styles.receiptBox}>
              <Text style={styles.receiptBrand}>{settings.company_name || 'Qwik Gold'}</Text>
              <Text style={styles.receiptRef}>{selectedReceipt.transaction_ref || `#TXN-${selectedReceipt.id}`}</Text>
              <View style={styles.receiptDivider} />
              <View style={styles.previewRow}>
                <Text style={styles.previewKey}>Date</Text>
                <Text style={styles.previewVal}>{formatDateTime(selectedReceipt.created_at)}</Text>
              </View>
              <View style={styles.previewRow}>
                <Text style={styles.previewKey}>Seller</Text>
                <Text style={styles.previewVal}>{selectedReceipt.seller_display || selectedReceipt.customer_name || 'Walk-In'}</Text>
              </View>
              <View style={styles.previewRow}>
                <Text style={styles.previewKey}>Gold</Text>
                <Text style={[styles.previewVal, { textTransform: 'capitalize' }]}>
                  {selectedReceipt.gold_type} · {Number(selectedReceipt.weight_grams).toFixed(4)} g
                </Text>
              </View>
              {selectedReceipt.gold_type === 'refined' && selectedReceipt.karat ? (
                <View style={styles.previewRow}>
                  <Text style={styles.previewKey}>Density / Karat</Text>
                  <Text style={styles.previewVal}>
                    {Number(selectedReceipt.density || 0).toFixed(2)} · {Number(selectedReceipt.karat).toFixed(2)} kt
                  </Text>
                </View>
              ) : null}
              <View style={[styles.previewRow, styles.previewTotal]}>
                <Text style={styles.previewTotalLabel}>Amount Paid</Text>
                <Text style={styles.previewTotalAmt}>{formatGHS(selectedReceipt.total_paid_ghs)}</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <AppButton
                title="Print"
                icon="print"
                onPress={() =>
                  printPurchaseReceipt(selectedReceipt, settings).catch((e) =>
                    showToast(e?.message || 'Print failed', 'error')
                  )
                }
                style={{ flex: 1 }}
              />
              <AppButton
                title="Share PDF"
                icon="share"
                variant="outline"
                onPress={() =>
                  sharePurchaseReceipt(selectedReceipt, settings).catch((e) =>
                    showToast(e?.message || 'Share failed', 'error')
                  )
                }
                style={{ flex: 1 }}
              />
            </View>

            {(!selectedReceipt.current_location ||
              selectedReceipt.current_location === 'office_vault' ||
              selectedReceipt.current_location === 'on_hold') &&
              selectedReceipt.id < 1_000_000_000 && (
                <AppButton
                  title="Delete & Refund Purchase"
                  icon="delete-outline"
                  variant="danger"
                  compact
                  onPress={() => handleDeletePurchase(selectedReceipt)}
                  style={{ marginTop: 12 }}
                />
              )}
          </View>
        )}
      </SheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 12 },
  listContent: { paddingHorizontal: 20, paddingTop: 4, gap: 12, paddingBottom: 32 },
  rowCard: { padding: 18, borderRadius: Radii.lg },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  iconTile: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  sellerName: { fontFamily: Fonts.semi, fontSize: 15.5, color: Colors.textMain },
  metaText: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted, marginTop: 3 },
  paidAmount: { fontFamily: Fonts.displaySemi, fontSize: 16, color: Colors.textMain, fontVariant: ['tabular-nums'] },
  txnRef: { fontFamily: Fonts.mono, fontSize: 11, color: Colors.textLight, marginTop: 3 },
  fieldLabel: { fontFamily: Fonts.semi, fontSize: 13, color: Colors.textSecondary, marginBottom: 8 },
  pickerList: { maxHeight: 220, borderWidth: 1.5, borderColor: Colors.border, borderRadius: Radii.md, backgroundColor: Colors.white },
  pickerItem: { paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickerDivider: { borderBottomWidth: 1, borderBottomColor: Colors.divider },
  pickerEmpty: { padding: 18, alignItems: 'center' },
  pickerName: { fontFamily: Fonts.semi, fontSize: 14.5, color: Colors.textMain },
  pickerMeta: { fontFamily: Fonts.regular, fontSize: 12.5, color: Colors.textMuted, marginTop: 2 },
  previewBox: { backgroundColor: Colors.bgMain, borderRadius: Radii.md, padding: 16, marginBottom: 16, gap: 6 },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 3 },
  previewKey: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.textMuted },
  previewVal: { fontFamily: Fonts.semi, fontSize: 13.5, color: Colors.textMain },
  previewTotal: { marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  previewTotalLabel: { fontFamily: Fonts.semi, fontSize: 14.5, color: Colors.textMain },
  previewTotalAmt: { fontFamily: Fonts.displayBold, fontSize: 22, color: Colors.textMain, fontVariant: ['tabular-nums'] },
  receiptBox: { backgroundColor: Colors.bgMain, borderRadius: Radii.lg, padding: 18, gap: 4 },
  receiptBrand: { fontFamily: Fonts.displayBold, fontSize: 19, color: Colors.textMain, textAlign: 'center' },
  receiptRef: { fontFamily: Fonts.mono, fontSize: 12, color: Colors.textMuted, textAlign: 'center', marginTop: 2 },
  receiptDivider: { borderBottomWidth: 1, borderStyle: 'dashed', borderBottomColor: Colors.border, marginVertical: 12 },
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
