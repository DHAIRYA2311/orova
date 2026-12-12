import { useState, useMemo, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { toast } from 'sonner';
import {
  X,
  UploadCloud,
  Download,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { CustomSelect } from '@/components/CustomSelect';

interface FlipkartCsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  allVariants: any[];
}

interface ParsedCsvRow {
  rowNum: number;
  external_order_id: string;
  external_order_item_id: string;
  sku: string;
  product_variant_id: number | '';
  quantity: number;
  unit_price: number;
  shipping_charge: number;
  marketplace_fee: number;
  payment_method: 'marketplace_prepaid' | 'cod';
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
  shipping_city: string;
  shipping_state: string;
  shipping_pincode: string;
  courier_partner: string;
  tracking_number: string;
  order_date: string;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findCol(headers: string[], candidates: string[]): number {
  const norm = headers.map(normalizeHeader);
  for (const cand of candidates) {
    const idx = norm.findIndex((h) => h === cand || h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

export function FlipkartCsvImportModal({
  isOpen,
  onClose,
  allVariants,
}: FlipkartCsvImportModalProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [rawText, setRawText] = useState('');
  const [rows, setRows] = useState<ParsedCsvRow[]>([]);
  const [autoConfirm, setAutoConfirm] = useState(true);
  const [importResult, setImportResult] = useState<any | null>(null);

  const parseCsvText = (text: string) => {
    setRawText(text);
    setImportResult(null);

    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      setRows([]);
      return;
    }

    const firstLine = lines[0];
    const delimiter = firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ',';
    const headers = splitDelimitedLine(firstLine, delimiter);

    const idxOrderId = findCol(headers, ['flipkartorderid', 'externalorderid', 'orderid', 'odid']);
    const idxItemId = findCol(headers, ['orderitemid', 'externalorderitemid', 'itemid']);
    const idxSku = findCol(headers, ['sellersku', 'sku', 'skucode', 'fsn', 'productsku']);
    const idxProduct = findCol(headers, ['productname', 'product', 'title', 'itemname']);
    const idxQty = findCol(headers, ['quantity', 'qty', 'units']);
    const idxPrice = findCol(headers, ['unitprice', 'sellingprice', 'itemprice', 'price', 'amount', 'total']);
    const idxShipping = findCol(headers, ['shippingcharge', 'shippingfee', 'shipping', 'deliverycharge']);
    const idxFee = findCol(headers, ['marketplacefee', 'commissionfee', 'commission', 'flipkartfee', 'fee']);
    const idxPayment = findCol(headers, ['paymenttype', 'paymentmode', 'paymentmethod', 'payment']);
    const idxBuyer = findCol(headers, ['customername', 'buyername', 'recipientname', 'name']);
    const idxPhone = findCol(headers, ['customerphone', 'buyerphone', 'phone', 'mobile']);
    const idxAddr = findCol(headers, ['shippingaddress', 'address', 'deliveryaddress']);
    const idxCity = findCol(headers, ['city', 'shippingcity']);
    const idxState = findCol(headers, ['state', 'shippingstate']);
    const idxPin = findCol(headers, ['pincode', 'pin', 'zipcode']);
    const idxCourier = findCol(headers, ['courierpartner', 'courier', 'logistics']);
    const idxAwb = findCol(headers, ['trackingnumber', 'trackingid', 'awb', 'tracking']);
    const idxDate = findCol(headers, ['orderdate', 'createdat', 'date']);

    const parsed: ParsedCsvRow[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = splitDelimitedLine(lines[i], delimiter);
      const val = (idx: number) => (idx >= 0 && idx < cols.length ? cols[idx].trim() : '');

      const extOrderId = val(idxOrderId) || `FK-ROW-${i}`;
      const rawSku = val(idxSku);
      const rawTitle = val(idxProduct);

      // Match OROVA variant automatically by SKU, then fallback by product title keyword
      let matchedVariant = allVariants.find(
        (v) => rawSku && String(v.sku || '').toLowerCase() === rawSku.toLowerCase()
      );
      if (!matchedVariant && rawTitle) {
        const tLower = rawTitle.toLowerCase();
        matchedVariant = allVariants.find((v) =>
          tLower.includes(String(v.product_name || '').toLowerCase())
        );
      }

      const qty = Math.max(1, parseInt(val(idxQty) || '1', 10) || 1);
      const parsedPrice = parseFloat(val(idxPrice).replace(/[^\d.]/g, '') || '0');
      const unitPrice =
        !Number.isNaN(parsedPrice) && parsedPrice > 0
          ? parsedPrice
          : Number(matchedVariant?.selling_price || 0);
      const shipping = Math.max(0, parseFloat(val(idxShipping).replace(/[^\d.]/g, '') || '0') || 0);
      const fee = Math.max(0, parseFloat(val(idxFee).replace(/[^\d.]/g, '') || '0') || 0);

      const payRaw = val(idxPayment).toLowerCase();
      const paymentMethod: 'marketplace_prepaid' | 'cod' = payRaw.includes('cod')
        ? 'cod'
        : 'marketplace_prepaid';

      parsed.push({
        rowNum: i,
        external_order_id: extOrderId,
        external_order_item_id: val(idxItemId),
        sku: rawSku,
        product_variant_id: matchedVariant ? matchedVariant.id : '',
        quantity: qty,
        unit_price: unitPrice,
        shipping_charge: shipping,
        marketplace_fee: fee,
        payment_method: paymentMethod,
        customer_name: val(idxBuyer) || 'Flipkart Buyer',
        customer_phone: val(idxPhone) || 'Flipkart Masked',
        shipping_address: val(idxAddr) || 'Flipkart Fulfillment Address',
        shipping_city: val(idxCity) || 'India',
        shipping_state: val(idxState) || 'India',
        shipping_pincode: val(idxPin) || '000000',
        courier_partner: val(idxCourier) || 'Ekart Logistics',
        tracking_number: val(idxAwb),
        order_date: val(idxDate),
      });
    }

    setRows(parsed);
  };

  const handleFileUpload = (file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      parseCsvText(content);
    };
    reader.readAsText(file);
  };

  const handleDownloadSample = () => {
    const sampleVar = allVariants[0];
    const sampleSku = sampleVar?.sku || 'ORO-BT-100G-DEMO';
    const samplePrice = sampleVar?.selling_price || '249';
    const csv = [
      'Order Id,Order Item Id,SKU,Quantity,Unit Price,Shipping Charge,Marketplace Fee,Payment Type,Customer Name,Phone,Address,City,State,Pincode,Courier,Tracking ID,Order Date',
      `OD432198765432100001,2345678901,${sampleSku},2,${samplePrice},0,42.50,PREPAID,Rohan Deshmukh,9876543210,Flat 302 Sai Residency,Pune,Maharashtra,411004,Ekart Logistics,FMPC123456789,${new Date().toISOString().split('T')[0]}`,
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'flipkart_orders_sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const summary = useMemo(() => {
    const readyRows = rows.filter((r) => r.external_order_id && r.product_variant_id !== '');
    const unmapped = rows.filter((r) => r.product_variant_id === '').length;
    const uniqueOrders = new Set(readyRows.map((r) => r.external_order_id)).size;
    const gross = readyRows.reduce((s, r) => s + r.unit_price * r.quantity + r.shipping_charge, 0);
    const fees = readyRows.reduce((s, r) => s + r.marketplace_fee, 0);
    return {
      readyCount: readyRows.length,
      uniqueOrders,
      unmapped,
      gross,
      fees,
      net: Math.max(0, gross - fees),
    };
  }, [rows]);

  const importMutation = useMutation({
    mutationFn: async () => {
      const payloadRows = rows
        .filter((r) => r.external_order_id && r.product_variant_id !== '')
        .map((r) => ({
          ...r,
          product_variant_id: Number(r.product_variant_id),
        }));

      const res = await axios.post('/api/admin/orders/import-flipkart', {
        rows: payloadRows,
        auto_confirm: autoConfirm,
      });
      return res.data;
    },
    onSuccess: (res: any) => {
      toast.success(res.message || 'Flipkart orders imported!');
      setImportResult(res);
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-overview'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to import Flipkart CSV rows.');
    },
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between shrink-0 bg-blue-50/40">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900">Import Flipkart Orders CSV</h3>
              <p className="text-xs text-gray-500">
                Upload your Flipkart Seller Hub CSV export or paste rows directly — duplicates by <code className="font-mono">OD#</code> are automatically skipped.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSample}
              className="px-3 py-1.5 rounded-xl border border-blue-200 bg-white hover:bg-blue-50 text-xs font-semibold text-blue-700 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Sample CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {/* Upload / Paste Area */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-blue-200 hover:border-blue-400 bg-blue-50/30 rounded-2xl p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.txt"
                className="hidden"
                onChange={(e) => handleFileUpload(e.target.files?.[0])}
              />
              <UploadCloud className="w-8 h-8 text-blue-600 mb-2" />
              <span className="font-bold text-gray-900">Click to Upload Flipkart CSV</span>
              <span className="text-[11px] text-gray-500 mt-0.5">Supports CSV or tab-separated export</span>
            </div>

            <div className="lg:col-span-2 space-y-1.5">
              <label className="font-bold text-gray-700 block">Or Paste CSV / Tab-Separated Rows Directly</label>
              <textarea
                rows={4}
                value={rawText}
                onChange={(e) => parseCsvText(e.target.value)}
                placeholder="Order Id,SKU,Quantity,Unit Price,Marketplace Fee,Payment Type,Customer Name,City,State,Pincode&#10;OD432198765432100001,ORO-BT-100G,2,249,42.50,PREPAID,Rohan,Pune,Maharashtra,411004"
                className="w-full px-3.5 py-2.5 rounded-2xl border border-gray-200 font-mono text-[11px] focus:outline-none focus:border-blue-600 resize-none"
              />
            </div>
          </div>

          {importResult && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3 text-emerald-900">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <strong className="block">{importResult.message}</strong>
                  {importResult.imported_orders?.length > 0 && (
                    <span className="text-[11px] font-mono text-emerald-700">
                      Created: {importResult.imported_orders.join(', ')}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-xl bg-emerald-700 text-white font-semibold"
              >
                Done
              </button>
            </div>
          )}

          {/* Parsed Preview Table */}
          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-stone-50 border border-gray-200">
                <div className="flex flex-wrap items-center gap-4">
                  <span>
                    Unique Flipkart Orders: <strong className="font-mono text-gray-900">{summary.uniqueOrders}</strong>
                  </span>
                  <span>
                    Gross Sales: <strong className="font-mono text-gray-900">₹{summary.gross.toFixed(2)}</strong>
                  </span>
                  <span>
                    Marketplace Fees: <strong className="font-mono text-rose-700">₹{summary.fees.toFixed(2)}</strong>
                  </span>
                  <span>
                    Net Payout: <strong className="font-mono text-emerald-700">₹{summary.net.toFixed(2)}</strong>
                  </span>
                </div>

                {summary.unmapped > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {summary.unmapped} row(s) need SKU mapping below
                  </span>
                )}
              </div>

              <div className="border border-gray-200 rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                      <th className="py-2.5 px-3">Flipkart Order ID</th>
                      <th className="py-2.5 px-3">CSV SKU</th>
                      <th className="py-2.5 px-3 min-w-[220px]">Matched OROVA Variant *</th>
                      <th className="py-2.5 px-3 text-center">Qty</th>
                      <th className="py-2.5 px-3 text-right">Price</th>
                      <th className="py-2.5 px-3 text-right">FK Fee</th>
                      <th className="py-2.5 px-3">Buyer / City</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {rows.map((r, idx) => (
                      <tr key={`${r.rowNum}-${r.external_order_id}`} className={!r.product_variant_id ? 'bg-amber-50/40' : ''}>
                        <td className="py-2.5 px-3 font-mono font-bold text-blue-700">{r.external_order_id}</td>
                        <td className="py-2.5 px-3 font-mono text-gray-600">{r.sku || '—'}</td>
                        <td className="py-2.5 px-3">
                          <CustomSelect
                            value={String(r.product_variant_id)}
                            searchable
                            placeholder="-- Select Pouch Variant --"
                            onChange={(e) => {
                              const vId = e.target.value ? parseInt(e.target.value, 10) : '';
                              const v = allVariants.find((x) => x.id === vId);
                              setRows((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        product_variant_id: vId,
                                        unit_price:
                                          item.unit_price > 0
                                            ? item.unit_price
                                            : Number(v?.selling_price || 0),
                                      }
                                    : item
                                )
                              );
                            }}
                            className="w-full"
                          >
                            <option value="">-- Map OROVA Variant --</option>
                            {allVariants.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.sku} • {v.displayName}
                              </option>
                            ))}
                          </CustomSelect>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold">{r.quantity}</td>
                        <td className="py-2.5 px-3 text-right font-mono">₹{r.unit_price.toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-rose-600">
                          ₹{r.marketplace_fee.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-gray-600">
                          <span className="font-semibold text-gray-900 block">{r.customer_name}</span>
                          <span className="text-[10px] text-gray-400">
                            {r.shipping_city}, {r.shipping_pincode}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/70 flex flex-wrap items-center justify-between gap-3 shrink-0 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-gray-800">
            <input
              type="checkbox"
              checked={autoConfirm}
              onChange={(e) => setAutoConfirm(e.target.checked)}
              className="rounded border-gray-300 text-blue-600"
            />
            <span>Auto-Confirm &amp; Deduct Shelf Stock immediately on import</span>
          </label>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-gray-600 font-semibold hover:bg-gray-100"
            >
              Close
            </button>
            <button
              type="button"
              disabled={importMutation.isPending || summary.readyCount === 0}
              onClick={() => importMutation.mutate()}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center gap-2 disabled:opacity-50"
            >
              {importMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Importing...</span>
                </>
              ) : (
                <span>
                  Import {summary.uniqueOrders} Flipkart Order{summary.uniqueOrders === 1 ? '' : 's'}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
