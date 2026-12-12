import { createFileRoute, Link, useRouterState } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { useState, useMemo, useEffect } from 'react';
import { renderIdPattern, deriveProductTokenFrontend, ID_DEFAULTS } from '@/lib/idFormatters';
import { CustomSelect } from '@/components/CustomSelect';
import { 
  Flame, 
  Plus, 
  Filter, 
  ArrowUpDown, 
  Download, 
  HelpCircle, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  X, 
  Scale, 
  ChevronLeft, 
  ChevronRight, 
  Sparkles, 
  Layers, 
  Eye, 
  Ban, 
  Trash2, 
  Calendar, 
  FileText, 
  Check, 
  Cpu, 
  RefreshCw, 
  AlertTriangle, 
  ArrowRight, 
  DollarSign, 
  Package, 
  Search, 
  ExternalLink,
  Play,
  Square,
  Activity,
  Gauge
} from 'lucide-react';

export const Route = createFileRoute('/admin/inventory/batches')({
  component: DehydrationBatchesPage,
});

function DehydrationBatchesPage() {
  const queryClient = useQueryClient();
  const routerSearchStr = useRouterState({ select: (s) => s.location.searchStr });
  const [showStats, setShowStats] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'in_progress' | 'completed' | 'cancelled'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const q = new URLSearchParams(routerSearchStr || '').get('search');
    if (q !== null) setSearchQuery(q);
  }, [routerSearchStr]);
  
  // Helper to open global machine drawer (mounted in admin root layout)
  const openMachineDrawer = () => {
    window.dispatchEvent(new CustomEvent('open-machine-drawer'));
  };

  // Live Stopwatch Ticker (updates every second)
  const [currentTime, setCurrentTime] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Modals
  const [isStartModalOpen, setIsStartModalOpen] = useState(false);
  const [completeBatchModal, setCompleteBatchModal] = useState<any | null>(null);
  const [viewBatchModal, setViewBatchModal] = useState<any | null>(null);

  // Start Batch Form States
  const [productId, setProductId] = useState('');
  const [rawMaterialId, setRawMaterialId] = useState('');
  const [rawInputKg, setRawInputKg] = useState('');
  const machineId = 'DEHYDRATOR-01'; // Default & sole machine
  const [overheads, setOverheads] = useState('500');
  const [notes, setNotes] = useState('');
  const [startError, setStartError] = useState('');

  // Complete Packaging Matrix Form States
  const [yieldKg, setYieldKg] = useState('');
  const [mfdDate, setMfdDate] = useState(new Date().toISOString().split('T')[0]);
  const [expiryDate, setExpiryDate] = useState(
    new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [packagingAllocations, setPackagingAllocations] = useState<{ [variantId: number]: number }>({});
  const [completeNotes, setCompleteNotes] = useState('');
  const [completeError, setCompleteError] = useState('');

  // 1. Fetch Batches
  const { data: batchesData, isLoading, refetch } = useQuery({
    queryKey: ['admin-batches'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/batches?per_page=100');
      return res.data;
    },
  });

  // 2. Fetch Raw Materials & Products
  const { data: rawMaterialsData, isLoading: isLoadingRawMaterials } = useQuery({
    queryKey: ['admin-raw-materials'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/raw-materials');
      return res.data;
    },
  });

  const { data: productsData, isLoading: isLoadingProducts } = useQuery({
    queryKey: ['admin-products'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/products?per_page=100');
      return res.data;
    },
  });

  const [variantId, setVariantId] = useState('');
  const [startMfdDate, setStartMfdDate] = useState(() => new Date().toISOString().split('T')[0]);

  const { data: settingsData } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/settings');
      return res.data;
    },
  });

  // Start Batch Mutation
  const startMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.post('/api/admin/batches', payload);
      return res.data;
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['admin-batches'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-metrics'] });
      queryClient.invalidateQueries({ queryKey: ['admin-raw-materials'] });
      setIsStartModalOpen(false);
      setProductId('');
      setVariantId('');
      setRawMaterialId('');
      setRawInputKg('');
      setNotes('');
      setStartError('');
      // Auto open machine drawer to show timer running!
      openMachineDrawer();
    },
    onError: (err: any) => {
      setStartError(err.response?.data?.message || 'Failed to start batch.');
    },
  });

  // Complete Packaging Mutation
  const completeMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: any }) => {
      const res = await axios.post(`/api/admin/batches/${id}/complete`, payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-batches'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-metrics'] });
      setCompleteBatchModal(null);
      setYieldKg('');
      setPackagingAllocations({});
      setCompleteNotes('');
      setCompleteError('');
    },
    onError: (err: any) => {
      setCompleteError(err.response?.data?.message || 'Failed to complete packaging.');
    },
  });

  // Cancel Batch Mutation
  const cancelMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.post(`/api/admin/batches/${id}/cancel`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-batches'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-metrics'] });
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Failed to cancel batch.');
    },
  });

  // Delete Batch Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.delete(`/api/admin/batches/${id}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-batches'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-metrics'] });
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Failed to delete batch.');
    },
  });

  const batches = useMemo(() => {
    return batchesData?.batches?.data || [];
  }, [batchesData]);

  const rawMaterials = useMemo(() => {
    return rawMaterialsData?.raw_materials || [];
  }, [rawMaterialsData]);

  const productsList = useMemo(() => {
    return productsData?.data || productsData?.products?.data || productsData?.products || [];
  }, [productsData]);

  const selectedStartProduct = useMemo(() => {
    return productsList.find((p: any) => String(p.id) === String(productId)) || null;
  }, [productsList, productId]);

  const selectedStartVariants = useMemo(() => {
    return selectedStartProduct?.variants || [];
  }, [selectedStartProduct]);

  const previewBatchCode = useMemo(() => {
    const settings = settingsData?.settings || {};
    const pattern = settings.batch_id_pattern || ID_DEFAULTS.batch_id_pattern;
    const brand = settings.id_brand_code || ID_DEFAULTS.id_brand_code;
    const selectedVar = selectedStartVariants.find((v: any) => String(v.id) === String(variantId));
    const varToken = selectedVar
      ? (selectedVar.weight_grams ? `${selectedVar.weight_grams}G` : String(selectedVar.name || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase())
      : '';
    return renderIdPattern(pattern, {
      brand,
      date: startMfdDate || new Date(),
      prod: deriveProductTokenFrontend(selectedStartProduct?.product_code || selectedStartProduct?.name || 'BT'),
      prodFull: selectedStartProduct?.name || 'BEETROOT',
      variant: varToken,
      weight: selectedVar?.weight_grams || '',
      rand3: '002',
      seq: 2,
    });
  }, [settingsData, selectedStartProduct, selectedStartVariants, variantId, startMfdDate]);

  // Active Batch in Machine
  const activeBatch = useMemo(() => {
    return batches.find((b: any) => b.status === 'in_progress');
  }, [batches]);

  // Timer Calculation Helper
  const getBatchDryingTime = (batch: any) => {
    if (!batch) return null;
    const start = batch.started_at ? new Date(batch.started_at).getTime() : new Date(batch.created_at).getTime();

    if (batch.status === 'completed') {
      if (batch.drying_duration_minutes) {
        const h = Math.floor(batch.drying_duration_minutes / 60);
        const m = batch.drying_duration_minutes % 60;
        return {
          isRunning: false,
          hours: h,
          minutes: m,
          seconds: 0,
          formatted: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`,
          label: h > 0 ? `${h}h ${m}m total` : `${m}m total`,
        };
      }
      const end = batch.completed_at ? new Date(batch.completed_at).getTime() : new Date(batch.updated_at).getTime();
      const diffSecs = Math.max(0, Math.floor((end - start) / 1000));
      const h = Math.floor(diffSecs / 3600);
      const m = Math.floor((diffSecs % 3600) / 60);
      const s = diffSecs % 60;
      return {
        isRunning: false,
        hours: h,
        minutes: m,
        seconds: s,
        formatted: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
        label: h > 0 ? `${h}h ${m}m total` : `${m}m ${s}s total`,
      };
    }

    if (batch.status === 'in_progress') {
      const diffSecs = Math.max(0, Math.floor((currentTime - start) / 1000));
      const h = Math.floor(diffSecs / 3600);
      const m = Math.floor((diffSecs % 3600) / 60);
      const s = diffSecs % 60;
      return {
        isRunning: true,
        hours: h,
        minutes: m,
        seconds: s,
        formatted: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
        label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`,
      };
    }

    return null;
  };

  const activeBatchTimer = useMemo(() => {
    return activeBatch ? getBatchDryingTime(activeBatch) : null;
  }, [activeBatch, currentTime]);

  // Selected Raw Material for Start Modal
  const selectedRawMaterial = useMemo(() => {
    if (!rawMaterialId) return null;
    return rawMaterials.find((m: any) => String(m.id) === String(rawMaterialId));
  }, [rawMaterialId, rawMaterials]);

  // Estimated Raw Cost for Start Modal
  const estimatedRawCost = useMemo(() => {
    const inputKg = parseFloat(rawInputKg) || 0;
    const rate = parseFloat(selectedRawMaterial?.average_cost_per_kg) || 0;
    return (inputKg * rate).toFixed(2);
  }, [rawInputKg, selectedRawMaterial]);

  // Available variants for the modal being completed
  const activeBatchVariants = useMemo(() => {
    if (!completeBatchModal) return [];
    if (completeBatchModal.product?.variants && completeBatchModal.product.variants.length > 0) {
      return completeBatchModal.product.variants;
    }
    const match = productsList.find((p: any) => p.id === completeBatchModal.product_id);
    return match?.variants || [];
  }, [completeBatchModal, productsList]);

  // Yield Math Calculations for Modal
  const totalYieldGrams = (parseFloat(yieldKg) || 0) * 1000;
  const totalPackagedGrams = activeBatchVariants.reduce(
    (acc: number, v: any) => acc + (packagingAllocations[v.id] || 0) * v.weight_grams,
    0
  );
  const remainingGrams = totalYieldGrams - totalPackagedGrams;

  const currentShrinkage = useMemo(() => {
    if (!completeBatchModal || !yieldKg) return null;
    const rawKg = parseFloat(completeBatchModal.raw_input_weight_kg) || 0;
    const dryKg = parseFloat(yieldKg) || 0;
    if (rawKg <= 0 || dryKg <= 0) return null;
    const yieldPct = ((dryKg / rawKg) * 100).toFixed(2);
    const shrinkPct = (100 - parseFloat(yieldPct)).toFixed(2);
    const ratio = (rawKg / dryKg).toFixed(1);
    const totalCost = (parseFloat(completeBatchModal.raw_material_cost) || 0) + (parseFloat(completeBatchModal.other_overheads_cost) || 0);
    const costPerDriedKg = (totalCost / dryKg).toFixed(2);
    return { yieldPct, shrinkPct, ratio, costPerDriedKg, totalCost };
  }, [completeBatchModal, yieldKg]);

  // KPI Calculations
  const completedBatches = batches.filter((b: any) => b.status === 'completed');
  const inProgressBatches = batches.filter((b: any) => b.status === 'in_progress');
  const cancelledBatches = batches.filter((b: any) => b.status === 'cancelled');

  const totalRawProcessed = completedBatches.reduce((acc: number, b: any) => acc + Number(b.raw_input_weight_kg || 0), 0);
  const totalDriedYield = completedBatches.reduce((acc: number, b: any) => acc + Number(b.dehydrated_yield_kg || 0), 0);
  const avgShrinkage = completedBatches.length > 0
    ? (completedBatches.reduce((acc: number, b: any) => acc + Number(b.shrinkage_percentage || 0), 0) / completedBatches.length).toFixed(1)
    : '92.0';

  // Filtered Batches
  const filteredBatches = useMemo(() => {
    return batches.filter((b: any) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const codeMatch = b.batch_code?.toLowerCase().includes(query);
        const prodMatch = b.product?.name?.toLowerCase().includes(query);
        const rawMatch = b.raw_material?.name?.toLowerCase().includes(query);
        const machineMatch = b.dehydrator_machine_id?.toLowerCase().includes(query);
        return codeMatch || prodMatch || rawMatch || machineMatch;
      }
      return true;
    });
  }, [batches, statusFilter, searchQuery]);

  const handleStartBatch = (e: React.FormEvent) => {
    e.preventDefault();
    setStartError('');
    const inputKg = parseFloat(rawInputKg);
    const available = parseFloat(selectedRawMaterial?.current_stock_kg || '0');

    if (inputKg > available) {
      setStartError(`Input weight (${inputKg} kg) exceeds available stock (${available} kg).`);
      return;
    }

    startMutation.mutate({
      product_id: parseInt(productId),
      product_variant_id: variantId ? parseInt(variantId) : undefined,
      mfd_date: startMfdDate || undefined,
      raw_material_id: parseInt(rawMaterialId),
      raw_input_weight_kg: inputKg,
      other_overheads_cost: parseFloat(overheads || '0'),
      dehydrator_machine_id: 'DEHYDRATOR-01',
      processing_notes: notes,
    });
  };

  const handleCompletePackaging = (e: React.FormEvent) => {
    e.preventDefault();
    setCompleteError('');

    const items = Object.entries(packagingAllocations)
      .filter(([_, qty]) => qty > 0)
      .map(([variantId, qty]) => ({
        product_variant_id: parseInt(variantId),
        quantity_pouches_packed: qty,
      }));

    if (items.length === 0) {
      setCompleteError('Please allocate at least one pouch size.');
      return;
    }

    if (remainingGrams < 0) {
      setCompleteError(`Total packaged weight (${totalPackagedGrams}g) exceeds actual dehydrated yield (${totalYieldGrams}g).`);
      return;
    }

    completeMutation.mutate({
      id: completeBatchModal.id,
      payload: {
        dehydrated_yield_kg: parseFloat(yieldKg),
        mfd_date: mfdDate,
        expiry_date: expiryDate,
        processing_notes: completeNotes || completeBatchModal.processing_notes,
        packaging_items: items,
      },
    });
  };

  const handleExportCSV = () => {
    if (batches.length === 0) return;
    const headers = ['Batch Code', 'Status', 'Product', 'Raw Material', 'Raw Input (kg)', 'Raw Cost (INR)', 'Overheads (INR)', 'Dried Yield (kg)', 'Shrinkage %', 'Cost/Dried Kg (INR)', 'Machine', 'Drying Duration (mins)', 'Started At', 'Completed At', 'MFD', 'Expiry', 'Date Created'];
    const rows = batches.map((b: any) => [
      b.batch_code,
      b.status,
      `"${b.product?.name || ''}"`,
      `"${b.raw_material?.name || ''}"`,
      b.raw_input_weight_kg,
      b.raw_material_cost,
      b.other_overheads_cost,
      b.dehydrated_yield_kg || 0,
      b.shrinkage_percentage || 0,
      b.cost_per_dried_kg || 0,
      `"${b.dehydrator_machine_id || 'DEHYDRATOR-01'}"`,
      b.drying_duration_minutes || '',
      b.started_at || '',
      b.completed_at || '',
      b.mfd_date || '',
      b.expiry_date || '',
      b.created_at?.split('T')[0] || ''
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r: any) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `orova_dehydration_batches_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 relative">

      {/* 0. Machine Monitor Drawer is handled globally by ActiveMachineDrawer */}

      {/* 1. Header & Quick Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-gray-900">
              Dehydration &amp; Batch Packaging Engine
            </h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-orange-100 text-[#EA580C]">
              Phase 4 Core
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Real-time status of dehydrator operations, live drying duration timer, and finished pouch packaging matrix.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Direct Machine Drawer Launcher Button */}
          <button
            onClick={openMachineDrawer}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all shadow-2xs ${
              activeBatch 
                ? 'border-orange-300 bg-orange-50 text-orange-950 font-bold'
                : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            <ChevronLeft className="w-3.5 h-3.5 text-[#EA580C]" />
            <Cpu className="w-3.5 h-3.5 text-gray-400" />
            <span>Machine Monitor</span>
            {activeBatch && (
              <span className="font-mono text-emerald-700 bg-white px-1.5 py-0.5 rounded text-[10px] border border-orange-200">
                {activeBatchTimer?.formatted}
              </span>
            )}
          </button>

          <Link
            to="/admin/inventory/raw-materials"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs"
          >
            <Package className="w-3.5 h-3.5 text-gray-400" />
            <span>Raw Procurement</span>
          </Link>

          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-gray-400" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => {
              setProductId('');
              setRawMaterialId('');
              setRawInputKg('');
              setStartError('');
              setIsStartModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800 transition-all shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Start Dehydration Batch</span>
          </button>
        </div>
      </div>

      {/* 2. Top Statistics Row */}
      {showStats && (
        <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-gray-100">
          <div className="px-4 py-2 first:pl-0">
            <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
              <span>Total Batches</span>
              <Cpu className="w-3.5 h-3.5 text-gray-400" />
            </div>
            <div className="text-2xl font-bold text-gray-900 mt-2">
              {batches.length}
            </div>
            <div className="flex items-center gap-1.5 mt-1 text-[11px]">
              <span className="text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded">
                {completedBatches.length} Completed
              </span>
              {inProgressBatches.length > 0 && (
                <span className="text-amber-700 font-semibold bg-amber-50 px-1.5 py-0.5 rounded flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                  1 Drying ({activeBatchTimer?.label})
                </span>
              )}
            </div>
          </div>

          <div className="px-4 py-2">
            <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
              <span>Tier 1 Raw Input</span>
              <Package className="w-3.5 h-3.5 text-gray-400" />
            </div>
            <div className="text-2xl font-bold text-gray-900 mt-2">
              {totalRawProcessed.toLocaleString()} kg
            </div>
            <div className="flex items-center gap-1 mt-1 text-[11px] text-gray-500">
              <span className="text-emerald-600 font-medium">Fresh vegetable produce</span>
              <span>into dehydrators</span>
            </div>
          </div>

          <div className="px-4 py-2">
            <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
              <span>Tier 2 Bulk Yield</span>
              <Flame className="w-3.5 h-3.5 text-orange-500" />
            </div>
            <div className="text-2xl font-bold text-emerald-600 mt-2">
              {totalDriedYield.toLocaleString()} kg
            </div>
            <div className="flex items-center gap-1 mt-1 text-[11px] text-gray-500">
              <span className="text-emerald-600 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded">
                Tier 3 Packed
              </span>
              <span>into sellable pouches</span>
            </div>
          </div>

          <div className="px-4 py-2 last:pr-0">
            <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
              <span>Dehydration Shrinkage</span>
              <Scale className="w-3.5 h-3.5 text-orange-500" />
            </div>
            <div className="text-2xl font-bold text-[#EA580C] mt-2">
              {avgShrinkage}%
            </div>
            <div className="flex items-center gap-1 mt-1 text-[11px] text-gray-500">
              <span className="text-orange-700 font-semibold bg-orange-50 px-1.5 py-0.5 rounded">
                ~12.5 : 1 Ratio
              </span>
              <span>100kg fresh → ~8kg dried</span>
            </div>
          </div>
        </div>
      )}

      {/* 3. Controls & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-gray-200/80 shadow-2xs">
        {/* Status Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
              statusFilter === 'all'
                ? 'bg-black text-white shadow-2xs'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            All Batches ({batches.length})
          </button>
          <button
            onClick={() => setStatusFilter('in_progress')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 ${
              statusFilter === 'in_progress'
                ? 'bg-amber-500 text-white shadow-2xs'
                : 'text-amber-700 bg-amber-50 hover:bg-amber-100'
            }`}
          >
            <Clock className="w-3 h-3 animate-spin" />
            <span>In Machine ({inProgressBatches.length})</span>
          </button>
          <button
            onClick={() => setStatusFilter('completed')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 ${
              statusFilter === 'completed'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
            }`}
          >
            <CheckCircle2 className="w-3 h-3" />
            <span>Completed ({completedBatches.length})</span>
          </button>
          <button
            onClick={() => setStatusFilter('cancelled')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
              statusFilter === 'cancelled'
                ? 'bg-gray-700 text-white shadow-2xs'
                : 'text-gray-500 hover:bg-gray-100'
            }`}
          >
            Cancelled ({cancelledBatches.length})
          </button>
        </div>

        {/* Search & Stats Toggle */}
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search batch, product, machine..."
              className="pl-8 pr-3 py-1.5 rounded-xl border border-gray-200 text-xs w-48 sm:w-60 focus:outline-none focus:border-black"
            />
          </div>

          <div className="flex items-center gap-2 pl-2 border-l border-gray-200 text-xs text-gray-600 font-medium">
            <span className="hidden sm:inline">Stats</span>
            <button
              onClick={() => setShowStats(!showStats)}
              className={`w-8 h-4 rounded-full transition-colors relative p-0.5 ${
                showStats ? 'bg-[#EA580C]' : 'bg-gray-300'
              }`}
              title="Toggle statistics summary"
            >
              <div className={`w-3 h-3 rounded-full bg-white transition-transform ${
                showStats ? 'translate-x-4' : 'translate-x-0'
              }`} />
            </button>
          </div>
        </div>
      </div>

      {/* 4. Dehydration Batches Table (with live timer & duration) */}
      <div className="bg-white rounded-2xl border border-gray-200/80 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-gray-100 text-gray-400 font-semibold text-[11px] bg-gray-50/50">
                <th className="py-4 px-5">Batch Code</th>
                <th className="py-4 px-4 font-medium">Finished Product</th>
                <th className="py-4 px-4 font-medium">Raw Material Input</th>
                <th className="py-4 px-4 font-medium">Fresh Input (kg)</th>
                <th className="py-4 px-4 font-medium">Drying Time</th>
                <th className="py-4 px-4 font-medium">Dried Yield (kg)</th>
                <th className="py-4 px-4 font-medium">Shrinkage %</th>
                <th className="py-4 px-4 font-medium">Dried Cost</th>
                <th className="py-4 px-4 font-medium">Status</th>
                <th className="py-4 px-5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700">
              {filteredBatches.map((b: any) => {
                const timer = getBatchDryingTime(b);

                return (
                  <tr 
                    key={b.id} 
                    className="hover:bg-gray-50/80 transition-colors cursor-pointer group"
                    onClick={() => setViewBatchModal(b)}
                  >
                    <td className="py-4 px-5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-gray-900 group-hover:text-[#EA580C] transition-colors">
                          {b.batch_code}
                        </span>
                      </div>
                      <span className="text-[10px] text-gray-400 block font-normal">
                        {b.created_at ? new Date(b.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : ''}
                      </span>
                    </td>

                    <td className="py-4 px-4">
                      <p className="font-semibold text-gray-900">{b.product?.name || 'Unnamed Product'}</p>
                      <span className="text-[10px] text-gray-400 font-mono">{b.product?.sku}</span>
                    </td>

                    <td className="py-4 px-4">
                      <p className="font-medium text-gray-800">{b.raw_material?.name || 'Raw Produce'}</p>
                      <span className="text-[10px] text-gray-400 flex items-center gap-1 font-mono">
                        <Cpu className="w-2.5 h-2.5 text-gray-400" />
                        DEHYDRATOR-01
                      </span>
                    </td>

                    <td className="py-4 px-4">
                      <div className="font-semibold text-gray-900 font-mono">
                        {parseFloat(b.raw_input_weight_kg || '0').toFixed(2)} kg
                      </div>
                      <span className="text-[10px] text-gray-400">
                        ₹{parseFloat(b.raw_material_cost || '0').toLocaleString()} cost
                      </span>
                    </td>

                    {/* LIVE DRYING DURATION TIMER COLUMN */}
                    <td className="py-4 px-4">
                      {b.status === 'in_progress' ? (
                        <div 
                          onClick={(e) => {
                            e.stopPropagation();
                            openMachineDrawer();
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-neutral-900 text-white font-mono font-bold text-[11px] shadow-sm hover:bg-neutral-800 transition-colors"
                          title="Click to view machine monitor"
                        >
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                          <Flame className="w-3 h-3 text-[#EA580C]" />
                          <span>{timer?.formatted}</span>
                        </div>
                      ) : b.status === 'completed' ? (
                        <div className="text-gray-700 font-mono text-[11px] flex items-center gap-1 font-medium">
                          <Clock className="w-3 h-3 text-emerald-600" />
                          <span>{timer?.label || '16h 00m total'}</span>
                        </div>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>

                    <td className="py-4 px-4">
                      {b.status === 'completed' ? (
                        <div>
                          <span className="font-bold text-emerald-600 font-mono">
                            {parseFloat(b.dehydrated_yield_kg || '0').toFixed(2)} kg
                          </span>
                          <span className="text-[10px] text-gray-400 block font-normal">
                            Yield: {b.yield_percentage}%
                          </span>
                        </div>
                      ) : b.status === 'in_progress' ? (
                        <span className="text-amber-600 font-medium text-[11px] italic">
                          Drying in progress...
                        </span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>

                    <td className="py-4 px-4">
                      {b.status === 'completed' ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-[#EA580C] bg-orange-50 px-2 py-0.5 rounded text-[11px] font-mono">
                            {b.shrinkage_percentage}%
                          </span>
                        </div>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>

                    <td className="py-4 px-4 font-mono font-medium text-gray-900">
                      {b.status === 'completed' ? `₹${parseFloat(b.cost_per_dried_kg || '0').toFixed(2)}/kg` : '-'}
                    </td>

                    <td className="py-4 px-4">
                      {b.status === 'completed' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700">
                          <CheckCircle2 className="w-3 h-3" />
                          Completed
                        </span>
                      )}
                      {b.status === 'in_progress' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700">
                          <Clock className="w-3 h-3 animate-spin" />
                          In Machine
                        </span>
                      )}
                      {b.status === 'cancelled' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600">
                          <Ban className="w-3 h-3" />
                          Cancelled
                        </span>
                      )}
                    </td>

                    <td className="py-4 px-5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-2">
                        {b.status === 'in_progress' ? (
                          <>
                            <button
                              onClick={() => {
                                setCompleteBatchModal(b);
                                setYieldKg('');
                                setPackagingAllocations({});
                                setCompleteNotes(b.processing_notes || '');
                                setCompleteError('');
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EA580C] text-white font-semibold text-xs hover:bg-orange-700 transition-all shadow-sm"
                            >
                              <Square className="w-3 h-3 fill-current" />
                              <span>Stop &amp; Pack</span>
                            </button>
                            <button
                              onClick={() => {
                                if (confirm(`Cancel dehydration batch ${b.batch_code}?`)) {
                                  cancelMutation.mutate(b.id);
                                }
                              }}
                              title="Cancel batch run"
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                          </>
                        ) : b.status === 'completed' ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-gray-500 font-medium">
                              {b.packaging_items?.length || 0} pouch sizes
                            </span>
                            <button
                              onClick={() => setViewBatchModal(b)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-700 font-medium text-xs hover:bg-gray-50 hover:border-gray-300 transition-all"
                            >
                              <Eye className="w-3.5 h-3.5 text-gray-400" />
                              <span>View</span>
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => setViewBatchModal(b)}
                              className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg"
                              title="View details"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                if (confirm(`Permanently delete cancelled batch ${b.batch_code}?`)) {
                                  deleteMutation.mutate(b.id);
                                }
                              }}
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                              title="Delete batch"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredBatches.length === 0 && !isLoading && (
                <tr>
                  <td colSpan={10} className="py-14 text-center text-gray-400">
                    <Layers className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-gray-600">No dehydration batches found</p>
                    <p className="text-xs text-gray-400 mt-1">
                      {searchQuery || statusFilter !== 'all' 
                        ? 'Try clearing the search query or status filter.' 
                        : 'Click "+ Start Dehydration Batch" above to initiate your first run.'}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination & Count */}
        <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
          <span>Showing {filteredBatches.length} of {batches.length} batches</span>
          <div className="flex items-center gap-1.5">
            <button 
              onClick={() => refetch()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-600 font-medium"
            >
              <RefreshCw className="w-3 h-3 text-gray-400" />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>



      {/* ============================================================== */}
      {/* 6. MODAL: START NEW DEHYDRATION BATCH (DEFAULT DEHYDRATOR-01)   */}
      {/* ============================================================== */}
      {isStartModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 md:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="p-2 rounded-xl bg-orange-100 text-[#EA580C]">
                    <Flame className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-xl font-bold text-gray-900">Start Dehydration Batch</h3>
                    <p className="text-xs text-gray-400">Load fresh raw farm produce into DEHYDRATOR-01</p>
                  </div>
                </div>
              </div>
              <button 
                onClick={() => setIsStartModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {startError && (
              <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl flex items-center gap-2 border border-red-200">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{startError}</span>
              </div>
            )}

            <form onSubmit={handleStartBatch} className="space-y-4">
              {/* Product */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">
                  Target Finished Product <span className="text-red-500">*</span>
                </label>
                <CustomSelect
                  value={productId}
                  onChange={(e) => {
                    setProductId(e.target.value);
                    setVariantId('');
                  }}
                  isLoading={isLoadingProducts}
                  searchable
                  placeholder="-- Choose Finished Product --"
                  className="w-full"
                >
                  <option value="">-- Choose Finished Product --</option>
                  {productsList.map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.variants?.length || 0} pouch variants configured)
                    </option>
                  ))}
                </CustomSelect>
                <p className="text-[11px] text-gray-400 mt-1">
                  Select which catalog product this dehydrated bulk output will eventually package into.
                </p>
              </div>

              {/* Variant (Optional) & MFG Date for Dynamic Batch ID */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    Target Variant <span className="text-gray-400 font-normal">(Optional)</span>
                  </label>
                  <CustomSelect
                    value={variantId}
                    onChange={(e) => setVariantId(e.target.value)}
                    disabled={!productId || selectedStartVariants.length === 0}
                    placeholder="All / Mixed Pouches"
                    className="w-full"
                  >
                    <option value="">All / Mixed Pouches</option>
                    {selectedStartVariants.map((v: any) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.weight_grams}g • {v.sku})
                      </option>
                    ))}
                  </CustomSelect>
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    Manufacturing Date (MFD) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={startMfdDate}
                    onChange={(e) => setStartMfdDate(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="px-3.5 py-2 rounded-xl bg-stone-50 border border-stone-200/80 flex items-center justify-between text-xs">
                <span className="text-[11px] text-stone-500 font-medium">Auto Batch No Preview:</span>
                <span className="font-mono font-bold text-[#541B2B] tracking-wide">{previewBatchCode}</span>
              </div>

              {/* Raw Commodity */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-gray-700">
                    Raw Material (Tier 1 Stock) <span className="text-red-500">*</span>
                  </label>
                  {selectedRawMaterial && (
                    <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
                      Available: {selectedRawMaterial.current_stock_kg} kg (@ ₹{selectedRawMaterial.average_cost_per_kg}/kg)
                    </span>
                  )}
                </div>
                <CustomSelect
                  value={rawMaterialId}
                  onChange={(e) => setRawMaterialId(e.target.value)}
                  isLoading={isLoadingRawMaterials}
                  searchable
                  placeholder="-- Choose Raw Material Commodity --"
                  className="w-full"
                >
                  <option value="">-- Choose Raw Material Commodity --</option>
                  {rawMaterials.map((m: any) => (
                    <option key={m.id} value={m.id}>
                      {m.name} — Current Stock: {m.current_stock_kg} kg @ ₹{m.average_cost_per_kg}/kg
                    </option>
                  ))}
                </CustomSelect>
              </div>

              {/* Fresh Input & Sole Active Machine */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    Fresh Input Weight (kg) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      max={selectedRawMaterial?.current_stock_kg || undefined}
                      value={rawInputKg}
                      onChange={(e) => setRawInputKg(e.target.value)}
                      placeholder="e.g. 100"
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                      kg
                    </span>
                  </div>
                  {rawInputKg && selectedRawMaterial && (
                    <span className="text-[11px] text-gray-500 mt-1 block">
                      Estimated Raw Cost: <strong className="text-gray-900 font-mono">₹{estimatedRawCost}</strong>
                    </span>
                  )}
                </div>

                {/* Clean Sole Machine Display */}
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    Dehydration Machine
                  </label>
                  <div className="px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-medium text-gray-900 flex items-center justify-between">
                    <span className="flex items-center gap-2 font-mono font-bold">
                      <Cpu className="w-3.5 h-3.5 text-[#EA580C]" />
                      <span>DEHYDRATOR-01</span>
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                      Primary Active
                    </span>
                  </div>
                  <span className="text-[10px] text-gray-400 mt-1 block">
                    Default primary drying unit. Multi-machine support can be enabled in future.
                  </span>
                </div>
              </div>

              {/* Overheads */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">
                  Estimated Factory Overhead Cost (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                    ₹
                  </span>
                  <input
                    type="number"
                    value={overheads}
                    onChange={(e) => setOverheads(e.target.value)}
                    placeholder="500"
                    className="w-full pl-7 pr-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
                <span className="text-[11px] text-gray-400 mt-1 block">
                  Electricity, machine depreciation, operator handling, tray cleaning.
                </span>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">
                  Drying Notes &amp; Temperature Parameters (Optional)
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="e.g. Set drying profile to 55°C for 16-18 hours. Target moisture content < 5%."
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsStartModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-500 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={startMutation.isPending || !productId || !rawMaterialId || !rawInputKg}
                  className="px-6 py-2.5 rounded-xl text-xs font-semibold bg-black text-white hover:bg-gray-800 disabled:opacity-50 transition-all shadow-sm flex items-center gap-2"
                >
                  {startMutation.isPending ? (
                    <>
                      <Clock className="w-3.5 h-3.5 animate-spin" />
                      <span>Starting Machine...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current text-orange-400" />
                      <span>Start Dehydration Run</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 7. MODAL: PACK POUCHES & DISTRIBUTE YIELD (STOP TIMER & PACK)  */}
      {/* ============================================================== */}
      {completeBatchModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 md:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-orange-100 text-[#EA580C]">
                    {completeBatchModal.batch_code}
                  </span>
                  <span className="text-xs text-gray-400">• Stop Timer &amp; Complete Run</span>
                </div>
                <h3 className="text-xl font-bold text-gray-900 mt-1">
                  Pack {completeBatchModal.product?.name}
                </h3>
                <p className="text-xs text-gray-400">
                  Input: {completeBatchModal.raw_input_weight_kg} kg fresh {completeBatchModal.raw_material?.name} • Machine: DEHYDRATOR-01
                </p>
              </div>
              <button 
                onClick={() => setCompleteBatchModal(null)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {completeError && (
              <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl flex items-center gap-2 border border-red-200">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{completeError}</span>
              </div>
            )}

            <form onSubmit={handleCompletePackaging} className="space-y-6">
              
              {/* Section A: Dried Yield & Shrinkage Engine */}
              <div className="p-4 rounded-2xl bg-orange-50/50 border border-orange-100 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-orange-950 flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-[#EA580C]" />
                    <span>Tier 2: Bulk Dehydrated Yield &amp; Shrinkage Engine</span>
                  </h4>
                  {currentShrinkage && (
                    <span className="text-[11px] font-bold text-orange-700 bg-white px-2 py-0.5 rounded-full border border-orange-200">
                      Shrinkage: {currentShrinkage.shrinkPct}% (Yield: {currentShrinkage.yieldPct}%)
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1">
                      Dehydrated Yield (kg) <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={completeBatchModal.raw_input_weight_kg}
                        value={yieldKg}
                        onChange={(e) => setYieldKg(e.target.value)}
                        placeholder="e.g. 8.00"
                        required
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm font-bold text-gray-900 focus:outline-none focus:border-black"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                        kg
                      </span>
                    </div>
                    <span className="text-[10px] text-gray-500 mt-1 block">
                      {yieldKg ? `= ${(parseFloat(yieldKg) * 1000).toLocaleString()} grams dried` : 'Enter weighed dried output'}
                    </span>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1">
                      Manufacturing Date (MFD)
                    </label>
                    <input
                      type="date"
                      value={mfdDate}
                      onChange={(e) => setMfdDate(e.target.value)}
                      required
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-medium text-gray-700"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1">
                      Best Before (Expiry)
                    </label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      required
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-medium text-gray-700"
                    />
                  </div>
                </div>

                {/* Expiry Presets */}
                <div className="flex items-center gap-1.5 pt-1 text-[11px] text-gray-500">
                  <span className="text-[10px] font-semibold text-gray-400">Expiry Preset:</span>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date(mfdDate || Date.now());
                      d.setMonth(d.getMonth() + 6);
                      setExpiryDate(d.toISOString().split('T')[0]);
                    }}
                    className="px-2 py-0.5 rounded bg-white hover:bg-gray-100 border border-gray-200 text-gray-700 text-[10px]"
                  >
                    +6 Months
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date(mfdDate || Date.now());
                      d.setMonth(d.getMonth() + 12);
                      setExpiryDate(d.toISOString().split('T')[0]);
                    }}
                    className="px-2 py-0.5 rounded bg-white hover:bg-gray-100 border border-gray-200 text-gray-700 text-[10px]"
                  >
                    +12 Months (1 Year)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date(mfdDate || Date.now());
                      d.setMonth(d.getMonth() + 24);
                      setExpiryDate(d.toISOString().split('T')[0]);
                    }}
                    className="px-2 py-0.5 rounded bg-white hover:bg-gray-100 border border-gray-200 text-gray-700 text-[10px]"
                  >
                    +24 Months (2 Years)
                  </button>
                </div>

                {/* Shrinkage & Cost Breakdown Pill */}
                {currentShrinkage && (
                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-white/80 border border-orange-200/60 text-xs">
                    <div>
                      <span className="text-[10px] text-gray-400 block">Dehydration Ratio</span>
                      <strong className="text-gray-900 font-mono">{currentShrinkage.ratio} : 1</strong>
                      <span className="text-[10px] text-gray-400 block font-normal">fresh-to-dry</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 block">Total Batch Cost</span>
                      <strong className="text-gray-900 font-mono">₹{currentShrinkage.totalCost.toFixed(2)}</strong>
                      <span className="text-[10px] text-gray-400 block font-normal">raw + overhead</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 block">True Dried Cost</span>
                      <strong className="text-emerald-600 font-mono">₹{currentShrinkage.costPerDriedKg}/kg</strong>
                      <span className="text-[10px] text-gray-400 block font-normal">cost basis</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Section B: Pouch Packaging Matrix */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-900 flex items-center gap-1.5">
                      <Scale className="w-4 h-4 text-emerald-600" />
                      <span>Tier 3: Pouch Packaging Matrix</span>
                    </h4>
                    <p className="text-[11px] text-gray-400">
                      Distribute dried weight into retail pouches to automatically increment shelf inventory.
                    </p>
                  </div>

                  {/* Allocation Status Pill */}
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-gray-400 font-medium">Allocated:</span>
                    <span className={`font-mono font-bold px-2 py-0.5 rounded ${
                      remainingGrams < 0 
                        ? 'bg-rose-100 text-rose-700' 
                        : remainingGrams === 0 && totalYieldGrams > 0
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-gray-100 text-gray-800'
                    }`}>
                      {totalPackagedGrams}g / {totalYieldGrams}g
                    </span>
                  </div>
                </div>

                {/* Variants List */}
                <div className="space-y-3">
                  {activeBatchVariants.map((v: any) => {
                    const allocatedQty = packagingAllocations[v.id] || 0;
                    const allocatedGramsForVariant = allocatedQty * v.weight_grams;
                    const driedCostPerKg = currentShrinkage ? parseFloat(currentShrinkage.costPerDriedKg) : 0;
                    const calculatedUnitCost = driedCostPerKg > 0 
                      ? ((v.weight_grams / 1000) * driedCostPerKg).toFixed(2)
                      : '0.00';

                    return (
                      <div 
                        key={v.id} 
                        className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-2xl border border-gray-100 bg-gray-50/70 hover:bg-gray-50 transition-colors gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-bold text-gray-900">{v.name || `${v.weight_grams}g Pouch`}</p>
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-gray-200 text-gray-700">
                              {v.sku}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-gray-400 mt-0.5">
                            <span>Net Weight: <strong>{v.weight_grams}g</strong></span>
                            <span>•</span>
                            <span>MRP: <strong>₹{v.mrp || 0}</strong></span>
                            <span>•</span>
                            <span>Current Shelf Stock: <strong>{v.stock_quantity || 0}</strong></span>
                            {driedCostPerKg > 0 && (
                              <>
                                <span>•</span>
                                <span className="text-emerald-600 font-medium">Unit Cost: ₹{calculatedUnitCost}</span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Controls */}
                        <div className="flex items-center gap-2">
                          {/* Quick buttons */}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setPackagingAllocations(prev => ({
                                  ...prev,
                                  [v.id]: Math.max(0, (prev[v.id] || 0) + 10)
                                }));
                              }}
                              className="px-1.5 py-1 rounded bg-white border border-gray-200 text-[10px] font-semibold text-gray-600 hover:bg-gray-100"
                            >
                              +10
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPackagingAllocations(prev => ({
                                  ...prev,
                                  [v.id]: Math.max(0, (prev[v.id] || 0) + 50)
                                }));
                              }}
                              className="px-1.5 py-1 rounded bg-white border border-gray-200 text-[10px] font-semibold text-gray-600 hover:bg-gray-100"
                            >
                              +50
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              value={packagingAllocations[v.id] || ''}
                              onChange={(e) => {
                                const val = parseInt(e.target.value) || 0;
                                setPackagingAllocations(prev => ({ ...prev, [v.id]: val }));
                              }}
                              placeholder="0"
                              className="w-20 px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-center focus:outline-none focus:border-black"
                            />
                            <span className="text-[10px] text-gray-400 font-medium">pouches</span>
                          </div>

                          <span className="text-[11px] font-mono font-semibold text-gray-600 w-20 text-right">
                            {allocatedGramsForVariant > 0 ? `${allocatedGramsForVariant}g` : '0g'}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {activeBatchVariants.length === 0 && (
                    <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-800">
                      No pouch variants are configured for this product. Please add variants in the Products catalog first.
                    </div>
                  )}
                </div>

                {/* Real-time Allocation Barometer */}
                {totalYieldGrams > 0 && (
                  <div className="p-3.5 rounded-2xl border border-gray-200/80 bg-white space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-gray-700">Packaging Allocation Balance:</span>
                      <span className="font-mono text-gray-500">
                        Packed: <strong>{totalPackagedGrams}g</strong> ({((totalPackagedGrams / totalYieldGrams) * 100).toFixed(1)}%)
                      </span>
                    </div>

                    <div className="w-full h-2.5 rounded-full bg-gray-100 overflow-hidden flex">
                      <div 
                        className={`h-full transition-all duration-300 ${
                          remainingGrams < 0 
                            ? 'bg-rose-500' 
                            : remainingGrams === 0 
                            ? 'bg-emerald-500' 
                            : 'bg-[#EA580C]'
                        }`}
                        style={{ width: `${Math.min(100, (totalPackagedGrams / totalYieldGrams) * 100)}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      {remainingGrams < 0 ? (
                        <span className="text-rose-600 font-bold flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Over-allocated by {Math.abs(remainingGrams)}g! Reduce pouch count.
                        </span>
                      ) : remainingGrams === 0 ? (
                        <span className="text-emerald-600 font-semibold flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          100% of dehydrated yield packed into retail pouches.
                        </span>
                      ) : (
                        <span className="text-gray-500">
                          Remaining unpackaged bulk dried reserve: <strong className="text-gray-800 font-mono">{(remainingGrams / 1000).toFixed(2)} kg ({remainingGrams}g)</strong>
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Section C: Optional Notes */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">
                  Batch Inspection &amp; Completion Notes (Optional)
                </label>
                <input
                  type="text"
                  value={completeNotes}
                  onChange={(e) => setCompleteNotes(e.target.value)}
                  placeholder="e.g. Moisture tested < 4.2%. Vacuum sealed in nitrogen purged pouches."
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                />
              </div>

              {/* Submit / Cancel Bar */}
              <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                <div className="text-[11px] text-gray-500">
                  <p>
                    <span className="text-emerald-600 font-semibold">Atomic Transaction:</span> Stops drying timer, deducts produce &amp; increments shelf stock.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCompleteBatchModal(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-500 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={completeMutation.isPending || remainingGrams < 0 || !yieldKg || totalPackagedGrams === 0}
                    className="px-6 py-2.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition-all shadow-sm flex items-center gap-2"
                  >
                    {completeMutation.isPending ? (
                      <>
                        <Clock className="w-3.5 h-3.5 animate-spin" />
                        <span>Stopping Timer &amp; Registering Stock...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Finalize &amp; Register Stock</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 8. MODAL: FULL 3-TIER TRACEABILITY & RECORD DETAILS INSPECTION  */}
      {/* ============================================================== */}
      {viewBatchModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 md:p-8 space-y-6">
            
            {/* Header */}
            <div className="flex items-start justify-between border-b border-gray-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-orange-100 text-[#EA580C]">
                    {viewBatchModal.batch_code}
                  </span>
                  {viewBatchModal.status === 'completed' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                      <CheckCircle2 className="w-3 h-3" />
                      Completed &amp; Stocked
                    </span>
                  )}
                  {viewBatchModal.status === 'in_progress' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                      <Clock className="w-3 h-3 animate-spin" />
                      Currently Drying ({getBatchDryingTime(viewBatchModal)?.label})
                    </span>
                  )}
                  {viewBatchModal.status === 'cancelled' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-700 bg-gray-100 px-2 py-0.5 rounded-full">
                      <Ban className="w-3 h-3" />
                      Cancelled
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-bold text-gray-900 mt-2">
                  {viewBatchModal.product?.name || 'Dehydrated Product'}
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Logged on {viewBatchModal.created_at ? new Date(viewBatchModal.created_at).toLocaleString() : 'N/A'} • Machine: DEHYDRATOR-01 • Operator: {viewBatchModal.operator?.name || 'Admin'}
                </p>
              </div>
              <button 
                onClick={() => setViewBatchModal(null)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 3-Tier Pipeline Visual Representation */}
            <div className="space-y-4">
              
              {/* Tier 1 Box */}
              <div className="p-4 rounded-2xl border border-gray-200/80 bg-gray-50/50 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center">
                      1
                    </span>
                    <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                      Tier 1: Fresh Raw Material Procurement
                    </h4>
                  </div>
                  <span className="text-[11px] font-medium text-gray-500">
                    Input Stage
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
                  <div>
                    <span className="text-[10px] text-gray-400 block">Raw Commodity</span>
                    <strong className="text-gray-900">{viewBatchModal.raw_material?.name || 'Raw Produce'}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-400 block">Fresh Input Weight</span>
                    <strong className="text-gray-900 font-mono">{parseFloat(viewBatchModal.raw_input_weight_kg || '0').toFixed(2)} kg</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-400 block">Raw Material Cost</span>
                    <strong className="text-gray-900 font-mono">₹{parseFloat(viewBatchModal.raw_material_cost || '0').toLocaleString()}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-400 block">Dryer Chamber</span>
                    <strong className="text-gray-900 font-mono text-[11px]">DEHYDRATOR-01</strong>
                  </div>
                </div>
              </div>

              {/* Tier 2 Box */}
              <div className="p-4 rounded-2xl border border-orange-200/80 bg-orange-50/40 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-orange-100 text-[#EA580C] font-bold text-xs flex items-center justify-center">
                      2
                    </span>
                    <h4 className="text-xs font-bold text-[#EA580C] uppercase tracking-wider">
                      Tier 2: Dehydration Transformation &amp; Drying Duration
                    </h4>
                  </div>
                  <span className="text-[11px] font-medium text-orange-700">
                    Thermal Conversion
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
                  <div>
                    <span className="text-[10px] text-gray-400 block">Drying Duration</span>
                    <strong className="text-gray-900 font-mono font-bold flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#EA580C]" />
                      <span>{getBatchDryingTime(viewBatchModal)?.label || 'Running'}</span>
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-400 block">Dehydrated Yield</span>
                    <strong className="text-emerald-600 font-mono font-bold">
                      {viewBatchModal.status === 'completed' ? `${parseFloat(viewBatchModal.dehydrated_yield_kg || '0').toFixed(2)} kg` : 'Drying...'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-400 block">Machine Shrinkage</span>
                    <strong className="text-[#EA580C] font-mono font-bold">
                      {viewBatchModal.status === 'completed' ? `${viewBatchModal.shrinkage_percentage}%` : '-'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-400 block">True Dried Cost</span>
                    <strong className="text-gray-900 font-mono">
                      {viewBatchModal.status === 'completed' ? `₹${parseFloat(viewBatchModal.cost_per_dried_kg || '0').toFixed(2)}/kg` : '-'}
                    </strong>
                  </div>
                </div>

                {viewBatchModal.processing_notes && (
                  <div className="mt-2 pt-2 border-t border-orange-100 text-[11px] text-gray-600">
                    <span className="font-semibold text-gray-700">Processing Notes: </span>
                    {viewBatchModal.processing_notes}
                  </div>
                )}
              </div>

              {/* Tier 3 Box */}
              <div className="p-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center justify-center">
                      3
                    </span>
                    <h4 className="text-xs font-bold text-emerald-800 uppercase tracking-wider">
                      Tier 3: Finished Pouch Packaging Matrix
                    </h4>
                  </div>
                  <span className="text-[11px] font-medium text-emerald-700">
                    Sellable Shelf Stock
                  </span>
                </div>

                {viewBatchModal.packaging_items && viewBatchModal.packaging_items.length > 0 ? (
                  <div className="space-y-2 pt-1">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs bg-white rounded-xl overflow-hidden border border-emerald-100">
                        <thead>
                          <tr className="border-b border-gray-100 text-gray-400 font-semibold text-[10px] bg-gray-50/50">
                            <th className="py-2.5 px-3">Pouch SKU &amp; Size</th>
                            <th className="py-2.5 px-3">Pouches Packed</th>
                            <th className="py-2.5 px-3">Net Weight Consumed</th>
                            <th className="py-2.5 px-3">Unit Cost Allocated</th>
                            <th className="py-2.5 px-3 text-right">Retail MRP</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 text-gray-700">
                          {viewBatchModal.packaging_items.map((pi: any) => (
                            <tr key={pi.id} className="hover:bg-gray-50/50">
                              <td className="py-2.5 px-3">
                                <span className="font-semibold text-gray-900 block">
                                  {pi.product_variant?.name || `${pi.pouch_size_grams}g Pouch`}
                                </span>
                                <span className="text-[10px] text-gray-400 font-mono">
                                  {pi.product_variant?.sku}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-bold text-emerald-600 font-mono">
                                {pi.quantity_pouches_packed} pouches
                              </td>
                              <td className="py-2.5 px-3 font-mono text-gray-600">
                                {parseFloat(pi.total_grams_allocated || '0').toLocaleString()}g ({(parseFloat(pi.total_grams_allocated || '0') / 1000).toFixed(2)} kg)
                              </td>
                              <td className="py-2.5 px-3 font-mono font-medium text-gray-900">
                                ₹{parseFloat(pi.unit_cost_allocated || '0').toFixed(2)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-semibold text-gray-900">
                                ₹{pi.product_variant?.mrp || '0.00'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between text-[11px] text-gray-500 pt-1">
                      <div>
                        <span>MFD: <strong className="text-gray-800">{viewBatchModal.mfd_date || 'N/A'}</strong></span>
                        <span className="mx-2">•</span>
                        <span>Expiry: <strong className="text-gray-800">{viewBatchModal.expiry_date || 'N/A'}</strong></span>
                      </div>
                      <div className="font-semibold text-emerald-700">
                        Total {viewBatchModal.packaging_items.reduce((acc: number, p: any) => acc + (p.quantity_pouches_packed || 0), 0)} finished pouches produced
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-white/80 rounded-xl border border-emerald-100 text-xs text-gray-500">
                    No pouches packaged yet for this batch.
                  </div>
                )}
              </div>

            </div>

            {/* Footer */}
            <div className="flex items-center justify-between pt-4 border-t border-gray-100">
              <span className="text-[11px] text-gray-400">
                OROVA Complete Dehydration Traceability Record
              </span>
              <div className="flex items-center gap-2">
                {viewBatchModal.status === 'in_progress' && (
                  <button
                    onClick={() => {
                      const b = viewBatchModal;
                      setViewBatchModal(null);
                      setCompleteBatchModal(b);
                      setYieldKg('');
                      setPackagingAllocations({});
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#EA580C] text-white hover:bg-orange-700 transition-all shadow-sm flex items-center gap-1.5"
                  >
                    <Scale className="w-3.5 h-3.5" />
                    <span>Stop Timer &amp; Pack Pouches</span>
                  </button>
                )}
                <button
                  onClick={() => setViewBatchModal(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors"
                >
                  Close
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}

export default DehydrationBatchesPage;
