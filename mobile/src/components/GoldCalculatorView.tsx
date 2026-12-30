// src/components/GoldCalculatorView.tsx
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
import { MaterialIcons } from '@expo/vector-icons';
import { PurchasePrefill, useApp } from '../context/AppContext';
import { calculateGoldBalls, calculateRefinedGold } from '../lib/goldMath';
import { formatGHS, formatNum } from '../lib/format';
import { AppButton, Card, SegmentedControl } from './UI';
import { Colors, Fonts, Radii, Shadows } from '../theme';
import { GoldType } from '../types';

interface GoldCalculatorViewProps {
  primaryLabel: string;
  primaryIcon: keyof typeof MaterialIcons.glyphMap;
  primaryVariant?: 'primary' | 'dark';
  onPrimaryAction: (prefill: PurchasePrefill) => void;
  footer?: React.ReactNode;
}

export function GoldCalculatorView({
  primaryLabel,
  primaryIcon,
  primaryVariant = 'primary',
  onPrimaryAction,
  footer,
}: GoldCalculatorViewProps) {
  const { settings } = useApp();

  const [goldType, setGoldType] = useState<GoldType>('refined');
  const [weight, setWeight] = useState('');
  const [volume, setVolume] = useState('');
  const [pricePound, setPricePound] = useState('');
  const [priceBlade, setPriceBlade] = useState('');

  const discountPercent = settings.purity_discount_percent ?? 0.7;
  const formula = settings.calculation_formula || 'mayrocy';
  const formulaLabel = formula === 'nwdgc' ? 'NWDGC Legacy' : 'Mayrocy Standard';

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

  const handlePrimaryPress = () => {
    onPrimaryAction({
      goldType,
      grams: weight,
      volume: goldType === 'refined' ? volume : '',
      pricePerPound: goldType === 'refined' ? pricePound : '',
      pricePerBlade: goldType === 'balls' ? priceBlade : '',
    });
  };

  const showLowKaratWarning =
    goldType === 'refined' && refined.density > 0 && refined.payableKarat > 0 && refined.payableKarat < 14;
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
        {/* Mode Switcher + Clear */}
        <View style={styles.topBar}>
          <SegmentedControl
            value={goldType}
            onChange={setGoldType}
            options={[
              { label: 'Refined', value: 'refined' },
              { label: 'Gold Balls', value: 'balls' },
            ]}
            style={{ flex: 1 }}
          />
          <TouchableOpacity onPress={handleReset} style={styles.clearBtn} activeOpacity={0.7}>
            <MaterialIcons name="refresh" size={18} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Clean Summary Metrics Sheet */}
        <Card style={styles.summaryCard}>
          <Text style={styles.summaryCaption}>Calculated values · {formulaLabel}</Text>

          {goldType === 'refined' ? (
            <View style={styles.metricList}>
              {[
                ['Pounds', refined.pounds.toFixed(2)],
                ['Density', refined.density.toFixed(2)],
                ['Karat', refined.payableKarat.toFixed(2)],
                ['Purity', `${refined.purityPercent.toFixed(2)}%`],
                ['Price per pound', formatGHS(refined.adjustedPricePerPound)],
              ].map(([k, v], i, arr) => (
                <View key={k} style={[styles.metricRow, i < arr.length - 1 && styles.metricDivider]}>
                  <Text style={styles.metricKey}>{k}</Text>
                  <Text style={styles.metricVal}>{v}</Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.metricList}>
              {[
                ['Weight', `${balls.grams.toFixed(2)} g`],
                ['Total Blades', balls.totalBlades.toFixed(4)],
                ['Pounds / Blades', `${balls.pounds} lbs · ${balls.blades} bld`],
                ['Matches Remaining', `${balls.matches}`],
              ].map(([k, v], i, arr) => (
                <View key={k} style={[styles.metricRow, i < arr.length - 1 && styles.metricDivider]}>
                  <Text style={styles.metricKey}>{k}</Text>
                  <Text style={styles.metricVal}>{v}</Text>
                </View>
              ))}
            </View>
          )}
        </Card>

        {showLowKaratWarning && (
          <View style={styles.warnBox}>
            <MaterialIcons name="error-outline" size={18} color={Colors.gold} />
            <Text style={styles.warnText}>Low karat reading (&lt;14kt). Confirm sample before saving.</Text>
          </View>
        )}

        {showHighDensityWarning && (
          <View style={styles.warnBox}>
            <MaterialIcons name="warning-amber" size={18} color={Colors.gold} />
            <Text style={styles.warnText}>
              Density above 19.26 — volume is very small for weight; karat capped at 24kt.
            </Text>
          </View>
        )}

        {/* Spacious Clean Inputs */}
        {goldType === 'refined' ? (
          <View style={styles.inputRow3}>
            <View style={styles.inputTile}>
              <Text style={styles.inputTileLabel}>Weight (top)</Text>
              <TextInput
                style={styles.inputTileField}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={Colors.textLight}
                value={weight}
                onChangeText={setWeight}
              />
            </View>

            <View style={styles.inputTile}>
              <Text style={styles.inputTileLabel}>Water (down)</Text>
              <TextInput
                style={styles.inputTileField}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={Colors.textLight}
                value={volume}
                onChangeText={setVolume}
              />
            </View>

            <View style={[styles.inputTile, { flex: 1.25 }]}>
              <Text style={styles.inputTileLabel}>Price (23kt)</Text>
              <TextInput
                style={styles.inputTileField}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={Colors.textLight}
                value={pricePound}
                onChangeText={setPricePound}
              />
            </View>
          </View>
        ) : (
          <View style={styles.inputRow3}>
            <View style={styles.inputTile}>
              <Text style={styles.inputTileLabel}>Weight (g)</Text>
              <TextInput
                style={styles.inputTileField}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={Colors.textLight}
                value={weight}
                onChangeText={setWeight}
              />
            </View>
            <View style={styles.inputTile}>
              <Text style={styles.inputTileLabel}>Price / Blade</Text>
              <TextInput
                style={styles.inputTileField}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={Colors.textLight}
                value={priceBlade}
                onChangeText={setPriceBlade}
              />
            </View>
          </View>
        )}

        {/* Primary Payout Highlight Card (Warm Refined Gold Accent) */}
        <View style={styles.payoutHighlight}>
          <Text style={styles.payoutHeader}>
            {goldType === 'refined'
              ? `${formatNum(discountPercent, 1)}% Purity Discount Applied`
              : 'Total Payable Amount'}
          </Text>
          <Text style={styles.payoutHero}>
            {formatGHS(goldType === 'refined' ? refined.totalPayout : balls.totalPayout)}
          </Text>
          {goldType === 'refined' && (
            <Text style={styles.payoutSub}>
              {refined.purityPercent.toFixed(2)}% · −{formatGHS(refined.discountSaved)}
            </Text>
          )}
        </View>

        {/* Secondary Calm "Without discount" Comparison Card */}
        {goldType === 'refined' && discountPercent > 0 && (
          <View style={styles.noDiscCard}>
            <Text style={styles.noDiscLabel}>Without discount</Text>
            <Text style={styles.noDiscAmount}>{formatGHS(refined.grossPayout)}</Text>
            <Text style={styles.noDiscMeta}>
              {refined.rawPurity.toFixed(2)}% · {refined.rawKarat.toFixed(2)} kt
            </Text>
          </View>
        )}

        <AppButton
          title={primaryLabel}
          icon={primaryIcon}
          variant={primaryVariant}
          onPress={handlePrimaryPress}
          style={{ marginTop: 4 }}
        />

        {footer}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, gap: 16 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  clearBtn: {
    width: 44,
    height: 44,
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.card,
  },
  summaryCard: { paddingVertical: 16, paddingHorizontal: 18 },
  summaryCaption: {
    fontFamily: Fonts.semi,
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 10,
  },
  metricList: { gap: 2 },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
  },
  metricDivider: { borderBottomWidth: 1, borderBottomColor: Colors.divider },
  metricKey: { fontFamily: Fonts.medium, fontSize: 14, color: Colors.textSecondary },
  metricVal: {
    fontFamily: Fonts.displaySemi,
    fontSize: 16,
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
  },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.goldSoft,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
    borderRadius: Radii.md,
    padding: 12,
  },
  warnText: { flex: 1, fontFamily: Fonts.medium, fontSize: 12.5, color: Colors.gold },
  inputRow3: { flexDirection: 'row', gap: 10 },
  inputTile: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.card,
  },
  inputTileLabel: { fontFamily: Fonts.semi, fontSize: 11.5, color: Colors.textMuted, marginBottom: 4 },
  inputTileField: {
    fontFamily: Fonts.displayBold,
    fontSize: 18,
    color: Colors.textMain,
    paddingVertical: 2,
    fontVariant: ['tabular-nums'],
  },
  payoutHighlight: {
    backgroundColor: '#FEF7E0',
    borderRadius: Radii.lg,
    padding: 20,
    borderWidth: 1.5,
    borderColor: '#D97706',
  },
  payoutHeader: { fontFamily: Fonts.semi, fontSize: 13, color: '#92400E' },
  payoutHero: {
    fontFamily: Fonts.displayBold,
    fontSize: 30,
    color: Colors.bgDark,
    letterSpacing: -0.6,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  payoutSub: { fontFamily: Fonts.medium, fontSize: 13, color: '#92400E', marginTop: 4 },
  noDiscCard: {
    backgroundColor: Colors.white,
    borderRadius: Radii.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  noDiscLabel: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.textMuted },
  noDiscAmount: {
    fontFamily: Fonts.displaySemi,
    fontSize: 22,
    color: Colors.textMain,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  noDiscMeta: { fontFamily: Fonts.regular, fontSize: 12.5, color: Colors.textMuted, marginTop: 3 },
});
