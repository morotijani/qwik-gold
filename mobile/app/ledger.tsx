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
  Badge,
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

interface SaleDetailsPayload {
  sale: MarketSaleItem & { transaction_ref?: string | null };
  merged_sales: (MarketSaleItem & { total_cost?: number | string })[];
  constituents: {
    smelted: { count: number; grams: number };
    direct_purchased: { count: number; grams: number };
    total_items: number;
  };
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
  const [saleDetails, setSaleDetails] = useState<SaleDetailsPayload | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const openSaleDetails = async (sale: MarketSaleItem) => {
    setDetailSale(sale);
    setSaleDetails(null);
    setLoadingDetails(true);
    try {
      const res = await api.get<SaleDetailsPayload>(`/ledger/sold_gold_details.php?sale_id=${sale.id}`);
      if (res?.sale) {
        setSaleDetails({
          ...res,
          sale: {
            ...sale,
            ...res.sale,
            handler_name: res.sale.handler_name || sale.handler_name,
          },
          merged_sales: Array.isArray(res.merged_sales) ? res.merged_sales : [],
          constituents: res.constituents || {
            smelted: { count: 0, grams: 0 },
            direct_purchased: { count: 0, grams: 0 },
            total_items: 0,
          },
        });
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to load full sale details', 'error');
    } finally {
      setLoadingDetails(false);
    }
  };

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
                onPress={() => openSaleDetails(sale)}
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

      {/* SALE DETAILS MODAL — FULL WEB PARITY */}
      <SheetModal
        visible={!!detailSale}
        title="Sold Gold Details"
        onClose={() => {
          setDetailSale(null);
          setSaleDetails(null);
        }}
      >
        {detailSale && (() => {
          const s = saleDetails?.sale || detailSale;
          const consts = saleDetails?.constituents;
          const merged = saleDetails?.merged_sales || [];
          const isCompleted = s.status === 'completed';
          const isBalls = s.gold_type === 'balls';

          const costBasis = Number(s.total_cost) || 0;
          const actualCash = Number(s.actual_cash ?? s.estimated_cash) || 0;
          const estCash = Number(s.estimated_cash) || 0;
          const hasProfit =
            isAdmin &&
            ((s.net_profit_ghs !== null && s.net_profit_ghs !== undefined) || s.total_cost !== undefined);
          const netDiff =
            s.net_profit_ghs !== null && s.net_profit_ghs !== undefined
              ? Number(s.net_profit_ghs)
              : actualCash - costBasis;
          const isProfit = netDiff >= 0;

          return loadingDetails && !saleDetails ? (
            <LoadingView label="Loading full sale details..." />
          ) : (
            <View style={{ gap: 14 }}>
              {/* Header */}
              <View style={styles.detailHeaderCard}>
                <View style={styles.detailHeaderTop}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={styles.detailRef} numberOfLines={1}>
                      {s.transaction_ref || s.sale_uid || `SALE-${s.id}`}
                    </Text>
                    <Text style={styles.detailDate}>
                      {formatDateTime(s.created_at)} · {isBalls ? 'Gold Balls' : 'Refined Gold'}
                    </Text>
                    {s.handler_name ? (
                      <Text style={styles.detailHandler}>Handled by {s.handler_name}</Text>
                    ) : null}
                  </View>
                  <Badge
                    label={isCompleted ? 'Completed' : 'Pending'}
                    icon={isCompleted ? 'check-circle' : 'schedule'}
                    color={isCompleted ? Colors.success : Colors.gold}
                    bg={isCompleted ? Colors.successSoft : Colors.goldSoft}
                  />
                </View>
              </View>

              {/* Stock Origins */}
              {consts && consts.total_items > 0 && (
                <View style={styles.detailSectionCard}>
                  <Text style={styles.detailSectionLabel}>
                    Stock Origins ({consts.total_items} {consts.total_items === 1 ? 'batch' : 'batches'})
                  </Text>
                  <View style={styles.originGrid}>
                    {consts.smelted.count > 0 && (
                      <View style={styles.originTile}>
                        <View style={styles.originTitleRow}>
                          <MaterialIcons name="local-fire-department" size={15} color={Colors.goldBright} />
                          <Text style={[styles.originTitle, { color: Colors.gold }]}>Converted / Smelted</Text>
                        </View>
                        <Text style={styles.originGrams}>{formatNum(consts.smelted.grams, 2)} g</Text>
                        <Text style={styles.originCount}>
                          {consts.smelted.count} {consts.smelted.count === 1 ? 'lot' : 'lots'}
                        </Text>
                      </View>
                    )}
                    {consts.direct_purchased.count > 0 && (
                      <View style={styles.originTile}>
                        <View style={styles.originTitleRow}>
                          <MaterialIcons name="shopping-bag" size={15} color={Colors.primary} />
                          <Text style={[styles.originTitle, { color: Colors.cobalt }]}>Direct Purchased</Text>
                        </View>
                        <Text style={styles.originGrams}>{formatNum(consts.direct_purchased.grams, 2)} g</Text>
                        <Text style={styles.originCount}>
                          {consts.direct_purchased.count} {consts.direct_purchased.count === 1 ? 'lot' : 'lots'}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              )}

              {/* Merged Sub-Sales */}
              {merged.length > 0 && (
                <View style={styles.mergedSectionCard}>
                  <View style={styles.originTitleRow}>
                    <MaterialIcons name="call-merge" size={16} color={Colors.purple} />
                    <Text style={[styles.detailSectionLabel, { color: Colors.purple, marginBottom: 0 }]}>
                      Merged From ({merged.length} Sales)
                    </Text>
                  </View>
                  <View style={{ gap: 8, marginTop: 10 }}>
                    {merged.map((ms) => (
                      <View key={ms.id} style={styles.mergedRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.mergedTitle}>
                            {ms.sale_uid || `SALE-${ms.id}`} · {ms.gold_type === 'balls' ? 'Balls' : 'Refined'}
                          </Text>
                          <Text style={styles.mergedSub}>
                            {formatNum(ms.total_grams, 4)} g
                            {isAdmin && ms.total_cost !== undefined
                              ? ` · Cap ${formatGHS(ms.total_cost)}`
                              : ''}
                          </Text>
                        </View>
                        <Text style={styles.mergedEst}>Est {formatGHS(ms.estimated_cash)}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {/* Full Financial & Physical Breakdown Cards */}
              {isBalls ? (
                <>
                  <View style={styles.detailSectionCard}>
                    <View style={styles.cardHeaderRow}>
                      <MaterialIcons name="scatter-plot" size={17} color={Colors.goldBright} />
                      <Text style={styles.cardHeaderTitle}>Original Gold Balls</Text>
                    </View>
                    <View style={styles.previewRow}>
                      <Text style={styles.previewKey}>Est. Weight</Text>
                      <Text style={styles.previewVal}>{formatNum(s.total_grams, 4)} g</Text>
                    </View>
                    <View style={styles.previewRow}>
                      <Text style={styles.previewKey}>Est. Blades</Text>
                      <Text style={styles.previewVal}>{formatNum(s.total_blades || 0, 4)}</Text>
                    </View>
                    {isAdmin && (
                      <View style={styles.detailSubTotalRow}>
                        <Text style={styles.detailSubTotalLabel}>Total Capital Spent</Text>
                        <Text style={styles.detailSubTotalVal} numberOfLines={1} adjustsFontSizeToFit>
                          {formatGHS(costBasis)}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.detailSectionCard}>
                    <View style={styles.cardHeaderRow}>
                      <MaterialIcons name="diamond" size={17} color={Colors.success} />
                      <Text style={styles.cardHeaderTitle}>Converted Refined Gold</Text>
                    </View>
                    <View style={styles.previewRow}>
                      <Text style={styles.previewKey}>Refined Weight</Text>
                      <Text style={styles.previewVal}>{formatNum(s.actual_grams_market || 0, 4)} g</Text>
                    </View>
                    <View style={styles.previewRow}>
                      <Text style={styles.previewKey}>Refined Volume</Text>
                      <Text style={styles.previewVal}>{formatNum(s.actual_volume_market || 0, 4)}</Text>
                    </View>
                    <View style={styles.previewRow}>
                      <Text style={styles.previewKey}>Local Price</Text>
                      <Text style={styles.previewVal}>{formatGHS(s.actual_local_price || s.estimated_local_price || 0)}</Text>
                    </View>
                    <View style={styles.detailSubTotalRow}>
                      <Text style={styles.detailSubTotalLabel}>Est. Total Cash</Text>
                      <Text
                        style={[styles.detailSubTotalVal, { color: Colors.success }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {formatGHS(actualCash)}
                      </Text>
                    </View>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.detailSectionCard}>
                    <View style={styles.cardHeaderRow}>
                      <MaterialIcons name="account-balance-wallet" size={17} color={Colors.goldBright} />
                      <Text style={styles.cardHeaderTitle}>Initial Capital & Estimate</Text>
                    </View>
                    {isAdmin && (
                      <View style={styles.previewRow}>
                        <Text style={styles.previewKey}>Total Direct Capital</Text>
                        <Text style={styles.previewVal}>{formatGHS(costBasis)}</Text>
                      </View>
                    )}
                    <View style={styles.previewRow}>
                      <Text style={styles.previewKey}>Estimated Weight</Text>
                      <Text style={styles.previewVal}>{formatNum(s.total_grams, 4)} g</Text>
                    </View>
                    {s.total_volume !== undefined && Number(s.total_volume) > 0 && (
                      <View style={styles.previewRow}>
                        <Text style={styles.previewKey}>Estimated Volume</Text>
                        <Text style={styles.previewVal}>{formatNum(s.total_volume, 4)}</Text>
                      </View>
                    )}
                    {s.estimated_local_price !== undefined && Number(s.estimated_local_price) > 0 && (
                      <View style={styles.previewRow}>
                        <Text style={styles.previewKey}>Estimated Price</Text>
                        <Text style={styles.previewVal}>{formatGHS(s.estimated_local_price)}</Text>
                      </View>
                    )}
                    <View style={styles.detailSubTotalRow}>
                      <Text style={styles.detailSubTotalLabel}>Estimated Return</Text>
                      <Text style={styles.detailSubTotalVal} numberOfLines={1} adjustsFontSizeToFit>
                        {formatGHS(estCash)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.detailSectionCard}>
                    <View style={styles.cardHeaderRow}>
                      <MaterialIcons name="storefront" size={17} color={Colors.success} />
                      <Text style={styles.cardHeaderTitle}>Market Final Actuals</Text>
                    </View>
                    <View style={styles.previewRow}>
                      <Text style={styles.previewKey}>Final Weight</Text>
                      <Text style={styles.previewVal}>{formatNum(s.actual_grams_market || s.total_grams, 4)} g</Text>
                    </View>
                    <View style={styles.previewRow}>
                      <Text style={styles.previewKey}>Final Volume</Text>
                      <Text style={styles.previewVal}>{formatNum(s.actual_volume_market || s.total_volume || 0, 4)}</Text>
                    </View>
                    <View style={styles.previewRow}>
                      <Text style={styles.previewKey}>Market Price</Text>
                      <Text style={styles.previewVal}>{formatGHS(s.actual_local_price || s.estimated_local_price || 0)}</Text>
                    </View>
                    <View style={styles.detailSubTotalRow}>
                      <Text style={styles.detailSubTotalLabel}>Actual Brought In</Text>
                      <Text
                        style={[styles.detailSubTotalVal, { color: Colors.success }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {formatGHS(actualCash)}
                      </Text>
                    </View>
                  </View>
                </>
              )}

              {/* True Net Profit / Loss Highlight (Admin Only) */}
              {hasProfit && (
                <View
                  style={[
                    styles.profitBanner,
                    {
                      backgroundColor: isProfit ? Colors.successSoft : Colors.dangerSoft,
                      borderColor: isProfit ? '#A7F3D0' : '#FECACA',
                    },
                  ]}
                >
                  <Text style={[styles.profitBannerLabel, { color: isProfit ? Colors.success : Colors.danger }]}>
                    {isProfit ? 'True Net Profit' : 'Net Loss'}
                  </Text>
                  <Text
                    style={[styles.profitBannerVal, { color: isProfit ? Colors.success : Colors.danger }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {netDiff > 0 ? '+' : netDiff < 0 ? '−' : ''}
                    {formatGHS(Math.abs(netDiff))}
                  </Text>
                </View>
              )}

              {/* Notes */}
              {s.notes ? (
                <View style={styles.detailSectionCard}>
                  <Text style={styles.detailSectionLabel}>Notes</Text>
                  <Text style={styles.detailNotesText}>{s.notes}</Text>
                </View>
              ) : null}

              {s.status === 'pending' && (
                <AppButton
                  title="Reverse Pending Sale"
                  icon="undo"
                  variant="danger"
                  onPress={() => handleReverseSale(s)}
                />
              )}

              <AppButton
                title="Close Details"
                variant="ghost"
                onPress={() => {
                  setDetailSale(null);
                  setSaleDetails(null);
                }}
              />
            </View>
          );
        })()}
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
  detailHeaderCard: {
    backgroundColor: Colors.bgMain,
    borderRadius: Radii.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  detailHeaderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  detailRef: {
    fontFamily: Fonts.displayBold,
    fontSize: 18,
    color: Colors.textMain,
  },
  detailDate: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: Colors.textMuted,
    marginTop: 3,
  },
  detailHandler: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.textLight,
    marginTop: 2,
  },
  detailSectionCard: {
    backgroundColor: Colors.bgMain,
    borderRadius: Radii.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    gap: 6,
  },
  detailSectionLabel: {
    fontFamily: Fonts.semi,
    fontSize: 12.5,
    color: Colors.textMuted,
    marginBottom: 6,
  },
  originGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  originTile: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: Radii.md,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  originTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  originTitle: {
    fontFamily: Fonts.semi,
    fontSize: 12,
  },
  originGrams: {
    fontFamily: Fonts.displayBold,
    fontSize: 18,
    color: Colors.textMain,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  originCount: {
    fontFamily: Fonts.regular,
    fontSize: 11.5,
    color: Colors.textMuted,
    marginTop: 2,
  },
  mergedSectionCard: {
    backgroundColor: Colors.purpleSoft,
    borderRadius: Radii.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  mergedRow: {
    backgroundColor: Colors.white,
    borderRadius: Radii.md,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  mergedTitle: {
    fontFamily: Fonts.semi,
    fontSize: 13.5,
    color: Colors.textMain,
  },
  mergedSub: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  mergedEst: {
    fontFamily: Fonts.displaySemi,
    fontSize: 13.5,
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 6,
  },
  cardHeaderTitle: {
    fontFamily: Fonts.displaySemi,
    fontSize: 15.5,
    color: Colors.textMain,
  },
  detailSubTotalRow: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  detailSubTotalLabel: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: Colors.textMuted,
  },
  detailSubTotalVal: {
    fontFamily: Fonts.displayBold,
    fontSize: 22,
    color: Colors.textMain,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  profitBanner: {
    borderRadius: Radii.lg,
    padding: 18,
    borderWidth: 1.5,
    gap: 4,
  },
  profitBannerLabel: {
    fontFamily: Fonts.semi,
    fontSize: 13,
  },
  profitBannerVal: {
    fontFamily: Fonts.displayBold,
    fontSize: 28,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  detailNotesText: {
    fontFamily: Fonts.regular,
    fontSize: 13.5,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
});
