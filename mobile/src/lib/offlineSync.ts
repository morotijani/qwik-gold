// src/lib/offlineSync.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatGHS, formatNum } from './format';

export const OFFLINE_KEYS = {
  QUEUE: 'qwik_gold_offline_queue',
  CACHE_INDEX: 'qwik_gold_cache_index',
  CACHE_PREFIX: 'qwik_gold_cache:',
  LAST_SYNCED: 'qwik_gold_last_synced',
};

export type OfflineCategory =
  | 'purchase'
  | 'customer'
  | 'expense'
  | 'loan'
  | 'keeper'
  | 'capital'
  | 'vault'
  | 'other';

export interface OfflineQueueItem {
  id: string;
  endpoint: string;
  payload: Record<string, any>;
  label: string;
  subtitle?: string;
  category: OfflineCategory;
  tempId?: number;
  createdAt: string;
  status: 'pending' | 'syncing' | 'failed';
  attempts: number;
  lastError: string | null;
}

const QUEUEABLE_ENDPOINTS = new Set([
  '/purchases/create.php',
  '/purchases/delete.php',
  '/customers/create.php',
  '/customers/update.php',
  '/customers/make_keeper.php',
  '/expenses/create.php',
  '/expenses/delete.php',
  '/loans/issue.php',
  '/loans/repay_cash.php',
  '/loans/offset.php',
  '/loans/offset_collateral.php',
  '/loans/sell_collateral_keep_loan.php',
  '/keepers/deposit.php',
  '/keepers/liquidate.php',
  '/capital/inject.php',
  '/capital/withdraw_all.php',
  '/capital/update_injection.php',
  '/capital/delete_injection.php',
  '/vault/move_to_hold.php',
  '/vault/return_to_vault.php',
  '/vault/convert_balls.php',
  '/sales/initiate_sale.php',
  '/sales/reverse_sale.php',
]);

export function normalizeEndpoint(endpoint: string): string {
  return endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
}

export function isQueueableEndpoint(endpoint: string): boolean {
  const clean = normalizeEndpoint(endpoint).split('?')[0];
  return QUEUEABLE_ENDPOINTS.has(clean);
}

export function generateClientTxId(): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `TX-${Date.now()}-${rand}`;
}

// ─── Local GET Cache ──────────────────────────────────────────────────────────

function cacheKey(endpoint: string): string {
  return `${OFFLINE_KEYS.CACHE_PREFIX}${normalizeEndpoint(endpoint)}`;
}

export async function saveCache(endpoint: string, data: unknown): Promise<void> {
  const key = cacheKey(endpoint);
  try {
    const wrapped = JSON.stringify({ cachedAt: new Date().toISOString(), data });
    await AsyncStorage.setItem(key, wrapped);
    const rawIdx = await AsyncStorage.getItem(OFFLINE_KEYS.CACHE_INDEX);
    const keys: string[] = rawIdx ? JSON.parse(rawIdx) : [];
    if (!keys.includes(key)) {
      keys.push(key);
      await AsyncStorage.setItem(OFFLINE_KEYS.CACHE_INDEX, JSON.stringify(keys));
    }
  } catch {
    // Non-fatal storage issue
  }
}

