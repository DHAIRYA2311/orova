import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { useState, useMemo } from 'react';
import { 
  Ticket, 
  Plus, 
  Search, 
  Download, 
  RefreshCw, 
  Percent, 
  DollarSign, 
  Truck, 
  Calendar, 
  Clock, 
  Check, 
  Copy, 
  Edit3, 
  Trash2, 
  Eye, 
  X, 
  AlertCircle, 
  Sparkles, 
  TrendingUp, 
  Layers, 
  Users, 
  ChevronRight,
  ShieldAlert
} from 'lucide-react';
import { toast } from 'sonner';
import { CustomSelect } from '@/components/CustomSelect';

export const Route = createFileRoute('/admin/promotions/')({
  component: AdminPromotionsPage,
});

type CouponFilter = 'all' | 'active' | 'scheduled' | 'expired';

function AdminPromotionsPage() {
  const queryClient = useQueryClient();

  // State
  const [activeTab, setActiveTab] = useState<CouponFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Modal & Drawer State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<any | null>(null);
  const [selectedCouponId, setSelectedCouponId] = useState<number | null>(null);
  const [isUsageDrawerOpen, setIsUsageDrawerOpen] = useState(false);

  // Form State
  const [form, setForm] = useState({
    code: '',
    description: '',
    discount_type: 'percentage' as 'percentage' | 'fixed_amount' | 'free_shipping',
    discount_value: '10',
    max_discount_amount: '',
    min_order_value: '299',
    usage_limit_total: '',
    usage_limit_per_user: '1',
    start_date: '',
    end_date: '',
    first_order_only: false,
    is_active: true,
  });

  // 1. Fetch Coupons Query
  const { data: couponsData, isLoading, refetch } = useQuery({
    queryKey: ['admin-coupons', activeTab, searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (activeTab !== 'all') params.append('status', activeTab);
      if (searchQuery) params.append('search', searchQuery);
      const res = await axios.get(`/api/admin/coupons?${params.toString()}`);
      return res.data;
    },
  });

  // 2. Fetch Single Coupon with Usages Query
  const { data: singleCouponData, isLoading: isSingleLoading } = useQuery({
    queryKey: ['admin-coupon-single', selectedCouponId],
    queryFn: async () => {
      if (!selectedCouponId) return null;
      const res = await axios.get(`/api/admin/coupons/${selectedCouponId}`);
      return res.data;
    },
    enabled: !!selectedCouponId && isUsageDrawerOpen,
  });

  const coupons = couponsData?.coupons?.data || [];
  const metrics = couponsData?.metrics || {
    total_coupons: 0,
    active_coupons: 0,
    total_redemptions: 0,
    total_discount_given: 0,
    most_popular_code: 'None yet',
  };

  const detailedCoupon = singleCouponData?.coupon;

  // Mutations
  const saveCouponMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (editingCoupon) {
        const res = await axios.put(`/api/admin/coupons/${editingCoupon.id}`, payload);
        return res.data;
      } else {
        const res = await axios.post('/api/admin/coupons', payload);
        return res.data;
      }
    },
    onSuccess: (data: any) => {
      toast.success(data.message || "Coupon saved successfully!");
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
      setIsModalOpen(false);
      setEditingCoupon(null);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to save coupon.");
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.patch(`/api/admin/coupons/${id}/toggle-status`);
      return res.data;
    },
    onSuccess: (data: any) => {
      toast.success(data.message);
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to toggle status.");
    },
  });

  const deleteCouponMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.delete(`/api/admin/coupons/${id}`);
      return res.data;
    },
    onSuccess: (data: any) => {
      toast.success(data.message);
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to delete coupon.");
    },
  });

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingCoupon(null);
    setForm({
      code: '',
      description: '',
      discount_type: 'percentage',
      discount_value: '10',
      max_discount_amount: '',
      min_order_value: '299',
      usage_limit_total: '',
      usage_limit_per_user: '1',
      start_date: '',
      end_date: '',
      first_order_only: false,
      is_active: true,
    });
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (coupon: any) => {
    setEditingCoupon(coupon);
    setForm({
      code: coupon.code,
      description: coupon.description || '',
      discount_type: coupon.discount_type,
      discount_value: String(coupon.discount_value),
      max_discount_amount: coupon.max_discount_amount ? String(coupon.max_discount_amount) : '',
      min_order_value: String(coupon.min_order_value || '0'),
      usage_limit_total: coupon.usage_limit_total ? String(coupon.usage_limit_total) : '',
      usage_limit_per_user: String(coupon.usage_limit_per_user || '1'),
      start_date: coupon.start_date ? coupon.start_date.split('T')[0] : '',
      end_date: coupon.end_date ? coupon.end_date.split('T')[0] : '',
      first_order_only: coupon.first_order_only || false,
      is_active: coupon.is_active,
    });
    setIsModalOpen(true);
  };

  // Open Usage Drawer
  const handleOpenUsageDrawer = (couponId: number) => {
    setSelectedCouponId(couponId);
    setIsUsageDrawerOpen(true);
  };

  // Copy Code Helper
  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    toast.success(`Coupon code ${code} copied!`);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  // Export CSV
  const handleExportCSV = () => {
    if (coupons.length === 0) {
      toast.error("No coupons to export.");
      return;
    }
    const headers = ["Code", "Description", "Discount Type", "Value", "Min Order", "Max Cap", "Total Used", "Usage Limit", "First Order Only", "Active", "Start Date", "End Date"];
    const rows = coupons.map((c: any) => [
      c.code,
      `"${c.description || ''}"`,
      c.discount_type,
      c.discount_value,
      c.min_order_value,
      c.max_discount_amount || "",
      c.total_used_count,
      c.usage_limit_total || "Unlimited",
      c.first_order_only ? "Yes" : "No",
      c.is_active ? "Yes" : "No",
      c.start_date || "",
      c.end_date || ""
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r: any) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `orova_coupons_${new Date().toISOString().split('T')[0]}.csv`);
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
              Coupons &amp; Promotional Engine
            </h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-orange-100 text-[#EA580C]">
              Phase 7
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Create percentage discounts, flat cashbacks, free shipping promos, usage limits, and track redemption revenue.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs"
            title="Refresh coupons"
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
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800 transition-all shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>+ Create New Coupon</span>
          </button>
        </div>
      </div>

      {/* 2. Top Statistics Row */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-gray-100">
        
        {/* Metric 1: Active Coupons */}
        <div className="px-4 py-2 first:pl-0">
          <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
            <span>Active Live Promo Codes</span>
            <Ticket className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2 flex items-baseline gap-2">
            <span>{metrics.active_coupons}</span>
            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
              of {metrics.total_coupons} total
            </span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            Redeemable by storefront buyers
          </p>
        </div>

        {/* Metric 2: Total Redemptions */}
        <div className="px-4 py-2">
          <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
            <span>Total Orders with Promo</span>
            <Sparkles className="w-3.5 h-3.5 text-orange-500" />
          </div>
          <div className="text-2xl font-bold text-[#EA580C] mt-2">
            {metrics.total_redemptions}
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            Completed coupon redemptions
          </p>
        </div>

        {/* Metric 3: Total Discount Value Given */}
        <div className="px-4 py-2">
          <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
            <span>Total Discounts Given</span>
            <DollarSign className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-indigo-600 mt-2">
            ₹{Number(metrics.total_discount_given || 0).toLocaleString()}
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            Savings passed to customers
          </p>
        </div>

        {/* Metric 4: Top Performing Code */}
        <div className="px-4 py-2">
          <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
            <span>Top Performing Code</span>
            <TrendingUp className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="text-xl font-bold font-mono text-gray-900 mt-2 truncate">
            {metrics.most_popular_code}
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            Highest conversion promo
          </p>
        </div>

      </div>

      {/* 3. Filter Tabs & Search Bar */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-4 shadow-2xs space-y-4">
        
        {/* Tabs Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar border-b border-gray-100 text-xs">
          {[
            { id: 'all', label: 'All Coupons', count: metrics.total_coupons },
            { id: 'active', label: 'Active', count: metrics.active_coupons, highlight: true },
            { id: 'scheduled', label: 'Scheduled / Upcoming' },
            { id: 'expired', label: 'Expired / Disabled' },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as CouponFilter)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-semibold whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-neutral-900 text-white shadow-2xs'
                    : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    isActive ? 'bg-neutral-700 text-white' : 'bg-gray-100 text-gray-600'
                  }`}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search Bar */}
        <div className="flex items-center gap-3">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by Coupon Code (e.g. OROVA10) or Campaign Description..."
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
        </div>

      </div>

      {/* 4. Coupons Cards Grid & Table View */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/50 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                <th className="py-3 px-4">Coupon Code &amp; Campaign</th>
                <th className="py-3 px-4">Discount Value</th>
                <th className="py-3 px-4">Conditions</th>
                <th className="py-3 px-4">Redemptions</th>
                <th className="py-3 px-4">Validity Period</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-gray-300 mb-2" />
                    <span>Loading promotional coupons...</span>
                  </td>
                </tr>
              ) : coupons.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gray-400">
                    <Ticket className="w-8 h-8 mx-auto text-gray-300 mb-2" />
                    <p className="font-semibold text-gray-700">No coupons found</p>
                    <p className="text-[11px] mt-0.5">Click "+ Create New Coupon" above to launch a promo code.</p>
                  </td>
                </tr>
              ) : (
                coupons.map((c: any) => {
                  const isExpired = c.end_date && new Date(c.end_date) < new Date();
                  const isScheduled = c.start_date && new Date(c.start_date) > new Date();
                  const percentUsed = c.usage_limit_total ? Math.min(100, Math.round((c.total_used_count / c.usage_limit_total) * 100)) : null;

                  return (
                    <tr key={c.id} className="hover:bg-gray-50/80 transition-colors">
                      {/* Code & Description */}
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleCopyCode(c.code)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-gray-900 font-mono font-bold text-xs transition-colors border border-stone-200"
                            title="Click to copy promo code"
                          >
                            <span>{c.code}</span>
                            {copiedCode === c.code ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3 text-gray-400" />
                            )}
                          </button>

                          {c.first_order_only && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800">
                              1st Order
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-500 mt-1 max-w-xs truncate">
                          {c.description || 'No description provided'}
                        </p>
                      </td>

                      {/* Discount Value */}
                      <td className="py-4 px-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {c.discount_type === 'percentage' ? (
                            <>
                              <Percent className="w-3 h-3" />
                              <span>{Number(c.discount_value)}% OFF</span>
                            </>
                          ) : c.discount_type === 'fixed_amount' ? (
                            <>
                              <DollarSign className="w-3 h-3" />
                              <span>₹{Number(c.discount_value)} FLAT</span>
                            </>
                          ) : (
                            <>
                              <Truck className="w-3 h-3" />
                              <span>FREE SHIPPING</span>
                            </>
                          )}
                        </span>

                        {c.discount_type === 'percentage' && c.max_discount_amount && (
                          <div className="text-[10px] text-gray-400 mt-1">
                            Max Cap: ₹{Number(c.max_discount_amount)}
                          </div>
                        )}
                      </td>

                      {/* Conditions */}
                      <td className="py-4 px-4 text-gray-600 text-[11px]">
                        <div>
                          Min Cart: <strong>{Number(c.min_order_value) > 0 ? `₹${Number(c.min_order_value)}` : 'None'}</strong>
                        </div>
                        <div className="text-gray-400 mt-0.5">
                          Limit: {c.usage_limit_per_user}x per customer
                        </div>
                      </td>

                      {/* Redemptions Progress */}
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-gray-900">
                            {c.total_used_count}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            / {c.usage_limit_total || '∞'}
                          </span>
                        </div>

                        {c.usage_limit_total && (
                          <div className="w-24 h-1.5 rounded-full bg-gray-100 overflow-hidden mt-1">
                            <div 
                              className={`h-full ${percentUsed && percentUsed >= 90 ? 'bg-rose-500' : 'bg-[#EA580C]'}`}
                              style={{ width: `${percentUsed}%` }}
                            />
                          </div>
                        )}
                      </td>

                      {/* Validity Period */}
                      <td className="py-4 px-4 text-[11px] text-gray-500">
                        {c.start_date || c.end_date ? (
                          <div>
                            <div>{c.start_date ? new Date(c.start_date).toLocaleDateString() : 'Immediate'}</div>
                            <div className="text-gray-400">to {c.end_date ? new Date(c.end_date).toLocaleDateString() : 'Open-ended'}</div>
                          </div>
                        ) : (
                          <span className="text-gray-400">No Expiry</span>
                        )}
                      </td>

                      {/* Active Status Switch */}
                      <td className="py-4 px-4">
                        <button
                          onClick={() => toggleStatusMutation.mutate(c.id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${
                            !c.is_active || isExpired
                              ? 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                              : isScheduled
                              ? 'bg-blue-100 text-blue-900'
                              : 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                          }`}
                          title="Click to toggle active status"
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${
                            !c.is_active || isExpired ? 'bg-gray-400' : isScheduled ? 'bg-blue-500' : 'bg-emerald-500'
                          }`} />
                          <span>
                            {isExpired ? 'Expired' : !c.is_active ? 'Disabled' : isScheduled ? 'Scheduled' : 'Active'}
                          </span>
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleOpenUsageDrawer(c.id)}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                            title="View Redemptions"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => handleOpenEdit(c)}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                            title="Edit Coupon"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => {
                              if (confirm(`Delete coupon ${c.code}? This cannot be undone.`)) {
                                deleteCouponMutation.mutate(c.id);
                              }
                            }}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Delete Coupon"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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
      {/* 5. MODAL: CREATE / EDIT COUPON                                 */}
      {/* ============================================================== */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 md:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  {editingCoupon ? `Edit Coupon: ${editingCoupon.code}` : 'Create New Promotional Coupon'}
                </h3>
                <p className="text-xs text-gray-400">Configure discount value, minimum order value, and redemption limits.</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveCouponMutation.mutate({
                  ...form,
                  discount_value: parseFloat(form.discount_value) || 0,
                  max_discount_amount: form.max_discount_amount ? parseFloat(form.max_discount_amount) : null,
                  min_order_value: parseFloat(form.min_order_value) || 0,
                  usage_limit_total: form.usage_limit_total ? parseInt(form.usage_limit_total) : null,
                  usage_limit_per_user: parseInt(form.usage_limit_per_user) || 1,
                  start_date: form.start_date || null,
                  end_date: form.end_date || null,
                });
              }}
              className="space-y-4 text-xs"
            >
              {/* Code & Description */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Coupon Promo Code *</label>
                  <input
                    type="text"
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="e.g. OROVA15"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono font-bold uppercase text-xs focus:outline-none focus:border-black"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Discount Type *</label>
                  <CustomSelect
                    value={form.discount_type}
                    onChange={(e) => setForm({ ...form, discount_type: e.target.value })}
                    className="w-full"
                  >
                    <option value="percentage">Percentage Discount (% OFF)</option>
                    <option value="fixed_amount">Fixed Cash Discount (₹ FLAT)</option>
                    <option value="free_shipping">Free Shipping Promo</option>
                  </CustomSelect>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Campaign Description</label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="e.g. 15% off on your first order above ₹499"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>

              {/* Discount Value & Max Cap */}
              <div className="grid grid-cols-2 gap-3 p-3.5 bg-gray-50/70 rounded-2xl border border-gray-200">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">
                    {form.discount_type === 'percentage' ? 'Percentage Value (%):' : 'Discount Amount (₹):'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={form.discount_value}
                    onChange={(e) => setForm({ ...form, discount_value: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-gray-200 bg-white font-mono font-bold text-xs"
                  />
                </div>

                {form.discount_type === 'percentage' && (
                  <div className="space-y-1">
                    <label className="font-semibold text-gray-700">Max Discount Cap (₹ optional):</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.max_discount_amount}
                      onChange={(e) => setForm({ ...form, max_discount_amount: e.target.value })}
                      placeholder="e.g. 250 (Leave blank for no cap)"
                      className="w-full px-3 py-1.5 rounded-xl border border-gray-200 bg-white font-mono text-xs"
                    />
                  </div>
                )}
              </div>

              {/* Constraints */}
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Min Order Value (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.min_order_value}
                    onChange={(e) => setForm({ ...form, min_order_value: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-gray-200 font-mono text-xs"
                    placeholder="0"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Total Usage Limit</label>
                  <input
                    type="number"
                    min="1"
                    value={form.usage_limit_total}
                    onChange={(e) => setForm({ ...form, usage_limit_total: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-gray-200 font-mono text-xs"
                    placeholder="Unlimited"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Limit Per Customer</label>
                  <input
                    type="number"
                    min="1"
                    value={form.usage_limit_per_user}
                    onChange={(e) => setForm({ ...form, usage_limit_per_user: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-gray-200 font-mono text-xs"
                    placeholder="1"
                  />
                </div>
              </div>

              {/* Schedule Dates */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Start Date (Optional)</label>
                  <input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-gray-200 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Expiry Date (Optional)</label>
                  <input
                    type="date"
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              </div>

              {/* Checkboxes */}
              <div className="flex items-center gap-6 pt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.first_order_only}
                    onChange={(e) => setForm({ ...form, first_order_only: e.target.checked })}
                    className="rounded border-gray-300 text-[#EA580C]"
                  />
                  <span className="font-semibold text-gray-800">First-Time Buyers Only</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="rounded border-gray-300 text-[#EA580C]"
                  />
                  <span className="font-semibold text-gray-800">Coupon Active &amp; Live</span>
                </label>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-gray-500 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveCouponMutation.isPending}
                  className="px-5 py-2.5 rounded-xl bg-black text-white font-bold"
                >
                  {saveCouponMutation.isPending ? "Saving..." : editingCoupon ? "Update Coupon" : "Create Coupon"}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 6. SLIDE-OVER DRAWER: COUPON REDEMPTION AUDIT                  */}
      {/* ============================================================== */}
      {isUsageDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div 
            onClick={() => setIsUsageDrawerOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity" 
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-white shadow-2xl border-l border-gray-200 flex flex-col justify-between animate-in slide-in-from-right duration-300">
              
              {/* Drawer Header */}
              <div className="p-6 border-b border-gray-100 bg-neutral-900 text-white flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-lg text-orange-400">
                      {detailedCoupon?.code || 'COUPON'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-800 text-white">
                      {detailedCoupon?.usages?.length || 0} Redemptions
                    </span>
                  </div>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    {detailedCoupon?.description || 'Campaign Redemption History'}
                  </p>
                </div>

                <button
                  onClick={() => setIsUsageDrawerOpen(false)}
                  className="p-2 text-neutral-400 hover:text-white rounded-lg transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
                {isSingleLoading ? (
                  <div className="py-12 text-center text-gray-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-gray-300 mb-2" />
                    <span>Loading redemption records...</span>
                  </div>
                ) : detailedCoupon?.usages?.length === 0 ? (
                  <div className="py-12 text-center text-gray-400">
                    <Ticket className="w-8 h-8 mx-auto text-gray-300 mb-2" />
                    <p className="font-semibold text-gray-700">No redemptions yet</p>
                    <p className="text-[11px] mt-0.5">This coupon code has not been redeemed on checkout yet.</p>
                  </div>
                ) : (
                  detailedCoupon?.usages?.map((u: any) => (
                    <div key={u.id} className="p-3.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50/50 transition-colors space-y-2">
                      <div className="flex items-center justify-between">
                        <Link 
                          to="/admin/orders" 
                          className="font-mono font-bold text-[#EA580C] hover:underline"
                        >
                          {u.order?.order_number || `Order #${u.order_id}`}
                        </Link>
                        <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                          -₹{Number(u.discount_amount).toFixed(2)}
                        </span>
                      </div>

                      <div className="text-[11px] text-gray-600">
                        <p className="font-medium text-gray-900">{u.user?.name || u.order?.customer_name || 'Customer'}</p>
                        <p className="text-gray-400 font-mono text-[10px]">{u.customer_phone || u.customer_email || 'N/A'}</p>
                      </div>

                      <div className="pt-2 border-t border-gray-100 flex justify-between text-[10px] text-gray-400">
                        <span>Order Total: ₹{Number(u.order?.total_amount || 0).toFixed(2)}</span>
                        <span>{new Date(u.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

            </div>
          </div>
        </div>
      )}

    </div>
  );
}
