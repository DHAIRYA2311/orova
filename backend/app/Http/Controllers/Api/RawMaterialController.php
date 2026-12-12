<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\RawMaterial;
use App\Models\RawMaterialPurchase;
use App\Models\Supplier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class RawMaterialController extends Controller
{
    /**
     * List all raw materials with stock indicators.
     */
    public function index(Request $request): JsonResponse
    {
        $query = RawMaterial::with(['purchases' => fn($q) => $q->with('supplier:id,name')->latest('purchase_date')]);

        if ($request->filled('category')) {
            $query->where('category', $request->category);
        }

        if ($request->filled('search')) {
            $query->where('name', 'like', "%{$request->search}%");
        }

        $rawMaterials = $query->orderBy('name')->get()->map(function ($material) {
            $latestPurchase = $material->purchases->first();
            return [
                'id' => $material->id,
                'name' => $material->name,
                'category' => $material->category,
                'unit' => $material->unit,
                'current_stock_kg' => (float) $material->current_stock_kg,
                'reorder_threshold_kg' => (float) $material->reorder_threshold_kg,
                'average_cost_per_kg' => (float) $material->average_cost_per_kg,
                'total_valuation' => round((float) $material->current_stock_kg * (float) $material->average_cost_per_kg, 2),
                'is_low_stock' => $material->isLowStock(),
                'latest_supplier' => $latestPurchase?->supplier?->name,
                'created_at' => $material->created_at,
            ];
        });

        return response()->json([
            'success' => true,
            'raw_materials' => $rawMaterials,
            'total_stock_value' => round($rawMaterials->sum('total_valuation'), 2),
        ]);
    }

    /**
     * Create a new raw material master record.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'category' => 'required|string|max:100',
            'unit' => 'nullable|string|max:20',
            'initial_stock_kg' => 'nullable|numeric|min:0',
            'reorder_threshold_kg' => 'nullable|numeric|min:0',
            'average_cost_per_kg' => 'nullable|numeric|min:0',
            'total_cost' => 'nullable|numeric|min:0',
            'supplier_id' => 'nullable|exists:suppliers,id',
            'invoice_challan_no' => 'nullable|string|max:100',
            'purchase_date' => 'nullable|date',
        ]);

        $initialStock = isset($validated['initial_stock_kg']) ? (float) $validated['initial_stock_kg'] : 0;
        $avgCost = isset($validated['average_cost_per_kg']) ? (float) $validated['average_cost_per_kg'] : 0;

        // Auto-calculate rate per kg if total_cost is provided
        if (isset($validated['total_cost']) && (float) $validated['total_cost'] > 0 && $initialStock > 0) {
            $avgCost = round((float) $validated['total_cost'] / $initialStock, 2);
        }

        $material = DB::transaction(function () use ($validated, $initialStock, $avgCost) {
            $mat = RawMaterial::create([
                'name' => $validated['name'],
                'category' => $validated['category'],
                'unit' => $validated['unit'] ?? 'kg',
                'current_stock_kg' => $initialStock,
                'reorder_threshold_kg' => $validated['reorder_threshold_kg'] ?? 50,
                'average_cost_per_kg' => $avgCost,
            ]);

            // If initial stock was logged, create the initial purchase entry
            if ($initialStock > 0) {
                $totalCost = isset($validated['total_cost']) && (float) $validated['total_cost'] > 0
                    ? (float) $validated['total_cost']
                    : round($initialStock * $avgCost, 2);

                RawMaterialPurchase::create([
                    'raw_material_id' => $mat->id,
                    'supplier_id' => $validated['supplier_id'] ?? null,
                    'purchase_date' => $validated['purchase_date'] ?? date('Y-m-d'),
                    'invoice_challan_no' => $validated['invoice_challan_no'] ?? ('INIT-' . date('Ymd')),
                    'quantity_kg' => $initialStock,
                    'rate_per_kg' => $avgCost,
                    'total_cost' => $totalCost,
                    'notes' => 'Initial stock registered during raw material creation.',
                ]);
            }

            return $mat;
        });

        return response()->json([
            'success' => true,
            'message' => 'Raw material created successfully.',
            'raw_material' => $material,
        ], 201);
    }

    /**
     * Show single raw material with purchase and batch history.
     */
    public function show($id): JsonResponse
    {
        $material = RawMaterial::with([
            'purchases' => fn($q) => $q->with('supplier')->latest()->take(10),
            'batches' => fn($q) => $q->with('product')->latest()->take(10),
        ])->findOrFail($id);

        return response()->json([
            'success' => true,
            'raw_material' => [
                'id' => $material->id,
                'name' => $material->name,
                'category' => $material->category,
                'unit' => $material->unit,
                'current_stock_kg' => (float) $material->current_stock_kg,
                'reorder_threshold_kg' => (float) $material->reorder_threshold_kg,
                'average_cost_per_kg' => (float) $material->average_cost_per_kg,
                'total_valuation' => round((float) $material->current_stock_kg * (float) $material->average_cost_per_kg, 2),
                'is_low_stock' => $material->isLowStock(),
                'recent_purchases' => $material->purchases,
                'recent_batches' => $material->batches,
            ],
        ]);
    }

    /**
     * Update raw material details.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $material = RawMaterial::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'category' => 'sometimes|required|string|max:100',
            'unit' => 'nullable|string|max:20',
            'reorder_threshold_kg' => 'nullable|numeric|min:0',
        ]);

        $material->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'Raw material updated successfully.',
            'raw_material' => $material,
        ]);
    }

    /**
     * Delete a raw material master.
     */
    public function destroy($id): JsonResponse
    {
        $material = RawMaterial::findOrFail($id);

        if ($material->batches()->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'Cannot delete raw material that has associated dehydration batches.',
            ], 422);
        }

        $material->delete();

        return response()->json([
            'success' => true,
            'message' => 'Raw material deleted successfully.',
        ]);
    }

    /**
     * Record an inward raw material purchase (farm produce / mandi).
     * Automatically increments stock and updates weighted average cost per kg.
     */
    public function recordPurchase(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'raw_material_id' => 'required|exists:raw_materials,id',
            'supplier_id' => 'nullable|exists:suppliers,id',
            'purchase_date' => 'required|date',
            'invoice_challan_no' => 'nullable|string|max:100',
            'quantity_kg' => 'required|numeric|min:0.01',
            'rate_per_kg' => 'nullable|numeric|min:0',
            'total_cost' => 'nullable|numeric|min:0',
            'notes' => 'nullable|string',
        ]);

        $quantity = (float) $validated['quantity_kg'];

        if (isset($validated['total_cost']) && (float) $validated['total_cost'] > 0 && (!isset($validated['rate_per_kg']) || (float) $validated['rate_per_kg'] <= 0)) {
            $totalCost = (float) $validated['total_cost'];
            $rate = round($totalCost / $quantity, 2);
        } else {
            $rate = isset($validated['rate_per_kg']) ? (float) $validated['rate_per_kg'] : 0;
            $totalCost = isset($validated['total_cost']) && (float) $validated['total_cost'] > 0
                ? (float) $validated['total_cost']
                : round($quantity * $rate, 2);
        }

        $purchase = DB::transaction(function () use ($validated, $quantity, $rate, $totalCost) {
            $material = RawMaterial::lockForUpdate()->findOrFail($validated['raw_material_id']);

            $existingStock = (float) $material->current_stock_kg;
            $existingAvgCost = (float) $material->average_cost_per_kg;

            // Calculate weighted average cost
            $newTotalStock = $existingStock + $quantity;
            $newWeightedCost = $newTotalStock > 0
                ? round((($existingStock * $existingAvgCost) + $totalCost) / $newTotalStock, 2)
                : $rate;

            $material->current_stock_kg = $newTotalStock;
            $material->average_cost_per_kg = $newWeightedCost;
            $material->save();

            return RawMaterialPurchase::create([
                'raw_material_id' => $material->id,
                'supplier_id' => $validated['supplier_id'] ?? null,
                'purchase_date' => $validated['purchase_date'],
                'invoice_challan_no' => $validated['invoice_challan_no'] ?? null,
                'quantity_kg' => $quantity,
                'rate_per_kg' => $rate,
                'total_cost' => $totalCost,
                'notes' => $validated['notes'] ?? null,
            ]);
        });

        return response()->json([
            'success' => true,
            'message' => 'Raw material purchase recorded. Stock and average cost updated.',
            'purchase' => $purchase->load(['rawMaterial', 'supplier']),
        ], 201);
    }

    /**
     * List purchase history.
     */
    public function purchases(Request $request): JsonResponse
    {
        $query = RawMaterialPurchase::with(['rawMaterial', 'supplier'])->latest('purchase_date');

        if ($request->filled('raw_material_id')) {
            $query->where('raw_material_id', $request->raw_material_id);
        }

        if ($request->filled('supplier_id')) {
            $query->where('supplier_id', $request->supplier_id);
        }

        $purchases = $query->paginate($request->input('per_page', 20));

        return response()->json([
            'success' => true,
            'purchases' => $purchases,
        ]);
    }

    // --- Supplier Management ---

    public function suppliers(): JsonResponse
    {
        $suppliers = Supplier::withCount('purchases')->orderBy('name')->get();

        return response()->json([
            'success' => true,
            'suppliers' => $suppliers,
        ]);
    }

    public function storeSupplier(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'contact_person' => 'nullable|string|max:255',
            'phone' => 'nullable|string|max:50',
            'email' => 'nullable|email|max:255',
            'location' => 'nullable|string|max:255',
            'gstin' => 'nullable|string|max:30',
            'payment_terms' => 'nullable|string|max:100',
            'notes' => 'nullable|string',
        ]);

        $supplier = Supplier::create($validated);

        return response()->json([
            'success' => true,
            'message' => 'Supplier added successfully.',
            'supplier' => $supplier,
        ], 201);
    }

    public function updateSupplier(Request $request, $id): JsonResponse
    {
        $supplier = Supplier::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'contact_person' => 'nullable|string|max:255',
            'phone' => 'nullable|string|max:50',
            'email' => 'nullable|email|max:255',
            'location' => 'nullable|string|max:255',
            'gstin' => 'nullable|string|max:30',
            'payment_terms' => 'nullable|string|max:100',
            'notes' => 'nullable|string',
        ]);

        $supplier->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'Supplier updated successfully.',
            'supplier' => $supplier,
        ]);
    }

    public function destroySupplier($id): JsonResponse
    {
        $supplier = Supplier::findOrFail($id);

        if ($supplier->purchases()->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'Cannot delete supplier with recorded purchase transactions.',
            ], 422);
        }

        $supplier->delete();

        return response()->json([
            'success' => true,
            'message' => 'Supplier deleted successfully.',
        ]);
    }
}
