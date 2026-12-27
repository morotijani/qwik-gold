// app/help.tsx
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../src/context/AppContext';
import { Badge, Card, SegmentedControl } from '../src/components/UI';
import { Colors, Radii } from '../src/theme';

export default function HelpScreen() {
  const { settings } = useApp();
  const [topic, setTopic] = useState<'formulas' | 'guide'>('formulas');

  const isNwdgc = settings.calculation_formula === 'nwdgc';
  const disc = Number(settings.purity_discount_percent ?? 0.7).toFixed(2);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <SegmentedControl
        value={topic}
        onChange={setTopic}
        options={[
          { label: 'Valuation & Formulas', value: 'formulas', icon: 'calculate' },
          { label: 'Operations Guide', value: 'guide', icon: 'menu-book' },
        ]}
      />

      {topic === 'formulas' ? (
        <>
          <Card style={styles.card}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <Text style={styles.title}>Active Standard</Text>
              <Badge
                label={`${isNwdgc ? 'NWDGC Legacy' : 'Mayrocy Standard'} · ${disc}%`}
                color={Colors.primary}
                bg={Colors.primarySoft}
              />
            </View>
            <Text style={styles.body}>
              All calculations across Calculator, Walk-In Purchases, Keepers, Loans, and Vault Sales share the active standard configured in System Settings.
            </Text>
          </Card>

          <Card style={styles.card}>
            <Text style={styles.title}>1. Gold Balls (Raw / Unsmelted)</Text>
            <Text style={styles.code}>1 Match = 0.08 g · 1 Blade = 0.80 g · 1 Pound = 8.00 g</Text>
            <Text style={styles.code}>Total Blades = Weight (g) / 0.8</Text>
            <Text style={styles.code}>Payable (GHS) = floor(Total Blades × Price per Blade)</Text>
          </Card>

          <Card style={styles.card}>
            <Text style={styles.title}>2. Refined Gold — Mayrocy Standard (Default)</Text>
            <Text style={styles.code}>Pounds = floor2(Weight / 7.75)</Text>
            <Text style={styles.code}>Raw Density = Weight / Water Volume</Text>
            <Text style={styles.code}>Display Density = round2(Raw Density)</Text>
            <Text style={styles.code}>Raw Karat = floor2(((Raw Density − 10.51) × 52.838) / Raw Density)</Text>
            <Text style={styles.code}>Raw Purity = round2((Raw Karat / 24) × 100)</Text>
            <Text style={styles.code}>Discounted Purity = max(0, round2(Raw Purity − Discount %))</Text>
            <Text style={styles.code}>Payable Karat = round2((Discounted Purity / 100) × 24)</Text>
            <Text style={styles.code}>Price / lb = round2((Payable Karat × Price 23kt) / 23)</Text>
            <Text style={styles.code}>Payout = floor((Payable Karat × Price 23kt / 23) × Pounds)</Text>

            <View style={styles.exampleBox}>
              <Text style={styles.exampleTitle}>Worked Example (0.70% Discount)</Text>
              <Text style={styles.exampleText}>
                Inputs: 32.59 g, Water 1.77, Price 23kt GH₵ 11,517{'\n'}
                • Pounds: 4.20 · Density: 18.41{'\n'}
                • Raw: 22.67 kt (94.46%) → −0.70% → 93.76% (22.50 kt){'\n'}
                • Price/lb: GH₵ 11,266.63{'\n'}
                • Payable: GH₵ 47,319.00 (Without disc: GH₵ 47,677.00, −GH₵ 358.00)
              </Text>
            </View>
          </Card>

          <Card style={styles.card}>
            <Text style={styles.title}>3. Mayrocy vs. NWDGC Legacy Comparison</Text>
            {[
              ['Density (Display)', 'round2(g / v)', 'floor2(g / v)'],
              ['Raw Karat input', 'Full precision g / v', 'Truncated density'],
              ['Purity Discount', 'rawPurity − discount%', 'rawKarat × (1 − disc/100)'],
              ['Payable Karat', 'round2(purity% × 24 / 100)', 'Direct from above'],
              ['Payout Formula', 'floor((k × P / 23) × lbs)', 'floor((k × P / 23) × lbs)'],
            ].map(([step, may, nwd]) => (
              <View key={step} style={styles.compRow}>
                <Text style={styles.compStep}>{step}</Text>
                <Text style={styles.compVal}>Mayrocy: {may}</Text>
                <Text style={styles.compValMuted}>NWDGC: {nwd}</Text>
              </View>
            ))}
          </Card>
        </>
      ) : (
        <>
          <Card style={styles.card}>
            <Text style={styles.title}>Single Source of Truth</Text>
            <Text style={styles.body}>
              Every operation updates the Capital Ledger (live cash liquidity) and/or the Gold Vault (Company Owned vs Keeper Held physical gold).
            </Text>
          </Card>
          <Card style={styles.card}>
            <Text style={styles.title}>Roles & Access</Text>
            <Text style={styles.body}>
              • Administrator: Full access including Capital Injections/Withdrawals, System Settings, Users, and Audit Trail.{'\n'}
              • Staff: Daily operations, Dashboard, Loans, Vault Sales, Expenses, Customers, and Purchases.{'\n'}
              • Salesperson: Calculator, Walk-In Purchases, Customers, Keepers, Expenses, Profile, and Help.
            </Text>
          </Card>
          <Card style={styles.card}>
            <Text style={styles.title}>Loans & Offsets</Text>
            <Text style={styles.body}>
              Loans can be repaid via Cash, Walk-In Gold Offset, or Collateral Offset. Collateral can also be purchased directly while keeping the loan open as a standard loan.
            </Text>
          </Card>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  content: { padding: 16, paddingBottom: 36, gap: 12 },
  card: { padding: 16, gap: 6 },
  title: { fontSize: 15.5, fontWeight: '800', color: Colors.textMain },
  body: { fontSize: 13, color: Colors.textSecondary, lineHeight: 19 },
  code: {
    fontSize: 12.5,
    fontFamily: 'monospace',
    backgroundColor: Colors.bgMain,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.sm,
    color: Colors.textMain,
  },
  exampleBox: { backgroundColor: Colors.successSoft, borderRadius: Radii.md, padding: 12, marginTop: 6 },
  exampleTitle: { fontSize: 12.5, fontWeight: '800', color: Colors.success, marginBottom: 4 },
  exampleText: { fontSize: 12, color: Colors.textMain, lineHeight: 18 },
  compRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  compStep: { fontSize: 13, fontWeight: '800', color: Colors.textMain },
  compVal: { fontSize: 12, fontWeight: '700', color: Colors.primary, marginTop: 2 },
  compValMuted: { fontSize: 12, color: Colors.textMuted, marginTop: 1 },
});
