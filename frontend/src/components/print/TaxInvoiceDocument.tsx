import { DynamicBarcode, DynamicQrCode } from './BarcodeAndQr';
import { resolveOrderInvoiceNumber, resolveBrandIdentity } from '@/lib/idFormatters';

export interface TaxInvoiceProps {
  order: any;
  brand: Record<string, any>;
}

export function TaxInvoiceDocument({ order, brand }: TaxInvoiceProps) {
  const {
    brandName,
    legalName,
    logoUrl: logoSrc,
    gstin: sellerGstin,
    state: sellerStateRaw,
    stateCode: sellerStateCode,
    fssaiNumber: fssai,
    fullAddress: sellerAddress,
    supportEmail,
    supportPhone,
  } = resolveBrandIdentity(brand);
  const sellerState = sellerStateRaw || 'Maharashtra';

  // Auto-generated invoice number using configured System Settings pattern
  const invoiceNumber = resolveOrderInvoiceNumber(order, brand);
  const invoiceDate = order?.created_at
    ? new Date(order.created_at).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-IN');

  // Determine intra-state vs inter-state GST split
  const customerState = (order?.shipping_state || sellerState).trim();
  const isIntraState = customerState.toLowerCase() === sellerState.toLowerCase();

  // Compute item-level taxable base & GST breakdown cleanly
  const defaultGstRate = Number(brand?.default_gst_rate || 5);
  const items = (order?.items || []).map((it: any) => {
    const qty = Number(it.quantity || 1);
    const rateIncl = Number(it.unit_price || 0);
    const lineTotalIncl = Number(it.total_price || rateIncl * qty);
    const gstRate = Number(it.tax_rate || defaultGstRate);
    // Taxable value (base price excluding GST)
    const taxableValue = lineTotalIncl / (1 + gstRate / 100);
    const unitTaxablePrice = qty > 0 ? taxableValue / qty : 0;
    const gstAmount = it.tax_amount && Number(it.tax_amount) > 0
      ? Number(it.tax_amount)
      : lineTotalIncl - taxableValue;

    return {
      ...it,
      qty,
      gstRate,
      unitTaxablePrice,
      taxableValue,
      gstAmount,
      lineTotalIncl,
      hsn: it.hsn_code || brand?.default_hsn || '07129090',
    };
  });

  const sumTaxableValue = items.reduce((s: number, it: any) => s + it.taxableValue, 0);
  const sumGstAmount = Number(order?.tax_amount || 0) > 0
    ? Number(order.tax_amount)
    : items.reduce((s: number, it: any) => s + it.gstAmount, 0);
  const cgstTotal = isIntraState ? sumGstAmount / 2 : 0;
  const sgstTotal = isIntraState ? sumGstAmount / 2 : 0;
  const igstTotal = !isIntraState ? sumGstAmount : 0;

  const discountAmount = Number(order?.discount_amount || 0);
  const shippingCharge = Number(order?.shipping_charge || 0);
  const grandTotal = Number(order?.total_amount || 0);

  const verifyUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/verify/invoice/${order?.id}`
      : `https://orova.co/verify/invoice/${order?.id}`;

  const billingAddress = order?.billing_address || order?.shipping_address;
  const billingCity = order?.billing_city || order?.shipping_city;
  const billingState = order?.billing_state || order?.shipping_state;
  const billingPincode = order?.billing_pincode || order?.shipping_pincode;

  return (
    <div className="bg-white text-[#292929] w-full max-w-[794px] mx-auto p-8 border border-[#E6DDD0] font-sans text-xs leading-relaxed">
      {/* Top Burgundy Accent Bar */}
      <div className="h-1.5 w-full bg-[#541B2B] mb-6" />

      {/* 1. Header: Logo + Seller Legal Entity + Invoice Metadata */}
      <div className="flex flex-col sm:flex-row justify-between items-start gap-6 pb-6 border-b border-[#E6DDD0]">
        <div className="flex items-start gap-4">
          <img src={logoSrc} alt={brandName} className="h-12 w-auto object-contain shrink-0" />
          <div className="space-y-0.5">
            <h1 className="font-display text-xl font-bold tracking-tight text-[#541B2B]">
              {legalName}
            </h1>
            {sellerAddress && (
              <p className="text-[11px] text-[#292929]/80 max-w-sm">{sellerAddress}</p>
            )}
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] font-mono text-[#292929] pt-1">
              {sellerGstin && (
                <span>
                  <strong>GSTIN:</strong> {sellerGstin}
                </span>
              )}
              {sellerStateCode && (
                <span>
                  <strong>State Code:</strong> {sellerStateCode}
                </span>
              )}
              {fssai && (
                <span>
                  <strong>FSSAI:</strong> {fssai}
                </span>
              )}
            </div>
            {(supportEmail || supportPhone) && (
              <p className="text-[10px] text-[#292929]/70">
                {[supportEmail, supportPhone].filter(Boolean).join(' • ')}
              </p>
            )}
          </div>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <span className="inline-block px-3 py-1 rounded bg-[#541B2B] text-white text-[10px] font-bold uppercase tracking-[0.2em]">
            Tax Invoice
          </span>
          <div className="mt-2.5 space-y-0.5 text-[11px]">
            <p className="font-mono font-bold text-[#292929] text-sm">{invoiceNumber}</p>
            <p className="text-[#292929]/75">
              Invoice Date: <strong className="text-[#292929]">{invoiceDate}</strong>
            </p>
            <p className="text-[#292929]/75 font-mono text-[10px]">
              Order Ref: {order?.order_number}
            </p>
          </div>
        </div>
      </div>

      {/* 2. Billing & Shipping Address Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-5">
        <div className="p-4 rounded-lg bg-[#F5EFE5] border border-[#E6DDD0]">
          <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#541B2B] block mb-1.5">
            Billing Address
          </span>
          <p className="font-bold text-xs text-[#292929]">{order?.customer_name}</p>
          <p className="text-[11px] text-[#292929]/85 mt-0.5">{billingAddress}</p>
          <p className="text-[11px] text-[#292929]/85">
            {[billingCity, billingState].filter(Boolean).join(', ')}
            {billingPincode ? ` - ${billingPincode}` : ''}
          </p>
          <p className="text-[10px] font-mono text-[#292929]/80 mt-1">
            Tel: {order?.customer_phone}
            {order?.customer_email ? ` • ${order.customer_email}` : ''}
          </p>
        </div>

        <div className="p-4 rounded-lg bg-white border border-[#E6DDD0]">
          <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#541B2B] block mb-1.5">
            Shipping Address
          </span>
          <p className="font-bold text-xs text-[#292929]">{order?.customer_name}</p>
          <p className="text-[11px] text-[#292929]/85 mt-0.5">{order?.shipping_address}</p>
          <p className="text-[11px] text-[#292929]/85">
            {[order?.shipping_city, order?.shipping_state].filter(Boolean).join(', ')}
            {order?.shipping_pincode ? ` - ${order.shipping_pincode}` : ''}
          </p>
          <p className="text-[10px] font-mono text-[#292929]/80 mt-1">
            Place of Supply: {customerState} {order?.tracking_number ? `• AWB: ${order.tracking_number}` : ''}
          </p>
        </div>
      </div>

      {/* 3. Accounting-Style Line Items Table */}
      <div className="overflow-x-auto border border-[#E6DDD0] rounded-lg overflow-hidden">
        <table className="w-full text-left border-collapse text-[11px]">
          <thead>
            <tr className="bg-[#541B2B] text-white text-[10px] uppercase tracking-wider">
              <th className="py-2.5 px-3 w-8">#</th>
              <th className="py-2.5 px-3">Product Description</th>
              <th className="py-2.5 px-2.5">HSN</th>
              <th className="py-2.5 px-2 text-center">Qty</th>
              <th className="py-2.5 px-2.5 text-right">Unit Price</th>
              <th className="py-2.5 px-2.5 text-right">Taxable Value</th>
              <th className="py-2.5 px-2.5 text-right">GST (Rate / Amt)</th>
              <th className="py-2.5 px-3 text-right">Amount (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6DDD0]">
            {items.map((it: any, idx: number) => (
              <tr key={idx} className={idx % 2 === 1 ? 'bg-[#F5EFE5]/45' : 'bg-white'}>
                <td className="py-2.5 px-3 font-mono text-[#292929]/60">{idx + 1}</td>
                <td className="py-2.5 px-3">
                  <span className="font-semibold text-[#292929] block">
                    {it.product_name} {it.variant_name ? `(${it.variant_name})` : ''}
                  </span>
                  <span className="text-[9px] font-mono text-[#292929]/60">
                    SKU: {it.sku || it.variant?.sku || 'N/A'}
                    {brand?.show_batch_on_invoice && it.batch_number ? ` • Batch: ${it.batch_number}` : ''}
                  </span>
                </td>
                <td className="py-2.5 px-2.5 font-mono text-[#292929]/80">{it.hsn}</td>
                <td className="py-2.5 px-2 text-center font-mono font-bold text-[#292929]">{it.qty}</td>
                <td className="py-2.5 px-2.5 text-right font-mono text-[#292929]/85">
                  ₹{it.unitTaxablePrice.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono text-[#292929]">
                  ₹{it.taxableValue.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono text-[#292929]/85">
                  <span className="block">{it.gstRate.toFixed(1)}%</span>
                  <span className="text-[9px] text-[#292929]/65">₹{it.gstAmount.toFixed(2)}</span>
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-[#292929]">
                  ₹{it.lineTotalIncl.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 4. Payment Details & Accounting Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 mt-5 items-start">
        {/* Left: Payment Details + Bank Wire + QR */}
        <div className="sm:col-span-7 space-y-3">
          <div className="p-3.5 rounded-lg border border-[#E6DDD0] bg-[#F5EFE5]/50 space-y-1 text-[11px]">
            <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#541B2B] block">
              Payment Details
            </span>
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[10px]">
              <span>
                Mode: <strong className="uppercase">{(order?.payment_method || 'UPI').replace('_', ' ')}</strong>
              </span>
              <span>
                Status: <strong className="uppercase">{order?.payment_status || 'PENDING'}</strong>
              </span>
              <span className="col-span-2 font-mono text-[#292929]/80">
                Ref / UTR: {order?.payment_reference_id || (order?.payment_method === 'cod' ? 'Payable on Delivery' : 'Verified Payment')}
              </span>
            </div>
            {brand?.bank_account_number && (
              <div className="pt-1.5 mt-1.5 border-t border-[#E6DDD0] text-[9px] font-mono text-[#292929]/75">
                Bank: {brand.bank_name} • A/C: {brand.bank_account_number} • IFSC: {brand.bank_ifsc}
                {brand.bank_upi_id ? ` • UPI: ${brand.bank_upi_id}` : ''}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="p-1.5 border border-[#E6DDD0] bg-white rounded">
              <DynamicQrCode value={verifyUrl} size={68} fgColor="#541B2B" bgColor="#FFFFFF" />
            </div>
            <div className="space-y-1">
              <DynamicBarcode value={invoiceNumber} height={24} barColor="#292929" showText={false} className="w-36" />
              <p className="text-[9px] font-mono text-[#292929]/70">
                Verify authenticity: /verify/invoice/{order?.id}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Tax & Grand Total Summary */}
        <div className="sm:col-span-5 border border-[#E6DDD0] rounded-lg overflow-hidden">
          <div className="p-3.5 space-y-1.5 text-[11px] bg-white">
            <div className="flex justify-between text-[#292929]/80">
              <span>Taxable Value</span>
              <span className="font-mono">₹{sumTaxableValue.toFixed(2)}</span>
            </div>

            {isIntraState ? (
              <>
                <div className="flex justify-between text-[#292929]/80">
                  <span>CGST ({(defaultGstRate / 2).toFixed(1)}%)</span>
                  <span className="font-mono">₹{cgstTotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[#292929]/80">
                  <span>SGST ({(defaultGstRate / 2).toFixed(1)}%)</span>
                  <span className="font-mono">₹{sgstTotal.toFixed(2)}</span>
                </div>
              </>
            ) : (
              <div className="flex justify-between text-[#292929]/80">
                <span>IGST ({defaultGstRate.toFixed(1)}%)</span>
                <span className="font-mono">₹{igstTotal.toFixed(2)}</span>
              </div>
            )}

            <div className="flex justify-between text-[#292929]/80">
              <span>Discount</span>
              <span className="font-mono">{discountAmount > 0 ? `-₹${discountAmount.toFixed(2)}` : '₹0.00'}</span>
            </div>

            <div className="flex justify-between text-[#292929]/80">
              <span>Shipping Charges</span>
              <span className="font-mono">{shippingCharge > 0 ? `₹${shippingCharge.toFixed(2)}` : 'Free (₹0.00)'}</span>
            </div>
          </div>

          <div className="px-3.5 py-3 bg-[#541B2B] text-white flex justify-between items-center">
            <span className="font-bold uppercase tracking-wider text-[11px]">Grand Total</span>
            <span className="font-mono font-bold text-base">₹{grandTotal.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* 5. Terms & Conditions + Authorized Signatory */}
      <div className="mt-6 pt-4 border-t border-[#E6DDD0] grid grid-cols-1 sm:grid-cols-12 gap-4 items-end text-[10px]">
        <div className="sm:col-span-8 space-y-1 text-[#292929]/75">
          <span className="text-[9px] font-bold uppercase tracking-wider text-[#541B2B] block">
            Terms &amp; Conditions
          </span>
          <p className="whitespace-pre-line leading-snug">
            {brand?.invoice_terms ||
              '1. Goods once sold will not be taken back unless damaged in transit.\n2. All disputes subject to Nashik jurisdiction only. 3. Store in a cool, dry place.'}
          </p>
          {brand?.invoice_footer_note && (
            <p className="italic text-[#541B2B] font-medium pt-1">{brand.invoice_footer_note}</p>
          )}
        </div>

        <div className="sm:col-span-4 text-center sm:text-right">
          <div className="pt-6">
            <span className="inline-block border-t border-[#292929]/40 pt-1 px-3 font-bold text-[#292929] text-[10px]">
              {brand?.authorized_signatory || `For ${legalName}`}
            </span>
            <span className="block text-[9px] text-[#292929]/60">
              {brand?.authorized_signatory_title || 'Authorized Signatory'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
