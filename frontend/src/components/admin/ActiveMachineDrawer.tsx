import { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import axios from '@/lib/axios';
import { CompleteBatchModal } from './CompleteBatchModal';
import { normalizeBatchItems } from '@/lib/batchHelpers';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Cpu,
  Square,
  Layers,
  Plus,
} from 'lucide-react';

export default function ActiveMachineDrawer() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [completeBatchModal, setCompleteBatchModal] = useState<any | null>(null);

  const [currentTime, setCurrentTime] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleOpen = () => setIsOpen(true);
    window.addEventListener('open-machine-drawer', handleOpen);
    return () => window.removeEventListener('open-machine-drawer', handleOpen);
  }, []);

  const { data: batchesData } = useQuery({
    queryKey: ['admin-batches'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/batches?per_page=100');
      return res.data;
    },
  });

  const { data: productsData } = useQuery({
    queryKey: ['admin-products'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/products?per_page=100');
      return res.data;
    },
  });

  const batches = useMemo(() => batchesData?.batches?.data || [], [batchesData]);
  const productsList = useMemo(
    () => productsData?.data || productsData?.products?.data || productsData?.products || [],
    [productsData]
  );

  const activeBatch = useMemo(() => batches.find((b: any) => b.status === 'in_progress'), [batches]);
  const activeItems = useMemo(() => normalizeBatchItems(activeBatch), [activeBatch]);

  const activeBatchTimer = useMemo(() => {
    if (!activeBatch || activeBatch.status !== 'in_progress') return null;
    const start = activeBatch.started_at
      ? new Date(activeBatch.started_at).getTime()
      : new Date(activeBatch.created_at).getTime();
    const diffSecs = Math.max(0, Math.floor((currentTime - start) / 1000));
    const hours = Math.floor(diffSecs / 3600);
    const minutes = Math.floor((diffSecs % 3600) / 60);
    const seconds = diffSecs % 60;
    const formatted = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    return { hours, minutes, seconds, formatted };
  }, [activeBatch, currentTime]);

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

  return (
    <>
      {activeBatch && (
        <div className="fixed right-0 top-1/2 -translate-y-1/2 z-40 select-none animate-in slide-in-from-right-4 duration-300">
          <button
            onClick={() => setIsOpen(true)}
            className="group flex items-center gap-2 pl-3.5 pr-2 py-3 rounded-l-2xl shadow-2xl transition-all border-l-2 border-y cursor-pointer bg-neutral-950 text-white border-l-[#EA580C] border-y-neutral-800 hover:bg-neutral-900"
            title="Click arrow to pull open DEHYDRATOR-01 Machine Monitor"
          >
            <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1 text-[#EA580C] animate-pulse" />
            <div className="flex flex-col text-left">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span className="text-[11px] font-bold tracking-wider font-mono">DEHYDRATOR-01</span>
              </div>
              <span className="text-[10px] font-mono text-orange-400 font-bold flex items-center gap-1 mt-0.5">
                <Flame className="w-2.5 h-2.5 text-orange-500" />
                <span>{activeBatchTimer?.formatted}</span>
              </span>
            </div>
          </button>
        </div>
      )}

      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div onClick={() => setIsOpen(false)} className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity" />
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md sm:max-w-lg bg-white shadow-2xl border-l border-gray-200 flex flex-col justify-between animate-in slide-in-from-right duration-300">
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
                    <p className="text-xs text-neutral-400">Commercial Airflow Chamber</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-2 text-neutral-400 hover:text-white rounded-lg transition-colors flex items-center gap-1 text-xs font-semibold"
                >
                  <span>Close</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {activeBatch ? (
                  <div className="space-y-6">
                    <div className="p-5 rounded-3xl bg-neutral-950 text-white shadow-xl border border-neutral-800 space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                          <span>Drying Cycle in Progress</span>
                        </span>
                        <span className="text-[11px] font-mono text-neutral-400">{activeBatch.batch_code}</span>
                      </div>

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
                          {activeBatch.started_at
                            ? new Date(activeBatch.started_at).toLocaleString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true,
                              })
                            : new Date(activeBatch.created_at).toLocaleTimeString()}
                        </strong>
                      </div>
                    </div>

                    <div className="p-5 rounded-2xl border border-gray-200 bg-gray-50/70 space-y-3.5">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-900 flex items-center gap-1.5">
                          <Flame className="w-4 h-4 text-[#EA580C]" />
                          <span>Loaded Chamber Streams ({activeItems.length})</span>
                        </h4>
                        <span className="text-[11px] font-mono font-bold text-gray-700">
                          Total: {parseFloat(activeBatch.raw_input_weight_kg || '0').toFixed(2)} kg
                        </span>
                      </div>

                      <div className="space-y-2">
                        {activeItems.map((it, idx) => (
                          <div
                            key={it.id || idx}
                            className="p-3 rounded-xl bg-white border border-gray-200/80 flex items-center justify-between text-xs"
                          >
                            <div>
                              <span className="font-bold text-gray-900 block">
                                {it.product?.name || 'Product'}
                              </span>
                              <span className="text-[11px] text-gray-500">
                                From {it.raw_material?.name || 'Raw Material'}
                              </span>
                              {it.batch_code && (
                                <span className="block text-[10px] font-mono font-bold text-[#541B2B] mt-0.5">
                                  {it.batch_code}
                                </span>
                              )}
                            </div>
                            <span className="font-mono font-bold text-gray-900">
                              {it.raw_input_weight_kg.toFixed(2)} kg
                            </span>
                          </div>
                        ))}
                      </div>

                      {activeBatch.processing_notes && (
                        <div className="p-3 bg-white rounded-xl border border-gray-200 text-[11px] text-gray-600">
                          <strong className="text-gray-900 block mb-0.5">Operator Notes:</strong>
                          {activeBatch.processing_notes}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2 pt-2">
                      <button
                        onClick={() => setCompleteBatchModal(activeBatch)}
                        className="w-full py-3.5 px-4 rounded-2xl bg-[#EA580C] text-white font-bold text-sm hover:bg-orange-700 transition-all shadow-md flex items-center justify-center gap-2"
                      >
                        <Square className="w-4 h-4 fill-current" />
                        <span>Stop Drying &amp; Pack Separate Pouches</span>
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

              <div className="p-4 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between text-xs text-gray-400">
                <span>Dehydration &amp; Telemetry Unit</span>
                <span className="font-mono">Chamber ID: D1-NASHIK</span>
              </div>
            </div>
          </div>
        </div>
      )}

      <CompleteBatchModal
        batch={completeBatchModal}
        productsList={productsList}
        onClose={() => setCompleteBatchModal(null)}
        onSuccess={() => setIsOpen(false)}
      />
    </>
  );
}
