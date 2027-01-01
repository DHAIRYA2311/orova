import { createFileRoute, Link, useParams } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { settingsApi } from '@/api/settings';
import { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Package,
  PhoneCall,
  CheckCircle2,
  Clock,
  Truck,
  Printer,
  FileText,
  User,
  MapPin,
  ShieldCheck,
  Check,
  AlertCircle,
  Ban,
  X,
  RefreshCw,
  MessageCircle,
  Mail,
  CreditCard,
  History,
  ExternalLink,
  RotateCcw,
  QrCode,
  Edit3,
  UploadCloud,
  Download,
} from 'lucide-react';
import { toast } from 'sonner';
import { ShippingSlipDocument } from '@/components/print/ShippingSlipDocument';
import { TaxInvoiceDocument } from '@/components/print/TaxInvoiceDocument';
import { BarcodeScanModal } from '@/components/admin/BarcodeScanModal';
import { printDocumentElement } from '@/lib/printDocument';

export const Route = createFileRoute('/admin/orders/$id')({
  component: AdminOrderDetailPage,
});

const LIFECYCLE_STEPS = [
  { key: 'pending_verification', label: 'Order Placed', tsField: 'created_at' },
  { key: 'confirmed', label: 'Verified & Confirmed', tsField: 'confirmed_at' },
  { key: 'packed', label: 'Packed & Sealed', tsField: 'packed_at' },
  { key: 'shipped', label: 'Shipped / Dispatched', tsField: 'shipped_at' },
  { key: 'delivered', label: 'Delivered', tsField: 'delivered_at' },
];

