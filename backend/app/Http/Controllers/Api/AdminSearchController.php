<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductionBatch;
use App\Models\ProductVariant;
use App\Models\RawMaterial;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminSearchController extends Controller
{
    /**
     * Global Admin Command Search across Products, SKUs, Orders,
     * Invoices, Customers (Name/Phone), Raw Materials & Batches.
     */
    public function search(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));

        if ($q === '') {
            return response()->json([
                'success' => true,
                'query' => '',
                'results' => [
                    'products' => [],
                    'skus' => [],
                    'orders' => [],
                    'customers' => [],
                    'raw_materials' => [],
                    'batches' => [],
                ],
                'total' => 0,
            ]);
        }

        $like = "%{$q}%";

        // Invoice prefix/suffix from Brand Settings for matching Invoice No searches
        $invoicePrefix = (string) Setting::get('invoice_prefix', 'ORO-INV-');
        $invoiceSuffix = (string) Setting::get('invoice_fiscal_suffix', '');

        // Normalize potential invoice string (e.g. "ORO-INV-202611-0001/2026-27" -> "202611-0001")
        $normalizedOrderCore = $q;
        if ($invoicePrefix !== '' && stripos($normalizedOrderCore, $invoicePrefix) === 0) {
            $normalizedOrderCore = substr($normalizedOrderCore, strlen($invoicePrefix));
        }
        if ($invoiceSuffix !== '' && str_ends_with(strtolower($normalizedOrderCore), strtolower($invoiceSuffix))) {
            $normalizedOrderCore = substr($normalizedOrderCore, 0, -strlen($invoiceSuffix));
        }
        $normalizedOrderCore = trim(str_ireplace(['ORO-INV-', 'INV-', 'ORO-ORD-'], '', $normalizedOrderCore));
        $coreLike = $normalizedOrderCore !== '' ? "%{$normalizedOrderCore}%" : $like;
        $isInvoicePrefixOnly = $normalizedOrderCore === '' && (
            ($invoicePrefix !== '' && stripos($invoicePrefix, $q) !== false) ||
            stripos('ORO-INV-', $q) !== false ||
            stripos('INV-', $q) !== false
        );

        // 1. Products (Name, Display Name, Code)
        $products = Product::with(['category:id,name', 'variants:id,product_id,stock_quantity'])
            ->where(function ($query) use ($like) {
                $query->where('name', 'like', $like)
                    ->orWhere('display_name', 'like', $like)
                    ->orWhere('product_code', 'like', $like)
                    ->orWhere('subcategory', 'like', $like);
            })
            ->orderBy('name')
            ->limit(6)
            ->get()
            ->map(function ($p) {
                $totalStock = $p->variants->sum('stock_quantity');
                return [
                    'id' => $p->id,
                    'type' => 'product',
                    'title' => $p->display_name ?: $p->name,
                    'subtitle' => trim(($p->product_code ?: 'NO-CODE') . ' • ' . ($p->category?->name ?? 'Catalog') . ' • ' . $p->variants->count() . ' variants'),
                    'badge' => "{$totalStock} pouches",
                    'href' => "/admin/products/{$p->id}",
                ];
            })
            ->values();

        // 2. SKUs & Variants (SKU, Barcode, Variant Name)
        $skus = ProductVariant::with('product:id,name,display_name')
            ->where(function ($query) use ($like) {
                $query->where('sku', 'like', $like)
                    ->orWhere('barcode', 'like', $like)
                    ->orWhere('name', 'like', $like);
            })
            ->orderBy('sku')
            ->limit(6)
            ->get()
            ->map(function ($v) {
                $prodName = $v->product ? ($v->product->display_name ?: $v->product->name) : 'Product';
                return [
                    'id' => $v->id,
                    'type' => 'sku',
                    'title' => $v->sku,
                    'subtitle' => "{$prodName} — {$v->name}" . ($v->barcode ? " • Barcode: {$v->barcode}" : ''),
                    'badge' => "₹" . number_format((float) $v->selling_price, 0) . " • {$v->stock_quantity} pcs",
                    'href' => "/admin/products/{$v->product_id}",
                ];
            })
            ->values();

        // 3. Orders & Invoices (Order ID, Invoice No, AWB, UTR, Customer Phone/Name)
        $ordersQuery = Order::query();
        if (!$isInvoicePrefixOnly) {
            $ordersQuery->where(function ($query) use ($like, $coreLike) {
                $query->where('order_number', 'like', $like)
                    ->orWhere('order_number', 'like', $coreLike)
                    ->orWhere('external_order_id', 'like', $like)
                    ->orWhere('tracking_number', 'like', $like)
                    ->orWhere('payment_reference_id', 'like', $like)
                    ->orWhere('customer_name', 'like', $like)
                    ->orWhere('customer_phone', 'like', $like);
            });
        }
        $orders = $ordersQuery
            ->latest('id')
            ->limit(8)
            ->get()
            ->map(function ($o) {
                $invoiceNo = \App\Services\DocumentNumberService::renderPattern(
                    \App\Services\DocumentNumberService::getPattern('invoice_id_pattern'),
                    ['date' => $o->created_at, 'seq' => $o->id]
                );
                $extTag = $o->external_order_id ? " • Flipkart: {$o->external_order_id}" : '';
                return [
                    'id' => $o->id,
                    'type' => 'order',
                    'title' => "{$o->order_number}  •  {$invoiceNo}",
                    'subtitle' => "{$o->customer_name} • {$o->customer_phone} • ₹" . number_format((float) $o->total_amount, 2) . $extTag . ($o->tracking_number ? " • AWB: {$o->tracking_number}" : ''),
                    'badge' => str_replace('_', ' ', ucfirst($o->status)),
                    'href' => "/admin/orders/{$o->id}",
                ];
            })
            ->values();

        // 4. Customers (Name, Phone, Email across Registered Users & Orders)
        $customersMap = [];
        $registeredUsers = User::where('role', User::ROLE_CUSTOMER)
            ->where(function ($query) use ($like) {
                $query->where('name', 'like', $like)
                    ->orWhere('phone', 'like', $like)
                    ->orWhere('email', 'like', $like)
                    ->orWhere('customer_code', 'like', $like);
            })
            ->limit(6)
            ->get();

        foreach ($registeredUsers as $u) {
            $key = strtolower(trim($u->phone ?: $u->email ?: $u->name));
            $customersMap[$key] = [
                'id' => "user-{$u->id}",
                'type' => 'customer',
                'title' => trim($u->name . ($u->customer_code ? " ({$u->customer_code})" : '')),
                'subtitle' => trim(($u->phone ?: 'No phone') . ' • ' . ($u->email ?: 'No email')),
                'badge' => $u->customer_code ?: 'Registered',
                'search_term' => $u->customer_code ?: ($u->phone ?: $u->name),
                'href' => '/admin/customers?search=' . urlencode($u->customer_code ?: ($u->phone ?: $u->name)),
            ];
        }

        $guestOrders = Order::where(function ($query) use ($like) {
            $query->where('customer_name', 'like', $like)
                ->orWhere('customer_phone', 'like', $like)
                ->orWhere('customer_email', 'like', $like);
        })
            ->latest('id')
            ->limit(8)
            ->get();

        foreach ($guestOrders as $go) {
            $key = strtolower(trim($go->customer_phone ?: $go->customer_email ?: $go->customer_name));
            if (!isset($customersMap[$key]) && count($customersMap) < 6) {
                $customersMap[$key] = [
                    'id' => "order-cust-{$go->id}",
                    'type' => 'customer',
                    'title' => $go->customer_name,
                    'subtitle' => trim(($go->customer_phone ?: 'No phone') . ' • ' . ($go->shipping_city ?: 'Customer')),
                    'badge' => 'Order Buyer',
                    'search_term' => $go->customer_phone ?: $go->customer_name,
                    'href' => '/admin/customers?search=' . urlencode($go->customer_phone ?: $go->customer_name),
                ];
            }
        }
        $customers = array_values($customersMap);

        // 5. Raw Materials (Name, Category)
        $rawMaterials = RawMaterial::where(function ($query) use ($like) {
            $query->where('name', 'like', $like)
                ->orWhere('category', 'like', $like);
        })
            ->orderBy('name')
            ->limit(6)
            ->get()
            ->map(function ($m) {
                return [
                    'id' => $m->id,
                    'type' => 'raw_material',
                    'title' => $m->name,
                    'subtitle' => "{$m->category} • Avg ₹" . number_format((float) $m->average_cost_per_kg, 2) . "/kg",
                    'badge' => "{$m->current_stock_kg} {$m->unit}",
                    'href' => '/admin/inventory/raw-materials?search=' . urlencode($m->name),
                ];
            })
            ->values();

        // 6. Production / Dehydration Batches (Batch Code, Machine, Product, Raw Material)
        $batches = ProductionBatch::with(['product:id,name,display_name', 'rawMaterial:id,name', 'items.product:id,name,display_name', 'items.rawMaterial:id,name'])
            ->where(function ($query) use ($like) {
                $query->where('batch_code', 'like', $like)
                    ->orWhere('dehydrator_machine_id', 'like', $like)
                    ->orWhereHas('product', fn ($pq) => $pq->where('name', 'like', $like)->orWhere('display_name', 'like', $like))
                    ->orWhereHas('rawMaterial', fn ($rq) => $rq->where('name', 'like', $like))
                    ->orWhereHas('items', fn ($iq) => $iq->where('batch_code', 'like', $like))
                    ->orWhereHas('items.product', fn ($pq) => $pq->where('name', 'like', $like)->orWhere('display_name', 'like', $like))
                    ->orWhereHas('items.rawMaterial', fn ($rq) => $rq->where('name', 'like', $like));
            })
            ->latest('id')
            ->limit(6)
            ->get()
            ->map(function ($b) {
                $prod = $b->items && $b->items->count() > 1
                    ? $b->items->map(fn ($it) => $it->product?->display_name ?: $it->product?->name)->filter()->implode(', ')
                    : ($b->product ? ($b->product->display_name ?: $b->product->name) : 'Product');
                $raw = $b->items && $b->items->count() > 1
                    ? $b->items->map(fn ($it) => $it->rawMaterial?->name)->filter()->implode(', ')
                    : ($b->rawMaterial ? $b->rawMaterial->name : 'Raw');
                return [
                    'id' => $b->id,
                    'type' => 'batch',
                    'title' => $b->batch_code,
                    'subtitle' => "{$prod} ({$raw}) • {$b->raw_input_weight_kg} kg in → {$b->dehydrated_yield_kg} kg dried",
                    'badge' => str_replace('_', ' ', ucfirst($b->status)),
                    'href' => '/admin/inventory/batches?search=' . urlencode($b->batch_code),
                ];
            })
            ->values();

        $total = $products->count()
            + $skus->count()
            + $orders->count()
            + count($customers)
            + $rawMaterials->count()
            + $batches->count();

        return response()->json([
            'success' => true,
            'query' => $q,
            'results' => [
                'products' => $products,
                'skus' => $skus,
                'orders' => $orders,
                'customers' => $customers,
                'raw_materials' => $rawMaterials,
                'batches' => $batches,
            ],
            'total' => $total,
        ]);
    }
}
