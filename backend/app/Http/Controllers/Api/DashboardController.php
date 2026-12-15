<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\ProductionBatch;
use App\Models\RawMaterial;
use App\Models\RawMaterialPurchase;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    /**
     * Comprehensive Executive & Operational Dashboard KPI Summary
     */
    public function metrics(Request $request): JsonResponse
    {
        $payload = Cache::store('file')->remember('orova_admin_dashboard_metrics', 30, function () {
            // 1. Raw Materials Inventory Valuation
            $rawMaterials = RawMaterial::all();
            $rawStockValuation = $rawMaterials->sum(fn ($m) => (float) $m->current_stock_kg * (float) $m->average_cost_per_kg);
            $totalRawStockKg = $rawMaterials->sum(fn ($m) => (float) $m->current_stock_kg);
            $lowStockRawMaterials = $rawMaterials->filter(fn ($m) => $m->isLowStock())->values();

            // 2. Finished Goods Inventory Valuation
            $variants = ProductVariant::with('product:id,name,status')->get();
            $finishedShelfValuation = $variants->sum(fn ($v) => (float) $v->stock_quantity * (float) $v->selling_price);
            $finishedCostValuation = $variants->sum(fn ($v) => (float) $v->stock_quantity * (float) $v->cost_price);
            $totalFinishedPouches = $variants->sum('stock_quantity');
            $lowStockVariants = $variants->filter(fn ($v) => $v->isLowStock())->values();

            // 3. Dehydration & Production KPIs
            $completedBatches = ProductionBatch::where('status', 'completed')->get();
            $totalBatches = ProductionBatch::count();
            $inProgressBatches = ProductionBatch::where('status', 'in_progress')->count();

            $totalRawProcessedKg = $completedBatches->sum('raw_input_weight_kg');
            $totalYieldKg = $completedBatches->sum('dehydrated_yield_kg');
            $avgShrinkage = $completedBatches->count() > 0 ? round($completedBatches->avg('shrinkage_percentage'), 2) : 0;
            $avgYield = $completedBatches->count() > 0 ? round($completedBatches->avg('yield_percentage'), 2) : 0;

            // 4. Recent Production & Purchases Feeds
            $recentBatches = ProductionBatch::with(['product:id,name', 'rawMaterial:id,name', 'items.product:id,name', 'items.rawMaterial:id,name', 'packagingItems.productVariant'])
                ->latest()
                ->take(5)
                ->get();

            $recentPurchases = RawMaterialPurchase::with(['rawMaterial:id,name', 'supplier:id,name'])
                ->latest('purchase_date')
                ->take(5)
                ->get();

            return [
                'success' => true,
                'summary' => [
                    // Revenue & Orders (Will connect to Orders module in Phase 5)
                    'revenue' => [
                        'daily_revenue' => 0.00,
                        'monthly_revenue' => 0.00,
                        'total_revenue' => 0.00,
                        'open_orders_count' => 0,
                    ],

                    // Tier 1 Raw Valuation vs Tier 2 Finished Retail Value
                    'inventory' => [
                        'raw_stock_kg' => round($totalRawStockKg, 2),
                        'raw_valuation' => round($rawStockValuation, 2),
                        'finished_pouches_count' => $totalFinishedPouches,
                        'finished_shelf_value' => round($finishedShelfValuation, 2),
                        'finished_cost_value' => round($finishedCostValuation, 2),
                        'potential_gross_profit' => round($finishedShelfValuation - $finishedCostValuation, 2),
                    ],

                    // Dehydration Machine Efficiency
                    'production_engine' => [
                        'total_batches' => $totalBatches,
                        'in_progress_batches' => $inProgressBatches,
                        'completed_batches' => $completedBatches->count(),
                        'total_raw_processed_kg' => round($totalRawProcessedKg, 2),
                        'total_dehydrated_yield_kg' => round($totalYieldKg, 2),
                        'average_shrinkage_percentage' => $avgShrinkage,
                        'average_yield_percentage' => $avgYield,
                    ],

                    // Stock Alerts
                    'alerts' => [
                        'low_stock_raw_count' => $lowStockRawMaterials->count(),
                        'low_stock_raw_items' => $lowStockRawMaterials->map(fn ($m) => [
                            'id' => $m->id,
                            'name' => $m->name,
                            'current_stock_kg' => (float) $m->current_stock_kg,
                            'reorder_threshold_kg' => (float) $m->reorder_threshold_kg,
                        ]),
                        'low_stock_variant_count' => $lowStockVariants->count(),
                        'low_stock_variant_items' => $lowStockVariants->map(fn ($v) => [
                            'id' => $v->id,
                            'sku' => $v->sku,
                            'title' => $v->title,
                            'product_name' => $v->product->name ?? 'Unknown',
                            'stock_quantity' => $v->stock_quantity,
                            'low_stock_threshold' => $v->low_stock_threshold,
                        ]),
                    ],

                    // Feeds
                    'recent_batches' => $recentBatches,
                    'recent_purchases' => $recentPurchases,
                ],
            ];
        });

        return response()->json($payload);
    }
}