function AdminOrderDetailPage() {
  const { id } = useParams({ from: '/admin/orders/$id' });
  const queryClient = useQueryClient();

  // Brand settings for invoice & shipping slip
  const { data: brandSettings } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: settingsApi.getAdminSettings,
  });
  const brand = brandSettings?.settings || {};

  // Fetch Order Details
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-order-detail', id],
    queryFn: async () => {
      const res = await axios.get(`/api/admin/orders/${id}`);
      return res.data;
    },
  });

  const order = data?.order;

  // Verification Form State
  const [callVerifiedCheck, setCallVerifiedCheck] = useState(false);
  const [callNotes, setCallNotes] = useState('');
  const [paymentVerifiedCheck, setPaymentVerifiedCheck] = useState(false);
  const [paymentRefInput, setPaymentRefInput] = useState('');
  const [adminNotes, setAdminNotes] = useState('');

  // Dispatch Form State
  const [courierPartner, setCourierPartner] = useState('Delhivery');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
  const [isEditingTracking, setIsEditingTracking] = useState(false);
  const [webcamScanMode, setWebcamScanMode] = useState<'pack' | 'ship' | 'edit' | null>(null);

  // Modals State
  const [isPackingSlipOpen, setIsPackingSlipOpen] = useState(false);
  const [isInvoiceOpen, setIsInvoiceOpen] = useState(false);
  const [slipFormat, setSlipFormat] = useState<'thermal' | 'a4'>('thermal');
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  // Return Inspection Modal State
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [returnType, setReturnType] = useState<'customer_return' | 'courier_rto' | 'flipkart_return'>('customer_return');
  const [returnReason, setReturnReason] = useState('');
  const [returnNotes, setReturnNotes] = useState('');
  const [refundStatus, setRefundStatus] = useState<'none' | 'pending' | 'refunded' | 'partial_refund'>('pending');
  const [refundAmount, setRefundAmount] = useState('');
  const [returnShippingLoss, setReturnShippingLoss] = useState('0');
  const [returnItemSplits, setReturnItemSplits] = useState<Record<number, { restock_qty: number; damaged_qty: number; notes: string }>>({});

  const slipPrintRef = useRef<HTMLDivElement>(null);
  const invoicePrintRef = useRef<HTMLDivElement>(null);
  const [flipkartPdfUploading, setFlipkartPdfUploading] = useState(false);

  const openSavedFlipkartPdf = async (type: 'label' | 'invoice' | 'combined', download = false) => {
    try {
      const res = await axios.get(`/api/admin/orders/${id}/flipkart-pdf?type=${type}${download ? '&download=1' : ''}`, {
        responseType: 'blob',
      });
      const blobUrl = URL.createObjectURL(res.data);
      if (download) {
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `flipkart-${type}-${order?.order_number || id}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
      } else {
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not open Flipkart PDF.');
    }
  };

  const handleAttachFlipkartPdf = async (file: File | null) => {
    if (!file) return;
    setFlipkartPdfUploading(true);
    try {
      const fd = new FormData();
      fd.append('pdf', file);
      const res = await axios.post(`/api/admin/orders/${id}/flipkart-pdf`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(res.data?.message || 'Flipkart PDF saved!');
      queryClient.invalidateQueries({ queryKey: ['admin-order-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to upload Flipkart PDF.');
    } finally {
      setFlipkartPdfUploading(false);
    }
  };

  useEffect(() => {
    if (order) {
      setCallVerifiedCheck(Boolean(order.call_verified));
      setCallNotes(order.call_notes || '');
      setPaymentVerifiedCheck(order.payment_status === 'verified');
      setPaymentRefInput(order.payment_reference_id || '');
      setAdminNotes(order.admin_notes || '');
      setCourierPartner(order.courier_partner || 'Delhivery');
      setTrackingNumber(order.tracking_number || '');
      setTrackingUrl(order.tracking_url || '');
    }
  }, [order]);

  const verifyCallAndPaymentMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.post(`/api/admin/orders/${id}/verify-call-payment`, payload);
      return res.data;
    },
    onSuccess: (res: any) => {
      toast.success(res.message || 'Order verified and confirmed!');
      queryClient.invalidateQueries({ queryKey: ['admin-order-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-overview'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Verification failed.');
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.patch(`/api/admin/orders/${id}/status`, payload);
      return res.data;
    },
    onSuccess: (res: any) => {
      toast.success(res.message || 'Order status updated!');
      queryClient.invalidateQueries({ queryKey: ['admin-order-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-overview'] });
      setIsCancelModalOpen(false);
      setCancelReason('');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to update status.');
    },
  });

  const updateTrackingMutation = useMutation({
    mutationFn: async (payload: { tracking_number: string; courier_partner: string; tracking_url?: string }) => {
      const res = await axios.patch(`/api/admin/orders/${id}`, payload);
      return res.data;
    },
    onSuccess: (res: any) => {
      toast.success(res.message || 'Tracking details updated!');
      setIsEditingTracking(false);
      queryClient.invalidateQueries({ queryKey: ['admin-order-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to update tracking code.');
    },
  });

  const syncEkartMutation = useMutation({
    mutationFn: async () => {
      const res = await axios.post('/api/admin/orders/sync-ekart', { order_id: Number(id) });
      return res.data;
    },
    onSuccess: (res: any) => {
      toast.success(res?.message || 'Synced latest Ekart tracking.');
      queryClient.invalidateQueries({ queryKey: ['admin-order-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Could not reach Ekart tracking.');
    },
  });

  const processReturnMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.post(`/api/admin/orders/${id}/return`, payload);
      return res.data;
    },
    onSuccess: (res: any) => {
      toast.success(res.message || 'Order return processed and inventory updated!');
      queryClient.invalidateQueries({ queryKey: ['admin-order-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-movements'] });
      setIsReturnModalOpen(false);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to process order return.');
    },
  });

  const openReturnModal = () => {
    if (!order) return;
    const init: Record<number, { restock_qty: number; damaged_qty: number; notes: string }> = {};
    (order.items || []).forEach((it: any) => {
      init[it.id] = {
        restock_qty: Number(it.quantity || 0),
        damaged_qty: 0,
        notes: '',
      };
    });
    setReturnItemSplits(init);
    setReturnType(order.source === 'flipkart' ? 'flipkart_return' : 'customer_return');
    setReturnReason('');
    setReturnNotes('');
    setRefundStatus(order.payment_status === 'verified' ? 'pending' : 'none');
    setRefundAmount(order.payment_status === 'verified' ? String(Number(order.total_amount || 0)) : '0');
    setReturnShippingLoss('0');
    setIsReturnModalOpen(true);
  };

  const handleSaveVerification = (e: React.FormEvent) => {
    e.preventDefault();
    if (!callVerifiedCheck) {
      toast.error('Please confirm that you have called the customer.');
      return;
    }
    if (!paymentVerifiedCheck) {
      toast.error('Please confirm that payment has been received or approved.');
      return;
    }
    verifyCallAndPaymentMutation.mutate({
      call_verified: true,
      call_notes: callNotes,
      payment_verified: true,
      payment_reference_id: paymentRefInput,
      admin_notes: adminNotes,
    });
  };

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center text-gray-400">
        <RefreshCw className="w-7 h-7 animate-spin text-[#541B2B] mb-2" />
        <span className="text-xs font-medium">Loading full order details...</span>
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="bg-white rounded-3xl border border-gray-200 p-12 text-center space-y-3 max-w-xl mx-auto mt-10">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-gray-900">Order Not Found</h2>
        <p className="text-xs text-gray-500">
          The requested order could not be loaded or may have been removed.
        </p>
        <Link
          to="/admin/orders"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Orders</span>
        </Link>
      </div>
    );
  }

  const isCancelled = order.status === 'cancelled';
  const isReturned = order.status === 'returned';
  const canProcessReturn = order.status === 'shipped' || order.status === 'delivered';
  const flipkartEkartUrl =
    order.source === 'flipkart' && order.status === 'shipped' && String(order.tracking_number || '').trim()
      ? `https://ekartlogistics.com/ekartlogistics-web/shipmenttrack/${encodeURIComponent(String(order.tracking_number).trim())}`
      : null;
  const currentStepIndex = LIFECYCLE_STEPS.findIndex((s) => s.key === order.status);
  const totalItemsQty = (order.items || []).reduce((s: number, it: any) => s + Number(it.quantity || 0), 0);
  const cleanPhone = String(order.customer_phone || '').replace(/[^\d+]/g, '');
  const whatsappPhone = cleanPhone.startsWith('+') ? cleanPhone.slice(1) : cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

  const statusBadgeCls =
    order.status === 'pending_verification'
      ? 'bg-amber-100 text-amber-900 border-amber-200'
      : order.status === 'confirmed'
      ? 'bg-blue-100 text-blue-900 border-blue-200'
      : order.status === 'packed'
      ? 'bg-purple-100 text-purple-900 border-purple-200'
      : order.status === 'shipped'
      ? 'bg-indigo-100 text-indigo-900 border-indigo-200'
      : order.status === 'delivered'
      ? 'bg-emerald-100 text-emerald-900 border-emerald-200'
      : order.status === 'returned'
      ? 'bg-orange-100 text-orange-900 border-orange-200'
      : 'bg-rose-100 text-rose-900 border-rose-200';

  return (
    <div className="space-y-6 pb-20">
      {/* 1. Top Breadcrumb, Title & Document Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            to="/admin/orders"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-black transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to All Orders</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold font-mono text-gray-900 tracking-tight">
              {order.order_number}
            </h1>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border capitalize ${statusBadgeCls}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              {order.status.replace('_', ' ')}
            </span>
            <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
              order.source === 'flipkart'
                ? 'bg-blue-100 text-blue-800 border border-blue-200'
                : order.source === 'b2b_manual'
                ? 'bg-purple-100 text-purple-800'
                : 'bg-gray-100 text-gray-700'
            }`}>
              {order.source === 'flipkart'
                ? 'Flipkart Marketplace'
                : order.source === 'b2b_manual'
                ? 'B2B / Manual Order'
                : order.source === 'phone'
                ? 'Phone Order'
                : order.source === 'whatsapp'
                ? 'WhatsApp Order'
                : 'Web Storefront'}
            </span>
            {order.external_order_id && (
              <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-900 border border-blue-200 text-[11px] font-mono font-bold">
                Flipkart ID: {order.external_order_id}
              </span>
            )}
          </div>

          <p className="text-xs text-gray-500">
            Placed on{' '}
            <strong>
              {new Date(order.created_at).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </strong>{' '}
            &bull; {totalItemsQty} pouch units &bull; Total ₹{Number(order.total_amount).toFixed(2)}
          </p>
        </div>

        {/* Right Actions: Shipping Slip, GST Tax Invoice, Cancel */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 shadow-2xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (order.has_flipkart_combined || order.has_flipkart_label) {
                openSavedFlipkartPdf('label', false);
              } else {
                setIsPackingSlipOpen(true);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold shadow-2xs ${
              order.has_flipkart_combined || order.has_flipkart_label
                ? 'border border-blue-200 bg-blue-50 text-blue-900 hover:bg-blue-100'
                : 'border border-gray-300 bg-white text-gray-900 hover:bg-gray-50'
            }`}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{order.has_flipkart_combined || order.has_flipkart_label ? 'Flipkart Shipping Label' : 'Shipping Slip'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (order.has_flipkart_combined || order.has_flipkart_invoice) {
                openSavedFlipkartPdf('invoice', false);
              } else {
                setIsInvoiceOpen(true);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition-colors ${
              order.has_flipkart_combined || order.has_flipkart_invoice
                ? 'bg-blue-700 text-white hover:bg-blue-800'
                : 'bg-[#541B2B] text-white hover:bg-[#3f1420]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{order.has_flipkart_combined || order.has_flipkart_invoice ? 'Flipkart Tax Invoice' : 'GST Tax Invoice'}</span>
          </button>

          {(order.has_flipkart_combined || order.has_flipkart_label || order.has_flipkart_invoice) && (
            <button
              type="button"
              onClick={() => openSavedFlipkartPdf('combined', false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 bg-white text-xs font-bold text-blue-800 hover:bg-blue-50"
              title="Open 1-page combined Flipkart Label + Invoice"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>1-Page Both</span>
            </button>
          )}

          {canProcessReturn && (
            <button
              type="button"
              onClick={openReturnModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-orange-200 bg-orange-50 text-xs font-bold text-orange-800 hover:bg-orange-100 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Process Return</span>
            </button>
          )}

          {order.status !== 'cancelled' && order.status !== 'delivered' && order.status !== 'returned' && (
            <button
              type="button"
              onClick={() => setIsCancelModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>Cancel Order</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Order Progress Stepper (or Cancellation / Return Notice) */}
      {isCancelled ? (
        <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50 flex items-start gap-3">
          <Ban className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-rose-900">Order Cancelled</h3>
            <p className="text-xs text-rose-700 mt-0.5">
              Reason: <strong>{order.cancel_reason || 'Cancelled by store admin'}</strong>
              {order.cancelled_at && ` • Cancelled on ${new Date(order.cancelled_at).toLocaleString('en-IN')}`}
            </p>
          </div>
        </div>
      ) : isReturned ? (
        <div className="p-5 rounded-2xl border border-orange-200 bg-orange-50/90 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-orange-700 shrink-0" />
              <h3 className="text-sm font-bold text-orange-950">
                Order Returned ({String(order.return_type || 'customer_return').replace(/_/g, ' ').toUpperCase()})
              </h3>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-full bg-white border border-orange-200 text-orange-800 uppercase">
                Refund: {String(order.refund_status || 'none').replace(/_/g, ' ')}
                {Number(order.refund_amount || 0) > 0 ? ` (₹${Number(order.refund_amount).toFixed(2)})` : ''}
              </span>
              {Number(order.return_shipping_loss || 0) > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800">
                  Return Loss: ₹{Number(order.return_shipping_loss).toFixed(2)}
                </span>
              )}
            </div>
          </div>
          <p className="text-xs text-orange-900">
            Reason: <strong>{order.return_reason || 'Returned'}</strong>
            {order.return_notes ? ` — ${order.return_notes}` : ''}
            {order.returned_at && ` • Processed on ${new Date(order.returned_at).toLocaleString('en-IN')}`}
            {order.return_processor?.name && ` by ${order.return_processor.name}`}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            {LIFECYCLE_STEPS.map((step, idx) => {
              const reached = currentStepIndex >= idx;
              const isCurrent = currentStepIndex === idx;
              const ts = order[step.tsField];
              return (
                <div key={step.key} className="flex items-start gap-3">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border ${
                      reached
                        ? isCurrent
                          ? 'bg-[#541B2B] text-white border-[#541B2B]'
                          : 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-gray-50 text-gray-400 border-gray-200'
                    }`}
                  >
                    {reached && !isCurrent ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                  </div>
                  <div className="min-w-0">
                    <p className={`text-xs font-bold ${reached ? 'text-gray-900' : 'text-gray-400'}`}>
                      {step.label}
                    </p>
                    <p className="text-[10px] font-mono text-gray-400 mt-0.5">
                      {ts ? new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : 'Pending'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Main 2-Column Order Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (8 Cols): Items, Actions & Timeline */}
        <div className="xl:col-span-8 space-y-6">
          {/* A. Ordered Items & Financial Breakdown */}
          <div className="bg-white rounded-2xl border border-gray-200/80 shadow-2xs overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-[#541B2B]" />
                <h2 className="font-bold text-sm text-gray-900">
                  Order Items ({order.items?.length || 0})
                </h2>
              </div>
              <span className="text-xs font-mono text-gray-500">
                Total Units: <strong>{totalItemsQty} pouches</strong>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-gray-50/80 border-b border-gray-100 text-gray-500 text-[11px] uppercase tracking-wider">
                    <th className="py-3 px-6">Product &amp; Variant</th>
                    <th className="py-3 px-4">SKU</th>
                    <th className="py-3 px-4">HSN</th>
                    <th className="py-3 px-4 text-center">Qty</th>
                    <th className="py-3 px-4 text-right">Unit Price</th>
                    <th className="py-3 px-4 text-right">GST</th>
                    <th className="py-3 px-6 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(order.items || []).map((item: any) => (
                    <tr key={item.id} className="hover:bg-gray-50/50">
                      <td className="py-3.5 px-6">
                        <p className="font-bold text-gray-900">{item.product_name}</p>
                        <p className="text-[11px] text-gray-500">
                          {item.variant_name || item.variant?.name || 'Standard Pack'}
                          {item.weight_grams ? ` • ${item.weight_grams}g` : ''}
                        </p>
                        {(Number(item.returned_restock_quantity || 0) > 0 || Number(item.returned_damaged_quantity || 0) > 0) && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {Number(item.returned_restock_quantity || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                +{item.returned_restock_quantity} Restocked to Shelf
                              </span>
                            )}
                            {Number(item.returned_damaged_quantity || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                                {item.returned_damaged_quantity} Damaged Write-off
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-gray-600">
                        {item.sku || item.variant?.sku || 'N/A'}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-gray-500">
                        {item.hsn_code || '07129090'}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono font-bold text-gray-900">
                        {item.quantity}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-gray-700">
                        ₹{Number(item.unit_price).toFixed(2)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-gray-500">
                        {Number(item.tax_rate || 5).toFixed(0)}% (₹{Number(item.tax_amount || 0).toFixed(2)})
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono font-bold text-gray-900">
                        ₹{Number(item.total_price).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pricing Totals Footer */}
            <div className="p-6 bg-stone-50/70 border-t border-gray-100 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
              <div className="text-xs text-gray-500 space-y-1 max-w-md">
                {order.customer_notes && (
                  <div className="p-3 rounded-xl bg-white border border-gray-200 text-gray-700">
                    <span className="font-bold text-gray-900 block text-[11px] uppercase tracking-wider mb-0.5">
                      Customer Delivery Note
                    </span>
                    {order.customer_notes}
                  </div>
                )}
                {order.admin_notes && (
                  <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/80 text-amber-900">
                    <span className="font-bold block text-[11px] uppercase tracking-wider mb-0.5">
                      Internal Staff Note
                    </span>
                    {order.admin_notes}
                  </div>
                )}
              </div>

              <div className="w-full sm:w-72 space-y-1.5 text-xs">
                <div className="flex justify-between text-gray-600">
                  <span>Items Subtotal</span>
                  <span className="font-mono">₹{Number(order.items_subtotal).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Coupon / Discount</span>
                  <span className="font-mono text-emerald-700">
                    {Number(order.discount_amount) > 0 ? `-₹${Number(order.discount_amount).toFixed(2)}` : '₹0.00'}
                  </span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Shipping Charges</span>
                  <span className="font-mono">
                    {Number(order.shipping_charge) > 0 ? `₹${Number(order.shipping_charge).toFixed(2)}` : 'Free (₹0.00)'}
                  </span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Included GST Tax</span>
                  <span className="font-mono">₹{Number(order.tax_amount).toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-gray-200 font-bold text-sm text-gray-900">
                  <span>Grand Total</span>
                  <span className="font-mono text-lg text-[#541B2B]">
                    ₹{Number(order.total_amount).toFixed(2)}
                  </span>
                </div>
                {(Number(order.marketplace_fee || 0) > 0 || order.source === 'flipkart') && (
                  <>
                    <div className="flex justify-between text-rose-700 pt-1">
                      <span>Flipkart / Marketplace Fee</span>
                      <span className="font-mono">-₹{Number(order.marketplace_fee || 0).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-emerald-800">
                      <span>Net Bank Settlement</span>
                      <span className="font-mono">
                        ₹{Number(order.net_settlement_amount ?? Math.max(0, Number(order.total_amount || 0) - Number(order.marketplace_fee || 0))).toFixed(2)}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Flipkart Saved Label & Invoice PDF Card */}
          {(order.source === 'flipkart' || order.has_flipkart_combined) && (
            <div className="bg-blue-50/70 rounded-2xl border border-blue-200 p-5 shadow-2xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-blue-950 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-700" />
                    <span>Flipkart Original Shipping Label &amp; Tax Invoice PDF</span>
                  </h3>
                  <p className="text-[11px] text-blue-800/80 mt-0.5">
                    {order.flipkart_invoice_number ? `FK Invoice: ${order.flipkart_invoice_number} • ` : ''}
                    {order.has_flipkart_combined
                      ? 'Saved from Flipkart PDF (Label + Invoice ready to print/download instead of OROVA templates).'
                      : 'No Flipkart PDF uploaded on this order yet. Upload your 1-page Flipkart PDF to attach it.'}
                  </p>
                </div>

                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 text-white text-xs font-bold hover:bg-blue-800 cursor-pointer transition-colors">
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>{flipkartPdfUploading ? 'Saving PDF...' : order.has_flipkart_combined ? 'Replace Flipkart PDF' : 'Upload Flipkart PDF'}</span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={flipkartPdfUploading}
                    className="hidden"
                    onChange={(e) => {
                      handleAttachFlipkartPdf(e.target.files?.[0] || null);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              {order.has_flipkart_combined && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openSavedFlipkartPdf('label', true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-xs font-bold text-blue-900 hover:bg-blue-100/70"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Shipping Label PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openSavedFlipkartPdf('invoice', true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-xs font-bold text-blue-900 hover:bg-blue-100/70"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Tax Invoice PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openSavedFlipkartPdf('combined', true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-xs font-bold text-blue-900 hover:bg-blue-100/70"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download 1-Page Combined PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPackingSlipOpen(true)}
                    className="text-[11px] font-semibold text-gray-500 hover:text-gray-800 underline ml-auto"
                  >
                    OROVA Slip
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsInvoiceOpen(true)}
                    className="text-[11px] font-semibold text-gray-500 hover:text-gray-800 underline"
                  >
                    OROVA Invoice
                  </button>
                </div>
              )}
            </div>
          )}

          {/* B. Contextual Fulfillment & Verification Workflow Card */}
          {order.status === 'pending_verification' && (
            <form
              onSubmit={handleSaveVerification}
              className="bg-white rounded-2xl border-2 border-orange-200 p-6 shadow-2xs space-y-4"
            >
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-orange-500 animate-ping" />
                <h2 className="font-bold text-sm text-gray-900">
                  Step-by-Step Verification Required
                </h2>
              </div>
              <p className="text-xs text-gray-600">
                Call the customer to confirm order items &amp; delivery address, verify payment receipt, and confirm this order for packaging.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-orange-50/50 border border-orange-200/80 space-y-2.5">
                  <label className="flex items-start gap-2 cursor-pointer text-xs font-bold text-gray-900">
                    <input
                      type="checkbox"
                      checked={callVerifiedCheck}
                      onChange={(e) => setCallVerifiedCheck(e.target.checked)}
                      className="mt-0.5 rounded border-gray-300 text-[#EA580C] focus:ring-[#EA580C]"
                    />
                    <span>1. Phone Call Verified with Customer</span>
                  </label>
                  <textarea
                    placeholder="Call verification notes (e.g., confirmed morning delivery slot)..."
                    value={callNotes}
                    onChange={(e) => setCallNotes(e.target.value)}
                    rows={2}
                    className="w-full p-2.5 rounded-xl border border-gray-200 bg-white text-xs focus:outline-none focus:border-black"
                  />
                </div>

                <div className="p-4 rounded-xl bg-orange-50/50 border border-orange-200/80 space-y-2.5">
                  <label className="flex items-start gap-2 cursor-pointer text-xs font-bold text-gray-900">
                    <input
                      type="checkbox"
                      checked={paymentVerifiedCheck}
                      onChange={(e) => setPaymentVerifiedCheck(e.target.checked)}
                      className="mt-0.5 rounded border-gray-300 text-[#EA580C] focus:ring-[#EA580C]"
                    />
                    <span>
                      2. {order.payment_method === 'cod' ? 'COD Order Approved' : 'UPI / Bank Payment Verified'}
                    </span>
                  </label>
                  <input
                    type="text"
                    placeholder="UPI UTR / Reference Number (if prepaid)"
                    value={paymentRefInput}
                    onChange={(e) => setPaymentRefInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white font-mono text-xs focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-gray-600 block mb-1">
                  Internal Admin / Dispatch Notes (Optional)
                </label>
                <input
                  type="text"
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Optional packing or customer instruction..."
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                />
              </div>

              <button
                type="submit"
                disabled={verifyCallAndPaymentMutation.isPending}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#EA580C] text-white text-xs font-bold hover:bg-orange-700 transition-colors shadow-sm"
              >
                <Check className="w-4 h-4" />
                <span>
                  {verifyCallAndPaymentMutation.isPending
                    ? 'Confirming...'
                    : 'Confirm Call & Payment — Move to Packaging'}
                </span>
              </button>
            </form>
          )}

          {order.status === 'confirmed' && (
            <div className="bg-white rounded-2xl border border-blue-200 p-6 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-1">
                  <h3 className="font-bold text-sm text-blue-950 flex items-center gap-2">
                    <Package className="w-4 h-4 text-blue-600" />
                    <span>Ready for Warehouse Packaging (RTD)</span>
                  </h3>
                  <p className="text-xs text-gray-600">
                    Scan or enter the courier label AWB right as you stick the label so Dispatch takes 1 scan later.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-gray-600 block mb-1">Courier Partner</label>
                  <input
                    type="text"
                    value={courierPartner}
                    onChange={(e) => setCourierPartner(e.target.value)}
                    placeholder="Delhivery / Ekart / DTDC"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-gray-600 block mb-1">
                    Tracking / AWB Barcode (Optional at Pack — USB Scan or Manual)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          updateStatusMutation.mutate({
                            status: 'packed',
                            courier_partner: courierPartner || undefined,
                            tracking_number: trackingNumber.trim() || undefined,
                          });
                        }
                      }}
                      placeholder="Scan with USB scanner or type..."
                      className="flex-1 px-3 py-2 rounded-xl border border-gray-200 font-mono text-xs focus:outline-none focus:border-black"
                    />
                    <button
                      type="button"
                      onClick={() => setWebcamScanMode('pack')}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 text-xs font-bold text-blue-700 hover:bg-blue-100"
                      title="Scan Tracking Barcode with Webcam"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Scan</span>
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  updateStatusMutation.mutate({
                    status: 'packed',
                    courier_partner: courierPartner || undefined,
                    tracking_number: trackingNumber.trim() || undefined,
                  })
                }
                disabled={updateStatusMutation.isPending}
                className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors shadow-sm"
              >
                {updateStatusMutation.isPending ? 'Updating...' : 'Mark as Packed & Save Label'}
              </button>
            </div>
          )}

          {order.status === 'packed' && (
            <div className="bg-white rounded-2xl border border-indigo-200 p-6 shadow-2xs space-y-4">
              <div>
                <h3 className="font-bold text-sm text-indigo-950 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-indigo-600" />
                  <span>Dispatch &amp; Assign Courier AWB</span>
                </h3>
                <p className="text-xs text-gray-600 mt-0.5">
                  Scan via USB/Webcam or confirm the pre-saved AWB below to mark dispatched.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-gray-600 block mb-1">Courier Partner</label>
                  <input
                    type="text"
                    value={courierPartner}
                    onChange={(e) => setCourierPartner(e.target.value)}
                    placeholder="Delhivery / Blue Dart"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-gray-600 block mb-1">AWB / Tracking # *</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && trackingNumber.trim()) {
                          e.preventDefault();
                          updateStatusMutation.mutate({
                            status: 'shipped',
                            courier_partner: courierPartner,
                            tracking_number: trackingNumber.trim(),
                            tracking_url: trackingUrl || undefined,
                          });
                        }
                      }}
                      placeholder="AWB123456789"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-gray-200 font-mono text-xs focus:outline-none focus:border-black"
                    />
                    <button
                      type="button"
                      onClick={() => setWebcamScanMode('ship')}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-xs font-bold text-indigo-700 hover:bg-indigo-100 shrink-0"
                      title="Scan Tracking Barcode with Webcam"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-gray-600 block mb-1">Tracking URL (Optional)</label>
                  <input
                    type="url"
                    value={trackingUrl}
                    onChange={(e) => setTrackingUrl(e.target.value)}
                    placeholder="https://track..."
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!trackingNumber.trim()) {
                    toast.error('Please enter an AWB / tracking number.');
                    return;
                  }
                  updateStatusMutation.mutate({
                    status: 'shipped',
                    courier_partner: courierPartner,
                    tracking_number: trackingNumber,
                    tracking_url: trackingUrl || undefined,
                  });
                }}
                disabled={updateStatusMutation.isPending}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-sm"
              >
                {updateStatusMutation.isPending ? 'Dispatching...' : 'Confirm Dispatch & Mark Shipped'}
              </button>
            </div>
          )}

          {order.status === 'shipped' && (
            <div className="bg-white rounded-2xl border border-emerald-200 p-6 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="font-bold text-sm text-emerald-950 flex items-center gap-2">
                    <Truck className="w-4 h-4 text-emerald-600" />
                    <span>In Transit via {order.courier_partner || 'Courier Partner'}</span>
                  </h3>
                  <p className="text-xs text-gray-600">
                    AWB / Tracking #: <strong className="font-mono text-gray-900">{order.tracking_number}</strong>
                  </p>
                  {order.source === 'flipkart' && order.ekart_last_status && (
                    <p className="text-xs font-semibold text-indigo-800">
                      Live Ekart Milestone: {order.ekart_last_status}
                      {order.ekart_last_city ? ` • ${order.ekart_last_city}` : ''}
                      {order.ekart_last_synced_at
                        ? ` (checked ${new Date(order.ekart_last_synced_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })})`
                        : ''}
                    </p>
                  )}
                  {flipkartEkartUrl && (
                    <p className="text-[11px] text-gray-500">
                      System auto-checks Ekart every hour and marks Delivered automatically once confirmed.
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {order.source === 'flipkart' && order.tracking_number && (
                    <button
                      type="button"
                      onClick={() => syncEkartMutation.mutate()}
                      disabled={syncEkartMutation.isPending}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 text-xs font-bold text-indigo-800 hover:bg-indigo-100 transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncEkartMutation.isPending ? 'animate-spin' : ''}`} />
                      <span>{syncEkartMutation.isPending ? 'Checking...' : 'Check Ekart Now'}</span>
                    </button>
                  )}
                  {flipkartEkartUrl && (
                    <a
                      href={flipkartEkartUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-sm"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Track Live on Ekart</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => updateStatusMutation.mutate({ status: 'delivered' })}
                    disabled={updateStatusMutation.isPending}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors shadow-sm"
                  >
                    {updateStatusMutation.isPending ? 'Updating...' : 'Mark Package as Delivered'}
                  </button>
                </div>
              </div>

              {Array.isArray(order.ekart_tracking_events) && order.ekart_tracking_events.length > 0 && (
                <div className="pt-3 border-t border-emerald-100 space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                    Recent Ekart Tracking History ({order.ekart_tracking_events.length})
                  </span>
                  <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                    {[...order.ekart_tracking_events].reverse().slice(0, 6).map((ev: any, idx: number) => (
                      <div key={idx} className="text-[11px] flex items-center justify-between gap-2 text-gray-700 bg-stone-50 px-2.5 py-1.5 rounded-lg">
                        <span className="font-medium truncate">
                          {ev.statusDetails}{ev.city ? ` (${ev.city})` : ''}
                        </span>
                        <span className="font-mono text-[10px] text-gray-400 shrink-0">
                          {ev.date ? new Date(Number(ev.date)).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {order.status === 'delivered' && (
            <div className="bg-white rounded-2xl border border-emerald-200 p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-bold text-sm text-emerald-950 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Package Marked Delivered</span>
                </h3>
                <p className="text-xs text-gray-600">
                  Delivered{order.delivered_at ? ` on ${new Date(order.delivered_at).toLocaleString('en-IN')}` : ''}. Marked delivered by mistake? Revert back to In Transit or Packed below.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={updateStatusMutation.isPending}
                  onClick={() => {
                    if (window.confirm(`Revert ${order.order_number} from Delivered back to In Transit (Shipped)?`)) {
                      updateStatusMutation.mutate({
                        status: 'shipped',
                        notes: 'Reverted from Delivered back to In Transit by Admin',
                      });
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-xs font-bold text-indigo-800 hover:bg-indigo-100 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Revert to In Transit (Shipped)</span>
                </button>
                <button
                  type="button"
                  disabled={updateStatusMutation.isPending}
                  onClick={() => {
                    if (window.confirm(`Revert ${order.order_number} from Delivered back to Packed?`)) {
                      updateStatusMutation.mutate({
                        status: 'packed',
                        notes: 'Reverted from Delivered back to Packed by Admin',
                      });
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <span>Revert to Packed</span>
                </button>
              </div>
            </div>
          )}

          {/* C. Status Audit History Timeline */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-2xs space-y-4">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#541B2B]" />
              <h2 className="font-bold text-sm text-gray-900">Order Activity &amp; Audit Timeline</h2>
            </div>

            {!order.status_logs || order.status_logs.length === 0 ? (
              <p className="text-xs text-gray-400">No status transitions logged yet.</p>
            ) : (
              <div className="space-y-3">
                {order.status_logs.map((log: any) => (
                  <div
                    key={log.id}
                    className="p-3.5 rounded-xl bg-gray-50/80 border border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-gray-900 capitalize">
                          {String(log.action || log.to_status || '').replace(/_/g, ' ')}
                        </span>
                        {log.user?.name && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-white border border-gray-200 text-gray-600 font-medium">
                            by {log.user.name}
                          </span>
                        )}
                      </div>
                      {log.notes && <p className="text-gray-600">{log.notes}</p>}
                    </div>
                    <span className="text-[11px] font-mono text-gray-400 shrink-0">
                      {new Date(log.created_at).toLocaleString('en-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (4 Cols): Customer, Address, Payment & Shipment Cards */}
        <div className="xl:col-span-4 space-y-5">
          {/* Card 1: Customer Profile & Contact */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#541B2B]" />
                <span>Customer Details</span>
              </span>
              {order.customer_id && (
                <Link
                  to="/admin/customers"
                  className="text-[11px] font-semibold text-[#541B2B] hover:underline flex items-center gap-1"
                >
                  <span>CRM</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              )}
            </div>

            <div className="space-y-1.5">
              <p className="text-base font-bold text-gray-900">{order.customer_name}</p>
              <p className="text-xs font-mono text-gray-600 flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5 text-gray-400" />
                <span>{order.customer_phone}</span>
              </p>
              {order.customer_email && (
                <p className="text-xs text-gray-600 flex items-center gap-1.5 truncate">
                  <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  <span className="truncate">{order.customer_email}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-100">
              <a
                href={`tel:${order.customer_phone}`}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#EA580C] text-white text-xs font-bold hover:bg-orange-700 transition-colors"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Call</span>
              </a>
              <a
                href={`https://wa.me/${whatsappPhone}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Card 2: Shipping Address */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs space-y-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#541B2B]" />
              <span>Shipping &amp; Billing Address</span>
            </span>

            <div className="text-xs text-gray-700 space-y-0.5 leading-relaxed">
              <p className="font-bold text-gray-900">{order.customer_name}</p>
              <p>{order.shipping_address}</p>
              <p className="font-semibold text-gray-900">
                {order.shipping_city}, {order.shipping_state} - {order.shipping_pincode}
              </p>
              <p className="text-gray-400">{order.shipping_country || 'India'}</p>
            </div>
          </div>

          {/* Card 3: Payment & Verification Summary */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs space-y-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-[#541B2B]" />
              <span>Payment &amp; Verification</span>
            </span>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-gray-500">Payment Mode</span>
                <span className="font-bold uppercase text-gray-900">
                  {(order.payment_method || 'UPI').replace('_', ' ')}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-gray-500">Payment Status</span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${
                    order.payment_status === 'verified'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {order.payment_status === 'verified' ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <Clock className="w-3 h-3" />
                  )}
                  <span className="uppercase">{order.payment_status}</span>
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-gray-500">UTR / Ref ID</span>
                <span className="font-mono font-semibold text-gray-900">
                  {order.payment_reference_id || '—'}
                </span>
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-gray-100">
                <span className="text-gray-500">Call Verification</span>
                <span className={`font-bold text-[11px] ${order.call_verified ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {order.call_verified ? 'Verified' : 'Pending Call'}
                </span>
              </div>

              {order.call_verifier?.name && (
                <p className="text-[11px] text-gray-400">
                  Verified by {order.call_verifier.name}
                </p>
              )}
            </div>
          </div>

          {/* Card 4: Courier & Shipment Details */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#541B2B]" />
                <span>Shipment &amp; Logistics</span>
              </span>
              {!isEditingTracking && (
                <button
                  type="button"
                  onClick={() => {
                    setCourierPartner(order.courier_partner || (order.source === 'flipkart' ? 'Ekart Logistics' : 'Delhivery'));
                    setTrackingNumber(order.tracking_number || '');
                    setTrackingUrl(order.tracking_url || '');
                    setIsEditingTracking(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-[11px] font-bold text-[#541B2B] transition-colors"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>Edit Tracking</span>
                </button>
              )}
            </div>

            {isEditingTracking ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateTrackingMutation.mutate({
                    courier_partner: courierPartner.trim(),
                    tracking_number: trackingNumber.trim(),
                    tracking_url: trackingUrl.trim(),
                  });
                }}
                className="space-y-3 p-3.5 rounded-xl bg-stone-50 border border-stone-200"
              >
                <div>
                  <label className="text-[11px] font-semibold text-gray-600 block mb-1">Courier Partner</label>
                  <input
                    type="text"
                    value={courierPartner}
                    onChange={(e) => setCourierPartner(e.target.value)}
                    placeholder="Ekart Logistics / Delhivery"
                    className="w-full px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs focus:outline-none focus:border-[#541B2B]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-gray-600 block mb-1">AWB / Tracking Code</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="Scan or type tracking ID..."
                      className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-gray-200 bg-white font-mono text-xs focus:outline-none focus:border-[#541B2B]"
                    />
                    <button
                      type="button"
                      onClick={() => setWebcamScanMode('edit')}
                      className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-[#541B2B]"
                      title="Scan Tracking Barcode"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-gray-600 block mb-1">Tracking URL (Optional)</label>
                  <input
                    type="url"
                    value={trackingUrl}
                    onChange={(e) => setTrackingUrl(e.target.value)}
                    placeholder={order.source === 'flipkart' ? 'Auto-set to Ekart tracking page' : 'https://...'}
                    className="w-full px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs focus:outline-none focus:border-[#541B2B]"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditingTracking(false)}
                    className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-[11px] font-semibold text-gray-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updateTrackingMutation.isPending}
                    className="px-3.5 py-1.5 rounded-lg bg-[#541B2B] text-white text-[11px] font-bold hover:bg-[#3f1420] disabled:opacity-50"
                  >
                    {updateTrackingMutation.isPending ? 'Saving...' : 'Save Tracking'}
                  </button>
                </div>
              </form>
            ) : (
            <div className="space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-gray-500">Courier Partner</span>
                <span className="font-bold text-gray-900">{order.courier_partner || 'Not assigned'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500">AWB / Tracking #</span>
                <span className="font-mono font-bold text-gray-900">{order.tracking_number || 'Pending'}</span>
              </div>
              {order.packed_at && (
                <div className="flex justify-between items-center">
                  <span className="text-gray-500">Packed At</span>
                  <span className="font-mono text-[11px] text-gray-700">
                    {new Date(order.packed_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                  </span>
                </div>
              )}
              {order.shipped_at && (
                <div className="flex justify-between items-center">
                  <span className="text-gray-500">Shipped At</span>
                  <span className="font-mono text-[11px] text-gray-700">
                    {new Date(order.shipped_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                  </span>
                </div>
              )}
              {order.delivered_at && (
                <div className="flex justify-between items-center">
                  <span className="text-gray-500">Delivered At</span>
                  <span className="font-mono text-[11px] text-emerald-700 font-semibold">
                    {new Date(order.delivered_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                  </span>
                </div>
              )}
            </div>
            )}

            <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <Link
                to={`/verify/invoice/${order.id}`}
                target="_blank"
                className="text-emerald-700 font-semibold hover:underline inline-flex items-center gap-1"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Public Invoice Verify Link</span>
              </Link>
              {flipkartEkartUrl && (
                <a
                  href={flipkartEkartUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-700 font-bold hover:underline inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Ekart Shipment Track</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* MODAL: SHIPPING SLIP PREVIEW (B&W THERMAL / A4)                */}
      {/* ============================================================== */}
      {isPackingSlipOpen && (
        <div className="fixed inset-0 z-60 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-4xl w-full max-h-[92vh] flex flex-col gap-4 shadow-2xl">
            <div className="flex flex-wrap justify-between items-center gap-3 border-b border-gray-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-gray-900">Shipping Slip Preview</h3>
                <p className="text-[11px] text-gray-500">
                  Clean ink-friendly black &amp; white dispatch layout for A4 or thermal printers
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-xl bg-gray-100 p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setSlipFormat('thermal')}
                    className={`px-3 py-1 rounded-lg transition-colors ${
                      slipFormat === 'thermal' ? 'bg-black text-white' : 'text-gray-600 hover:text-black'
                    }`}
                  >
                    Compact Thermal
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlipFormat('a4')}
                    className={`px-3 py-1 rounded-lg transition-colors ${
                      slipFormat === 'a4' ? 'bg-black text-white' : 'text-gray-600 hover:text-black'
                    }`}
                  >
                    A4 Portrait
                  </button>
                </div>

                <button
                  onClick={() => setIsPackingSlipOpen(false)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto bg-stone-100/70 rounded-2xl p-4 sm:p-6">
              <div ref={slipPrintRef}>
                <ShippingSlipDocument order={order} brand={brand} format={slipFormat} />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setIsPackingSlipOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() =>
                  printDocumentElement(slipPrintRef.current, {
                    title: `OROVA-Slip-${order.order_number}`,
                    format: slipFormat === 'thermal' ? 'thermal-80' : 'a4',
                  })
                }
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save {slipFormat === 'thermal' ? 'Thermal Slip' : 'A4 PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: OROVA GST TAX INVOICE PREVIEW (A4 BURGUNDY)            */}
      {/* ============================================================== */}
      {isInvoiceOpen && (
        <div className="fixed inset-0 z-60 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-4xl w-full max-h-[92vh] flex flex-col gap-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-[#541B2B]">
                  OROVA GST Tax Invoice Preview (A4 Portrait)
                </h3>
                <p className="text-[11px] text-gray-500">
                  Official sales tax invoice with HSN breakdown, GSTIN, QR verification &amp; print-ready CSS
                </p>
              </div>
              <button
                onClick={() => setIsInvoiceOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-[#F5EFE5]/60 rounded-2xl p-4 sm:p-6">
              <div ref={invoicePrintRef}>
                <TaxInvoiceDocument order={order} brand={brand} />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setIsInvoiceOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() =>
                  printDocumentElement(invoicePrintRef.current, {
                    title: `${brand.invoice_prefix || 'ORO-INV-'}${(order.order_number || '').replace('ORO-ORD-', '')}`,
                    format: 'a4',
                  })
                }
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#541B2B] text-white text-xs font-bold hover:bg-[#3f1420]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Download A4 PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: CANCEL ORDER & RESTOCK INVENTORY                        */}
      {/* ============================================================== */}
      {isCancelModalOpen && (
        <div className="fixed inset-0 z-60 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-base font-bold text-gray-900">Cancel Order {order.order_number}</h3>
              <button onClick={() => setIsCancelModalOpen(false)} className="text-gray-400 hover:text-black">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-gray-600">
              Cancelling this order will automatically restore all deducted pouch quantities back to your ready-to-sell shelf inventory.
            </p>

            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1.5">Cancellation Reason *</label>
              <textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g., Customer requested cancellation over phone..."
                className="w-full p-3 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50"
              >
                Keep Order
              </button>
              <button
                type="button"
                disabled={updateStatusMutation.isPending}
                onClick={() => {
                  if (!cancelReason.trim()) {
                    toast.error('Please enter a cancellation reason.');
                    return;
                  }
                  updateStatusMutation.mutate({
                    status: 'cancelled',
                    cancel_reason: cancelReason.trim(),
                  });
                }}
                className="px-5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-50"
              >
                {updateStatusMutation.isPending ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Return Inspection & Inventory Split Modal */}
      {isReturnModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-orange-600" />
                  <span>Process Return &amp; Inspect Pouches</span>
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Split returned pouches between <strong>Sealed Restock</strong> (returns to shelf) and <strong>Damaged / Opened</strong> (write-off).
                </p>
              </div>
              <button type="button" onClick={() => setIsReturnModalOpen(false)} className="p-1.5 rounded-lg hover:bg-gray-100">
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Return Type *</label>
                  <select
                    value={returnType}
                    onChange={(e) => setReturnType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold bg-white"
                  >
                    <option value="customer_return">Customer Return</option>
                    <option value="courier_rto">Courier RTO (Undelivered)</option>
                    <option value="flipkart_return">Flipkart Return (RTO / SPF)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Refund Status</label>
                  <select
                    value={refundStatus}
                    onChange={(e) => setRefundStatus(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold bg-white"
                  >
                    <option value="none">No Refund Required</option>
                    <option value="pending">Pending Refund</option>
                    <option value="refunded">Refunded</option>
                    <option value="partial_refund">Partial Refund</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Refund Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Return Shipping / RTO Loss (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={returnShippingLoss}
                    onChange={(e) => setReturnShippingLoss(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">Return Reason *</label>
                <input
                  type="text"
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder="e.g., Customer refused COD / Damaged parcel / Quality complaint..."
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>

              {/* Per-Item Inspection Split */}
              <div className="space-y-2.5 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#541B2B]">
                    Pouch Inspection Split ({order.items?.length || 0} items)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const next: typeof returnItemSplits = {};
                        (order.items || []).forEach((it: any) => {
                          next[it.id] = { restock_qty: Number(it.quantity || 0), damaged_qty: 0, notes: '' };
                        });
                        setReturnItemSplits(next);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold hover:bg-emerald-100"
                    >
                      All Sealed → Restock
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next: typeof returnItemSplits = {};
                        (order.items || []).forEach((it: any) => {
                          next[it.id] = { restock_qty: 0, damaged_qty: Number(it.quantity || 0), notes: '' };
                        });
                        setReturnItemSplits(next);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold hover:bg-rose-100"
                    >
                      All Damaged → Write Off
                    </button>
                  </div>
                </div>

                {(order.items || []).map((it: any) => {
                  const split = returnItemSplits[it.id] || { restock_qty: 0, damaged_qty: 0, notes: '' };
                  const orderedQty = Number(it.quantity || 0);
                  const overLimit = split.restock_qty + split.damaged_qty > orderedQty;
                  return (
                    <div
                      key={it.id}
                      className={`p-3.5 rounded-2xl border space-y-2.5 ${
                        overLimit ? 'border-rose-400 bg-rose-50' : 'border-gray-200 bg-stone-50/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-gray-900">{it.product_name}</p>
                          <p className="text-[11px] text-gray-500">
                            {it.variant_name || it.sku} • Shipped: <strong>{orderedQty}</strong> pouches
                          </p>
                        </div>
                        {overLimit && (
                          <span className="text-[10px] font-bold text-rose-700 bg-white px-2 py-0.5 rounded border border-rose-200">
                            Exceeds {orderedQty}!
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-semibold text-emerald-700 block mb-1">
                            Sealed → Restock (+Shelf)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max={orderedQty}
                            value={split.restock_qty}
                            onChange={(e) => {
                              const val = Math.max(0, parseInt(e.target.value || '0', 10) || 0);
                              setReturnItemSplits((prev) => ({
                                ...prev,
                                [it.id]: { ...split, restock_qty: val },
                              }));
                            }}
                            className="w-full px-3 py-1.5 rounded-xl border border-emerald-200 bg-white text-xs font-mono font-bold text-emerald-800"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-rose-700 block mb-1">
                            Damaged / Opened (Write-off)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max={orderedQty}
                            value={split.damaged_qty}
                            onChange={(e) => {
                              const val = Math.max(0, parseInt(e.target.value || '0', 10) || 0);
                              setReturnItemSplits((prev) => ({
                                ...prev,
                                [it.id]: { ...split, damaged_qty: val },
                              }));
                            }}
                            className="w-full px-3 py-1.5 rounded-xl border border-rose-200 bg-white text-xs font-mono font-bold text-rose-800"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">Inspection Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={returnNotes}
                  onChange={(e) => setReturnNotes(e.target.value)}
                  placeholder="Condition upon opening parcel, courier remarks..."
                  className="w-full p-2.5 rounded-xl border border-gray-200 text-xs"
                />
              </div>

              {(() => {
                const sumRestock = Object.values(returnItemSplits).reduce((s, x) => s + Number(x.restock_qty || 0), 0);
                const sumDamaged = Object.values(returnItemSplits).reduce((s, x) => s + Number(x.damaged_qty || 0), 0);
                return (
                  <div className="p-3 rounded-xl bg-[#F5EFE5] border border-[#E6DDD0] text-xs font-semibold text-[#541B2B]">
                    Inventory Summary: Will add <strong>+{sumRestock} pouches</strong> back to Ready Shelf and log{' '}
                    <strong>{sumDamaged} pouches</strong> as Damaged Write-off.
                  </div>
                );
              })()}
            </div>

            <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-2 shrink-0 bg-gray-50/50">
              <button
                type="button"
                onClick={() => setIsReturnModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processReturnMutation.isPending}
                onClick={() => {
                  if (!returnReason.trim()) {
                    toast.error('Please enter the return reason.');
                    return;
                  }
                  const itemsPayload = (order.items || []).map((it: any) => {
                    const split = returnItemSplits[it.id] || { restock_qty: 0, damaged_qty: 0, notes: '' };
                    return {
                      order_item_id: it.id,
                      restock_qty: Number(split.restock_qty || 0),
                      damaged_qty: Number(split.damaged_qty || 0),
                      notes: split.notes || undefined,
                    };
                  });
                  processReturnMutation.mutate({
                    return_type: returnType,
                    return_reason: returnReason.trim(),
                    return_notes: returnNotes.trim() || undefined,
                    refund_status: refundStatus,
                    refund_amount: Number(refundAmount || 0),
                    return_shipping_loss: Number(returnShippingLoss || 0),
                    items: itemsPayload,
                  });
                }}
                className="px-5 py-2 rounded-xl bg-[#541B2B] text-white text-xs font-bold hover:bg-[#3f1420] disabled:opacity-50"
              >
                {processReturnMutation.isPending ? 'Processing Return...' : 'Confirm Return & Update Stock'}
              </button>
            </div>
          </div>
        </div>
      )}

      <BarcodeScanModal
        isOpen={Boolean(webcamScanMode)}
        title={
          webcamScanMode === 'pack'
            ? 'Scan Label Tracking Barcode (Pack)'
            : webcamScanMode === 'edit'
            ? 'Scan Updated Tracking Code'
            : 'Scan AWB / Tracking Barcode'
        }
        onClose={() => setWebcamScanMode(null)}
        onDetected={(val) => {
          setTrackingNumber(val);
          toast.success(`Scanned Tracking ID: ${val}`);
          setWebcamScanMode(null);
        }}
      />
    </div>
  );
}
