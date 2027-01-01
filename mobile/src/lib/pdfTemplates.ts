import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import {
  formatCurrency,
  formatDateOnly,
  formatDateTime,
  normalizeBatchItems,
  resolveBrandIdentity,
} from '../theme';

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function downloadAndOpenAuthFile(
  fullUrl: string,
  token: string | null,
  fileName: string,
  mimeType = 'application/pdf',
  mode: 'print' | 'share' = 'share'
) {
  const safeName = (fileName || `orova-doc-${Date.now()}.pdf`).replace(/[^A-Za-z0-9._-]+/g, '_');
  const destUri = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}${Date.now()}_${safeName}`;

  const result = await FileSystem.downloadAsync(fullUrl, destUri, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });

  if (result.status < 200 || result.status >= 300) {
    throw new Error(`Could not download document (HTTP ${result.status})`);
  }

  if (mode === 'print' && mimeType.includes('pdf')) {
    await Print.printAsync({ uri: result.uri });
    return;
  }

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(result.uri, {
      mimeType: mimeType || 'application/pdf',
      dialogTitle: safeName,
      UTI: mimeType.includes('pdf') ? 'com.adobe.pdf' : undefined,
    });
  } else {
    throw new Error('Sharing / file viewer is unavailable on this device.');
  }
}

export async function printOrSharePdf(html: string, mode: 'print' | 'share', dialogTitle: string) {
  if (mode === 'print') {
    await Print.printAsync({ html });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle,
      UTI: 'com.adobe.pdf',
    });
  } else {
    await Print.printAsync({ html });
  }
}

export function buildBatchReportHtml(batch: any, brandSettings: Record<string, any> | undefined, backendBase: string): string {
  const brand = resolveBrandIdentity(brandSettings, backendBase);
  const items = normalizeBatchItems(batch);
  const totalRawKg =
    parseFloat(batch?.raw_input_weight_kg || '0') || items.reduce((s, it) => s + it.raw_input_weight_kg, 0);
  const totalYieldKg =
    parseFloat(batch?.dehydrated_yield_kg || '0') || items.reduce((s, it) => s + it.dehydrated_yield_kg, 0);
  const totalRawCost =
    parseFloat(batch?.raw_material_cost || '0') || items.reduce((s, it) => s + it.raw_material_cost, 0);
  const totalOverheads = parseFloat(batch?.other_overheads_cost || '0') || 0;
  const totalCost = totalRawCost + totalOverheads;
  const avgCostPerKg = totalYieldKg > 0 ? totalCost / totalYieldKg : parseFloat(batch?.cost_per_dried_kg || '0') || 0;
  const pouchesTotal = (batch?.packaging_items || []).reduce(
    (s: number, p: any) => s + (Number(p.quantity_pouches_packed) || 0),
    0
  );

  const streamsRows = items
    .map(
      (it, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${escapeHtml(it.batch_code)}</strong></td>
        <td>${escapeHtml(it.raw_material?.name || 'Raw Material')}</td>
        <td>${escapeHtml(it.product?.name || 'Product')}</td>
        <td class="num">${it.raw_input_weight_kg.toFixed(2)} kg</td>
        <td class="num">${batch?.status === 'completed' ? `${it.dehydrated_yield_kg.toFixed(2)} kg` : '—'}</td>
        <td class="num">${batch?.status === 'completed' ? `${it.shrinkage_percentage.toFixed(2)}%` : '—'}</td>
        <td><strong>${escapeHtml(it.quality_grade || '—')}</strong>${
        it.quality_notes ? `<div class="sub">${escapeHtml(it.quality_notes)}</div>` : ''
      }</td>
        <td class="num">${batch?.status === 'completed' ? formatCurrency(it.cost_per_dried_kg) : '—'}</td>
      </tr>`
    )
    .join('');

  const packRows = (batch?.packaging_items || [])
    .map((pi: any) => {
      const matchedItem = items.find(
        (it) =>
          (pi.production_batch_item_id && it.id === Number(pi.production_batch_item_id)) ||
          Number(pi.product_variant?.product_id) === it.product_id
      );
      const prodName = pi.product_variant?.product?.name || matchedItem?.product?.name || batch?.product?.name || 'Product';
      return `
      <tr>
        <td><strong>${escapeHtml(prodName)}</strong></td>
        <td>${escapeHtml(pi.product_variant?.name || `${pi.pouch_size_grams}g`)} <span class="mono">(${escapeHtml(pi.product_variant?.sku || '')})</span></td>
        <td class="num">${pi.pouch_size_grams} g</td>
        <td class="num"><strong>${pi.quantity_pouches_packed}</strong></td>
        <td class="num">${parseFloat(pi.total_grams_allocated || '0').toLocaleString('en-IN')} g</td>
        <td class="num">${formatCurrency(pi.unit_cost_allocated)}</td>
      </tr>`;
    })
    .join('');

  const statutory = [
    brand.fssaiNumber ? `FSSAI: ${brand.fssaiNumber}` : '',
    brand.gstin ? `GSTIN: ${brand.gstin}` : '',
    brand.panNumber ? `PAN: ${brand.panNumber}` : '',
  ]
    .filter(Boolean)
    .join(' • ');

  const contact = [brand.supportPhone, brand.supportEmail].filter(Boolean).join(' • ');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #292929; font-size: 11px; margin: 0; }
  .bar { height: 6px; background: #541B2B; margin-bottom: 14px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #E6DDD0; padding-bottom: 12px; gap: 16px; }
  .brand-box { display: flex; gap: 12px; align-items: flex-start; }
  .logo { height: 42px; max-width: 110px; object-fit: contain; }
  .legal { font-size: 10px; font-weight: 700; color: #541B2B; letter-spacing: 1.5px; text-transform: uppercase; }
  h1 { font-size: 18px; margin: 2px 0 4px; color: #292929; }
  .sub { font-size: 9px; color: #666; }
  .badge { display: inline-block; background: #541B2B; color: #fff; font-size: 9px; font-weight: 700; padding: 3px 8px; border-radius: 4px; text-transform: uppercase; }
  .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; background: #F5EFE5; border: 1px solid #E6DDD0; border-radius: 8px; padding: 10px; margin: 12px 0; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
  .kpi { background: #fff; border: 1px solid #E6DDD0; border-radius: 8px; padding: 8px 10px; }
  .lbl { font-size: 8px; text-transform: uppercase; color: #541B2B; font-weight: 700; letter-spacing: 0.8px; display: block; }
  .val { font-size: 13px; font-weight: 700; margin-top: 2px; display: block; }
  h2 { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #541B2B; margin: 14px 0 6px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
  th { background: #541B2B; color: #fff; text-align: left; font-size: 9px; padding: 6px 8px; }
  td { border-bottom: 1px solid #E6DDD0; padding: 6px 8px; font-size: 10px; vertical-align: top; }
  .num { text-align: right; font-family: monospace; }
  .mono { font-family: monospace; color: #666; font-size: 9px; }
  .notes { background: #F5EFE5; border: 1px solid #E6DDD0; border-radius: 6px; padding: 8px 10px; margin-top: 10px; font-size: 10px; }
  .footer { margin-top: 18px; padding-top: 10px; border-top: 1px solid #E6DDD0; display: flex; justify-content: space-between; font-size: 9px; color: #666; }
</style>
</head>
<body>
  <div class="bar"></div>
  <div class="header">
    <div class="brand-box">
      ${brand.logoUrl ? `<img class="logo" src="${escapeHtml(brand.logoUrl)}" />` : ''}
      <div>
        <div class="legal">${escapeHtml(brand.legalName)}</div>
        <h1>Dehydration Batch Production Report</h1>
        ${brand.fullAddress ? `<div class="sub">${escapeHtml(brand.fullAddress)}</div>` : ''}
        ${contact ? `<div class="sub">${escapeHtml(contact)}</div>` : ''}
        ${statutory ? `<div class="sub" style="color:#541B2B;font-weight:700;">${escapeHtml(statutory)}</div>` : ''}
      </div>
    </div>
    <div style="text-align:right;">
      <span class="badge">${escapeHtml(String(batch?.status || '').toUpperCase())}</span>
      <div style="font-family:monospace;font-weight:700;font-size:12px;margin-top:4px;">${escapeHtml(batch?.batch_code)}</div>
      <div class="sub">Unit: ${escapeHtml(batch?.dehydrator_machine_id || 'DEHYDRATOR-01')}</div>
      <div class="sub">Operator: ${escapeHtml(batch?.operator?.name || 'Admin')}</div>
    </div>
  </div>

  <div class="meta-grid">
    <div><span class="lbl">Started At</span><span class="val" style="font-size:10px;">${escapeHtml(formatDateTime(batch?.started_at || batch?.created_at))}</span></div>
    <div><span class="lbl">Completed At</span><span class="val" style="font-size:10px;">${escapeHtml(batch?.completed_at ? formatDateTime(batch.completed_at) : 'In Progress')}</span></div>
    <div><span class="lbl">MFD Date</span><span class="val" style="font-size:10px;">${escapeHtml(formatDateOnly(batch?.mfd_date))}</span></div>
    <div><span class="lbl">Best Before</span><span class="val" style="font-size:10px;">${escapeHtml(formatDateOnly(batch?.expiry_date))}</span></div>
  </div>

  <div class="kpi-grid">
    <div class="kpi"><span class="lbl">Total Fresh Input</span><span class="val">${totalRawKg.toFixed(2)} kg</span></div>
    <div class="kpi"><span class="lbl">Total Dried Yield</span><span class="val">${batch?.status === 'completed' ? `${totalYieldKg.toFixed(2)} kg` : 'Pending'}</span></div>
    <div class="kpi"><span class="lbl">Batch Total Cost</span><span class="val">${formatCurrency(totalCost)}</span></div>
    <div class="kpi"><span class="lbl">Pouches &amp; Avg Rate</span><span class="val">${pouchesTotal} pcs (${formatCurrency(avgCostPerKg)}/kg)</span></div>
  </div>

  <h2>1. Raw Material Inputs, Dehydrated Yields &amp; Quality Inspection (Unmixed Streams)</h2>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Stream Batch Code</th>
        <th>Raw Material</th>
        <th>Finished Product</th>
        <th class="num">Input</th>
        <th class="num">Yield</th>
        <th class="num">Shrink</th>
        <th>Quality</th>
        <th class="num">Cost / kg</th>
      </tr>
    </thead>
    <tbody>${streamsRows}</tbody>
  </table>

  <h2>2. Finished Pouch Packaging Matrix</h2>
  ${
    packRows
      ? `<table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Variant &amp; SKU</th>
              <th class="num">Size</th>
              <th class="num">Pouches</th>
              <th class="num">Net Weight</th>
              <th class="num">Cost / Pouch</th>
            </tr>
          </thead>
          <tbody>${packRows}</tbody>
        </table>`
      : `<div class="sub">No finished pouches recorded yet.</div>`
  }

  <div class="notes">
    <strong>Operator &amp; Processing Notes:</strong> ${escapeHtml(batch?.processing_notes || 'Standard dehydration parameters applied.')}
  </div>

  <div class="footer">
    <div>${escapeHtml(brand.invoiceTerms || `${brand.legalName} — Quality Traceability Record`)}</div>
    <div><strong>QA &amp; Production Signatory</strong></div>
  </div>
</body>
</html>`;
}

export function buildOrderInvoiceHtml(order: any, brandSettings: Record<string, any> | undefined, backendBase: string): string {
  const brand = resolveBrandIdentity(brandSettings, backendBase);
  const items = order?.items || [];
  const invoiceNo = order?.invoice_number || `${brand.invoicePrefix}${String(order?.order_number || order?.id)}`;
  const rows = items
    .map(
      (it: any, i: number) => `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${escapeHtml(it.product_name)}</strong><div class="sub">${escapeHtml(it.variant_name || '')} • SKU: ${escapeHtml(it.sku || '')}</div></td>
        <td>${escapeHtml(it.hsn_code || brandSettings?.default_hsn || '0712')}</td>
        <td class="num">${it.quantity}</td>
        <td class="num">${formatCurrency(it.unit_price)}</td>
        <td class="num">${formatCurrency(it.tax_amount || 0)} (${it.tax_rate || 5}%)</td>
        <td class="num"><strong>${formatCurrency(it.subtotal)}</strong></td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #292929; font-size: 11px; margin: 0; }
  .bar { height: 6px; background: #541B2B; margin-bottom: 14px; }
  .header { display: flex; justify-content: space-between; border-bottom: 1px solid #E6DDD0; padding-bottom: 12px; }
  .logo { height: 42px; max-width: 110px; object-fit: contain; }
  .sub { font-size: 9px; color: #666; }
  .box { border: 1px solid #E6DDD0; background: #F5EFE5; border-radius: 8px; padding: 10px; margin: 12px 0; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th { background: #541B2B; color: #fff; text-align: left; font-size: 9px; padding: 6px 8px; }
  td { border-bottom: 1px solid #E6DDD0; padding: 6px 8px; font-size: 10px; }
  .num { text-align: right; font-family: monospace; }
  .totals { width: 250px; margin-left: auto; margin-top: 12px; }
  .totals td { border: none; padding: 3px 6px; }
</style>
</head>
<body>
  <div class="bar"></div>
  <div class="header">
    <div style="display:flex;gap:12px;">
      ${brand.logoUrl ? `<img class="logo" src="${escapeHtml(brand.logoUrl)}" />` : ''}
      <div>
        <div style="font-weight:700;color:#541B2B;">${escapeHtml(brand.legalName)}</div>
        <div style="font-size:17px;font-weight:700;">Tax Invoice</div>
        <div class="sub">${escapeHtml(brand.fullAddress)}</div>
        ${brand.gstin ? `<div class="sub">GSTIN: ${escapeHtml(brand.gstin)}</div>` : ''}
        ${brand.fssaiNumber ? `<div class="sub">FSSAI: ${escapeHtml(brand.fssaiNumber)}</div>` : ''}
      </div>
    </div>
    <div style="text-align:right;">
      <div><strong>${escapeHtml(invoiceNo)}</strong></div>
      <div class="sub">Order #: ${escapeHtml(order?.order_number)}</div>
      <div class="sub">Date: ${escapeHtml(formatDateOnly(order?.created_at))}</div>
      <div class="sub">Payment: ${escapeHtml(String(order?.payment_method || '').toUpperCase())} (${escapeHtml(order?.payment_status)})</div>
    </div>
  </div>

  <div class="box">
    <div>
      <div style="font-size:9px;font-weight:700;color:#541B2B;">BILL TO / SHIP TO</div>
      <div><strong>${escapeHtml(order?.customer_name)}</strong></div>
      <div class="sub">${escapeHtml(order?.shipping_address)}</div>
      <div class="sub">${escapeHtml([order?.shipping_city, order?.shipping_state, order?.shipping_pincode].filter(Boolean).join(', '))}</div>
      <div class="sub">Phone: ${escapeHtml(order?.customer_phone)}</div>
    </div>
    <div>
      <div style="font-size:9px;font-weight:700;color:#541B2B;">DISPATCH INFO</div>
      <div class="sub">Courier: ${escapeHtml(order?.courier_partner || 'Standard Parcel')}</div>
      <div class="sub">Tracking / AWB: ${escapeHtml(order?.tracking_number || 'Pending')}</div>
      <div class="sub">Channel: ${escapeHtml(order?.source || 'web_store')}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Item &amp; SKU</th>
        <th>HSN</th>
        <th class="num">Qty</th>
        <th class="num">Rate</th>
        <th class="num">GST</th>
        <th class="num">Amount</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <table class="totals">
    <tr><td>Subtotal</td><td class="num">${formatCurrency(order?.subtotal)}</td></tr>
    <tr><td>Tax (GST)</td><td class="num">${formatCurrency(order?.tax_amount || 0)}</td></tr>
    <tr><td>Shipping</td><td class="num">${formatCurrency(order?.shipping_charge || 0)}</td></tr>
    <tr><td>Discount</td><td class="num">-${formatCurrency(order?.discount_amount || 0)}</td></tr>
    <tr style="border-top:2px solid #541B2B;font-weight:700;"><td>Grand Total</td><td class="num">${formatCurrency(order?.total_amount)}</td></tr>
  </table>
</body>
</html>`;
}

export function buildPackingSlipHtml(order: any, brandSettings: Record<string, any> | undefined): string {
  const legalName = String(brandSettings?.legal_name || brandSettings?.brand_name || 'OROVA').trim();
  const rows = (order?.items || [])
    .map(
      (it: any) => `
      <tr>
        <td><strong>${escapeHtml(it.product_name)}</strong> (${escapeHtml(it.variant_name || '')})</td>
        <td style="font-family:monospace;">${escapeHtml(it.sku || '')}</td>
        <td style="text-align:right;font-weight:700;">${it.quantity}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: Arial, sans-serif; color: #000; font-size: 12px; }
  .box { border: 2px solid #000; padding: 14px; }
  h1 { margin: 0 0 6px; font-size: 18px; text-transform: uppercase; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th, td { border: 1px solid #000; padding: 6px; text-align: left; }
</style>
</head>
<body>
  <div class="box">
    <h1>PACKING SLIP — ${escapeHtml(legalName)}</h1>
    <div><strong>Order ID:</strong> ${escapeHtml(order?.order_number)} &nbsp;|&nbsp; <strong>AWB:</strong> ${escapeHtml(order?.tracking_number || 'Pending')} &nbsp;|&nbsp; <strong>Payment:</strong> ${escapeHtml(String(order?.payment_method || '').toUpperCase())}</div>
    <hr />
    <div><strong>Ship To:</strong> ${escapeHtml(order?.customer_name)} (${escapeHtml(order?.customer_phone)})</div>
    <div>${escapeHtml(order?.shipping_address)}, ${escapeHtml([order?.shipping_city, order?.shipping_state, order?.shipping_pincode].filter(Boolean).join(', '))}</div>
    <table>
      <thead><tr><th>Product &amp; Variant</th><th>SKU</th><th style="text-align:right;">Qty</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div style="margin-top:10px;font-size:10px;">Courier: ${escapeHtml(order?.courier_partner || 'Standard Parcel')} | Sender: ${escapeHtml(legalName)}</div>
  </div>
</body>
</html>`;
}
