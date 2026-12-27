// app/(tabs)/purchases.tsx
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../../src/context/AppContext';
import { api } from '../../src/lib/api';
import { calculateGoldBalls, calculateRefinedGold } from '../../src/lib/goldMath';
import { formatDateTime, formatGHS, formatNum } from '../../src/lib/format';
import { printPurchaseReceipt, sharePurchaseReceipt } from '../../src/lib/receipt';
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
import { Colors, Radii } from '../../src/theme';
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

  // Receipt Modal
  const [selectedReceipt, setSelectedReceipt] = useState<PurchaseItem | null>(null);

  const loadPurchases = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [list, custList] = await Promise.all([
        api.get<PurchaseItem[]>('/purchases/list.php'),
        api.get<CustomerItem[]>('/customers/list.php'),
      ]);
      setPurchases(Array.isArray(list) ? list : []);
      setCustomers(Array.isArray(custList) ? custList : []);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load purchases', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      loadPurchases();
    }, [loadPurchases])
  );

  // Handle prefill from Calculator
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
  }, [purchasePrefill, setPurchasePrefill]);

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
    if (!q) return customers.slice(0, 12);
    return customers
      .filter((c) => c.name.toLowerCase().includes(q) || (c.phone || '').toLowerCase().includes(q))
      .slice(0, 12);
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
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (sellerType === 'registered' && !selectedCustomerId) {
        showToast('Please select a registered customer', 'error');
        return;
      }
      if (sellerType === 'walk_in' && !walkinName.trim()) {
        showToast('Please enter walk-in seller name', 'error');
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if ((parseFloat(grams) || 0) <= 0) {
        showToast('Enter valid gold weight in grams', 'error');
        return;
      }
      if (goldType === 'refined' && (parseFloat(volume) || 0) <= 0) {
        showToast('Enter valid water displacement volume', 'error');
        return;
      }
      if (totalPayout <= 0) {
        showToast('Total payout must be greater than 0', 'error');
        return;
      }
      setStep(3);
    }
  };

  const handleConfirmPurchase = async () => {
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

      showToast(`Purchase ${res.transaction_id} completed!`, 'success');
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
      `This will delete ${item.transaction_ref || `#${item.id}`}, remove the gold from the vault, and refund ${formatGHS(item.total_paid_ghs)} back to office capital.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete & Refund',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.post('/purchases/delete.php', { id: item.id });
              showToast('Purchase deleted and capital refunded', 'success');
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

  if (loading) return <LoadingView label="Loading walk-in purchases..." />;

  return (
    <View style={styles.container}>
      {/* Search + New Button */}
      <View style={styles.toolbar}>
        <View style={styles.searchBox}>
          <MaterialIcons name="search" size={19} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search ref, seller, gold type..."
            placeholderTextColor={Colors.textLight}
            value={search}
            onChangeText={setSearch}
          />
        </View>
        <AppButton title="New" icon="add" compact onPress={openFreshWizard} />
      </View>

      <FlatList
        data={filteredPurchases}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadPurchases(true)} tintColor={Colors.primary} />}
        ListEmptyComponent={
          <EmptyState
            icon="shopping-cart"
            title="No walk-in purchases yet"
            subtitle="Tap New to record a refined gold or gold balls purchase."
          />
        }
        renderItem={({ item }) => {
          const isRefined = item.gold_type === 'refined';
          return (
            <TouchableOpacity activeOpacity={0.78} onPress={() => setSelectedReceipt(item)}>
              <Card style={styles.rowCard}>
                <View style={styles.rowTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.txnRef}>{item.transaction_ref || `#PUR-${item.id}`}</Text>
                    <Text style={styles.sellerName} numberOfLines={1}>
                      {item.seller_display || item.customer_name || 'Walk-In Seller'}
                    </Text>
                  </View>
                  <Badge
                    label={isRefined ? 'Refined' : 'Balls'}
                    color={isRefined ? Colors.primary : Colors.gold}
                    bg={isRefined ? Colors.primarySoft : Colors.warningSoft}
                  />
                </View>

                <View style={styles.rowBottom}>
                  <View>
                    <Text style={styles.weightText}>
                      {formatNum(item.weight_grams, 2)} g
                      {isRefined && item.karat ? ` · ${Number(item.karat).toFixed(2)} kt` : ''}
                      {!isRefined && item.total_blades ? ` · ${Number(item.total_blades).toFixed(2)} bld` : ''}
                    </Text>
                    <Text style={styles.dateText}>{formatDateTime(item.created_at)}</Text>
                  </View>
                  <Text style={styles.paidAmount}>{formatGHS(item.total_paid_ghs)}</Text>
                </View>
              </Card>
            </TouchableOpacity>
          );
        }}
      />

      {/* NEW PURCHASE WIZARD MODAL */}
      <SheetModal
        visible={wizardVisible}
        title={`New Purchase · Step ${step} of 3`}
        onClose={() => setWizardVisible(false)}
      >
        {step === 1 && (
          <View>
            <Text style={styles.stepLabel}>Seller Type</Text>
            <SegmentedControl
              value={sellerType}
              onChange={setSellerType}
              options={[
                { label: 'Walk-In', value: 'walk_in', icon: 'person' },
                { label: 'Registered', value: 'registered', icon: 'group' },
              ]}
              style={{ marginBottom: 14 }}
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
              <View style={{ marginBottom: 14 }}>
                <InputField
                  label="Select Registered Customer"
                  required
                  placeholder="Type to filter customers..."
                  value={custSearch}
                  onChangeText={setCustSearch}
                />
                <View style={styles.pickerList}>
                  {filteredCustomers.map((c) => {
                    const selected = c.id === selectedCustomerId;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        style={[styles.pickerItem, selected && styles.pickerItemSelected]}
                        onPress={() => setSelectedCustomerId(c.id)}
                      >
                        <Text style={[styles.pickerName, selected && { color: Colors.primary }]}>{c.name}</Text>
                        <Text style={styles.pickerMeta}>{c.phone || c.type}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            <Text style={styles.stepLabel}>Gold Type</Text>
            <SegmentedControl
              value={goldType}
              onChange={setGoldType}
              options={[
                { label: 'Refined Gold', value: 'refined', icon: 'diamond' },
                { label: 'Gold Balls', value: 'balls', icon: 'scatter-plot' },
              ]}
              style={{ marginBottom: 20 }}
            />

            <AppButton title="Continue to Valuation" icon="arrow-forward" onPress={handleNextStep} />
          </View>
        )}

        {step === 2 && (
          <View>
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
                <View style={styles.calcPreview}>
                  <Text style={styles.calcPreviewTitle}>
                    {formula === 'nwdgc' ? 'NWDGC' : 'Mayrocy'} · {discountPercent}% Discount
                  </Text>
                  <View style={styles.calcRow}>
                    <Text style={styles.calcKey}>Pounds / Density</Text>
                    <Text style={styles.calcVal}>
                      {refinedCalc.pounds.toFixed(2)} lbs · {refinedCalc.density.toFixed(2)}
                    </Text>
                  </View>
                  <View style={styles.calcRow}>
                    <Text style={styles.calcKey}>Payable Karat / Purity</Text>
                    <Text style={styles.calcVal}>
                      {refinedCalc.payableKarat.toFixed(2)} kt · {refinedCalc.purityPercent.toFixed(2)}%
                    </Text>
                  </View>
                  <View style={styles.calcRow}>
                    <Text style={styles.calcKey}>Price per Pound</Text>
                    <Text style={styles.calcVal}>{formatGHS(refinedCalc.adjustedPricePerPound)}</Text>
                  </View>
                  <View style={[styles.calcRow, { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: Colors.border }]}>
                    <Text style={[styles.calcKey, { fontWeight: '800', color: Colors.textMain }]}>Total Payout</Text>
                    <Text style={{ fontSize: 19, fontWeight: '900', color: Colors.danger }}>
                      {formatGHS(refinedCalc.totalPayout)}
                    </Text>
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
                <View style={styles.calcPreview}>
                  <View style={styles.calcRow}>
                    <Text style={styles.calcKey}>Calculated Blades</Text>
                    <Text style={styles.calcVal}>{ballsCalc.totalBlades.toFixed(4)}</Text>
                  </View>
                  <View style={[styles.calcRow, { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: Colors.border }]}>
                    <Text style={[styles.calcKey, { fontWeight: '800', color: Colors.textMain }]}>Total Payout</Text>
                    <Text style={{ fontSize: 19, fontWeight: '900', color: Colors.danger }}>
                      {formatGHS(ballsCalc.totalPayout)}
                    </Text>
                  </View>
                </View>
              </>
            )}

            <InputField
              label="Optional Notes"
              placeholder="Reference or comments..."
              value={notes}
              onChangeText={setNotes}
            />

            <View style={styles.wizardBtns}>
              <AppButton title="Back" variant="outline" onPress={() => setStep(1)} style={{ flex: 1 }} />
              <AppButton title="Review Order" icon="arrow-forward" onPress={handleNextStep} style={{ flex: 2 }} />
            </View>
          </View>
        )}

        {step === 3 && (
          <View>
            <View style={styles.summaryBox}>
              <View style={styles.calcRow}>
                <Text style={styles.calcKey}>Seller</Text>
                <Text style={styles.calcVal}>
                  {sellerType === 'registered' ? selectedCustomer?.name : `${walkinName} (Walk-In)`}
                </Text>
              </View>
              <View style={styles.calcRow}>
                <Text style={styles.calcKey}>Gold Type</Text>
                <Text style={[styles.calcVal, { textTransform: 'capitalize' }]}>{goldType}</Text>
              </View>
              <View style={styles.calcRow}>
                <Text style={styles.calcKey}>Weight</Text>
                <Text style={styles.calcVal}>{parseFloat(grams).toFixed(4)} g</Text>
              </View>
              {goldType === 'refined' ? (
                <>
                  <View style={styles.calcRow}>
                    <Text style={styles.calcKey}>Volume / Density</Text>
                    <Text style={styles.calcVal}>
                      {parseFloat(volume).toFixed(4)} · {refinedCalc.density.toFixed(2)}
                    </Text>
                  </View>
                  <View style={styles.calcRow}>
                    <Text style={styles.calcKey}>Payable Karat / Purity</Text>
                    <Text style={styles.calcVal}>
                      {refinedCalc.payableKarat.toFixed(2)} kt ({refinedCalc.purityPercent.toFixed(2)}%)
                    </Text>
                  </View>
                </>
              ) : (
                <View style={styles.calcRow}>
                  <Text style={styles.calcKey}>Total Blades</Text>
                  <Text style={styles.calcVal}>{ballsCalc.totalBlades.toFixed(4)}</Text>
                </View>
              )}
              <View style={[styles.calcRow, { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border }]}>
                <Text style={{ fontWeight: '800', fontSize: 15, color: Colors.textMain }}>Cash Payout</Text>
                <Text style={{ fontWeight: '900', fontSize: 20, color: Colors.danger }}>{formatGHS(totalPayout)}</Text>
              </View>
            </View>

            <View style={styles.wizardBtns}>
              <AppButton title="Back" variant="outline" onPress={() => setStep(2)} style={{ flex: 1 }} />
              <AppButton
                title="Confirm Purchase"
                icon="check-circle"
                variant="success"
                loading={submitting}
                onPress={handleConfirmPurchase}
                style={{ flex: 2 }}
              />
            </View>
          </View>
        )}
      </SheetModal>

      {/* RECEIPT DETAIL MODAL */}
      <SheetModal
        visible={!!selectedReceipt}
        title="Transaction Receipt"
        onClose={() => setSelectedReceipt(null)}
      >
        {selectedReceipt && (
          <View>
            <View style={styles.receiptCard}>
              <Text style={styles.receiptComp}>{settings.company_name || 'QWIK GOLD'}</Text>
              {settings.company_tagline ? <Text style={styles.receiptMeta}>{settings.company_tagline}</Text> : null}
              <Text style={styles.receiptRef}>{selectedReceipt.transaction_ref || `#TXN-${selectedReceipt.id}`}</Text>

              <View style={styles.receiptDivider} />
              <View style={styles.calcRow}>
                <Text style={styles.calcKey}>Date</Text>
                <Text style={styles.calcVal}>{formatDateTime(selectedReceipt.created_at)}</Text>
              </View>
              <View style={styles.calcRow}>
                <Text style={styles.calcKey}>Seller</Text>
                <Text style={styles.calcVal}>{selectedReceipt.seller_display || selectedReceipt.customer_name || 'Walk-In'}</Text>
              </View>
              {selectedReceipt.handled_by ? (
                <View style={styles.calcRow}>
                  <Text style={styles.calcKey}>Handled By</Text>
                  <Text style={styles.calcVal}>{selectedReceipt.handled_by}</Text>
                </View>
              ) : null}
              <View style={styles.calcRow}>
                <Text style={styles.calcKey}>Gold Type</Text>
                <Text style={[styles.calcVal, { textTransform: 'capitalize' }]}>{selectedReceipt.gold_type}</Text>
              </View>
              <View style={styles.calcRow}>
                <Text style={styles.calcKey}>Weight</Text>
                <Text style={styles.calcVal}>{Number(selectedReceipt.weight_grams).toFixed(4)} g</Text>
              </View>
              {selectedReceipt.gold_type === 'refined' ? (
                <>
                  {selectedReceipt.density ? (
                    <View style={styles.calcRow}>
                      <Text style={styles.calcKey}>Density / Pounds</Text>
                      <Text style={styles.calcVal}>
                        {Number(selectedReceipt.density).toFixed(2)} · {Number(selectedReceipt.pounds || 0).toFixed(2)} lbs
                      </Text>
                    </View>
                  ) : null}
                  {selectedReceipt.karat ? (
                    <View style={styles.calcRow}>
                      <Text style={styles.calcKey}>Karat</Text>
                      <Text style={styles.calcVal}>{Number(selectedReceipt.karat).toFixed(2)} kt</Text>
                    </View>
                  ) : null}
                </>
              ) : (
                selectedReceipt.total_blades ? (
                  <View style={styles.calcRow}>
                    <Text style={styles.calcKey}>Total Blades</Text>
                    <Text style={styles.calcVal}>{Number(selectedReceipt.total_blades).toFixed(4)}</Text>
                  </View>
                ) : null
              )}

              <View style={styles.receiptTotalRow}>
                <Text style={{ fontWeight: '700', color: Colors.textMain }}>Amount Paid</Text>
                <Text style={{ fontWeight: '900', fontSize: 18, color: Colors.danger }}>
                  {formatGHS(selectedReceipt.total_paid_ghs)}
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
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
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, paddingBottom: 8 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 9, fontSize: 14, color: Colors.textMain },
  listContent: { padding: 14, paddingTop: 6, gap: 10, paddingBottom: 30 },
  rowCard: { padding: 14 },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  txnRef: { fontSize: 12, fontWeight: '700', color: Colors.textMuted, fontFamily: 'monospace' },
  sellerName: { fontSize: 15, fontWeight: '800', color: Colors.textMain, marginTop: 2 },
  rowBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 10 },
  weightText: { fontSize: 13, fontWeight: '700', color: Colors.textSecondary },
  dateText: { fontSize: 11.5, color: Colors.textLight, marginTop: 2 },
  paidAmount: { fontSize: 16, fontWeight: '900', color: Colors.danger },
  stepLabel: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', marginBottom: 8 },
  pickerList: { maxHeight: 160, borderWidth: 1, borderColor: Colors.border, borderRadius: Radii.md, overflow: 'hidden' },
  pickerItem: { padding: 11, borderBottomWidth: 1, borderBottomColor: Colors.borderLight, flexDirection: 'row', justifyContent: 'space-between' },
  pickerItemSelected: { backgroundColor: Colors.primarySoft },
  pickerName: { fontSize: 14, fontWeight: '700', color: Colors.textMain },
  pickerMeta: { fontSize: 12, color: Colors.textMuted },
  calcPreview: { backgroundColor: Colors.bgMain, borderRadius: Radii.md, padding: 14, borderWidth: 1, borderColor: Colors.border, marginBottom: 14, gap: 5 },
  calcPreviewTitle: { fontSize: 11.5, fontWeight: '800', color: Colors.primary, textTransform: 'uppercase', marginBottom: 4 },
  calcRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 3 },
  calcKey: { fontSize: 13, color: Colors.textMuted, fontWeight: '600' },
  calcVal: { fontSize: 13.5, color: Colors.textMain, fontWeight: '700' },
  summaryBox: { backgroundColor: Colors.bgMain, borderRadius: Radii.md, padding: 16, borderWidth: 1, borderColor: Colors.border, marginBottom: 16, gap: 4 },
  wizardBtns: { flexDirection: 'row', gap: 10 },
  receiptCard: { backgroundColor: '#FAFAFA', borderRadius: Radii.lg, padding: 16, borderWidth: 1, borderColor: Colors.border },
  receiptComp: { textAlign: 'center', fontSize: 18, fontWeight: '900', color: Colors.primary, textTransform: 'uppercase' },
  receiptMeta: { textAlign: 'center', fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  receiptRef: { textAlign: 'center', fontSize: 12.5, fontWeight: '700', color: Colors.textSecondary, marginTop: 6 },
  receiptDivider: { borderBottomWidth: 1, borderStyle: 'dashed', borderBottomColor: Colors.border, marginVertical: 12 },
  receiptTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.white,
    padding: 12,
    borderRadius: Radii.md,
    marginTop: 10,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
});
