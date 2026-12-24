<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\ProductionBatch;
use App\Models\RawMaterial;
use App\Models\RawMaterialPurchase;
use App\Models\Setting;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminReportController extends Controller
{
    /**
     * Resolve date range from request filter.
     */
    private function resolveDateRange(Request $request): array
    {
        $period = $request->get('period', 'all_time');
        $now = Carbon::now();

        switch ($period) {
            case 'today':
                return [$now->copy()->startOfDay(), $now->copy()->endOfDay()];
            case 'this_week':
                return [$now->copy()->startOfWeek(), $now->copy()->endOfWeek()];
            case 'this_month':
                return [$now->copy()->startOfMonth(), $now->copy()->endOfMonth()];
            case 'last_30_days':
                return [$now->copy()->subDays(30)->startOfDay(), $now->copy()->endOfDay()];
            case 'this_quarter':
                return [$now->copy()->firstOfQuarter()->startOfDay(), $now->copy()->lastOfQuarter()->endOfDay()];
            case 'this_year':
                return [$now->copy()->startOfYear(), $now->copy()->endOfYear()];
            case 'custom':
                $start = $request->start_date ? Carbon::parse($request->start_date)->startOfDay() : $now->copy()->subDays(30)->startOfDay();
                $end = $request->end_date ? Carbon::parse($request->end_date)->endOfDay() : $now->copy()->endOfDay();
                return [$start, $end];
            case 'all_time':
            default:
                return [Carbon::parse('2020-01-01')->startOfDay(), $now->copy()->endOfDay()];
        }
    }

    /**
     * Executive Financial & Operational Summary
     */
    public function summary(Request $request): JsonResponse
    {
        [$startDate, $endDate] = $this->resolveDateRange($request);

        // Orders Query in Period
        $ordersQuery = Order::whereBetween('created_at', [$startDate, $endDate]);
        $allOrders = $ordersQuery->get();
        $validOrders = $allOrders->whereNotIn('status', ['cancelled']);

        $totalOrdersCount = $allOrders->count();
        $validOrdersCount = $validOrders->count();

        $grossSales = $validOrders->sum('items_subtotal');
        $totalDiscounts = $validOrders->sum('discount_amount');
        $totalShipping = $validOrders->sum('shipping_charge');
        $totalTax = $validOrders->sum('tax_amount');
        $netRevenue = $validOrders->sum('total_amount');
        $marketplaceFees = $validOrders->sum('marketplace_fee');

        $aov = $validOrdersCount > 0 ? round($netRevenue / $validOrdersCount, 2) : 0.00;

        // Estimated COGS from order items
        $orderIds = $validOrders->pluck('id')->toArray();
        $orderItems = OrderItem::with('variant:id,cost_price,selling_price')
            ->whereIn('order_id', $orderIds)
            ->get();

        $estimatedCogs = $orderItems->sum(function ($item) {
            $cost = $item->variant ? (float) $item->variant->cost_price : ((float) $item->unit_price * 0.45);
            return $cost * $item->quantity;
        });

        $realizedGrossProfit = max(0, $grossSales - $totalDiscounts - $estimatedCogs - $marketplaceFees);
        $overallMarginPct = ($grossSales - $totalDiscounts) > 0 
            ? round(($realizedGrossProfit / ($grossSales - $totalDiscounts)) * 100, 2) 
            : 0.00;

        // Inventory Valuations
        $rawMaterials = RawMaterial::all();
        $rawValuation = $rawMaterials->sum(fn ($m) => (float) $m->current_stock_kg * (float) $m->average_cost_per_kg);
        $totalRawStockKg = $rawMaterials->sum(fn ($m) => (float) $m->current_stock_kg);

        $variants = ProductVariant::all();
        $shelfRetailValuation = $variants->sum(fn ($v) => (float) $v->stock_quantity * (float) $v->selling_price);
        $shelfCostValuation = $variants->sum(fn ($v) => (float) $v->stock_quantity * (float) $v->cost_price);
        $potentialPouchProfit = $shelfRetailValuation - $shelfCostValuation;

        // Dehydration Production in Period
        $batches = ProductionBatch::whereBetween('created_at', [$startDate, $endDate])
            ->where('status', 'completed')
            ->get();

        $totalRawProcessedKg = $batches->sum('raw_input_weight_kg');
        $totalDriedYieldKg = $batches->sum('dehydrated_yield_kg');
        $avgShrinkage = $batches->count() > 0 ? round($batches->avg('shrinkage_percentage'), 2) : 92.00;
        $avgYield = $batches->count() > 0 ? round($batches->avg('yield_percentage'), 2) : 8.00;

        return response()->json([
            'success' => true,
            'period' => $request->get('period', 'all_time'),
            'start_date' => $startDate->toDateString(),
            'end_date' => $endDate->toDateString(),
            'financials' => [
                'gross_sales' => round($grossSales, 2),
                'total_discounts' => round($totalDiscounts, 2),
                'total_shipping' => round($totalShipping, 2),
                'total_tax' => round($totalTax, 2),
                'net_revenue' => round($netRevenue, 2),
                'marketplace_fees' => round($marketplaceFees, 2),
                'estimated_cogs' => round($estimatedCogs, 2),
                'gross_profit' => round($realizedGrossProfit, 2),
                'margin_percentage' => $overallMarginPct,
                'average_order_value' => $aov,
                'total_orders' => $totalOrdersCount,
                'valid_orders' => $validOrdersCount,
            ],
            'inventory' => [
                'raw_stock_kg' => round($totalRawStockKg, 2),
                'raw_valuation' => round($rawValuation, 2),
                'shelf_cost_valuation' => round($shelfCostValuation, 2),
                'shelf_retail_valuation' => round($shelfRetailValuation, 2),
                'potential_pouch_profit' => round($potentialPouchProfit, 2),
                'total_inventory_assets' => round($rawValuation + $shelfCostValuation, 2),
            ],
            'production' => [
                'completed_batches' => $batches->count(),
                'raw_processed_kg' => round($totalRawProcessedKg, 2),
                'dried_yield_kg' => round($totalDriedYieldKg, 2),
                'avg_shrinkage_pct' => $avgShrinkage,
                'avg_yield_pct' => $avgYield,
            ],
        ]);
    }

    /**
     * Profit Margins Matrix by Product & Pouch Variant
     */
    public function profitMargins(Request $request): JsonResponse
    {
        [$startDate, $endDate] = $this->resolveDateRange($request);

        $orderIds = Order::whereBetween('created_at', [$startDate, $endDate])
            ->whereNotIn('status', ['cancelled'])
            ->pluck('id')
            ->toArray();

        // Get sales counts by variant
        $salesAgg = OrderItem::whereIn('order_id', $orderIds)
            ->select('product_variant_id', DB::raw('SUM(quantity) as total_units'), DB::raw('SUM(total_price) as total_sales'))
            ->groupBy('product_variant_id')
            ->get()
            ->keyBy('product_variant_id');

        $variants = ProductVariant::with(['product:id,name,primary_image,product_form,category_id', 'product.category:id,name'])
            ->get();

        $rows = $variants->map(function ($v) use ($salesAgg) {
            $mrp = floatval($v->mrp);
            $sellingPrice = floatval($v->selling_price);
            $costPrice = floatval($v->cost_price);

            $profitPerPouch = max(0, $sellingPrice - $costPrice);
            $marginPct = $sellingPrice > 0 ? round(($profitPerPouch / $sellingPrice) * 100, 2) : 0.00;
            $markupPct = $costPrice > 0 ? round(($profitPerPouch / $costPrice) * 100, 2) : 0.00;

            $salesInfo = $salesAgg->get($v->id);
            $unitsSold = $salesInfo ? (int) $salesInfo->total_units : 0;
            $revenueGenerated = $salesInfo ? (float) $salesInfo->total_sales : 0.00;
            $realizedProfit = $unitsSold * $profitPerPouch;

            return [
                'id' => $v->id,
                'sku' => $v->sku,
                'product_id' => $v->product_id,
                'product_name' => $v->product ? $v->product->name : 'Unknown',
                'category_name' => $v->product?->category?->name ?? 'Pantry',
                'variant_name' => $v->name,
                'weight_grams' => $v->weight_grams,
                'mrp' => $mrp,
                'selling_price' => $sellingPrice,
                'cost_price' => $costPrice,
                'profit_per_pouch' => round($profitPerPouch, 2),
                'margin_percentage' => $marginPct,
                'markup_percentage' => $markupPct,
                'stock_quantity' => $v->stock_quantity,
                'stock_cost_value' => round($v->stock_quantity * $costPrice, 2),
                'stock_retail_value' => round($v->stock_quantity * $sellingPrice, 2),
                'units_sold' => $unitsSold,
                'revenue_generated' => round($revenueGenerated, 2),
                'realized_profit' => round($realizedProfit, 2),
            ];
        });

        // Sorting
        $sort = $request->get('sort', 'margin_desc');
        if ($sort === 'margin_asc') {
            $rows = $rows->sortBy('margin_percentage')->values();
        } elseif ($sort === 'profit_desc') {
            $rows = $rows->sortByDesc('profit_per_pouch')->values();
        } elseif ($sort === 'revenue_desc') {
            $rows = $rows->sortByDesc('revenue_generated')->values();
        } elseif ($sort === 'units_desc') {
            $rows = $rows->sortByDesc('units_sold')->values();
        } else {
            $rows = $rows->sortByDesc('margin_percentage')->values();
        }

        // Summary Aggregates
        $avgMargin = $rows->count() > 0 ? round($rows->avg('margin_percentage'), 2) : 0.00;
        $totalShelfValue = $rows->sum('stock_retail_value');
        $totalStockCost = $rows->sum('stock_cost_value');
        $totalUnitsSold = $rows->sum('units_sold');
        $totalRealizedProfit = $rows->sum('realized_profit');

        return response()->json([
            'success' => true,
            'summary' => [
                'average_margin_pct' => $avgMargin,
                'total_shelf_retail_value' => round($totalShelfValue, 2),
                'total_shelf_cost_value' => round($totalStockCost, 2),
                'total_unrealized_profit' => round($totalShelfValue - $totalStockCost, 2),
                'total_units_sold' => $totalUnitsSold,
                'total_realized_profit' => round($totalRealizedProfit, 2),
            ],
            'data' => $rows,
        ]);
    }

    /**
     * Dehydration Yield, Shrinkage & Moisture Loss Engine
     */
    public function dehydrationYield(Request $request): JsonResponse
    {
        [$startDate, $endDate] = $this->resolveDateRange($request);

        $batches = ProductionBatch::with(['rawMaterial', 'product:id,name', 'items.rawMaterial', 'items.product:id,name'])
            ->whereBetween('created_at', [$startDate, $endDate])
            ->where('status', 'completed')
            ->get();

        // Flatten per-stream items (supports multi-material batches) with legacy single-item fallback
        $batchLines = $batches->flatMap(function ($batch) {
            if ($batch->items && $batch->items->isNotEmpty()) {
                return $batch->items->map(fn ($item) => (object) [
                    'production_batch_id' => $batch->id,
                    'raw_material_id' => $item->raw_material_id,
                    'rawMaterial' => $item->rawMaterial,
                    'raw_input_weight_kg' => $item->raw_input_weight_kg,
                    'dehydrated_yield_kg' => $item->dehydrated_yield_kg,
                    'raw_material_cost' => $item->raw_material_cost,
                    'other_overheads_cost' => $item->allocated_overheads_cost,
                ]);
            }
            return collect([(object) [
                'production_batch_id' => $batch->id,
                'raw_material_id' => $batch->raw_material_id,
                'rawMaterial' => $batch->rawMaterial,
                'raw_input_weight_kg' => $batch->raw_input_weight_kg,
                'dehydrated_yield_kg' => $batch->dehydrated_yield_kg,
                'raw_material_cost' => $batch->raw_material_cost,
                'other_overheads_cost' => $batch->other_overheads_cost,
            ]]);
        });

        // Group batch lines by Raw Material
        $grouped = $batchLines->groupBy('raw_material_id');

        $analytics = $grouped->map(function ($commodityBatches, $rawMaterialId) {
            $rawMat = $commodityBatches->first()->rawMaterial;
            $rawName = $rawMat ? $rawMat->name : "Commodity #{$rawMaterialId}";

            $batchesCount = $commodityBatches->pluck('production_batch_id')->unique()->count();
            $totalRawKg = $commodityBatches->sum('raw_input_weight_kg');
            $totalDriedKg = $commodityBatches->sum('dehydrated_yield_kg');

            $yieldPct = $totalRawKg > 0 ? round(($totalDriedKg / $totalRawKg) * 100, 2) : 0.00;
            $shrinkagePct = round(100 - $yieldPct, 2);

            $totalRawCost = $commodityBatches->sum('raw_material_cost');
            $totalOverheads = $commodityBatches->sum('other_overheads_cost');
            $totalProductionCost = $totalRawCost + $totalOverheads;

            $avgRawRatePerKg = $totalRawKg > 0 ? round($totalRawCost / $totalRawKg, 2) : 0.00;
            $avgDriedCostPerKg = $totalDriedKg > 0 ? round($totalProductionCost / $totalDriedKg, 2) : 0.00;

            // Ratio: e.g. 100 kg raw ÷ 8 kg dried = 12.5 kg raw per 1 kg dried
            $ratio = $totalDriedKg > 0 ? round($totalRawKg / $totalDriedKg, 1) : 0.0;

            return [
                'raw_material_id' => $rawMaterialId,
                'commodity_name' => $rawName,
                'batches_count' => $batchesCount,
                'total_raw_kg' => round($totalRawKg, 2),
                'total_dried_kg' => round($totalDriedKg, 2),
                'yield_percentage' => $yieldPct,
                'shrinkage_percentage' => $shrinkagePct,
                'concentration_ratio' => "{$ratio}:1",
                'avg_raw_rate_per_kg' => $avgRawRatePerKg,
                'avg_dried_cost_per_kg' => $avgDriedCostPerKg,
                'total_raw_expenditure' => round($totalRawCost, 2),
                'total_overheads' => round($totalOverheads, 2),
                'total_production_cost' => round($totalProductionCost, 2),
            ];
        })->values();

        // If no batches in custom range, fallback with commodity master data
        if ($analytics->isEmpty()) {
            $rawMaterials = RawMaterial::all();
            $analytics = $rawMaterials->map(function ($rm) {
                return [
                    'raw_material_id' => $rm->id,
                    'commodity_name' => $rm->name,
                    'batches_count' => 0,
                    'total_raw_kg' => 0.00,
                    'total_dried_kg' => 0.00,
                    'yield_percentage' => 8.5,
                    'shrinkage_percentage' => 91.5,
                    'concentration_ratio' => '11.8:1',
                    'avg_raw_rate_per_kg' => floatval($rm->average_cost_per_kg),
                    'avg_dried_cost_per_kg' => round(floatval($rm->average_cost_per_kg) * 11.8 + 45, 2),
                    'total_raw_expenditure' => 0.00,
                    'total_overheads' => 0.00,
                    'total_production_cost' => 0.00,
                ];
            });
        }

        // Fleet Totals
        $fleetRawKg = $batches->sum('raw_input_weight_kg');
        $fleetDriedKg = $batches->sum('dehydrated_yield_kg');
        $fleetYieldPct = $fleetRawKg > 0 ? round(($fleetDriedKg / $fleetRawKg) * 100, 2) : 8.2;
        $fleetShrinkagePct = round(100 - $fleetYieldPct, 2);

        return response()->json([
            'success' => true,
            'fleet_summary' => [
                'total_batches' => $batches->count(),
                'fleet_raw_kg' => round($fleetRawKg, 2),
                'fleet_dried_kg' => round($fleetDriedKg, 2),
                'fleet_yield_pct' => $fleetYieldPct,
                'fleet_shrinkage_pct' => $fleetShrinkagePct,
                'fleet_raw_expense' => round($batches->sum('raw_material_cost'), 2),
                'fleet_total_production_cost' => round($batches->sum('raw_material_cost') + $batches->sum('other_overheads_cost'), 2),
            ],
            'commodities' => $analytics,
        ]);
    }

    /**
     * GST 5% Tax Liability Report (HSN 07129090)
     */
    public function taxReport(Request $request): JsonResponse
    {
        [$startDate, $endDate] = $this->resolveDateRange($request);

        $orders = Order::whereBetween('created_at', [$startDate, $endDate])
            ->whereNotIn('status', ['cancelled'])
            ->orderBy('created_at', 'desc')
            ->get();

        $rows = $orders->map(function ($order) {
            $subtotal = floatval($order->items_subtotal);
            $discount = floatval($order->discount_amount);
            $taxableBase = max(0, $subtotal - $discount);

            // 5% GST for Dehydrated Vegetables/Food (HSN 07129090)
            $gstRate = 5.00;
            $gstAmount = floatval($order->tax_amount) > 0 ? floatval($order->tax_amount) : round(($taxableBase * 0.05), 2);

            // Seller home state is intra-state (CGST 2.5% + SGST 2.5%), others are inter-state (IGST 5.0%)
            $sellerState = strtolower(trim((string) Setting::get('state', 'Maharashtra')));
            $orderState = strtolower(trim((string) ($order->shipping_state ?: $sellerState)));
            $isIntraState = $orderState === $sellerState;
            $cgst = $isIntraState ? round($gstAmount / 2, 2) : 0.00;
            $sgst = $isIntraState ? round($gstAmount / 2, 2) : 0.00;
            $igst = !$isIntraState ? $gstAmount : 0.00;

            return [
                'id' => $order->id,
                'order_number' => $order->order_number,
                'date' => $order->created_at->format('Y-m-d'),
                'customer_name' => $order->customer_name,
                'state' => $order->shipping_state ?: 'Gujarat',
                'hsn_code' => '07129090',
                'taxable_base' => round($taxableBase, 2),
                'tax_rate' => $gstRate,
                'cgst' => $cgst,
                'sgst' => $sgst,
                'igst' => $igst,
                'total_tax' => $gstAmount,
                'invoice_total' => floatval($order->total_amount),
            ];
        });

        $totalTaxable = $rows->sum('taxable_base');
        $totalCgst = $rows->sum('cgst');
        $totalSgst = $rows->sum('sgst');
        $totalIgst = $rows->sum('igst');
        $totalTax = $rows->sum('total_tax');

        return response()->json([
            'success' => true,
            'summary' => [
                'invoice_count' => $rows->count(),
                'total_taxable_value' => round($totalTaxable, 2),
                'total_cgst' => round($totalCgst, 2),
                'total_sgst' => round($totalSgst, 2),
                'total_igst' => round($totalIgst, 2),
                'total_gst_liability' => round($totalTax, 2),
                'hsn_classification' => '07129090 (Dried/Dehydrated vegetables & powders)',
            ],
            'invoices' => $rows,
        ]);
    }

    /**
     * Sales Trends (Daily aggregation for charts)
     */
    public function salesTrends(Request $request): JsonResponse
    {
        $days = intval($request->get('days', 14));
        $startDate = Carbon::now()->subDays($days)->startOfDay();

        $dailyOrders = Order::where('created_at', '>=', $startDate)
            ->whereNotIn('status', ['cancelled'])
            ->select(
                DB::raw('DATE(created_at) as order_date'),
                DB::raw('COUNT(*) as total_orders'),
                DB::raw('SUM(total_amount) as total_revenue'),
                DB::raw('SUM(discount_amount) as total_discounts')
            )
            ->groupBy(DB::raw('DATE(created_at)'))
            ->orderBy('order_date', 'asc')
            ->get();

        return response()->json([
            'success' => true,
            'days' => $days,
            'trends' => $dailyOrders,
        ]);
    }

    /**
     * Unified 8-Report Business Analytics Suite
     * Powers Sales, Order, Inventory, Profit & Loss, Product, Return, Shipping & GST views
     */
    public function suite(Request $request): JsonResponse
    {
        [$startDate, $endDate] = $this->resolveDateRange($request);

        $orders = Order::with(['items.variant.product.category'])
            ->whereBetween('created_at', [$startDate, $endDate])
            ->orderBy('created_at', 'desc')
            ->get();

        $validOrders = $orders->whereNotIn('status', ['cancelled', 'returned', 'refunded']);
        $cancelledOrReturned = $orders->filter(
            fn ($o) => in_array($o->status, ['cancelled', 'returned', 'refunded']) || $o->payment_status === 'refunded'
        );

        // 1. Sales Report (Daily aggregation & totals)
        $totalUnitsSold = $validOrders->sum(fn ($o) => $o->items->sum('quantity'));
        $salesByDay = $validOrders
            ->groupBy(fn ($o) => $o->created_at->format('Y-m-d'))
            ->map(function ($dayOrders, $date) {
                return [
                    'date' => $date,
                    'orders_count' => $dayOrders->count(),
                    'units_sold' => $dayOrders->sum(fn ($o) => $o->items->sum('quantity')),
                    'gross_sales' => round($dayOrders->sum('items_subtotal'), 2),
                    'discounts' => round($dayOrders->sum('discount_amount'), 2),
                    'shipping' => round($dayOrders->sum('shipping_charge'), 2),
                    'tax_amount' => round($dayOrders->sum('tax_amount'), 2),
                    'net_revenue' => round($dayOrders->sum('total_amount'), 2),
                ];
            })
            ->sortByDesc('date')
            ->values();

        $salesSummary = [
            'total_orders' => $validOrders->count(),
            'units_sold' => $totalUnitsSold,
            'gross_sales' => round($validOrders->sum('items_subtotal'), 2),
            'total_discounts' => round($validOrders->sum('discount_amount'), 2),
            'total_shipping' => round($validOrders->sum('shipping_charge'), 2),
            'total_tax' => round($validOrders->sum('tax_amount'), 2),
            'net_revenue' => round($validOrders->sum('total_amount'), 2),
            'average_order_value' => $validOrders->count() > 0
                ? round($validOrders->sum('total_amount') / $validOrders->count(), 2)
                : 0.00,
        ];

        // 2. Order Report
        $orderRows = $orders->map(function ($o) {
            return [
                'id' => $o->id,
                'order_number' => $o->order_number,
                'external_order_id' => $o->external_order_id,
                'source' => $o->source ?: 'web_store',
                'date' => $o->created_at->format('Y-m-d'),
                'customer_name' => $o->customer_name,
                'customer_phone' => $o->customer_phone,
                'destination' => trim("{$o->shipping_city}, {$o->shipping_state}", ', '),
                'items_count' => $o->items->count(),
                'units_count' => $o->items->sum('quantity'),
                'payment_method' => strtoupper($o->payment_method ?: 'UPI'),
                'payment_status' => $o->payment_status ?: 'pending',
                'status' => $o->status,
                'total_amount' => round((float) $o->total_amount, 2),
                'marketplace_fee' => round((float) ($o->marketplace_fee ?? 0), 2),
            ];
        })->values();

        // 3. Return / Cancelled / Refunded Report
        $returnRows = $cancelledOrReturned->map(function ($o) {
            $restocked = $o->items->sum('returned_restock_quantity');
            $damaged = $o->items->sum('returned_damaged_quantity');
            return [
                'id' => $o->id,
                'order_number' => $o->order_number,
                'order_date' => $o->created_at->format('Y-m-d'),
                'cancelled_date' => $o->returned_at
                    ? $o->returned_at->format('Y-m-d')
                    : ($o->cancelled_at ? $o->cancelled_at->format('Y-m-d') : $o->updated_at->format('Y-m-d')),
                'customer_name' => $o->customer_name,
                'customer_phone' => $o->customer_phone,
                'payment_method' => strtoupper($o->payment_method ?: 'UPI'),
                'payment_status' => $o->payment_status ?: 'pending',
                'status' => $o->status,
                'return_type' => $o->return_type,
                'reason' => $o->return_reason ?: $o->cancel_reason ?: 'Customer / Admin Cancellation',
                'restocked_pouches' => (int) $restocked,
                'damaged_pouches' => (int) $damaged,
                'refund_amount' => round((float) ($o->refund_amount ?? 0), 2),
                'return_shipping_loss' => round((float) ($o->return_shipping_loss ?? 0), 2),
                'total_amount' => round((float) $o->total_amount, 2),
            ];
        })->values();

        $returnSummary = [
            'cancelled_count' => $cancelledOrReturned->count(),
            'returned_count' => $cancelledOrReturned->where('status', 'returned')->count(),
            'refunded_count' => $cancelledOrReturned->where('payment_status', 'refunded')->count(),
            'restocked_pouches' => (int) $returnRows->sum('restocked_pouches'),
            'damaged_pouches' => (int) $returnRows->sum('damaged_pouches'),
            'cancelled_value' => round($cancelledOrReturned->sum('total_amount'), 2),
            'cancellation_rate_pct' => $orders->count() > 0
                ? round(($cancelledOrReturned->count() / $orders->count()) * 100, 2)
                : 0.00,
        ];

        // 4. Shipping Report (Dispatched, Delivered & Pending Shipments)
        $activeShippingOrders = $validOrders->values();
        $shippingRows = $activeShippingOrders->map(function ($o) {
            $shipmentState = in_array($o->status, ['delivered'])
                ? 'Delivered'
                : (in_array($o->status, ['shipped'])
                    ? 'Dispatched'
                    : 'Pending Dispatch');

            return [
                'id' => $o->id,
                'order_number' => $o->order_number,
                'order_date' => $o->created_at->format('Y-m-d'),
                'customer_name' => $o->customer_name,
                'destination' => trim("{$o->shipping_city}, {$o->shipping_state} - {$o->shipping_pincode}", ' ,-'),
                'courier_partner' => $o->courier_partner ?: 'Unassigned',
                'tracking_number' => $o->tracking_number ?: 'Pending AWB',
                'shipment_stage' => $shipmentState,
                'order_status' => $o->status,
                'shipped_at' => $o->shipped_at ? $o->shipped_at->format('Y-m-d') : '—',
                'delivered_at' => $o->delivered_at ? $o->delivered_at->format('Y-m-d') : '—',
                'shipping_charge' => round((float) $o->shipping_charge, 2),
            ];
        })->values();

        $shippingSummary = [
            'pending_dispatch_count' => $activeShippingOrders->whereIn('status', ['pending_verification', 'confirmed', 'packed'])->count(),
            'dispatched_count' => $activeShippingOrders->where('status', 'shipped')->count(),
            'delivered_count' => $activeShippingOrders->where('status', 'delivered')->count(),
            'total_shipping_charged' => round($activeShippingOrders->sum('shipping_charge'), 2),
        ];

        // 5. Product-wise Sales Performance Report
        $validOrderIds = $validOrders->pluck('id')->toArray();
        $salesByVariant = OrderItem::whereIn('order_id', $validOrderIds)
            ->select(
                'product_variant_id',
                DB::raw('SUM(quantity) as units_sold'),
                DB::raw('SUM(total_price) as revenue')
            )
            ->groupBy('product_variant_id')
            ->get()
            ->keyBy('product_variant_id');

        $products = Product::with(['category:id,name', 'variants'])->orderBy('name')->get();
        $productRows = $products->map(function ($prod) use ($salesByVariant) {
            $units = 0;
            $revenue = 0.0;
            $cogs = 0.0;
            $availableStock = 0;
            $lowStockSkus = 0;

            foreach ($prod->variants as $v) {
                $qty = (int) $v->stock_quantity;
                $availableStock += $qty;
                if ($qty <= ($v->low_stock_threshold ?? 10)) {
                    $lowStockSkus++;
                }

                $agg = $salesByVariant->get($v->id);
                if ($agg) {
                    $u = (int) $agg->units_sold;
                    $rev = (float) $agg->revenue;
                    $cost = (float) ($v->cost_price ?: ($v->selling_price * 0.45));
                    $units += $u;
                    $revenue += $rev;
                    $cogs += $u * $cost;
                }
            }

            $profit = max(0, $revenue - $cogs);
            $margin = $revenue > 0 ? round(($profit / $revenue) * 100, 2) : 0.00;

            return [
                'id' => $prod->id,
                'product_name' => $prod->display_name ?: $prod->name,
                'product_code' => $prod->product_code ?: 'ORO',
                'category_name' => $prod->category?->name ?? 'Pantry',
                'variants_count' => $prod->variants->count(),
                'units_sold' => $units,
                'revenue' => round($revenue, 2),
                'estimated_cogs' => round($cogs, 2),
                'gross_profit' => round($profit, 2),
                'margin_pct' => $margin,
                'available_stock' => $availableStock,
                'low_stock_skus' => $lowStockSkus,
            ];
        })->sortByDesc('revenue')->values();

        // 6. Period Procurement & Dehydration Expenses + Marketplace Fees
        $rawPurchaseExpense = RawMaterialPurchase::whereBetween('purchase_date', [$startDate->toDateString(), $endDate->toDateString()])
            ->sum('total_cost');
        $batchOverheadsExpense = ProductionBatch::whereBetween('created_at', [$startDate, $endDate])
            ->where('status', 'completed')
            ->sum('other_overheads_cost');
        $marketplaceFees = $validOrders->sum('marketplace_fee');

        // 7. Sales by Channel (Web Store, Flipkart Marketplace, Manual/B2B)
        $channelTotalRev = max(0.01, (float) $validOrders->sum('total_amount'));
        $channelRows = $validOrders
            ->groupBy(fn ($o) => $o->source ?: 'web_store')
            ->map(function ($chOrders, $source) use ($channelTotalRev) {
                $gross = (float) $chOrders->sum('total_amount');
                $fees = (float) $chOrders->sum('marketplace_fee');
                $net = max(0, $gross - $fees);
                $label = match ($source) {
                    'flipkart' => 'Flipkart Marketplace',
                    'b2b_manual' => 'B2B / Manual',
                    'phone' => 'Phone Order',
                    'whatsapp' => 'WhatsApp Order',
                    default => 'Website Storefront',
                };
                return [
                    'source' => $source,
                    'channel_label' => $label,
                    'orders_count' => $chOrders->count(),
                    'units_sold' => $chOrders->sum(fn ($o) => $o->items->sum('quantity')),
                    'gross_revenue' => round($gross, 2),
                    'marketplace_fees' => round($fees, 2),
                    'net_payout' => round($net, 2),
                    'share_pct' => round(($gross / $channelTotalRev) * 100, 1),
                ];
            })
            ->sortByDesc('gross_revenue')
            ->values();

        return response()->json([
            'success' => true,
            'start_date' => $startDate->toDateString(),
            'end_date' => $endDate->toDateString(),
            'sales_report' => [
                'summary' => $salesSummary,
                'daily' => $salesByDay,
            ],
            'channel_report' => [
                'rows' => $channelRows,
            ],
            'order_report' => [
                'rows' => $orderRows,
            ],
            'return_report' => [
                'summary' => $returnSummary,
                'rows' => $returnRows,
            ],
            'shipping_report' => [
                'summary' => $shippingSummary,
                'rows' => $shippingRows,
            ],
            'product_report' => [
                'rows' => $productRows,
            ],
            'expenses' => [
                'raw_material_purchases' => round((float) $rawPurchaseExpense, 2),
                'dehydration_overheads' => round((float) $batchOverheadsExpense, 2),
                'marketplace_fees' => round((float) $marketplaceFees, 2),
            ],
        ]);
    }
}
