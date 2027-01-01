import React, { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { toast } from 'sonner';
import {
  UploadCloud,
  FileText,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Plus,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { CustomSelect } from '@/components/CustomSelect';

interface FlipkartPdfImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (order: any) => void;
}

interface ParsedItemRow {
  product_variant_id: number | '';
  quantity: number;
  unit_price: number;
  match_reason?: string;
}

export function FlipkartPdfImportModal({ isOpen, onClose, onSuccess }: FlipkartPdfImportModalProps) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [variants, setVariants] = useState<any[]>([]);
  const [existingOrder, setExistingOrder] = useState<any | null>(null);
  const [rawTextPreview, setRawTextPreview] = useState('');
  const [showRawText, setShowRawText] = useState(false);

  // Editable Form State
  const [externalOrderId, setExternalOrderId] = useState('');
  const [externalOrderItemId, setExternalOrderItemId] = useState('');
  const [flipkartInvoiceNumber, setFlipkartInvoiceNumber] = useState('');
  const [flipkartInvoiceDate, setFlipkartInvoiceDate] = useState('');
  const [orderDate, setOrderDate] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [courierPartner, setCourierPartner] = useState('Ekart Logistics');
  const [paymentMethod, setPaymentMethod] = useState<'marketplace_prepaid' | 'cod'>('marketplace_prepaid');
  const [status, setStatus] = useState<'packed' | 'shipped' | 'confirmed' | 'delivered'>('packed');
  const [totalAmount, setTotalAmount] = useState('');
  const [taxAmount, setTaxAmount] = useState('');
  const [shippingCharge, setShippingCharge] = useState('0');
  const [marketplaceFee, setMarketplaceFee] = useState('0');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingState, setShippingState] = useState('');
  const [shippingPincode, setShippingPincode] = useState('');
  const [replaceItems, setReplaceItems] = useState(true);
  const [items, setItems] = useState<ParsedItemRow[]>([]);

  const handleReset = () => {
    setSelectedFile(null);
    setExistingOrder(null);
    setRawTextPreview('');
    setExternalOrderId('');
    setExternalOrderItemId('');
    setFlipkartInvoiceNumber('');
    setFlipkartInvoiceDate('');
    setOrderDate('');
    setTrackingNumber('');
    setCourierPartner('Ekart Logistics');
    setPaymentMethod('marketplace_prepaid');
    setStatus('packed');
    setTotalAmount('');
    setTaxAmount('');
    setShippingCharge('0');
    setMarketplaceFee('0');
    setCustomerName('');
    setCustomerPhone('');
    setShippingAddress('');
    setShippingCity('');
    setShippingState('');
    setShippingPincode('');
    setItems([]);
  };

  const toDateInput = (iso?: string | null) => {
    if (!iso) return '';
    try {
      return new Date(iso).toISOString().slice(0, 10);
    } catch {
      return '';
    }
  };

  const handleFilePick = async (file: File | null) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Please upload a valid Flipkart .pdf file.');
      return;
    }

    setSelectedFile(file);
    setParsing(true);
    try {
      const fd = new FormData();
      fd.append('pdf', file);
      const res = await axios.post('/api/admin/orders/flipkart-pdf/parse', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const parsed = res.data?.parsed || {};
      const varList = Array.isArray(res.data?.variants) ? res.data.variants : [];
      setVariants(varList);
      setExistingOrder(parsed.existing_order || null);
      setRawTextPreview(parsed.raw_text_preview || '');

      setExternalOrderId(parsed.external_order_id || '');
      setExternalOrderItemId(parsed.external_order_item_id || '');
      setFlipkartInvoiceNumber(parsed.flipkart_invoice_number || '');
      setFlipkartInvoiceDate(toDateInput(parsed.flipkart_invoice_date));
      setOrderDate(toDateInput(parsed.order_date));
      setTrackingNumber(parsed.tracking_number || '');
      setCourierPartner(parsed.courier_partner || 'Ekart Logistics');
      setPaymentMethod(parsed.payment_method === 'cod' ? 'cod' : 'marketplace_prepaid');
      setStatus(parsed.tracking_number ? 'packed' : 'confirmed');
      setTotalAmount(parsed.total_amount ? String(parsed.total_amount) : '');
      setTaxAmount(parsed.tax_amount ? String(parsed.tax_amount) : '');
      setShippingCharge(parsed.shipping_charge ? String(parsed.shipping_charge) : '0');
      setCustomerName(parsed.customer_name || '');
      setCustomerPhone(parsed.customer_phone || '');
      setShippingAddress(parsed.shipping_address || '');
      setShippingCity(parsed.shipping_city || '');
      setShippingState(parsed.shipping_state || '');
      setShippingPincode(parsed.shipping_pincode || '');

      const matched = Array.isArray(parsed.matched_items) ? parsed.matched_items : [];
      if (matched.length > 0) {
        setItems(
          matched.map((m: any) => ({
            product_variant_id: m.product_variant_id,
            quantity: Number(m.quantity || 1),
            unit_price: Number(m.unit_price || 0),
            match_reason: m.match_reason,
          }))
        );
      } else {
        setItems([
          {
            product_variant_id: varList[0]?.id || '',
            quantity: 1,
            unit_price: parsed.total_amount ? Number(parsed.total_amount) : Number(varList[0]?.selling_price || 0),
          },
        ]);
      }

      if (parsed.existing_order) {
        toast.info(
          `Existing Order ${parsed.existing_order.order_number} matched — saving will overwrite & attach Flipkart PDFs.`
        );
      } else {
        toast.success('Flipkart PDF parsed! Review details and click Save.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to parse Flipkart PDF.');
    } finally {
      setParsing(false);
    }
  };

  const commitMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile) throw new Error('Please upload a Flipkart PDF first.');
      const validItems = items.filter((it) => it.product_variant_id);
      if (!existingOrder && validItems.length === 0) {
        throw new Error('Select at least one OROVA Product Variant / SKU.');
      }

      const fd = new FormData();
      fd.append('pdf', selectedFile);
      if (existingOrder?.id) fd.append('overwrite_order_id', String(existingOrder.id));
      if (externalOrderId.trim()) fd.append('external_order_id', externalOrderId.trim());
      if (externalOrderItemId.trim()) fd.append('external_order_item_id', externalOrderItemId.trim());
      if (flipkartInvoiceNumber.trim()) fd.append('flipkart_invoice_number', flipkartInvoiceNumber.trim());
      if (flipkartInvoiceDate) fd.append('flipkart_invoice_date', flipkartInvoiceDate);
      if (orderDate) fd.append('order_date', orderDate);
      if (trackingNumber.trim()) fd.append('tracking_number', trackingNumber.trim());
      fd.append('courier_partner', courierPartner.trim() || 'Ekart Logistics');
      fd.append('payment_method', paymentMethod);
      fd.append('status', status);
      if (totalAmount !== '') fd.append('total_amount', totalAmount);
      if (taxAmount !== '') fd.append('tax_amount', taxAmount);
      fd.append('shipping_charge', shippingCharge || '0');
      fd.append('marketplace_fee', marketplaceFee || '0');
      fd.append('customer_name', customerName.trim());
      fd.append('customer_phone', customerPhone.trim());
      fd.append('shipping_address', shippingAddress.trim());
      fd.append('shipping_city', shippingCity.trim());
      fd.append('shipping_state', shippingState.trim());
      fd.append('shipping_pincode', shippingPincode.trim());
      fd.append('replace_items', replaceItems ? '1' : '0');
      fd.append('items', JSON.stringify(validItems));

      const res = await axios.post('/api/admin/orders/flipkart-pdf/commit', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return res.data;
    },
    onSuccess: (res) => {
      toast.success(res.message || 'Flipkart order & PDFs saved!');
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-order-detail'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-overview'] });
      if (onSuccess && res.order) onSuccess(res.order);
      handleReset();
      onClose();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || err.message || 'Could not save Flipkart order.');
    },
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-60 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/70">
          <div>
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-700" />
              <span>Import Flipkart Label &amp; Invoice PDF</span>
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Upload your 1-page Flipkart half-Label + half-Invoice PDF. OROVA auto-extracts order fields, saves both split halves + original combined PDF, and overwrites past orders automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              handleReset();
              onClose();
            }}
            className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Upload Zone */}
          <div
            onClick={() => fileRef.current?.click()}
            className="border-2 border-dashed border-blue-200 hover:border-blue-400 bg-blue-50/40 rounded-2xl p-6 text-center cursor-pointer transition-colors"
          >
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
            />
            {parsing ? (
              <div className="flex flex-col items-center gap-2 text-blue-700">
                <Loader2 className="w-7 h-7 animate-spin" />
                <span className="text-xs font-bold">Parsing Flipkart Label &amp; Invoice PDF...</span>
              </div>
            ) : selectedFile ? (
              <div className="flex flex-col items-center gap-1.5">
                <CheckCircle2 className="w-7 h-7 text-emerald-600" />
                <p className="text-sm font-bold text-gray-900">{selectedFile.name}</p>
                <p className="text-xs text-gray-500">
                  {(selectedFile.size / 1024).toFixed(1)} KB &bull; Click to choose a different PDF
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <UploadCloud className="w-8 h-8 text-blue-600" />
                <p className="text-sm font-bold text-gray-900">
                  Click to upload Flipkart Shipping Label + Invoice PDF
                </p>
                <p className="text-xs text-gray-500">
                  Supports 1-page combined (half Label + half Invoice) or 2-page PDFs up to 15 MB
                </p>
              </div>
            )}
          </div>

          {/* Overwrite Notice */}
          {selectedFile && !parsing && existingOrder && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 space-y-1">
                <p className="font-bold">
                  Existing Order Matched: {existingOrder.order_number} (Status: {existingOrder.status?.toUpperCase()})
                </p>
                <p>
                  Saving will automatically <strong>overwrite &amp; update</strong> this order’s Flipkart details and attach the new Label, Invoice, and Combined PDFs without creating duplicates.
                </p>
                <label className="inline-flex items-center gap-2 pt-1 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={replaceItems}
                    onChange={(e) => setReplaceItems(e.target.checked)}
                    className="rounded border-amber-400"
                  />
                  <span>Also overwrite order line items from below</span>
                </label>
              </div>
            </div>
          )}

          {/* Extracted Order Fields */}
          {selectedFile && !parsing && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Flipkart Order ID (OD...)</label>
                  <input
                    type="text"
                    value={externalOrderId}
                    onChange={(e) => setExternalOrderId(e.target.value)}
                    placeholder="OD432..."
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">AWB / Tracking ID</label>
                  <input
                    type="text"
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="FMPP..."
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Courier Partner</label>
                  <input
                    type="text"
                    value={courierPartner}
                    onChange={(e) => setCourierPartner(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Flipkart Invoice No</label>
                  <input
                    type="text"
                    value={flipkartInvoiceNumber}
                    onChange={(e) => setFlipkartInvoiceNumber(e.target.value)}
                    placeholder="FA..."
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Order / Invoice Date</label>
                  <input
                    type="date"
                    value={orderDate || flipkartInvoiceDate}
                    onChange={(e) => {
                      setOrderDate(e.target.value);
                      setFlipkartInvoiceDate(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Order Status</label>
                  <CustomSelect
                    value={status}
                    onChange={(val) => setStatus(val as any)}
                    options={[
                      { value: 'packed', label: 'Packed (RTD)' },
                      { value: 'shipped', label: 'Shipped (In Transit)' },
                      { value: 'delivered', label: 'Delivered (Past Order)' },
                      { value: 'confirmed', label: 'Confirmed' },
                    ]}
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Payment Mode</label>
                  <CustomSelect
                    value={paymentMethod}
                    onChange={(val) => setPaymentMethod(val as any)}
                    options={[
                      { value: 'marketplace_prepaid', label: 'Flipkart Prepaid' },
                      { value: 'cod', label: 'Cash on Delivery (COD)' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Grand Total (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={totalAmount}
                    onChange={(e) => setTotalAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Flipkart Fee / Commission (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={marketplaceFee}
                    onChange={(e) => setMarketplaceFee(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono"
                  />
                </div>
              </div>

              {/* Buyer & Shipping */}
              <div className="bg-gray-50/70 rounded-2xl border border-gray-100 p-4 space-y-3 text-xs">
                <p className="font-bold text-gray-800 uppercase tracking-wider text-[11px]">
                  Buyer &amp; Delivery Address
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-600 mb-1">Customer Name</label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-600 mb-1">Phone (if unmasked)</label>
                    <input
                      type="text"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-gray-600 mb-1">Shipping Address</label>
                  <input
                    type="text"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
                  />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-600 mb-1">City</label>
                    <input
                      type="text"
                      value={shippingCity}
                      onChange={(e) => setShippingCity(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-600 mb-1">State</label>
                    <input
                      type="text"
                      value={shippingState}
                      onChange={(e) => setShippingState(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-600 mb-1">PIN Code</label>
                    <input
                      type="text"
                      value={shippingPincode}
                      onChange={(e) => setShippingPincode(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* SKU Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                    Mapped Product Variants / SKUs
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => [
                        ...prev,
                        {
                          product_variant_id: variants[0]?.id || '',
                          quantity: 1,
                          unit_price: Number(variants[0]?.selling_price || 0),
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-xs font-semibold text-gray-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add SKU Row</span>
                  </button>
                </div>

                {items.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-gray-50 p-2.5 rounded-xl border border-gray-100 text-xs"
                  >
                    <div className="sm:col-span-6">
                      <select
                        value={row.product_variant_id}
                        onChange={(e) => {
                          const vid = Number(e.target.value);
                          const matchedVar = variants.find((v) => v.id === vid);
                          setItems((prev) =>
                            prev.map((it, i) =>
                              i === idx
                                ? {
                                    ...it,
                                    product_variant_id: vid,
                                    unit_price: matchedVar ? Number(matchedVar.selling_price) : it.unit_price,
                                  }
                                : it
                            )
                          );
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-xs"
                      >
                        <option value="">Select Product Variant / SKU...</option>
                        {variants.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        min={1}
                        value={row.quantity}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, quantity: Math.max(1, Number(e.target.value)) } : it))
                          )
                        }
                        placeholder="Qty"
                        className="w-full px-2.5 py-2 rounded-lg border border-gray-200 bg-white text-xs font-mono"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="number"
                        step="0.01"
                        value={row.unit_price}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, unit_price: Number(e.target.value) } : it))
                          )
                        }
                        placeholder="Unit ₹"
                        className="w-full px-2.5 py-2 rounded-lg border border-gray-200 bg-white text-xs font-mono"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Raw PDF Text Toggle */}
              {rawTextPreview && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowRawText((v) => !v)}
                    className="text-[11px] font-semibold text-gray-500 hover:text-gray-800 underline"
                  >
                    {showRawText ? 'Hide Extracted PDF Text' : 'Inspect Raw Extracted PDF Text'}
                  </button>
                  {showRawText && (
                    <pre className="mt-2 p-3 rounded-xl bg-gray-900 text-gray-100 text-[10px] font-mono max-h-40 overflow-auto whitespace-pre-wrap">
                      {rawTextPreview}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/70 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => {
              handleReset();
              onClose();
            }}
            className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-600 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selectedFile || parsing || commitMutation.isPending}
            onClick={() => commitMutation.mutate()}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#541B2B] text-white text-xs font-bold hover:bg-[#3f1420] disabled:opacity-50"
          >
            {commitMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : existingOrder ? (
              <RefreshCw className="w-3.5 h-3.5" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            <span>
              {existingOrder
                ? 'Overwrite Order & Save Flipkart PDFs'
                : 'Create Order & Save Flipkart PDFs'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
