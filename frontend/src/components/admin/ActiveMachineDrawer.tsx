import { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import axios from '@/lib/axios';
import { 
  ChevronLeft, 
  ChevronRight, 
  Flame, 
  Cpu, 
  Clock, 
  X, 
  Square, 
  AlertCircle, 
  Scale, 
  Check, 
  AlertTriangle, 
  Layers, 
  Plus
} from 'lucide-react';

export default function ActiveMachineDrawer() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const routerState = useRouterState();
  const pathname = routerState.location.pathname;

  // Drawer state
  const [isOpen, setIsOpen] = useState(false);

  // Complete Packaging Modal State (can be opened from any page!)
  const [completeBatchModal, setCompleteBatchModal] = useState<any | null>(null);
  const [yieldKg, setYieldKg] = useState('');
  const [mfdDate, setMfdDate] = useState(new Date().toISOString().split('T')[0]);
  const [expiryDate, setExpiryDate] = useState(
    new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [packagingAllocations, setPackagingAllocations] = useState<{ [variantId: number]: number }>({});
  const [completeNotes, setCompleteNotes] = useState('');
  const [completeError, setCompleteError] = useState('');

  // Live 1-second interval ticker
  const [currentTime, setCurrentTime] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Listen for custom trigger event (e.g. from buttons on any page)
  useEffect(() => {
    const handleOpen = () => setIsOpen(true);
    window.addEventListener('open-machine-drawer', handleOpen);
    return () => window.removeEventListener('open-machine-drawer', handleOpen);
  }, []);

  // Fetch batches query
  const { data: batchesData } = useQuery({
    queryKey: ['admin-batches'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/batches?per_page=100');
      return res.data;
    },
  });

  // Fetch products query (for variant packaging details)
  const { data: productsData } = useQuery({
    queryKey: ['admin-products'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/products?per_page=100');
      return res.data;
    },
  });

  const batches = useMemo(() => {
    return batchesData?.batches?.data || [];
  }, [batchesData]);

  const productsList = useMemo(() => {
    return productsData?.data || productsData?.products?.data || productsData?.products || [];
  }, [productsData]);

  // Find active in-progress batch in DEHYDRATOR-01
  const activeBatch = useMemo(() => {
    return batches.find((b: any) => b.status === 'in_progress');
  }, [batches]);

  // Timer Calculation Helper
  const getBatchDryingTime = (batch: any) => {
    if (!batch) return null;
    const start = batch.started_at ? new Date(batch.started_at).getTime() : new Date(batch.created_at).getTime();

    if (batch.status === 'in_progress') {
      const diffSecs = Math.max(0, Math.floor((currentTime - start) / 1000));
      const h = Math.floor(diffSecs / 3600);
      const m = Math.floor((diffSecs % 3600) / 60);
      const s = diffSecs % 60;
      return {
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
      setIsOpen(false);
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
      setIsOpen(false);
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Failed to cancel batch.');
    },
  });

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

  return (
    <>
      {/* ============================================================== */}
      {/* 1. FLOATING RIGHT-EDGE TAB (ONLY VISIBLE WHEN BATCH IS ACTIVE) */}
      {/* ============================================================== */}
      {activeBatch && (
        <div className="fixed right-0 top-1/2 -translate-y-1/2 z-40 select-none animate-in slide-in-from-right-4 duration-300">
          <button
            onClick={() => setIsOpen(true)}
            className="group flex items-center gap-2 pl-3.5 pr-2 py-3 rounded-l-2xl shadow-2xl transition-all border-l-2 border-y cursor-pointer bg-neutral-950 text-white border-l-[#EA580C] border-y-neutral-800 hover:bg-neutral-900"
            title="Click arrow to pull open DEHYDRATOR-01 Machine Monitor"
          >
            {/* Arrow pointing Left (Pull from right to left) */}
            <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1 text-[#EA580C] animate-pulse" />
            
            <div className="flex flex-col text-left">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span className="text-[11px] font-bold tracking-wider font-mono">
                  DEHYDRATOR-01
                </span>
              </div>
              
              <span className="text-[10px] font-mono text-orange-400 font-bold flex items-center gap-1 mt-0.5">
                <Flame className="w-2.5 h-2.5 text-orange-500" />
                <span>{activeBatchTimer?.formatted}</span>
              </span>
            </div>
          </button>
        </div>
      )}

      {/* ============================================================== */}
      {/* 2. SLIDE-OVER DRAWER (PULLS RIGHT-TO-LEFT FROM RIGHT EDGE)      */}
      {/* ============================================================== */}
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <div 
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity" 
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md sm:max-w-lg bg-white shadow-2xl border-l border-gray-200 flex flex-col justify-between animate-in slide-in-from-right duration-300">
              
              {/* Drawer Header */}
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-neutral-900 text-white">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 rounded-xl bg-orange-600 text-white shadow-sm">
                    <Cpu className="w-5 h-5" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold tracking-tight">DEHYDRATOR-01</h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-800 text-orange-400 border border-neutral-700">
                        Primary Line
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400">Commercial Airflow Chamber • 100% capacity</p>
                  </div>
                </div>

                <button
                  onClick={() => setIsOpen(false)}
                  className="p-2 text-neutral-400 hover:text-white rounded-lg transition-colors flex items-center gap-1 text-xs font-semibold"
                  title="Close machine drawer"
                >
                  <span>Close</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                
                {/* Condition A: Machine is actively drying a batch */}
                {activeBatch ? (
                  <div className="space-y-6">
                    
                    {/* Live Stopwatch Card */}
                    <div className="p-5 rounded-3xl bg-neutral-950 text-white shadow-xl border border-neutral-800 space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                          <span>Drying Cycle in Progress</span>
                        </span>
                        <span className="text-[11px] font-mono text-neutral-400">
                          {activeBatch.batch_code}
                        </span>
                      </div>

                      {/* Giant Digital Stopwatch Display */}
                      <div className="p-4 rounded-2xl bg-neutral-900/80 border border-neutral-800 text-center">
                        <div className="flex items-center justify-center gap-2 text-4xl sm:text-5xl font-black font-mono tracking-widest text-[#EA580C]">
                          <span>{String(activeBatchTimer?.hours || 0).padStart(2, '0')}</span>
                          <span className="text-neutral-500 animate-pulse">:</span>
                          <span>{String(activeBatchTimer?.minutes || 0).padStart(2, '0')}</span>
                          <span className="text-neutral-500 animate-pulse">:</span>
                          <span className="text-emerald-400">{String(activeBatchTimer?.seconds || 0).padStart(2, '0')}</span>
                        </div>
                        <div className="flex items-center justify-around text-[10px] uppercase tracking-widest text-neutral-400 mt-2 font-mono">
                          <span>Hours</span>
                          <span>Minutes</span>
                          <span>Seconds</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs text-neutral-400 pt-1 border-t border-neutral-800">
                        <span>Started:</span>
                        <strong className="text-neutral-200">
                          {activeBatch.started_at ? new Date(activeBatch.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : new Date(activeBatch.created_at).toLocaleTimeString()}
                        </strong>
                      </div>
                    </div>

                    {/* What is Dehydrating Currently */}
                    <div className="p-5 rounded-2xl border border-gray-200 bg-gray-50/70 space-y-3.5">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-900 flex items-center gap-1.5">
                          <Flame className="w-4 h-4 text-[#EA580C]" />
                          <span>Currently Inside Machine Chamber</span>
                        </h4>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-gray-200 text-gray-700">
                          {activeBatch.batch_code}
                        </span>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between py-1 border-b border-gray-200/60">
                          <span className="text-gray-500">Target Product:</span>
                          <strong className="text-gray-900 font-semibold">{activeBatch.product?.name}</strong>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-200/60">
                          <span className="text-gray-500">Raw Farm Produce:</span>
                          <strong className="text-gray-900">{activeBatch.raw_material?.name}</strong>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-200/60">
                          <span className="text-gray-500">Loaded Fresh Input:</span>
                          <strong className="text-gray-900 font-mono font-bold">{parseFloat(activeBatch.raw_input_weight_kg).toFixed(2)} kg</strong>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-200/60">
                          <span className="text-gray-500">Raw Material Cost:</span>
                          <strong className="text-gray-900 font-mono">₹{parseFloat(activeBatch.raw_material_cost).toLocaleString()}</strong>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-200/60">
                          <span className="text-gray-500">Airflow Temperature:</span>
                          <strong className="text-[#EA580C] font-semibold">55°C Gentle Airflow Profile</strong>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-gray-500">Target Moisture:</span>
                          <strong className="text-emerald-700 font-semibold">&lt; 5.0% Residual Moisture</strong>
                        </div>
                      </div>

                      {activeBatch.processing_notes && (
                        <div className="p-3 bg-white rounded-xl border border-gray-200 text-[11px] text-gray-600">
                          <strong className="text-gray-900 block mb-0.5">Operator Notes:</strong>
                          {activeBatch.processing_notes}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="space-y-2 pt-2">
                      <button
                        onClick={() => {
                          const b = activeBatch;
                          setCompleteBatchModal(b);
                          setYieldKg('');
                          setPackagingAllocations({});
                          setCompleteNotes(b.processing_notes || '');
                        }}
                        className="w-full py-3.5 px-4 rounded-2xl bg-[#EA580C] text-white font-bold text-sm hover:bg-orange-700 transition-all shadow-md flex items-center justify-center gap-2"
                      >
                        <Square className="w-4 h-4 fill-current" />
                        <span>Stop Drying &amp; Pack Pouches</span>
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => {
                            setIsOpen(false);
                            navigate({ to: '/admin/inventory/batches' });
                          }}
                          className="py-2.5 px-3 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors flex items-center justify-center gap-1.5"
                        >
                          <Layers className="w-3.5 h-3.5 text-gray-400" />
                          <span>View All Batches</span>
                        </button>

                        <button
                          onClick={() => {
                            if (confirm(`Cancel dehydration batch ${activeBatch.batch_code}?`)) {
                              cancelMutation.mutate(activeBatch.id);
                            }
                          }}
                          className="py-2.5 px-3 rounded-xl text-xs font-semibold text-gray-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                          Cancel Run
                        </button>
                      </div>
                    </div>

                  </div>
                ) : (
                  /* Condition B: Machine is Idle */
                  <div className="py-12 px-4 text-center space-y-4">
                    <div className="w-16 h-16 rounded-3xl bg-gray-100 flex items-center justify-center mx-auto text-gray-400">
                      <Cpu className="w-8 h-8" />
                    </div>
                    <div>
                      <h4 className="text-base font-bold text-gray-900">DEHYDRATOR-01 is Idle</h4>
                      <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
                        The primary drying chamber is clean, sanitized, and ready for your next batch run.
                      </p>
                    </div>

                    <button
                      onClick={() => {
                        setIsOpen(false);
                        navigate({ to: '/admin/inventory/batches' });
                      }}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-black text-white text-xs font-bold hover:bg-gray-800 transition-all shadow-sm"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Start Dehydration Run</span>
                    </button>
                  </div>
                )}

              </div>

              {/* Drawer Footer */}
              <div className="p-4 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between text-xs text-gray-400">
                <span>Dehydration &amp; Telemetry Unit</span>
                <span className="font-mono">Chamber ID: D1-NASHIK</span>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 3. GLOBAL PACKAGING MODAL (TRIGGERED FROM THE DRAWER ON ANY PAGE)*/}
      {/* ============================================================== */}
      {completeBatchModal && (
        <div className="fixed inset-0 z-60 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 md:p-8 space-y-6 animate-in zoom-in-95 duration-200">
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
    </>
  );
}
