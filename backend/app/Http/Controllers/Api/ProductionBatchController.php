<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BatchPackagingItem;
use App\Models\Product;
use App\Models\ProductionBatch;
use App\Models\ProductionBatchItem;
use App\Models\ProductVariant;
use App\Models\RawMaterial;
use App\Services\DocumentNumberService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ProductionBatchController extends Controller
{
    private const BATCH_RELATIONS = [
        'product.variants',
        'variant:id,name,sku,weight_grams',
        'rawMaterial',
        'operator:id,name',
        'items.product.variants',
        'items.rawMaterial',
        'items.packagingItems.productVariant.product:id,name,product_code',
        'packagingItems.productVariant.product:id,name,product_code',
    ];

    /**
     * List all production & dehydration batches.
     */
    public function index(Request $request): JsonResponse
    {
        $query = ProductionBatch::with(self::BATCH_RELATIONS);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('product_id')) {
            $productId = (int) $request->product_id;
            $query->where(function ($q) use ($productId) {
                $q->where('product_id', $productId)
                    ->orWhereHas('items', fn ($iq) => $iq->where('product_id', $productId));
            });
        }

        if ($request->filled('raw_material_id')) {
            $rawId = (int) $request->raw_material_id;
            $query->where(function ($q) use ($rawId) {
                $q->where('raw_material_id', $rawId)
                    ->orWhereHas('items', fn ($iq) => $iq->where('raw_material_id', $rawId));
            });
        }

        if ($request->filled('search')) {
            $like = '%' . trim((string) $request->search) . '%';
            $query->where(function ($q) use ($like) {
                $q->where('batch_code', 'like', $like)
                    ->orWhere('dehydrator_machine_id', 'like', $like)
                    ->orWhereHas('product', fn ($pq) => $pq->where('name', 'like', $like))
                    ->orWhereHas('rawMaterial', fn ($rq) => $rq->where('name', 'like', $like))
                    ->orWhereHas('items', fn ($iq) => $iq->where('batch_code', 'like', $like))
                    ->orWhereHas('items.product', fn ($pq) => $pq->where('name', 'like', $like))
                    ->orWhereHas('items.rawMaterial', fn ($rq) => $rq->where('name', 'like', $like));
            });
        }

        $batches = $query->latest()->paginate($request->input('per_page', 15));

        return response()->json([
            'success' => true,
            'batches' => $batches,
        ]);
    }

    /**
     * Start / Schedule a new Dehydration Batch (supports 1 or multiple raw materials/products simultaneously).
     */
    public function store(Request $request): JsonResponse
    {
        $hasItemsArray = is_array($request->input('items')) && count($request->input('items')) > 0;

        if ($hasItemsArray) {
            $validated = $request->validate([
                'batch_code' => 'nullable|string|max:100|unique:production_batches,batch_code',
                'other_overheads_cost' => 'nullable|numeric|min:0',
                'dehydrator_machine_id' => 'nullable|string|max:100',
                'mfd_date' => 'nullable|date',
                'started_at' => 'nullable|date',
                'processing_notes' => 'nullable|string',
                'items' => 'required|array|min:1|max:20',
                'items.*.batch_code' => 'nullable|string|max:100',
                'items.*.product_id' => 'required|exists:products,id',
                'items.*.raw_material_id' => 'required|exists:raw_materials,id',
                'items.*.raw_input_weight_kg' => 'required|numeric|min:0.1',
                'items.*.quality_grade' => 'nullable|string|max:50',
                'items.*.quality_notes' => 'nullable|string|max:1000',
            ]);
            $rawItemsInput = $validated['items'];
        } else {
            $validated = $request->validate([
                'batch_code' => 'nullable|string|max:100|unique:production_batches,batch_code',
                'product_id' => 'required|exists:products,id',
                'product_variant_id' => 'nullable|exists:product_variants,id',
                'raw_material_id' => 'required|exists:raw_materials,id',
                'raw_input_weight_kg' => 'required|numeric|min:0.1',
                'other_overheads_cost' => 'nullable|numeric|min:0',
                'dehydrator_machine_id' => 'nullable|string|max:100',
                'mfd_date' => 'nullable|date',
                'started_at' => 'nullable|date',
                'processing_notes' => 'nullable|string',
                'quality_grade' => 'nullable|string|max:50',
                'quality_notes' => 'nullable|string|max:1000',
            ]);
            $rawItemsInput = [[
                'batch_code' => $validated['batch_code'] ?? null,
                'product_id' => $validated['product_id'],
                'raw_material_id' => $validated['raw_material_id'],
                'raw_input_weight_kg' => $validated['raw_input_weight_kg'],
                'quality_grade' => $validated['quality_grade'] ?? null,
                'quality_notes' => $validated['quality_notes'] ?? null,
            ]];
        }

        // Aggregate required input weight per raw material (handles same raw material across multiple products cleanly)
        $requiredByRawId = [];
        foreach ($rawItemsInput as $row) {
            $rmId = (int) $row['raw_material_id'];
            $requiredByRawId[$rmId] = ($requiredByRawId[$rmId] ?? 0) + (float) $row['raw_input_weight_kg'];
        }

        $rawMaterialsMap = RawMaterial::whereIn('id', array_keys($requiredByRawId))->get()->keyBy('id');
        foreach ($requiredByRawId as $rmId => $neededKg) {
            $rm = $rawMaterialsMap->get($rmId);
            if (!$rm || (float) $rm->current_stock_kg < $neededKg) {
                $avail = $rm ? $rm->current_stock_kg : 0;
                $name = $rm ? $rm->name : "#{$rmId}";
                return response()->json([
                    'success' => false,
                    'message' => "Insufficient raw stock for {$name}. Available: {$avail} kg, required: {$neededKg} kg.",
                ], 422);
            }
        }

        $productsMap = Product::whereIn('id', collect($rawItemsInput)->pluck('product_id')->unique()->all())->get()->keyBy('id');
        $firstItem = $rawItemsInput[0];
        $firstProduct = $productsMap->get((int) $firstItem['product_id']) ?: Product::findOrFail($firstItem['product_id']);
        $variant = !empty($validated['product_variant_id'])
            ? ProductVariant::where('id', $validated['product_variant_id'])
                ->where('product_id', $firstProduct->id)
                ->first()
            : null;

        $totalRawWeight = 0.0;
        $totalRawCost = 0.0;
        $preparedItems = [];
        $usedStreamCodes = [];
        $mfdDateStr = $validated['mfd_date'] ?? null;

        foreach ($rawItemsInput as $idx => $row) {
            $rm = $rawMaterialsMap->get((int) $row['raw_material_id']);
            $prod = $productsMap->get((int) $row['product_id']);
            $weightKg = round((float) $row['raw_input_weight_kg'], 2);
            $cost = round($weightKg * (float) $rm->average_cost_per_kg, 2);

            $requestedStreamCode = !empty($row['batch_code']) ? strtoupper(trim((string) $row['batch_code'])) : '';
            if ($requestedStreamCode !== '') {
                if (in_array($requestedStreamCode, $usedStreamCodes, true)) {
                    return response()->json([
                        'success' => false,
                        'message' => "Every raw material stream must have a unique batch code. Duplicate code: {$requestedStreamCode}.",
                    ], 422);
                }
                $existsInItems = ProductionBatchItem::where('batch_code', $requestedStreamCode)->exists();
                if ($existsInItems) {
                    return response()->json([
                        'success' => false,
                        'message' => "Batch code {$requestedStreamCode} is already assigned to another raw material batch.",
                    ], 422);
                }
                $streamBatchCode = $requestedStreamCode;
            } else {
                $streamBatchCode = DocumentNumberService::generateStreamBatchCode(
                    $prod,
                    $rm,
                    $mfdDateStr,
                    $usedStreamCodes,
                    null
                );
            }
            $usedStreamCodes[] = $streamBatchCode;

            $totalRawWeight += $weightKg;
            $totalRawCost += $cost;

            $preparedItems[] = [
                'batch_code' => $streamBatchCode,
                'product_id' => (int) $row['product_id'],
                'raw_material_id' => (int) $row['raw_material_id'],
                'raw_input_weight_kg' => $weightKg,
                'raw_material_cost' => $cost,
                'quality_grade' => isset($row['quality_grade']) && trim((string) $row['quality_grade']) !== '' ? trim((string) $row['quality_grade']) : null,
                'quality_notes' => isset($row['quality_notes']) && trim((string) $row['quality_notes']) !== '' ? trim((string) $row['quality_notes']) : null,
            ];
        }

        if (count($preparedItems) === 1) {
            $batchCode = !empty($validated['batch_code'])
                ? strtoupper(trim((string) $validated['batch_code']))
                : $preparedItems[0]['batch_code'];
            if (ProductionBatch::where('batch_code', $batchCode)->exists()) {
                $batchCode = DocumentNumberService::generateBatchCode($firstProduct, $variant, $mfdDateStr);
            }
        } else {
            $batchCode = !empty($validated['batch_code'])
                ? strtoupper(trim((string) $validated['batch_code']))
                : DocumentNumberService::generateRunCode($mfdDateStr);
            if (ProductionBatch::where('batch_code', $batchCode)->exists()) {
                $batchCode = DocumentNumberService::generateRunCode($mfdDateStr);
            }
        }

        $startedAt = !empty($validated['started_at']) ? Carbon::parse($validated['started_at']) : now();

        $batch = DB::transaction(function () use ($batchCode, $firstItem, $variant, $totalRawWeight, $totalRawCost, $validated, $startedAt, $preparedItems) {
            $created = ProductionBatch::create([
                'batch_code' => $batchCode,
                'product_id' => (int) $firstItem['product_id'],
                'product_variant_id' => $variant?->id,
                'raw_material_id' => (int) $firstItem['raw_material_id'],
                'raw_input_weight_kg' => round($totalRawWeight, 2),
                'raw_material_cost' => round($totalRawCost, 2),
                'other_overheads_cost' => round((float) ($validated['other_overheads_cost'] ?? 0), 2),
                'dehydrator_machine_id' => $validated['dehydrator_machine_id'] ?? 'DEHYDRATOR-01',
                'started_at' => $startedAt,
                'mfd_date' => $validated['mfd_date'] ?? $startedAt->toDateString(),
                'operator_id' => auth()->id() ?? 1,
                'status' => 'in_progress',
                'processing_notes' => $validated['processing_notes'] ?? null,
            ]);

            foreach ($preparedItems as $itemData) {
                $created->items()->create($itemData);
            }

            return $created->load(self::BATCH_RELATIONS);
        });

        $itemCount = count($preparedItems);
        return response()->json([
            'success' => true,
            'message' => $itemCount > 1
                ? "Multi-material dehydration batch {$batchCode} ({$itemCount} products) initiated on {$batch->dehydrator_machine_id}."
                : "Dehydration batch {$batchCode} initiated. Ready for dehydrator run.",
            'batch' => $batch,
        ], 201);
    }

    /**
     * Show single batch details with item streams and packaging matrix.
     */
    public function show($id): JsonResponse
    {
        $batch = ProductionBatch::with(self::BATCH_RELATIONS)->findOrFail($id);

        return response()->json([
            'success' => true,
            'batch' => $batch,
        ]);
    }

    /**
     * Edit batch metadata (allowed even after completion):
     * Batch Number, Notes, Date & Time Started/Completed, MFD/Expiry, Overheads & Quality of each product.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $batch = ProductionBatch::with(['items', 'packagingItems'])->findOrFail($id);

        if ($batch->status === 'cancelled') {
            return response()->json([
                'success' => false,
                'message' => 'Cancelled batches cannot be edited.',
            ], 422);
        }

        $validated = $request->validate([
            'batch_code' => [
                'required',
                'string',
                'max:100',
                Rule::unique('production_batches', 'batch_code')->ignore($batch->id),
            ],
            'dehydrator_machine_id' => 'nullable|string|max:100',
            'started_at' => 'nullable|date',
            'completed_at' => 'nullable|date',
            'mfd_date' => 'nullable|date',
            'expiry_date' => 'nullable|date|after_or_equal:mfd_date',
            'other_overheads_cost' => 'nullable|numeric|min:0',
            'processing_notes' => 'nullable|string|max:5000',
            'items' => 'nullable|array',
            'items.*.id' => 'required|integer',
            'items.*.batch_code' => 'nullable|string|max:100',
            'items.*.quality_grade' => 'nullable|string|max:50',
            'items.*.quality_notes' => 'nullable|string|max:1000',
        ]);

        // Validate stream batch_code uniqueness before opening transaction
        $seenEditCodes = [];
        foreach ($validated['items'] ?? [] as $editItem) {
            if (!array_key_exists('batch_code', $editItem) || trim((string) $editItem['batch_code']) === '') {
                continue;
            }
            $code = strtoupper(trim((string) $editItem['batch_code']));
            if (in_array($code, $seenEditCodes, true)) {
                return response()->json([
                    'success' => false,
                    'message' => "Each raw material stream must have a unique batch code. Duplicate: {$code}.",
                ], 422);
            }
            $seenEditCodes[] = $code;

            $conflict = ProductionBatchItem::where('batch_code', $code)
                ->where('id', '!=', (int) $editItem['id'])
                ->exists();
            if ($conflict) {
                return response()->json([
                    'success' => false,
                    'message' => "Stream batch code {$code} is already used by another batch item.",
                ], 422);
            }
        }

        $startedAt = !empty($validated['started_at'])
            ? Carbon::parse($validated['started_at'])
            : $batch->started_at;
        $completedAt = array_key_exists('completed_at', $validated)
            ? (!empty($validated['completed_at']) ? Carbon::parse($validated['completed_at']) : null)
            : $batch->completed_at;

        if ($startedAt && $completedAt && $completedAt->lt($startedAt)) {
            return response()->json([
                'success' => false,
                'message' => 'Completed date & time cannot be earlier than the started date & time.',
            ], 422);
        }

        $durationMinutes = $batch->drying_duration_minutes;
        if ($startedAt && $completedAt) {
            $durationMinutes = max(1, (int) $startedAt->diffInMinutes($completedAt));
        }

        $updatedBatch = DB::transaction(function () use ($batch, $validated, $startedAt, $completedAt, $durationMinutes) {
            $overheads = array_key_exists('other_overheads_cost', $validated) && $validated['other_overheads_cost'] !== null
                ? round((float) $validated['other_overheads_cost'], 2)
                : (float) $batch->other_overheads_cost;

            $batch->batch_code = strtoupper(trim((string) $validated['batch_code']));
            if (!empty($validated['dehydrator_machine_id'])) {
                $batch->dehydrator_machine_id = trim((string) $validated['dehydrator_machine_id']);
            }
            $batch->started_at = $startedAt;
            $batch->completed_at = $completedAt;
            $batch->drying_duration_minutes = $durationMinutes;
            if (array_key_exists('mfd_date', $validated)) {
                $batch->mfd_date = $validated['mfd_date'];
            }
            if (array_key_exists('expiry_date', $validated)) {
                $batch->expiry_date = $validated['expiry_date'];
            }
            if (array_key_exists('processing_notes', $validated)) {
                $batch->processing_notes = $validated['processing_notes'];
            }

            // Update quality fields per product stream
            $qualityById = collect($validated['items'] ?? [])->keyBy('id');
            $items = $batch->items;

            foreach ($items as $item) {
                $q = $qualityById->get($item->id);
                if ($q) {
                    if (array_key_exists('batch_code', $q) && trim((string) $q['batch_code']) !== '') {
                        $item->batch_code = strtoupper(trim((string) $q['batch_code']));
                    }
                    $item->quality_grade = isset($q['quality_grade']) && trim((string) $q['quality_grade']) !== ''
                        ? trim((string) $q['quality_grade'])
                        : null;
                    $item->quality_notes = isset($q['quality_notes']) && trim((string) $q['quality_notes']) !== ''
                        ? trim((string) $q['quality_notes'])
                        : null;
                    $item->save();
                }
            }

            // Recompute overhead allocation & cost/kg safely without touching stock quantities if completed
            if ($batch->status === 'completed' && (float) $batch->other_overheads_cost !== $overheads) {
                $batch->other_overheads_cost = $overheads;
                $totalYield = (float) $batch->dehydrated_yield_kg;
                if ($totalYield > 0) {
                    $batch->cost_per_dried_kg = round(((float) $batch->raw_material_cost + $overheads) / $totalYield, 2);
                }

                $this->recalculateCompletedItemCosts($batch, $overheads);
            } else {
                $batch->other_overheads_cost = $overheads;
            }

            $batch->save();

            return $batch->fresh(self::BATCH_RELATIONS);
        });

        return response()->json([
            'success' => true,
            'message' => "Batch {$updatedBatch->batch_code} details updated successfully.",
            'batch' => $updatedBatch,
        ]);
    }

    /**
     * Core Dehydration Transformation (supports multi-material streams packaged separately without mixing):
     * Record dehydrated yield (kg) & quality per stream, compute shrinkage % and unit costs,
     * distribute each stream's dried yield strictly into its own product's retail pouch variants,
     * atomically deduct raw stock and increment ready-to-sell shelf inventory.
     */
    public function packageAndComplete(Request $request, $id): JsonResponse
    {
        $batch = ProductionBatch::with(['product.variants', 'rawMaterial', 'items.product.variants', 'items.rawMaterial'])->findOrFail($id);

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

        // Ensure legacy single-item batches have a backing ProductionBatchItem row
        $batchItems = $batch->items;
        if ($batchItems->isEmpty()) {
            $legacyCode = !ProductionBatchItem::where('batch_code', $batch->batch_code)->exists()
                ? $batch->batch_code
                : DocumentNumberService::generateStreamBatchCode($batch->product, $batch->rawMaterial);
            $createdLegacyItem = $batch->items()->create([
                'batch_code' => $legacyCode,
                'raw_material_id' => $batch->raw_material_id,
                'product_id' => $batch->product_id,
                'raw_input_weight_kg' => $batch->raw_input_weight_kg,
                'raw_material_cost' => $batch->raw_material_cost,
                'allocated_overheads_cost' => $batch->other_overheads_cost,
            ]);
            $batchItems = collect([$createdLegacyItem->load(['product.variants', 'rawMaterial'])]);
        }

        $hasPerItemPayload = is_array($request->input('items')) && count($request->input('items')) > 0;

        if ($hasPerItemPayload) {
            $validated = $request->validate([
                'mfd_date' => 'required|date',
                'expiry_date' => 'required|date|after_or_equal:mfd_date',
                'started_at' => 'nullable|date',
                'completed_at' => 'nullable|date',
                'other_overheads_cost' => 'nullable|numeric|min:0',
                'processing_notes' => 'nullable|string',
                'items' => 'required|array|min:1',
                'items.*.id' => 'required|integer',
                'items.*.dehydrated_yield_kg' => 'required|numeric|min:0.01',
                'items.*.quality_grade' => 'nullable|string|max:50',
                'items.*.quality_notes' => 'nullable|string|max:1000',
                'items.*.packaging_items' => 'required|array|min:1',
                'items.*.packaging_items.*.product_variant_id' => 'required|exists:product_variants,id',
                'items.*.packaging_items.*.quantity_pouches_packed' => 'required|integer|min:1',
            ]);
            $inputItemsById = collect($validated['items'])->keyBy('id');
        } else {
            // Backward-compatible single-item completion payload
            if ($batchItems->count() > 1) {
                return response()->json([
                    'success' => false,
                    'message' => 'This multi-material batch requires separate yield and pouch allocations for each raw material/product stream.',
                ], 422);
            }

            $validated = $request->validate([
                'dehydrated_yield_kg' => 'required|numeric|min:0.01|max:' . $batch->raw_input_weight_kg,
                'mfd_date' => 'required|date',
                'expiry_date' => 'required|date|after_or_equal:mfd_date',
                'started_at' => 'nullable|date',
                'completed_at' => 'nullable|date',
                'other_overheads_cost' => 'nullable|numeric|min:0',
                'processing_notes' => 'nullable|string',
                'quality_grade' => 'nullable|string|max:50',
                'quality_notes' => 'nullable|string|max:1000',
                'packaging_items' => 'required|array|min:1',
                'packaging_items.*.product_variant_id' => 'required|exists:product_variants,id',
                'packaging_items.*.quantity_pouches_packed' => 'required|integer|min:1',
            ]);

            $onlyItem = $batchItems->first();
            $inputItemsById = collect([
                $onlyItem->id => [
                    'id' => $onlyItem->id,
                    'dehydrated_yield_kg' => $validated['dehydrated_yield_kg'],
                    'quality_grade' => $validated['quality_grade'] ?? $onlyItem->quality_grade,
                    'quality_notes' => $validated['quality_notes'] ?? $onlyItem->quality_notes,
                    'packaging_items' => $validated['packaging_items'],
                ],
            ]);
        }

        $totalOverheads = isset($validated['other_overheads_cost'])
            ? round((float) $validated['other_overheads_cost'], 2)
            : round((float) $batch->other_overheads_cost, 2);

        $startedAt = !empty($validated['started_at'])
            ? Carbon::parse($validated['started_at'])
            : ($batch->started_at ?? $batch->created_at ?? now());
        $completedAt = !empty($validated['completed_at'])
            ? Carbon::parse($validated['completed_at'])
            : now();

        if ($completedAt->lt($startedAt)) {
            return response()->json([
                'success' => false,
                'message' => 'Completion date & time cannot be earlier than started date & time.',
            ], 422);
        }

        $totalRawInputKg = max(0.01, (float) $batchItems->sum('raw_input_weight_kg'));
        $allocatedOverheadRunning = 0.0;
        $itemPlans = [];
        $totalYieldKg = 0.0;
        $totalBatchRawCost = 0.0;
        $totalAllocatedGramsAll = 0.0;
        $lastIndex = $batchItems->count() - 1;

        foreach ($batchItems->values() as $idx => $batchItem) {
            $itemInput = $inputItemsById->get($batchItem->id)
                ?? ($batchItems->count() === 1 ? $inputItemsById->get(0) : null);
            if (!$itemInput) {
                $prodName = $batchItem->product?->name ?? "Product #{$batchItem->product_id}";
                return response()->json([
                    'success' => false,
                    'message' => "Missing yield & packaging details for {$prodName}.",
                ], 422);
            }

            $itemRawKg = (float) $batchItem->raw_input_weight_kg;
            $itemYieldKg = round((float) $itemInput['dehydrated_yield_kg'], 2);

            if ($itemYieldKg <= 0 || $itemYieldKg > $itemRawKg) {
                $prodName = $batchItem->product?->name ?? "Product #{$batchItem->product_id}";
                return response()->json([
                    'success' => false,
                    'message' => "Dehydrated yield for {$prodName} ({$itemYieldKg} kg) must be between 0.01 kg and its fresh input weight ({$itemRawKg} kg).",
                ], 422);
            }

            if ($idx === $lastIndex) {
                $itemOverhead = round(max(0, $totalOverheads - $allocatedOverheadRunning), 2);
            } else {
                $itemOverhead = round($totalOverheads * ($itemRawKg / $totalRawInputKg), 2);
                $allocatedOverheadRunning += $itemOverhead;
            }

            $itemYieldPct = round(($itemYieldKg / max(0.01, $itemRawKg)) * 100, 2);
            $itemShrinkPct = round(100 - $itemYieldPct, 2);
            $itemRawCost = (float) $batchItem->raw_material_cost;
            $itemTotalCost = round($itemRawCost + $itemOverhead, 2);
            $itemCostPerDriedKg = round($itemTotalCost / $itemYieldKg, 2);
            $itemYieldGrams = $itemYieldKg * 1000;

            $itemPackagingPayload = [];
            $itemAllocatedGrams = 0.0;

            foreach ($itemInput['packaging_items'] as $packRow) {
                $variant = ProductVariant::findOrFail($packRow['product_variant_id']);

                // Strictly keep products separate — never allow packaging another product's pouches under this stream
                if ((int) $variant->product_id !== (int) $batchItem->product_id) {
                    $prodName = $batchItem->product?->name ?? "Product #{$batchItem->product_id}";
                    return response()->json([
                        'success' => false,
                        'message' => "Variant {$variant->sku} does not belong to {$prodName}. Each raw material stream must pack into its own product pouches.",
                    ], 422);
                }

                $qtyPacked = (int) $packRow['quantity_pouches_packed'];
                $pouchGrams = (int) $variant->weight_grams;
                $gramsAllocated = $qtyPacked * $pouchGrams;
                $unitCost = round(($pouchGrams / 1000) * $itemCostPerDriedKg, 2);

                $itemPackagingPayload[] = [
                    'product_variant' => $variant,
                    'pouch_size_grams' => $pouchGrams,
                    'quantity_pouches_packed' => $qtyPacked,
                    'total_grams_allocated' => $gramsAllocated,
                    'unit_cost_allocated' => $unitCost,
                ];

                $itemAllocatedGrams += $gramsAllocated;
            }

            if ($itemAllocatedGrams > $itemYieldGrams) {
                $prodName = $batchItem->product?->name ?? "Product #{$batchItem->product_id}";
                return response()->json([
                    'success' => false,
                    'message' => "Packaged weight for {$prodName} ({$itemAllocatedGrams}g) exceeds its dehydrated yield ({$itemYieldGrams}g).",
                ], 422);
            }

            $totalYieldKg += $itemYieldKg;
            $totalBatchRawCost += $itemRawCost;
            $totalAllocatedGramsAll += $itemAllocatedGrams;

            $itemPlans[] = [
                'model' => $batchItem,
                'yield_kg' => $itemYieldKg,
                'yield_pct' => $itemYieldPct,
                'shrink_pct' => $itemShrinkPct,
                'allocated_overhead' => $itemOverhead,
                'cost_per_dried_kg' => $itemCostPerDriedKg,
                'quality_grade' => isset($itemInput['quality_grade']) && trim((string) $itemInput['quality_grade']) !== ''
                    ? trim((string) $itemInput['quality_grade'])
                    : null,
                'quality_notes' => isset($itemInput['quality_notes']) && trim((string) $itemInput['quality_notes']) !== ''
                    ? trim((string) $itemInput['quality_notes'])
                    : null,
                'packaging' => $itemPackagingPayload,
            ];
        }

        $overallYieldPct = round(($totalYieldKg / $totalRawInputKg) * 100, 2);
        $overallShrinkPct = round(100 - $overallYieldPct, 2);
        $overallTotalCost = round($totalBatchRawCost + $totalOverheads, 2);
        $overallCostPerDriedKg = round($overallTotalCost / max(0.01, $totalYieldKg), 2);
        $durationMinutes = max(1, (int) $startedAt->diffInMinutes($completedAt));

        // Deduct raw stock aggregated per raw_material_id + finalize items + increment separate product pouch stocks
        $deductByRawId = [];
        foreach ($batchItems as $bi) {
            $rmId = (int) $bi->raw_material_id;
            $deductByRawId[$rmId] = ($deductByRawId[$rmId] ?? 0) + (float) $bi->raw_input_weight_kg;
        }

        $completedBatch = DB::transaction(function () use (
            $batch,
            $deductByRawId,
            $totalYieldKg,
            $overallYieldPct,
            $overallShrinkPct,
            $overallCostPerDriedKg,
            $totalOverheads,
            $startedAt,
            $completedAt,
            $durationMinutes,
            $validated,
            $itemPlans
        ) {
            foreach ($deductByRawId as $rmId => $deductKg) {
                $rawMaterial = RawMaterial::lockForUpdate()->findOrFail($rmId);
                $rawMaterial->current_stock_kg = max(0, (float) $rawMaterial->current_stock_kg - $deductKg);
                $rawMaterial->save();
            }

            $batch->update([
                'dehydrated_yield_kg' => round($totalYieldKg, 2),
                'yield_percentage' => $overallYieldPct,
                'shrinkage_percentage' => $overallShrinkPct,
                'cost_per_dried_kg' => $overallCostPerDriedKg,
                'other_overheads_cost' => $totalOverheads,
                'started_at' => $startedAt,
                'completed_at' => $completedAt,
                'drying_duration_minutes' => $durationMinutes,
                'mfd_date' => $validated['mfd_date'],
                'expiry_date' => $validated['expiry_date'],
                'processing_notes' => $validated['processing_notes'] ?? $batch->processing_notes,
                'status' => 'completed',
            ]);

            $batch->packagingItems()->delete();
            $touchedProductIds = [];

            foreach ($itemPlans as $plan) {
                /** @var ProductionBatchItem $itemModel */
                $itemModel = $plan['model'];
                $itemModel->update([
                    'allocated_overheads_cost' => $plan['allocated_overhead'],
                    'dehydrated_yield_kg' => $plan['yield_kg'],
                    'yield_percentage' => $plan['yield_pct'],
                    'shrinkage_percentage' => $plan['shrink_pct'],
                    'cost_per_dried_kg' => $plan['cost_per_dried_kg'],
                    'quality_grade' => $plan['quality_grade'],
                    'quality_notes' => $plan['quality_notes'],
                ]);

                foreach ($plan['packaging'] as $pack) {
                    BatchPackagingItem::create([
                        'production_batch_id' => $batch->id,
                        'production_batch_item_id' => $itemModel->id,
                        'product_variant_id' => $pack['product_variant']->id,
                        'pouch_size_grams' => $pack['pouch_size_grams'],
                        'quantity_pouches_packed' => $pack['quantity_pouches_packed'],
                        'total_grams_allocated' => $pack['total_grams_allocated'],
                        'unit_cost_allocated' => $pack['unit_cost_allocated'],
                    ]);

                    $variant = ProductVariant::lockForUpdate()->findOrFail($pack['product_variant']->id);
                    $variant->cost_price = $pack['unit_cost_allocated'];
                    \App\Services\InventoryLedgerService::adjustStock(
                        $variant,
                        (int) $pack['quantity_pouches_packed'],
                        'batch_packaging',
                        [
                            'reference_type' => 'production_batch',
                            'reference_id' => $batch->id,
                            'reference_label' => $itemModel->batch_code ?: $batch->batch_code,
                            'notes' => "Packed {$pack['quantity_pouches_packed']} × {$pack['pouch_size_grams']}g pouches from dehydration batch.",
                        ]
                    );
                }

                $touchedProductIds[$itemModel->product_id] = true;
            }

            foreach (array_keys($touchedProductIds) as $pid) {
                $product = Product::find($pid);
                if ($product) {
                    $product->syncBasePrice();
                }
            }

            return $batch->fresh(self::BATCH_RELATIONS);
        });

        $totalYieldGramsAll = round($totalYieldKg * 1000, 2);
        $leftoverGrams = round($totalYieldGramsAll - $totalAllocatedGramsAll, 2);

        return response()->json([
            'success' => true,
            'message' => "Batch {$completedBatch->batch_code} packaged successfully! Separate product pouch inventories incremented.",
            'batch' => $completedBatch,
            'metrics' => [
                'raw_input_kg' => (float) $batch->raw_input_weight_kg,
                'dehydrated_yield_kg' => round($totalYieldKg, 2),
                'shrinkage_percentage' => $overallShrinkPct . '%',
                'yield_percentage' => $overallYieldPct . '%',
                'cost_per_dried_kg' => '₹' . number_format($overallCostPerDriedKg, 2),
                'total_grams_packaged' => $totalAllocatedGramsAll . 'g',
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
        $batch->items()->delete();
        $batch->delete();

        return response()->json([
            'success' => true,
            'message' => 'Dehydration batch deleted successfully.',
        ]);
    }

    /**
     * Recompute overhead shares & unit cost per kg/pouch when overheads are edited on a completed batch.
     */
    private function recalculateCompletedItemCosts(ProductionBatch $batch, float $totalOverheads): void
    {
        $items = $batch->items()->with('packagingItems')->get();
        if ($items->isEmpty()) {
            return;
        }

        $totalRawKg = max(0.01, (float) $items->sum('raw_input_weight_kg'));
        $runningOverhead = 0.0;
        $lastIdx = $items->count() - 1;

        foreach ($items->values() as $idx => $item) {
            $itemRawKg = (float) $item->raw_input_weight_kg;
            $itemOverhead = $idx === $lastIdx
                ? round(max(0, $totalOverheads - $runningOverhead), 2)
                : round($totalOverheads * ($itemRawKg / $totalRawKg), 2);
            if ($idx < $lastIdx) {
                $runningOverhead += $itemOverhead;
            }

            $itemYield = (float) $item->dehydrated_yield_kg;
            $costPerDriedKg = $itemYield > 0
                ? round(((float) $item->raw_material_cost + $itemOverhead) / $itemYield, 2)
                : 0.0;

            $item->update([
                'allocated_overheads_cost' => $itemOverhead,
                'cost_per_dried_kg' => $costPerDriedKg,
            ]);

            foreach ($item->packagingItems as $pack) {
                $pack->update([
                    'unit_cost_allocated' => round(((int) $pack->pouch_size_grams / 1000) * $costPerDriedKg, 2),
                ]);
            }
        }
    }
}
