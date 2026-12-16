import { DynamicBarcode, DynamicQrCode } from './BarcodeAndQr';
import { resolveBrandIdentity } from '@/lib/idFormatters';
import {
  formatDateDisplay,
  formatDateTimeDisplay,
  formatDurationSummary,
  normalizeBatchItems,
} from '@/lib/batchHelpers';

interface BatchReportDocumentProps {
  batch: any;
  brand: Record<string, any>;
}

export function BatchReportDocument({ batch, brand }: BatchReportDocumentProps) {
  const {
    brandName,
    legalName,
    logoUrl,
    fullAddress,
    supportEmail,
    supportPhone,
    whatsappNumber,
    gstin,
    fssaiNumber,
    panNumber,
  } = resolveBrandIdentity(brand);

  const items = normalizeBatchItems(batch);
  const totalRawKg = parseFloat(batch?.raw_input_weight_kg || '0') || items.reduce((s, it) => s + it.raw_input_weight_kg, 0);
  const totalYieldKg = parseFloat(batch?.dehydrated_yield_kg || '0') || items.reduce((s, it) => s + it.dehydrated_yield_kg, 0);
  const totalRawCost = parseFloat(batch?.raw_material_cost || '0') || items.reduce((s, it) => s + it.raw_material_cost, 0);
  const totalOverheads = parseFloat(batch?.other_overheads_cost || '0') || 0;
  const totalBatchCost = totalRawCost + totalOverheads;
  const avgCostPerDriedKg = totalYieldKg > 0 ? totalBatchCost / totalYieldKg : parseFloat(batch?.cost_per_dried_kg || '0') || 0;

  const totalPouches = (batch?.packaging_items || []).reduce(
    (sum: number, p: any) => sum + (Number(p.quantity_pouches_packed) || 0),
    0
  );
  const totalPackagedGrams = (batch?.packaging_items || []).reduce(
    (sum: number, p: any) => sum + (parseFloat(p.total_grams_allocated || '0') || 0),
    0
  );

  const durationText = formatDurationSummary(batch?.drying_duration_minutes, batch?.started_at, batch?.completed_at);
  const generatedAt = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const qrPayload = [
    `OROVA-BATCH`,
    batch?.batch_code || '',
    `STARTED:${batch?.started_at || ''}`,
    `COMPLETED:${batch?.completed_at || ''}`,
    fssaiNumber ? `FSSAI:${fssaiNumber}` : '',
  ]
    .filter(Boolean)
    .join('|');

  const contactLine = [
    supportPhone ? `Tel: ${supportPhone}` : '',
    whatsappNumber ? `WA: ${whatsappNumber}` : '',
    supportEmail || '',
  ]
    .filter(Boolean)
    .join(' • ');

  const statutoryLine = [
    fssaiNumber ? `FSSAI: ${fssaiNumber}` : '',
    gstin ? `GSTIN: ${gstin}` : '',
    panNumber ? `PAN: ${panNumber}` : '',
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <div className="bg-white text-[#292929] w-full max-w-[794px] mx-auto p-8 border border-[#E6DDD0] font-sans text-xs">
      {/* Top Burgundy Accent Strip */}
      <div className="h-1.5 w-full bg-[#541B2B] mb-5" />

      {/* 1. Header: Brand Identity from Settings & Batch Document Meta */}
      <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pb-5 border-b border-[#E6DDD0]">
        <div className="flex items-start gap-3.5">
          <img src={logoUrl} alt={brandName} className="h-12 w-auto max-w-[110px] object-contain shrink-0" />
          <div className="space-y-0.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#541B2B] block">
              {legalName}
            </span>
            <h1 className="font-display text-2xl font-bold text-[#292929] leading-tight">
              Dehydration Batch Production Report
            </h1>
            {fullAddress && <p className="text-[10px] text-[#292929]/75 max-w-md">{fullAddress}</p>}
            {contactLine && <p className="text-[9px] text-[#292929]/70">{contactLine}</p>}
            {statutoryLine && (
              <p className="text-[9px] font-mono text-[#541B2B] font-semibold pt-0.5">{statutoryLine}</p>
            )}
          </div>
        </div>

        <div className="flex items-start gap-3 shrink-0">
          <div className="text-right space-y-0.5">
            <span className="inline-block px-2.5 py-0.5 rounded bg-[#541B2B] text-white text-[9px] font-bold uppercase tracking-widest">
              {batch?.status === 'completed'
                ? 'Completed Batch'
                : batch?.status === 'in_progress'
                ? 'Active Run'
                : 'Cancelled Batch'}
            </span>
            <p className="font-mono font-bold text-[#292929] text-xs pt-1">{batch?.batch_code}</p>
            <p className="text-[10px] text-[#292929]/80">
              Unit: <strong className="font-mono">{batch?.dehydrator_machine_id || 'DEHYDRATOR-01'}</strong>
            </p>
            <p className="text-[9px] text-[#292929]/65">
              Operator: <strong>{batch?.operator?.name || 'Admin'}</strong>
            </p>
            <p className="text-[9px] text-[#292929]/55">Printed: {generatedAt}</p>
          </div>

          <div className="p-1 border border-[#E6DDD0] bg-white rounded">
            <DynamicQrCode value={qrPayload} size={58} fgColor="#541B2B" bgColor="#FFFFFF" />
          </div>
        </div>
      </div>

      {/* 2. Batch Timeline & Schedule Details */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 my-4 p-3.5 rounded-lg bg-[#F5EFE5]/80 border border-[#E6DDD0] print-avoid-break">
        <div>
          <span className="text-[9px] font-bold uppercase tracking-wider text-[#541B2B] block">Started At</span>
          <span className="font-mono text-[10px] font-semibold text-[#292929] block mt-0.5">
            {formatDateTimeDisplay(batch?.started_at || batch?.created_at)}
          </span>
        </div>
        <div>
          <span className="text-[9px] font-bold uppercase tracking-wider text-[#541B2B] block">Completed At</span>
          <span className="font-mono text-[10px] font-semibold text-[#292929] block mt-0.5">
            {batch?.completed_at ? formatDateTimeDisplay(batch.completed_at) : 'In Progress'}
          </span>
        </div>
        <div>
          <span className="text-[9px] font-bold uppercase tracking-wider text-[#541B2B] block">Total Run Time</span>
          <span className="font-mono text-[11px] font-bold text-[#292929] block mt-0.5">{durationText}</span>
        </div>
        <div>
          <span className="text-[9px] font-bold uppercase tracking-wider text-[#541B2B] block">MFD Date</span>
          <span className="font-mono text-[10px] font-semibold text-[#292929] block mt-0.5">
            {formatDateDisplay(batch?.mfd_date)}
          </span>
        </div>
        <div>
          <span className="text-[9px] font-bold uppercase tracking-wider text-[#541B2B] block">Best Before / Expiry</span>
          <span className="font-mono text-[10px] font-semibold text-[#292929] block mt-0.5">
            {formatDateDisplay(batch?.expiry_date)}
          </span>
        </div>
      </div>

      {/* 3. Batch KPI Cards Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <div className="p-3 rounded-lg bg-[#F5EFE5] border border-[#E6DDD0] print-avoid-break">
          <span className="text-[9px] font-bold uppercase tracking-wider text-[#541B2B] block">Total Fresh Input</span>
          <span className="text-base font-bold font-mono text-[#292929] block mt-0.5">
            {totalRawKg.toFixed(2)} kg
          </span>
          <span className="text-[9px] text-[#292929]/70 block">
            {items.length} separate product {items.length === 1 ? 'stream' : 'streams'}
          </span>
        </div>
        <div className="p-3 rounded-lg bg-[#F5EFE5] border border-[#E6DDD0] print-avoid-break">
          <span className="text-[9px] font-bold uppercase tracking-wider text-[#541B2B] block">Total Dried Yield</span>
          <span className="text-base font-bold font-mono text-[#292929] block mt-0.5">
            {batch?.status === 'completed' ? `${totalYieldKg.toFixed(2)} kg` : 'Pending'}
          </span>
          <span className="text-[9px] text-[#292929]/70 block">
            {batch?.status === 'completed'
              ? `Yield: ${batch?.yield_percentage}% • Shrinkage: ${batch?.shrinkage_percentage}%`
              : 'Drying active'}
          </span>
        </div>
        <div className="p-3 rounded-lg bg-[#F5EFE5] border border-[#E6DDD0] print-avoid-break">
          <span className="text-[9px] font-bold uppercase tracking-wider text-[#541B2B] block">Production Cost</span>
          <span className="text-base font-bold font-mono text-[#292929] block mt-0.5">
            ₹{totalBatchCost.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[9px] text-[#292929]/70 block">
            Raw ₹{totalRawCost.toFixed(2)} + OH ₹{totalOverheads.toFixed(2)}
          </span>
        </div>
        <div className="p-3 rounded-lg bg-[#F5EFE5] border border-[#E6DDD0] print-avoid-break">
          <span className="text-[9px] font-bold uppercase tracking-wider text-[#541B2B] block">Pouches &amp; Dried Rate</span>
          <span className="text-base font-bold font-mono text-[#292929] block mt-0.5">
            {totalPouches} pouches
          </span>
          <span className="text-[9px] text-[#292929]/70 block">
            {batch?.status === 'completed' ? `Avg ₹${avgCostPerDriedKg.toFixed(2)}/kg dried` : 'Pending pack'}
          </span>
        </div>
      </div>

      {/* 4. Per-Material / Product Streams & Quality Table (Unmixed) */}
      <div className="mb-5">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-[10px] font-bold uppercase tracking-widest text-[#541B2B]">
            1. Raw Material Inputs, Dehydrated Yields &amp; Quality Inspection (Unmixed Streams)
          </h2>
          <span className="text-[9px] font-mono text-[#292929]/60">{items.length} product line(s)</span>
        </div>

        <table className="w-full border-collapse border border-[#E6DDD0]">
          <thead>
            <tr className="bg-[#541B2B] text-white text-[9px] uppercase tracking-wider">
              <th className="py-2 px-2.5 text-left">#</th>
              <th className="py-2 px-2.5 text-left">Raw Material</th>
              <th className="py-2 px-2.5 text-left">Finished Product</th>
              <th className="py-2 px-2.5 text-right">Input (kg)</th>
              <th className="py-2 px-2.5 text-right">Yield (kg)</th>
              <th className="py-2 px-2.5 text-right">Shrink %</th>
              <th className="py-2 px-2.5 text-left">Quality &amp; Inspection Notes</th>
              <th className="py-2 px-2.5 text-right">Cost / kg</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6DDD0]">
            {items.map((item, idx) => (
              <tr key={item.id || idx} className={idx % 2 === 1 ? 'bg-[#F5EFE5]/45' : 'bg-white'}>
                <td className="py-2 px-2.5 font-mono text-[10px] text-[#292929]/70">{idx + 1}</td>
                <td className="py-2 px-2.5 text-[10px] font-semibold text-[#292929]">
                  {item.raw_material?.name || 'Raw Produce'}
                  {item.batch_code && (
                    <span className="block text-[9px] font-mono font-bold text-[#541B2B]">
                      {item.batch_code}
                    </span>
                  )}
                  <span className="block text-[9px] font-normal text-[#292929]/60">
                    Raw Cost: ₹{item.raw_material_cost.toFixed(2)}
                  </span>
                </td>
                <td className="py-2 px-2.5 text-[10px] font-semibold text-[#292929]">
                  {item.product?.name || 'Finished Product'}
                  {item.product?.product_code && (
                    <span className="block text-[9px] font-mono font-normal text-[#292929]/60">
                      {item.product.product_code}
                    </span>
                  )}
                </td>
                <td className="py-2 px-2.5 text-right font-mono text-[10px]">
                  {item.raw_input_weight_kg.toFixed(2)}
                </td>
                <td className="py-2 px-2.5 text-right font-mono font-bold text-[10px] text-[#541B2B]">
                  {batch?.status === 'completed' ? item.dehydrated_yield_kg.toFixed(2) : '—'}
                </td>
                <td className="py-2 px-2.5 text-right font-mono text-[10px]">
                  {batch?.status === 'completed' ? `${item.shrinkage_percentage.toFixed(2)}%` : '—'}
                </td>
                <td className="py-2 px-2.5 text-[10px]">
                  {item.quality_grade ? (
                    <span className="inline-block px-1.5 py-0.5 rounded bg-[#F5EFE5] border border-[#E6DDD0] font-semibold text-[#541B2B] text-[9px] mr-1">
                      {item.quality_grade}
                    </span>
                  ) : (
                    <span className="text-[#292929]/45 italic text-[9px]">Not graded</span>
                  )}
                  {item.quality_notes && (
                    <span className="block text-[9px] text-[#292929]/75 mt-0.5">{item.quality_notes}</span>
                  )}
                </td>
                <td className="py-2 px-2.5 text-right font-mono text-[10px]">
                  {batch?.status === 'completed' ? `₹${item.cost_per_dried_kg.toFixed(2)}` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-[#F5EFE5] border-t-2 border-[#541B2B] font-bold text-[#292929] text-[10px]">
              <td colSpan={3} className="py-2 px-2.5">
                BATCH TOTALS
              </td>
              <td className="py-2 px-2.5 text-right font-mono">{totalRawKg.toFixed(2)} kg</td>
              <td className="py-2 px-2.5 text-right font-mono text-[#541B2B]">
                {batch?.status === 'completed' ? `${totalYieldKg.toFixed(2)} kg` : '—'}
              </td>
              <td className="py-2 px-2.5 text-right font-mono">
                {batch?.status === 'completed' ? `${batch?.shrinkage_percentage}%` : '—'}
              </td>
              <td className="py-2 px-2.5 text-[9px] font-normal">
                Total Batch Cost: <strong>₹{totalBatchCost.toFixed(2)}</strong>
              </td>
              <td className="py-2 px-2.5 text-right font-mono">
                {batch?.status === 'completed' ? `₹${avgCostPerDriedKg.toFixed(2)}` : '—'}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* 5. Finished Pouch Packaging Matrix */}
      <div className="mb-5">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-[10px] font-bold uppercase tracking-widest text-[#541B2B]">
            2. Finished Pouch Packaging Allocation (Separate Product SKUs)
          </h2>
          <span className="text-[9px] font-mono text-[#292929]/60">
            {totalPouches} pouches ({(totalPackagedGrams / 1000).toFixed(2)} kg net)
          </span>
        </div>

        {(batch?.packaging_items || []).length > 0 ? (
          <table className="w-full border-collapse border border-[#E6DDD0]">
            <thead>
              <tr className="bg-[#F5EFE5] text-[#541B2B] border-b border-[#E6DDD0] text-[9px] uppercase tracking-wider">
                <th className="py-2 px-2.5 text-left">Finished Product</th>
                <th className="py-2 px-2.5 text-left">Variant &amp; SKU</th>
                <th className="py-2 px-2.5 text-right">Pouch Size</th>
                <th className="py-2 px-2.5 text-right">Pouches Packed</th>
                <th className="py-2 px-2.5 text-right">Net Weight</th>
                <th className="py-2 px-2.5 text-right">Unit Cost / Pouch</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6DDD0]">
              {batch.packaging_items.map((pi: any, idx: number) => {
                const matchedItem = items.find(
                  (it) =>
                    (pi.production_batch_item_id && it.id === Number(pi.production_batch_item_id)) ||
                    Number(pi.product_variant?.product_id) === it.product_id
                );
                const prodName =
                  pi.product_variant?.product?.name || matchedItem?.product?.name || batch?.product?.name || 'Product';
                return (
                  <tr key={pi.id || idx} className="bg-white">
                    <td className="py-1.5 px-2.5 text-[10px] font-semibold text-[#292929]">{prodName}</td>
                    <td className="py-1.5 px-2.5 text-[10px] text-[#292929]">
                      {pi.product_variant?.name || `${pi.pouch_size_grams}g Pouch`}
                      <span className="block text-[9px] font-mono text-[#292929]/60">
                        {pi.product_variant?.sku || 'SKU'}
                      </span>
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono text-[10px]">{pi.pouch_size_grams} g</td>
                    <td className="py-1.5 px-2.5 text-right font-mono font-bold text-[10px]">
                      {pi.quantity_pouches_packed}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono text-[10px]">
                      {parseFloat(pi.total_grams_allocated || '0').toLocaleString()} g
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono text-[10px] text-[#541B2B] font-semibold">
                      ₹{parseFloat(pi.unit_cost_allocated || '0').toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="p-4 border border-dashed border-[#E6DDD0] rounded text-center text-[10px] text-[#292929]/60">
            No retail pouches recorded yet for this batch.
          </div>
        )}
      </div>

      {/* 6. Processing Notes, Barcode & QA Sign-off */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#E6DDD0] print-avoid-break">
        <div className="sm:col-span-2 space-y-2">
          <div className="p-3 rounded bg-[#F5EFE5]/60 border border-[#E6DDD0]">
            <span className="text-[9px] font-bold uppercase tracking-wider text-[#541B2B] block mb-1">
              Processing Parameters &amp; Operator Notes
            </span>
            <p className="text-[10px] text-[#292929]/85 whitespace-pre-line">
              {batch?.processing_notes || 'Standard dehydration & moisture control run logged.'}
            </p>
          </div>
          {brand?.invoice_terms && (
            <p className="text-[9px] text-[#292929]/60 leading-relaxed">{brand.invoice_terms}</p>
          )}
        </div>

        <div className="flex flex-col justify-between items-end text-right">
          <div className="w-full flex justify-end">
            <DynamicBarcode value={batch?.batch_code || 'OROVA-BATCH'} height={30} showText={true} />
          </div>
          <div className="pt-4 w-full border-t border-[#E6DDD0] mt-3">
            <span className="text-[9px] font-bold uppercase tracking-wider text-[#541B2B] block">
              For {legalName}
            </span>
            <span className="text-[9px] text-[#292929]/60 block mt-0.5">
              Production &amp; Quality Assurance Signatory
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
