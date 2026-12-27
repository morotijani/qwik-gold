// src/lib/goldMath.ts
import type { CalculationFormula, GoldMathResult } from '../types';

export function truncate2(num: number): number {
  return Math.floor((Number(num) + 0.00000001) * 100) / 100;
}

export function round2(num: number): number {
  return Math.round((Number(num) + 1e-12 + Number.EPSILON) * 100) / 100;
}

export interface RefinedCalcInput {
  grams?: number | string;
  volume?: number | string;
  pricePerPound?: number | string;
  discountPercent?: number;
  formula?: CalculationFormula;
}

/**
 * Exact parity with Qwik Gold web/PHP calculation engine:
 * - 'mayrocy' (Default): full-precision rawDensity for rawKarat, rounded display density,
 *   subtractive purity discount directly from purity % (rawPurity - discount%).
 * - 'nwdgc' (Legacy): truncated density, multiplicative discount on rawKarat.
 */
export function calculateRefinedGold({
  grams = 0,
  volume = 0,
  pricePerPound = 0,
  discountPercent = 0.7,
  formula = 'mayrocy',
}: RefinedCalcInput): GoldMathResult {
  const g = parseFloat(String(grams)) || 0;
  const v = parseFloat(String(volume)) || 0;
  const p = parseFloat(String(pricePerPound)) || 0;
  const disc = Math.max(0, parseFloat(String(discountPercent)) || 0);
  const activeFormula: CalculationFormula = formula === 'nwdgc' ? 'nwdgc' : 'mayrocy';

  const pounds = g > 0 ? truncate2(g / 7.75) : 0;
  const rawDensity = g > 0 && v > 0 ? g / v : 0;

  let density = 0;
  let rawKarat = 0;
  let rawPurity = 0;
  let payableKarat = 0;
  let purityPercent = 0;

  if (activeFormula === 'nwdgc') {
    density = rawDensity > 0 ? truncate2(rawDensity) : 0;
    if (density > 0) {
      rawKarat = truncate2(((density - 10.51) * 52.838) / density);
      rawKarat = Math.max(0, Math.min(24, rawKarat));
    }
    rawPurity = rawKarat > 0 ? Math.min(100, round2((rawKarat / 24) * 100)) : 0;

    const discountFactor = (100 - disc) / 100;
    if (rawKarat > 0) {
      payableKarat = disc > 0 ? truncate2(rawKarat * discountFactor) : rawKarat;
      payableKarat = Math.max(0, Math.min(24, payableKarat));
    }
    purityPercent = payableKarat > 0 ? Math.min(100, round2((payableKarat / 24) * 100)) : 0;
  } else {
    density = rawDensity > 0 ? round2(rawDensity) : 0;
    if (rawDensity > 0) {
      rawKarat = truncate2(((rawDensity - 10.51) * 52.838) / rawDensity);
      rawKarat = Math.max(0, Math.min(24, rawKarat));
    }
    rawPurity = rawKarat > 0 ? Math.min(100, round2((rawKarat / 24) * 100)) : 0;

    purityPercent = rawPurity > 0 ? Math.max(0, Math.min(100, round2(rawPurity - disc))) : 0;
    payableKarat = purityPercent > 0 ? Math.max(0, Math.min(24, round2((purityPercent / 100) * 24))) : 0;
  }

  const adjustedPricePerPound = payableKarat > 0 && p > 0 ? round2((payableKarat * p) / 23) : 0;
  const totalPayout = payableKarat > 0 && p > 0 && pounds > 0 ? Math.floor((payableKarat * p / 23) * pounds) : 0;
  const grossPayout = rawKarat > 0 && p > 0 && pounds > 0 ? Math.floor((rawKarat * p / 23) * pounds) : 0;
  const discountSaved = Math.max(0, grossPayout - totalPayout);

  return {
    formula: activeFormula,
    grams: g,
    volume: v,
    pricePerPound: p,
    adjustedPricePerPound,
    discountPercent: disc,
    discountFactor: (100 - disc) / 100,
    pounds,
    density,
    rawKarat,
    rawPurity,
    payableKarat,
    purityPercent,
    totalPayout,
    grossPayout,
    discountSaved,
  };
}

export function calculateGoldBalls(grams: number | string, pricePerBlade: number | string) {
  const g = parseFloat(String(grams)) || 0;
  const p = parseFloat(String(pricePerBlade)) || 0;
  const totalBlades = g > 0 ? g / 0.8 : 0;
  const totalPayout = Math.floor(totalBlades * p);
  const pounds = Math.floor(totalBlades / 10);
  const blades = Math.floor(totalBlades - pounds * 10);
  const remainingGrams = g - (pounds * 8 + blades * 0.8);
  const matches = Math.max(0, Math.round(remainingGrams / 0.08));

  return { grams: g, pricePerBlade: p, totalBlades, totalPayout, pounds, blades, matches };
}
