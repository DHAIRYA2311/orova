import { DynamicBarcode, DynamicQrCode } from './BarcodeAndQr';
import { resolveOrderShipmentNumber, resolveBrandIdentity } from '@/lib/idFormatters';

export interface ShippingSlipProps {
  order: any;
  brand: Record<string, any>;
  format?: 'thermal' | 'a4';
}

export function ShippingSlipDocument({ order, brand, format = 'thermal' }: ShippingSlipProps) {
  const {
    brandName,
    legalName,
    logoUrl: logoSrc,
    fullAddress: warehouseAddress,
    supportPhone,
    supportEmail,
    fssaiNumber,
  } = resolveBrandIdentity(brand);

  const isCod = (order?.payment_method || '').toLowerCase() === 'cod';
  const paymentModeLabel = isCod ? 'COD (CASH ON DELIVERY)' : 'PREPAID';
  const shipmentAwb = resolveOrderShipmentNumber(order, brand);
  const courierPartner = order?.courier_partner || 'Standard Dispatch';
  const orderDate = order?.created_at
    ? new Date(order.created_at).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-IN');

  const verifyUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/verify/invoice/${order?.id}`
      : `https://orova.co/verify/invoice/${order?.id}`;

  const totalUnits = (order?.items || []).reduce((acc: number, it: any) => acc + (Number(it.quantity) || 0), 0);
  const totalWeightGrams = (order?.items || []).reduce(
    (acc: number, it: any) => acc + (Number(it.weight_grams || it.variant?.weight_grams || 100) * (Number(it.quantity) || 1)),
    0
  );

  const isThermal = format === 'thermal';

  return (
    <div
      className={`bg-white text-black border border-black mx-auto font-sans ${
        isThermal ? 'w-full max-w-[360px] p-4 text-[11px]' : 'w-full max-w-[780px] p-8 text-xs'
      }`}
    >
      {/* 1. Header: OROVA Logo, Brand Details & Payment Mode Stamp */}
      <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-black">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={logoSrc}
            alt={brandName}
            className={`${isThermal ? 'h-8' : 'h-10'} w-auto object-contain grayscale contrast-125`}
          />
          <div className="min-w-0 leading-tight">
            <h2 className="font-bold tracking-wide uppercase text-black text-sm">{brandName}</h2>
            <p className="text-[10px] text-neutral-700 truncate">{legalName}</p>
            {(brand?.support_phone || brand?.support_email) && (
              <p className="text-[9px] text-neutral-600 font-mono truncate">
                {[brand?.support_phone, brand?.support_email].filter(Boolean).join(' • ')}
              </p>
            )}
          </div>
        </div>

        <div className="text-right shrink-0">
          <span className="inline-block border-2 border-black px-2 py-0.5 text-[10px] font-black tracking-wider uppercase text-black">
            {isCod ? 'COD' : 'PREPAID'}
          </span>
          {isCod && (
            <span className="block font-mono font-bold text-[11px] mt-1">
              Collect ₹{Number(order?.total_amount || 0).toFixed(2)}
            </span>
          )}
        </div>
      </div>

      {/* 2. Order & Shipment Metadata */}
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 py-2.5 border-b border-black text-[10px]">
        <div>
          <span className="text-[9px] uppercase tracking-wider text-neutral-600 block">Order ID</span>
          <span className="font-mono font-bold text-black">{order?.order_number}</span>
        </div>
        <div className="text-right">
          <span className="text-[9px] uppercase tracking-wider text-neutral-600 block">Order Date</span>
          <span className="font-mono font-semibold text-black">{orderDate}</span>
        </div>
        <div>
          <span className="text-[9px] uppercase tracking-wider text-neutral-600 block">Shipment ID / AWB</span>
          <span className="font-mono font-bold text-black">{shipmentAwb}</span>
        </div>
        <div className="text-right">
          <span className="text-[9px] uppercase tracking-wider text-neutral-600 block">Courier Partner</span>
          <span className="font-bold text-black uppercase">{courierPartner}</span>
        </div>
        <div>
          <span className="text-[9px] uppercase tracking-wider text-neutral-600 block">Payment Mode</span>
          <span className="font-semibold text-black">{paymentModeLabel}</span>
        </div>
        <div className="text-right">
          <span className="text-[9px] uppercase tracking-wider text-neutral-600 block">Parcel Wt / Units</span>
          <span className="font-mono font-semibold text-black">
            {(totalWeightGrams / 1000).toFixed(2)} kg ({totalUnits} pcs)
          </span>
        </div>
      </div>

      {/* 3. Dynamic AWB Barcode */}
      <div className="py-2.5 border-b border-black text-center">
        <DynamicBarcode value={shipmentAwb} height={isThermal ? 34 : 44} barColor="#000000" />
      </div>

      {/* 4. Deliver To (Customer) + QR Code */}
      <div className={`py-3 border-b border-black grid ${isThermal ? 'grid-cols-[1fr_auto]' : 'grid-cols-3'} gap-3 items-start`}>
        <div className={`${isThermal ? '' : 'col-span-2'} space-y-1`}>
          <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-neutral-600 block">
            Deliver To (Ship To)
          </span>
          <p className={`${isThermal ? 'text-xs' : 'text-sm'} font-bold text-black`}>
            {order?.customer_name}
          </p>
          <p className="text-[11px] leading-snug text-neutral-900">
            {order?.shipping_address}
          </p>
          <p className="text-[11px] font-semibold text-black">
            {[order?.shipping_city, order?.shipping_state].filter(Boolean).join(', ')}
            {order?.shipping_pincode ? ` - ${order.shipping_pincode}` : ''}
          </p>
          <p className="text-[11px] font-mono font-bold text-black pt-0.5">
            Contact: {order?.customer_phone}
          </p>
        </div>

        <div className="flex flex-col items-center justify-center border border-black p-1.5">
          <DynamicQrCode value={verifyUrl} size={isThermal ? 64 : 78} fgColor="#000000" bgColor="#FFFFFF" />
          <span className="text-[8px] font-mono uppercase tracking-wider text-neutral-700 mt-1">
            Scan Order
          </span>
        </div>
      </div>

      {/* 5. Items Table (Product Name, SKU, Qty) */}
      <div className="py-2.5 border-b border-black">
        <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-neutral-600 block mb-1.5">
          Packed Items Checklist
        </span>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-y border-black text-[9px] uppercase tracking-wider font-bold">
              <th className="py-1.5 pr-2">Product</th>
              <th className="py-1.5 px-2">SKU</th>
              <th className="py-1.5 pl-2 text-right">Qty</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-300 text-[10px]">
            {(order?.items || []).map((item: any, idx: number) => (
              <tr key={idx}>
                <td className="py-1.5 pr-2 align-top">
                  <span className="font-semibold text-black block">{item.product_name}</span>
                  {item.variant_name && (
                    <span className="text-[9px] text-neutral-600">{item.variant_name}</span>
                  )}
                </td>
                <td className="py-1.5 px-2 font-mono text-[9px] text-neutral-800 align-top">
                  {item.sku || item.variant?.sku || 'N/A'}
                </td>
                <td className="py-1.5 pl-2 text-right font-mono font-bold text-black align-top">
                  {item.quantity}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 6. Return / Seller Warehouse Address Footer */}
      <div className="pt-2.5 text-[9px] text-neutral-800 space-y-1">
        <div>
          <span className="font-bold uppercase tracking-wider text-black">If Undelivered, Return To (Seller / Warehouse):</span>
          <p className="mt-0.5 leading-snug">
            <strong>{legalName}</strong> &mdash; {warehouseAddress}
            {brand?.support_phone ? ` • Tel: ${brand.support_phone}` : ''}
          </p>
        </div>
        <div className="pt-1.5 border-t border-dotted border-neutral-400 flex items-center justify-between text-[8px] font-mono text-neutral-600">
          <span>{fssaiNumber ? `FSSAI: ${fssaiNumber}` : legalName}</span>
          <span>Keep Dry • Fragile Food Parcel</span>
        </div>
      </div>
    </div>
  );
}
