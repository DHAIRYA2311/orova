<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\InventoryMovement;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Services\InventoryLedgerService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class AdminProductController extends Controller
{
    /**
     * List all products with variant counts and shelf stock levels.
     */
    public function index(Request $request)
    {
        $query = Product::with(['category', 'variants']);

        if ($search = $request->input('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('display_name', 'like', "%{$search}%")
                  ->orWhere('product_code', 'like', "%{$search}%");
            });
        }

        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }

        return response()->json($query->orderBy('created_at', 'desc')->paginate($request->integer('per_page', 15)));
    }

    /**
     * Create a new product with all basic info, specifications & variants.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'display_name' => 'nullable|string|max:255',
            'product_code' => 'nullable|string|max:100',
            'slug' => 'nullable|string|max:255|unique:products,slug',
            'category_id' => 'nullable|exists:categories,id',
            'subcategory' => 'nullable|string|max:255',
            'short_description' => 'nullable|string',
            'description' => 'nullable|string',
            'product_form' => 'nullable|string|max:100',
            'processing_method' => 'nullable|string|max:100',
            'origin' => 'nullable|string|max:100',
            'storage_instructions' => 'nullable|string',
            'shelf_life' => 'nullable|string|max:255',
            'allergen_info' => 'nullable|string',
            'fssai_details' => 'nullable|string',
            'ingredients' => 'nullable',
            'nutritional_facts' => 'nullable',
            'rehydration_guide' => 'nullable|string',
            'primary_image' => 'nullable|string',
            'gallery_images' => 'nullable|array',
            'status' => 'nullable|string',
            'is_featured' => 'boolean',
            'base_price' => 'nullable|numeric|min:0',
            'collection_ids' => 'nullable|array',
            'collection_ids.*' => 'exists:collections,id',
            'variants' => 'nullable|array',
            'variants.*.name' => 'required|string',
            'variants.*.weight_grams' => 'required|integer|min:1',
            'variants.*.sku' => 'nullable|string',
            'variants.*.barcode' => 'nullable|string',
            'variants.*.hsn_code' => 'nullable|string',
            'variants.*.tax_rate' => 'nullable|numeric',
            'variants.*.packaging_type' => 'nullable|string',
            'variants.*.mrp' => 'nullable|numeric|min:0',
            'variants.*.selling_price' => 'nullable|numeric|min:0',
            'variants.*.cost_price' => 'nullable|numeric|min:0',
            'variants.*.stock_quantity' => 'nullable|integer|min:0',
            'variants.*.is_active' => 'nullable|boolean',
        ]);

        if (empty($validated['slug'])) {
            $baseSlug = Str::slug($validated['name']);
            $slug = $baseSlug;
            $counter = 1;
            while (Product::where('slug', $slug)->exists()) {
                $slug = "{$baseSlug}-{$counter}";
                $counter++;
            }
            $validated['slug'] = $slug;
        }
        if (empty($validated['display_name'])) {
            $validated['display_name'] = $validated['name'];
        }

        // Standardize status
        $statusInput = $validated['status'] ?? 'active';
        if ($statusInput === 'active') {
            $validated['status'] = 'published';
        } elseif ($statusInput === 'inactive') {
            $validated['status'] = 'archived';
        }

        if (empty($validated['product_code'])) {
            $validated['product_code'] = \App\Services\DocumentNumberService::generateProductCode($validated['name']);
        }

        $product = Product::create($validated);

        if (!empty($validated['collection_ids'])) {
            $product->collections()->sync($validated['collection_ids']);
        }

        if (!empty($validated['variants'])) {
            foreach ($validated['variants'] as $vData) {
                if (empty($vData['sku'])) {
                    $vData['sku'] = \App\Services\DocumentNumberService::generateSku(
                        $product,
                        (int) ($vData['weight_grams'] ?? 100),
                        $vData['name'] ?? null
                    );
                } else {
                    $origSku = $vData['sku'];
                    $vSku = $origSku;
                    $sCount = 1;
                    while (ProductVariant::where('sku', $vSku)->exists()) {
                        $vSku = "{$origSku}-{$sCount}";
                        $sCount++;
                    }
                    $vData['sku'] = $vSku;
                }
                $vData['mrp'] = !empty($vData['mrp']) ? (float)$vData['mrp'] : 0;
                $vData['selling_price'] = !empty($vData['selling_price']) ? (float)$vData['selling_price'] : 0;
                $vData['cost_price'] = !empty($vData['cost_price']) ? (float)$vData['cost_price'] : 0;
                $vData['stock_quantity'] = !empty($vData['stock_quantity']) ? (int)$vData['stock_quantity'] : 0;
                $product->variants()->create($vData);
            }
            $product->syncBasePrice();
        }

        return response()->json($product->load(['category', 'collections', 'variants']), 201);
    }

    /**
     * Get single product details.
     */
    public function show($id)
    {
        $product = Product::with(['category', 'collections', 'variants'])->findOrFail($id);
        return response()->json($product);
    }

    /**
     * Update product details.
     */
    public function update(Request $request, $id)
    {
        $product = Product::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'display_name' => 'nullable|string|max:255',
            'product_code' => 'nullable|string|max:100',
            'slug' => "sometimes|required|string|max:255|unique:products,slug,{$id}",
            'category_id' => 'nullable|exists:categories,id',
            'subcategory' => 'nullable|string|max:255',
            'short_description' => 'nullable|string',
            'description' => 'nullable|string',
            'product_form' => 'nullable|string|max:100',
            'processing_method' => 'nullable|string|max:100',
            'origin' => 'nullable|string|max:100',
            'storage_instructions' => 'nullable|string',
            'shelf_life' => 'nullable|string|max:255',
            'allergen_info' => 'nullable|string',
            'fssai_details' => 'nullable|string',
            'ingredients' => 'nullable',
            'nutritional_facts' => 'nullable',
            'rehydration_guide' => 'nullable|string',
            'primary_image' => 'nullable|string',
            'gallery_images' => 'nullable|array',
            'status' => 'nullable|string',
            'is_featured' => 'boolean',
            'collection_ids' => 'nullable|array',
            'collection_ids.*' => 'exists:collections,id',
        ]);

        if (isset($validated['status'])) {
            if ($validated['status'] === 'active') {
                $validated['status'] = 'published';
            } elseif ($validated['status'] === 'inactive') {
                $validated['status'] = 'archived';
            }
        }

        $product->update($validated);

        if (isset($validated['collection_ids'])) {
            $product->collections()->sync($validated['collection_ids']);
        }

        return response()->json($product->load(['category', 'collections', 'variants']));
    }

    /**
     * Delete product and its variants.
     */
    public function destroy($id)
    {
        $product = Product::findOrFail($id);
        $product->delete();
        return response()->json(['message' => 'Product deleted successfully']);
    }

    /**
     * Add a pouch variant to an existing product.
     */
    public function storeVariant(Request $request, $productId)
    {
        $product = Product::findOrFail($productId);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'weight_grams' => 'required|integer|min:1',
            'sku' => 'nullable|string|unique:product_variants,sku',
            'barcode' => 'nullable|string',
            'hsn_code' => 'nullable|string',
            'tax_rate' => 'nullable|numeric',
            'packaging_type' => 'nullable|string',
            'mrp' => 'required|numeric|min:0',
            'selling_price' => 'required|numeric|min:0',
            'cost_price' => 'nullable|numeric|min:0',
            'stock_quantity' => 'nullable|integer|min:0',
            'low_stock_threshold' => 'nullable|integer|min:0',
            'is_active' => 'nullable|boolean',
        ]);

        if (empty($validated['sku'])) {
            $validated['sku'] = \App\Services\DocumentNumberService::generateSku(
                $product,
                (int) $validated['weight_grams'],
                $validated['name']
            );
        }

        $variant = $product->variants()->create($validated);
        $product->syncBasePrice();

        return response()->json($variant, 201);
    }

    /**
     * Update an individual pouch variant.
     */
    public function updateVariant(Request $request, $variantId)
    {
        $variant = ProductVariant::findOrFail($variantId);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'weight_grams' => 'sometimes|required|integer|min:1',
            'sku' => "sometimes|required|string|unique:product_variants,sku,{$variantId}",
            'barcode' => 'nullable|string',
            'hsn_code' => 'nullable|string',
            'tax_rate' => 'nullable|numeric',
            'packaging_type' => 'nullable|string',
            'mrp' => 'nullable|numeric|min:0',
            'selling_price' => 'nullable|numeric|min:0',
            'cost_price' => 'nullable|numeric|min:0',
            'stock_quantity' => 'nullable|integer|min:0',
            'low_stock_threshold' => 'nullable|integer|min:0',
            'is_active' => 'boolean',
        ]);

        if (array_key_exists('mrp', $validated)) {
            $validated['mrp'] = !empty($validated['mrp']) ? (float)$validated['mrp'] : 0;
        }
        if (array_key_exists('selling_price', $validated)) {
            $validated['selling_price'] = !empty($validated['selling_price']) ? (float)$validated['selling_price'] : 0;
        }

        $variant->update($validated);
        $variant->product->syncBasePrice();

        return response()->json($variant);
    }

    /**
     * Delete a variant.
     */
    public function destroyVariant($variantId)
    {
        $variant = ProductVariant::findOrFail($variantId);
        $product = $variant->product;
        $variant->delete();
        $product->syncBasePrice();

        return response()->json(['message' => 'Variant deleted successfully']);
    }

    /**
     * Quick adjust shelf stock quantity (and optional low stock threshold) of a variant.
     */
    public function updateStock(Request $request, $variantId)
    {
        $validated = $request->validate([
            'stock_quantity' => 'required|integer|min:0',
            'low_stock_threshold' => 'nullable|integer|min:0',
            'notes' => 'nullable|string|max:300',
        ]);

        $variant = ProductVariant::findOrFail($variantId);

        if (array_key_exists('low_stock_threshold', $validated) && $validated['low_stock_threshold'] !== null) {
            $variant->low_stock_threshold = (int) $validated['low_stock_threshold'];
        }

        InventoryLedgerService::setStock($variant, (int) $validated['stock_quantity'], 'manual_adjustment', [
            'notes' => $validated['notes'] ?? null,
        ]);

        return response()->json([
            'message' => 'Stock updated successfully',
            'variant' => $variant->fresh(),
        ]);
    }

    /**
     * Product-by-product Inventory & Variant Stock Overview.
     */
    public function inventoryOverview(Request $request)
    {
        $products = Product::with([
            'category',
            'variants',
            'productionBatches' => fn ($q) => $q->where('status', 'completed')->latest('completed_at')->take(1),
        ])->orderBy('name')->get();

        $totalSkus = 0;
        $totalPouches = 0;
        $totalWeightGrams = 0;
        $totalShelfValue = 0.0;
        $totalCostValue = 0.0;
        $lowStockCount = 0;
        $outOfStockCount = 0;
        $expiringSoonCount = 0;

        $now = now()->startOfDay();
        $expiryCutoff = now()->addDays(60)->endOfDay();

        $items = $products->map(function ($product) use (
            &$totalSkus,
            &$totalPouches,
            &$totalWeightGrams,
            &$totalShelfValue,
            &$totalCostValue,
            &$lowStockCount,
            &$outOfStockCount,
            &$expiringSoonCount,
            $now,
            $expiryCutoff
        ) {
            $latestBatch = $product->productionBatches->first();
            $isExpiringSoon = false;
            $isExpired = false;

            if ($latestBatch && $latestBatch->expiry_date) {
                if ($latestBatch->expiry_date->lt($now)) {
                    $isExpired = true;
                    $expiringSoonCount++;
                } elseif ($latestBatch->expiry_date->lte($expiryCutoff)) {
                    $isExpiringSoon = true;
                    $expiringSoonCount++;
                }
            }

            $productPouches = 0;
            $productGrams = 0;
            $productShelfValue = 0.0;
            $productCostValue = 0.0;
            $hasLowStock = false;
            $hasOutOfStock = false;

            $variants = $product->variants->map(function ($v) use (
                &$totalSkus,
                &$totalPouches,
                &$totalWeightGrams,
                &$totalShelfValue,
                &$totalCostValue,
                &$lowStockCount,
                &$outOfStockCount,
                &$productPouches,
                &$productGrams,
                &$productShelfValue,
                &$productCostValue,
                &$hasLowStock,
                &$hasOutOfStock
            ) {
                $qty = (int) $v->stock_quantity;
                $threshold = (int) ($v->low_stock_threshold ?? 10);
                $weight = (int) ($v->weight_grams ?? 0);
                $selling = (float) ($v->selling_price ?? 0);
                $cost = (float) ($v->cost_price ?? 0);

                $isOut = $qty <= 0;
                $isLow = $qty > 0 && $qty <= $threshold;

                $totalSkus++;
                $totalPouches += $qty;
                $totalWeightGrams += $qty * $weight;
                $totalShelfValue += $qty * $selling;
                $totalCostValue += $qty * $cost;

                if ($isOut) {
                    $outOfStockCount++;
                    $hasOutOfStock = true;
                } elseif ($isLow) {
                    $lowStockCount++;
                    $hasLowStock = true;
                }

                $productPouches += $qty;
                $productGrams += $qty * $weight;
                $productShelfValue += $qty * $selling;
                $productCostValue += $qty * $cost;

                return [
                    'id' => $v->id,
                    'name' => $v->name,
                    'sku' => $v->sku,
                    'weight_grams' => $weight,
                    'packaging_type' => $v->packaging_type,
                    'selling_price' => $selling,
                    'cost_price' => $cost,
                    'mrp' => (float) ($v->mrp ?? 0),
                    'stock_quantity' => $qty,
                    'low_stock_threshold' => $threshold,
                    'shelf_value' => round($qty * $selling, 2),
                    'stock_status' => $isOut ? 'out_of_stock' : ($isLow ? 'low_stock' : 'in_stock'),
                    'is_active' => (bool) $v->is_active,
                ];
            });

            $stockHealth = 'in_stock';
            if ($variants->isEmpty() || $productPouches === 0 || ($hasOutOfStock && $variants->every(fn ($v) => $v['stock_quantity'] === 0))) {
                $stockHealth = 'out_of_stock';
            } elseif ($hasOutOfStock || $hasLowStock) {
                $stockHealth = 'low_stock';
            }

            return [
                'id' => $product->id,
                'name' => $product->name,
                'display_name' => $product->display_name,
                'slug' => $product->slug,
                'product_code' => $product->product_code,
                'primary_image' => $product->primary_image,
                'status' => $product->status,
                'category' => $product->category ? [
                    'id' => $product->category->id,
                    'name' => $product->category->name,
                ] : null,
                'total_pouches' => $productPouches,
                'total_weight_kg' => round($productGrams / 1000, 2),
                'shelf_value' => round($productShelfValue, 2),
                'cost_value' => round($productCostValue, 2),
                'stock_health' => $stockHealth,
                'has_out_of_stock_variant' => $hasOutOfStock,
                'has_low_stock_variant' => $hasLowStock,
                'latest_batch' => $latestBatch ? [
                    'id' => $latestBatch->id,
                    'batch_code' => $latestBatch->batch_code,
                    'mfd_date' => $latestBatch->mfd_date?->format('Y-m-d'),
                    'expiry_date' => $latestBatch->expiry_date?->format('Y-m-d'),
                    'is_expiring_soon' => $isExpiringSoon,
                    'is_expired' => $isExpired,
                ] : null,
                'variants' => $variants,
            ];
        });

        $returnedRestocked = 0;
        $returnedDamaged = 0;
        if (Schema::hasTable('inventory_movements')) {
            $returnedRestocked = (int) InventoryMovement::where('movement_type', 'order_return_restock')->sum('quantity_change');
            $returnedDamaged = (int) InventoryMovement::where('movement_type', 'order_return_damaged')->sum('damaged_quantity');
        }

        return response()->json([
            'success' => true,
            'summary' => [
                'total_products' => $products->count(),
                'total_skus' => $totalSkus,
                'total_pouches' => $totalPouches,
                'total_stock_kg' => round($totalWeightGrams / 1000, 2),
                'total_shelf_value' => round($totalShelfValue, 2),
                'total_cost_value' => round($totalCostValue, 2),
                'low_stock_skus' => $lowStockCount,
                'out_of_stock_skus' => $outOfStockCount,
                'expiring_soon_products' => $expiringSoonCount,
                'returned_restocked_pouches' => $returnedRestocked,
                'returned_damaged_pouches' => $returnedDamaged,
            ],
            'products' => $items,
        ]);
    }

    /**
     * Paginated Inventory Stock Movement Ledger (restocks, damaged write-offs, sales deductions, manual adjustments, batch packs).
     */
    public function inventoryMovements(Request $request)
    {
        if (! Schema::hasTable('inventory_movements')) {
            return response()->json([
                'movements' => [],
                'summary' => ['total_restocked' => 0, 'total_damaged' => 0],
            ]);
        }

        $query = InventoryMovement::with([
            'product:id,name,product_code',
            'variant:id,product_id,name,sku,weight_grams',
            'user:id,name',
        ])->orderBy('id', 'desc');

        if ($type = $request->query('movement_type')) {
            if ($type !== 'all') {
                $query->where('movement_type', $type);
            }
        }
        if ($variantId = $request->query('variant_id')) {
            $query->where('product_variant_id', (int) $variantId);
        }
        if ($productId = $request->query('product_id')) {
            $query->where('product_id', (int) $productId);
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('reference_label', 'like', "%{$search}%")
                  ->orWhere('notes', 'like', "%{$search}%")
                  ->orWhereHas('variant', fn ($vq) => $vq->where('sku', 'like', "%{$search}%")->orWhere('name', 'like', "%{$search}%"))
                  ->orWhereHas('product', fn ($pq) => $pq->where('name', 'like', "%{$search}%"));
            });
        }

        $perPage = min(100, max(10, $request->integer('per_page', 40)));
        $movements = $query->paginate($perPage);

        return response()->json([
            'movements' => $movements,
            'summary' => [
                'total_restocked' => (int) InventoryMovement::where('movement_type', 'order_return_restock')->sum('quantity_change'),
                'total_damaged' => (int) InventoryMovement::where('movement_type', 'order_return_damaged')->sum('damaged_quantity'),
                'total_cancelled_restocked' => (int) InventoryMovement::where('movement_type', 'order_cancelled')->sum('quantity_change'),
            ],
        ]);
    }

    /**
     * Upload single or multiple product images.
     */
    public function uploadMedia(Request $request)
    {
        $request->validate([
            'image' => 'nullable|file|image|mimes:jpeg,png,jpg,webp,svg,gif|max:10240',
            'images' => 'nullable|array',
            'images.*' => 'file|image|mimes:jpeg,png,jpg,webp,svg,gif|max:10240',
        ]);

        $uploaded = [];

        if ($request->hasFile('image')) {
            $file = $request->file('image');
            $stored = \App\Services\ImageOptimizationService::storeOptimized($file, 'products', '', 1200, 84);
            return response()->json([
                'url' => $stored['url'],
                'path' => $stored['path'],
                'name' => $file->getClientOriginalName(),
                'size' => $stored['size'],
            ]);
        }

        if ($request->hasFile('images')) {
            foreach ($request->file('images') as $file) {
                $stored = \App\Services\ImageOptimizationService::storeOptimized($file, 'products', '', 1200, 84);
                $uploaded[] = [
                    'url' => $stored['url'],
                    'path' => $stored['path'],
                    'name' => $file->getClientOriginalName(),
                    'size' => $stored['size'],
                ];
            }
            return response()->json([
                'images' => $uploaded,
            ]);
        }

        return response()->json(['message' => 'No files were uploaded.'], 400);
    }
}
