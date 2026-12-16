import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { CustomSelect } from '@/components/CustomSelect';
import {
  QUALITY_GRADE_OPTIONS,
  formatDurationSummary,
  localInputToIsoString,
  normalizeBatchItems,
  toLocalDateTimeInput,
} from '@/lib/batchHelpers';
import { AlertCircle, Check, Clock, Pencil, X } from 'lucide-react';

interface EditBatchModalProps {
  batch: any | null;
  onClose: () => void;
  onSaved?: (updatedBatch: any) => void;
}

export function EditBatchModal({ batch, onClose, onSaved }: EditBatchModalProps) {
  const queryClient = useQueryClient();
  const [batchCode, setBatchCode] = useState('');
  const [machineId, setMachineId] = useState('DEHYDRATOR-01');
  const [startedAt, setStartedAt] = useState('');
  const [completedAt, setCompletedAt] = useState('');
  const [mfdDate, setMfdDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [overheads, setOverheads] = useState('0');
  const [processingNotes, setProcessingNotes] = useState('');
  const [itemQualityMap, setItemQualityMap] = useState<
    Record<number, { batchCode: string; grade: string; notes: string }>
  >({});
  const [errorMsg, setErrorMsg] = useState('');

  const batchItems = useMemo(() => normalizeBatchItems(batch), [batch]);

  useEffect(() => {
    if (!batch) return;
    setBatchCode(batch.batch_code || '');
    setMachineId(batch.dehydrator_machine_id || 'DEHYDRATOR-01');
    setStartedAt(toLocalDateTimeInput(batch.started_at || batch.created_at));
    setCompletedAt(batch.completed_at ? toLocalDateTimeInput(batch.completed_at) : '');
    setMfdDate(batch.mfd_date ? String(batch.mfd_date).slice(0, 10) : '');
    setExpiryDate(batch.expiry_date ? String(batch.expiry_date).slice(0, 10) : '');
    setOverheads(String(batch.other_overheads_cost ?? '0'));
    setProcessingNotes(batch.processing_notes || '');
    setErrorMsg('');

    const qMap: Record<number, { batchCode: string; grade: string; notes: string }> = {};
    normalizeBatchItems(batch).forEach((item) => {
      qMap[item.id] = {
        batchCode: item.batch_code || '',
        grade: item.quality_grade || '',
        notes: item.quality_notes || '',
      };
    });
    setItemQualityMap(qMap);
  }, [batch]);

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: any }) => {
      const res = await axios.put(`/api/admin/batches/${id}`, payload);
      return res.data;
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['admin-batches'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-metrics'] });
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      onSaved?.(data?.batch);
      onClose();
    },
    onError: (err: any) => {
      setErrorMsg(err.response?.data?.message || 'Failed to save batch details.');
    },
  });

  if (!batch) return null;

  const liveDurationPreview =
    startedAt && completedAt ? formatDurationSummary(null, startedAt, completedAt) : '—';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!batchCode.trim()) {
      setErrorMsg('Batch Number is required.');
      return;
    }

    if (startedAt && completedAt && new Date(completedAt) < new Date(startedAt)) {
      setErrorMsg('Completed date & time cannot be earlier than started date & time.');
      return;
    }

    const itemsPayload = batchItems
      .filter((it) => it.id > 0)
      .map((it) => ({
        id: it.id,
        batch_code: itemQualityMap[it.id]?.batchCode?.trim() || null,
        quality_grade: itemQualityMap[it.id]?.grade || null,
        quality_notes: itemQualityMap[it.id]?.notes || null,
      }));

    updateMutation.mutate({
      id: batch.id,
      payload: {
        batch_code: batchCode.trim(),
        dehydrator_machine_id: machineId.trim() || 'DEHYDRATOR-01',
        started_at: localInputToIsoString(startedAt),
        completed_at: localInputToIsoString(completedAt),
        mfd_date: mfdDate || null,
        expiry_date: expiryDate || null,
        other_overheads_cost: parseFloat(overheads) || 0,
        processing_notes: processingNotes,
        items: itemsPayload,
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 md:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-[#F5EFE5] text-[#541B2B]">
              <Pencil className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-lg font-bold text-gray-900">Edit Batch Details</h3>
              <p className="text-xs text-gray-400">
                Update Batch Number, Started/Completed timestamps, Notes &amp; Product Quality (stock counts remain locked).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs text-red-700 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Core Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1">
                Batch Number <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={batchCode}
                onChange={(e) => setBatchCode(e.target.value.toUpperCase())}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-mono font-bold text-[#541B2B] focus:outline-none focus:border-black"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1">
                Dehydrator Unit
              </label>
              <input
                type="text"
                value={machineId}
                onChange={(e) => setMachineId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
              />
            </div>
          </div>

          {/* Started / Completed Date & Time */}
          <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#541B2B]" />
                Dehydration Run Date &amp; Time
              </span>
              {startedAt && completedAt && (
                <span className="text-[11px] font-mono font-bold text-[#541B2B] bg-white px-2.5 py-0.5 rounded-full border border-stone-200">
                  Duration: {liveDurationPreview}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-gray-600 block mb-1">
                  Date &amp; Time Started
                </label>
                <input
                  type="datetime-local"
                  value={startedAt}
                  onChange={(e) => setStartedAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-mono focus:outline-none focus:border-black"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-gray-600 block mb-1">
                  Date &amp; Time Completed
                </label>
                <input
                  type="datetime-local"
                  value={completedAt}
                  onChange={(e) => setCompletedAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-mono focus:outline-none focus:border-black"
                />
              </div>
            </div>
          </div>

          {/* MFD, Expiry & Overheads */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1">MFD Date</label>
              <input
                type="date"
                value={mfdDate}
                onChange={(e) => setMfdDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1">Expiry Date</label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1">
                Overheads Cost (₹)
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
          </div>

          {/* Quality of Each Product */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold uppercase tracking-wider text-[#541B2B] block">
              Stream Batch Codes &amp; Quality Inspection per Product
            </label>
            <div className="space-y-2.5">
              {batchItems.map((item, idx) => {
                const q = itemQualityMap[item.id] || { batchCode: item.batch_code || '', grade: '', notes: '' };
                return (
                  <div
                    key={item.id || idx}
                    className="p-3.5 rounded-2xl border border-gray-200 bg-gray-50/70 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-gray-900">
                        {item.product?.name || `Product #${item.product_id}`}
                      </span>
                      <span className="text-[11px] text-gray-500 font-mono">
                        From {item.raw_material?.name || 'Raw'} ({item.raw_input_weight_kg.toFixed(2)} kg)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        value={q.batchCode}
                        onChange={(e) =>
                          setItemQualityMap((prev) => ({
                            ...prev,
                            [item.id]: { ...q, batchCode: e.target.value.toUpperCase() },
                          }))
                        }
                        placeholder="Stream Batch Code"
                        className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-mono font-bold text-[#541B2B] focus:outline-none focus:border-black"
                      />
                      <CustomSelect
                        value={q.grade}
                        onChange={(e) =>
                          setItemQualityMap((prev) => ({
                            ...prev,
                            [item.id]: { ...q, grade: e.target.value },
                          }))
                        }
                        placeholder="Select Quality Grade"
                        className="w-full"
                      >
                        <option value="">-- Select Grade --</option>
                        {QUALITY_GRADE_OPTIONS.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </CustomSelect>
                      <input
                        type="text"
                        value={q.notes}
                        onChange={(e) =>
                          setItemQualityMap((prev) => ({
                            ...prev,
                            [item.id]: { ...q, notes: e.target.value },
                          }))
                        }
                        placeholder="Moisture %, color, texture, QA notes..."
                        className="sm:col-span-2 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs focus:outline-none focus:border-black"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Batch Processing Notes */}
          <div>
            <label className="text-xs font-semibold text-gray-700 block mb-1">
              Batch Notes &amp; Drying Parameters
            </label>
            <textarea
              value={processingNotes}
              onChange={(e) => setProcessingNotes(e.target.value)}
              rows={3}
              placeholder="Temperature settings, tray positions, operator observations..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black resize-none"
            />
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
              disabled={updateMutation.isPending}
              className="px-6 py-2.5 rounded-xl text-xs font-semibold bg-[#541B2B] text-white hover:bg-[#3f1320] disabled:opacity-50 transition-all shadow-sm flex items-center gap-2"
            >
              {updateMutation.isPending ? (
                <>
                  <Clock className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Save Batch Changes</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
