import { DynamicQrCode } from './BarcodeAndQr';
import { resolveBrandIdentity } from '@/lib/idFormatters';

export interface ReportSummaryCard {
  label: string;
  value: string;
  sublabel?: string;
}

export interface ReportPrintProps {
  reportNumber: string;
  reportTitle: string;
  reportSubtitle: string;
  periodLabel: string;
  startDate?: string;
  endDate?: string;
  brand: Record<string, any>;
  summaryCards: ReportSummaryCard[];
  headers: string[];
  rows: Array<Array<string | number>>;
  rightAlignCols?: number[];
  footerTotalsRow?: Array<string | number>;
}

export function ReportPrintDocument({
  reportNumber,
  reportTitle,
  reportSubtitle,
  periodLabel,
  startDate,
  endDate,
  brand,
  summaryCards,
  headers,
  rows,
  rightAlignCols = [],
  footerTotalsRow,
}: ReportPrintProps) {
  const { brandName, legalName, logoUrl: logoSrc, gstin, fssaiNumber: fssai } = resolveBrandIdentity(brand);
  const generatedAt = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const qrPayload = `OROVA-REPORT|${reportNumber}|${reportTitle}|${startDate || ''}..${endDate || ''}`;

  return (
    <div className="bg-white text-[#292929] w-full max-w-[794px] mx-auto p-8 border border-[#E6DDD0] font-sans text-xs">
      {/* Top Burgundy Accent Strip */}
      <div className="h-1.5 w-full bg-[#541B2B] mb-5" />

      {/* 1. Header: Logo, Brand Identity & Report Document ID */}
      <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pb-5 border-b border-[#E6DDD0]">
        <div className="flex items-start gap-3.5">
          <img src={logoSrc} alt={brandName} className="h-11 w-auto object-contain shrink-0" />
          <div className="space-y-0.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#541B2B] block">
              {legalName}
            </span>
            <h1 className="font-display text-2xl font-bold text-[#292929] leading-tight">
              {reportTitle}
            </h1>
            <p className="text-[11px] text-[#292929]/75">{reportSubtitle}</p>
            {(gstin || fssai) && (
              <p className="text-[9px] font-mono text-[#292929]/65 pt-0.5">
                {[gstin ? `GSTIN: ${gstin}` : '', fssai ? `FSSAI: ${fssai}` : ''].filter(Boolean).join(' • ')}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-start gap-3 shrink-0">
          <div className="text-right space-y-0.5">
            <span className="inline-block px-2.5 py-0.5 rounded bg-[#541B2B] text-white text-[9px] font-bold uppercase tracking-widest">
              Business Report
            </span>
            <p className="font-mono font-bold text-[#292929] text-[11px] pt-1">{reportNumber}</p>
            <p className="text-[10px] text-[#292929]/80">
              Period: <strong>{periodLabel}</strong>
            </p>
            {(startDate || endDate) && (
              <p className="font-mono text-[9px] text-[#292929]/65">
                {startDate} &rarr; {endDate}
              </p>
            )}
            <p className="text-[9px] text-[#292929]/60">Generated: {generatedAt}</p>
          </div>

          <div className="p-1 border border-[#E6DDD0] bg-white rounded">
            <DynamicQrCode value={qrPayload} size={56} fgColor="#541B2B" bgColor="#FFFFFF" />
          </div>
        </div>
      </div>

      {/* 2. Summary KPI Cards Strip (Warm Cream & Charcoal) */}
      {summaryCards.length > 0 && (
        <div
          className="grid gap-3 my-5"
          style={{ gridTemplateColumns: `repeat(${Math.min(4, summaryCards.length)}, minmax(0, 1fr))` }}
        >
          {summaryCards.map((card, idx) => (
            <div
              key={idx}
              className="p-3 rounded-lg bg-[#F5EFE5] border border-[#E6DDD0] print-avoid-break"
            >
              <span className="text-[9px] font-bold uppercase tracking-wider text-[#541B2B] block">
                {card.label}
              </span>
              <span className="text-base font-bold font-mono text-[#292929] block mt-0.5">
                {card.value}
              </span>
              {card.sublabel && (
                <span className="text-[9px] text-[#292929]/70 block mt-0.5">{card.sublabel}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 3. Report Data Table */}
      <div className="border border-[#E6DDD0] rounded-lg overflow-hidden">
        <table className="w-full text-left border-collapse text-[10px]">
          <thead>
            <tr className="bg-[#541B2B] text-white uppercase tracking-wider text-[9px]">
              {headers.map((h, i) => (
                <th
                  key={i}
                  className={`py-2 px-2.5 font-bold ${rightAlignCols.includes(i) ? 'text-right' : 'text-left'}`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6DDD0]">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={headers.length} className="py-8 text-center text-[#292929]/60">
                  No records available for the selected date range.
                </td>
              </tr>
            ) : (
              rows.map((row, rIdx) => (
                <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-[#F5EFE5]/40' : 'bg-white'}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`py-2 px-2.5 text-[#292929] ${
                        rightAlignCols.includes(cIdx) ? 'text-right font-mono' : 'text-left'
                      } ${cIdx === 0 ? 'font-semibold' : ''}`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          {footerTotalsRow && footerTotalsRow.length > 0 && (
            <tfoot>
              <tr className="bg-[#F5EFE5] border-t-2 border-[#541B2B] font-bold text-[#541B2B]">
                {footerTotalsRow.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className={`py-2.5 px-2.5 ${rightAlignCols.includes(cIdx) ? 'text-right font-mono' : 'text-left'}`}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* 4. Report Footer */}
      <div className="mt-5 pt-3 border-t border-[#E6DDD0] flex items-center justify-between text-[9px] text-[#292929]/65 font-mono">
        <span>{legalName} • Confidential Operations Statement</span>
        <span>
          {rows.length} Records • Doc ID: {reportNumber}
        </span>
      </div>
    </div>
  );
}
