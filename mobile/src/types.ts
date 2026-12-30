// src/types.ts
export type UserRole = 'admin' | 'staff' | 'salesperson';
export type GoldType = 'refined' | 'balls';
export type CalculationFormula = 'mayrocy' | 'nwdgc';

export interface AuthUser {
  id: number;
  name: string;
  username?: string;
  role: UserRole;
  created_at?: string;
}

export interface SystemSettings {
  purity_discount_percent: number;
  calculation_formula: CalculationFormula;
  company_name: string;
  company_tagline: string;
  company_address: string;
  company_phone: string;
  company_email: string;
  company_website: string;
  company_currency: string;
  company_logo: string;
  company_receipt_footer: string;
  [key: string]: string | number | undefined;
}

export interface GoldMathResult {
  formula: CalculationFormula;
  grams: number;
  volume: number;
  pricePerPound: number;
  adjustedPricePerPound: number;
  discountPercent: number;
  discountFactor: number;
  pounds: number;
  density: number;
  rawKarat: number;
  rawPurity: number;
  payableKarat: number;
  purityPercent: number;
  totalPayout: number;
  grossPayout: number;
  discountSaved: number;
}

export interface CustomerItem {
  id: number;
  customer_uid?: string;
  name: string;
  business_name?: string | null;
  type: 'individual' | 'group' | 'keeper';
  entity_type?: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  handler_name?: string | null;
  created_at?: string;
}

export interface PurchaseItem {
  id: number;
  transaction_ref?: string;
  gold_type: GoldType;
  weight_grams: number | string;
  volume?: number | string | null;
  total_paid_ghs: number | string;
  local_price?: number | string | null;
  density?: number | string | null;
  raw_karat?: number | string | null;
  karat?: number | string | null;
  discount_percent?: number | string | null;
  pounds?: number | string | null;
  total_blades?: number | string | null;
  handled_by?: string | null;
  notes?: string | null;
  created_at: string;
  customer_name?: string | null;
  current_location?: string | null;
  seller_display?: string;
}

export interface LoanItem {
  id: number;
  loan_uid?: string;
  customer_id: number;
  principal_amount: number | string;
  original_principal?: number | string;
  type: 'standard' | 'collateral';
  status: 'active' | 'settled';
  collateral_gold_type?: GoldType | null;
  collateral_weight?: number | string | null;
  collateral_volume?: number | string | null;
  collateral_blades?: number | string | null;
  notes?: string | null;
  settlement_note?: string | null;
  created_at: string;
  customer_name?: string;
  contact_info?: string;
  issuer_name?: string;
}

export interface LoanSettlement {
  id: number;
  loan_id: number;
  settlement_type: 'cash' | 'walk_in_gold' | 'collateral';
  amount_paid: number | string;
  principal_before: number | string;
  principal_after: number | string;
  gold_type?: GoldType | null;
  gold_grams_used?: number | string | null;
  price_per_blade?: number | string | null;
  total_blades?: number | string | null;
  volume?: number | string | null;
  current_local_price?: number | string | null;
  pounds?: number | string | null;
  density?: number | string | null;
  karat?: number | string | null;
  processor_name?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface LedgerTransaction {
  id: number;
  type: string;
  amount_ghs: number | string;
  reference_id?: number | null;
  description?: string | null;
  date: string;
}

export interface ExpenseItem {
  id: number;
  description: string;
  amount_ghs: number | string;
  date: string;
  created_at: string;
  status: 'active' | 'voided';
  handler_name?: string | null;
}

export interface SystemUser {
  id: number;
  name: string;
  username: string;
  role: UserRole;
  status: 'active' | 'suspended';
  created_at: string;
}

export interface AuditLogItem {
  id: number;
  staff_name?: string | null;
  action: string;
  table_affected: string;
  record_id: number;
  old_data?: string | null;
  new_data?: string | null;
  ip_address?: string | null;
  timestamp: string;
}

export interface MarketSaleItem {
  id: number;
  sale_uid?: string;
  transaction_ref?: string | null;
  gold_type: string;
  total_grams: number | string;
  total_blades?: number | string;
  total_volume?: number | string;
  estimated_cash: number | string;
  estimated_local_price?: number | string;
  actual_local_price?: number | string;
  actual_grams_market?: number | string;
  actual_volume_market?: number | string;
  actual_blades_market?: number | string;
  actual_cash?: number | string;
  net_profit_ghs?: number | string | null;
  total_cost?: number | string;
  is_merged?: number | boolean;
  merged_into_id?: number | null;
  status: 'pending' | 'completed';
  notes?: string | null;
  handler_name?: string | null;
  created_at: string;
}
