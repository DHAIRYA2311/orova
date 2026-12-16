import { createFileRoute, Link, useRouterState } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { useState, useMemo, useEffect, useRef } from 'react';
import { renderIdPattern, deriveProductTokenFrontend, ID_DEFAULTS } from '@/lib/idFormatters';
import { CustomSelect } from '@/components/CustomSelect';
import { CompleteBatchModal } from '@/components/admin/CompleteBatchModal';
import { EditBatchModal } from '@/components/admin/EditBatchModal';
import { BatchReportDocument } from '@/components/print/BatchReportDocument';
import { printDocumentElement } from '@/lib/printDocument';
import {
  formatDateDisplay,
  formatDateTimeDisplay,
  localInputToIsoString,
  normalizeBatchItems,
  toLocalDateTimeInput,
} from '@/lib/batchHelpers';
import {
  Flame,
  Plus,
  Download,
  CheckCircle2,
  Clock,
  AlertCircle,
  X,
  Scale,
  ChevronLeft,
  Layers,
  Eye,
  Ban,
  Trash2,
  FileText,
  Cpu,
  RefreshCw,
  Package,
  Search,
  Play,
  Square,
  Pencil,
  Printer,
  ShieldCheck,
} from 'lucide-react';

export const Route = createFileRoute('/admin/inventory/batches')({
  component: DehydrationBatchesPage,
});

interface StartBatchStreamRow {
  key: string;
  raw_material_id: string;
  product_id: string;
  raw_input_weight_kg: string;
  batch_code: string;
  batch_code_manual: boolean;
}

