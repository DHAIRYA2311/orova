import { createFileRoute, Link, useRouterState } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { useState, useMemo, useEffect } from 'react';
import { 
  Users, 
  Search, 
  Download, 
  RefreshCw, 
  PhoneCall, 
  MessageSquare, 
  Mail, 
  Star, 
  ShoppingBag, 
  MapPin, 
  Calendar, 
  ExternalLink, 
  Eye, 
  X, 
  Plus, 
  Building2, 
  CheckCircle2, 
  Clock, 
  ChevronRight, 
  TrendingUp, 
  DollarSign, 
  FileText,
  Briefcase,
  Layers,
  Send,
  Phone
} from 'lucide-react';
import { toast } from 'sonner';
import { CustomSelect } from '@/components/CustomSelect';
import { resolveBrandIdentity } from '@/lib/idFormatters';

export const Route = createFileRoute('/admin/customers/')({
  component: AdminCustomersPage,
});

type CustomerSegment = 'all' | 'vip' | 'repeat' | 'first_time' | 'prospect' | 'wholesale';

function AdminCustomersPage() {
  const queryClient = useQueryClient();
  const routerSearchStr = useRouterState({ select: (s) => s.location.searchStr });

  const { data: brandSettings } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const res = await axios.get('/api/public/settings');
      return res.data;
    },
    staleTime: 60000,
  });
  const { legalName: brandLegalName } = resolveBrandIdentity(brandSettings);

  // Tab & Filter States
  const [activeTab, setActiveTab] = useState<CustomerSegment>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const q = new URLSearchParams(routerSearchStr || '').get('search');
    if (q !== null) setSearchQuery(q);
  }, [routerSearchStr]);
  
  // Drawer States
  const [selectedCustomerIdentifier, setSelectedCustomerIdentifier] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerActiveTab, setDrawerActiveTab] = useState<'orders' | 'addresses' | 'notes'>('orders');
  const [newNoteText, setNewNoteText] = useState('');

  // Wholesale Inquiries State
  const [isInquiryModalOpen, setIsInquiryModalOpen] = useState(false);
  const [inquiryForm, setInquiryForm] = useState({
    company_name: '',
    business_type: 'Restaurant / Cafe',
    contact_name: '',
    email: '',
    phone: '',
    city: '',
    state: '',
    estimated_monthly_volume: '25 - 50 kg',
    message: '',
  });

  // 1. Fetch Customers List Query
  const { data: customersData, isLoading, refetch } = useQuery({
    queryKey: ['admin-customers', activeTab, searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (activeTab !== 'all') params.append('segment', activeTab);
      if (searchQuery) params.append('search', searchQuery);
      const res = await axios.get(`/api/admin/customers?${params.toString()}`);
      return res.data;
    },
  });

  // 2. Fetch Wholesale Inquiries Query (Loaded when Wholesale tab active or for badge)
  const { data: inquiriesData, refetch: refetchInquiries } = useQuery({
    queryKey: ['admin-wholesale-inquiries'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/wholesale-inquiries');
      return res.data;
    },
  });

  // 3. Fetch Single Customer 360° Profile
  const { data: customer360Data, isLoading: is360Loading, refetch: refetch360 } = useQuery({
    queryKey: ['admin-customer-360', selectedCustomerIdentifier],
    queryFn: async () => {
      if (!selectedCustomerIdentifier) return null;
      const res = await axios.get(`/api/admin/customers/${selectedCustomerIdentifier}`);
      return res.data;
    },
    enabled: !!selectedCustomerIdentifier && isDrawerOpen,
  });

  // Mutations
  const addNoteMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.post('/api/admin/customers/notes', payload);
      return res.data;
    },
    onSuccess: () => {
      toast.success("CRM note added!");
      setNewNoteText('');
      refetch360();
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to add note.");
    },
  });

  const updateInquiryMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: any }) => {
      const res = await axios.patch(`/api/admin/wholesale-inquiries/${id}`, payload);
      return res.data;
    },
    onSuccess: (data: any) => {
      toast.success(data.message || "Inquiry updated!");
      queryClient.invalidateQueries({ queryKey: ['admin-wholesale-inquiries'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to update inquiry.");
    },
  });

  const createInquiryMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.post('/api/admin/wholesale-inquiries', payload);
      return res.data;
    },
    onSuccess: () => {
      toast.success("B2B wholesale inquiry recorded!");
      queryClient.invalidateQueries({ queryKey: ['admin-wholesale-inquiries'] });
      setIsInquiryModalOpen(false);
      setInquiryForm({
        company_name: '',
        business_type: 'Restaurant / Cafe',
        contact_name: '',
        email: '',
        phone: '',
        city: '',
        state: '',
        estimated_monthly_volume: '25 - 50 kg',
        message: '',
      });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to create inquiry.");
    },
  });

  const customers = customersData?.customers || [];
  const metrics = customersData?.metrics || {
    total_customers: 0,
    vip_count: 0,
    repeat_count: 0,
    first_time_count: 0,
    prospect_count: 0,
    wholesale_count: 0,
    total_ltv: 0,
    average_aov: 0,
  };

  const inquiries = inquiriesData?.inquiries?.data || [];
  const inquiryMetrics = inquiriesData?.metrics || {
    total_inquiries: 0,
    new: 0,
    contacted: 0,
    sampling: 0,
    converted: 0,
  };

  const customer360 = customer360Data?.customer;

  // Open Drawer
  const handleOpenDrawer = (identifier: string) => {
    setSelectedCustomerIdentifier(identifier);
    setDrawerActiveTab('orders');
    setIsDrawerOpen(true);
  };

  // WhatsApp Link Helper
  const getWhatsAppLink = (phone: string, name: string) => {
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const standardPhone = cleanPhone.startsWith('91') ? cleanPhone : `91${cleanPhone.replace(/^0+/, '')}`;
    const text = encodeURIComponent(`Hello ${name}, this is from ${brandLegalName} regarding your order.`);
    return `https://wa.me/${standardPhone}?text=${text}`;
  };

  // Export CSV
  const handleExportCSV = () => {
    if (customers.length === 0) {
      toast.error("No customers to export.");
      return;
    }
    const headers = ["Name", "Phone", "Email", "City", "State", "Segment", "Orders Count", "Total Spend (LTV)", "AOV", "Last Order Date", "Registered"];
    const rows = customers.map((c: any) => [
      `"${c.name}"`,
      c.phone,
      c.email,
      `"${c.city}"`,
      `"${c.state}"`,
      c.segment,
      c.orders_count,
      c.total_spend,
      c.aov,
      c.last_order_date || "",
      c.is_registered ? "Yes" : "No"
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r: any) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `orova_customers_${new Date().toISOString().split('T')[0]}.csv`);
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
              Customer Intelligence &amp; CRM
            </h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
              Phase 6
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Customer lifetime value (LTV), repeat buyer segmentation, direct WhatsApp/phone connectivity, and wholesale commercial leads.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              refetch();
              refetchInquiries();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs"
            title="Refresh Directory"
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
            onClick={() => setIsInquiryModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800 transition-all shadow-sm"
          >
            <Briefcase className="w-4 h-4" />
            <span>+ New B2B Lead</span>
          </button>
        </div>
      </div>

      {/* 2. Top Statistics Row */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-gray-100">
        
        {/* Metric 1: Total Customer Profiles */}
        <div className="px-4 py-2 first:pl-0">
          <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
            <span>Total Customer Profiles</span>
            <Users className="w-3.5 h-3.5 text-gray-400" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2">
            {metrics.total_customers}
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            Registered &amp; verified guest buyers
          </p>
        </div>

        {/* Metric 2: VIP & Repeat Buyers */}
        <div className="px-4 py-2">
          <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
            <span>VIP &amp; Repeat Buyers</span>
            <Star className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-600 mt-2 flex items-baseline gap-2">
            <span>{metrics.vip_count + metrics.repeat_count}</span>
            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
              {metrics.total_customers > 0 ? Math.round(((metrics.vip_count + metrics.repeat_count) / metrics.total_customers) * 100) : 0}% Repeat Rate
            </span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            {metrics.vip_count} VIPs • {metrics.repeat_count} repeat customers
          </p>
        </div>

        {/* Metric 3: Total Customer LTV */}
        <div className="px-4 py-2">
          <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
            <span>Total Customer LTV</span>
            <DollarSign className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-600 mt-2">
            ₹{Number(metrics.total_ltv || 0).toLocaleString()}
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            Cumulative brand revenue to date
          </p>
        </div>

        {/* Metric 4: Average Order Value */}
        <div className="px-4 py-2">
          <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
            <span>Average Order Value</span>
            <TrendingUp className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-indigo-600 mt-2">
            ₹{Number(metrics.average_aov || 0).toFixed(2)}
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            Average pouch basket size
          </p>
        </div>

      </div>

      {/* 3. Segmentation Tabs & Search Filter */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-4 shadow-2xs space-y-4">
        
        {/* Tabs Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar border-b border-gray-100 text-xs">
          {[
            { id: 'all', label: 'All Customers', count: metrics.total_customers },
            { id: 'vip', label: 'VIP Buyers', count: metrics.vip_count, highlight: 'gold' },
            { id: 'repeat', label: 'Repeat Customers', count: metrics.repeat_count },
            { id: 'first_time', label: 'First-Time Buyers', count: metrics.first_time_count },
            { id: 'wholesale', label: 'Wholesale & B2B Leads', count: inquiryMetrics.total_inquiries + metrics.wholesale_count, highlight: 'purple' },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as CustomerSegment)}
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
                    : tab.highlight === 'gold' && tab.count > 0
                    ? 'bg-amber-100 text-amber-800 font-bold'
                    : tab.highlight === 'purple' && tab.count > 0
                    ? 'bg-purple-100 text-purple-800 font-bold'
                    : 'bg-gray-100 text-gray-600'
                }`}>
                  {tab.count}
                </span>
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
              placeholder="Search customers by Customer ID, Name, Mobile Number, Email, or City..."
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

      {/* 4. MAIN DATA DISPLAY (CUSTOMERS DIRECTORY OR WHOLESALE LEADS) */}
      {activeTab === 'wholesale' ? (
        
        /* 4A: Wholesale & B2B Commercial Inquiries View */
        <div className="bg-white rounded-2xl border border-gray-200/80 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-purple-600" />
              <h3 className="font-bold text-sm text-gray-900">Commercial Wholesale Inquiries</h3>
            </div>
            <span className="text-xs text-gray-400">
              Hotels, restaurants, bakeries &amp; cloud kitchens requesting bulk dehydrated produce.
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  <th className="py-3 px-4">Lead Code &amp; Date</th>
                  <th className="py-3 px-4">Company &amp; Contact</th>
                  <th className="py-3 px-4">Direct Contact</th>
                  <th className="py-3 px-4">Est. Volume</th>
                  <th className="py-3 px-4">Inquiry Notes</th>
                  <th className="py-3 px-4">Lead Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {inquiries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-gray-400">
                      <Briefcase className="w-8 h-8 mx-auto text-gray-300 mb-2" />
                      <p className="font-semibold text-gray-700">No wholesale leads recorded yet</p>
                      <p className="text-[11px] mt-0.5">Click "+ New B2B Lead" above to record commercial inquiries.</p>
                    </td>
                  </tr>
                ) : (
                  inquiries.map((inq: any) => (
                    <tr key={inq.id} className="hover:bg-gray-50/80 transition-colors">
                      <td className="py-4 px-4">
                        <span className="font-mono font-bold text-gray-900">{inq.inquiry_code}</span>
                        <div className="text-[11px] text-gray-400 mt-0.5">
                          {new Date(inq.created_at).toLocaleDateString()}
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        <p className="font-bold text-gray-900">{inq.company_name || 'Individual Commercial'}</p>
                        <p className="text-[11px] text-gray-500">{inq.contact_name} • {inq.business_type}</p>
                        <p className="text-[10px] text-gray-400">{inq.city}, {inq.state}</p>
                      </td>

                      <td className="py-4 px-4">
                        <div className="flex items-center gap-1.5">
                          <a
                            href={`tel:${inq.phone}`}
                            className="p-1.5 rounded-lg bg-orange-50 text-[#EA580C] hover:bg-orange-100 transition-colors"
                            title="Call Contact"
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </a>
                          <a
                            href={getWhatsAppLink(inq.phone, inq.contact_name)}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors"
                            title="Open WhatsApp Chat"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </a>
                          <span className="font-mono font-medium text-gray-800">{inq.phone}</span>
                        </div>
                        <p className="text-[11px] text-gray-400 mt-0.5">{inq.email}</p>
                      </td>

                      <td className="py-4 px-4 font-semibold text-gray-800">
                        {inq.estimated_monthly_volume || 'Custom'}
                      </td>

                      <td className="py-4 px-4">
                        <p className="max-w-[200px] truncate text-gray-600" title={inq.message}>
                          {inq.message || inq.internal_notes || 'No message provided'}
                        </p>
                      </td>

                      {/* Lead Status with Inline Switcher */}
                      <td className="py-4 px-4">
                        <CustomSelect
                          value={inq.status}
                          onChange={(e) => {
                            updateInquiryMutation.mutate({
                              id: inq.id,
                              payload: { status: e.target.value },
                            });
                          }}
                          className={`min-h-7 py-1 text-[11px] font-bold rounded-full ${
                            inq.status === 'new' ? 'bg-amber-100 text-amber-900 border-amber-300' :
                            inq.status === 'contacted' ? 'bg-blue-100 text-blue-900 border-blue-300' :
                            inq.status === 'sampling' ? 'bg-purple-100 text-purple-900 border-purple-300' :
                            inq.status === 'converted' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' :
                            'bg-gray-100 text-gray-600 border-gray-300'
                          }`}
                        >
                          <option value="new">New Inquiry</option>
                          <option value="contacted">Contacted</option>
                          <option value="sampling">Sampling Sent</option>
                          <option value="converted">Converted Client</option>
                          <option value="closed">Closed / Inactive</option>
                        </CustomSelect>
                      </td>

                      <td className="py-4 px-4 text-right">
                        <a
                          href={getWhatsAppLink(inq.phone, inq.contact_name)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 shadow-2xs"
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

      ) : (

        /* 4B: Unified Customer Directory Table */
        <div className="bg-white rounded-2xl border border-gray-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Contact &amp; WhatsApp</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Segment</th>
                  <th className="py-3 px-4">Orders</th>
                  <th className="py-3 px-4">Lifetime Spend (LTV)</th>
                  <th className="py-3 px-4">Avg Basket (AOV)</th>
                  <th className="py-3 px-4">Last Order</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {isLoading ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-gray-400">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto text-gray-300 mb-2" />
                      <span>Loading customer intelligence...</span>
                    </td>
                  </tr>
                ) : customers.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-gray-400">
                      <Users className="w-8 h-8 mx-auto text-gray-300 mb-2" />
                      <p className="font-semibold text-gray-700">No customers found</p>
                      <p className="text-[11px] mt-0.5">Try adjusting your search query or segment filter tab.</p>
                    </td>
                  </tr>
                ) : (
                  customers.map((c: any) => {
                    return (
                      <tr 
                        key={c.identifier} 
                        className="hover:bg-gray-50/80 transition-colors group cursor-pointer"
                        onClick={() => handleOpenDrawer(c.identifier)}
                      >
                        {/* Customer & Registered Status */}
                        <td className="py-4 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-orange-100 text-[#EA580C] font-bold text-xs flex items-center justify-center border border-orange-200 shrink-0">
                              {c.name ? c.name[0].toUpperCase() : 'C'}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-gray-900 group-hover:text-[#EA580C] transition-colors">
                                  {c.name}
                                </span>
                                {c.customer_code && (
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200">
                                    {c.customer_code}
                                  </span>
                                )}
                                {c.is_registered ? (
                                  <span className="text-[9px] font-semibold px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                    Account
                                  </span>
                                ) : (
                                  <span className="text-[9px] font-semibold px-1.5 py-0.2 rounded bg-gray-100 text-gray-500">
                                    Guest
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-gray-400">{c.email}</p>
                            </div>
                          </div>
                        </td>

                        {/* Contact & WhatsApp */}
                        <td className="py-4 px-4" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-1.5">
                            <a
                              href={`tel:${c.phone}`}
                              className="text-xs font-mono font-semibold text-gray-900 hover:text-[#EA580C] transition-colors"
                              title="Call customer"
                            >
                              {c.phone}
                            </a>

                            {c.phone && c.phone !== 'Not provided' && c.phone !== 'N/A' && (
                              <a
                                href={getWhatsAppLink(c.phone, c.name)}
                                target="_blank"
                                rel="noreferrer"
                                className="p-1 rounded-md text-emerald-600 hover:bg-emerald-50 transition-colors"
                                title="Open WhatsApp chat"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </td>

                        {/* City / State */}
                        <td className="py-4 px-4">
                          <p className="font-medium text-gray-800">{c.city}</p>
                          <p className="text-[11px] text-gray-400">{c.state}</p>
                        </td>

                        {/* Segment Badge */}
                        <td className="py-4 px-4">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            c.segment === 'vip'
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : c.segment === 'repeat'
                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                              : c.segment === 'wholesale'
                              ? 'bg-purple-100 text-purple-900 border border-purple-300'
                              : c.segment === 'first_time'
                              ? 'bg-blue-100 text-blue-900 border border-blue-200'
                              : 'bg-gray-100 text-gray-600'
                          }`}>
                            {c.segment === 'vip' && <Star className="w-3 h-3 text-amber-600 fill-amber-500" />}
                            {c.segment === 'wholesale' && <Briefcase className="w-3 h-3 text-purple-600" />}
                            <span className="capitalize">{c.segment.replace('_', ' ')}</span>
                          </span>
                        </td>

                        {/* Orders Count */}
                        <td className="py-4 px-4 font-mono font-bold text-gray-800">
                          {c.orders_count}
                        </td>

                        {/* LTV */}
                        <td className="py-4 px-4 font-mono font-bold text-gray-900 text-sm">
                          ₹{Number(c.total_spend).toFixed(2)}
                        </td>

                        {/* AOV */}
                        <td className="py-4 px-4 font-mono text-gray-600">
                          ₹{Number(c.aov).toFixed(2)}
                        </td>

                        {/* Last Order Date */}
                        <td className="py-4 px-4 text-gray-500 text-[11px]">
                          {c.last_order_date || 'No orders yet'}
                        </td>

                        {/* Actions */}
                        <td className="py-4 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            {c.phone && c.phone !== 'Not provided' && c.phone !== 'N/A' && (
                              <a
                                href={getWhatsAppLink(c.phone, c.name)}
                                target="_blank"
                                rel="noreferrer"
                                className="p-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
                                title="Open WhatsApp"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </a>
                            )}

                            <button
                              onClick={() => handleOpenDrawer(c.identifier)}
                              className="px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 font-semibold text-xs transition-colors shadow-2xs flex items-center gap-1"
                              title="Inspect 360 Profile"
                            >
                              <Eye className="w-3 h-3 text-gray-400" />
                              <span>360° Profile</span>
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

      )}

      {/* ============================================================== */}
      {/* 5. SLIDE-OVER DRAWER: CUSTOMER 360° PROFILE                   */}
      {/* ============================================================== */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div 
            onClick={() => setIsDrawerOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity" 
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-xl bg-white shadow-2xl border-l border-gray-200 flex flex-col justify-between animate-in slide-in-from-right duration-300">
              
              {/* Drawer Top Header */}
              <div className="p-6 border-b border-gray-100 bg-neutral-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-orange-600 text-white font-black text-lg flex items-center justify-center shadow-sm">
                    {customer360?.name ? customer360.name[0].toUpperCase() : 'C'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg font-bold">{customer360?.name || 'Customer Profile'}</h3>
                      {customer360?.customer_code && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-orange-500/20 text-orange-300 border border-orange-500/30">
                          {customer360.customer_code}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-800 text-orange-400 border border-neutral-700">
                        {customer360?.is_registered ? 'Registered User' : 'Verified Guest'}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      Joined on {customer360?.joined_at}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setIsDrawerOpen(false)}
                  className="p-2 text-neutral-400 hover:text-white rounded-lg transition-colors flex items-center gap-1 text-xs font-semibold"
                >
                  <ChevronRight className="w-4 h-4" />
                  <span>Close</span>
                </button>
              </div>

              {/* Drawer Scrollable Content */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
                
                {/* Contact Bar */}
                {customer360 && (
                  <div className="grid grid-cols-3 gap-2">
                    <a
                      href={`tel:${customer360.phone}`}
                      className="py-2.5 px-3 rounded-xl border border-gray-200 bg-gray-50 hover:bg-orange-50 hover:border-orange-200 text-gray-800 hover:text-[#EA580C] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <PhoneCall className="w-3.5 h-3.5 text-[#EA580C]" />
                      <span>Dial Call</span>
                    </a>

                    <a
                      href={getWhatsAppLink(customer360.phone, customer360.name)}
                      target="_blank"
                      rel="noreferrer"
                      className="py-2.5 px-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                      <span>WhatsApp</span>
                    </a>

                    <a
                      href={`mailto:${customer360.email}`}
                      className="py-2.5 px-3 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-800 font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5 text-gray-500" />
                      <span>Email</span>
                    </a>
                  </div>
                )}

                {/* Lifetime Metrics Strip */}
                {customer360 && (
                  <div className="grid grid-cols-4 gap-2 bg-neutral-950 text-white p-4 rounded-2xl shadow-lg border border-neutral-800 text-center">
                    <div>
                      <span className="text-[10px] uppercase text-neutral-400 font-bold block">Lifetime LTV</span>
                      <span className="text-base font-black font-mono text-[#EA580C] mt-0.5 block">
                        ₹{Number(customer360.metrics?.total_spend || 0).toLocaleString()}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase text-neutral-400 font-bold block">Orders</span>
                      <span className="text-base font-bold font-mono mt-0.5 block">
                        {customer360.metrics?.orders_count || 0}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase text-neutral-400 font-bold block">Pouches</span>
                      <span className="text-base font-bold font-mono text-emerald-400 mt-0.5 block">
                        {customer360.metrics?.total_pouches_bought || 0}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase text-neutral-400 font-bold block">Avg Order</span>
                      <span className="text-base font-bold font-mono text-neutral-300 mt-0.5 block">
                        ₹{Number(customer360.metrics?.aov || 0).toFixed(0)}
                      </span>
                    </div>
                  </div>
                )}

                {/* Sub-tabs Inside Drawer */}
                <div className="flex border-b border-gray-100 gap-4 text-xs font-semibold">
                  <button
                    onClick={() => setDrawerActiveTab('orders')}
                    className={`pb-2.5 border-b-2 transition-colors flex items-center gap-1.5 ${
                      drawerActiveTab === 'orders'
                        ? 'border-[#EA580C] text-gray-900 font-bold'
                        : 'border-transparent text-gray-400 hover:text-gray-700'
                    }`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Orders ({customer360?.orders?.length || 0})</span>
                  </button>

                  <button
                    onClick={() => setDrawerActiveTab('addresses')}
                    className={`pb-2.5 border-b-2 transition-colors flex items-center gap-1.5 ${
                      drawerActiveTab === 'addresses'
                        ? 'border-[#EA580C] text-gray-900 font-bold'
                        : 'border-transparent text-gray-400 hover:text-gray-700'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Addresses ({customer360?.addresses?.length || 0})</span>
                  </button>

                  <button
                    onClick={() => setDrawerActiveTab('notes')}
                    className={`pb-2.5 border-b-2 transition-colors flex items-center gap-1.5 ${
                      drawerActiveTab === 'notes'
                        ? 'border-[#EA580C] text-gray-900 font-bold'
                        : 'border-transparent text-gray-400 hover:text-gray-700'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Staff Notes ({customer360?.notes?.length || 0})</span>
                  </button>
                </div>

                {/* Sub-tab 1: Orders History */}
                {drawerActiveTab === 'orders' && (
                  <div className="space-y-3">
                    {customer360?.orders?.length === 0 ? (
                      <div className="py-8 text-center text-gray-400 bg-gray-50 rounded-xl">
                        No orders recorded for this customer yet.
                      </div>
                    ) : (
                      customer360?.orders?.map((ord: any) => (
                        <div key={ord.id} className="p-3.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50/50 transition-colors space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-gray-900">{ord.order_number}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-800 capitalize">
                              {ord.status.replace('_', ' ')}
                            </span>
                          </div>

                          <div className="text-[11px] text-gray-600">
                            {ord.items?.map((it: any, i: number) => (
                              <div key={i} className="truncate">
                                • {it.quantity}x {it.product_name} ({it.variant_name})
                              </div>
                            ))}
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-[11px]">
                            <span className="text-gray-400">{new Date(ord.created_at).toLocaleDateString()}</span>
                            <span className="font-mono font-bold text-[#EA580C]">₹{Number(ord.total_amount).toFixed(2)}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Sub-tab 2: Saved Delivery Addresses */}
                {drawerActiveTab === 'addresses' && (
                  <div className="space-y-3">
                    {customer360?.addresses?.length === 0 ? (
                      <div className="py-8 text-center text-gray-400 bg-gray-50 rounded-xl">
                        No addresses on file.
                      </div>
                    ) : (
                      customer360?.addresses?.map((addr: any, i: number) => (
                        <div key={i} className="p-3.5 rounded-xl border border-gray-200 bg-white space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-gray-900">{addr.full_name || customer360.name}</span>
                            {addr.is_default && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700">
                                Default
                              </span>
                            )}
                          </div>
                          <p className="text-gray-600">{addr.address_line_1}</p>
                          {addr.address_line_2 && <p className="text-gray-500">{addr.address_line_2}</p>}
                          <p className="text-gray-600">{addr.city}, {addr.state} - {addr.pincode}</p>
                          <p className="text-gray-400 text-[11px]">Phone: {addr.phone_number || customer360.phone}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Sub-tab 3: Staff CRM Notes */}
                {drawerActiveTab === 'notes' && (
                  <div className="space-y-4">
                    {/* Add Note Form */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!newNoteText.trim()) return;
                        addNoteMutation.mutate({
                          note: newNoteText.trim(),
                          user_id: customer360.is_registered ? customer360.id : null,
                          customer_phone: customer360.phone,
                          customer_email: customer360.email,
                        });
                      }}
                      className="p-3.5 bg-gray-50 rounded-2xl border border-gray-200 space-y-2"
                    >
                      <span className="font-bold text-gray-800 block text-[11px]">Record Staff CRM Note</span>
                      <textarea
                        required
                        placeholder="Add taste preference, commercial request, restaurant chef note..."
                        value={newNoteText}
                        onChange={(e) => setNewNoteText(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-gray-200 text-xs bg-white focus:outline-none focus:border-black"
                        rows={3}
                      />
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={addNoteMutation.isPending}
                          className="px-4 py-1.5 rounded-xl bg-black text-white font-bold text-xs hover:bg-gray-800 transition-colors shadow-2xs flex items-center gap-1.5"
                        >
                          <Send className="w-3 h-3" />
                          <span>{addNoteMutation.isPending ? "Saving..." : "Save Note"}</span>
                        </button>
                      </div>
                    </form>

                    {/* Notes List */}
                    <div className="space-y-2.5">
                      {customer360?.notes?.length === 0 ? (
                        <div className="py-6 text-center text-gray-400 text-xs">
                          No notes added yet. Use the box above to add client intelligence.
                        </div>
                      ) : (
                        customer360?.notes?.map((n: any) => (
                          <div key={n.id} className="p-3 rounded-xl border border-gray-200 bg-white space-y-1">
                            <p className="text-gray-800 font-medium">{n.note}</p>
                            <div className="flex items-center justify-between text-[10px] text-gray-400 pt-1 border-t border-gray-50">
                              <span>Added by <strong>{n.creator?.name || 'Staff'}</strong></span>
                              <span>{new Date(n.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

              </div>

            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 6. MODAL: RECORD NEW B2B / WHOLESALE LEAD                      */}
      {/* ============================================================== */}
      {isInquiryModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 md:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Record Commercial B2B Lead</h3>
                <p className="text-xs text-gray-400">Capture restaurant, hotel, bakery, or export buyer bulk inquiry.</p>
              </div>
              <button 
                onClick={() => setIsInquiryModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                createInquiryMutation.mutate(inquiryForm);
              }}
              className="space-y-4 text-xs"
            >
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Company / Enterprise Name</label>
                <input
                  type="text"
                  value={inquiryForm.company_name}
                  onChange={(e) => setInquiryForm({ ...inquiryForm, company_name: e.target.value })}
                  placeholder="e.g. Spice Route Hospitality Pvt Ltd"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Contact Person *</label>
                  <input
                    type="text"
                    required
                    value={inquiryForm.contact_name}
                    onChange={(e) => setInquiryForm({ ...inquiryForm, contact_name: e.target.value })}
                    placeholder="e.g. Chef Vikram Sharma"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Business Segment *</label>
                  <CustomSelect
                    value={inquiryForm.business_type}
                    onChange={(e) => setInquiryForm({ ...inquiryForm, business_type: e.target.value })}
                    className="w-full"
                  >
                    <option value="Restaurant / Cafe">Restaurant / Cafe</option>
                    <option value="Cloud Kitchen Chain">Cloud Kitchen Chain</option>
                    <option value="Commercial Bakery">Commercial Bakery</option>
                    <option value="Food Processing / Co-packer">Food Processing / Co-packer</option>
                    <option value="Spice & Seasoning Blender">Spice &amp; Seasoning Blender</option>
                    <option value="Exporter / Merchant Trader">Exporter / Merchant Trader</option>
                  </CustomSelect>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Mobile Phone *</label>
                  <input
                    type="tel"
                    required
                    value={inquiryForm.phone}
                    onChange={(e) => setInquiryForm({ ...inquiryForm, phone: e.target.value })}
                    placeholder="+91 98200 12345"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={inquiryForm.email}
                    onChange={(e) => setInquiryForm({ ...inquiryForm, email: e.target.value })}
                    placeholder="vikram@spiceroute.com"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">City &amp; State</label>
                  <input
                    type="text"
                    value={inquiryForm.city}
                    onChange={(e) => setInquiryForm({ ...inquiryForm, city: e.target.value })}
                    placeholder="Mumbai, Maharashtra"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-gray-700">Est. Monthly Volume</label>
                  <CustomSelect
                    value={inquiryForm.estimated_monthly_volume}
                    onChange={(e) => setInquiryForm({ ...inquiryForm, estimated_monthly_volume: e.target.value })}
                    className="w-full"
                  >
                    <option value="10 - 25 kg">10 - 25 kg / month</option>
                    <option value="25 - 50 kg">25 - 50 kg / month</option>
                    <option value="100 - 250 kg">100 - 250 kg / month</option>
                    <option value="500+ kg">500+ kg / month (Commercial Bulk)</option>
                  </CustomSelect>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Specific Requirements / Message</label>
                <textarea
                  value={inquiryForm.message}
                  onChange={(e) => setInquiryForm({ ...inquiryForm, message: e.target.value })}
                  placeholder="e.g. Inquiring for 50kg monthly red onion flakes & 20kg beetroot powder for pizza sauce blending..."
                  className="w-full p-2.5 rounded-xl border border-gray-200 text-xs"
                  rows={3}
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsInquiryModalOpen(false)}
                  className="px-4 py-2 text-gray-500 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createInquiryMutation.isPending}
                  className="px-5 py-2.5 rounded-xl bg-black text-white font-bold"
                >
                  {createInquiryMutation.isPending ? "Saving Lead..." : "Save B2B Lead"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
