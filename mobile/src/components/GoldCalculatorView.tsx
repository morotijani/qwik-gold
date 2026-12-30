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
  primaryVariant?: 'primary' | 'blue' | 'dark';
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
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const discountPercent = settings.purity_discount_percent ?? 0.7;
  const formula = settings.calculation_formula || 'mayrocy';
  const formulaLabel = formula === 'nwdgc' ? 'NWDGC' : 'Mayrocy';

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
  const hasInputs = Boolean(weight || volume || pricePound || priceBlade);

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
        {/* PayPal Pill Switcher + Soft Reset Circle */}
        <View style={styles.topBar}>
          <SegmentedControl
            value={goldType}
            onChange={setGoldType}
            options={[
              { label: 'Refined Gold', value: 'refined' },
              { label: 'Gold Balls', value: 'balls' },
            ]}
            style={{ flex: 1 }}
          />
          {hasInputs ? (
            <TouchableOpacity onPress={handleReset} style={styles.clearBtn} activeOpacity={0.75}>
              <MaterialIcons name="refresh" size={19} color={Colors.textMain} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Clean PayPal Hero Payout Card */}
        <Card style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroBadge}>
              <View style={styles.heroBadgeDot} />
              <Text style={styles.heroBadgeText}>
                {goldType === 'refined'
                  ? `${formatNum(discountPercent, 1)}% Purity Discount`
                  : 'Gold Balls Valuation'}
              </Text>
            </View>
            <Text style={styles.formulaChip}>{formulaLabel}</Text>
          </View>

          <Text style={styles.payoutHero} numberOfLines={1} adjustsFontSizeToFit>
            {formatGHS(goldType === 'refined' ? refined.totalPayout : balls.totalPayout)}
          </Text>

          {goldType === 'refined' ? (
            <View style={styles.heroFooter}>
              <Text style={styles.heroMeta}>
                {refined.purityPercent.toFixed(2)}% purity · {refined.payableKarat.toFixed(2)} kt
                {refined.discountSaved > 0 ? ` · −${formatGHS(refined.discountSaved)}` : ''}
              </Text>
              {discountPercent > 0 && (
                <View style={styles.withoutDiscPill}>
                  <Text style={styles.withoutDiscLabel}>Without discount</Text>
                  <Text style={styles.withoutDiscVal}>
                    {formatGHS(refined.grossPayout)}{' '}
                    <Text style={styles.withoutDiscSub}>({refined.rawKarat.toFixed(2)} kt)</Text>
                  </Text>
                </View>
              )}
            </View>
          ) : (
            <Text style={styles.heroMeta}>
              {balls.totalBlades.toFixed(2)} blades · {balls.pounds} lbs {balls.blades} bld {balls.matches} mtc
            </Text>
          )}
        </Card>

        {/* Soft Spacious Inputs with PayPal Cobalt Focus Ring */}
        {goldType === 'refined' ? (
          <View style={styles.inputRow3}>
            <View style={[styles.inputTile, focusedField === 'weight' && styles.inputTileFocused]}>
              <Text style={[styles.inputTileLabel, focusedField === 'weight' && styles.inputTileLabelFocused]}>
                Weight (top)
              </Text>
              <TextInput
                style={styles.inputTileField}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={Colors.textLight}
                value={weight}
                onChangeText={setWeight}
                onFocus={() => setFocusedField('weight')}
                onBlur={() => setFocusedField(null)}
              />
            </View>

            <View style={[styles.inputTile, focusedField === 'volume' && styles.inputTileFocused]}>
              <Text style={[styles.inputTileLabel, focusedField === 'volume' && styles.inputTileLabelFocused]}>
                Water (down)
              </Text>
              <TextInput
                style={styles.inputTileField}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={Colors.textLight}
                value={volume}
                onChangeText={setVolume}
                onFocus={() => setFocusedField('volume')}
                onBlur={() => setFocusedField(null)}
              />
            </View>

            <View style={[styles.inputTile, { flex: 1.25 }, focusedField === 'price' && styles.inputTileFocused]}>
              <Text style={[styles.inputTileLabel, focusedField === 'price' && styles.inputTileLabelFocused]}>
                Price (23kt)
              </Text>
              <TextInput
                style={styles.inputTileField}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={Colors.textLight}
                value={pricePound}
                onChangeText={setPricePound}
                onFocus={() => setFocusedField('price')}
                onBlur={() => setFocusedField(null)}
              />
            </View>
          </View>
        ) : (
          <View style={styles.inputRow3}>
            <View style={[styles.inputTile, focusedField === 'weight' && styles.inputTileFocused]}>
              <Text style={[styles.inputTileLabel, focusedField === 'weight' && styles.inputTileLabelFocused]}>
                Weight (g)
              </Text>
              <TextInput
                style={styles.inputTileField}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={Colors.textLight}
                value={weight}
                onChangeText={setWeight}
                onFocus={() => setFocusedField('weight')}
                onBlur={() => setFocusedField(null)}
              />
            </View>
            <View style={[styles.inputTile, focusedField === 'blade' && styles.inputTileFocused]}>
              <Text style={[styles.inputTileLabel, focusedField === 'blade' && styles.inputTileLabelFocused]}>
                Price / Blade
              </Text>
              <TextInput
                style={styles.inputTileField}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={Colors.textLight}
                value={priceBlade}
                onChangeText={setPriceBlade}
                onFocus={() => setFocusedField('blade')}
                onBlur={() => setFocusedField(null)}
              />
            </View>
          </View>
        )}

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

        {/* Clean PayPal Assay Breakdown Sheet */}
        <Card style={styles.summaryCard}>
          <Text style={styles.summaryCaption}>Assay Breakdown</Text>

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
                ['Pounds & Blades', `${balls.pounds} lbs · ${balls.blades} bld`],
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
  content: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 38, gap: 16 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  clearBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.card,
  },
  heroCard: {
    padding: 22,
    borderRadius: Radii.xl,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: Colors.goldSoft,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  heroBadgeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.goldBright,
  },
  heroBadgeText: {
    fontFamily: Fonts.semi,
    fontSize: 12,
    color: Colors.gold,
  },
  formulaChip: {
    fontFamily: Fonts.semi,
    fontSize: 12,
    color: Colors.textMuted,
  },
  payoutHero: {
    fontFamily: Fonts.displayBold,
    fontSize: 38,
    color: Colors.textMain,
    letterSpacing: -1.1,
    fontVariant: ['tabular-nums'],
  },
  heroFooter: {
    marginTop: 8,
    gap: 12,
  },
  heroMeta: {
    fontFamily: Fonts.medium,
    fontSize: 13.5,
    color: Colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  withoutDiscPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.bgMain,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: Radii.md,
  },
  withoutDiscLabel: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: Colors.textMuted,
  },
  withoutDiscVal: {
    fontFamily: Fonts.displaySemi,
    fontSize: 14.5,
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
  },
  withoutDiscSub: {
    fontFamily: Fonts.regular,
    fontSize: 12.5,
    color: Colors.textMuted,
  },
  inputRow3: { flexDirection: 'row', gap: 10 },
  inputTile: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: Radii.md,
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderWidth: 1.5,
    borderColor: Colors.border,
    ...Shadows.card,
  },
  inputTileFocused: {
    borderColor: Colors.primary,
    borderWidth: 2,
    paddingHorizontal: 12.5,
  },
  inputTileLabel: { fontFamily: Fonts.semi, fontSize: 11.5, color: Colors.textMuted, marginBottom: 4 },
  inputTileLabelFocused: { color: Colors.cobalt },
  inputTileField: {
    fontFamily: Fonts.displayBold,
    fontSize: 19,
    color: Colors.textMain,
    paddingVertical: 2,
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
    padding: 13,
  },
  warnText: { flex: 1, fontFamily: Fonts.medium, fontSize: 13, color: Colors.gold, lineHeight: 19 },
  summaryCard: { paddingVertical: 18, paddingHorizontal: 20 },
  summaryCaption: {
    fontFamily: Fonts.displaySemi,
    fontSize: 15,
    color: Colors.textMain,
    marginBottom: 8,
  },
  metricList: { gap: 0 },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
  },
  metricDivider: { borderBottomWidth: 1, borderBottomColor: Colors.divider },
  metricKey: { fontFamily: Fonts.medium, fontSize: 14.5, color: Colors.textSecondary },
  metricVal: {
    fontFamily: Fonts.displaySemi,
    fontSize: 16,
    color: Colors.textMain,
    fontVariant: ['tabular-nums'],
  },
});
