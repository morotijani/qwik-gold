// app/(tabs)/calculator.tsx
import React from 'react';
import { useRouter } from 'expo-router';
import { PurchasePrefill, useApp } from '../../src/context/AppContext';
import { GoldCalculatorView } from '../../src/components/GoldCalculatorView';

export default function CalculatorScreen() {
  const { setPurchasePrefill } = useApp();
  const router = useRouter();

  const handleCreatePurchase = (prefill: PurchasePrefill) => {
    setPurchasePrefill(prefill);
    router.push('/(tabs)/purchases');
  };

  return (
    <GoldCalculatorView
      primaryLabel="Create Walk-In Purchase"
      primaryIcon="add-shopping-cart"
      primaryVariant="primary"
      onPrimaryAction={handleCreatePurchase}
    />
  );
}