const createEmptyStreamRow = (): StartBatchStreamRow => ({
  key: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  raw_material_id: '',
  product_id: '',
  raw_input_weight_kg: '',
  batch_code: '',
  batch_code_manual: false,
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

  const openMachineDrawer = () => {
    window.dispatchEvent(new CustomEvent('open-machine-drawer'));
  };

  // Live Stopwatch Ticker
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
  const [editBatchModal, setEditBatchModal] = useState<any | null>(null);
  const [viewBatchModal, setViewBatchModal] = useState<any | null>(null);
  const [reportBatchModal, setReportBatchModal] = useState<any | null>(null);
  const reportPrintRef = useRef<HTMLDivElement>(null);

  // Start Batch Form States (Multi-Material Streams)
  const [startStreams, setStartStreams] = useState<StartBatchStreamRow[]>([createEmptyStreamRow()]);
  const [customBatchCode, setCustomBatchCode] = useState('');
  const [startMfdDate, setStartMfdDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [startDateTime, setStartDateTime] = useState(() => toLocalDateTimeInput(new Date()));
  const [overheads, setOverheads] = useState('500');
  const [notes, setNotes] = useState('');
  const [startError, setStartError] = useState('');

  // Queries
  const { data: batchesData, isLoading, refetch } = useQuery({
    queryKey: ['admin-batches'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/batches?per_page=100');
      return res.data;
    },
  });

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

  const { data: settingsData } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/settings');
      return res.data;
    },
  });

  const { data: publicSettingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const res = await axios.get('/api/settings');
      return res.data;
    },
    staleTime: 60000,
  });

  const brandConfig = useMemo(() => {
    return settingsData?.settings || publicSettingsData || {};
  }, [settingsData, publicSettingsData]);

  // Mutations
  const startMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.post('/api/admin/batches', payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-batches'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-metrics'] });
      queryClient.invalidateQueries({ queryKey: ['admin-raw-materials'] });
      setIsStartModalOpen(false);
      setStartStreams([createEmptyStreamRow()]);
      setCustomBatchCode('');
      setNotes('');
      setStartError('');
      openMachineDrawer();
    },
    onError: (err: any) => {
      setStartError(err.response?.data?.message || 'Failed to start batch.');
    },
  });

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

  const batches = useMemo(() => batchesData?.batches?.data || [], [batchesData]);
  const rawMaterials = useMemo(() => rawMaterialsData?.raw_materials || [], [rawMaterialsData]);
  const productsList = useMemo(
    () => productsData?.data || productsData?.products?.data || productsData?.products || [],
    [productsData]
  );

  const generatePreviewForStream = (
    stream: StartBatchStreamRow,
    index: number,
    mfd: string
  ): string => {
    const prod = productsList.find((p: any) => String(p.id) === String(stream.product_id));
    const rm = rawMaterials.find((m: any) => String(m.id) === String(stream.raw_material_id));
    const pattern = brandConfig.batch_id_pattern || ID_DEFAULTS.batch_id_pattern;
    const brand = brandConfig.id_brand_code || ID_DEFAULTS.id_brand_code;
    const tokenSrc = prod?.product_code || prod?.name || rm?.name || 'RM';
    const seqNum = batches.length + index + 1;
    const rand3 = String(((batches.length + index + 2) % 998) + 1).padStart(3, '0');
    return renderIdPattern(pattern, {
      brand,
      date: mfd || new Date(),
      prod: deriveProductTokenFrontend(tokenSrc),
      prodFull: prod?.name || rm?.name || 'PRODUCT',
      variant: '',
      weight: '',
      rand3,
      seq: seqNum,
    });
  };

  // Preview auto Run / Batch Number from Settings
  const previewBatchCode = useMemo(() => {
    const brand = brandConfig.id_brand_code || ID_DEFAULTS.id_brand_code;
    if (startStreams.length > 1) {
      return renderIdPattern('{BRAND}-RUN-{DDMMYYYY}-{RAND3}', {
        brand,
        date: startMfdDate || new Date(),
        rand3: String(((batches.length + 2) % 998) + 1).padStart(3, '0'),
        seq: batches.length + 1,
      });
    }
    const firstStream = startStreams[0];
    if (firstStream?.batch_code?.trim()) {
      return firstStream.batch_code.trim().toUpperCase();
    }
    return firstStream ? generatePreviewForStream(firstStream, 0, startMfdDate) : '';
  }, [brandConfig, startStreams, productsList, rawMaterials, startMfdDate, batches.length]);

  // Start Modal Totals & Raw Stock Aggregation
  const startStreamSummary = useMemo(() => {
    let totalKg = 0;
    let totalRawCost = 0;
    const neededByRaw: Record<string, { name: string; needed: number; available: number }> = {};

    startStreams.forEach((row) => {
      const kg = parseFloat(row.raw_input_weight_kg) || 0;
      const rm = rawMaterials.find((m: any) => String(m.id) === String(row.raw_material_id));
      totalKg += kg;
      if (rm) {
        totalRawCost += kg * (parseFloat(rm.average_cost_per_kg) || 0);
        if (!neededByRaw[rm.id]) {
          neededByRaw[rm.id] = {
            name: rm.name,
            needed: 0,
            available: parseFloat(rm.current_stock_kg) || 0,
          };
        }
        neededByRaw[rm.id].needed += kg;
      }
    });

    const stockErrors = Object.values(neededByRaw).filter((entry) => entry.needed > entry.available);
    return { totalKg, totalRawCost, stockErrors };
  }, [startStreams, rawMaterials]);

  const activeBatch = useMemo(() => batches.find((b: any) => b.status === 'in_progress'), [batches]);

  const getBatchDryingTime = (batch: any) => {
    if (!batch) return null;
    const start = batch.started_at
      ? new Date(batch.started_at).getTime()
      : new Date(batch.created_at).getTime();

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

  const activeBatchTimer = useMemo(
    () => (activeBatch ? getBatchDryingTime(activeBatch) : null),
    [activeBatch, currentTime]
  );

  // KPIs
  const completedBatches = batches.filter((b: any) => b.status === 'completed');
  const inProgressBatches = batches.filter((b: any) => b.status === 'in_progress');
  const cancelledBatches = batches.filter((b: any) => b.status === 'cancelled');
  const totalRawProcessed = completedBatches.reduce((acc: number, b: any) => acc + Number(b.raw_input_weight_kg || 0), 0);
  const totalDriedYield = completedBatches.reduce((acc: number, b: any) => acc + Number(b.dehydrated_yield_kg || 0), 0);
  const avgShrinkage =
    completedBatches.length > 0
      ? (completedBatches.reduce((acc: number, b: any) => acc + Number(b.shrinkage_percentage || 0), 0) / completedBatches.length).toFixed(1)
      : '92.0';

  const filteredBatches = useMemo(() => {
    return batches.filter((b: any) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const items = normalizeBatchItems(b);
        const codeMatch = b.batch_code?.toLowerCase().includes(query);
        const machineMatch = b.dehydrator_machine_id?.toLowerCase().includes(query);
        const streamMatch = items.some(
          (it) =>
            it.batch_code?.toLowerCase().includes(query) ||
            it.product?.name?.toLowerCase().includes(query) ||
            it.raw_material?.name?.toLowerCase().includes(query)
        );
        return codeMatch || machineMatch || streamMatch;
      }
      return true;
    });
  }, [batches, statusFilter, searchQuery]);

  const handleStartBatch = (e: React.FormEvent) => {
    e.preventDefault();
    setStartError('');

    if (startStreams.some((s) => !s.raw_material_id || !s.product_id || !(parseFloat(s.raw_input_weight_kg) > 0))) {
      setStartError('Please select a Raw Material, Finished Product, and Input Weight (kg) for every stream.');
      return;
    }

    if (startStreamSummary.stockErrors.length > 0) {
      const firstErr = startStreamSummary.stockErrors[0];
      setStartError(
        `Insufficient stock for ${firstErr.name}: required ${firstErr.needed.toFixed(2)} kg, available ${firstErr.available.toFixed(2)} kg.`
      );
      return;
    }

    const resolvedCodes = startStreams.map((s, idx) =>
      (s.batch_code.trim() || generatePreviewForStream(s, idx, startMfdDate)).toUpperCase()
    );
    const seenCodes = new Set<string>();
    for (const code of resolvedCodes) {
      if (seenCodes.has(code)) {
        setStartError(`Every raw material stream must have a unique batch code. Duplicate: ${code}.`);
        return;
      }
      seenCodes.add(code);
    }

    startMutation.mutate({
      batch_code: startStreams.length > 1 ? customBatchCode.trim() || undefined : undefined,
      mfd_date: startMfdDate || undefined,
      started_at: localInputToIsoString(startDateTime) || undefined,
      other_overheads_cost: parseFloat(overheads || '0'),
      dehydrator_machine_id: 'DEHYDRATOR-01',
      processing_notes: notes,
      items: startStreams.map((s, idx) => ({
        batch_code: resolvedCodes[idx],
        raw_material_id: parseInt(s.raw_material_id, 10),
        product_id: parseInt(s.product_id, 10),
        raw_input_weight_kg: parseFloat(s.raw_input_weight_kg),
      })),
    });
  };

  const handleExportCSV = () => {
    if (batches.length === 0) return;
    const headers = [
      'Batch Code',
      'Status',
      'Streams',
      'Products',
      'Raw Materials',
      'Total Raw Input (kg)',
      'Raw Cost (INR)',
      'Overheads (INR)',
      'Total Dried Yield (kg)',
      'Shrinkage %',
      'Cost/Dried Kg (INR)',
      'Machine',
      'Drying Duration (mins)',
      'Started At',
      'Completed At',
      'MFD',
      'Expiry',
    ];
    const rows = batches.map((b: any) => {
      const items = normalizeBatchItems(b);
      const prods = items.map((it) => it.product?.name || '').filter(Boolean).join(' | ');
      const raws = items.map((it) => `${it.raw_material?.name || ''} (${it.raw_input_weight_kg}kg)`).join(' | ');
      return [
        b.batch_code,
        b.status,
        items.length,
        `"${prods}"`,
        `"${raws}"`,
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
      ];
    });

    const csvContent =
      'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r: any) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `orova_dehydration_batches_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 relative">
      {/* 1. Header & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-gray-900">
              Dehydration &amp; Batch Packaging Engine
            </h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-orange-100 text-[#EA580C]">
              Multi-Material Ready
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Dehydrate multiple raw materials together in one chamber run, package separately without mixing, edit batch records anytime, and print A4 PDF reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
              setStartStreams([createEmptyStreamRow()]);
              setCustomBatchCode('');
              setStartDateTime(toLocalDateTimeInput(new Date()));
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
            <div className="text-2xl font-bold text-gray-900 mt-2">{batches.length}</div>
            <div className="flex items-center gap-1.5 mt-1 text-[11px]">
              <span className="text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded">
                {completedBatches.length} Completed
              </span>
              {inProgressBatches.length > 0 && (
                <span className="text-amber-700 font-semibold bg-amber-50 px-1.5 py-0.5 rounded flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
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
            <div className="text-2xl font-bold text-gray-900 mt-2">{totalRawProcessed.toLocaleString()} kg</div>
            <div className="flex items-center gap-1 mt-1 text-[11px] text-gray-500">
              <span className="text-emerald-600 font-medium">Fresh farm produce</span>
              <span>into dehydrator</span>
            </div>
          </div>

          <div className="px-4 py-2">
            <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
              <span>Tier 2 Bulk Yield</span>
              <Flame className="w-3.5 h-3.5 text-orange-500" />
            </div>
            <div className="text-2xl font-bold text-emerald-600 mt-2">{totalDriedYield.toLocaleString()} kg</div>
            <div className="flex items-center gap-1 mt-1 text-[11px] text-gray-500">
              <span className="text-emerald-600 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded">Tier 3 Packed</span>
              <span>into separate product pouches</span>
            </div>
          </div>

          <div className="px-4 py-2 last:pr-0">
            <div className="flex items-center justify-between text-xs text-gray-400 font-medium">
              <span>Dehydration Shrinkage</span>
              <Scale className="w-3.5 h-3.5 text-orange-500" />
            </div>
            <div className="text-2xl font-bold text-[#EA580C] mt-2">{avgShrinkage}%</div>
            <div className="flex items-center gap-1 mt-1 text-[11px] text-gray-500">
              <span className="text-orange-700 font-semibold bg-orange-50 px-1.5 py-0.5 rounded">Avg Loss</span>
              <span>moisture removed cleanly</span>
            </div>
          </div>
        </div>
      )}

      {/* 3. Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-gray-200/80 shadow-2xs">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
              statusFilter === 'all' ? 'bg-black text-white shadow-2xs' : 'text-gray-600 hover:bg-gray-100'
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
              statusFilter === 'cancelled' ? 'bg-gray-700 text-white shadow-2xs' : 'text-gray-500 hover:bg-gray-100'
            }`}
          >
            Cancelled ({cancelledBatches.length})
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search batch, product, material..."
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
              <div
                className={`w-3 h-3 rounded-full bg-white transition-transform ${
                  showStats ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* 4. Dehydration Batches Table */}
      <div className="bg-white rounded-2xl border border-gray-200/80 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-gray-100 text-gray-400 font-semibold text-[11px] bg-gray-50/50">
                <th className="py-4 px-5">Batch Code</th>
                <th className="py-4 px-4 font-medium">Products &amp; Streams</th>
                <th className="py-4 px-4 font-medium">Raw Materials</th>
                <th className="py-4 px-4 font-medium">Fresh Input</th>
                <th className="py-4 px-4 font-medium">Run Time</th>
                <th className="py-4 px-4 font-medium">Dried Yield</th>
                <th className="py-4 px-4 font-medium">Shrinkage</th>
                <th className="py-4 px-4 font-medium">Status</th>
                <th className="py-4 px-5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700">
              {filteredBatches.map((b: any) => {
                const timer = getBatchDryingTime(b);
                const items = normalizeBatchItems(b);

                return (
                  <tr
                    key={b.id}
                    className="hover:bg-gray-50/80 transition-colors cursor-pointer group"
                    onClick={() => setViewBatchModal(b)}
                  >
                    <td className="py-4 px-5">
                      <span className="font-mono font-bold text-gray-900 group-hover:text-[#EA580C] transition-colors block">
                        {b.batch_code}
                      </span>
                      {items.length > 1 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {items.map((it, idx) => (
                            <span
                              key={it.id || idx}
                              className="inline-block px-1.5 py-0.5 rounded bg-[#F5EFE5] text-[#541B2B] font-mono text-[9px] font-bold"
                            >
                              {it.batch_code}
                            </span>
                          ))}
                        </div>
                      )}
                      <span className="text-[10px] text-gray-400 block font-normal mt-0.5">
                        {formatDateTimeDisplay(b.started_at || b.created_at)}
                      </span>
                    </td>

                    <td className="py-4 px-4">
                      <p className="font-semibold text-gray-900">
                        {items[0]?.product?.name || 'Product'}
                        {items.length > 1 && (
                          <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-[#F5EFE5] text-[#541B2B] text-[10px] font-bold">
                            +{items.length - 1} more
                          </span>
                        )}
                      </p>
                      {items.length > 1 && (
                        <span className="text-[10px] text-gray-500 block truncate max-w-[190px]">
                          {items.map((it) => it.product?.name).filter(Boolean).join(', ')}
                        </span>
                      )}
                    </td>

                    <td className="py-4 px-4">
                      <p className="font-medium text-gray-800">
                        {items[0]?.raw_material?.name || 'Raw Produce'}
                        {items.length > 1 && <span className="text-gray-400"> +{items.length - 1}</span>}
                      </p>
                      <span className="text-[10px] text-gray-400 flex items-center gap-1 font-mono">
                        <Cpu className="w-2.5 h-2.5 text-gray-400" />
                        {b.dehydrator_machine_id || 'DEHYDRATOR-01'}
                      </span>
                    </td>

                    <td className="py-4 px-4">
                      <div className="font-semibold text-gray-900 font-mono">
                        {parseFloat(b.raw_input_weight_kg || '0').toFixed(2)} kg
                      </div>
                      <span className="text-[10px] text-gray-400">
                        ₹{parseFloat(b.raw_material_cost || '0').toLocaleString()} raw
                      </span>
                    </td>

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
                          <span>{timer?.label || 'Completed'}</span>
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
                            Avg ₹{parseFloat(b.cost_per_dried_kg || '0').toFixed(0)}/kg
                          </span>
                        </div>
                      ) : b.status === 'in_progress' ? (
                        <span className="text-amber-600 font-medium text-[11px] italic">Drying...</span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>

                    <td className="py-4 px-4">
                      {b.status === 'completed' ? (
                        <span className="font-bold text-[#EA580C] bg-orange-50 px-2 py-0.5 rounded text-[11px] font-mono">
                          {b.shrinkage_percentage}%
                        </span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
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
                      <div className="flex items-center justify-end gap-1.5">
                        {b.status === 'in_progress' ? (
                          <>
                            <button
                              onClick={() => setCompleteBatchModal(b)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EA580C] text-white font-semibold text-xs hover:bg-orange-700 transition-all shadow-sm"
                            >
                              <Square className="w-3 h-3 fill-current" />
                              <span>Stop &amp; Pack</span>
                            </button>
                            <button
                              onClick={() => setEditBatchModal(b)}
                              title="Edit batch number, time, or notes"
                              className="p-1.5 text-gray-500 hover:text-[#541B2B] hover:bg-[#F5EFE5] rounded-lg transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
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
                          <>
                            <button
                              onClick={() => setEditBatchModal(b)}
                              title="Edit batch details (Batch No, Started/Completed time, Notes, Quality)"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-700 font-medium text-xs hover:bg-[#F5EFE5] hover:border-[#541B2B]/40 hover:text-[#541B2B] transition-all"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              onClick={() => setReportBatchModal(b)}
                              title="Preview & download detailed Batch PDF Report"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#541B2B]/30 bg-[#F5EFE5]/60 text-[#541B2B] font-semibold text-xs hover:bg-[#541B2B] hover:text-white transition-all"
                            >
                              <FileText className="w-3 h-3" />
                              <span>PDF Report</span>
                            </button>
                            <button
                              onClick={() => setViewBatchModal(b)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-700 font-medium text-xs hover:bg-gray-50 transition-all"
                            >
                              <Eye className="w-3.5 h-3.5 text-gray-400" />
                              <span>View</span>
                            </button>
                          </>
                        ) : (
                          <>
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
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredBatches.length === 0 && !isLoading && (
                <tr>
                  <td colSpan={9} className="py-14 text-center text-gray-400">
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

        <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
          <span>
            Showing {filteredBatches.length} of {batches.length} batches
          </span>
          <button
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-600 font-medium"
          >
            <RefreshCw className="w-3 h-3 text-gray-400" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* MODAL 1: START MULTI-MATERIAL DEHYDRATION BATCH                */}
      {/* ============================================================== */}
      {isStartModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 md:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-orange-100 text-[#EA580C]">
                  <Flame className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-xl font-bold text-gray-900">Start Dehydration Batch</h3>
                  <p className="text-xs text-gray-400">
                    Load one or multiple raw materials on separate trays into DEHYDRATOR-01 (packed separately when complete).
                  </p>
                </div>
              </div>
              <button onClick={() => setIsStartModalOpen(false)} className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            {startError && (
              <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl flex items-center gap-2 border border-red-200">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{startError}</span>
              </div>
            )}

            <form onSubmit={handleStartBatch} className="space-y-5">
              {/* Dynamic Multi-Material Streams */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-[#541B2B]">
                    Tray Streams (Raw Material → Finished Product)
                  </label>
                  <button
                    type="button"
                    onClick={() => setStartStreams((prev) => [...prev, createEmptyStreamRow()])}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F5EFE5] text-[#541B2B] text-[11px] font-bold hover:bg-[#eadfce] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Another Raw Material</span>
                  </button>
                </div>

                {startStreams.map((stream, index) => {
                  const rm = rawMaterials.find((m: any) => String(m.id) === String(stream.raw_material_id));
                  const rowCost = rm
                    ? ((parseFloat(stream.raw_input_weight_kg) || 0) * (parseFloat(rm.average_cost_per_kg) || 0)).toFixed(2)
                    : '0.00';
                  const computedCode = generatePreviewForStream(stream, index, startMfdDate);
                  const displayStreamCode = stream.batch_code || computedCode;

                  return (
                    <div
                      key={stream.key}
                      className="p-4 rounded-2xl border border-gray-200 bg-stone-50/60 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-gray-700">
                            Stream #{index + 1} (Unmixed Output)
                          </span>
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#F5EFE5] text-[#541B2B]">
                            {displayStreamCode}
                          </span>
                        </div>
                        {startStreams.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setStartStreams((prev) => prev.filter((r) => r.key !== stream.key))}
                            className="text-[11px] text-rose-600 hover:underline font-semibold flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-semibold text-gray-700 block mb-1">
                            Raw Material (Tier 1) <span className="text-red-500">*</span>
                          </label>
                          <CustomSelect
                            value={stream.raw_material_id}
                            onChange={(e) => {
                              const val = e.target.value;
                              setStartStreams((prev) =>
                                prev.map((r, rIdx) => {
                                  if (r.key !== stream.key) return r;
                                  const nextRow = { ...r, raw_material_id: val };
                                  if (!r.batch_code_manual) {
                                    nextRow.batch_code = generatePreviewForStream(nextRow, rIdx, startMfdDate);
                                  }
                                  return nextRow;
                                })
                              );
                            }}
                            isLoading={isLoadingRawMaterials}
                            searchable
                            placeholder="-- Select Raw Material --"
                            className="w-full"
                          >
                            <option value="">-- Select Raw Material --</option>
                            {rawMaterials.map((m: any) => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({m.current_stock_kg} kg @ ₹{m.average_cost_per_kg}/kg)
                              </option>
                            ))}
                          </CustomSelect>
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-gray-700 block mb-1">
                            Target Finished Product <span className="text-red-500">*</span>
                          </label>
                          <CustomSelect
                            value={stream.product_id}
                            onChange={(e) => {
                              const val = e.target.value;
                              setStartStreams((prev) =>
                                prev.map((r, rIdx) => {
                                  if (r.key !== stream.key) return r;
                                  const nextRow = { ...r, product_id: val };
                                  if (!r.batch_code_manual) {
                                    nextRow.batch_code = generatePreviewForStream(nextRow, rIdx, startMfdDate);
                                  }
                                  return nextRow;
                                })
                              );
                            }}
                            isLoading={isLoadingProducts}
                            searchable
                            placeholder="-- Select Finished Product --"
                            className="w-full"
                          >
                            <option value="">-- Select Finished Product --</option>
                            {productsList.map((p: any) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.variants?.length || 0} pouch variants)
                              </option>
                            ))}
                          </CustomSelect>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                        <div>
                          <label className="text-[11px] font-semibold text-gray-700 block mb-1">
                            Batch Code for this Material <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={stream.batch_code}
                            onChange={(e) => {
                              const val = e.target.value.toUpperCase();
                              setStartStreams((prev) =>
                                prev.map((r) =>
                                  r.key === stream.key
                                    ? { ...r, batch_code: val, batch_code_manual: val.trim() !== '' }
                                    : r
                                )
                              );
                            }}
                            placeholder={computedCode}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-mono font-bold text-[#541B2B] focus:outline-none focus:border-black"
                          />
                          <span className="text-[10px] text-gray-400 mt-1 block">
                            Unique batch ID for this raw material (leave blank for auto).
                          </span>
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-gray-700 block mb-1">
                            Fresh Input Weight (kg) <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              step="0.1"
                              min="0.1"
                              value={stream.raw_input_weight_kg}
                              onChange={(e) => {
                                const val = e.target.value;
                                setStartStreams((prev) =>
                                  prev.map((r) => (r.key === stream.key ? { ...r, raw_input_weight_kg: val } : r))
                                );
                              }}
                              placeholder="e.g. 50"
                              required
                              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-mono focus:outline-none focus:border-black"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gray-400">
                              kg
                            </span>
                          </div>
                          {rm && (
                            <span className="text-[10px] text-gray-500 mt-1 block">
                              Avail: <strong className="text-emerald-700 font-mono">{rm.current_stock_kg} kg</strong>
                              <span className="mx-1.5">•</span>
                              Cost: <strong className="text-gray-900 font-mono">₹{rowCost}</strong>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Aggregated Batch Summary Strip */}
              <div className="px-4 py-2.5 rounded-xl bg-stone-50 border border-stone-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-stone-600">
                  Total Fresh Load: <strong className="font-mono text-gray-900">{startStreamSummary.totalKg.toFixed(2)} kg</strong>
                  <span className="mx-2">•</span>
                  Total Raw Cost: <strong className="font-mono text-gray-900">₹{startStreamSummary.totalRawCost.toFixed(2)}</strong>
                </span>
                <span className="font-mono font-bold text-[#541B2B]">
                  {startStreams.length > 1 ? 'Chamber Run ID' : 'Batch No'}: {customBatchCode.trim() || previewBatchCode}
                </span>
              </div>

              {/* Chamber Run Code (Multi-Material Only), Dates & Overheads */}
              <div className={`grid grid-cols-1 ${startStreams.length > 1 ? 'sm:grid-cols-2' : ''} gap-3`}>
                {startStreams.length > 1 && (
                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1">
                      Chamber Run Code <span className="text-gray-400 font-normal">(Blank = Auto)</span>
                    </label>
                    <input
                      type="text"
                      value={customBatchCode}
                      onChange={(e) => setCustomBatchCode(e.target.value.toUpperCase())}
                      placeholder={previewBatchCode}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
                    />
                  </div>
                )}
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    Started Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    value={startDateTime}
                    onChange={(e) => setStartDateTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    Manufacturing Date (MFD) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={startMfdDate}
                    onChange={(e) => setStartMfdDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    Estimated Batch Overheads (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={overheads}
                    onChange={(e) => setOverheads(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">
                  Drying Parameters &amp; Notes (Optional)
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="e.g. Trays 1-4 Red Onion, Trays 5-8 Beetroot at 55°C..."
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
                  disabled={startMutation.isPending}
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
      {/* MODAL 2: COMPLETE & PACKAGE SEPARATE STREAMS (SHARED MODAL)    */}
      {/* ============================================================== */}
      <CompleteBatchModal
        batch={completeBatchModal}
        productsList={productsList}
        onClose={() => setCompleteBatchModal(null)}
      />

      {/* ============================================================== */}
      {/* MODAL 3: EDIT BATCH DETAILS (EVEN AFTER COMPLETION)            */}
      {/* ============================================================== */}
      <EditBatchModal
        batch={editBatchModal}
        onClose={() => setEditBatchModal(null)}
        onSaved={(updatedBatch) => {
          if (viewBatchModal && updatedBatch && viewBatchModal.id === updatedBatch.id) {
            setViewBatchModal(updatedBatch);
          }
          if (reportBatchModal && updatedBatch && reportBatchModal.id === updatedBatch.id) {
            setReportBatchModal(updatedBatch);
          }
        }}
      />

      {/* ============================================================== */}
      {/* MODAL 4: VIEW BATCH FULL 3-TIER & MULTI-STREAM DETAILS         */}
      {/* ============================================================== */}
      {viewBatchModal && (() => {
        const items = normalizeBatchItems(viewBatchModal);
        return (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-6 md:p-8 space-y-6">
              <div className="flex items-start justify-between border-b border-gray-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded bg-orange-100 text-[#EA580C]">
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
                        Drying ({getBatchDryingTime(viewBatchModal)?.label})
                      </span>
                    )}
                  </div>
                  <h3 className="text-xl font-bold text-gray-900 mt-2">
                    {items.map((it) => it.product?.name).filter(Boolean).join(' + ') || 'Dehydration Batch'}
                  </h3>
                  <p className="text-xs text-gray-500 mt-1">
                    Started: <strong className="text-gray-800">{formatDateTimeDisplay(viewBatchModal.started_at || viewBatchModal.created_at)}</strong>
                    <span className="mx-2">•</span>
                    Completed: <strong className="text-gray-800">{viewBatchModal.completed_at ? formatDateTimeDisplay(viewBatchModal.completed_at) : 'Running'}</strong>
                    <span className="mx-2">•</span>
                    Operator: <strong className="text-gray-800">{viewBatchModal.operator?.name || 'Admin'}</strong>
                  </p>
                </div>
                <button onClick={() => setViewBatchModal(null)} className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Per-Stream Raw Material -> Yield -> Quality -> Pouches Cards */}
              <div className="space-y-4">
                {items.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className="p-4 rounded-2xl border border-gray-200 bg-stone-50/50 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-200/70">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#541B2B]">
                            Stream #{idx + 1} (Unmixed Output)
                          </span>
                          {item.batch_code && (
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#F5EFE5] border border-[#E6DDD0] text-[#541B2B]">
                              {item.batch_code}
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-gray-900 mt-0.5">
                          {item.raw_material?.name || 'Raw Material'} → <span className="text-[#EA580C]">{item.product?.name || 'Product'}</span>
                        </h4>
                      </div>
                      {item.quality_grade && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F5EFE5] border border-[#E6DDD0] text-[#541B2B] text-[11px] font-bold">
                          <ShieldCheck className="w-3 h-3" />
                          {item.quality_grade}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <span className="text-[10px] text-gray-400 block">Fresh Input</span>
                        <strong className="font-mono text-gray-900">{item.raw_input_weight_kg.toFixed(2)} kg</strong>
                        <span className="block text-[10px] text-gray-400">₹{item.raw_material_cost.toFixed(2)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-gray-400 block">Dried Yield</span>
                        <strong className="font-mono text-emerald-700">
                          {viewBatchModal.status === 'completed' ? `${item.dehydrated_yield_kg.toFixed(2)} kg` : 'Drying...'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-gray-400 block">Shrinkage</span>
                        <strong className="font-mono text-[#EA580C]">
                          {viewBatchModal.status === 'completed' ? `${item.shrinkage_percentage.toFixed(2)}%` : '-'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-gray-400 block">Cost / Dried kg</span>
                        <strong className="font-mono text-gray-900">
                          {viewBatchModal.status === 'completed' ? `₹${item.cost_per_dried_kg.toFixed(2)}` : '-'}
                        </strong>
                      </div>
                    </div>

                    {item.quality_notes && (
                      <p className="text-[11px] text-gray-600 bg-white px-3 py-2 rounded-xl border border-gray-200/80">
                        <strong className="text-gray-800">QA Notes:</strong> {item.quality_notes}
                      </p>
                    )}

                    {item.packaging_items && item.packaging_items.length > 0 && (
                      <div className="bg-white rounded-xl border border-emerald-100 overflow-hidden">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="bg-emerald-50/70 text-emerald-900 text-[10px] uppercase">
                              <th className="py-2 px-3">Pouch Variant &amp; SKU</th>
                              <th className="py-2 px-3">Packed</th>
                              <th className="py-2 px-3">Weight</th>
                              <th className="py-2 px-3 text-right">Unit Cost</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {item.packaging_items.map((pi: any) => (
                              <tr key={pi.id}>
                                <td className="py-2 px-3">
                                  <span className="font-semibold text-gray-900">
                                    {pi.product_variant?.name || `${pi.pouch_size_grams}g Pouch`}
                                  </span>
                                  <span className="text-[10px] text-gray-400 font-mono ml-2">
                                    {pi.product_variant?.sku}
                                  </span>
                                </td>
                                <td className="py-2 px-3 font-mono font-bold text-emerald-700">
                                  {pi.quantity_pouches_packed} pouches
                                </td>
                                <td className="py-2 px-3 font-mono text-gray-600">
                                  {parseFloat(pi.total_grams_allocated || '0').toLocaleString()}g
                                </td>
                                <td className="py-2 px-3 text-right font-mono text-gray-900">
                                  ₹{parseFloat(pi.unit_cost_allocated || '0').toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {viewBatchModal.processing_notes && (
                <div className="p-3.5 rounded-2xl bg-orange-50/50 border border-orange-100 text-xs text-gray-700">
                  <strong className="text-gray-900 block mb-0.5">Batch Processing Notes:</strong>
                  {viewBatchModal.processing_notes}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-gray-100 text-xs text-gray-500">
                <div>
                  MFD: <strong className="text-gray-800">{formatDateDisplay(viewBatchModal.mfd_date)}</strong>
                  <span className="mx-2">•</span>
                  Expiry: <strong className="text-gray-800">{formatDateDisplay(viewBatchModal.expiry_date)}</strong>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {viewBatchModal.status !== 'cancelled' && (
                    <button
                      onClick={() => setEditBatchModal(viewBatchModal)}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-gray-200 text-gray-700 hover:bg-[#F5EFE5] hover:text-[#541B2B] flex items-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit Details</span>
                    </button>
                  )}
                  <button
                    onClick={() => setReportBatchModal(viewBatchModal)}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#541B2B] text-white hover:bg-[#3f1320] flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Detailed PDF Report</span>
                  </button>
                  {viewBatchModal.status === 'in_progress' && (
                    <button
                      onClick={() => {
                        const b = viewBatchModal;
                        setViewBatchModal(null);
                        setCompleteBatchModal(b);
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#EA580C] text-white hover:bg-orange-700 flex items-center gap-1.5"
                    >
                      <Scale className="w-3.5 h-3.5" />
                      <span>Stop &amp; Pack</span>
                    </button>
                  )}
                  <button
                    onClick={() => setViewBatchModal(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-gray-100 text-gray-700 hover:bg-gray-200"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ============================================================== */}
      {/* MODAL 5: DETAILED A4 BATCH REPORT PREVIEW & PDF DOWNLOAD       */}
      {/* ============================================================== */}
      {reportBatchModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-stone-100 rounded-3xl border border-gray-200 shadow-2xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-white border-b border-gray-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  Batch Production Report — {reportBatchModal.batch_code}
                </h3>
                <p className="text-[11px] text-gray-500">
                  A4 Portrait PDF generated with your System Settings brand details &amp; FSSAI/GSTIN legal header
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    printDocumentElement(reportPrintRef.current, {
                      title: `OROVA-Batch-Report-${reportBatchModal.batch_code}`,
                      format: 'a4',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#541B2B] text-white text-xs font-semibold hover:bg-[#3f1320] transition-colors shadow-sm"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Download A4 PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportBatchModal(null)}
                  className="p-2 text-gray-400 hover:text-gray-700 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 md:p-6">
              <div ref={reportPrintRef}>
                <BatchReportDocument batch={reportBatchModal} brand={brandConfig} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default DehydrationBatchesPage;