export async function readCache<T = any>(endpoint: string): Promise<{ data: T; cachedAt: string } | null> {
  try {
    const raw = await AsyncStorage.getItem(cacheKey(endpoint));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && 'data' in parsed) {
      return { data: parsed.data as T, cachedAt: parsed.cachedAt || '' };
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearAllCache(): Promise<void> {
  try {
    const rawIdx = await AsyncStorage.getItem(OFFLINE_KEYS.CACHE_INDEX);
    const keys: string[] = rawIdx ? JSON.parse(rawIdx) : [];
    if (keys.length > 0) {
      await AsyncStorage.multiRemove(keys);
    }
    await AsyncStorage.removeItem(OFFLINE_KEYS.CACHE_INDEX);
  } catch {
    // ignore
  }
}

// ─── Persistent FIFO Queue ────────────────────────────────────────────────────

export async function loadOfflineQueue(): Promise<OfflineQueueItem[]> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_KEYS.QUEUE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveOfflineQueue(queue: OfflineQueueItem[]): Promise<void> {
  await AsyncStorage.setItem(OFFLINE_KEYS.QUEUE, JSON.stringify(queue));
}

export async function loadLastSyncedAt(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(OFFLINE_KEYS.LAST_SYNCED);
  } catch {
    return null;
  }
}

export async function saveLastSyncedAt(iso: string): Promise<void> {
  await AsyncStorage.setItem(OFFLINE_KEYS.LAST_SYNCED, iso);
}

// ─── Human-Readable Description Builder ───────────────────────────────────────

export function describeOfflineMutation(
  endpoint: string,
  payload: Record<string, any> = {}
): { label: string; subtitle: string; category: OfflineCategory } {
  const clean = normalizeEndpoint(endpoint).split('?')[0];

  switch (clean) {
    case '/purchases/create.php': {
      const typeLabel = payload.gold_type === 'balls' ? 'Gold Balls' : 'Refined Gold';
      const grams = formatNum(payload.weight_grams, 2);
      const paid = formatGHS(payload.total_paid_ghs || 0);
      return {
        label: `Walk-In Purchase · ${typeLabel}`,
        subtitle: `${grams} g · ${paid}`,
        category: 'purchase',
      };
    }
    case '/purchases/delete.php':
      return { label: 'Delete Purchase', subtitle: `Purchase #${payload.id ?? ''}`, category: 'purchase' };

    case '/customers/create.php':
      return {
        label: `New Customer · ${payload.name || 'Customer'}`,
        subtitle: `${payload.phone || ''} · ${payload.type || 'individual'}`,
        category: 'customer',
      };
    case '/customers/update.php':
      return {
        label: `Update Customer · ${payload.name || `#${payload.id ?? ''}`}`,
        subtitle: payload.phone || 'Profile updated',
        category: 'customer',
      };
    case '/customers/make_keeper.php':
      return { label: 'Promote to Keeper', subtitle: `Customer #${payload.customer_id ?? ''}`, category: 'customer' };

    case '/expenses/create.php':
      return {
        label: `Expense · ${payload.description || 'Business Expense'}`,
        subtitle: `${formatGHS(payload.amount_ghs || 0)} · ${payload.date || ''}`,
        category: 'expense',
      };
    case '/expenses/delete.php':
      return { label: 'Void / Delete Expense', subtitle: `Expense #${payload.expense_id ?? ''}`, category: 'expense' };

    case '/loans/issue.php':
      return {
        label: payload.has_collateral ? 'Issue Collateral Loan' : 'Issue Standard Loan',
        subtitle: formatGHS(payload.principal_amount || 0),
        category: 'loan',
      };
    case '/loans/repay_cash.php':
      return {
        label: 'Loan Cash Repayment',
        subtitle: `${formatGHS(payload.amount_paid_ghs || 0)} · Loan #${payload.loan_id ?? ''}`,
        category: 'loan',
      };
    case '/loans/offset.php':
      return {
        label: 'Loan Offset (Walk-In Gold)',
        subtitle: `${formatNum(payload.weight_grams, 2)} g · ${formatGHS(payload.gold_value_ghs || 0)}`,
        category: 'loan',
      };
    case '/loans/offset_collateral.php':
      return {
        label: 'Loan Offset (Collateral)',
        subtitle: `${formatNum(payload.grams_to_use, 2)} g · ${formatGHS(payload.agreed_value_ghs || 0)}`,
        category: 'loan',
      };
    case '/loans/sell_collateral_keep_loan.php':
      return {
        label: 'Buy Collateral (Keep Loan)',
        subtitle: `${formatNum(payload.grams_to_use, 2)} g · ${formatGHS(payload.agreed_value_ghs || 0)}`,
        category: 'loan',
      };

    case '/keepers/deposit.php':
      return {
        label: 'Safe-Keep Deposit',
        subtitle: `${payload.gold_type === 'balls' ? 'Balls' : 'Refined'} · ${formatNum(payload.weight_grams, 2)} g`,
        category: 'keeper',
      };
    case '/keepers/liquidate.php':
      return {
        label: 'Safe-Keep Liquidation',
        subtitle: `${formatNum(payload.total_grams_sold, 2)} g · ${formatGHS(payload.total_payout_ghs || 0)}`,
        category: 'keeper',
      };

    case '/capital/inject.php':
      return {
        label: 'Inject Office Capital',
        subtitle: `${formatGHS(payload.amount_ghs || 0)} · ${payload.source_description || ''}`,
        category: 'capital',
      };
    case '/capital/withdraw_all.php':
      return {
        label: 'Withdraw Capital',
        subtitle: payload.mode === 'all' ? 'Clear all capital' : formatGHS(payload.amount_ghs || 0),
        category: 'capital',
      };

    case '/vault/convert_balls.php':
      return {
        label: 'Convert Gold Balls',
        subtitle: `${formatNum(payload.balls_grams, 2)} g → ${formatNum(payload.refined_grams, 2)} g refined`,
        category: 'vault',
      };
    case '/vault/move_to_hold.php':
      return { label: 'Move Vault to On-Hold', subtitle: 'Company-owned vault stock', category: 'vault' };
    case '/vault/return_to_vault.php':
      return { label: 'Return Hold to Vault', subtitle: 'On-Hold vault stock', category: 'vault' };
    case '/sales/initiate_sale.php':
      return {
        label: 'Market Gold Sale',
        subtitle: `${formatNum(payload.total_grams, 2)} g · Price ${formatGHS(payload.estimated_local_price || 0)}`,
        category: 'vault',
      };
    case '/sales/reverse_sale.php':
      return { label: 'Reverse Pending Sale', subtitle: `Sale #${payload.sale_id ?? ''}`, category: 'vault' };

    default:
      return { label: clean.replace(/^\//, ''), subtitle: 'Offline action', category: 'other' };
  }
}

// ─── Optimistic Local Cache Patching ──────────────────────────────────────────

async function adjustCachedCashBalance(deltaGhs: number): Promise<void> {
  if (!deltaGhs) return;
  const cached = await readCache<{ available_cash_ghs: number }>('/capital/balance.php');
  if (cached?.data) {
    const next = Math.round(((Number(cached.data.available_cash_ghs) || 0) + deltaGhs) * 100) / 100;
    await saveCache('/capital/balance.php', { ...cached.data, available_cash_ghs: next });
  }
}

async function prependCachedLedgerTx(type: string, amountGhs: number, description: string, nowIso: string) {
  const tx = {
    id: -Date.now(),
    type,
    amount_ghs: amountGhs,
    description: `${description} (Pending Sync)`,
    date: nowIso,
  };
  for (const ep of ['/ledger/history.php?limit=6', '/ledger/history.php?limit=100']) {
    const cached = await readCache<{ current_running_balance_ghs?: number; transactions: any[] }>(ep);
    if (cached?.data && Array.isArray(cached.data.transactions)) {
      const nextBal =
        cached.data.current_running_balance_ghs !== undefined
          ? Number(cached.data.current_running_balance_ghs) + amountGhs
          : undefined;
      await saveCache(ep, {
        ...cached.data,
        ...(nextBal !== undefined ? { current_running_balance_ghs: nextBal } : {}),
        transactions: [tx, ...cached.data.transactions],
      });
    }
  }
}

async function prependCachedAuditLog(
  endpoint: string,
  payload: Record<string, any>,
  nowIso: string,
  staffName?: string | null
): Promise<void> {
  const clean = normalizeEndpoint(endpoint).split('?')[0];
  const map: Record<string, { action: string; table: string; recordId?: number }> = {
    '/purchases/create.php': { action: 'WALK_IN_PURCHASE', table: 'gold_purchases' },
    '/purchases/delete.php': { action: 'DELETE_PURCHASE', table: 'gold_purchases', recordId: Number(payload.id) || 0 },
    '/customers/create.php': { action: 'CREATE_CUSTOMER', table: 'customers' },
    '/customers/update.php': { action: 'UPDATE_CUSTOMER', table: 'customers', recordId: Number(payload.id) || 0 },
    '/customers/make_keeper.php': { action: 'PROMOTE_KEEPER', table: 'customers', recordId: Number(payload.customer_id) || 0 },
    '/expenses/create.php': { action: 'CREATE_EXPENSE', table: 'expenses' },
    '/expenses/delete.php': { action: 'VOID_EXPENSE', table: 'expenses', recordId: Number(payload.expense_id) || 0 },
    '/loans/issue.php': { action: 'ISSUE_LOAN', table: 'loans' },
    '/loans/repay_cash.php': { action: 'REPAY_LOAN_CASH', table: 'loans', recordId: Number(payload.loan_id) || 0 },
    '/loans/offset.php': { action: 'OFFSET_LOAN_GOLD', table: 'loans', recordId: Number(payload.loan_id) || 0 },
    '/loans/offset_collateral.php': { action: 'OFFSET_COLLATERAL', table: 'loans', recordId: Number(payload.loan_id) || 0 },
    '/loans/sell_collateral_keep_loan.php': { action: 'CONVERT_COLLATERAL_TO_STANDARD', table: 'loans', recordId: Number(payload.loan_id) || 0 },
    '/keepers/deposit.php': { action: 'DEPOSIT_KEEPER', table: 'gold_vault', recordId: Number(payload.customer_id) || 0 },
    '/keepers/liquidate.php': { action: 'LIQUIDATE_KEEPER', table: 'gold_purchases', recordId: Number(payload.customer_id) || 0 },
    '/capital/inject.php': { action: 'INJECT_CAPITAL', table: 'capital_ledger' },
    '/capital/withdraw_all.php': { action: 'WITHDRAW_CAPITAL', table: 'capital_ledger' },
    '/vault/convert_balls.php': { action: 'CONVERT_BALLS', table: 'gold_vault' },
    '/vault/move_to_hold.php': { action: 'MOVE_VAULT_TO_HOLD', table: 'gold_vault' },
    '/vault/return_to_vault.php': { action: 'RETURN_HOLD_TO_VAULT', table: 'gold_vault' },
    '/sales/initiate_sale.php': { action: 'INITIATE_MARKET_SALE', table: 'market_sales' },
    '/sales/reverse_sale.php': { action: 'REVERSE_SALE', table: 'market_sales', recordId: Number(payload.sale_id) || 0 },
  };
  const meta = map[clean] || { action: 'OFFLINE_ACTION', table: 'system' };

  const entry = {
    id: -Date.now(),
    staff_name: staffName || 'Offline User',
    action: `${meta.action} (Pending Sync)`,
    table_affected: meta.table,
    record_id: meta.recordId ?? 0,
    old_data: null,
    new_data: {
      ...payload,
      sync_status: 'Pending Sync (Recorded Offline)',
    },
    ip_address: 'Offline Device',
    timestamp: nowIso,
  };

  const ep = '/logs/view.php?limit=120';
  const cached = await readCache<{ logs: any[] }>(ep);
  const existingLogs = cached?.data && Array.isArray(cached.data.logs) ? cached.data.logs : [];
  await saveCache(ep, { logs: [entry, ...existingLogs] });
}

/**
 * Enqueues a write mutation locally, updates relevant GET caches optimistically,
 * and returns a realistic synthetic API response so screens stay responsive offline.
 */
export async function enqueueOfflineMutation<T = any>(
  endpoint: string,
  payload: Record<string, any> = {},
  staffName?: string | null
): Promise<{ item: OfflineQueueItem; syntheticResponse: T }> {
  const clean = normalizeEndpoint(endpoint);
  const nowIso = new Date().toISOString();
  const shortRand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const id = `OFF-${Date.now()}-${shortRand}`;
  const meta = describeOfflineMutation(clean, payload);
  const clientTxId =
    typeof payload.client_tx_id === 'string' && payload.client_tx_id.trim()
      ? payload.client_tx_id.trim()
      : generateClientTxId();
  const safePayload = { ...payload, client_tx_id: clientTxId };

  const tempId = clean === '/customers/create.php' ? -Date.now() : undefined;

  const item: OfflineQueueItem = {
    id,
    endpoint: clean,
    payload: safePayload,
    label: meta.label,
    subtitle: meta.subtitle,
    category: meta.category,
    tempId,
    createdAt: nowIso,
    status: 'pending',
    attempts: 0,
    lastError: null,
  };

  const queue = await loadOfflineQueue();
  queue.push(item);
  await saveOfflineQueue(queue);

  // Record an immediate local audit trail entry so offline actions appear in Audit Trail right away
  await prependCachedAuditLog(clean, payload, nowIso, staffName);

  // Optimistic local cache updates so user immediately sees their offline entries
  let synthetic: any = { _queuedOffline: true, offline_id: id };

  if (clean === '/purchases/create.php') {
    const offlineRef = `OFF-PUR-${shortRand}`;
    const paid = Number(payload.total_paid_ghs) || 0;
    const grams = Number(payload.weight_grams) || 0;

    await adjustCachedCashBalance(-paid);
    await prependCachedLedgerTx(
      'gold_purchase',
      -paid,
      `Walk-In ${payload.gold_type === 'balls' ? 'Balls' : 'Refined'} ${formatNum(grams, 2)}g`,
      nowIso
    );

    const vaultCache = await readCache<any>('/vault/status.php');
    if (vaultCache?.data?.company_owned) {
      const nextVault = { ...vaultCache.data, company_owned: { ...vaultCache.data.company_owned } };
      if (payload.gold_type === 'balls') {
        nextVault.company_owned.balls_grams = (Number(nextVault.company_owned.balls_grams) || 0) + grams;
      } else {
        nextVault.company_owned.refined_grams = (Number(nextVault.company_owned.refined_grams) || 0) + grams;
      }
      await saveCache('/vault/status.php', nextVault);
    }

    const purchCache = await readCache<any[]>('/purchases/list.php');
    if (purchCache?.data && Array.isArray(purchCache.data)) {
      const newPurchase = {
        id: Date.now() + 1_000_000_000,
        transaction_ref: offlineRef,
        gold_type: payload.gold_type || 'refined',
        weight_grams: grams,
        volume: payload.volume ?? null,
        total_paid_ghs: paid,
        local_price: payload.local_price ?? null,
        density: payload.density ?? null,
        raw_karat: payload.raw_karat ?? null,
        karat: payload.karat ?? null,
        discount_percent: payload.discount_percent ?? null,
        pounds: payload.pounds ?? null,
        total_blades: payload.total_blades ?? null,
        handled_by: 'Saved Offline',
        notes: payload.notes ? `${payload.notes} (Pending Sync)` : 'Pending Sync',
        created_at: nowIso,
        seller_display: `${payload.notes ? String(payload.notes).split(' - ')[0] : 'Customer'} · Pending Sync`,
      };
      await saveCache('/purchases/list.php', [newPurchase, ...purchCache.data]);
    }

    synthetic = {
      transaction_id: offlineRef,
      handled_by: 'Saved Offline',
      _queuedOffline: true,
    };
  } else if (clean === '/customers/create.php') {
    const custCache = await readCache<any[]>('/customers/list.php');
    const newCust = {
      id: tempId,
      customer_uid: `OFF-${shortRand}`,
      name: payload.name || 'Offline Customer',
      business_name: payload.business_name || null,
      type: payload.type || 'individual',
      entity_type: payload.entity_type || 'individual',
      phone: payload.phone || null,
      email: payload.email || null,
      address: payload.address || null,
      created_at: nowIso,
    };
    if (custCache?.data && Array.isArray(custCache.data)) {
      await saveCache('/customers/list.php', [newCust, ...custCache.data]);
    }
    synthetic = {
      customer_id: tempId,
      ...newCust,
      _queuedOffline: true,
    };
  } else if (clean === '/expenses/create.php') {
    const amt = Number(payload.amount_ghs) || 0;
    await adjustCachedCashBalance(-amt);
    await prependCachedLedgerTx('expense', -amt, payload.description || 'Expense', nowIso);

    for (const ep of ['/expenses/list.php?status=active&limit=100', '/expenses/list.php?status=all&limit=100']) {
      const expCache = await readCache<any>(ep);
      if (expCache?.data && Array.isArray(expCache.data.expenses)) {
        const newExp = {
          id: -Date.now(),
          description: `${payload.description || 'Expense'} (Pending Sync)`,
          amount_ghs: amt,
          date: payload.date || nowIso.slice(0, 10),
          created_at: nowIso,
          status: 'active',
          handler_name: 'Saved Offline',
        };
        await saveCache(ep, {
          ...expCache.data,
          total_today_ghs: (Number(expCache.data.total_today_ghs) || 0) + amt,
          total_month_ghs: (Number(expCache.data.total_month_ghs) || 0) + amt,
          total_lifetime_ghs: (Number(expCache.data.total_lifetime_ghs) || 0) + amt,
          expenses: [newExp, ...expCache.data.expenses],
        });
      }
    }
  } else if (clean === '/capital/inject.php') {
    const amt = Number(payload.amount_ghs) || 0;
    await adjustCachedCashBalance(amt);
    await prependCachedLedgerTx('external_capital_in', amt, payload.source_description || 'Capital Injection', nowIso);
  } else if (clean === '/capital/withdraw_all.php') {
    if (payload.mode === 'all') {
      const cached = await readCache<{ available_cash_ghs: number }>('/capital/balance.php');
      const prev = Number(cached?.data?.available_cash_ghs) || 0;
      await adjustCachedCashBalance(-prev);
    } else {
      await adjustCachedCashBalance(-(Number(payload.amount_ghs) || 0));
    }
  } else if (clean === '/loans/issue.php') {
    const amt = Number(payload.principal_amount) || 0;
    await adjustCachedCashBalance(-amt);
    await prependCachedLedgerTx('loan_issued', -amt, 'Loan Issued', nowIso);
  } else if (clean === '/loans/repay_cash.php') {
    const amt = Number(payload.amount_paid_ghs) || 0;
    await adjustCachedCashBalance(amt);
    await prependCachedLedgerTx('loan_repaid', amt, `Loan #${payload.loan_id} Repayment`, nowIso);
  } else if (clean === '/keepers/liquidate.php') {
    const amt = Number(payload.total_payout_ghs) || 0;
    await adjustCachedCashBalance(-amt);
    await prependCachedLedgerTx('gold_purchase', -amt, 'Keeper Safe-Keep Liquidation', nowIso);
  } else if (clean === '/keepers/deposit.php') {
    const grams = Number(payload.weight_grams) || 0;
    const vaultCache = await readCache<any>('/vault/status.php');
    if (vaultCache?.data?.keeper_held) {
      const nextVault = { ...vaultCache.data, keeper_held: { ...vaultCache.data.keeper_held } };
      if (payload.gold_type === 'balls') {
        nextVault.keeper_held.balls_grams = (Number(nextVault.keeper_held.balls_grams) || 0) + grams;
      } else {
        nextVault.keeper_held.refined_grams = (Number(nextVault.keeper_held.refined_grams) || 0) + grams;
      }
      await saveCache('/vault/status.php', nextVault);
    }
  }

  return { item, syntheticResponse: synthetic as T };
}

/**
 * Replaces a temporary negative customer_id across all remaining queued mutations
 * once the offline customer creation has been synced and received its real DB ID.
 */
export function remapTempCustomerIdInQueue(
  queue: OfflineQueueItem[],
  tempId: number,
  realId: number
): OfflineQueueItem[] {
  return queue.map((q) => {
    if (q.payload && Number(q.payload.customer_id) === tempId) {
      return {
        ...q,
        payload: {
          ...q.payload,
          customer_id: realId,
        },
      };
    }
    return q;
  });
}
