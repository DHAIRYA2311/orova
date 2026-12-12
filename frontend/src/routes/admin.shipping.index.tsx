import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { useState } from 'react';
import { 
  Truck, 
  Plus, 
  Search, 
  Download, 
  Check, 
  X, 
  Trash2, 
  Edit3, 
  MapPin, 
  ShieldCheck, 
  AlertCircle, 
  Clock, 
  Package, 
  Sparkles, 
  Layers, 
  Globe2, 
  Coins, 
  Zap,
  ArrowRight,
  Filter,
  CheckCircle2,
  ChevronRight
} from 'lucide-react';
import { toast } from 'sonner';
import { CustomSelect } from '@/components/CustomSelect';

export const Route = createFileRoute('/admin/shipping/')({
  component: AdminShippingPage,
});

type MainTab = 'pincodes' | 'rules' | 'bulk_tools';

function AdminShippingPage() {
  const queryClient = useQueryClient();

  // Top Level Tab
  const [activeTab, setActiveTab] = useState<MainTab>('pincodes');

  // Pincodes Filter & Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [serviceableFilter, setServiceableFilter] = useState<string>('all');
  const [codFilter, setCodFilter] = useState<string>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [stateFilter, setStateFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  // Modal States
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<any | null>(null);

  const [isPincodeModalOpen, setIsPincodeModalOpen] = useState(false);
  const [editingPincode, setEditingPincode] = useState<any | null>(null);

  const [isThresholdModalOpen, setIsThresholdModalOpen] = useState(false);
  const [newThresholdValue, setNewThresholdValue] = useState('499');

  // Form States: Shipping Rule
  const [ruleForm, setRuleForm] = useState({
    name: '',
    code: '',
    rule_type: 'flat_rate' as 'flat_rate' | 'weight_tiered' | 'order_value_tiered',
    base_charge: '50',
    free_shipping_threshold: '499',
    min_order_value: '0',
    base_weight_grams: '1000',
    weight_rate_per_kg: '40',
    estimated_days_min: '3',
    estimated_days_max: '5',
    is_cod_allowed: true,
    cod_charge: '0',
    is_active: true,
    is_default: false,
  });

  // Form States: Pincode
  const [pincodeForm, setPincodeForm] = useState({
    pincode: '',
    city_district: '',
    state: 'Gujarat',
    zone_tier: 'Tier-1' as 'Metro' | 'Tier-1' | 'Tier-2' | 'Remote / North-East',
    courier_partner: 'Delhivery',
    estimated_delivery_days: '3-5 Days',
    shipping_rule_id: '',
    is_serviceable: true,
    is_cod_available: true,
  });

  // Bulk Paste State
  const [bulkInput, setBulkInput] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  // Query: Rules
  const { data: rulesResponse, isLoading: isLoadingRules } = useQuery({
    queryKey: ['admin-shipping-rules'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/shipping/rules');
      return res.data?.data || [];
    },
  });

  // Query: Pincodes with metrics & filters
  const { data: pincodesResponse, isLoading: isLoadingPincodes, refetch: refetchPincodes } = useQuery({
    queryKey: ['admin-shipping-pincodes', page, searchQuery, serviceableFilter, codFilter, zoneFilter, stateFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.append('page', page.toString());
      if (searchQuery.trim()) params.append('search', searchQuery.trim());
      if (serviceableFilter !== 'all') params.append('serviceable', serviceableFilter);
      if (codFilter !== 'all') params.append('cod', codFilter);
      if (zoneFilter !== 'all') params.append('zone_tier', zoneFilter);
      if (stateFilter !== 'all') params.append('state', stateFilter);

      const res = await axios.get(`/api/admin/shipping/pincodes?${params.toString()}`);
      return res.data;
    },
  });

  const pincodes = pincodesResponse?.data || [];
  const metrics = pincodesResponse?.metrics || {
    total_pincodes: 0,
    serviceable_count: 0,
    unserviceable_count: 0,
    cod_count: 0,
    states_count: 0,
    active_rules_count: 0,
    free_shipping_threshold: 499.00,
  };
  const availableStates = pincodesResponse?.states || [];

  // Mutations: Rules
  const ruleMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (editingRule) {
        const res = await axios.put(`/api/admin/shipping/rules/${editingRule.id}`, payload);
        return res.data;
      } else {
        const res = await axios.post('/api/admin/shipping/rules', payload);
        return res.data;
      }
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Shipping rule saved');
      setIsRuleModalOpen(false);
      setEditingRule(null);
      queryClient.invalidateQueries({ queryKey: ['admin-shipping-rules'] });
      queryClient.invalidateQueries({ queryKey: ['admin-shipping-pincodes'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to save shipping rule');
    },
  });

  const toggleRuleMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.patch(`/api/admin/shipping/rules/${id}/toggle`);
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      queryClient.invalidateQueries({ queryKey: ['admin-shipping-rules'] });
    },
  });

  const deleteRuleMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.delete(`/api/admin/shipping/rules/${id}`);
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      queryClient.invalidateQueries({ queryKey: ['admin-shipping-rules'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to delete rule');
    },
  });

  // Mutations: Pincodes
  const pincodeMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (editingPincode) {
        const res = await axios.put(`/api/admin/shipping/pincodes/${editingPincode.id}`, payload);
        return res.data;
      } else {
        const res = await axios.post('/api/admin/shipping/pincodes', payload);
        return res.data;
      }
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Pincode saved successfully');
      setIsPincodeModalOpen(false);
      setEditingPincode(null);
      queryClient.invalidateQueries({ queryKey: ['admin-shipping-pincodes'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to save pincode');
    },
  });

  const toggleServiceableMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.patch(`/api/admin/shipping/pincodes/${id}/toggle-service`);
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      queryClient.invalidateQueries({ queryKey: ['admin-shipping-pincodes'] });
    },
  });

  const toggleCodMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.patch(`/api/admin/shipping/pincodes/${id}/toggle-cod`);
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      queryClient.invalidateQueries({ queryKey: ['admin-shipping-pincodes'] });
    },
  });

  const deletePincodeMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.delete(`/api/admin/shipping/pincodes/${id}`);
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      queryClient.invalidateQueries({ queryKey: ['admin-shipping-pincodes'] });
    },
  });

  // Mutation: Global Threshold Update
  const thresholdMutation = useMutation({
    mutationFn: async (val: number) => {
      const res = await axios.post('/api/admin/shipping/threshold', { free_shipping_threshold: val });
      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      setIsThresholdModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['admin-shipping-rules'] });
      queryClient.invalidateQueries({ queryKey: ['admin-shipping-pincodes'] });
    },
  });

  const handleOpenAddRule = () => {
    setEditingRule(null);
    setRuleForm({
      name: '',
      code: '',
      rule_type: 'flat_rate',
      base_charge: '50',
      free_shipping_threshold: '499',
      min_order_value: '0',
      base_weight_grams: '1000',
      weight_rate_per_kg: '40',
      estimated_days_min: '3',
      estimated_days_max: '5',
      is_cod_allowed: true,
      cod_charge: '0',
      is_active: true,
      is_default: false,
    });
    setIsRuleModalOpen(true);
  };

  const handleOpenEditRule = (rule: any) => {
    setEditingRule(rule);
    setRuleForm({
      name: rule.name,
      code: rule.code,
      rule_type: rule.rule_type,
      base_charge: rule.base_charge?.toString() || '50',
      free_shipping_threshold: rule.free_shipping_threshold?.toString() || '499',
      min_order_value: rule.min_order_value?.toString() || '0',
      base_weight_grams: rule.base_weight_grams?.toString() || '1000',
      weight_rate_per_kg: rule.weight_rate_per_kg?.toString() || '40',
      estimated_days_min: rule.estimated_days_min?.toString() || '3',
      estimated_days_max: rule.estimated_days_max?.toString() || '5',
      is_cod_allowed: rule.is_cod_allowed,
      cod_charge: rule.cod_charge?.toString() || '0',
      is_active: rule.is_active,
      is_default: rule.is_default,
    });
    setIsRuleModalOpen(true);
  };

  const handleOpenAddPincode = () => {
    setEditingPincode(null);
    setPincodeForm({
      pincode: '',
      city_district: '',
      state: 'Gujarat',
      zone_tier: 'Tier-1',
      courier_partner: 'Delhivery',
      estimated_delivery_days: '3-5 Days',
      shipping_rule_id: '',
      is_serviceable: true,
      is_cod_available: true,
    });
    setIsPincodeModalOpen(true);
  };

  const handleOpenEditPincode = (pin: any) => {
    setEditingPincode(pin);
    setPincodeForm({
      pincode: pin.pincode,
      city_district: pin.city_district,
      state: pin.state,
      zone_tier: pin.zone_tier,
      courier_partner: pin.courier_partner || 'Delhivery',
      estimated_delivery_days: pin.estimated_delivery_days || '3-5 Days',
      shipping_rule_id: pin.shipping_rule_id?.toString() || '',
      is_serviceable: pin.is_serviceable,
      is_cod_available: pin.is_cod_available,
    });
    setIsPincodeModalOpen(true);
  };

  const handleExportCSV = () => {
    if (pincodes.length === 0) {
      toast.error('No pincodes to export');
      return;
    }
    const headers = ['PIN Code', 'City / District', 'State', 'Zone Tier', 'Courier', 'Delivery Days', 'Serviceable', 'COD Available'];
    const rows = pincodes.map((p: any) => [
      p.pincode,
      `"${p.city_district.replace(/"/g, '""')}"`,
      `"${p.state.replace(/"/g, '""')}"`,
      p.zone_tier,
      p.courier_partner,
      `"${p.estimated_delivery_days}"`,
      p.is_serviceable ? 'Yes' : 'No',
      p.is_cod_available ? 'Yes' : 'No',
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `orova-india-pincodes-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Pincodes exported to CSV');
  };

  const handleBulkSubmit = async () => {
    if (!bulkInput.trim()) {
      toast.error('Please paste pincode data');
      return;
    }

    setIsImporting(true);
    try {
      // Parse CSV/line format: PINCODE, CITY, STATE, ZONE (optional), COURIER (optional)
      const lines = bulkInput.trim().split('\n');
      const parsedPincodes: any[] = [];

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#') || line.toLowerCase().includes('pincode')) continue;
        
        const parts = line.split(',').map(s => s.trim().replace(/^["']|["']$/g, ''));
        if (parts.length >= 1 && /^[1-9][0-9]{5}$/.test(parts[0])) {
          parsedPincodes.push({
            pincode: parts[0],
            city_district: parts[1] || 'Metro City',
            state: parts[2] || 'India',
            zone_tier: parts[3] || 'Tier-1',
            courier_partner: parts[4] || 'Delhivery',
            estimated_delivery_days: parts[5] || '3-5 Days',
            is_serviceable: true,
            is_cod_available: true,
          });
        }
      }

      if (parsedPincodes.length === 0) {
        toast.error('No valid 6-digit Indian PIN codes detected in input');
        setIsImporting(false);
        return;
      }

      const res = await axios.post('/api/admin/shipping/pincodes/bulk-import', { pincodes: parsedPincodes });
      toast.success(res.data?.message || `Imported ${parsedPincodes.length} pincodes`);
      setBulkInput('');
      queryClient.invalidateQueries({ queryKey: ['admin-shipping-pincodes'] });
      setActiveTab('pincodes');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to process bulk import');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 p-6 md:p-8 space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight font-display">Shipping & Delivery</h1>
            <span className="bg-emerald-100 text-emerald-800 text-xs px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1">
              <Truck className="w-3 h-3 text-emerald-700" />
              Pan-India Logistics
            </span>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            Configure delivery rate profiles, free shipping thresholds, courier networks, and postal code serviceability across India.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setNewThresholdValue(metrics.free_shipping_threshold.toString());
              setIsThresholdModalOpen(true);
            }}
            className="px-3.5 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-xs font-semibold hover:bg-gray-50 transition-all flex items-center gap-1.5 shadow-sm"
            title="Update free delivery threshold"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Free Shipping: <strong>₹{metrics.free_shipping_threshold}</strong></span>
          </button>

          <button
            onClick={handleExportCSV}
            className="px-3.5 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-xs font-semibold hover:bg-gray-50 transition-all flex items-center gap-1.5 shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={handleOpenAddPincode}
            className="px-4 py-2 bg-gray-900 text-white rounded-xl text-xs font-semibold hover:bg-black transition-all flex items-center gap-2 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add PIN Code</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {/* Metric 1: Free Shipping Threshold */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-sm relative group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Free Delivery</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Zap className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-1">
            <span className="text-2xl font-black text-gray-900 font-mono">₹{metrics.free_shipping_threshold}</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">Minimum cart subtotal</p>
        </div>

        {/* Metric 2: Active Rate Profiles */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Rate Profiles</span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Layers className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-black text-gray-900 font-mono">{metrics.active_rules_count}</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">Operational shipping rules</p>
        </div>

        {/* Metric 3: Serviceable Pincodes */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Active PINs</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-600 font-mono">{metrics.serviceable_count}</span>
            <span className="text-xs text-gray-400 font-mono">/ {metrics.total_pincodes}</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">Delivery active</p>
        </div>

        {/* Metric 4: Unserviceable / Waitlist */}
        <div className={`p-4 rounded-2xl border shadow-sm transition-all ${
          metrics.unserviceable_count > 0 ? 'bg-amber-50/60 border-amber-200' : 'bg-white border-gray-200/80'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Waitlist PINs</span>
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
              metrics.unserviceable_count > 0 ? 'bg-amber-100 text-amber-800' : 'bg-gray-50 text-gray-400'
            }`}>
              <Clock className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className={`text-2xl font-black font-mono ${metrics.unserviceable_count > 0 ? 'text-amber-800' : 'text-gray-900'}`}>
              {metrics.unserviceable_count}
            </span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">Capture customer demand</p>
        </div>

        {/* Metric 5: Cash on Delivery Coverage */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">COD Active</span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Coins className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-purple-700 font-mono">{metrics.cod_count}</span>
            <span className="text-xs text-gray-400">
              ({metrics.total_pincodes > 0 ? Math.round((metrics.cod_count / metrics.total_pincodes) * 100) : 0}%)
            </span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">Cash on delivery enabled</p>
        </div>

        {/* Metric 6: State Coverage */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">State Coverage</span>
            <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
              <Globe2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-black text-gray-900 font-mono">{metrics.states_count}</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">Indian States &amp; UTs</p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-gray-200 pb-2">
        <button
          onClick={() => setActiveTab('pincodes')}
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 ${
            activeTab === 'pincodes'
              ? 'bg-gray-900 text-white shadow-sm'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>India PIN Codes Directory</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
            activeTab === 'pincodes' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
          }`}>
            {metrics.total_pincodes}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('rules')}
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 ${
            activeTab === 'rules'
              ? 'bg-gray-900 text-white shadow-sm'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Delivery Rate Profiles</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
            activeTab === 'rules' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
          }`}>
            {rulesResponse?.length || 0}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('bulk_tools')}
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 ${
            activeTab === 'bulk_tools'
              ? 'bg-gray-900 text-white shadow-sm'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Bulk Import &amp; CSV Tools</span>
        </button>
      </div>

      {/* TAB 1: PINCODES DIRECTORY */}
      {activeTab === 'pincodes' && (
        <div className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden">
          {/* Filter Bar */}
          <div className="p-4 md:p-6 border-b border-gray-100 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {/* Search input */}
              <div className="lg:col-span-2 relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search PIN code, city, district, state, or courier..."
                  className="w-full pl-9 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-gray-900 focus:bg-white transition-all"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Serviceability Filter */}
              <CustomSelect
                value={serviceableFilter}
                onChange={(e) => {
                  setServiceableFilter(e.target.value);
                  setPage(1);
                }}
                className="w-44"
              >
                <option value="all">All Serviceability</option>
                <option value="true">✅ Serviceable Only</option>
                <option value="false">⚠️ Unserviceable / Waitlist</option>
              </CustomSelect>

              {/* COD Filter */}
              <CustomSelect
                value={codFilter}
                onChange={(e) => {
                  setCodFilter(e.target.value);
                  setPage(1);
                }}
                className="w-44"
              >
                <option value="all">All Payment Types</option>
                <option value="true">💵 COD Enabled</option>
                <option value="false">💳 Prepaid / UPI Only</option>
              </CustomSelect>

              {/* State Filter */}
              <CustomSelect
                value={stateFilter}
                onChange={(e) => {
                  setStateFilter(e.target.value);
                  setPage(1);
                }}
                searchable
                className="w-44"
              >
                <option value="all">All States &amp; UTs</option>
                {availableStates.map((st: string) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </CustomSelect>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400 font-semibold text-[11px] bg-gray-50/50 uppercase tracking-wider">
                  <th className="py-3.5 px-5">PIN Code &amp; City</th>
                  <th className="py-3.5 px-4">State &amp; Zone</th>
                  <th className="py-3.5 px-4">Shipping Profile</th>
                  <th className="py-3.5 px-4">Courier Partner</th>
                  <th className="py-3.5 px-4">Delivery Window</th>
                  <th className="py-3.5 px-4 text-center">Serviceable</th>
                  <th className="py-3.5 px-4 text-center">COD</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {isLoadingPincodes ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-gray-400 text-xs">
                      <div className="w-6 h-6 border-2 border-gray-300 border-t-gray-900 rounded-full animate-spin mx-auto mb-2" />
                      Loading India PIN codes directory...
                    </td>
                  </tr>
                ) : pincodes.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-16 text-center text-gray-400 text-xs space-y-2">
                      <MapPin className="w-8 h-8 mx-auto text-gray-300" />
                      <p className="font-semibold text-gray-700">No PIN codes found</p>
                      <p className="text-gray-400">Try adjusting your search query or filters.</p>
                      <button
                        onClick={handleOpenAddPincode}
                        className="mt-2 px-3.5 py-1.5 bg-gray-900 text-white rounded-lg text-xs font-semibold"
                      >
                        + Add PIN Code
                      </button>
                    </td>
                  </tr>
                ) : (
                  pincodes.map((pin: any) => (
                    <tr key={pin.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm text-gray-900 tracking-wider">
                            {pin.pincode}
                          </span>
                        </div>
                        <span className="text-xs text-gray-600 block mt-0.5">{pin.city_district}</span>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="font-medium text-gray-800 block">{pin.state}</span>
                        <span className={`inline-block text-[10px] px-2 py-0.5 rounded-md font-semibold mt-0.5 ${
                          pin.zone_tier === 'Metro'
                            ? 'bg-purple-100 text-purple-800'
                            : pin.zone_tier === 'Tier-1'
                            ? 'bg-blue-100 text-blue-800'
                            : pin.zone_tier === 'Tier-2'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}>
                          {pin.zone_tier}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        {pin.shipping_rule ? (
                          <div>
                            <span className="font-semibold text-gray-800 text-xs">{pin.shipping_rule.name}</span>
                            <span className="text-[10px] text-gray-400 block font-mono">
                              ₹{pin.shipping_rule.base_charge} / Free @ ₹{pin.shipping_rule.free_shipping_threshold}
                            </span>
                          </div>
                        ) : (
                          <span className="text-gray-400 text-xs italic">Default Pan-India</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1.5 font-medium text-gray-700 bg-gray-50 border border-gray-200 px-2.5 py-1 rounded-lg text-xs">
                          <Truck className="w-3 h-3 text-gray-500" />
                          <span>{pin.courier_partner}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-gray-700 font-medium">
                        {pin.estimated_delivery_days}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => toggleServiceableMutation.mutate(pin.id)}
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full border transition-all ${
                            pin.is_serviceable
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                          }`}
                          title="Click to toggle serviceability"
                        >
                          {pin.is_serviceable ? 'Serviceable' : 'Unserviceable'}
                        </button>
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => toggleCodMutation.mutate(pin.id)}
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full border transition-all ${
                            pin.is_cod_available
                              ? 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100'
                              : 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200'
                          }`}
                          title="Click to toggle Cash on Delivery"
                        >
                          {pin.is_cod_available ? 'COD Yes' : 'Prepaid Only'}
                        </button>
                      </td>

                      <td className="py-3.5 px-5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenEditPincode(pin)}
                            className="p-1.5 text-gray-400 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
                            title="Edit Pincode"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              if (confirm(`Remove PIN code ${pin.pincode} (${pin.city_district})?`)) {
                                deletePincodeMutation.mutate(pin.id);
                              }
                            }}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Delete Pincode"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pincodesResponse && pincodesResponse.last_page > 1 && (
            <div className="p-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
              <span>
                Page <strong>{pincodesResponse.current_page}</strong> of <strong>{pincodesResponse.last_page}</strong> ({pincodesResponse.total} total PIN codes)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={pincodesResponse.current_page <= 1}
                  className="px-3 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  onClick={() => setPage(p => Math.min(pincodesResponse.last_page, p + 1))}
                  disabled={pincodesResponse.current_page >= pincodesResponse.last_page}
                  className="px-3 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DELIVERY RULES & RATES */}
      {activeTab === 'rules' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-gray-900">Delivery Rate Cards &amp; Calculation Rules</h3>
              <p className="text-xs text-gray-500">Base shipping charges, free shipping thresholds, and weight surcharges applied at checkout</p>
            </div>
            <button
              onClick={handleOpenAddRule}
              className="px-4 py-2 bg-gray-900 text-white rounded-xl text-xs font-semibold hover:bg-black transition-all flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add Rate Profile</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {isLoadingRules ? (
              <div className="col-span-2 p-12 text-center text-gray-400 text-xs">Loading shipping rate rules...</div>
            ) : rulesResponse?.length === 0 ? (
              <div className="col-span-2 p-12 text-center text-gray-400 text-xs">No delivery rules defined. Click "+ Add Rate Profile".</div>
            ) : (
              rulesResponse.map((rule: any) => (
                <div
                  key={rule.id}
                  className={`bg-white rounded-3xl border p-6 space-y-4 shadow-sm transition-all ${
                    rule.is_default
                      ? 'border-gray-900 ring-1 ring-gray-900'
                      : 'border-gray-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-base text-gray-900">{rule.name}</h4>
                        {rule.is_default && (
                          <span className="bg-gray-900 text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                            Default
                          </span>
                        )}
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                          rule.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-500'
                        }`}>
                          {rule.is_active ? 'Active' : 'Disabled'}
                        </span>
                      </div>
                      <span className="text-xs font-mono text-gray-400 block mt-0.5">{rule.code}</span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleOpenEditRule(rule)}
                        className="p-1.5 text-gray-400 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
                        title="Edit Rule"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {!rule.is_default && (
                        <button
                          onClick={() => {
                            if (confirm(`Delete rule "${rule.name}"?`)) {
                              deleteRuleMutation.mutate(rule.id);
                            }
                          }}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete Rule"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Pricing Matrix Breakdown */}
                  <div className="grid grid-cols-3 gap-3 p-3.5 bg-gray-50 rounded-2xl text-xs">
                    <div>
                      <span className="text-[11px] text-gray-400 block">Base Fee</span>
                      <span className="font-mono font-bold text-gray-900 text-sm">₹{rule.base_charge}</span>
                    </div>

                    <div>
                      <span className="text-[11px] text-gray-400 block">Free Shipping Above</span>
                      <span className="font-mono font-bold text-emerald-600 text-sm">
                        {rule.free_shipping_threshold ? `₹${rule.free_shipping_threshold}` : 'None'}
                      </span>
                    </div>

                    <div>
                      <span className="text-[11px] text-gray-400 block">Delivery Window</span>
                      <span className="font-mono font-bold text-gray-800 text-sm">
                        {rule.estimated_days_min}–{rule.estimated_days_max} Days
                      </span>
                    </div>
                  </div>

                  {/* Weight / COD Details */}
                  <div className="flex flex-wrap items-center justify-between text-xs text-gray-500 pt-2 border-t border-gray-100 gap-2">
                    <div className="flex items-center gap-3">
                      <span>Type: <strong className="text-gray-800 uppercase">{rule.rule_type.replace('_', ' ')}</strong></span>
                      {rule.rule_type === 'weight_tiered' && (
                        <span>Extra: <strong className="text-gray-800">₹{rule.weight_rate_per_kg}/kg</strong> above {rule.base_weight_grams}g</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`text-[11px] font-semibold ${rule.is_cod_allowed ? 'text-purple-700' : 'text-gray-400'}`}>
                        {rule.is_cod_allowed ? 'COD Allowed' : 'No COD'}
                      </span>
                      <button
                        onClick={() => toggleRuleMutation.mutate(rule.id)}
                        className={`text-[11px] px-2 py-0.5 rounded-lg font-semibold border ${
                          rule.is_active ? 'border-gray-200 text-gray-600 hover:bg-gray-100' : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {rule.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: BULK IMPORT & COVERAGE TOOLS */}
      {activeTab === 'bulk_tools' && (
        <div className="bg-white rounded-3xl border border-gray-200 p-6 md:p-8 space-y-6 max-w-4xl shadow-sm">
          <div>
            <h3 className="text-base font-bold text-gray-900">Bulk PIN Code Importer</h3>
            <p className="text-xs text-gray-500 mt-1">
              Quickly paste comma-separated or multi-line PIN code data to expand logistics coverage.
            </p>
          </div>

          <div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl text-xs text-blue-900 space-y-1">
            <p className="font-bold flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-blue-600" />
              Supported Paste Format:
            </p>
            <p className="font-mono text-[11px] text-blue-800">
              PINCODE, City / District, State, Zone Tier, Courier, Delivery Days
            </p>
            <p className="text-[11px] text-blue-700 italic">
              Example: 380015, Ahmedabad Satellite, Gujarat, Tier-1, BlueDart, 1-2 Days
            </p>
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-700 block mb-1">
              Paste PIN Code Data (One per line)
            </label>
            <textarea
              rows={8}
              value={bulkInput}
              onChange={(e) => setBulkInput(e.target.value)}
              placeholder={`380001, Ahmedabad, Gujarat, Tier-1, BlueDart, 1-2 Days\n400001, Mumbai, Maharashtra, Metro, BlueDart, 2-3 Days\n560001, Bengaluru, Karnataka, Metro, Delhivery, 2-3 Days`}
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 font-mono text-xs focus:outline-none focus:border-black"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              onClick={() => setBulkInput('')}
              className="px-4 py-2 text-xs font-semibold text-gray-500 hover:text-gray-800"
            >
              Clear
            </button>
            <button
              onClick={handleBulkSubmit}
              disabled={isImporting || !bulkInput.trim()}
              className="px-6 py-2.5 bg-gray-900 text-white rounded-xl text-xs font-semibold hover:bg-black disabled:opacity-50 flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{isImporting ? 'Processing Import...' : 'Import PIN Codes'}</span>
            </button>
          </div>
        </div>
      )}

      {/* MODAL 1: ADD / EDIT SHIPPING RULE */}
      {isRuleModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 md:p-8 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="font-bold text-lg text-gray-900">
                  {editingRule ? 'Edit Shipping Rate Profile' : 'Add Delivery Rate Profile'}
                </h3>
                <p className="text-xs text-gray-400">Configure base charge, free delivery threshold, and weight tiers</p>
              </div>
              <button
                onClick={() => setIsRuleModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                ruleMutation.mutate({
                  ...ruleForm,
                  base_charge: parseFloat(ruleForm.base_charge),
                  free_shipping_threshold: ruleForm.free_shipping_threshold ? parseFloat(ruleForm.free_shipping_threshold) : null,
                  min_order_value: parseFloat(ruleForm.min_order_value || '0'),
                  base_weight_grams: parseInt(ruleForm.base_weight_grams || '1000'),
                  weight_rate_per_kg: ruleForm.weight_rate_per_kg ? parseFloat(ruleForm.weight_rate_per_kg) : null,
                  estimated_days_min: parseInt(ruleForm.estimated_days_min),
                  estimated_days_max: parseInt(ruleForm.estimated_days_max),
                  cod_charge: parseFloat(ruleForm.cod_charge || '0'),
                });
              }}
              className="space-y-4"
            >
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">
                  Profile Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={ruleForm.name}
                  onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })}
                  placeholder="e.g. Standard Pan-India Fast Delivery"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Identifier Code</label>
                  <input
                    type="text"
                    value={ruleForm.code}
                    onChange={(e) => setRuleForm({ ...ruleForm, code: e.target.value.toUpperCase() })}
                    placeholder="PAN_INDIA_STD"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-mono uppercase focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Calculation Method</label>
                  <CustomSelect
                    value={ruleForm.rule_type}
                    onChange={(e) => setRuleForm({ ...ruleForm, rule_type: e.target.value })}
                    className="w-full"
                  >
                    <option value="flat_rate">Flat Rate</option>
                    <option value="weight_tiered">Weight Tiered (Surcharge)</option>
                    <option value="order_value_tiered">Order Value Tiered</option>
                  </CustomSelect>
                </div>
              </div>

              {/* Base Charge & Free Shipping Threshold */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    Base Delivery Fee (₹) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={ruleForm.base_charge}
                    onChange={(e) => setRuleForm({ ...ruleForm, base_charge: e.target.value })}
                    placeholder="50"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-mono font-bold focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    Free Shipping Threshold (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={ruleForm.free_shipping_threshold}
                    onChange={(e) => setRuleForm({ ...ruleForm, free_shipping_threshold: e.target.value })}
                    placeholder="499"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-mono font-bold text-emerald-700 focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              {/* Delivery Window */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Min Days</label>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={ruleForm.estimated_days_min}
                    onChange={(e) => setRuleForm({ ...ruleForm, estimated_days_min: e.target.value })}
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Max Days</label>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={ruleForm.estimated_days_max}
                    onChange={(e) => setRuleForm({ ...ruleForm, estimated_days_max: e.target.value })}
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              {/* Checkboxes */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <label className="flex items-center gap-2 p-3 bg-gray-50 rounded-xl border border-gray-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ruleForm.is_cod_allowed}
                    onChange={(e) => setRuleForm({ ...ruleForm, is_cod_allowed: e.target.checked })}
                    className="rounded text-black focus:ring-black"
                  />
                  <span className="text-xs font-medium text-gray-700">Allow Cash on Delivery</span>
                </label>

                <label className="flex items-center gap-2 p-3 bg-gray-50 rounded-xl border border-gray-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ruleForm.is_default}
                    onChange={(e) => setRuleForm({ ...ruleForm, is_default: e.target.checked })}
                    className="rounded text-black focus:ring-black"
                  />
                  <span className="text-xs font-medium text-gray-700">Set as Pan-India Default</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsRuleModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={ruleMutation.isPending}
                  className="px-5 py-2.5 bg-gray-900 text-white rounded-xl text-xs font-semibold hover:bg-black disabled:opacity-50"
                >
                  {ruleMutation.isPending ? 'Saving...' : 'Save Rate Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD / EDIT PINCODE */}
      {isPincodeModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 md:p-8 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="font-bold text-lg text-gray-900">
                  {editingPincode ? `Edit PIN Code ${editingPincode.pincode}` : 'Add Indian PIN Code'}
                </h3>
                <p className="text-xs text-gray-400">Manage postal serviceability and courier routing</p>
              </div>
              <button
                onClick={() => setIsPincodeModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                pincodeMutation.mutate({
                  ...pincodeForm,
                  shipping_rule_id: pincodeForm.shipping_rule_id ? parseInt(pincodeForm.shipping_rule_id) : null,
                });
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    6-Digit PIN Code <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={pincodeForm.pincode}
                    onChange={(e) => setPincodeForm({ ...pincodeForm, pincode: e.target.value.replace(/\D/g, '') })}
                    placeholder="380001"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-mono font-bold tracking-wider focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    Zone Tier <span className="text-red-500">*</span>
                  </label>
                  <CustomSelect
                    value={pincodeForm.zone_tier}
                    onChange={(e) => setPincodeForm({ ...pincodeForm, zone_tier: e.target.value })}
                    className="w-full"
                  >
                    <option value="Metro">Metro</option>
                    <option value="Tier-1">Tier-1</option>
                    <option value="Tier-2">Tier-2</option>
                    <option value="Remote / North-East">Remote / North-East</option>
                  </CustomSelect>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    City / District <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={pincodeForm.city_district}
                    onChange={(e) => setPincodeForm({ ...pincodeForm, city_district: e.target.value })}
                    placeholder="Ahmedabad"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    State / UT <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={pincodeForm.state}
                    onChange={(e) => setPincodeForm({ ...pincodeForm, state: e.target.value })}
                    placeholder="Gujarat"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              {/* Courier & Delivery Days */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Courier Partner</label>
                  <CustomSelect
                    value={pincodeForm.courier_partner}
                    onChange={(e) => setPincodeForm({ ...pincodeForm, courier_partner: e.target.value })}
                    className="w-full"
                  >
                    <option value="Delhivery">Delhivery</option>
                    <option value="BlueDart">BlueDart</option>
                    <option value="DTDC">DTDC</option>
                    <option value="India Post">India Post</option>
                    <option value="Shadowfax">Shadowfax</option>
                  </CustomSelect>
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Delivery Window</label>
                  <input
                    type="text"
                    value={pincodeForm.estimated_delivery_days}
                    onChange={(e) => setPincodeForm({ ...pincodeForm, estimated_delivery_days: e.target.value })}
                    placeholder="2-3 Days"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              {/* Rate Profile Link */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">Assigned Rate Profile</label>
                <CustomSelect
                  value={pincodeForm.shipping_rule_id}
                  onChange={(e) => setPincodeForm({ ...pincodeForm, shipping_rule_id: e.target.value })}
                  className="w-full"
                >
                  <option value="">-- Use Default Pan-India Rule --</option>
                  {rulesResponse?.map((r: any) => (
                    <option key={r.id} value={r.id}>
                      {r.name} (₹{r.base_charge} / Free @ ₹{r.free_shipping_threshold})
                    </option>
                  ))}
                </CustomSelect>
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <label className="flex items-center gap-2 p-3 bg-gray-50 rounded-xl border border-gray-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pincodeForm.is_serviceable}
                    onChange={(e) => setPincodeForm({ ...pincodeForm, is_serviceable: e.target.checked })}
                    className="rounded text-black focus:ring-black"
                  />
                  <span className="text-xs font-medium text-gray-700">Serviceable Delivery</span>
                </label>

                <label className="flex items-center gap-2 p-3 bg-gray-50 rounded-xl border border-gray-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pincodeForm.is_cod_available}
                    onChange={(e) => setPincodeForm({ ...pincodeForm, is_cod_available: e.target.checked })}
                    className="rounded text-black focus:ring-black"
                  />
                  <span className="text-xs font-medium text-gray-700">COD Available</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsPincodeModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pincodeMutation.isPending}
                  className="px-5 py-2.5 bg-gray-900 text-white rounded-xl text-xs font-semibold hover:bg-black disabled:opacity-50"
                >
                  {pincodeMutation.isPending ? 'Saving...' : 'Save PIN Code'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: QUICK UPDATE FREE SHIPPING THRESHOLD */}
      {isThresholdModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-sm p-6 space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="font-bold text-base text-gray-900">Set Free Delivery Threshold</h3>
              <button
                onClick={() => setIsThresholdModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-gray-500">
              Orders equal to or above this cart subtotal will automatically qualify for 100% Free Delivery.
            </p>

            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1">
                Threshold Amount (₹)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">₹</span>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={newThresholdValue}
                  onChange={(e) => setNewThresholdValue(e.target.value)}
                  className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-mono font-bold focus:outline-none focus:border-black"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsThresholdModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => thresholdMutation.mutate(parseFloat(newThresholdValue))}
                disabled={thresholdMutation.isPending || !newThresholdValue}
                className="px-5 py-2 bg-gray-900 text-white rounded-xl text-xs font-semibold hover:bg-black disabled:opacity-50"
              >
                {thresholdMutation.isPending ? 'Updating...' : 'Update Threshold'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
