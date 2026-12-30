// app/ledger.tsx
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { api } from '../src/lib/api';
import { calculateRefinedGold } from '../src/lib/goldMath';
import { formatDateTime, formatGHS, formatNum } from '../src/lib/format';
import {
  AppButton,
  Card,
  EmptyState,
  InputField,
  LoadingView,
  SectionTitle,
  SheetModal,
} from '../src/components/UI';
import { Colors, Fonts, Radii, Shadows } from '../src/theme';
import { GoldType, MarketSaleItem } from '../src/types';

interface VaultStats {
  total_capital_ghs: number;
  current_local_price_ghs: number;
  gold_balls: { grams: number; total_balls_blades: number; guessed_value: number };
  refined_gold: { grams: number; volume: number; guessed_value: number };
  hold_gold_balls: { grams: number; total_balls_blades: number; guessed_value: number };
  hold_refined_gold: { grams: number; volume: number; guessed_value: number };
}

export default function LedgerVaultScreen() {
  const { settings, isAdmin, showToast } = useApp();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState<VaultStats | null>(null);
  const [sales, setSales] = useState<MarketSaleItem[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [simVisible, setSimVisible] = useState(false);
  const [simSource, setSimSource] = useState<'office_vault' | 'on_hold'>('office_vault');
  const [simType, setSimType] = useState<GoldType>('refined');
  const [estGrams, setEstGrams] = useState('');
  const [estVolume, setEstVolume] = useState('');
  const [estBlades, setEstBlades] = useState('');
  const [convRefGrams, setConvRefGrams] = useState('');
  const [convRefVol, setConvRefVol] = useState('');
  const [localPrice, setLocalPrice] = useState('');
  const [saleNotes, setSaleNotes] = useState('');

  const [detailSale, setDetailSale] = useState<MarketSaleItem | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [vaultStats, soldRes] = await Promise.all([
        api.get<VaultStats>('/ledger/vault_stats.php'),
        api.get<{ sales: MarketSaleItem[] }>('/ledger/sold_gold.php?limit=25'),
      ]);
      setStats(vaultStats);
      setSales(Array.isArray(soldRes?.sales) ? soldRes.sales : []);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load vault ledger', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const openSimulate = (source: 'office_vault' | 'on_hold', type: GoldType) => {
    if (!stats) return;
    setSimSource(source);
    setSimType(type);
    const balls = source === 'on_hold' ? stats.hold_gold_balls : stats.gold_balls;
    const ref = source === 'on_hold' ? stats.hold_refined_gold : stats.refined_gold;
    setEstGrams(String(type === 'balls' ? balls.grams || '' : ref.grams || ''));
    setEstVolume(String(type === 'refined' ? ref.volume || '' : ''));
    setEstBlades(String(type === 'balls' ? balls.total_balls_blades || '' : ''));
    setConvRefGrams('');
    setConvRefVol('');
    setLocalPrice(stats.current_local_price_ghs ? String(stats.current_local_price_ghs) : '');
    setSaleNotes('');
    setSimVisible(true);
  };

  const simCalc = useMemo(() => {
    const g = simType === 'balls' ? convRefGrams : estGrams;
    const v = simType === 'balls' ? convRefVol : estVolume;
    return calculateRefinedGold({
      grams: g,
      volume: v,
      pricePerPound: localPrice,
      discountPercent: settings.purity_discount_percent,
      formula: settings.calculation_formula,
    });
  }, [simType, convRefGrams, convRefVol, estGrams, estVolume, localPrice, settings]);

  const currentCostBasis = useMemo(() => {
    if (!stats) return 0;
    if (simSource === 'on_hold') {
      return simType === 'balls' ? stats.hold_gold_balls.guessed_value || 0 : stats.hold_refined_gold.guessed_value || 0;
    }
    return simType === 'balls' ? stats.gold_balls.guessed_value || 0 : stats.refined_gold.guessed_value || 0;
  }, [stats, simSource, simType]);

  const handleMoveToHold = () => {
    Alert.alert('Move Vault to Hold?', 'Move all company-owned gold in Office Vault to On-Hold queue?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Move to Hold',
        onPress: async () => {
          try {
            await api.post('/vault/move_to_hold.php', {});
            showToast('Gold moved to On-Hold queue', 'success');
            loadData(true);
          } catch (err: any) {
            showToast(err?.message || 'Failed to move gold', 'error');
          }
        },
      },
    ]);
  };

  const handleReturnToVault = () => {
    Alert.alert('Return to Vault?', 'Return all On-Hold gold back to Office Vault?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Return',
        onPress: async () => {
          try {
            await api.post('/vault/return_to_vault.php', {});
            showToast('Gold returned to Office Vault', 'success');
            loadData(true);
          } catch (err: any) {
            showToast(err?.message || 'Failed to return gold', 'error');
          }
        },
      },
    ]);
  };

  const handleConfirmAction = async () => {
    const p = parseFloat(localPrice);
    if (isNaN(p) || p <= 0) return showToast('Enter valid current local price', 'error');

    setSubmitting(true);
    try {
      if (simType === 'balls') {
        const bg = parseFloat(estGrams);
        const rg = parseFloat(convRefGrams);
        const rv = parseFloat(convRefVol);
        if (!bg || !rg || !rv) return showToast('Enter balls grams, refined grams, and refined volume', 'error');
        await api.post('/vault/convert_balls.php', {
          ownership_status: 'company_owned',
          source_location: simSource,
          balls_grams: bg,
          balls_blades: parseFloat(estBlades) || bg / 0.8,
          refined_grams: rg,
          refined_volume: rv,
          local_price: p,
        });
        showToast('Company gold balls converted to Refined Vault!', 'success');
      } else {
        const g = parseFloat(estGrams);
        const v = parseFloat(estVolume);
        if (!g || !v) return showToast('Enter refined grams and volume', 'error');
        await api.post('/sales/initiate_sale.php', {
          gold_type: 'refined',
          source_location: simSource,
          total_grams: g,
          total_volume: v,
          estimated_local_price: p,
          notes: saleNotes.trim() || '',
        });
        showToast('Market sale completed and revenue injected!', 'success');
      }
      setSimVisible(false);
      loadData(true);
    } catch (err: any) {
      showToast(err?.message || 'Action failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReverseSale = (sale: MarketSaleItem) => {
    Alert.alert('Reverse Pending Sale?', `Return gold from ${sale.sale_uid || `#${sale.id}`} back to Office Vault?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reverse Sale',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.post('/sales/reverse_sale.php', { sale_id: sale.id });
            showToast('Pending sale reversed', 'success');
            setDetailSale(null);
            loadData(true);
          } catch (err: any) {
            showToast(err?.message || 'Reverse failed', 'error');
          }
        },
      },
    ]);
  };

  if (loading || !stats) return <LoadingView label="Loading vault & market ledger..." />;

  const estProfit = simCalc.totalPayout - currentCostBasis;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={Colors.primary} />
      }
    >
      {/* Signature Dark Liquidity Hero */}
      <View style={styles.heroCard}>
        <Text style={styles.heroLabel}>Office Capital Liquidity</Text>
        <Text style={styles.heroVal}>{formatGHS(stats.total_capital_ghs)}</Text>
        {stats.current_local_price_ghs > 0 ? (
          <Text style={styles.heroMeta}>
            Market Benchmark · {formatGHS(stats.current_local_price_ghs)} / lb
          </Text>
        ) : null}
      </View>

      {/* Office Vault Section */}
      <SectionTitle
        title="Office Vault"
        subtitle="Active company-owned stock"
        right={
          stats.gold_balls.grams + stats.refined_gold.grams > 0 ? (
            <AppButton
              title="Hold All"
              icon="pause-circle-outline"
              variant="outline"
              compact
              onPress={handleMoveToHold}
            />
          ) : null
        }
      />
      <View style={styles.twoCol}>
        <Card style={styles.vaultCard}>
          <View style={[styles.vaultIcon, { backgroundColor: Colors.primarySoft }]}>
            <MaterialIcons name="auto-awesome" size={18} color={Colors.primary} />
          </View>
          <Text style={styles.vaultLabel}>Refined Gold</Text>
          <Text style={styles.vaultGrams}>{formatNum(stats.refined_gold.grams)} g</Text>
          <Text style={styles.vaultSub}>Vol {formatNum(stats.refined_gold.volume, 4)}</Text>
          {isAdmin && <Text style={styles.vaultSub}>Cost {formatGHS(stats.refined_gold.guessed_value, 0)}</Text>}
          <AppButton
            title="Sell"
            icon="sell"
            compact
            disabled={(stats.refined_gold.grams || 0) <= 0}
            onPress={() => openSimulate('office_vault', 'refined')}
            style={{ marginTop: 14 }}
          />
        </Card>

        <Card style={styles.vaultCard}>
          <View style={[styles.vaultIcon, { backgroundColor: Colors.goldSoft }]}>
            <MaterialIcons name="lens" size={18} color={Colors.goldBright} />
          </View>
          <Text style={styles.vaultLabel}>Gold Balls</Text>
          <Text style={styles.vaultGrams}>{formatNum(stats.gold_balls.grams)} g</Text>
          <Text style={styles.vaultSub}>Blades {formatNum(stats.gold_balls.total_balls_blades)}</Text>
          {isAdmin && <Text style={styles.vaultSub}>Cost {formatGHS(stats.gold_balls.guessed_value, 0)}</Text>}
          <AppButton
            title="Convert"
            icon="local-fire-department"
            variant="warning"
            compact
            disabled={(stats.gold_balls.grams || 0) <= 0}
            onPress={() => openSimulate('office_vault', 'balls')}
            style={{ marginTop: 14 }}
          />
        </Card>
      </View>

      {/* On-Hold Vault Section */}
      <SectionTitle
        title="On-Hold Queue"
        subtitle="Reserved stock awaiting action"
        right={
          stats.hold_gold_balls.grams + stats.hold_refined_gold.grams > 0 ? (
            <AppButton title="Return All" icon="undo" variant="outline" compact onPress={handleReturnToVault} />
          ) : null
        }
      />
      <View style={styles.twoCol}>
        <Card style={styles.vaultCard}>
          <Text style={styles.vaultLabel}>Hold Refined</Text>
          <Text style={styles.vaultGrams}>{formatNum(stats.hold_refined_gold.grams)} g</Text>
          <AppButton
            title="Sell Hold"
            compact
            variant="outline"
            disabled={(stats.hold_refined_gold.grams || 0) <= 0}
            onPress={() => openSimulate('on_hold', 'refined')}
            style={{ marginTop: 12 }}
          />
        </Card>

        <Card style={styles.vaultCard}>
          <Text style={styles.vaultLabel}>Hold Balls</Text>
          <Text style={styles.vaultGrams}>{formatNum(stats.hold_gold_balls.grams)} g</Text>
          <AppButton
            title="Convert Hold"
            compact
            variant="outline"
            disabled={(stats.hold_gold_balls.grams || 0) <= 0}
            onPress={() => openSimulate('on_hold', 'balls')}
            style={{ marginTop: 12 }}
          />
        </Card>
      </View>

      {/* Sold Gold History */}
      <SectionTitle title="Market Sales & Conversions" subtitle={`${sales.length} recent record(s)`} />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {sales.length === 0 ? (
          <EmptyState icon="storefront" title="No market sales recorded yet" />
        ) : (
          sales.map((sale, idx) => {
            const cash = Number(sale.actual_cash ?? sale.estimated_cash) || 0;
            const profit =
              sale.net_profit_ghs !== null && sale.net_profit_ghs !== undefined ? Number(sale.net_profit_ghs) : null;
            const isCompleted = sale.status === 'completed';
            return (
              <TouchableOpacity
                key={sale.id}
                activeOpacity={0.72}
                onPress={() => setDetailSale(sale)}
                style={[styles.saleRow, idx < sales.length - 1 && styles.divider]}
              >
                <View
                  style={[
                    styles.saleIcon,
                    { backgroundColor: isCompleted ? Colors.successSoft : Colors.goldSoft },
                  ]}
                >
                  <MaterialIcons
                    name={isCompleted ? 'storefront' : 'schedule'}
                    size={18}
                    color={isCompleted ? Colors.success : Colors.goldBright}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.saleUid} numberOfLines={1}>
                    {sale.sale_uid || `SALE-${sale.id}`} · {sale.gold_type === 'refined' ? 'Refined' : 'Balls'}
                  </Text>
                  <Text style={styles.saleSub}>
                    {formatNum(sale.actual_grams_market || sale.total_grams)} g · {formatDateTime(sale.created_at)}
                  </Text>
                </View>

                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.saleCash}>{formatGHS(cash, 0)}</Text>
                  {isAdmin && profit !== null ? (
                    <Text
                      style={[
                        styles.saleProfit,
                        { color: profit >= 0 ? Colors.success : Colors.danger },
                      ]}
                    >
                      {profit >= 0 ? '+' : ''}
                      {formatGHS(profit, 0)}
                    </Text>
                  ) : (
                    <Text style={[styles.saleProfit, { color: isCompleted ? Colors.success : Colors.goldBright }]}>
                      {isCompleted ? 'Completed' : 'Pending'}
                    </Text>
                  )}
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </Card>

      {/* SIMULATE & SELL / CONVERT MODAL */}
      <SheetModal
        visible={simVisible}
        title={simType === 'balls' ? 'Convert Gold Balls to Refined' : 'Initiate Refined Market Sale'}
        onClose={() => setSimVisible(false)}
      >
        <InputField
          label={simType === 'balls' ? 'Balls Grams Used' : 'Refined Grams'}
          required
          keyboardType="decimal-pad"
          value={estGrams}
          onChangeText={setEstGrams}
          suffix="g"
        />

        {simType === 'balls' ? (
          <>
            <InputField label="Est. Blades" keyboardType="decimal-pad" value={estBlades} onChangeText={setEstBlades} />
            <InputField
              label="New Converted Refined Grams"
              required
              keyboardType="decimal-pad"
              value={convRefGrams}
              onChangeText={setConvRefGrams}
              suffix="g"
            />
            <InputField
              label="New Converted Refined Volume"
              required
              keyboardType="decimal-pad"
              value={convRefVol}
              onChangeText={setConvRefVol}
              suffix="v"
            />
          </>
        ) : (
          <InputField
            label="Refined Water Volume"
            required
            keyboardType="decimal-pad"
            value={estVolume}
            onChangeText={setEstVolume}
            suffix="v"
          />
        )}

        <InputField
          label="Local Market Price (23kt / Pound)"
          required
          keyboardType="decimal-pad"
          value={localPrice}
          onChangeText={setLocalPrice}
          suffix="GHS"
        />

        {simType === 'refined' && (
          <InputField label="Notes" placeholder="Optional sale notes" value={saleNotes} onChangeText={setSaleNotes} />
        )}

        <View style={styles.previewBox}>
          <View style={styles.previewRow}>
            <Text style={styles.previewKey}>Pounds / Density</Text>
            <Text style={styles.previewVal}>
              {simCalc.pounds.toFixed(2)} lbs · {simCalc.density.toFixed(2)}
            </Text>
          </View>
          <View style={styles.previewRow}>
            <Text style={styles.previewKey}>Payable Karat / Purity</Text>
            <Text style={styles.previewVal}>
              {simCalc.payableKarat.toFixed(2)} kt · {simCalc.purityPercent.toFixed(2)}%
            </Text>
          </View>
          {simCalc.density > 19.32 && (
            <Text style={styles.densityNote}>
              Density exceeds 19.26 (volume very small for grams) — Karat capped at 24kt max.
            </Text>
          )}
          <View style={styles.previewTotalRow}>
            <Text style={styles.previewTotalLabel}>Est. Total Cash</Text>
            <Text style={styles.previewTotalVal}>{formatGHS(simCalc.totalPayout, 0)}</Text>
          </View>
          {isAdmin && (
            <View style={styles.previewRow}>
              <Text style={styles.previewKey}>Est. Profit (vs {formatGHS(currentCostBasis, 0)} cost)</Text>
              <Text
                style={[
                  styles.previewProfit,
                  { color: estProfit >= 0 ? Colors.success : Colors.danger },
                ]}
              >
                {estProfit >= 0 ? '+' : ''}
                {formatGHS(estProfit, 2)}
              </Text>
            </View>
          )}
        </View>

        <AppButton
          title={simType === 'balls' ? 'Confirm Conversion' : 'Complete Market Sale'}
          icon="check-circle"
          variant={simType === 'balls' ? 'warning' : 'success'}
          loading={submitting}
          onPress={handleConfirmAction}
        />
      </SheetModal>

      {/* SALE DETAILS MODAL */}
      <SheetModal
        visible={!!detailSale}
        title={detailSale?.sale_uid || 'Sale Details'}
        onClose={() => setDetailSale(null)}
      >
        {detailSale && (
          <View style={{ gap: 12 }}>
            <View style={styles.previewBox}>
              <View style={styles.previewRow}>
                <Text style={styles.previewKey}>Type / Status</Text>
                <Text style={styles.previewVal}>
                  {detailSale.gold_type.toUpperCase()} · {detailSale.status.toUpperCase()}
                </Text>
              </View>
              <View style={styles.previewRow}>
                <Text style={styles.previewKey}>Weight</Text>
                <Text style={styles.previewVal}>
                  {formatNum(detailSale.actual_grams_market || detailSale.total_grams, 4)} g
                </Text>
              </View>
              <View style={styles.previewRow}>
                <Text style={styles.previewKey}>Revenue</Text>
                <Text style={[styles.previewVal, { color: Colors.success }]}>
                  {formatGHS(detailSale.actual_cash ?? detailSale.estimated_cash)}
                </Text>
              </View>
              {isAdmin && detailSale.total_cost !== undefined && (
                <View style={styles.previewRow}>
                  <Text style={styles.previewKey}>Cost Basis</Text>
                  <Text style={styles.previewVal}>{formatGHS(detailSale.total_cost)}</Text>
                </View>
              )}
              {isAdmin && detailSale.net_profit_ghs !== null && detailSale.net_profit_ghs !== undefined && (
                <View style={styles.previewRow}>
                  <Text style={styles.previewKey}>Net Profit</Text>
                  <Text
                    style={[
                      styles.previewVal,
                      { color: Number(detailSale.net_profit_ghs) >= 0 ? Colors.success : Colors.danger },
                    ]}
                  >
                    {formatGHS(detailSale.net_profit_ghs)}
                  </Text>
                </View>
              )}
              {detailSale.notes ? (
                <View style={styles.previewRow}>
                  <Text style={styles.previewKey}>Notes</Text>
                  <Text style={styles.previewVal}>{detailSale.notes}</Text>
                </View>
              ) : null}
            </View>
            {detailSale.status === 'pending' && (
              <AppButton
                title="Reverse Pending Sale"
                icon="undo"
                variant="danger"
                onPress={() => handleReverseSale(detailSale)}
              />
            )}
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
    padding: 24,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.elevated,
  },
  heroLabel: {
    fontFamily: Fonts.semi,
    fontSize: 13.5,
    color: Colors.textMuted,
  },
  heroVal: {
    fontFamily: Fonts.displayBold,
    fontSize: 34,
    color: Colors.textMain,
    letterSpacing: -0.9,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  heroMeta: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: Colors.cobalt,
    marginTop: 8,
    fontVariant: ['tabular-nums'],
  },
  twoCol: { flexDirection: 'row', gap: 12 },
  vaultCard: { flex: 1, padding: 18, borderRadius: Radii.lg },
  vaultIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  vaultLabel: { fontFamily: Fonts.medium, fontSize: 12.5, color: Colors.textMuted },
  vaultGrams: {
    fontFamily: Fonts.displayBold,
    fontSize: 21,
    color: Colors.textMain,
    marginTop: 3,
    fontVariant: ['tabular-nums'],
  },
  vaultSub: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  saleRow: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: Colors.divider },
  saleIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saleUid: { fontFamily: Fonts.semi, fontSize: 14, color: Colors.textMain },
  saleSub: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 3,
    fontVariant: ['tabular-nums'],
  },
  saleCash: {
    fontFamily: Fonts.displaySemi,
    fontSize: 15,
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
  },
  saleProfit: {
    fontFamily: Fonts.semi,
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  previewBox: {
    backgroundColor: Colors.bgMain,
    borderRadius: Radii.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: 16,
    gap: 8,
  },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  previewKey: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.textMuted },
  previewVal: {
    fontFamily: Fonts.displaySemi,
    fontSize: 14,
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
  },
  densityNote: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: Colors.gold,
    lineHeight: 17,
  },
  previewTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  previewTotalLabel: { fontFamily: Fonts.semi, fontSize: 14, color: Colors.textMain },
  previewTotalVal: {
    fontFamily: Fonts.displayBold,
    fontSize: 20,
    color: Colors.primary,
    fontVariant: ['tabular-nums'],
  },
  previewProfit: {
    fontFamily: Fonts.displaySemi,
    fontSize: 14.5,
    fontVariant: ['tabular-nums'],
  },
});
