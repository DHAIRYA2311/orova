import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { 
  Package, 
  Flame, 
  Archive, 
  TrendingUp, 
  HelpCircle, 
  CheckCircle2, 
  Clock, 
  ArrowUpRight,
  RefreshCw,
  Plus,
  Scale
} from 'lucide-react';

export const Route = createFileRoute('/admin/dashboard')({
  component: AdminDashboardPage,
});

function AdminDashboardPage() {
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['admin-dashboard-metrics'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/dashboard');
      return res.data;
    },
    refetchInterval: 30000,
  });

  const summary = data?.summary;
  const inventory = summary?.inventory;
  const production = summary?.production_engine;
  const alerts = summary?.alerts;

  return (
    <div className="space-y-6">

      {/* 1. Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Operations Overview</h2>
          <p className="text-xs text-gray-400 mt-0.5">Real-time status of dehydration batches, raw inventory & ready-to-sell pouches</p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <Link
            to="/admin/inventory/batches"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800 transition-all shadow-sm"
          >
            <Flame className="w-4 h-4 text-orange-400" />
            <span>Start Dehydration</span>
          </Link>
        </div>
      </div>

      {/* 2. Top Statistics Row */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-gray-100">
        {/* Stat 1 */}
        <div className="px-4 py-2 first:pl-0">
          <div className="flex items-center gap-1.5 text-xs text-gray-400 font-medium">
            <span>Finished Shelf Value</span>
            <HelpCircle className="w-3.5 h-3.5" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2">
            ₹{Number(inventory?.finished_shelf_value || 0).toLocaleString('en-IN')}
          </div>
          <div className="flex items-center gap-1 mt-1 text-[11px] text-gray-400">
            <span className="text-emerald-600 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded">
              {inventory?.finished_pouches_count || 0} Pouches
            </span>
            <span>ready to sell</span>
          </div>
        </div>

        {/* Stat 2 */}
        <div className="px-4 py-2">
          <div className="flex items-center gap-1.5 text-xs text-gray-400 font-medium">
            <span>Raw Material Stock</span>
            <HelpCircle className="w-3.5 h-3.5" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2">
            {inventory?.raw_stock_kg || 0} kg
          </div>
          <div className="flex items-center gap-1 mt-1 text-[11px] text-gray-400">
            <span className="text-emerald-600 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded">
              ₹{Number(inventory?.raw_valuation || 0).toLocaleString('en-IN')}
            </span>
            <span>asset value</span>
          </div>
        </div>

        {/* Stat 3 */}
        <div className="px-4 py-2">
          <div className="flex items-center gap-1.5 text-xs text-gray-400 font-medium">
            <span>Machine Shrinkage</span>
            <HelpCircle className="w-3.5 h-3.5" />
          </div>
          <div className="text-2xl font-bold text-orange-600 mt-2">
            {production?.average_shrinkage_percentage || 0}%
          </div>
          <div className="flex items-center gap-1 mt-1 text-[11px] text-gray-400">
            <span className="text-orange-600 font-semibold bg-orange-50 px-1.5 py-0.5 rounded">
              Yield: {production?.average_yield_percentage || 0}%
            </span>
            <span>(100kg → ~8kg)</span>
          </div>
        </div>

        {/* Stat 4 */}
        <div className="px-4 py-2 last:pr-0">
          <div className="flex items-center gap-1.5 text-xs text-gray-400 font-medium">
            <span>Completed Batches</span>
            <HelpCircle className="w-3.5 h-3.5" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2">
            {production?.completed_batches || 0}
          </div>
          <div className="flex items-center gap-1 mt-1 text-[11px] text-gray-400">
            <span className="text-emerald-600 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded">
              {production?.total_raw_processed_kg || 0} kg
            </span>
            <span>raw processed</span>
          </div>
        </div>
      </div>

      {/* 3. Main Split View: Recent Batches & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Recent Batches Table (2 Cols) */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200/80 p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-bold text-gray-900 text-base">Recent Dehydration Batches</h3>
              <p className="text-xs text-gray-400">Fresh vegetable input weight → Dehydrated yield → Pouch packaging matrix</p>
            </div>
            <Link to="/admin/inventory/batches" className="text-xs font-semibold text-[#EA580C] hover:underline flex items-center gap-1">
              <span>View All</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400 font-semibold text-[11px]">
                  <th className="pb-3">Batch</th>
                  <th className="pb-3">Product</th>
                  <th className="pb-3">Raw Input</th>
                  <th className="pb-3">Dried Yield</th>
                  <th className="pb-3">Shrinkage</th>
                  <th className="pb-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-700">
                {summary?.recent_batches?.map((b: any) => (
                  <tr key={b.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="py-3.5 font-mono font-bold text-gray-900">{b.batch_code}</td>
                    <td className="py-3.5 font-semibold text-gray-900">{b.product?.name}</td>
                    <td className="py-3.5 text-gray-600">{b.raw_input_weight_kg} kg</td>
                    <td className="py-3.5 font-semibold text-emerald-600">{b.dehydrated_yield_kg} kg</td>
                    <td className="py-3.5 font-bold text-orange-600">{b.shrinkage_percentage}%</td>
                    <td className="py-3.5 text-right">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-medium ${
                        b.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                      }`}>
                        {b.status === 'completed' && <CheckCircle2 className="w-3 h-3" />}
                        {b.status === 'in_progress' && <Clock className="w-3 h-3 animate-spin" />}
                        {b.status.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Operations Shortcuts */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-2xs">
            <h3 className="font-bold text-gray-900 text-base mb-4">Operations Shortcuts</h3>
            <div className="space-y-3">
              <Link
                to="/admin/inventory/batches"
                className="flex items-center justify-between p-3.5 rounded-xl border border-gray-100 hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-orange-50 text-[#EA580C] flex items-center justify-center font-bold">
                    <Flame className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-gray-900">Dehydration Batch Run</p>
                    <p className="text-[11px] text-gray-400">Put raw kg in → Pack dried pouches</p>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-gray-400" />
              </Link>

              <Link
                to="/admin/inventory/raw-materials"
                className="flex items-center justify-between p-3.5 rounded-xl border border-gray-100 hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                    <Archive className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-gray-900">Raw Material Inward</p>
                    <p className="text-[11px] text-gray-400">Log procurement quantity & rates</p>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-gray-400" />
              </Link>

              <Link
                to="/admin/products"
                className="flex items-center justify-between p-3.5 rounded-xl border border-gray-100 hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                    <Package className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-gray-900">Product Catalog</p>
                    <p className="text-[11px] text-gray-400">Manage 50g, 100g, 200g pouch sizes</p>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-gray-400" />
              </Link>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-2xs">
            <h3 className="font-bold text-gray-900 text-sm mb-2">Inventory Health Status</h3>
            <p className="text-xs text-gray-500 leading-relaxed">
              {alerts?.low_stock_raw_count === 0 && alerts?.low_stock_variant_count === 0
                ? "All raw materials and retail pouch variants are well above their reorder thresholds."
                : `${alerts?.low_stock_raw_count} raw materials and ${alerts?.low_stock_variant_count} pouch variants need reordering.`}
            </p>
          </div>
        </div>
      </div>

    </div>
  );
}
