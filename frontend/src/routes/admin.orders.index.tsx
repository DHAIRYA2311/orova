import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { settingsApi } from '@/api/settings';
import { useState, useMemo, useRef } from 'react';
import { ShippingSlipDocument } from '@/components/print/ShippingSlipDocument';
import { TaxInvoiceDocument } from '@/components/print/TaxInvoiceDocument';
import { printDocumentElement } from '@/lib/printDocument';
import { CustomSelect } from '@/components/CustomSelect';
import { FlipkartCsvImportModal } from '@/components/admin/FlipkartCsvImportModal';
import { FlipkartPdfImportModal } from '@/components/admin/FlipkartPdfImportModal';
import { BarcodeScanModal } from '@/components/admin/BarcodeScanModal';
import { 
  ShoppingCart, 
  Plus, 
  Search, 
  Filter, 
  Download, 
  RefreshCw, 
  PhoneCall, 
  CheckCircle2, 
  Clock, 
  Package, 
  Truck, 
  AlertCircle, 
  Eye, 
  X, 
  Check, 
  AlertTriangle, 
  Printer, 
  FileText, 
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  User,
  MapPin,
  QrCode,
  DollarSign,
  Ban,
  FileSpreadsheet
} from 'lucide-react';
import { toast } from 'sonner';

export const Route = createFileRoute('/admin/orders/')({
  component: AdminOrdersPage,
});

type OrderStatus = 'all' | 'pending_verification' | 'confirmed' | 'packed' | 'shipped' | 'delivered' | 'returned' | 'cancelled';

function getFlipkartEkartTrackUrl(order: any): string | null {
  if (order?.source !== 'flipkart' || order?.status !== 'shipped') return null;
  const awb = String(order?.tracking_number || '').trim();
  if (!awb) return null;
  return `https://ekartlogistics.com/ekartlogistics-web/shipmenttrack/${encodeURIComponent(awb)}`;
}

function AdminOrdersPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  
  // Settings for Invoices & Slips
  const { data: brandSettings } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: settingsApi.getAdminSettings,
  });
  const brand = brandSettings?.settings || {};

  // State
  const [activeTab, setActiveTab] = useState<OrderStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'web_store' | 'flipkart' | 'b2b_manual'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isFlipkartCsvOpen, setIsFlipkartCsvOpen] = useState(false);
  const [isFlipkartPdfOpen, setIsFlipkartPdfOpen] = useState(false);
  const [isDispatchDeskOpen, setIsDispatchDeskOpen] = useState(false);

  const openSavedFlipkartPdf = async (orderId: number, type: 'label' | 'invoice' | 'combined', download = false) => {
    try {
      const res = await axios.get(`/api/admin/orders/${orderId}/flipkart-pdf?type=${type}${download ? '&download=1' : ''}`, {
        responseType: 'blob',
      });
      const blobUrl = URL.createObjectURL(res.data);
      if (download) {
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `flipkart-${type}-${orderId}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
      } else {
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not load Flipkart PDF.');
    }
  };
  const [isWebcamScannerOpen, setIsWebcamScannerOpen] = useState(false);
  const [dispatchCodeInput, setDispatchCodeInput] = useState('');
  const [dispatchCourier, setDispatchCourier] = useState('Delhivery');
  const [pendingMatchCode, setPendingMatchCode] = useState<string | null>(null);
  const [matchCandidates, setMatchCandidates] = useState<any[]>([]);
  const [matchSearch, setMatchSearch] = useState('');
  const [sessionDispatches, setSessionDispatches] = useState<{ orderNumber: string; customerName: string; tracking: string; status: string; time: string }[]>([]);
  const dispatchInputRef = useRef<HTMLInputElement>(null);
  const [isPackingSlipOpen, setIsPackingSlipOpen] = useState(false);
  const [isInvoiceOpen, setIsInvoiceOpen] = useState(false);
  const [printOrder, setPrintOrder] = useState<any | null>(null);
  const [slipFormat, setSlipFormat] = useState<'thermal' | 'a4'>('thermal');
  const slipPrintRef = useRef<HTMLDivElement>(null);
  const invoicePrintRef = useRef<HTMLDivElement>(null);

  // Manual Order Form State (B2B, Flipkart Marketplace, Phone)
  const [b2bForm, setB2bForm] = useState({
    source: 'flipkart',
    external_order_id: '',
    external_order_item_id: '',
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    shipping_address: '',
    shipping_city: '',
    shipping_state: '',
    shipping_pincode: '',
    shipping_charge: '0',
    discount_amount: '0',
    marketplace_fee: '0',
    courier_partner: 'Ekart Logistics',
    tracking_number: '',
    payment_method: 'marketplace_prepaid',
    payment_status: 'verified',
    payment_reference_id: '',
    auto_confirm: true,
    admin_notes: '',
  });
  const [b2bItems, setB2bItems] = useState<Array<{ product_variant_id: number; quantity: number; unit_price: number }>>([]);

  // 1. Fetch Orders Query
  const { data: ordersData, isLoading, refetch } = useQuery({
    queryKey: ['admin-orders', activeTab, sourceFilter, searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (activeTab !== 'all') params.append('status', activeTab);
      if (sourceFilter !== 'all') params.append('source', sourceFilter);
      if (searchQuery) params.append('search', searchQuery);
      params.append('per_page', '50');
      const res = await axios.get(`/api/admin/orders?${params.toString()}`);
      return res.data;
    },
  });

  // 2. Fetch Products/Variants for Manual Order Creation
  const { data: productsData } = useQuery({
    queryKey: ['admin-products-for-orders'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/products?per_page=100');
      return res.data;
    },
  });

  const allVariants = useMemo(() => {
    const prods = productsData?.products?.data || productsData?.products || productsData?.data || [];
    const list: any[] = [];
    prods.forEach((p: any) => {
      if (p.variants && p.variants.length > 0) {
        p.variants.forEach((v: any) => {
          list.push({
            ...v,
            product_name: p.name,
            displayName: `${p.name} — ${v.name || `${v.weight_grams}g Pouch`} (₹${v.selling_price}) • Stock: ${v.stock_quantity}`,
          });
        });
      }
    });
    return list;
  }, [productsData]);

  const orders = ordersData?.orders?.data || [];
  const metrics = ordersData?.metrics || {
    total_orders: 0,
    pending_verification: 0,
    confirmed: 0,
    packed: 0,
    shipped: 0,
    delivered: 0,
    returned: 0,
    cancelled: 0,
    today_orders_count: 0,
    today_sales_value: 0,
  };

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: any }) => {
      const res = await axios.patch(`/api/admin/orders/${id}/status`, payload);
      return res.data;
    },
    onSuccess: (data: any) => {
      toast.success(data.message || "Status updated!");
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to update status.");
    },
  });

  const createB2bOrderMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.post('/api/admin/orders', payload);
      return res.data;
    },
    onSuccess: (data: any) => {
      toast.success(data.message || "B2B order created!");
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      setIsCreateModalOpen(false);
      setB2bItems([]);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to create order.");
    },
  });

  const scanDispatchMutation = useMutation({
    mutationFn: async (payload: { code: string; order_id?: number; courier_partner?: string }) => {
      const res = await axios.post('/api/admin/orders/scan-dispatch', payload);
      return res.data;
    },
    onSuccess: (res: any) => {
      if (res?.status === 'dispatched' && res?.order) {
        toast.success(res.message || `Dispatched ${res.order.order_number}`);
        setSessionDispatches((prev) => [
          {
            orderNumber: res.order.order_number,
            customerName: res.order.customer_name || 'Buyer',
            tracking: res.order.tracking_number || '—',
            status: 'Dispatched',
            time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          },
          ...prev.slice(0, 14),
        ]);
        setDispatchCodeInput('');
        setPendingMatchCode(null);
        setMatchCandidates([]);
        setMatchSearch('');
        queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
        window.setTimeout(() => dispatchInputRef.current?.focus(), 60);
      } else if (res?.status === 'already_processed') {
        toast.info(res.message || 'Order is already dispatched/delivered.');
        setDispatchCodeInput('');
        window.setTimeout(() => dispatchInputRef.current?.focus(), 60);
      } else if (res?.status === 'needs_order_match') {
        setPendingMatchCode(res.scanned_code);
        setMatchCandidates(res.candidates || []);
        setMatchSearch('');
      }
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Scan dispatch failed.');
      window.setTimeout(() => dispatchInputRef.current?.focus(), 60);
    },
  });

  const syncEkartMutation = useMutation({
    mutationFn: async () => {
      const res = await axios.post('/api/admin/orders/sync-ekart');
      return res.data;
    },
    onSuccess: (res: any) => {
      toast.success(res?.message || 'Ekart shipment check finished.');
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to sync Ekart statuses.');
    },
  });

  // Export CSV
  const handleExportCSV = () => {
    if (orders.length === 0) {
      toast.error("No orders to export.");
      return;
    }

    const headers = ["Order Number", "Date", "Customer Name", "Phone", "City", "State", "Items Count", "Subtotal", "Shipping", "Total", "Payment Status", "Call Verified", "Order Status", "Courier", "Tracking No"];
    const rows = orders.map((o: any) => [
      o.order_number,
      new Date(o.created_at).toLocaleDateString(),
      `"${o.customer_name}"`,
      o.customer_phone,
      `"${o.shipping_city}"`,
      `"${o.shipping_state}"`,
      o.items?.length || 0,
      o.items_subtotal,
      o.shipping_charge,
      o.total_amount,
      o.payment_status,
      o.call_verified ? "Yes" : "No",
      o.status,
      o.courier_partner || "",
      o.tracking_number || ""
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r: any) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `orova_orders_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      
      {/* 1. Header & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-gray-900">
              Orders &amp; Fulfillment Engine
            </h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
              Phase 5
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Phone call confirmation, UPI QR payment verification, automatic shelf stock deduction, and express courier packaging.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs"
            title="Refresh Orders"
          >
            <RefreshCw className="w-3.5 h-3.5 text-gray-400" />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-gray-400" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => syncEkartMutation.mutate()}
            disabled={syncEkartMutation.isPending}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-xs font-bold text-indigo-800 hover:bg-indigo-100 transition-colors shadow-2xs disabled:opacity-50"
            title="Check Ekart live status for all shipped Flipkart orders"
          >
            <Truck className={`w-3.5 h-3.5 ${syncEkartMutation.isPending ? 'animate-pulse' : ''}`} />
            <span>{syncEkartMutation.isPending ? 'Syncing Ekart...' : 'Sync Ekart'}</span>
          </button>

          <button
            onClick={() => {
              setDispatchCodeInput('');
              setPendingMatchCode(null);
              setMatchCandidates([]);
              setIsDispatchDeskOpen(true);
              window.setTimeout(() => dispatchInputRef.current?.focus(), 100);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-orange-200 bg-orange-50 text-xs font-bold text-orange-800 hover:bg-orange-100 transition-colors shadow-2xs"
          >
            <QrCode className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>Scan / Enter Dispatch</span>
          </button>

          <button
            onClick={() => setIsFlipkartPdfOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors shadow-sm"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Import Flipkart PDF</span>
          </button>

          <button
            onClick={() => setIsFlipkartCsvOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors shadow-2xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Import Flipkart CSV</span>
          </button>

          <button
            onClick={() => {
              setB2bItems([]);
              setIsCreateModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800 transition-all shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>+ New Flipkart / Manual Order</span>
          </button>
        </div>
      </div>

      {/* 2. Top Statistics Row */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-gray-100">
        
        {/* Metric 1: Pending Phone Call & UPI Verification (Amber Highlight) */}
        <div className="px-4 py-2 first:pl-0">
          <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
            <span>Needs Call &amp; UPI Verification</span>
            <PhoneCall className="w-3.5 h-3.5 text-[#EA580C]" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2 flex items-baseline gap-2">
            <span>{metrics.pending_verification}</span>
            {metrics.pending_verification > 0 && (
              <span className="text-xs font-semibold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full animate-pulse">
                Action Required
              </span>
            )}
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            Call customer to verify payment &amp; confirm
          </p>
        </div>

        {/* Metric 2: Ready to Pack */}
        <div className="px-4 py-2">
          <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
            <span>Confirmed &amp; Ready to Pack</span>
            <Package className="w-3.5 h-3.5 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-blue-600 mt-2">
            {metrics.confirmed}
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            Shelf stock deducted • Ready for parcel box
          </p>
        </div>

        {/* Metric 3: Packed & In Transit */}
        <div className="px-4 py-2">
          <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
            <span>Packed &amp; In Transit</span>
            <Truck className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-indigo-600 mt-2 flex items-baseline gap-2">
            <span>{metrics.packed + metrics.shipped}</span>
            <span className="text-[11px] text-gray-400">({metrics.packed} packed, {metrics.shipped} in transit)</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            Express courier logistics tracking
          </p>
        </div>

        {/* Metric 4: Today's Sales Value */}
        <div className="px-4 py-2">
          <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
            <span>Today's Sales Value</span>
            <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-600 mt-2">
            ₹{Number(metrics.today_sales_value || 0).toLocaleString()}
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            {metrics.today_orders_count} orders created today
          </p>
        </div>

      </div>

      {/* 3. Status Filter Tabs & Search Bar */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-4 shadow-2xs space-y-4">
        
        {/* Tabs Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar border-b border-gray-100 text-xs">
          {[
            { id: 'all', label: 'All Orders', count: metrics.total_orders },
            { id: 'pending_verification', label: 'Needs Call & UPI', count: metrics.pending_verification, highlight: true },
            { id: 'confirmed', label: 'Confirmed (Ready to Pack)', count: metrics.confirmed },
            { id: 'packed', label: 'Packed', count: metrics.packed },
            { id: 'shipped', label: 'Shipped', count: metrics.shipped },
            { id: 'delivered', label: 'Delivered', count: metrics.delivered },
            { id: 'returned', label: 'Returned', count: metrics.returned || 0 },
            { id: 'cancelled', label: 'Cancelled', count: metrics.cancelled },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as OrderStatus)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-semibold whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-neutral-900 text-white shadow-2xs'
                    : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  isActive 
                    ? 'bg-neutral-700 text-white' 
                    : tab.highlight && tab.count > 0
                    ? 'bg-orange-100 text-[#EA580C] font-bold'
                    : 'bg-gray-100 text-gray-600'
                }`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Channel Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by Order #, Flipkart OD#, AWB, Customer Name, Mobile, UTR, or City..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 bg-white text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-black"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-xs shrink-0 overflow-x-auto">
            {[
              { id: 'all', label: 'All Channels' },
              { id: 'web_store', label: `Web (${metrics.channel_counts?.web_store ?? 0})` },
              { id: 'flipkart', label: `Flipkart (${metrics.channel_counts?.flipkart ?? 0})` },
              { id: 'b2b_manual', label: `B2B / Manual (${metrics.channel_counts?.b2b_manual ?? 0})` },
            ].map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSourceFilter(ch.id as any)}
                className={`px-3 py-2 rounded-xl font-semibold whitespace-nowrap border transition-colors ${
                  sourceFilter === ch.id
                    ? ch.id === 'flipkart'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-[#541B2B] text-white border-[#541B2B]'
                    : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                }`}
              >
                {ch.label}
              </button>
            ))}
          </div>
        </div>

      </div>

      {/* 4. Orders Data Table */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/50 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                <th className="py-3 px-4">Order Details</th>
                <th className="py-3 px-4">Customer &amp; Phone</th>
                <th className="py-3 px-4">Pouch Items</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Payment &amp; UTR</th>
                <th className="py-3 px-4">Call Verification</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-gray-300 mb-2" />
                    <span>Loading orders...</span>
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-400">
                    <ShoppingCart className="w-8 h-8 mx-auto text-gray-300 mb-2" />
                    <p className="font-semibold text-gray-700">No orders found</p>
                    <p className="text-[11px] mt-0.5">Try selecting a different filter tab or placing a test order.</p>
                  </td>
                </tr>
              ) : (
                orders.map((o: any) => {
                  return (
                    <tr 
                      key={o.id} 
                      className="hover:bg-gray-50/80 transition-colors group cursor-pointer"
                      onClick={() => navigate({ to: '/admin/orders/$id', params: { id: String(o.id) } })}
                    >
                      {/* Order Details */}
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-bold text-gray-900 group-hover:text-[#EA580C] transition-colors">
                            {o.order_number}
                          </span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            o.source === 'flipkart'
                              ? 'bg-blue-100 text-blue-800 border border-blue-200'
                              : o.source === 'b2b_manual'
                              ? 'bg-purple-100 text-purple-700'
                              : o.source === 'phone' || o.source === 'whatsapp'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-gray-100 text-gray-600'
                          }`}>
                            {o.source === 'flipkart'
                              ? 'Flipkart'
                              : o.source === 'b2b_manual'
                              ? 'B2B'
                              : o.source === 'phone'
                              ? 'Phone'
                              : o.source === 'whatsapp'
                              ? 'WhatsApp'
                              : 'Web Store'}
                          </span>
                        </div>
                        {o.external_order_id && (
                          <div className="text-[10px] font-mono font-semibold text-blue-700 mt-0.5">
                            FK ID: {o.external_order_id}
                          </div>
                        )}
                        <div className="text-[11px] text-gray-400 mt-0.5">
                          {new Date(o.created_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at {new Date(o.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}
                        </div>
                      </td>

                      {/* Customer & Phone */}
                      <td className="py-4 px-4" onClick={(e) => e.stopPropagation()}>
                        <p className="font-bold text-gray-900">{o.customer_name}</p>
                        <a 
                          href={`tel:${o.customer_phone}`} 
                          className="text-[11px] font-mono text-[#EA580C] font-semibold hover:underline inline-flex items-center gap-1 mt-0.5"
                          title="Click to dial customer"
                        >
                          <PhoneCall className="w-3 h-3" />
                          <span>{o.customer_phone}</span>
                        </a>
                        <p className="text-[10px] text-gray-400 mt-0.5">{o.shipping_city}, {o.shipping_state}</p>
                      </td>

                      {/* Items */}
                      <td className="py-4 px-4">
                        <div className="max-w-[220px]">
                          {o.items?.map((it: any, idx: number) => (
                            <div key={idx} className="truncate text-[11px] text-gray-700">
                              <strong>{it.quantity}x</strong> {it.product_name} <span className="text-gray-400">({it.variant_name})</span>
                            </div>
                          ))}
                          {o.items?.length > 2 && (
                            <span className="text-[10px] text-gray-400 italic">+{o.items.length - 2} more items</span>
                          )}
                        </div>
                      </td>

                      {/* Amount */}
                      <td className="py-4 px-4">
                        <span className="font-mono font-bold text-gray-900 text-sm">
                          ₹{Number(o.total_amount).toFixed(2)}
                        </span>
                        <div className="text-[10px] text-gray-400">
                          {Number(o.marketplace_fee || 0) > 0
                            ? `Fee: -₹${Number(o.marketplace_fee).toFixed(0)} • Net: ₹${Number(o.net_settlement_amount ?? (Number(o.total_amount) - Number(o.marketplace_fee))).toFixed(0)}`
                            : Number(o.shipping_charge) === 0
                            ? 'Free Shipping'
                            : `+₹${o.shipping_charge} Delivery`}
                        </div>
                      </td>

                      {/* Payment Status & UTR */}
                      <td className="py-4 px-4">
                        {o.payment_status === 'verified' ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold text-[11px] border border-emerald-200">
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>UPI Verified</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold text-[11px] border border-amber-200">
                            <Clock className="w-3 h-3 text-amber-600" />
                            <span>UPI Pending</span>
                          </div>
                        )}

                        {o.payment_reference_id ? (
                          <div className="text-[10px] font-mono text-gray-600 mt-1 truncate max-w-[120px]" title={`UTR: ${o.payment_reference_id}`}>
                            UTR: <strong>{o.payment_reference_id}</strong>
                          </div>
                        ) : (
                          <div className="text-[10px] text-gray-400 mt-1">No UTR yet</div>
                        )}
                      </td>

                      {/* Call Verification */}
                      <td className="py-4 px-4">
                        {o.call_verified ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold text-[11px]">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Call Verified</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold text-[11px] animate-pulse">
                            <PhoneCall className="w-3 h-3" />
                            <span>Needs Call</span>
                          </div>
                        )}
                      </td>

                      {/* Lifecycle Status Badge */}
                      <td className="py-4 px-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          o.status === 'pending_verification'
                            ? 'bg-amber-100 text-amber-900 border border-amber-200'
                            : o.status === 'confirmed'
                            ? 'bg-blue-100 text-blue-900 border border-blue-200'
                            : o.status === 'packed'
                            ? 'bg-purple-100 text-purple-900 border border-purple-200'
                            : o.status === 'shipped'
                            ? 'bg-indigo-100 text-indigo-900 border border-indigo-200'
                            : o.status === 'delivered'
                            ? 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                            : o.status === 'returned'
                            ? 'bg-orange-100 text-orange-900 border border-orange-200'
                            : 'bg-rose-100 text-rose-900'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${
                            o.status === 'pending_verification' ? 'bg-amber-500' :
                            o.status === 'confirmed' ? 'bg-blue-500' :
                            o.status === 'packed' ? 'bg-purple-500' :
                            o.status === 'shipped' ? 'bg-indigo-500' :
                            o.status === 'delivered' ? 'bg-emerald-500' :
                            o.status === 'returned' ? 'bg-orange-500' : 'bg-rose-500'
                          }`} />
                          <span className="capitalize">{o.status.replace('_', ' ')}</span>
                        </span>
                        {o.source === 'flipkart' && o.ekart_last_status && (
                          <div className="text-[10px] font-medium text-indigo-700 mt-1 max-w-[145px] truncate" title={o.ekart_last_status}>
                            {o.ekart_last_status}{o.ekart_last_city ? ` • ${o.ekart_last_city}` : ''}
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {o.status === 'pending_verification' && (
                            <Link
                              to="/admin/orders/$id"
                              params={{ id: String(o.id) }}
                              className="px-2.5 py-1.5 rounded-xl bg-[#EA580C] text-white text-xs font-bold hover:bg-orange-700 transition-colors shadow-2xs flex items-center gap-1"
                              title="Verify Call & Accept Payment"
                            >
                              <PhoneCall className="w-3 h-3" />
                              <span>Verify Call &amp; Pay</span>
                            </Link>
                          )}

                          {o.status === 'confirmed' && (
                            <button
                              onClick={() => {
                                updateStatusMutation.mutate({
                                  id: o.id,
                                  payload: { status: 'packed' },
                                });
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors shadow-2xs flex items-center gap-1"
                            >
                              <Package className="w-3 h-3" />
                              <span>Mark Packed</span>
                            </button>
                          )}

                          {o.status === 'packed' && (
                            <Link
                              to="/admin/orders/$id"
                              params={{ id: String(o.id) }}
                              className="px-2.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-2xs flex items-center gap-1"
                            >
                              <Truck className="w-3 h-3" />
                              <span>Ship Parcel</span>
                            </Link>
                          )}

                          {(() => {
                            const ekartUrl = getFlipkartEkartTrackUrl(o);
                            if (!ekartUrl) return null;
                            return (
                              <a
                                href={ekartUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold hover:bg-indigo-100 transition-colors shadow-2xs inline-flex items-center gap-1"
                                title={`Track ${o.tracking_number} live on Ekart`}
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Track Ekart</span>
                              </a>
                            );
                          })()}

                          <button
                            onClick={() => {
                              if (o.has_flipkart_combined || o.has_flipkart_label) {
                                openSavedFlipkartPdf(o.id, 'label', false);
                              } else {
                                setPrintOrder(o);
                                setIsPackingSlipOpen(true);
                              }
                            }}
                            className={`p-1.5 rounded-lg transition-colors ${
                              o.has_flipkart_combined || o.has_flipkart_label
                                ? 'text-blue-700 bg-blue-50 hover:bg-blue-100'
                                : 'text-gray-400 hover:text-gray-900 hover:bg-gray-100'
                            }`}
                            title={o.has_flipkart_combined ? 'Flipkart Saved Shipping Label PDF' : 'Shipping Slip'}
                          >
                            <Printer className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => {
                              if (o.has_flipkart_combined || o.has_flipkart_invoice) {
                                openSavedFlipkartPdf(o.id, 'invoice', false);
                              } else {
                                setPrintOrder(o);
                                setIsInvoiceOpen(true);
                              }
                            }}
                            className={`p-1.5 rounded-lg transition-colors ${
                              o.has_flipkart_combined || o.has_flipkart_invoice
                                ? 'text-blue-700 bg-blue-50 hover:bg-blue-100'
                                : 'text-gray-400 hover:text-[#541B2B] hover:bg-[#F5EFE5]'
                            }`}
                            title={o.has_flipkart_combined ? 'Flipkart Saved Invoice PDF' : 'GST Tax Invoice'}
                          >
                            <FileText className="w-4 h-4" />
                          </button>

                          <Link
                            to="/admin/orders/$id"
                            params={{ id: String(o.id) }}
                            className="p-1.5 text-gray-400 hover:text-gray-900 rounded-lg hover:bg-gray-100 transition-colors"
                            title="View Full Order Page"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>
                        </div>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 6. MODAL: CREATE MANUAL B2B WHOLESALE ORDER                    */}
      {/* ============================================================== */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 md:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Create Flipkart / Manual Order</h3>
                <p className="text-xs text-gray-400">Record Flipkart Marketplace sales, B2B wholesale orders, or phone orders with live shelf stock sync.</p>
              </div>
              <button 
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (b2bItems.length === 0) {
                  toast.error("Please add at least one pouch variant.");
                  return;
                }
                createB2bOrderMutation.mutate({
                  ...b2bForm,
                  shipping_charge: parseFloat(b2bForm.shipping_charge) || 0,
                  discount_amount: parseFloat(b2bForm.discount_amount) || 0,
                  marketplace_fee: parseFloat(b2bForm.marketplace_fee) || 0,
                  items: b2bItems,
                });
              }}
              className="space-y-4 text-xs"
            >
              {/* Sales Channel & Marketplace Metadata */}
              <div className="p-3.5 rounded-2xl border border-gray-200 bg-stone-50/70 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-bold text-gray-700">Order Channel *</label>
                    <CustomSelect
                      value={b2bForm.source}
                      onChange={(e) => {
                        const nextSrc = e.target.value;
                        setB2bForm((prev) => ({
                          ...prev,
                          source: nextSrc,
                          courier_partner: nextSrc === 'flipkart' ? 'Ekart Logistics' : prev.courier_partner,
                          payment_method: nextSrc === 'flipkart' ? 'marketplace_prepaid' : 'b2b_credit',
                          payment_status: nextSrc === 'flipkart' ? 'verified' : prev.payment_status,
                        }));
                      }}
                      className="w-full"
                    >
                      <option value="flipkart">Flipkart Marketplace</option>
                      <option value="b2b_manual">B2B / Manual Order</option>
                      <option value="phone">Phone Order</option>
                      <option value="whatsapp">WhatsApp Order</option>
                    </CustomSelect>
                  </div>

                  {b2bForm.source === 'flipkart' && (
                    <div className="space-y-1">
                      <label className="font-bold text-blue-800">Flipkart Order ID (OD...) *</label>
                      <input
                        type="text"
                        required
                        value={b2bForm.external_order_id}
                        onChange={(e) => setB2bForm({ ...b2bForm, external_order_id: e.target.value.trim() })}
                        placeholder="e.g. OD432198765432100000"
                        className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-white font-mono font-semibold text-blue-900 focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  )}
                </div>

                {b2bForm.source === 'flipkart' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="font-semibold text-gray-700">Payment Mode</label>
                      <CustomSelect
                        value={b2bForm.payment_method}
                        onChange={(e) =>
                          setB2bForm({
                            ...b2bForm,
                            payment_method: e.target.value,
                            payment_status: e.target.value === 'cod' ? 'pending' : 'verified',
                          })
                        }
                        className="w-full"
                      >
                        <option value="marketplace_prepaid">Flipkart Prepaid Settlement</option>
                        <option value="cod">Flipkart COD</option>
                      </CustomSelect>
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-gray-700">Courier / Ekart AWB</label>
                      <input
                        type="text"
                        value={b2bForm.tracking_number}
                        onChange={(e) => setB2bForm({ ...b2bForm, tracking_number: e.target.value })}
                        placeholder="Ekart Tracking / AWB"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white font-mono"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-rose-700">Flipkart Commission / Fee (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={b2bForm.marketplace_fee}
                        onChange={(e) => setB2bForm({ ...b2bForm, marketplace_fee: e.target.value })}
                        placeholder="0.00"
                        className="w-full px-3 py-2 rounded-xl border border-rose-200 bg-white font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Customer Info */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    Buyer / Client Name {b2bForm.source !== 'flipkart' && '*'}
                  </label>
                  <input
                    type="text"
                    required={b2bForm.source !== 'flipkart'}
                    value={b2bForm.customer_name}
                    onChange={(e) => setB2bForm({ ...b2bForm, customer_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                    placeholder={b2bForm.source === 'flipkart' ? 'Flipkart Buyer (or leave blank)' : 'e.g. GreenBite Organic Cafe'}
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    Mobile Phone {b2bForm.source !== 'flipkart' ? '*' : '(Optional if masked)'}
                  </label>
                  <input
                    type="tel"
                    required={b2bForm.source !== 'flipkart'}
                    value={b2bForm.customer_phone}
                    onChange={(e) => setB2bForm({ ...b2bForm, customer_phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                    placeholder={b2bForm.source === 'flipkart' ? 'Masked by Flipkart' : '+91 98765 43210'}
                  />
                </div>
              </div>

              {/* Address */}
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">
                  Shipping Address {b2bForm.source !== 'flipkart' && '*'}
                </label>
                <input
                  type="text"
                  required={b2bForm.source !== 'flipkart'}
                  value={b2bForm.shipping_address}
                  onChange={(e) => setB2bForm({ ...b2bForm, shipping_address: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200"
                  placeholder={b2bForm.source === 'flipkart' ? 'Buyer delivery address (optional)' : 'Plot / Street / Building'}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    City {b2bForm.source !== 'flipkart' && '*'}
                  </label>
                  <input
                    type="text"
                    required={b2bForm.source !== 'flipkart'}
                    value={b2bForm.shipping_city}
                    onChange={(e) => setB2bForm({ ...b2bForm, shipping_city: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    State {b2bForm.source !== 'flipkart' && '*'}
                  </label>
                  <input
                    type="text"
                    required={b2bForm.source !== 'flipkart'}
                    value={b2bForm.shipping_state}
                    onChange={(e) => setB2bForm({ ...b2bForm, shipping_state: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    PIN Code {b2bForm.source !== 'flipkart' && '*'}
                  </label>
                  <input
                    type="text"
                    required={b2bForm.source !== 'flipkart'}
                    value={b2bForm.shipping_pincode}
                    onChange={(e) => setB2bForm({ ...b2bForm, shipping_pincode: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                  />
                </div>
              </div>

              {/* Add Variant Items */}
              <div className="p-4 rounded-2xl border border-gray-200 bg-gray-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-gray-900">Add Pouch Products</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (allVariants.length > 0) {
                        const first = allVariants[0];
                        setB2bItems([...b2bItems, { product_variant_id: first.id, quantity: 10, unit_price: Number(first.selling_price) }]);
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-black text-white text-[11px] font-bold"
                  >
                    + Add Product Line
                  </button>
                </div>

                {b2bItems.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2 bg-white p-2.5 rounded-xl border border-gray-200">
                    <CustomSelect
                      value={item.product_variant_id}
                      searchable
                      onChange={(e) => {
                        const vId = parseInt(e.target.value);
                        const v = allVariants.find(x => x.id === vId);
                        const copy = [...b2bItems];
                        copy[idx].product_variant_id = vId;
                        if (v) copy[idx].unit_price = Number(v.selling_price);
                        setB2bItems(copy);
                      }}
                      className="flex-1"
                    >
                      {allVariants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.displayName}
                        </option>
                      ))}
                    </CustomSelect>

                    <input
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) => {
                        const copy = [...b2bItems];
                        copy[idx].quantity = parseInt(e.target.value) || 1;
                        setB2bItems(copy);
                      }}
                      className="w-16 px-2 py-1.5 rounded-lg border border-gray-200 text-xs text-center font-bold"
                      placeholder="Qty"
                    />

                    <input
                      type="number"
                      step="0.01"
                      value={item.unit_price}
                      onChange={(e) => {
                        const copy = [...b2bItems];
                        copy[idx].unit_price = parseFloat(e.target.value) || 0;
                        setB2bItems(copy);
                      }}
                      className="w-20 px-2 py-1.5 rounded-lg border border-gray-200 text-xs text-center font-mono"
                      placeholder="Unit ₹"
                    />

                    <button
                      type="button"
                      onClick={() => setB2bItems(b2bItems.filter((_, i) => i !== idx))}
                      className="p-1 text-gray-400 hover:text-rose-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Options */}
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={b2bForm.auto_confirm}
                    onChange={(e) => setB2bForm({ ...b2bForm, auto_confirm: e.target.checked })}
                    className="rounded border-gray-300 text-[#EA580C]"
                  />
                  <span className="font-semibold text-gray-800">Auto-Confirm &amp; Deduct Shelf Inventory Now</span>
                </label>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 text-gray-500 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createB2bOrderMutation.isPending}
                  className="px-5 py-2.5 rounded-xl bg-black text-white font-bold"
                >
                  {createB2bOrderMutation.isPending ? "Creating..." : "Save Order"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 7. PRINTABLE MODAL: SHIPPING / PACKING SLIP (B&W THERMAL/A4)   */}
      {/* ============================================================== */}
      {isPackingSlipOpen && printOrder && (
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
                <ShippingSlipDocument order={printOrder} brand={brand} format={slipFormat} />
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
                    title: `OROVA-Slip-${printOrder.order_number}`,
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
      {/* 8. PRINTABLE MODAL: OROVA GST TAX INVOICE (A4 BURGUNDY)        */}
      {/* ============================================================== */}
      {isInvoiceOpen && printOrder && (
        <div className="fixed inset-0 z-60 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-4xl w-full max-h-[92vh] flex flex-col gap-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-[#541B2B]">OROVA GST Tax Invoice Preview (A4 Portrait)</h3>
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
                <TaxInvoiceDocument order={printOrder} brand={brand} />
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
                    title: `${brand.invoice_prefix || 'ORO-INV-'}${(printOrder.order_number || '').replace('ORO-ORD-', '')}`,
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

      {/* Modal: Bulk Import Flipkart Orders CSV */}
      <FlipkartCsvImportModal
        isOpen={isFlipkartCsvOpen}
        onClose={() => setIsFlipkartCsvOpen(false)}
        allVariants={allVariants}
      />

      {/* Modal: Auto-Create / Overwrite Order from Flipkart 1-Page Label + Invoice PDF */}
      <FlipkartPdfImportModal
        isOpen={isFlipkartPdfOpen}
        onClose={() => setIsFlipkartPdfOpen(false)}
      />

      {/* Modal: Rapid Web Scan & Manual Dispatch Desk */}
      {isDispatchDeskOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-[#EA580C]" />
                  <span>Rapid Dispatch Desk (Scan or Manual AWB)</span>
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Use a USB/Bluetooth barcode scanner, webcam, or type any Tracking ID / Order # / Flipkart Order ID &amp; press Enter.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDispatchDeskOpen(false)}
                className="p-1.5 rounded-lg hover:bg-gray-100"
              >
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!dispatchCodeInput.trim()) return;
                  scanDispatchMutation.mutate({
                    code: dispatchCodeInput.trim(),
                    courier_partner: dispatchCourier,
                  });
                }}
                className="space-y-3 bg-stone-50/80 p-4 rounded-2xl border border-gray-200"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-gray-600 block mb-1">Courier Partner</label>
                    <input
                      type="text"
                      value={dispatchCourier}
                      onChange={(e) => setDispatchCourier(e.target.value)}
                      placeholder="Delhivery / Ekart / DTDC"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-semibold text-gray-600 block mb-1">
                      Tracking ID / Order # / Flipkart ID (USB Scan or Type + Enter)
                    </label>
                    <div className="flex gap-2">
                      <input
                        ref={dispatchInputRef}
                        type="text"
                        autoFocus
                        value={dispatchCodeInput}
                        onChange={(e) => setDispatchCodeInput(e.target.value)}
                        placeholder="Scan barcode or type AWB / ORD..."
                        className="flex-1 px-3 py-2 rounded-xl border border-gray-300 bg-white font-mono text-xs focus:outline-none focus:border-[#541B2B]"
                      />
                      <button
                        type="button"
                        onClick={() => setIsWebcamScannerOpen(true)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                        title="Scan using PC Webcam"
                      >
                        <QrCode className="w-3.5 h-3.5 text-[#541B2B]" />
                        <span>Cam</span>
                      </button>
                      <button
                        type="submit"
                        disabled={scanDispatchMutation.isPending || !dispatchCodeInput.trim()}
                        className="px-4 py-2 rounded-xl bg-[#541B2B] text-white text-xs font-bold hover:bg-[#3f1420] disabled:opacity-50"
                      >
                        {scanDispatchMutation.isPending ? 'Checking...' : 'Dispatch'}
                      </button>
                    </div>
                  </div>
                </div>
              </form>

              {pendingMatchCode && (
                <div className="rounded-2xl border-2 border-orange-300 bg-orange-50/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-orange-950">
                        New Tracking ID <span className="font-mono bg-white px-2 py-0.5 rounded border border-orange-200">{pendingMatchCode}</span> not attached yet
                      </p>
                      <p className="text-[11px] text-orange-800 mt-0.5">
                        Click the matching Packed or Confirmed order below to assign this Tracking ID &amp; dispatch immediately:
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingMatchCode(null);
                        setMatchCandidates([]);
                      }}
                      className="text-xs font-semibold text-orange-700 hover:underline"
                    >
                      Clear
                    </button>
                  </div>

                  <input
                    type="text"
                    value={matchSearch}
                    onChange={(e) => setMatchSearch(e.target.value)}
                    placeholder="Filter awaiting orders by customer name, phone, city, ORD#..."
                    className="w-full px-3 py-2 rounded-xl border border-orange-200 bg-white text-xs focus:outline-none focus:border-orange-500"
                  />

                  <div className="max-h-56 overflow-y-auto space-y-2">
                    {matchCandidates
                      .filter((c) => {
                        const q = matchSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          c.order_number?.toLowerCase().includes(q) ||
                          c.customer_name?.toLowerCase().includes(q) ||
                          c.customer_phone?.toLowerCase().includes(q) ||
                          c.shipping_city?.toLowerCase().includes(q) ||
                          c.external_order_id?.toLowerCase().includes(q)
                        );
                      })
                      .map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          disabled={scanDispatchMutation.isPending}
                          onClick={() =>
                            scanDispatchMutation.mutate({
                              code: pendingMatchCode,
                              order_id: c.id,
                              courier_partner: dispatchCourier,
                            })
                          }
                          className="w-full text-left p-3 rounded-xl bg-white border border-orange-200 hover:border-[#541B2B] hover:bg-[#F5EFE5]/40 transition-all flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-xs text-gray-900">{c.order_number}</span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                c.status === 'packed' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
                              }`}>
                                {c.status}
                              </span>
                              {c.external_order_id && (
                                <span className="text-[10px] font-mono text-indigo-700">{c.external_order_id}</span>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-gray-800 mt-0.5">
                              {c.customer_name} • {c.shipping_city} ({c.shipping_pincode})
                            </p>
                          </div>
                          <span className="px-3 py-1.5 rounded-lg bg-[#541B2B] text-white text-[11px] font-bold shrink-0">
                            Attach &amp; Dispatch
                          </span>
                        </button>
                      ))}
                    {matchCandidates.length === 0 && (
                      <p className="text-xs text-gray-500 text-center py-4">
                        No Confirmed or Packed orders waiting for dispatch.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {sessionDispatches.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                    Dispatched This Session ({sessionDispatches.length})
                  </h4>
                  <div className="divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden">
                    {sessionDispatches.map((d, i) => (
                      <div key={`${d.orderNumber}-${i}`} className="px-4 py-2.5 bg-white flex items-center justify-between text-xs">
                        <div>
                          <span className="font-mono font-bold text-gray-900">{d.orderNumber}</span>
                          <span className="text-gray-500 ml-2">{d.customerName}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                            {d.tracking}
                          </span>
                          <span className="text-[11px] text-gray-400">{d.time}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <BarcodeScanModal
        isOpen={isWebcamScannerOpen}
        title="Scan Dispatch Tracking Barcode"
        onClose={() => setIsWebcamScannerOpen(false)}
        onDetected={(val) => {
          setIsWebcamScannerOpen(false);
          setDispatchCodeInput(val);
          scanDispatchMutation.mutate({
            code: val,
            courier_partner: dispatchCourier,
          });
        }}
      />

    </div>
  );
}
