import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { useState, useMemo } from 'react';
import {
  Boxes,
  Package,
  Search,
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Flame,
  Archive,
  Edit3,
  Plus,
  Minus,
  ArrowUpRight,
  Calendar,
  Scale,
  Info,
  X,
  Loader2,
  History,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import { CustomSelect } from '@/components/CustomSelect';
import powdersImg from '@/assets/collection-powders.jpg';
import flakesImg from '@/assets/collection-flakes.jpg';
import herbsImg from '@/assets/collection-herbs.jpg';

export const Route = createFileRoute('/admin/inventory/')({
  component: InventoryOverviewPage,
});

interface VariantStockItem {
  id: number;
  name: string;
  sku: string;
  weight_grams: number;
  packaging_type?: string;
  selling_price: number;
  cost_price: number;
  mrp: number;
  stock_quantity: number;
  low_stock_threshold: number;
  shelf_value: number;
  stock_status: 'in_stock' | 'low_stock' | 'out_of_stock';
  is_active: boolean;
}

interface ProductInventoryCard {
  id: number;
  name: string;
  display_name?: string;
  slug: string;
  product_code?: string;
  primary_image?: string | null;
  status: string;
  category?: { id: number; name: string } | null;
  total_pouches: number;
  total_weight_kg: number;
  shelf_value: number;
  cost_value: number;
  stock_health: 'in_stock' | 'low_stock' | 'out_of_stock';
  has_out_of_stock_variant: boolean;
  has_low_stock_variant: boolean;
  latest_batch?: {
    id: number;
    batch_code: string;
    mfd_date?: string | null;
    expiry_date?: string | null;
    is_expiring_soon: boolean;
    is_expired: boolean;
  } | null;
  variants: VariantStockItem[];
}

function getFallbackImage(product: ProductInventoryCard): string {
  const hint = `${product.category?.name || ''} ${product.name || ''}`.toLowerCase();
  if (hint.includes('herb') || hint.includes('methi')) return herbsImg;
  if (hint.includes('powder')) return powdersImg;
  return flakesImg;
}

function InventoryOverviewPage() {
  const queryClient = useQueryClient();
  const [showStats, setShowStats] = useState(true);
  const [viewMode, setViewMode] = useState<'cards' | 'ledger'>('cards');
  const [movementTypeFilter, setMovementTypeFilter] = useState('all');
  const [movementSearch, setMovementSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [healthFilter, setHealthFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'expiring'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Adjust Stock Modal State
  const [adjustModal, setAdjustModal] = useState<{
    product: ProductInventoryCard;
    variant: VariantStockItem;
  } | null>(null);
  const [modalStockQty, setModalStockQty] = useState('');
  const [modalLowThreshold, setModalLowThreshold] = useState('');
  const [modalAdjustNotes, setModalAdjustNotes] = useState('');
  const [updatingVariantId, setUpdatingVariantId] = useState<number | null>(null);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['admin-inventory-overview'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/inventory');
      return res.data;
    },
  });

  const { data: movementsData, isLoading: loadingMovements, refetch: refetchMovements } = useQuery({
    queryKey: ['admin-inventory-movements', movementTypeFilter, movementSearch],
    queryFn: async () => {
      const res = await axios.get('/api/admin/inventory/movements', {
        params: {
          movement_type: movementTypeFilter,
          search: movementSearch.trim() || undefined,
          per_page: 50,
        },
      });
      return res.data;
    },
    enabled: viewMode === 'ledger',
  });
  const movementRows: any[] = movementsData?.movements?.data || movementsData?.movements || [];

  const products: ProductInventoryCard[] = data?.products || [];
  const summary = data?.summary || {
    total_products: 0,
    total_skus: 0,
    total_pouches: 0,
    total_stock_kg: 0,
    total_shelf_value: 0,
    total_cost_value: 0,
    low_stock_skus: 0,
    out_of_stock_skus: 0,
    expiring_soon_products: 0,
    returned_restocked_pouches: 0,
    returned_damaged_pouches: 0,
  };

  const categories = useMemo(() => {
    const names = new Set<string>();
    products.forEach((p) => {
      if (p.category?.name) names.add(p.category.name);
    });
    return Array.from(names).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category?.name !== categoryFilter) {
        return false;
      }

      if (healthFilter === 'in_stock' && p.stock_health !== 'in_stock') return false;
      if (healthFilter === 'low_stock' && !p.has_low_stock_variant && p.stock_health !== 'low_stock') return false;
      if (healthFilter === 'out_of_stock' && !p.has_out_of_stock_variant && p.stock_health !== 'out_of_stock') return false;
      if (healthFilter === 'expiring' && !p.latest_batch?.is_expiring_soon && !p.latest_batch?.is_expired) return false;

      if (!q) return true;

      const matchProduct =
        p.name.toLowerCase().includes(q) ||
        (p.display_name || '').toLowerCase().includes(q) ||
        (p.product_code || '').toLowerCase().includes(q) ||
        (p.latest_batch?.batch_code || '').toLowerCase().includes(q);

      const matchVariant = p.variants.some(
        (v) => v.sku.toLowerCase().includes(q) || v.name.toLowerCase().includes(q)
      );

      return matchProduct || matchVariant;
    });
  }, [products, searchQuery, healthFilter, categoryFilter]);

  const updateStockMutation = useMutation({
    mutationFn: async (payload: { variantId: number; stock_quantity: number; low_stock_threshold?: number; notes?: string }) => {
      setUpdatingVariantId(payload.variantId);
      const res = await axios.patch(`/api/admin/variants/${payload.variantId}/stock`, {
        stock_quantity: payload.stock_quantity,
        low_stock_threshold: payload.low_stock_threshold,
        notes: payload.notes,
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-movements'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-metrics'] });
      toast.success('Shelf stock updated');
      setAdjustModal(null);
      setModalAdjustNotes('');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to update stock');
    },
    onSettled: () => {
      setUpdatingVariantId(null);
    },
  });

  const handleQuickStep = (variant: VariantStockItem, delta: number) => {
    const nextQty = Math.max(0, variant.stock_quantity + delta);
    if (nextQty === variant.stock_quantity) return;
    updateStockMutation.mutate({
      variantId: variant.id,
      stock_quantity: nextQty,
      notes: `Quick adjustment (${delta > 0 ? `+${delta}` : delta} pcs) from Inventory card`,
    });
  };

  const openAdjustModal = (product: ProductInventoryCard, variant: VariantStockItem) => {
    setAdjustModal({ product, variant });
    setModalStockQty(String(variant.stock_quantity));
    setModalLowThreshold(String(variant.low_stock_threshold));
    setModalAdjustNotes('');
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustModal) return;
    const qty = Math.max(0, parseInt(modalStockQty || '0', 10) || 0);
    const threshold = Math.max(0, parseInt(modalLowThreshold || '10', 10) || 0);
    updateStockMutation.mutate({
      variantId: adjustModal.variant.id,
      stock_quantity: qty,
      low_stock_threshold: threshold,
      notes: modalAdjustNotes.trim() || undefined,
    });
  };

  const handleExportCsv = () => {
    const headers = [
      'Product',
      'Product Code',
      'Category',
      'Variant / Pack',
      'SKU',
      'Weight (g)',
      'Shelf Stock (pcs)',
      'Low Threshold',
      'Status',
      'Selling Price (INR)',
      'Shelf Value (INR)',
      'Latest Batch',
      'Expiry Date',
    ];
    const rows: string[][] = [];
    filteredProducts.forEach((p) => {
      p.variants.forEach((v) => {
        rows.push([
          `"${(p.display_name || p.name).replace(/"/g, '""')}"`,
          p.product_code || '',
          `"${p.category?.name || ''}"`,
          `"${v.name.replace(/"/g, '""')}"`,
          v.sku,
          String(v.weight_grams),
          String(v.stock_quantity),
          String(v.low_stock_threshold),
          v.stock_status,
          String(v.selling_price),
          String(v.shelf_value),
          p.latest_batch?.batch_code || '',
          p.latest_batch?.expiry_date || '',
        ]);
      });
    });

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orova-inventory-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Inventory stock CSV downloaded');
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Inventory &amp; Product Stock</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Live shelf inventory card per product with variant pouch quantities, reorder alerts &amp; instant stock adjustments
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 rounded-xl bg-gray-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'cards' ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Boxes className="w-3.5 h-3.5" />
              <span>Shelf Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('ledger')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'ledger' ? 'bg-black text-white shadow-2xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Stock Ledger</span>
            </button>
          </div>

          <button
            onClick={() => (viewMode === 'ledger' ? refetchMovements() : refetch())}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 shadow-2xs transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 shadow-2xs transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-gray-500" />
            <span>Export CSV</span>
          </button>

          <Link
            to="/admin/inventory/raw-materials"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 shadow-2xs transition-colors"
          >
            <Archive className="w-3.5 h-3.5 text-emerald-600" />
            <span>Raw Materials</span>
          </Link>

          <Link
            to="/admin/inventory/batches"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800 transition-all shadow-sm"
          >
            <Flame className="w-3.5 h-3.5 text-orange-400" />
            <span>Pack Batch</span>
          </Link>
        </div>
      </div>

      {/* KPI Summary Strip */}
      {showStats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
            <div className="flex items-center justify-between text-xs text-gray-500 font-medium mb-2">
              <span className="flex items-center gap-1.5">
                Total Finished Pouches
                <Info className="w-3 h-3 text-gray-400" />
              </span>
              <Boxes className="w-4 h-4 text-[#EA580C]" />
            </div>
            <div className="text-2xl font-bold text-gray-900 font-mono">
              {Number(summary.total_pouches || 0).toLocaleString('en-IN')} pcs
            </div>
            <p className="text-[11px] text-emerald-600 font-medium mt-1.5">
              {summary.total_stock_kg} kg net weight across {summary.total_products} products ({summary.total_skus} SKUs)
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
            <div className="flex items-center justify-between text-xs text-gray-500 font-medium mb-2">
              <span className="flex items-center gap-1.5">
                Shelf Retail Valuation
                <Info className="w-3 h-3 text-gray-400" />
              </span>
              <Package className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900 font-mono">
              ₹{Number(summary.total_shelf_value || 0).toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-gray-500 font-medium mt-1.5">
              COGS Value: <span className="text-gray-800 font-semibold">₹{Number(summary.total_cost_value || 0).toLocaleString('en-IN')}</span>
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
            <div className="flex items-center justify-between text-xs text-gray-500 font-medium mb-2">
              <span className="flex items-center gap-1.5">
                Low Stock SKUs
                <Info className="w-3 h-3 text-gray-400" />
              </span>
              <AlertTriangle className="w-4 h-4 text-amber-500" />
            </div>
            <div className={`text-2xl font-bold font-mono ${summary.low_stock_skus > 0 ? 'text-amber-600' : 'text-gray-900'}`}>
              {String(summary.low_stock_skus || 0).padStart(2, '0')} SKUs
            </div>
            <p className="text-[11px] text-amber-600 font-medium mt-1.5">
              {summary.low_stock_skus > 0 ? 'At or below reorder threshold' : 'All active SKUs well stocked'}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
            <div className="flex items-center justify-between text-xs text-gray-500 font-medium mb-2">
              <span className="flex items-center gap-1.5">
                Out of Stock SKUs
                <Info className="w-3 h-3 text-gray-400" />
              </span>
              <XCircle className="w-4 h-4 text-rose-500" />
            </div>
            <div className={`text-2xl font-bold font-mono ${summary.out_of_stock_skus > 0 ? 'text-rose-600' : 'text-gray-900'}`}>
              {String(summary.out_of_stock_skus || 0).padStart(2, '0')} SKUs
            </div>
            <p className="text-[11px] text-gray-500 font-medium mt-1.5">
              {Number(summary.returned_restocked_pouches || 0) > 0 || Number(summary.returned_damaged_pouches || 0) > 0
                ? `Returns: +${summary.returned_restocked_pouches || 0} restocked • ${summary.returned_damaged_pouches || 0} damaged`
                : summary.expiring_soon_products > 0
                ? `${summary.expiring_soon_products} product batch expiring soon`
                : 'Needs batch packaging or restock'}
            </p>
          </div>
        </div>
      )}

      {viewMode === 'ledger' ? (
        <div className="bg-white rounded-2xl border border-gray-200/80 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-gray-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: 'All Movements' },
                { id: 'order_return_restock', label: 'Return Restocked' },
                { id: 'order_return_damaged', label: 'Damaged Write-Off' },
                { id: 'order_confirmed', label: 'Order Deducted' },
                { id: 'order_cancelled', label: 'Order Cancelled' },
                { id: 'batch_packaging', label: 'Batch Packed' },
                { id: 'manual_adjustment', label: 'Manual Audit' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMovementTypeFilter(m.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    movementTypeFilter === m.id
                      ? 'bg-[#541B2B] text-white'
                      : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-200/70'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={movementSearch}
                onChange={(e) => setMovementSearch(e.target.value)}
                placeholder="Search order #, SKU, note..."
                className="pl-8 pr-4 py-2 rounded-xl border border-gray-200 bg-white text-xs w-64 focus:outline-none focus:border-black"
              />
            </div>
          </div>

          {loadingMovements ? (
            <div className="py-16 flex flex-col items-center justify-center text-gray-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#541B2B]" />
              <span className="text-xs">Loading stock movement ledger...</span>
            </div>
          ) : movementRows.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <RotateCcw className="w-8 h-8 text-gray-300 mx-auto" />
              <p className="text-sm font-bold text-gray-800">No Stock Movements Recorded Yet</p>
              <p className="text-xs text-gray-500">Order confirmations, cancellations, returns, batch packing, and stock edits appear here automatically.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-gray-50/80 border-b border-gray-100 text-[11px] uppercase tracking-wider text-gray-500">
                    <th className="py-3 px-5">Product / SKU</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-center">Shelf Delta</th>
                    <th className="py-3 px-4 text-center">Before → After</th>
                    <th className="py-3 px-4">Reference &amp; Notes</th>
                    <th className="py-3 px-5 text-right">By / Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {movementRows.map((mv: any) => {
                    const delta = Number(mv.quantity_change || 0);
                    const dmg = Number(mv.damaged_quantity || 0);
                    return (
                      <tr key={mv.id} className="hover:bg-gray-50/60">
                        <td className="py-3 px-5">
                          <p className="font-bold text-gray-900">{mv.product?.name || 'Product'}</p>
                          <p className="text-[11px] font-mono text-gray-500">
                            {mv.variant?.name} ({mv.variant?.sku})
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                              mv.movement_type === 'order_return_restock'
                                ? 'bg-emerald-100 text-emerald-800'
                                : mv.movement_type === 'order_return_damaged'
                                ? 'bg-rose-100 text-rose-800'
                                : mv.movement_type === 'batch_packaging'
                                ? 'bg-orange-100 text-orange-800'
                                : mv.movement_type === 'order_cancelled'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-gray-100 text-gray-700'
                            }`}
                          >
                            {String(mv.movement_type || '').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold">
                          {dmg > 0 ? (
                            <span className="text-rose-700">{dmg} damaged</span>
                          ) : (
                            <span className={delta > 0 ? 'text-emerald-700' : delta < 0 ? 'text-amber-700' : 'text-gray-500'}>
                              {delta > 0 ? `+${delta}` : delta} pcs
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-gray-700">
                          {mv.balance_before} → <strong>{mv.balance_after}</strong>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          {mv.reference_label && (
                            <span className="font-mono font-bold text-[#541B2B] block text-[11px]">{mv.reference_label}</span>
                          )}
                          <span className="text-gray-600 line-clamp-2">{mv.notes || '—'}</span>
                        </td>
                        <td className="py-3 px-5 text-right text-[11px] text-gray-500">
                          <span className="block font-semibold text-gray-700">{mv.user?.name || 'System'}</span>
                          <span>{new Date(mv.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
      <>
      {/* Filter & Search Toolbar */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-3.5 shadow-2xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: `All (${products.length})` },
            { id: 'in_stock', label: 'Healthy Stock' },
            { id: 'low_stock', label: 'Low Stock' },
            { id: 'out_of_stock', label: 'Out of Stock' },
            { id: 'expiring', label: 'Expiring Soon' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setHealthFilter(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                healthFilter === tab.id
                  ? 'bg-black text-white shadow-2xs'
                  : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-200/70'
              }`}
            >
              {tab.label}
            </button>
          ))}

          <div className="flex items-center gap-2 pl-2 border-l border-gray-200 ml-1">
            <span className="text-xs font-medium text-gray-600">Stats</span>
            <button
              onClick={() => setShowStats(!showStats)}
              className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors ${
                showStats ? 'bg-[#EA580C]' : 'bg-gray-200'
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                  showStats ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <CustomSelect
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            isLoading={isLoading}
            className="w-44"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </CustomSelect>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search product, SKU, batch..."
              className="pl-8 pr-4 py-2 rounded-xl border border-gray-200 bg-white text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-black w-56 sm:w-64 shadow-2xs"
            />
          </div>
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="bg-white rounded-2xl border border-gray-200 p-5 h-72 animate-pulse space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-xl bg-gray-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-gray-100 rounded w-1/2" />
                  <div className="h-3 bg-gray-100 rounded w-1/3" />
                </div>
              </div>
              <div className="h-16 bg-gray-100 rounded-xl" />
              <div className="h-16 bg-gray-100 rounded-xl" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && filteredProducts.length === 0 && (
        <div className="bg-white rounded-2xl border border-gray-200/80 p-12 text-center space-y-3">
          <Boxes className="w-10 h-10 text-gray-300 mx-auto" />
          <h3 className="text-sm font-bold text-gray-900">No Matching Products in Inventory</h3>
          <p className="text-xs text-gray-500 max-w-md mx-auto">
            Try clearing your search or status filter, or create products and complete a dehydration batch to populate pouch stock.
          </p>
          <button
            onClick={() => {
              setSearchQuery('');
              setHealthFilter('all');
              setCategoryFilter('all');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800"
          >
            Reset Filters
          </button>
        </div>
      )}

      {/* PRODUCT INVENTORY CARDS GRID */}
      {!isLoading && filteredProducts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-5">
          {filteredProducts.map((product) => {
            const imgSrc = product.primary_image || getFallbackImage(product);

            const healthBadge =
              product.stock_health === 'out_of_stock'
                ? { label: 'Out of Stock', cls: 'bg-rose-50 text-rose-700 border-rose-200', icon: XCircle }
                : product.stock_health === 'low_stock'
                ? { label: 'Low Stock', cls: 'bg-amber-50 text-amber-700 border-amber-200', icon: AlertTriangle }
                : { label: 'In Stock', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2 };

            const HealthIcon = healthBadge.icon;

            return (
              <div
                key={product.id}
                className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs hover:shadow-md transition-all flex flex-col overflow-hidden"
              >
                {/* Card Header */}
                <div className="p-5 border-b border-gray-100 flex items-start justify-between gap-3 bg-gradient-to-br from-white to-stone-50/60">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-14 h-14 rounded-xl overflow-hidden border border-gray-200 bg-stone-100 shrink-0 relative">
                      <img
                        src={imgSrc}
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                      {product.product_code && (
                        <span className="absolute bottom-0 inset-x-0 bg-black/70 text-white text-[9px] font-mono text-center py-0.5 truncate px-1">
                          {product.product_code}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          to={`/admin/products/${product.id}`}
                          className="font-bold text-sm text-gray-900 hover:text-[#EA580C] transition-colors truncate"
                        >
                          {product.display_name || product.name}
                        </Link>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-0.5 truncate">
                        {product.category?.name || 'Uncategorized'} &middot; {product.variants.length} pack sizes
                      </p>

                      {/* Total Product Stock Pill */}
                      <div className="flex items-center gap-2 mt-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-900 text-white font-mono text-[11px] font-bold">
                          <Package className="w-3 h-3 text-orange-400" />
                          {product.total_pouches} pcs
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 text-gray-700 font-mono text-[11px] font-semibold">
                          <Scale className="w-3 h-3 text-gray-500" />
                          {product.total_weight_kg} kg
                        </span>
                      </div>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border shrink-0 ${healthBadge.cls}`}
                  >
                    <HealthIcon className="w-3 h-3" />
                    {healthBadge.label}
                  </span>
                </div>

                {/* Latest Batch & Expiry Strip */}
                {product.latest_batch && (
                  <div
                    className={`px-5 py-2 text-[11px] border-b flex items-center justify-between gap-2 ${
                      product.latest_batch.is_expired
                        ? 'bg-rose-50 text-rose-700 border-rose-100'
                        : product.latest_batch.is_expiring_soon
                        ? 'bg-amber-50 text-amber-800 border-amber-100'
                        : 'bg-gray-50/70 text-gray-600 border-gray-100'
                    }`}
                  >
                    <span className="font-mono font-semibold truncate">
                      Batch: {product.latest_batch.batch_code}
                    </span>
                    {product.latest_batch.expiry_date && (
                      <span className="inline-flex items-center gap-1 font-mono shrink-0">
                        <Calendar className="w-3 h-3" />
                        Exp: {product.latest_batch.expiry_date}
                      </span>
                    )}
                  </div>
                )}

                {/* Variant / Pouch Stock Breakdown */}
                <div className="p-4 flex-1 space-y-2.5 bg-white">
                  {product.variants.length === 0 ? (
                    <div className="py-6 text-center text-xs text-gray-400 border border-dashed border-gray-200 rounded-xl">
                      No pouch variants configured yet.
                    </div>
                  ) : (
                    product.variants.map((variant) => {
                      const isUpdating = updatingVariantId === variant.id;
                      const maxBar = Math.max(variant.low_stock_threshold * 4, variant.stock_quantity, 20);
                      const fillPct = Math.min(100, Math.round((variant.stock_quantity / maxBar) * 100));

                      const barColor =
                        variant.stock_status === 'out_of_stock'
                          ? 'bg-rose-500'
                          : variant.stock_status === 'low_stock'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500';

                      const qtyBadge =
                        variant.stock_status === 'out_of_stock'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : variant.stock_status === 'low_stock'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200';

                      return (
                        <div
                          key={variant.id}
                          className="p-3 rounded-xl border border-gray-100 bg-stone-50/50 hover:bg-stone-50 transition-colors space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-gray-900 truncate">
                                  {variant.name}
                                </span>
                                {!variant.is_active && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-gray-200 text-gray-600 font-semibold">
                                    Inactive
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[10px] text-gray-500 font-mono mt-0.5">
                                <span>{variant.sku}</span>
                                <span>&middot;</span>
                                <span>₹{variant.selling_price}</span>
                                <span>&middot;</span>
                                <span>Min: {variant.low_stock_threshold}</span>
                              </div>
                            </div>

                            {/* Quick Stock Controls */}
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={isUpdating || variant.stock_quantity <= 0}
                                onClick={() => handleQuickStep(variant, -1)}
                                title="Decrease stock by 1"
                                className="w-6 h-6 rounded-lg border border-gray-200 bg-white flex items-center justify-center text-gray-600 hover:bg-gray-100 disabled:opacity-40 transition-colors"
                              >
                                <Minus className="w-3 h-3" />
                              </button>

                              <button
                                type="button"
                                onClick={() => openAdjustModal(product, variant)}
                                title="Click to set exact stock"
                                className={`px-2.5 py-1 rounded-lg border font-mono text-xs font-bold transition-colors ${qtyBadge}`}
                              >
                                {isUpdating ? (
                                  <Loader2 className="w-3 h-3 animate-spin inline" />
                                ) : (
                                  `${variant.stock_quantity} pcs`
                                )}
                              </button>

                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() => handleQuickStep(variant, 1)}
                                title="Increase stock by 1"
                                className="w-6 h-6 rounded-lg border border-gray-200 bg-white flex items-center justify-center text-gray-600 hover:bg-gray-100 disabled:opacity-40 transition-colors"
                              >
                                <Plus className="w-3 h-3" />
                              </button>

                              <button
                                type="button"
                                onClick={() => openAdjustModal(product, variant)}
                                title="Adjust Stock & Threshold"
                                className="w-6 h-6 rounded-lg border border-gray-200 bg-white flex items-center justify-center text-gray-500 hover:text-black hover:bg-gray-100 transition-colors"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {/* Visual Stock Level Bar */}
                          <div className="w-full h-1.5 bg-gray-200/80 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                              style={{ width: `${fillPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Card Footer */}
                <div className="px-5 py-3.5 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold block">
                      Shelf Value
                    </span>
                    <span className="font-mono font-bold text-gray-900">
                      ₹{Number(product.shelf_value || 0).toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      to={`/admin/products/${product.id}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-[11px] font-semibold text-gray-700 hover:border-black hover:text-black transition-colors"
                    >
                      <span>Details</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </Link>

                    <Link
                      to="/admin/inventory/batches"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EA580C]/10 text-[#EA580C] text-[11px] font-semibold hover:bg-[#EA580C] hover:text-white transition-colors"
                    >
                      <Flame className="w-3 h-3" />
                      <span>Pack Batch</span>
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </>
      )}

      {/* Adjust Stock Modal */}
      {adjustModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-md p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Adjust Shelf Stock</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {adjustModal.product.display_name || adjustModal.product.name} &mdash;{' '}
                  <span className="font-semibold text-gray-800">{adjustModal.variant.name}</span>
                </p>
                <span className="text-[10px] font-mono text-gray-400 block mt-0.5">
                  SKU: {adjustModal.variant.sku}
                </span>
              </div>
              <button
                onClick={() => setAdjustModal(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1.5">
                  Current Ready Shelf Stock (Pouches)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalStockQty(String(Math.max(0, (parseInt(modalStockQty || '0', 10) || 0) - 10)))}
                    className="px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono font-bold hover:bg-gray-50"
                  >
                    -10
                  </button>
                  <input
                    type="number"
                    min="0"
                    required
                    value={modalStockQty}
                    onChange={(e) => setModalStockQty(e.target.value)}
                    className="flex-1 px-3.5 py-2 rounded-xl border border-gray-200 text-sm font-mono font-bold text-center focus:outline-none focus:border-black"
                  />
                  <button
                    type="button"
                    onClick={() => setModalStockQty(String((parseInt(modalStockQty || '0', 10) || 0) + 10))}
                    className="px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono font-bold hover:bg-gray-50"
                  >
                    +10
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1.5">
                  Low Stock Alert Threshold (Pouches)
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={modalLowThreshold}
                  onChange={(e) => setModalLowThreshold(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Card &amp; SKU will highlight amber when stock falls at or below this quantity.
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1.5">
                  Audit / Adjustment Note (Optional)
                </label>
                <input
                  type="text"
                  value={modalAdjustNotes}
                  onChange={(e) => setModalAdjustNotes(e.target.value)}
                  placeholder="e.g., Physical count reconciliation or damaged shelf pouch"
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setAdjustModal(null)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateStockMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800 disabled:opacity-50"
                >
                  {updateStockMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Stock</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
