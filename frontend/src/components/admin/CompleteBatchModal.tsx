import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { CustomSelect } from '@/components/CustomSelect';
import {
  QUALITY_GRADE_OPTIONS,
  localInputToIsoString,
  normalizeBatchItems,
  toLocalDateTimeInput,
} from '@/lib/batchHelpers';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  Layers,
  Scale,
  X,
} from 'lucide-react';

interface CompleteBatchModalProps {
  batch: any | null;
  productsList: any[];
  onClose: () => void;
  onSuccess?: (completedBatch: any) => void;
}

interface StreamCompletionState {
  id: number;
  yieldKg: string;
  qualityGrade: string;
  qualityNotes: string;
  allocations: Record<number, number>;
}

export function CompleteBatchModal({
  batch,
  productsList,
  onClose,
  onSuccess,
}: CompleteBatchModalProps) {
  const queryClient = useQueryClient();
  const [mfdDate, setMfdDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [startedAt, setStartedAt] = useState('');
  const [completedAt, setCompletedAt] = useState('');
  const [overheads, setOverheads] = useState('0');
  const [notes, setNotes] = useState('');
  const [streamStates, setStreamStates] = useState<Record<number, StreamCompletionState>>({});
  const [errorMsg, setErrorMsg] = useState('');

  const batchItems = useMemo(() => normalizeBatchItems(batch), [batch]);

  useEffect(() => {
    if (!batch) return;
    setMfdDate(batch.mfd_date ? String(batch.mfd_date).slice(0, 10) : new Date().toISOString().split('T')[0]);
    setExpiryDate(
      batch.expiry_date
        ? String(batch.expiry_date).slice(0, 10)
        : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
    );
    setStartedAt(toLocalDateTimeInput(batch.started_at || batch.created_at));
    setCompletedAt(toLocalDateTimeInput(new Date()));
    setOverheads(String(batch.other_overheads_cost ?? '0'));
    setNotes(batch.processing_notes || '');
    setErrorMsg('');

    const initMap: Record<number, StreamCompletionState> = {};
    normalizeBatchItems(batch).forEach((item) => {
      initMap[item.id] = {
        id: item.id,
        yieldKg: '',
        qualityGrade: item.quality_grade || 'Grade A',
        qualityNotes: item.quality_notes || '',
        allocations: {},
      };
    });
    setStreamStates(initMap);
  }, [batch]);

  const completeMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: any }) => {
      const res = await axios.post(`/api/admin/batches/${id}/complete`, payload);
      return res.data;
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['admin-batches'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-metrics'] });
      onSuccess?.(data?.batch);
      onClose();
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || 'Failed to complete dehydration batch.');
    },
  });

  if (!batch) return null;

  const getVariantsForItem = (item: any) => {
    if (item.product?.variants && item.product.variants.length > 0) {
      return item.product.variants;
    }
    const found = productsList.find((p: any) => Number(p.id) === Number(item.product_id));
    return found?.variants || [];
  };

  const totalRawKg = Math.max(
    0.01,
    batchItems.reduce((s, it) => s + (it.raw_input_weight_kg || 0), 0)
  );
  const overheadsNum = parseFloat(overheads) || 0;

  const updateStream = (itemId: number, patch: Partial<StreamCompletionState>) => {
    setStreamStates((prev) => ({
      ...prev,
      [itemId]: {
        ...(prev[itemId] || { id: itemId, yieldKg: '', qualityGrade: 'Grade A', qualityNotes: '', allocations: {} }),
        ...patch,
      },
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const itemsPayload: any[] = [];

    for (const item of batchItems) {
      const state = streamStates[item.id];
      const dryKg = parseFloat(state?.yieldKg || '0');
      const prodName = item.product?.name || `Product #${item.product_id}`;

      if (!dryKg || dryKg <= 0) {
        setErrorMsg(`Please enter a valid dehydrated yield (kg) for ${prodName}.`);
        return;
      }
      if (dryKg > item.raw_input_weight_kg) {
        setErrorMsg(`Yield for ${prodName} (${dryKg} kg) cannot exceed its fresh input (${item.raw_input_weight_kg} kg).`);
        return;
      }

      const variants = getVariantsForItem(item);
      const packItems = Object.entries(state?.allocations || {})
        .filter(([_, qty]) => Number(qty) > 0)
        .map(([variantId, qty]) => ({
          product_variant_id: Number(variantId),
          quantity_pouches_packed: Number(qty),
        }));

      if (packItems.length === 0) {
        setErrorMsg(`Please allocate at least one pouch size for ${prodName}.`);
        return;
      }

      const packedGrams = variants.reduce(
        (sum: number, v: any) => sum + (Number(state?.allocations?.[v.id]) || 0) * (Number(v.weight_grams) || 0),
        0
      );
      const maxYieldGrams = dryKg * 1000;
      if (packedGrams > maxYieldGrams) {
        setErrorMsg(
          `Packaged weight for ${prodName} (${packedGrams}g) exceeds its dehydrated yield (${maxYieldGrams}g).`
        );
        return;
      }

      itemsPayload.push({
        id: item.id,
        dehydrated_yield_kg: dryKg,
        quality_grade: state?.qualityGrade || null,
        quality_notes: state?.qualityNotes || null,
        packaging_items: packItems,
      });
    }

    if (startedAt && completedAt && new Date(completedAt) < new Date(startedAt)) {
      setErrorMsg('Completed date & time cannot be earlier than started date & time.');
      return;
    }

    completeMutation.mutate({
      id: batch.id,
      payload: {
        mfd_date: mfdDate,
        expiry_date: expiryDate,
        started_at: localInputToIsoString(startedAt) || undefined,
        completed_at: localInputToIsoString(completedAt) || undefined,
        other_overheads_cost: overheadsNum,
        processing_notes: notes,
        items: itemsPayload,
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-6 md:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded bg-orange-100 text-[#EA580C]">
                {batch.batch_code}
              </span>
              <span className="text-xs text-gray-400">
                • Stop &amp; Package ({batchItems.length} {batchItems.length === 1 ? 'Product Stream' : 'Separate Product Streams'})
              </span>
            </div>
            <h3 className="text-xl font-bold text-gray-900 mt-1">
              Record Yields, Quality &amp; Separate Pouch Packaging
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Each raw material stream is weighed, graded, and packed into its own finished product pouches without mixing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs text-red-700 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Shared Batch Schedule & Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-stone-50 p-4 rounded-2xl border border-stone-200/80">
            <div>
              <label className="text-[11px] font-semibold text-gray-700 flex items-center gap-1 mb-1">
                <Clock className="w-3 h-3 text-gray-400" />
                Started Date &amp; Time
              </label>
              <input
                type="datetime-local"
                value={startedAt}
                onChange={(e) => setStartedAt(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-mono focus:outline-none focus:border-black"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-700 flex items-center gap-1 mb-1">
                <Clock className="w-3 h-3 text-emerald-600" />
                Completed Date &amp; Time
              </label>
              <input
                type="datetime-local"
                value={completedAt}
                onChange={(e) => setCompletedAt(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-mono focus:outline-none focus:border-black"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-700 flex items-center gap-1 mb-1">
                <Calendar className="w-3 h-3 text-gray-400" />
                MFD Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={mfdDate}
                onChange={(e) => setMfdDate(e.target.value)}
                required
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-mono focus:outline-none focus:border-black"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-700 flex items-center gap-1 mb-1">
                <Calendar className="w-3 h-3 text-gray-400" />
                Expiry Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                required
                className="w-full px-2.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-mono focus:outline-none focus:border-black"
              />
            </div>
          </div>

          {/* Per-Stream Yield, Quality & Strict Unmixed Packaging Matrix */}
          <div className="space-y-4">
            {batchItems.map((item, idx) => {
              const state = streamStates[item.id] || {
                id: item.id,
                yieldKg: '',
                qualityGrade: 'Grade A',
                qualityNotes: '',
                allocations: {},
              };
              const variants = getVariantsForItem(item);
              const dryKg = parseFloat(state.yieldKg) || 0;
              const yieldGrams = dryKg * 1000;
              const packagedGrams = variants.reduce(
                (sum: number, v: any) => sum + (Number(state.allocations[v.id]) || 0) * (Number(v.weight_grams) || 0),
                0
              );
              const remainingGrams = yieldGrams - packagedGrams;
              const yieldPct = dryKg > 0 && item.raw_input_weight_kg > 0 ? (dryKg / item.raw_input_weight_kg) * 100 : 0;
              const shrinkPct = dryKg > 0 ? Math.max(0, 100 - yieldPct) : 0;
              const overheadShare = overheadsNum * (item.raw_input_weight_kg / totalRawKg);
              const estCostPerKg = dryKg > 0 ? (item.raw_material_cost + overheadShare) / dryKg : 0;

              return (
                <div
                  key={item.id || idx}
                  className="p-5 rounded-2xl border border-gray-200 bg-white shadow-2xs space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#541B2B]">
                          Stream #{idx + 1} • Dedicated Output (Unmixed)
                        </span>
                        {item.batch_code && (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#F5EFE5] border border-[#E6DDD0] text-[#541B2B]">
                            {item.batch_code}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-gray-900 mt-0.5">
                        {item.raw_material?.name || 'Raw Material'} ({item.raw_input_weight_kg.toFixed(2)} kg)
                        <span className="mx-2 text-gray-400">→</span>
                        <span className="text-[#EA580C]">{item.product?.name || 'Finished Product'}</span>
                      </h4>
                    </div>
                    <span className="text-[11px] font-mono bg-gray-100 text-gray-700 px-2.5 py-1 rounded-lg">
                      Raw Cost: ₹{item.raw_material_cost.toFixed(2)}
                    </span>
                  </div>

                  {/* Yield + Quality Row */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-gray-800 block mb-1">
                        Dehydrated Yield (kg) <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Scale className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          max={item.raw_input_weight_kg}
                          value={state.yieldKg}
                          onChange={(e) => updateStream(item.id, { yieldKg: e.target.value })}
                          placeholder={`Max ${item.raw_input_weight_kg}`}
                          required
                          className="w-full pl-8 pr-8 py-2 rounded-xl border border-gray-200 font-mono text-xs font-bold focus:outline-none focus:border-black"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-gray-400 font-bold">
                          kg
                        </span>
                      </div>
                      {dryKg > 0 && (
                        <p className="text-[10px] text-emerald-700 font-mono mt-1">
                          Yield {yieldPct.toFixed(1)}% • Shrink {shrinkPct.toFixed(1)}% • ₹{estCostPerKg.toFixed(0)}/kg
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-gray-800 block mb-1">
                        Quality Grade
                      </label>
                      <CustomSelect
                        value={state.qualityGrade}
                        onChange={(e) => updateStream(item.id, { qualityGrade: e.target.value })}
                        placeholder="Select Quality Grade"
                        className="w-full"
                      >
                        {QUALITY_GRADE_OPTIONS.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </CustomSelect>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-gray-800 block mb-1">
                        Quality Notes (Moisture, Color, Crunch)
                      </label>
                      <input
                        type="text"
                        value={state.qualityNotes}
                        onChange={(e) => updateStream(item.id, { qualityNotes: e.target.value })}
                        placeholder="e.g. Moisture 4.1%, crisp texture"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                      />
                    </div>
                  </div>

                  {/* Variants Packaging Allocation for THIS product only */}
                  <div className="bg-gray-50/80 p-3.5 rounded-xl border border-gray-200/80 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-gray-800 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#EA580C]" />
                        Pack Pouches for {item.product?.name}
                      </span>
                      {dryKg > 0 && (
                        <span
                          className={`font-mono font-bold text-[11px] ${
                            remainingGrams < 0 ? 'text-red-600' : 'text-emerald-700'
                          }`}
                        >
                          {packagedGrams}g / {yieldGrams}g ({remainingGrams}g left)
                        </span>
                      )}
                    </div>

                    {variants.length > 0 ? (
                      <div className="divide-y divide-gray-200/70 bg-white rounded-xl border border-gray-200/70">
                        {variants.map((v: any) => {
                          const qty = Number(state.allocations[v.id]) || 0;
                          const maxFit =
                            dryKg > 0 && v.weight_grams > 0 ? Math.floor(yieldGrams / v.weight_grams) : 0;

                          return (
                            <div key={v.id} className="p-2.5 flex items-center justify-between gap-3">
                              <div>
                                <span className="font-semibold text-xs text-gray-900 block">
                                  {v.name} ({v.weight_grams}g)
                                </span>
                                <span className="text-[10px] font-mono text-gray-400">
                                  {v.sku} • Shelf: {v.stock_quantity} pcs
                                  {maxFit > 0 && (
                                    <span className="text-orange-600 font-semibold ml-1.5">
                                      • Max ~{maxFit}
                                    </span>
                                  )}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min="0"
                                  value={qty || ''}
                                  onChange={(e) => {
                                    const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                                    updateStream(item.id, {
                                      allocations: { ...state.allocations, [v.id]: val },
                                    });
                                  }}
                                  placeholder="0"
                                  className="w-20 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-mono font-bold text-center focus:outline-none focus:border-black"
                                />
                                <span className="text-[11px] text-gray-500 w-10">pouches</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                        <span>
                          No variants found for {item.product?.name}. Add variants in Products first.
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Final Overheads & Batch Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1">
                Final Batch Overheads (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={overheads}
                onChange={(e) => setOverheads(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-gray-700 block mb-1">
                Final Processing Notes
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Drying temperature curve, machine notes, QA remarks..."
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black resize-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-500 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={completeMutation.isPending}
              className="px-6 py-2.5 rounded-xl text-xs font-semibold bg-[#EA580C] text-white hover:bg-orange-700 disabled:opacity-50 transition-all shadow-sm flex items-center gap-2"
            >
              {completeMutation.isPending ? (
                <>
                  <Clock className="w-3.5 h-3.5 animate-spin" />
                  <span>Finalizing &amp; Updating Stock...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Complete Run &amp; Stock Separate Pouches</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
