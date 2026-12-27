// src/lib/receipt.ts
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { api } from './api';
import { formatDateTime, formatNum } from './format';
import { PurchaseItem, SystemSettings } from '../types';

export function buildPurchaseReceiptHtml(purchase: PurchaseItem, settings: SystemSettings): string {
  const logoUrl = api.resolveAssetUrl(settings.company_logo);
  const compName = settings.company_name || 'QWIK GOLD';
  const tagline = settings.company_tagline || '';
  const address = settings.company_address || '';
  const contacts = [settings.company_phone, settings.company_email].filter(Boolean).join(' &bull; ');
  const footer = settings.company_receipt_footer || 'Thank you for doing business with Qwik Gold!';

  const txnRef = purchase.transaction_ref || `#TXN-${purchase.id}`;
  const isRefined = purchase.gold_type === 'refined';
  const weight = Number(purchase.weight_grams) || 0;
  const density = Number(purchase.density) || 0;
  const volume =
    purchase.volume !== undefined && purchase.volume !== null
      ? Number(purchase.volume)
      : density > 0
      ? weight / density
      : 0;
  const karat = Number(purchase.karat) || 0;
  const pounds = Number(purchase.pounds) || 0;
  const localPrice = Number(purchase.local_price) || 0;
  const totalBlades = Number(purchase.total_blades) || 0;
  const totalPaid = Number(purchase.total_paid_ghs) || 0;

  const boxHtml = (copyTitle: string) => `
    <div style="border: 1px solid #cbd5e1; border-radius: 10px; padding: 18px; margin-bottom: 18px; page-break-inside: avoid;">
      <div style="text-align: center; border-bottom: 2px dashed #cbd5e1; padding-bottom: 12px; margin-bottom: 12px;">
        ${logoUrl ? `<img src="${logoUrl}" style="max-height: 40px; max-width: 140px; object-fit: contain; margin-bottom: 6px;" />` : ''}
        <h2 style="margin: 0; color: #2D5BFF; font-size: 18px; text-transform: uppercase;">${compName}</h2>
        ${tagline ? `<div style="font-size: 11px; color: #64748b;">${tagline}</div>` : ''}
        ${address ? `<div style="font-size: 11px; color: #64748b;">${address}</div>` : ''}
        ${contacts ? `<div style="font-size: 11px; color: #64748b;">${contacts}</div>` : ''}
        <div style="margin-top: 6px; font-size: 12px; color: #334155;">Purchase Receipt &mdash; <strong>${copyTitle}</strong></div>
      </div>

      <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 12px;">
        <tr><td style="padding: 3px 0; color: #64748b;">Txn Ref</td><td style="text-align: right; font-weight: 700; font-family: monospace;">${txnRef}</td></tr>
        <tr><td style="padding: 3px 0; color: #64748b;">Date</td><td style="text-align: right; font-weight: 600;">${formatDateTime(purchase.created_at)}</td></tr>
        <tr><td style="padding: 3px 0; color: #64748b;">Seller</td><td style="text-align: right; font-weight: 600;">${purchase.seller_display || purchase.customer_name || purchase.notes || 'Walk-In'}</td></tr>
        ${purchase.handled_by ? `<tr><td style="padding: 3px 0; color: #64748b;">Handled By</td><td style="text-align: right; font-weight: 600;">${purchase.handled_by}</td></tr>` : ''}
        <tr><td style="padding: 3px 0; color: #64748b;">Gold Type</td><td style="text-align: right; font-weight: 600; text-transform: capitalize;">${purchase.gold_type}</td></tr>
        <tr><td style="padding: 3px 0; color: #64748b;">Weight</td><td style="text-align: right; font-weight: 600;">${weight.toFixed(4)} g</td></tr>
        ${
          isRefined
            ? `
          ${localPrice > 0 ? `<tr><td style="padding: 3px 0; color: #64748b;">Price (23kt)</td><td style="text-align: right; font-weight: 600;">GH₵ ${formatNum(localPrice)}</td></tr>` : ''}
          ${volume > 0 ? `<tr><td style="padding: 3px 0; color: #64748b;">Water Volume</td><td style="text-align: right; font-weight: 600;">${volume.toFixed(4)}</td></tr>` : ''}
          ${density > 0 ? `<tr><td style="padding: 3px 0; color: #64748b;">Density</td><td style="text-align: right; font-weight: 600;">${density.toFixed(2)}</td></tr>` : ''}
          ${pounds > 0 ? `<tr><td style="padding: 3px 0; color: #64748b;">Pounds</td><td style="text-align: right; font-weight: 600;">${pounds.toFixed(2)}</td></tr>` : ''}
          ${karat > 0 ? `<tr><td style="padding: 3px 0; color: #64748b;">Payable Karat</td><td style="text-align: right; font-weight: 700; color: #2D5BFF;">${karat.toFixed(2)} kt</td></tr>` : ''}
        `
            : `
          ${localPrice > 0 ? `<tr><td style="padding: 3px 0; color: #64748b;">Price / Blade</td><td style="text-align: right; font-weight: 600;">GH₵ ${formatNum(localPrice)}</td></tr>` : ''}
          ${totalBlades > 0 ? `<tr><td style="padding: 3px 0; color: #64748b;">Total Blades</td><td style="text-align: right; font-weight: 600;">${totalBlades.toFixed(4)}</td></tr>` : ''}
        `
        }
      </table>

      <div style="background: #f8fafc; border-radius: 8px; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
        <span style="font-weight: 700; font-size: 13px;">Amount Paid</span>
        <span style="font-weight: 800; font-size: 16px; color: #DC2626;">GH₵ ${formatNum(totalPaid, 2)}</span>
      </div>

      <div style="text-align: center; font-size: 11px; color: #64748b; font-style: italic;">${footer}</div>
    </div>
  `;

  return `
    <html>
      <head><meta charset="utf-8" /></head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 16px; color: #121926;">
        ${boxHtml('Customer Copy')}
        ${boxHtml('Merchant Copy')}
      </body>
    </html>
  `;
}

export async function printPurchaseReceipt(purchase: PurchaseItem, settings: SystemSettings): Promise<void> {
  const html = buildPurchaseReceiptHtml(purchase, settings);
  await Print.printAsync({ html });
}

export async function sharePurchaseReceipt(purchase: PurchaseItem, settings: SystemSettings): Promise<void> {
  const html = buildPurchaseReceiptHtml(purchase, settings);
  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Share Purchase Receipt' });
  } else {
    await Print.printAsync({ html });
  }
}
