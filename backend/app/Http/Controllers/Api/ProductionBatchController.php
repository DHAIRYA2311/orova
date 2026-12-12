<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BatchPackagingItem;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\ProductionBatch;
use App\Models\RawMaterial;
use App\Services\DocumentNumberService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ProductionBatchController extends Controller
{
    /**
     * List all production & dehydration batches.
     */
    public function index(Request $request): JsonResponse
    {
        $query = ProductionBatch::with([
            'product.variants',
            'variant:id,name,sku,weight_grams',
            'rawMaterial',
            'operator:id,name',
            'packagingItems.productVariant',
        ]);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('product_id')) {
            $query->where('product_id', $request->product_id);
        }

        if ($request->filled('raw_material_id')) {
            $query->where('raw_material_id', $request->raw_material_id);
        }

        $batches = $query->latest()->paginate($request->input('per_page', 15));

        return response()->json([
            'success' => true,
            'batches' => $batches,
        ]);
    }

    /**
     * Start / Schedule a new Dehydration Batch.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'product_id' => 'required|exists:products,id',
            'product_variant_id' => 'nullable|exists:product_variants,id',
            'raw_material_id' => 'required|exists:raw_materials,id',
            'raw_input_weight_kg' => 'required|numeric|min:0.1',
            'other_overheads_cost' => 'nullable|numeric|min:0',
            'dehydrator_machine_id' => 'nullable|string|max:100',
            'mfd_date' => 'nullable|date',
            'processing_notes' => 'nullable|string',
        ]);

        $product = Product::findOrFail($validated['product_id']);
        $variant = !empty($validated['product_variant_id'])
            ? ProductVariant::where('id', $validated['product_variant_id'])
                ->where('product_id', $product->id)
                ->first()
            : null;
        $rawMaterial = RawMaterial::findOrFail($validated['raw_material_id']);
        $rawInputKg = (float) $validated['raw_input_weight_kg'];

        // Check if raw inventory is sufficient
        if ((float) $rawMaterial->current_stock_kg < $rawInputKg) {
            return response()->json([
                'success' => false,
                'message' => "Insufficient raw stock. Available: {$rawMaterial->current_stock_kg} kg, required: {$rawInputKg} kg.",
            ], 422);
        }

        // Auto-generate Batch Code using configured System Settings pattern (e.g. ORO-BT-20102026-002)
        $batchCode = DocumentNumberService::generateBatchCode($product, $variant, $validated['mfd_date'] ?? null);

        $rawMaterialCost = round($rawInputKg * (float) $rawMaterial->average_cost_per_kg, 2);

        $batch = ProductionBatch::create([
            'batch_code' => $batchCode,
            'product_id' => $validated['product_id'],
            'product_variant_id' => $variant?->id,
            'raw_material_id' => $validated['raw_material_id'],
            'raw_input_weight_kg' => $rawInputKg,
            'raw_material_cost' => $rawMaterialCost,
            'other_overheads_cost' => $validated['other_overheads_cost'] ?? 0,
            'dehydrator_machine_id' => $validated['dehydrator_machine_id'] ?? 'DEHYDRATOR-01',
            'started_at' => now(),
            'mfd_date' => $validated['mfd_date'] ?? now()->toDateString(),
            'operator_id' => auth()->id() ?? 1,
            'status' => 'in_progress',
            'processing_notes' => $validated['processing_notes'] ?? null,
        ]);

        return response()->json([
            'success' => true,
            'message' => "Dehydration batch {$batchCode} initiated. Ready for dehydrator run.",
            'batch' => $batch->load(['product', 'variant', 'rawMaterial', 'operator']),
        ], 201);
    }

    /**
     * Show single batch details with packaging matrix.
     */
    public function show($id): JsonResponse
    {
        $batch = ProductionBatch::with([
            'product.variants',
            'rawMaterial',
            'operator',
            'packagingItems.productVariant',
        ])->findOrFail($id);

        return response()->json([
            'success' => true,
            'batch' => $batch,
        ]);
    }

    /**
     * Core Dehydration Transformation:
     * Record dehydrated yield (kg), compute shrinkage % and true unit costs,
     * distribute dried yield into retail pouch variants,
     * atomically deduct raw stock and increment ready-to-sell shelf inventory.
     */
    public function packageAndComplete(Request $request, $id): JsonResponse
    {
        $batch = ProductionBatch::with(['product.variants', 'rawMaterial'])->findOrFail($id);

        if ($batch->status === 'completed') {
            return response()->json([
                'success' => false,
                'message' => 'This batch is already completed and stock has been registered.',
            ], 422);
        }

        if ($batch->status === 'cancelled') {
            return response()->json([
                'success' => false,
                'message' => 'Cannot complete a cancelled batch.',
            ], 422);
        }

        $validated = $request->validate([
            'dehydrated_yield_kg' => 'required|numeric|min:0.01|max:' . $batch->raw_input_weight_kg,
            'mfd_date' => 'required|date',
            'expiry_date' => 'required|date|after_or_equal:mfd_date',
            'other_overheads_cost' => 'nullable|numeric|min:0',
            'processing_notes' => 'nullable|string',
            'packaging_items' => 'required|array|min:1',
            'packaging_items.*.product_variant_id' => 'required|exists:product_variants,id',
            'packaging_items.*.quantity_pouches_packed' => 'required|integer|min:1',
        ]);

        $yieldKg = (float) $validated['dehydrated_yield_kg'];
        $rawInputKg = (float) $batch->raw_input_weight_kg;
        $totalOverheads = isset($validated['other_overheads_cost'])
            ? (float) $validated['other_overheads_cost']
            : (float) $batch->other_overheads_cost;

        // Shrinkage & Yield Calculations
        $yieldPercentage = round(($yieldKg / $rawInputKg) * 100, 2);
        $shrinkagePercentage = round(100 - $yieldPercentage, 2);

        $totalBatchCost = round((float) $batch->raw_material_cost + $totalOverheads, 2);
        $costPerDriedKg = round($totalBatchCost / $yieldKg, 2);

        $totalYieldGrams = $yieldKg * 1000;

        // Calculate and validate packaging allocation
        $packagingPayload = [];
        $totalAllocatedGrams = 0;

        foreach ($validated['packaging_items'] as $item) {
            $variant = ProductVariant::findOrFail($item['product_variant_id']);

            // Verify variant belongs to the batch's product
            if ($variant->product_id !== $batch->product_id) {
                return response()->json([
                    'success' => false,
                    'message' => "Variant {$variant->sku} does not belong to product {$batch->product->name}.",
                ], 422);
            }

            $qtyPacked = (int) $item['quantity_pouches_packed'];
            $pouchGrams = (int) $variant->weight_grams;
            $gramsAllocated = $qtyPacked * $pouchGrams;

            // Unit cost per pouch based on weight proportion of dried cost
            $unitCost = round(($pouchGrams / 1000) * $costPerDriedKg, 2);

            $packagingPayload[] = [
                'product_variant' => $variant,
                'pouch_size_grams' => $pouchGrams,
                'quantity_pouches_packed' => $qtyPacked,
                'total_grams_allocated' => $gramsAllocated,
                'unit_cost_allocated' => $unitCost,
            ];

            $totalAllocatedGrams += $gramsAllocated;
        }

        if ($totalAllocatedGrams > $totalYieldGrams) {
            return response()->json([
                'success' => false,
                'message' => "Total packaged weight ({$totalAllocatedGrams}g) exceeds the actual dehydrated yield ({$totalYieldGrams}g). Please adjust pouch quantities.",
            ], 422);
        }

        // Atomic Transaction: Raw Deduction + Batch Finalization + Variant Stock Increment
        $completedBatch = DB::transaction(function () use (
            $batch,
            $yieldKg,
            $yieldPercentage,
            $shrinkagePercentage,
            $costPerDriedKg,
            $totalOverheads,
            $validated,
            $packagingPayload
        ) {
            // 1. Lock and deduct raw material stock
            $rawMaterial = RawMaterial::lockForUpdate()->findOrFail($batch->raw_material_id);
            $rawMaterial->current_stock_kg = max(0, (float) $rawMaterial->current_stock_kg - (float) $batch->raw_input_weight_kg);
            $rawMaterial->save();

            $completedAt = now();
            $startedAt = $batch->started_at ?? $batch->created_at ?? $completedAt;
            $durationMinutes = max(1, $startedAt->diffInMinutes($completedAt));

            // 2. Finalize Production Batch
            $batch->update([
                'dehydrated_yield_kg' => $yieldKg,
                'yield_percentage' => $yieldPercentage,
                'shrinkage_percentage' => $shrinkagePercentage,
                'cost_per_dried_kg' => $costPerDriedKg,
                'other_overheads_cost' => $totalOverheads,
                'completed_at' => $completedAt,
                'drying_duration_minutes' => $durationMinutes,
                'mfd_date' => $validated['mfd_date'],
                'expiry_date' => $validated['expiry_date'],
                'processing_notes' => $validated['processing_notes'] ?? $batch->processing_notes,
                'status' => 'completed',
            ]);

            // 3. Clear any previous packaging drafts (if any)
            $batch->packagingItems()->delete();

            // 4. Create Packaging Items & Increment Variant Stock
            foreach ($packagingPayload as $pack) {
                BatchPackagingItem::create([
                    'production_batch_id' => $batch->id,
                    'product_variant_id' => $pack['product_variant']->id,
                    'pouch_size_grams' => $pack['pouch_size_grams'],
                    'quantity_pouches_packed' => $pack['quantity_pouches_packed'],
                    'total_grams_allocated' => $pack['total_grams_allocated'],
                    'unit_cost_allocated' => $pack['unit_cost_allocated'],
                ]);

                // Increment sellable shelf stock and update cost price
                $variant = ProductVariant::lockForUpdate()->findOrFail($pack['product_variant']->id);
                $variant->stock_quantity += $pack['quantity_pouches_packed'];
                $variant->cost_price = $pack['unit_cost_allocated'];
                $variant->save();
            }

            // 5. Update parent product base prices and aggregated stock
            $product = Product::findOrFail($batch->product_id);
            $product->syncBasePrice();

            return $batch->fresh(['product.variants', 'rawMaterial', 'packagingItems.productVariant']);
        });

        $leftoverGrams = $totalYieldGrams - $totalAllocatedGrams;

        return response()->json([
            'success' => true,
            'message' => "Batch {$completedBatch->batch_code} packaged successfully! Sellable pouch inventory incremented.",
            'batch' => $completedBatch,
            'metrics' => [
                'raw_input_kg' => (float) $batch->raw_input_weight_kg,
                'dehydrated_yield_kg' => $yieldKg,
                'shrinkage_percentage' => $shrinkagePercentage . '%',
                'yield_percentage' => $yieldPercentage . '%',
                'cost_per_dried_kg' => '₹' . number_format($costPerDriedKg, 2),
                'total_grams_packaged' => $totalAllocatedGrams . 'g',
                'leftover_yield_grams' => $leftoverGrams . 'g',
            ],
        ]);
    }

    /**
     * Cancel an in-progress batch.
     */
    public function cancel($id): JsonResponse
    {
        $batch = ProductionBatch::findOrFail($id);

        if ($batch->status === 'completed') {
            return response()->json([
                'success' => false,
                'message' => 'Completed batches cannot be cancelled because inventory has already been incremented.',
            ], 422);
        }

        $batch->update(['status' => 'cancelled']);

        return response()->json([
            'success' => true,
            'message' => "Batch {$batch->batch_code} has been marked as cancelled.",
            'batch' => $batch,
        ]);
    }

    /**
     * Delete an in-progress or cancelled batch.
     */
    public function destroy($id): JsonResponse
    {
        $batch = ProductionBatch::findOrFail($id);

        if ($batch->status === 'completed') {
            return response()->json([
                'success' => false,
                'message' => 'Completed production batches cannot be deleted as their inventory has already been packaged and stocked.',
            ], 422);
        }

        $batch->packagingItems()->delete();
        $batch->delete();

        return response()->json([
            'success' => true,
            'message' => 'Dehydration batch deleted successfully.',
        ]);
    }
}
