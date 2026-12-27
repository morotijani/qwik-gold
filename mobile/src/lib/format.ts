// src/lib/format.ts
export function formatGHS(val: number | string | null | undefined, decimals = 2): string {
  const n = Number(val) || 0;
  return `GH₵ ${n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatNum(val: number | string | null | undefined, decimals = 2): string {
  const n = Number(val) || 0;
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr.replace(' ', 'T'));
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr.replace(' ', 'T'));
  if (isNaN(d.getTime())) return dateStr;
  return `${d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })} · ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

export function roleDisplay(role?: string) {
  switch (role) {
    case 'admin':
      return { label: 'Administrator', color: '#D97706', bg: '#FEF3C7', icon: 'admin-panel-settings' as const };
    case 'salesperson':
      return { label: 'Salesperson', color: '#059669', bg: '#DCFCE7', icon: 'point-of-sale' as const };
    default:
      return { label: 'Staff', color: '#2D5BFF', bg: '#DBEAFE', icon: 'badge' as const };
  }
}

export function txTypeDisplay(type: string) {
  const map: Record<string, { label: string; color: string; bg: string; isOut: boolean }> = {
    external_capital_in: { label: 'Capital Injected', color: '#059669', bg: '#DCFCE7', isOut: false },
    out_sale_revenue: { label: 'Market Sale Revenue', color: '#059669', bg: '#DCFCE7', isOut: false },
    loan_repaid: { label: 'Loan Repayment', color: '#059669', bg: '#DCFCE7', isOut: false },
    expense_refunded: { label: 'Expense Refund', color: '#059669', bg: '#DCFCE7', isOut: false },
    purchase_reversal: { label: 'Purchase Reversal', color: '#059669', bg: '#DCFCE7', isOut: false },
    gold_purchase: { label: 'Gold Purchase', color: '#DC2626', bg: '#FEE2E2', isOut: true },
    loan_issued: { label: 'Loan Issued', color: '#D97706', bg: '#FEF3C7', isOut: true },
    expense: { label: 'Expense', color: '#DC2626', bg: '#FEE2E2', isOut: true },
    capital_withdrawal: { label: 'Capital Withdrawal', color: '#7C3AED', bg: '#EDE9FE', isOut: true },
  };
  return map[type] || { label: type.replace(/_/g, ' '), color: '#475569', bg: '#F1F5F9', isOut: false };
}
