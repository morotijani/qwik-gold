// app/(tabs)/calculator.tsx
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../../src/context/AppContext';
import { calculateGoldBalls, calculateRefinedGold } from '../../src/lib/goldMath';
import { formatGHS, formatNum } from '../../src/lib/format';
import { AppButton, SegmentedControl } from '../../src/components/UI';
import { Colors, Radii, Shadows } from '../../src/theme';
import { GoldType } from '../../src/types';

export default function CalculatorScreen() {
  const { settings, setPurchasePrefill } = useApp();
  const router = useRouter();

  const [goldType, setGoldType] = useState<GoldType>('refined');
  const [weight, setWeight] = useState('');
  const [volume, setVolume] = useState('');
  const [pricePound, setPricePound] = useState('');
  const [priceBlade, setPriceBlade] = useState('');

  const discountPercent = settings.purity_discount_percent ?? 0.7;
  const formula = settings.calculation_formula || 'mayrocy';
  const formulaLabel = formula === 'nwdgc' ? 'NWDGC Standard' : 'Mayrocy Standard';

  const refined = useMemo(
    () =>
      calculateRefinedGold({
        grams: weight,
        volume,
        pricePerPound: pricePound,
        discountPercent,
        formula,
      }),
    [weight, volume, pricePound, discountPercent, formula]
  );

  const balls = useMemo(() => calculateGoldBalls(weight, priceBlade), [weight, priceBlade]);

  const handleReset = () => {
    setWeight('');
    setVolume('');
    setPricePound('');
    setPriceBlade('');
  };

  const handleCreatePurchase = () => {
    setPurchasePrefill({
      goldType,
      grams: weight,
      volume: goldType === 'refined' ? volume : '',
      pricePerPound: goldType === 'refined' ? pricePound : '',
      pricePerBlade: goldType === 'balls' ? priceBlade : '',
    });
    router.push('/(tabs)/purchases');
  };

  const showLowKaratWarning = goldType === 'refined' && refined.density > 0 && refined.payableKarat > 0 && refined.payableKarat < 14;
  const showHighDensityWarning = goldType === 'refined' && refined.density > 19.32;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: Colors.bgMain }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Top Row: Standard Pill + Clear */}
        <View style={styles.topRow}>
          <View>
            <Text style={styles.brandBadge}>{settings.company_name || 'Qwik Gold'} Calc</Text>
            <Text style={styles.brandSub}>{formulaLabel} · {discountPercent}% Discount</Text>
          </View>
          <TouchableOpacity style={styles.clearBtn} onPress={handleReset} activeOpacity={0.75}>
            <MaterialIcons name="refresh" size={16} color={Colors.primary} />
            <Text style={styles.clearBtnText}>Clear</Text>
          </TouchableOpacity>
        </View>

        {/* Gold Type Mode Switcher */}
        <SegmentedControl
          value={goldType}
          onChange={setGoldType}
          options={[
            { label: 'Refined Gold', value: 'refined', icon: 'diamond' },
            { label: 'Gold Balls', value: 'balls', icon: 'scatter-plot' },
          ]}
        />

        {/* CARD 1: Soft Pastel Yellow Input Card */}
        <View style={styles.inputCard}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.yellowDot} />
            <Text style={styles.inputCardTitle}>
              <Text style={{ fontWeight: '800' }}>Input</Text> details of gold below.
            </Text>
          </View>

          {goldType === 'refined' ? (
            <>
              <View style={styles.twoCol}>
                <View style={styles.whiteTile}>
                  <Text style={styles.tileLabel}>Top Weight</Text>
                  <View style={styles.tileField}>
                    <TextInput
                      style={styles.tileInput}
                      keyboardType="decimal-pad"
                      placeholder="0.00"
                      placeholderTextColor={Colors.textLight}
                      value={weight}
                      onChangeText={setWeight}
                    />
                    <Text style={styles.tileUnit}>g</Text>
                  </View>
                </View>

                <View style={styles.whiteTile}>
                  <Text style={styles.tileLabel}>Water (Down)</Text>
                  <View style={styles.tileField}>
                    <TextInput
                      style={styles.tileInput}
                      keyboardType="decimal-pad"
                      placeholder="0.00"
                      placeholderTextColor={Colors.textLight}
                      value={volume}
                      onChangeText={setVolume}
                    />
                    <Text style={styles.tileUnit}>v</Text>
                  </View>
                </View>
              </View>

              <View style={[styles.whiteTile, { marginTop: 10 }]}>
                <Text style={styles.tileLabel}>Price (23kt / Pound)</Text>
                <View style={styles.tileField}>
                  <TextInput
                    style={styles.tileInput}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={Colors.textLight}
                    value={pricePound}
                    onChangeText={setPricePound}
                  />
                  <Text style={styles.tileUnit}>GHS</Text>
                </View>
              </View>
            </>
          ) : (
            <>
              <View style={styles.twoCol}>
                <View style={styles.whiteTile}>
                  <Text style={styles.tileLabel}>Top Weight</Text>
                  <View style={styles.tileField}>
                    <TextInput
                      style={styles.tileInput}
                      keyboardType="decimal-pad"
                      placeholder="0.00"
                      placeholderTextColor={Colors.textLight}
                      value={weight}
                      onChangeText={setWeight}
                    />
                    <Text style={styles.tileUnit}>g</Text>
                  </View>
                </View>

                <View style={[styles.whiteTile, { backgroundColor: '#F8FAFC' }]}>
                  <Text style={styles.tileLabel}>Total Blades</Text>
                  <View style={styles.tileField}>
                    <Text style={[styles.tileInput, { color: Colors.textSecondary }]}>
                      {balls.totalBlades.toFixed(4)}
                    </Text>
                    <Text style={styles.tileUnit}>bld</Text>
                  </View>
                </View>
              </View>

              <View style={[styles.whiteTile, { marginTop: 10 }]}>
                <Text style={styles.tileLabel}>Price per Blade</Text>
                <View style={styles.tileField}>
                  <TextInput
                    style={styles.tileInput}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={Colors.textLight}
                    value={priceBlade}
                    onChangeText={setPriceBlade}
                  />
                  <Text style={styles.tileUnit}>GHS</Text>
                </View>
              </View>
            </>
          )}
        </View>

        {/* CARD 2: Vibrant Royal Blue Results Card */}
        <View style={styles.resultsCard}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.yellowDot} />
            <Text style={styles.resultsCardTitle}>
              <Text style={{ fontWeight: '800' }}>Results</Text> calculated below.
            </Text>
          </View>

          {showLowKaratWarning && (
            <View style={styles.warnBanner}>
              <MaterialIcons name="error" size={18} color="#B45309" />
              <Text style={styles.warnText}>Low karat reading (&lt;14kt). Confirm sample before saving.</Text>
            </View>
          )}

          {showHighDensityWarning && (
            <View style={styles.warnBanner}>
              <MaterialIcons name="warning" size={18} color="#B45309" />
              <Text style={styles.warnText}>Density exceeds pure gold (19.26). Karat capped at 24kt max.</Text>
            </View>
          )}

          {goldType === 'refined' ? (
            <View style={styles.metricGrid}>
              <View style={styles.metricTile}>
                <Text style={styles.metricLabel}>Pounds</Text>
                <Text style={styles.metricVal}>{refined.pounds.toFixed(2)}</Text>
              </View>
              <View style={styles.metricTile}>
                <Text style={styles.metricLabel}>Density</Text>
                <Text style={styles.metricVal}>{refined.density.toFixed(2)}</Text>
              </View>
              <View style={styles.metricTile}>
                <Text style={styles.metricLabel}>Karat Used</Text>
                <Text style={styles.metricVal}>{refined.payableKarat.toFixed(2)}</Text>
              </View>
              <View style={styles.metricTile}>
                <Text style={styles.metricLabel}>Purity</Text>
                <Text style={styles.metricVal}>{refined.purityPercent.toFixed(2)}%</Text>
              </View>
            </View>
          ) : (
            <View style={styles.metricGrid}>
              <View style={styles.metricTile}>
                <Text style={styles.metricLabel}>Weight</Text>
                <Text style={styles.metricVal}>{balls.grams.toFixed(2)} g</Text>
              </View>
              <View style={styles.metricTile}>
                <Text style={styles.metricLabel}>Pounds / Blades</Text>
                <Text style={styles.metricVal}>{balls.pounds}p · {balls.blades}b</Text>
              </View>
              <View style={styles.metricTile}>
                <Text style={styles.metricLabel}>Total Blades</Text>
                <Text style={styles.metricVal}>{balls.totalBlades.toFixed(2)}</Text>
              </View>
              <View style={styles.metricTile}>
                <Text style={styles.metricLabel}>Matches Rem.</Text>
                <Text style={styles.metricVal}>{balls.matches} m</Text>
              </View>
            </View>
          )}

          {/* White Payout Box */}
          <View style={styles.payoutBox}>
            <Text style={styles.payoutLabel}>Amount to be paid to seller</Text>
            <Text style={styles.payoutAmount}>
              {formatGHS(goldType === 'refined' ? refined.totalPayout : balls.totalPayout)}
            </Text>

            {goldType === 'refined' && (
              <View style={styles.payoutMeta}>
                <Text style={styles.payoutMetaLine}>
                  Price per pound:{' '}
                  <Text style={{ fontWeight: '800', color: Colors.textMain }}>
                    {formatGHS(refined.adjustedPricePerPound)}
                  </Text>
                </Text>
                {refined.discountPercent > 0 && refined.grossPayout > 0 && (
                  <Text style={styles.payoutMetaLine}>
                    Without discount:{' '}
                    <Text style={{ fontWeight: '700', color: Colors.textSecondary }}>
                      {formatGHS(refined.grossPayout)} ({refined.rawPurity.toFixed(2)}% · {refined.rawKarat.toFixed(2)} kt)
                    </Text>{' '}
                    <Text style={{ fontWeight: '800', color: Colors.success }}>
                      (-{formatGHS(refined.discountSaved)})
                    </Text>
                  </Text>
                )}
              </View>
            )}
          </View>
        </View>

        <View style={styles.footerInfo}>
          <Text style={styles.footerStrong}>
            {formatNum(discountPercent)}% Purity Discount Applied · {formulaLabel}
          </Text>
        </View>

        <AppButton
          title="Create Walk-In Purchase Record"
          icon="add-shopping-cart"
          onPress={handleCreatePurchase}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 36, gap: 14 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brandBadge: { fontSize: 18, fontWeight: '800', color: Colors.textMain },
  brandSub: { fontSize: 12, fontWeight: '600', color: Colors.textMuted, marginTop: 2 },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.pill,
  },
  clearBtnText: { fontSize: 13, fontWeight: '700', color: Colors.primary },
  inputCard: {
    backgroundColor: Colors.goldCardBg,
    borderRadius: Radii.xl,
    padding: 16,
    borderWidth: 1.5,
    borderColor: Colors.goldBorder,
  },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  yellowDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#FACC15' },
  inputCardTitle: { fontSize: 13.5, color: Colors.textMain },
  twoCol: { flexDirection: 'row', gap: 10 },
  whiteTile: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: Radii.md,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.06)',
  },
  tileLabel: { fontSize: 11.5, fontWeight: '700', color: Colors.textMuted, marginBottom: 4 },
  tileField: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tileInput: { flex: 1, fontSize: 19, fontWeight: '800', color: Colors.textMain, paddingVertical: 2 },
  tileUnit: { fontSize: 12, fontWeight: '700', color: Colors.textLight, marginLeft: 4 },
  resultsCard: {
    backgroundColor: Colors.primary,
    borderRadius: Radii.xl,
    padding: 16,
    ...Shadows.floating,
  },
  resultsCardTitle: { fontSize: 13.5, color: Colors.white },
  warnBanner: {
    backgroundColor: '#FEF3C7',
    borderRadius: Radii.md,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  warnText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#92400E' },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  metricTile: {
    width: '48%',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: Radii.md,
    padding: 12,
  },
  metricLabel: { fontSize: 11.5, fontWeight: '600', color: 'rgba(255,255,255,0.8)' },
  metricVal: { fontSize: 20, fontWeight: '800', color: Colors.white, marginTop: 2 },
  payoutBox: {
    backgroundColor: Colors.white,
    borderRadius: Radii.lg,
    padding: 16,
    alignItems: 'center',
  },
  payoutLabel: { fontSize: 12, fontWeight: '700', color: Colors.textMuted, textTransform: 'uppercase' },
  payoutAmount: { fontSize: 28, fontWeight: '900', color: Colors.primary, marginTop: 4, letterSpacing: -0.5 },
  payoutMeta: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    width: '100%',
    alignItems: 'center',
    gap: 4,
  },
  payoutMetaLine: { fontSize: 12, color: Colors.textMuted, textAlign: 'center' },
  footerInfo: { alignItems: 'center', marginTop: 2 },
  footerStrong: { fontSize: 13, fontWeight: '700', color: Colors.textSecondary },
});
