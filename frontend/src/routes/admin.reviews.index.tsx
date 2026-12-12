import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { useState, useMemo } from 'react';
import { 
  Star, 
  Plus, 
  Search, 
  Filter, 
  Download, 
  Check, 
  X, 
  Trash2, 
  MessageSquare, 
  ShieldCheck, 
  Eye, 
  Sparkles, 
  TrendingUp, 
  ThumbsUp, 
  AlertCircle, 
  Clock, 
  CornerDownRight, 
  Package, 
  Send, 
  Calendar,
  ExternalLink,
  ChevronDown
} from 'lucide-react';
import { toast } from 'sonner';
import { CustomSelect } from '@/components/CustomSelect';

export const Route = createFileRoute('/admin/reviews/')({
  component: AdminReviewsPage,
});

type ReviewTab = 'all' | 'pending' | 'approved' | 'rejected' | 'featured' | 'verified';

function AdminReviewsPage() {
  const queryClient = useQueryClient();

  // Filter & Search State
  const [activeTab, setActiveTab] = useState<ReviewTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [ratingFilter, setRatingFilter] = useState<string>('all');
  const [productFilter, setProductFilter] = useState<string>('all');

  // Modal States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [replyingReview, setReplyingReview] = useState<any | null>(null);
  const [replyText, setReplyText] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  // Manual Review Form State
  const [createForm, setCreateForm] = useState({
    product_id: '',
    customer_name: '',
    customer_email: '',
    rating: 5,
    headline: '',
    comment: '',
    photo_url: '',
    is_verified_purchase: true,
    is_featured: false,
    status: 'approved',
  });

  // Query: Fetch Products for filter & manual creation
  const { data: productsData } = useQuery({
    queryKey: ['admin-products-list'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/products?per_page=100');
      return res.data?.data || [];
    },
  });

  // Query: Fetch Reviews with metrics
  const { data: reviewsResponse, isLoading, refetch } = useQuery({
    queryKey: ['admin-reviews', activeTab, ratingFilter, productFilter, searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (activeTab === 'pending') params.append('status', 'pending');
      else if (activeTab === 'approved') params.append('status', 'approved');
      else if (activeTab === 'rejected') params.append('status', 'rejected');
      else if (activeTab === 'featured') params.append('is_featured', 'true');
      else if (activeTab === 'verified') params.append('is_verified', 'true');

      if (ratingFilter !== 'all') params.append('rating', ratingFilter);
      if (productFilter !== 'all') params.append('product_id', productFilter);
      if (searchQuery.trim()) params.append('search', searchQuery.trim());

      const res = await axios.get(`/api/admin/reviews?${params.toString()}`);
      return res.data;
    },
  });

  const reviews = reviewsResponse?.data || [];
  const metrics = reviewsResponse?.metrics || {
    total_reviews: 0,
    pending_count: 0,
    approved_count: 0,
    rejected_count: 0,
    featured_count: 0,
    verified_count: 0,
    average_rating: 5.0,
    rating_breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  };

  // Mutation: Update Status (Approve / Reject / Pending)
  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: 'approved' | 'rejected' | 'pending' }) => {
      const res = await axios.patch(`/api/admin/reviews/${id}/status`, { status });
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Review status updated');
      queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to update review status');
    },
  });

  // Mutation: Toggle Featured
  const featureMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.patch(`/api/admin/reviews/${id}/featured`);
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Featured status updated');
      queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to update featured status');
    },
  });

  // Mutation: Submit Official Brand Reply
  const replyMutation = useMutation({
    mutationFn: async ({ id, reply }: { id: number; reply: string }) => {
      const res = await axios.post(`/api/admin/reviews/${id}/reply`, { admin_reply: reply });
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Brand reply updated');
      setReplyingReview(null);
      setReplyText('');
      queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to submit reply');
    },
  });

  // Mutation: Delete Review
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.delete(`/api/admin/reviews/${id}`);
      return res.data;
    },
    onSuccess: () => {
      toast.success('Review permanently deleted');
      queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to delete review');
    },
  });

  // Mutation: Create Manual Review
  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.post('/api/admin/reviews', payload);
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Review published successfully');
      setIsCreateModalOpen(false);
      setCreateForm({
        product_id: '',
        customer_name: '',
        customer_email: '',
        rating: 5,
        headline: '',
        comment: '',
        photo_url: '',
        is_verified_purchase: true,
        is_featured: false,
        status: 'approved',
      });
      queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to create review');
    },
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.product_id) {
      toast.error('Please select a product');
      return;
    }
    if (!createForm.customer_name.trim() || !createForm.comment.trim()) {
      toast.error('Customer name and review comment are required');
      return;
    }

    createMutation.mutate({
      product_id: parseInt(createForm.product_id),
      customer_name: createForm.customer_name.trim(),
      customer_email: createForm.customer_email.trim() || null,
      rating: createForm.rating,
      headline: createForm.headline.trim() || null,
      comment: createForm.comment.trim(),
      photos: createForm.photo_url.trim() ? [createForm.photo_url.trim()] : [],
      status: createForm.status,
      is_featured: createForm.is_featured,
      is_verified_purchase: createForm.is_verified_purchase,
    });
  };

  const handleOpenReplyModal = (review: any) => {
    setReplyingReview(review);
    setReplyText(review.admin_reply || '');
  };

  const handleExportCSV = () => {
    if (reviews.length === 0) {
      toast.error('No reviews to export');
      return;
    }
    const headers = ['ID', 'Product', 'Customer Name', 'Email', 'Rating', 'Headline', 'Comment', 'Status', 'Verified', 'Featured', 'Created At'];
    const rows = reviews.map((r: any) => [
      r.id,
      `"${r.product?.name?.replace(/"/g, '""') || ''}"`,
      `"${r.customer_name?.replace(/"/g, '""') || ''}"`,
      r.customer_email || '',
      r.rating,
      `"${(r.headline || '').replace(/"/g, '""')}"`,
      `"${(r.comment || '').replace(/"/g, '""')}"`,
      r.status,
      r.is_verified_purchase ? 'Yes' : 'No',
      r.is_featured ? 'Yes' : 'No',
      r.created_at,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `orova-reviews-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Reviews exported to CSV');
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 p-6 md:p-8 space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight font-display">Customer Reviews</h1>
            <span className="bg-amber-100 text-amber-800 text-xs px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1">
              <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
              Social Proof Engine
            </span>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            Curate verified buyer testimonials, moderate feedback, feature storefront reviews, and publish official brand replies.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleExportCSV}
            className="px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-xs font-semibold hover:bg-gray-50 transition-all flex items-center gap-2 shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="px-4 py-2.5 bg-gray-900 text-white rounded-xl text-xs font-semibold hover:bg-black transition-all flex items-center gap-2 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Manual Review</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {/* Metric 1: Average Rating */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Avg Rating</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-black text-gray-900 font-mono">{metrics.average_rating}</span>
            <span className="text-xs text-gray-400">/ 5.0</span>
          </div>
          <div className="flex gap-0.5 mt-1.5">
            {[1, 2, 3, 4, 5].map((s) => (
              <Star
                key={s}
                className={`w-3 h-3 ${
                  s <= Math.round(metrics.average_rating)
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-gray-200'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Metric 2: Total Reviews */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Total Reviews</span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <MessageSquare className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-black text-gray-900 font-mono">{metrics.total_reviews}</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">Across all products</p>
        </div>

        {/* Metric 3: Pending Approval */}
        <div className={`p-4 rounded-2xl border shadow-sm transition-all ${
          metrics.pending_count > 0 
            ? 'bg-amber-50/60 border-amber-200/90 ring-1 ring-amber-300/40' 
            : 'bg-white border-gray-200/80'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Pending</span>
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
              metrics.pending_count > 0 ? 'bg-amber-100 text-amber-800' : 'bg-gray-50 text-gray-400'
            }`}>
              <Clock className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span className={`text-2xl font-black font-mono ${
              metrics.pending_count > 0 ? 'text-amber-800' : 'text-gray-900'
            }`}>
              {metrics.pending_count}
            </span>
            {metrics.pending_count > 0 && (
              <span className="text-[10px] bg-amber-200/80 text-amber-900 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">
                Needs Review
              </span>
            )}
          </div>
          <p className="text-[11px] text-gray-400 mt-1">Awaiting moderation</p>
        </div>

        {/* Metric 4: Approved & Live */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Approved Live</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Check className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-black text-emerald-600 font-mono">{metrics.approved_count}</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">Visible on storefront</p>
        </div>

        {/* Metric 5: Featured Showcases */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Featured</span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-black text-purple-700 font-mono">{metrics.featured_count}</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">Pinned to homepage</p>
        </div>

        {/* Metric 6: Verified Purchases */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Verified Buyers</span>
            <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
              <ShieldCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-black text-gray-900 font-mono">{metrics.verified_count}</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            {metrics.total_reviews > 0 
              ? `${Math.round((metrics.verified_count / metrics.total_reviews) * 100)}% verified orders` 
              : '0% verified'}
          </p>
        </div>
      </div>

      {/* Main Reviews Management Card */}
      <div className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden">
        {/* Navigation Tabs & Filters Bar */}
        <div className="p-4 md:p-6 border-b border-gray-100 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Tab Pills */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
              {[
                { key: 'all', label: 'All Reviews', count: metrics.total_reviews },
                { key: 'pending', label: 'Pending Approval', count: metrics.pending_count, highlight: metrics.pending_count > 0 },
                { key: 'approved', label: 'Approved Live', count: metrics.approved_count },
                { key: 'rejected', label: 'Rejected', count: metrics.rejected_count },
                { key: 'featured', label: 'Featured ⭐', count: metrics.featured_count },
                { key: 'verified', label: 'Verified Buyers', count: metrics.verified_count },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key as ReviewTab)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
                    activeTab === tab.key
                      ? 'bg-gray-900 text-white shadow-sm'
                      : tab.highlight
                      ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    activeTab === tab.key
                      ? 'bg-white/20 text-white'
                      : tab.highlight
                      ? 'bg-amber-200 text-amber-900 font-bold'
                      : 'bg-gray-100 text-gray-500'
                  }`}>
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Rating & Product Filters */}
            <div className="flex items-center gap-3">
              {/* Rating Selector */}
              <CustomSelect
                value={ratingFilter}
                onChange={(e) => setRatingFilter(e.target.value)}
                className="w-44"
              >
                <option value="all">All Star Ratings</option>
                <option value="5">⭐⭐⭐⭐⭐ (5 Stars)</option>
                <option value="4">⭐⭐⭐⭐ (4 Stars)</option>
                <option value="3">⭐⭐⭐ (3 Stars)</option>
                <option value="2">⭐⭐ (2 Stars)</option>
                <option value="1">⭐ (1 Star)</option>
              </CustomSelect>

              {/* Product Selector */}
              <CustomSelect
                value={productFilter}
                onChange={(e) => setProductFilter(e.target.value)}
                searchable
                className="w-48"
              >
                <option value="all">All Products</option>
                {productsData?.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </CustomSelect>
            </div>
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by customer name, email, headline, review keywords, or product name..."
              className="w-full pl-9 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-gray-900 focus:bg-white transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Reviews List */}
        <div className="divide-y divide-gray-100">
          {isLoading ? (
            <div className="p-12 text-center text-gray-400 text-xs flex flex-col items-center justify-center gap-3">
              <div className="w-6 h-6 border-2 border-gray-300 border-t-gray-900 rounded-full animate-spin" />
              <span>Loading customer reviews...</span>
            </div>
          ) : reviews.length === 0 ? (
            <div className="p-16 text-center space-y-3">
              <div className="w-12 h-12 bg-gray-50 rounded-2xl flex items-center justify-center mx-auto text-gray-400">
                <Star className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-gray-700">No customer reviews found</p>
              <p className="text-xs text-gray-400 max-w-sm mx-auto">
                No reviews match the selected tab and filters. You can add a manual customer review or adjust your search.
              </p>
              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="mt-2 px-4 py-2 bg-gray-900 text-white rounded-xl text-xs font-semibold hover:bg-black"
              >
                + Add Manual Review
              </button>
            </div>
          ) : (
            reviews.map((r: any) => (
              <div key={r.id} className="p-5 md:p-6 hover:bg-slate-50/40 transition-colors space-y-4">
                {/* Header row: Customer & Rating & Status Badges */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {/* Customer Avatar Circle */}
                    <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center shrink-0 border border-emerald-200">
                      {r.customer_name
                        .split(' ')
                        .map((n: string) => n[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase()}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-gray-900">{r.customer_name}</span>
                        {r.is_verified_purchase && (
                          <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 text-[10px] font-semibold px-2 py-0.5 rounded-full border border-emerald-200">
                            <ShieldCheck className="w-3 h-3 text-emerald-600" />
                            Verified Buyer
                          </span>
                        )}
                        {r.is_featured && (
                          <span className="inline-flex items-center gap-1 bg-purple-50 text-purple-700 text-[10px] font-semibold px-2 py-0.5 rounded-full border border-purple-200">
                            <Sparkles className="w-3 h-3 text-purple-600" />
                            Featured
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-gray-400 mt-0.5">
                        {r.customer_email && <span>{r.customer_email}</span>}
                        <span>•</span>
                        <span>{new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right side: Star Rating & Status Pill */}
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="flex items-center gap-1 bg-amber-50 px-2.5 py-1 rounded-xl border border-amber-200/80">
                      <div className="flex gap-0.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-3.5 h-3.5 ${
                              s <= r.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-200'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-bold text-amber-900 font-mono ml-1">{r.rating}.0</span>
                    </div>

                    <span className={`text-[11px] px-2.5 py-1 rounded-xl font-bold uppercase tracking-wider border ${
                      r.status === 'approved'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : r.status === 'pending'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-red-50 text-red-700 border-red-200'
                    }`}>
                      {r.status}
                    </span>
                  </div>
                </div>

                {/* Product Association Chip */}
                {r.product && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-700">
                    <Package className="w-3.5 h-3.5 text-gray-400" />
                    <span className="font-medium text-gray-900">{r.product.name}</span>
                    {r.product.product_code && (
                      <span className="text-gray-400 font-mono text-[10px]">({r.product.product_code})</span>
                    )}
                  </div>
                )}

                {/* Review Body */}
                <div className="space-y-1.5">
                  {r.headline && (
                    <h4 className="font-bold text-sm text-gray-900 tracking-tight">
                      "{r.headline}"
                    </h4>
                  )}
                  <p className="text-xs text-gray-600 leading-relaxed max-w-4xl">
                    {r.comment}
                  </p>
                </div>

                {/* Customer Photo Thumbnails Strip */}
                {r.photos && r.photos.length > 0 && (
                  <div className="flex items-center gap-2 pt-1">
                    {r.photos.map((photo: string, idx: number) => (
                      <button
                        key={idx}
                        onClick={() => setPreviewPhoto(photo)}
                        className="w-14 h-14 rounded-xl border border-gray-200 overflow-hidden relative group hover:border-black transition-all"
                      >
                        <img src={photo} alt="Customer upload" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                        <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px]">
                          <Eye className="w-4 h-4" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* Brand Reply Box (if present) */}
                {r.admin_reply && (
                  <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/90 text-xs space-y-1 max-w-3xl ml-4 md:ml-8 relative">
                    <div className="flex items-center justify-between text-amber-900 font-bold">
                      <div className="flex items-center gap-1.5">
                        <CornerDownRight className="w-3.5 h-3.5 text-amber-600" />
                        <span>Official OROVA Brand Response</span>
                      </div>
                      <span className="text-[10px] text-amber-700 font-normal">
                        {r.admin_replied_at 
                          ? new Date(r.admin_replied_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
                          : 'Replied'}
                      </span>
                    </div>
                    <p className="text-gray-700 pl-5 text-[11.5px] leading-relaxed">
                      {r.admin_reply}
                    </p>
                  </div>
                )}

                {/* Action Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100 text-xs">
                  <div className="flex items-center gap-2 text-gray-400 text-[11px]">
                    <ThumbsUp className="w-3 h-3 text-gray-400" />
                    <span>{r.helpful_count || 0} people found helpful</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Reply / Edit Reply */}
                    <button
                      onClick={() => handleOpenReplyModal(r)}
                      className="px-3 py-1.5 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-xl font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{r.admin_reply ? 'Edit Reply' : 'Reply as Brand'}</span>
                    </button>

                    {/* Toggle Featured */}
                    <button
                      onClick={() => featureMutation.mutate(r.id)}
                      className={`px-3 py-1.5 rounded-xl font-semibold flex items-center gap-1.5 border transition-all ${
                        r.is_featured
                          ? 'bg-purple-100 text-purple-800 border-purple-200 hover:bg-purple-200'
                          : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                      }`}
                      title={r.is_featured ? 'Remove from featured carousel' : 'Pin to storefront featured carousel'}
                    >
                      <Sparkles className={`w-3.5 h-3.5 ${r.is_featured ? 'text-purple-600 fill-purple-600' : 'text-gray-400'}`} />
                      <span>{r.is_featured ? 'Featured ⭐' : 'Feature'}</span>
                    </button>

                    {/* Quick Approve (if not approved) */}
                    {r.status !== 'approved' && (
                      <button
                        onClick={() => statusMutation.mutate({ id: r.id, status: 'approved' })}
                        className="px-3 py-1.5 bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl font-semibold flex items-center gap-1 transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                    )}

                    {/* Quick Reject (if not rejected) */}
                    {r.status !== 'rejected' && (
                      <button
                        onClick={() => statusMutation.mutate({ id: r.id, status: 'rejected' })}
                        className="px-3 py-1.5 bg-white border border-gray-200 text-red-600 hover:bg-red-50 rounded-xl font-semibold flex items-center gap-1 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    )}

                    {/* Delete */}
                    <button
                      onClick={() => {
                        if (confirm(`Are you sure you want to delete this review by ${r.customer_name}?`)) {
                          deleteMutation.mutate(r.id);
                        }
                      }}
                      className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title="Permanently Delete Review"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* MODAL 1: REPLY AS BRAND */}
      {replyingReview && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-lg p-6 space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="font-bold text-base text-gray-900">Reply to {replyingReview.customer_name}</h3>
                <p className="text-xs text-gray-400">Published under OROVA Verified Seller badge</p>
              </div>
              <button
                onClick={() => setReplyingReview(null)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Customer review quote */}
            <div className="p-3 bg-gray-50 rounded-2xl border border-gray-100 text-xs space-y-1">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star key={s} className={`w-3 h-3 ${s <= replyingReview.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-200'}`} />
                ))}
                <span className="font-bold text-gray-800 ml-1">{replyingReview.headline || 'Review'}</span>
              </div>
              <p className="text-gray-600 italic">"{replyingReview.comment}"</p>
            </div>

            {/* Quick Template Buttons */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Quick Responses</label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Thank you for the wonderful feedback! Happy cooking with OROVA!',
                  'We truly appreciate your support for clean, dehydrated nutrition!',
                  'Thank you for the note! Our dehydration team will make sure your tip is implemented.',
                ].map((tpl, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setReplyText(tpl)}
                    className="text-[11px] px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors truncate max-w-full"
                  >
                    "{tpl.slice(0, 42)}..."
                  </button>
                ))}
              </div>
            </div>

            {/* Textarea */}
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1">Your Official Response</label>
              <textarea
                rows={4}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write your brand response to the customer..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black resize-none"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setReplyingReview(null)}
                className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => replyMutation.mutate({ id: replyingReview.id, reply: replyText })}
                disabled={replyMutation.isPending}
                className="px-5 py-2 bg-gray-900 text-white rounded-xl text-xs font-semibold hover:bg-black disabled:opacity-50 flex items-center gap-2"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{replyMutation.isPending ? 'Publishing...' : 'Publish Response'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD MANUAL REVIEW */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 md:p-8 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="font-bold text-lg text-gray-900">Add Manual Review</h3>
                <p className="text-xs text-gray-400">Import offline tasting feedback, WhatsApp testimonials, or chef reviews</p>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              {/* Product Selection */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">
                  Product <span className="text-red-500">*</span>
                </label>
                <CustomSelect
                  value={createForm.product_id}
                  onChange={(e) => setCreateForm({ ...createForm, product_id: e.target.value })}
                  searchable
                  placeholder="-- Choose Product --"
                  className="w-full"
                >
                  <option value="">-- Choose Product --</option>
                  {productsData?.map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.product_code ? `(${p.product_code})` : ''}
                    </option>
                  ))}
                </CustomSelect>
              </div>

              {/* Customer Name & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    Customer Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={createForm.customer_name}
                    onChange={(e) => setCreateForm({ ...createForm, customer_name: e.target.value })}
                    placeholder="e.g. Chef Sanjeev Kapoor"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Email (Optional)</label>
                  <input
                    type="email"
                    value={createForm.customer_email}
                    onChange={(e) => setCreateForm({ ...createForm, customer_email: e.target.value })}
                    placeholder="customer@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              {/* Star Rating Selector */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">Star Rating</label>
                <div className="flex items-center gap-2">
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setCreateForm({ ...createForm, rating: s })}
                        className="p-1 hover:scale-110 transition-transform"
                      >
                        <Star
                          className={`w-6 h-6 ${
                            s <= createForm.rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-gray-200'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <span className="text-xs font-bold text-gray-700 font-mono ml-2">
                    {createForm.rating} of 5 Stars
                  </span>
                </div>
              </div>

              {/* Headline */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">Review Headline</label>
                <input
                  type="text"
                  value={createForm.headline}
                  onChange={(e) => setCreateForm({ ...createForm, headline: e.target.value })}
                  placeholder="e.g. Best dehydrated vegetable powder on the market!"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                />
              </div>

              {/* Comment */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">
                  Review Comment <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={4}
                  value={createForm.comment}
                  onChange={(e) => setCreateForm({ ...createForm, comment: e.target.value })}
                  placeholder="Detailed review text..."
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black resize-none"
                />
              </div>

              {/* Customer Photo URL */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">Photo URL (Optional)</label>
                <input
                  type="url"
                  value={createForm.photo_url}
                  onChange={(e) => setCreateForm({ ...createForm, photo_url: e.target.value })}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                />
              </div>

              {/* Options Checkboxes */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <label className="flex items-center gap-2 p-3 bg-gray-50 rounded-xl border border-gray-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createForm.is_verified_purchase}
                    onChange={(e) => setCreateForm({ ...createForm, is_verified_purchase: e.target.checked })}
                    className="rounded text-black focus:ring-black"
                  />
                  <span className="text-xs font-medium text-gray-700">Verified Buyer</span>
                </label>

                <label className="flex items-center gap-2 p-3 bg-gray-50 rounded-xl border border-gray-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createForm.is_featured}
                    onChange={(e) => setCreateForm({ ...createForm, is_featured: e.target.checked })}
                    className="rounded text-black focus:ring-black"
                  />
                  <span className="text-xs font-medium text-gray-700">Feature ⭐</span>
                </label>

                <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-200">
                  <span className="text-[11px] font-semibold text-gray-500 block mb-1">Status</span>
                  <CustomSelect
                    value={createForm.status}
                    onChange={(e) => setCreateForm({ ...createForm, status: e.target.value })}
                    className="w-full"
                  >
                    <option value="approved">Approved</option>
                    <option value="pending">Pending</option>
                  </CustomSelect>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="px-5 py-2.5 bg-gray-900 text-white rounded-xl text-xs font-semibold hover:bg-black disabled:opacity-50 flex items-center gap-2"
                >
                  {createMutation.isPending ? 'Publishing...' : 'Save & Publish Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: PHOTO PREVIEW LIGHTBOX */}
      {previewPhoto && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative max-w-2xl max-h-[85vh] bg-black rounded-2xl overflow-hidden">
            <button
              onClick={() => setPreviewPhoto(null)}
              className="absolute top-3 right-3 p-2 bg-black/60 text-white hover:bg-black rounded-full transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <img src={previewPhoto} alt="Customer Review Upload" className="max-w-full max-h-[85vh] object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}
