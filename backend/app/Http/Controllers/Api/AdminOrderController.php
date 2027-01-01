<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderDocument;
use App\Models\OrderItem;
use App\Models\ProductVariant;
use App\Services\FlipkartPdfService;
use App\Services\InventoryLedgerService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class AdminOrderController extends Controller
{
    /**
     * Get paginated orders list with status tabs & KPI metrics
     */
    public function index(Request $request)
    {
        $status = $request->query('status', 'all');
        $source = $request->query('source', '');
        $search = $request->query('search', '');
        $paymentStatus = $request->query('payment_status', '');
        $callVerified = $request->query('call_verified', '');
        $perPage = intval($request->query('per_page', 20));

        $query = Order::with(['items.product', 'items.variant', 'callVerifier:id,name', 'paymentVerifier:id,name', 'returnProcessor:id,name']);

        // Filter by Order Lifecycle Status
        if ($status && $status !== 'all') {
            $query->where('status', $status);
        }

        // Filter by Channel Source (web_store | flipkart | b2b_manual | phone | whatsapp)
        if ($source && $source !== 'all') {
            $query->where('source', $source);
        }

        // Filter by Payment Status
        if ($paymentStatus) {
            $query->where('payment_status', $paymentStatus);
        }

        // Filter by Call Verification Status
        if ($callVerified !== '') {
            $query->where('call_verified', filter_var($callVerified, FILTER_VALIDATE_BOOLEAN));
        }

        // Search Filter
        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('order_number', 'LIKE', "%{$search}%")
                  ->orWhere('external_order_id', 'LIKE', "%{$search}%")
                  ->orWhere('tracking_number', 'LIKE', "%{$search}%")
                  ->orWhere('customer_name', 'LIKE', "%{$search}%")
                  ->orWhere('customer_phone', 'LIKE', "%{$search}%")
                  ->orWhere('customer_email', 'LIKE', "%{$search}%")
                  ->orWhere('shipping_city', 'LIKE', "%{$search}%")
                  ->orWhere('payment_reference_id', 'LIKE', "%{$search}%");
            });
        }

        $orders = $query->orderBy('id', 'desc')->paginate($perPage);

        // Overall Lifecycle Metrics in a single aggregate SQL round-trip
        $todayStr = now()->startOfDay()->format('Y-m-d H:i:s');
        $agg = DB::table('orders')
            ->selectRaw("
                COUNT(*) as total_orders,
                SUM(CASE WHEN status = 'pending_verification' THEN 1 ELSE 0 END) as pending_verification,
                SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) as confirmed,
                SUM(CASE WHEN status = 'packed' THEN 1 ELSE 0 END) as packed,
                SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END) as shipped,
                SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) as delivered,
                SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled,
                SUM(CASE WHEN status = 'returned' THEN 1 ELSE 0 END) as returned,
                SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as today_orders_count,
                COALESCE(SUM(CASE WHEN created_at >= ? AND status NOT IN ('cancelled', 'returned') THEN total_amount ELSE 0 END), 0) as today_sales_value,
                SUM(CASE WHEN source = 'web_store' THEN 1 ELSE 0 END) as src_web_store,
                SUM(CASE WHEN source = 'flipkart' THEN 1 ELSE 0 END) as src_flipkart,
                SUM(CASE WHEN source IN ('b2b_manual', 'phone', 'whatsapp') THEN 1 ELSE 0 END) as src_b2b_manual
            ", [$todayStr, $todayStr])
            ->first();

        $metrics = [
            'total_orders' => (int) ($agg->total_orders ?? 0),
            'pending_verification' => (int) ($agg->pending_verification ?? 0),
            'confirmed' => (int) ($agg->confirmed ?? 0),
            'packed' => (int) ($agg->packed ?? 0),
            'shipped' => (int) ($agg->shipped ?? 0),
            'delivered' => (int) ($agg->delivered ?? 0),
            'cancelled' => (int) ($agg->cancelled ?? 0),
            'returned' => (int) ($agg->returned ?? 0),
            'today_orders_count' => (int) ($agg->today_orders_count ?? 0),
            'today_sales_value' => (float) ($agg->today_sales_value ?? 0),
            'channel_counts' => [
                'web_store' => (int) ($agg->src_web_store ?? 0),
                'flipkart' => (int) ($agg->src_flipkart ?? 0),
                'b2b_manual' => (int) ($agg->src_b2b_manual ?? 0),
            ],
        ];

        return response()->json([
            'orders' => $orders,
            'metrics' => $metrics,
        ]);
    }

    /**
     * Get single order details with full items, variants, and audit timeline
     */
    public function show($id)
    {
        $order = Order::with([
            'items.product',
            'items.variant',
            'customer:id,name,email,phone',
            'callVerifier:id,name',
            'paymentVerifier:id,name',
            'returnProcessor:id,name',
            'statusLogs.user:id,name',
        ])->findOrFail($id);

        return response()->json([
            'order' => $order,
        ]);
    }

    /**
     * Update editable logistics / tracking fields (AWB, Courier Partner, Tracking URL, Admin Notes)
     * without changing order lifecycle status.
     */
    public function update(Request $request, $id)
    {
        $validator = Validator::make($request->all(), [
            'tracking_number' => 'nullable|string|max:100',
            'courier_partner' => 'nullable|string|max:100',
            'tracking_url' => 'nullable|string|max:300',
            'admin_notes' => 'nullable|string|max:1000',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $order = Order::findOrFail($id);
        $user = auth()->user();

        $oldTracking = $order->tracking_number;
        $oldCourier = $order->courier_partner;

        if ($request->has('tracking_number')) {
            $newTracking = trim((string) $request->input('tracking_number'));
            $order->tracking_number = $newTracking !== '' ? $newTracking : null;
        }
        if ($request->has('courier_partner')) {
            $newCourier = trim((string) $request->input('courier_partner'));
            $order->courier_partner = $newCourier !== '' ? $newCourier : ($order->source === 'flipkart' ? 'Ekart Logistics' : $order->courier_partner);
        }
        if ($request->filled('tracking_url')) {
            $order->tracking_url = trim((string) $request->input('tracking_url'));
        } elseif ($order->source === 'flipkart' && !empty($order->tracking_number)) {
            $order->tracking_url = 'https://ekartlogistics.com/ekartlogistics-web/shipmenttrack/' . rawurlencode((string) $order->tracking_number);
        } elseif ($request->has('tracking_url') && trim((string) $request->input('tracking_url')) === '') {
            $order->tracking_url = null;
        }

        if ($request->has('admin_notes')) {
            $order->admin_notes = $request->input('admin_notes');
        }

        $order->save();

        if ($oldTracking !== $order->tracking_number || $oldCourier !== $order->courier_partner) {
            $order->logStatusTransition(
                $order->status,
                'tracking_updated',
                "Tracking updated: AWB " . ($oldTracking ?: 'None') . " → " . ($order->tracking_number ?: 'None')
                    . ($order->courier_partner ? " ({$order->courier_partner})" : '') . '.',
                $user ? $user->id : null
            );

            \App\Services\SecurityService::logAudit(
                'order.tracking_updated',
                'orders',
                "Updated tracking for Order {$order->order_number}: " . ($order->tracking_number ?: 'Cleared'),
                $user,
                [
                    'severity' => 'info',
                    'target_type' => 'order',
                    'target_id' => $order->id,
                    'target_label' => $order->order_number,
                    'request' => $request,
                ]
            );
        }

        return response()->json([
            'success' => true,
            'message' => "Tracking details updated for {$order->order_number}.",
            'order' => $order->fresh(['items.variant', 'returnProcessor:id,name', 'statusLogs.user:id,name']),
        ]);
    }

    /**
     * Verify Call & Accept Payment
     * Core user requirement: Staff calls customer to confirm, verifies UPI QR payment,
     * then accepts and transitions order to 'confirmed', automatically deducting shelf stock!
     */
    public function verifyCallAndPayment(Request $request, $id)
    {
        $validator = Validator::make($request->all(), [
            'call_verified' => 'required|boolean',
            'call_notes' => 'nullable|string|max:500',
            'payment_verified' => 'required|boolean',
            'payment_reference_id' => 'nullable|string|max:100',
            'admin_notes' => 'nullable|string|max:500',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Please provide valid verification details.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $order = Order::with('items.variant')->findOrFail($id);

        if ($order->status === 'cancelled') {
            return response()->json([
                'success' => false,
                'message' => 'Cannot verify a cancelled order.',
            ], 422);
        }

        return DB::transaction(function () use ($request, $order) {
            $user = auth()->user();

            // 1. Check & Deduct Shelf Stock for all items (if not previously deducted)
            // Stock is deducted upon confirmation
            if ($order->status === 'pending_verification') {
                foreach ($order->items as $item) {
                    $variant = ProductVariant::lockForUpdate()->find($item->product_variant_id);
                    if ($variant) {
                        if ($variant->stock_quantity < $item->quantity) {
                            return response()->json([
                                'success' => false,
                                'message' => "Cannot confirm order. Insufficient shelf inventory for {$item->product_name} ({$item->variant_name}). Available: {$variant->stock_quantity}, Required: {$item->quantity}.",
                            ], 422);
                        }
                        // Decrement stock & log ledger movement
                        InventoryLedgerService::adjustStock($variant, -$item->quantity, 'order_confirmed', [
                            'reference_type' => 'order',
                            'reference_id' => $order->id,
                            'reference_label' => $order->order_number,
                            'notes' => "Stock deducted upon call/payment verification for {$order->order_number}.",
                            'created_by' => $user ? $user->id : null,
                        ]);
                    }
                }
            }

            // 2. Update Verification & Payment Records
            $order->call_verified = $request->call_verified;
            $order->call_verified_at = now();
            $order->call_verified_by = $user ? $user->id : null;
            if ($request->filled('call_notes')) {
                $order->call_notes = $request->call_notes;
            }

            if ($request->payment_verified) {
                $order->payment_status = 'verified';
                $order->payment_verified_at = now();
                $order->payment_verified_by = $user ? $user->id : null;
            }

            if ($request->filled('payment_reference_id')) {
                $order->payment_reference_id = $request->payment_reference_id;
            }

            if ($request->filled('admin_notes')) {
                $order->admin_notes = $request->admin_notes;
            }

            // 3. Transition Status to Confirmed
            $order->status = 'confirmed';
            $order->confirmed_at = now();
            $order->save();

            // 4. Log Status Transition
            $utrNote = $order->payment_reference_id ? "UTR: {$order->payment_reference_id}." : "";
            $order->logStatusTransition(
                'confirmed',
                'call_and_payment_verified',
                "Phone call confirmed with customer by " . ($user ? $user->name : 'Admin') . ". Payment verified. {$utrNote} Ready-shelf stock reserved and deducted.",
                $user ? $user->id : null
            );

            DB::afterCommit(function () use ($order, $user, $request) {
                if ($order->source !== 'flipkart') {
                    \App\Services\CustomerNotificationService::sendOrderConfirmedEmail($order);
                }
                \App\Services\SecurityService::logAudit(
                    'order.payment_verified',
                    'orders',
                    "Verified call & payment for Order {$order->order_number} (₹{$order->total_amount})",
                    $user,
                    ['severity' => 'info', 'target_type' => 'order', 'target_id' => $order->id, 'target_label' => $order->order_number, 'request' => $request]
                );
            });

            return response()->json([
                'success' => true,
                'message' => "Order {$order->order_number} successfully verified and confirmed! Ready for packing.",
                'order' => $order->fresh(['items.variant', 'callVerifier:id,name', 'paymentVerifier:id,name']),
            ]);
        });
    }

    /**
     * Transition Order Status: Packed -> Shipped -> Delivered -> Cancelled
     */
    public function updateStatus(Request $request, $id)
    {
        $validator = Validator::make($request->all(), [
            'status' => 'required|string|in:confirmed,packed,shipped,delivered,cancelled',
            'courier_partner' => 'nullable|string|max:100',
            'tracking_number' => 'nullable|string|max:100',
            'tracking_url' => 'nullable|string|max:300',
            'cancel_reason' => 'nullable|string|max:500',
            'notes' => 'nullable|string|max:500',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid status transition parameters.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $order = Order::with('items.variant')->findOrFail($id);
        $newStatus = $request->status;
        $user = auth()->user();

        return DB::transaction(function () use ($request, $order, $newStatus, $user) {
            $fromStatus = $order->status;

            if ($newStatus === 'confirmed') {
                if ($fromStatus === 'pending_verification') {
                    foreach ($order->items as $item) {
                        $variant = ProductVariant::lockForUpdate()->find($item->product_variant_id);
                        if ($variant) {
                            if ($variant->stock_quantity < $item->quantity) {
                                return response()->json([
                                    'success' => false,
                                    'message' => "Cannot confirm order. Insufficient shelf inventory for {$item->product_name} ({$item->variant_name}). Available: {$variant->stock_quantity}, Required: {$item->quantity}.",
                                ], 422);
                            }
                            InventoryLedgerService::adjustStock($variant, -$item->quantity, 'order_confirmed', [
                                'reference_type' => 'order',
                                'reference_id' => $order->id,
                                'reference_label' => $order->order_number,
                                'notes' => "Stock deducted upon order confirmation for {$order->order_number}.",
                                'created_by' => $user ? $user->id : null,
                            ]);
                        }
                    }
                }
                $order->status = 'confirmed';
                $order->confirmed_at = $order->confirmed_at ?: now();
                $order->save();

                $order->logStatusTransition(
                    'confirmed',
                    'order_confirmed',
                    $request->notes ?: "Order confirmed and queued for packing.",
                    $user ? $user->id : null
                );

                DB::afterCommit(function () use ($order) {
                    if ($order->source !== 'flipkart') {
                        \App\Services\CustomerNotificationService::sendOrderConfirmedEmail($order);
                    }
                });
            } elseif ($newStatus === 'packed') {
                $order->status = 'packed';
                $order->packed_at = $order->packed_at ?: now();
                if ($fromStatus === 'delivered') {
                    $order->delivered_at = null;
                }
                if ($request->filled('courier_partner')) {
                    $order->courier_partner = trim((string) $request->courier_partner);
                }
                if ($request->filled('tracking_number')) {
                    $order->tracking_number = trim((string) $request->tracking_number);
                }
                if ($request->filled('tracking_url')) {
                    $order->tracking_url = trim((string) $request->tracking_url);
                }
                $order->save();

                $packNote = $fromStatus === 'delivered'
                    ? "Status reverted from Delivered back to Packed." . ($request->notes ? " Reason: {$request->notes}" : '')
                    : ($request->notes ?: 'Pouches inspected and sealed into protective shipping parcel.');
                if ($order->tracking_number) {
                    $packNote .= " Label AWB: {$order->tracking_number}" . ($order->courier_partner ? " ({$order->courier_partner})" : '') . '.';
                }

                $order->logStatusTransition(
                    'packed',
                    $fromStatus === 'delivered' ? 'order_status_reverted' : 'order_packed',
                    $packNote,
                    $user ? $user->id : null
                );
            } elseif ($newStatus === 'shipped') {
                $order->status = 'shipped';
                $order->shipped_at = $order->shipped_at ?: now();
                if ($fromStatus === 'delivered') {
                    $order->delivered_at = null;
                }
                $defaultCourier = $order->source === 'flipkart' ? 'Ekart Logistics' : 'Delhivery';
                $order->courier_partner = $request->courier_partner ?: $order->courier_partner ?: $defaultCourier;
                $order->tracking_number = $request->tracking_number ?: $order->tracking_number ?: \App\Services\DocumentNumberService::generateShipmentId();
                $order->tracking_url = $request->tracking_url ?: $order->tracking_url;
                if ($order->source === 'flipkart' && empty($order->tracking_url) && !empty($order->tracking_number)) {
                    $order->tracking_url = 'https://ekartlogistics.com/ekartlogistics-web/shipmenttrack/' . rawurlencode((string) $order->tracking_number);
                }
                $order->save();

                $shipNote = $fromStatus === 'delivered'
                    ? "Status reverted from Delivered back to In Transit (Shipped)." . ($request->notes ? " Reason: {$request->notes}" : '')
                    : "Dispatched via {$order->courier_partner}. AWB / Tracking #: " . ($order->tracking_number ?: 'Pending') . ".";

                $order->logStatusTransition(
                    'shipped',
                    $fromStatus === 'delivered' ? 'order_status_reverted' : 'order_shipped',
                    $shipNote,
                    $user ? $user->id : null
                );
            } elseif ($newStatus === 'delivered') {
                $order->status = 'delivered';
                $order->delivered_at = now();
                $order->save();

                $order->logStatusTransition(
                    'delivered',
                    'order_delivered',
                    $request->notes ?: "Package successfully handed over to customer.",
                    $user ? $user->id : null
                );

                DB::afterCommit(function () use ($order) {
                    if ($order->source !== 'flipkart') {
                        \App\Services\CustomerNotificationService::sendOrderDeliveredReviewEmail($order);
                    }
                });
            } elseif ($newStatus === 'cancelled') {
                // Restore deducted stock if order was confirmed or packed
                if (in_array($fromStatus, ['confirmed', 'packed', 'shipped'])) {
                    foreach ($order->items as $item) {
                        $variant = ProductVariant::lockForUpdate()->find($item->product_variant_id);
                        if ($variant) {
                            InventoryLedgerService::adjustStock($variant, $item->quantity, 'order_cancelled', [
                                'reference_type' => 'order',
                                'reference_id' => $order->id,
                                'reference_label' => $order->order_number,
                                'notes' => "Stock automatically restored on order cancellation ({$order->order_number}).",
                                'created_by' => $user ? $user->id : null,
                            ]);
                        }
                    }
                }

                $order->status = 'cancelled';
                $order->cancelled_at = now();
                $order->cancel_reason = $request->cancel_reason ?: 'Cancelled by store admin';
                $order->save();

                $order->logStatusTransition(
                    'cancelled',
                    'order_cancelled',
                    "Order cancelled. Reason: {$order->cancel_reason}. Inventory restocked to ready shelf.",
                    $user ? $user->id : null
                );
            }

            \App\Services\SecurityService::logAudit(
                'order.status_' . $newStatus,
                'orders',
                "Order {$order->order_number} transitioned from {$fromStatus} to {$newStatus}",
                $user,
                [
                    'severity' => $newStatus === 'cancelled' ? 'warning' : 'info',
                    'target_type' => 'order',
                    'target_id' => $order->id,
                    'target_label' => $order->order_number,
                    'request' => $request,
                ]
            );

            return response()->json([
                'success' => true,
                'message' => "Order {$order->order_number} status updated to {$newStatus}.",
                'order' => $order->fresh(['items.variant', 'returnProcessor:id,name', 'statusLogs.user:id,name']),
            ]);
        });
    }

    /**
     * Process Order Return (Customer Return, Courier RTO, or Flipkart Return)
     * Splits each returned line item into Sealed/Resellable restock vs Damaged/Opened write-off.
     */
    public function processReturn(Request $request, $id)
    {
        $validator = Validator::make($request->all(), [
            'return_type' => 'required|string|in:customer_return,courier_rto,flipkart_return',
            'return_reason' => 'required|string|max:500',
            'return_notes' => 'nullable|string|max:1000',
            'refund_status' => 'nullable|string|in:none,pending,refunded,partial_refund',
            'refund_amount' => 'nullable|numeric|min:0',
            'return_shipping_loss' => 'nullable|numeric|min:0',
            'items' => 'required|array|min:1',
            'items.*.order_item_id' => 'required|integer',
            'items.*.restock_qty' => 'required|integer|min:0',
            'items.*.damaged_qty' => 'required|integer|min:0',
            'items.*.notes' => 'nullable|string|max:300',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $order = Order::with('items.variant')->findOrFail($id);
        if (! in_array($order->status, ['shipped', 'delivered'])) {
            return response()->json([
                'success' => false,
                'message' => "Only shipped or delivered orders can be processed as a return (current status: {$order->status}).",
            ], 422);
        }

        $itemInputMap = collect($request->input('items'))->keyBy('order_item_id');
        $totalRestock = 0;
        $totalDamaged = 0;

        foreach ($order->items as $item) {
            $entry = $itemInputMap->get($item->id);
            if (! $entry) {
                continue;
            }
            $rQty = (int) ($entry['restock_qty'] ?? 0);
            $dQty = (int) ($entry['damaged_qty'] ?? 0);
            if ($rQty + $dQty > $item->quantity) {
                return response()->json([
                    'success' => false,
                    'message' => "Return quantity exceeds ordered quantity for {$item->product_name} ({$item->variant_name}). Ordered: {$item->quantity}, Entered: " . ($rQty + $dQty) . '.',
                ], 422);
            }
            $totalRestock += $rQty;
            $totalDamaged += $dQty;
        }

        if ($totalRestock + $totalDamaged < 1) {
            return response()->json([
                'success' => false,
                'message' => 'Enter at least 1 returned pouch (sealed restock or damaged write-off).',
            ], 422);
        }

        $user = auth()->user();

        return DB::transaction(function () use ($request, $order, $itemInputMap, $user, $totalRestock, $totalDamaged) {
            $fromStatus = $order->status;

            foreach ($order->items as $item) {
                $entry = $itemInputMap->get($item->id);
                if (! $entry) {
                    continue;
                }

                $rQty = (int) ($entry['restock_qty'] ?? 0);
                $dQty = (int) ($entry['damaged_qty'] ?? 0);
                $itemNote = $entry['notes'] ?? null;

                $item->returned_restock_quantity = $rQty;
                $item->returned_damaged_quantity = $dQty;
                $item->return_condition_notes = $itemNote;
                $item->save();

                $variant = $item->product_variant_id
                    ? ProductVariant::lockForUpdate()->find($item->product_variant_id)
                    : null;

                if ($variant) {
                    if ($rQty > 0) {
                        InventoryLedgerService::adjustStock($variant, $rQty, 'order_return_restock', [
                            'reference_type' => 'order',
                            'reference_id' => $order->id,
                            'reference_label' => $order->order_number,
                            'notes' => trim("Sealed return restocked (+{$rQty}) from {$order->order_number} ({$request->return_type}). " . ($itemNote ?: '')),
                            'created_by' => $user ? $user->id : null,
                        ]);
                    }
                    if ($dQty > 0) {
                        InventoryLedgerService::recordDamagedWriteOff($variant, $dQty, [
                            'reference_type' => 'order',
                            'reference_id' => $order->id,
                            'reference_label' => $order->order_number,
                            'notes' => trim("Damaged/opened return quarantine ({$dQty} pouches) from {$order->order_number}. " . ($itemNote ?: $request->return_reason)),
                            'created_by' => $user ? $user->id : null,
                        ]);
                    }
                }
            }

            $refundStatus = $request->input('refund_status', 'none');
            $order->status = 'returned';
            $order->return_type = $request->return_type;
            $order->return_reason = $request->return_reason;
            $order->return_notes = $request->return_notes;
            $order->refund_status = $refundStatus;
            $order->refund_amount = (float) ($request->input('refund_amount', 0) ?? 0);
            $order->return_shipping_loss = (float) ($request->input('return_shipping_loss', 0) ?? 0);
            $order->returned_at = now();
            $order->return_processed_by = $user ? $user->id : null;
            if ($refundStatus === 'refunded') {
                $order->payment_status = 'refunded';
            }
            $order->save();

            $typeLabel = match ($request->return_type) {
                'courier_rto' => 'Courier RTO',
                'flipkart_return' => 'Flipkart Return',
                default => 'Customer Return',
            };

            $order->logStatusTransition(
                'returned',
                'order_returned',
                "{$typeLabel} processed (from {$fromStatus}). Reason: {$order->return_reason}. Shelf restocked: +{$totalRestock} pouches, Damaged write-off: {$totalDamaged} pouches.",
                $user ? $user->id : null
            );

            \App\Services\SecurityService::logAudit(
                'order.returned',
                'orders',
                "Order {$order->order_number} marked Returned ({$typeLabel}): +{$totalRestock} restocked, {$totalDamaged} damaged",
                $user,
                [
                    'severity' => $totalDamaged > 0 ? 'warning' : 'info',
                    'target_type' => 'order',
                    'target_id' => $order->id,
                    'target_label' => $order->order_number,
                    'request' => $request,
                ]
            );

            return response()->json([
                'success' => true,
                'message' => "Return processed for {$order->order_number}: +{$totalRestock} pouches restocked, {$totalDamaged} damaged written off.",
                'order' => $order->fresh(['items.variant', 'returnProcessor:id,name', 'statusLogs.user:id,name']),
            ]);
        });
    }

    /**
     * Create Manual / B2B Wholesale / Flipkart Marketplace Order
     */
    public function store(Request $request)
    {
        $source = $request->input('source', 'b2b_manual');
        $isFlipkart = $source === 'flipkart';

        $validator = Validator::make($request->all(), [
            'source' => 'nullable|string|in:web_store,flipkart,b2b_manual,phone,whatsapp',
            'external_order_id' => $isFlipkart ? 'required|string|max:100' : 'nullable|string|max:100',
            'external_order_item_id' => 'nullable|string|max:100',
            'customer_name' => $isFlipkart ? 'nullable|string|max:150' : 'required|string|max:150',
            'customer_phone' => $isFlipkart ? 'nullable|string|max:30' : 'required|string|max:20',
            'customer_email' => 'nullable|email|max:150',
            'shipping_address' => $isFlipkart ? 'nullable|string|max:500' : 'required|string|max:500',
            'shipping_city' => $isFlipkart ? 'nullable|string|max:100' : 'required|string|max:100',
            'shipping_state' => $isFlipkart ? 'nullable|string|max:100' : 'required|string|max:100',
            'shipping_pincode' => $isFlipkart ? 'nullable|string|max:10' : 'required|string|max:10',
            'items' => 'required|array|min:1',
            'items.*.product_variant_id' => 'required|exists:product_variants,id',
            'items.*.quantity' => 'required|integer|min:1',
            'items.*.unit_price' => 'nullable|numeric|min:0',
            'shipping_charge' => 'nullable|numeric|min:0',
            'discount_amount' => 'nullable|numeric|min:0',
            'marketplace_fee' => 'nullable|numeric|min:0',
            'courier_partner' => 'nullable|string|max:100',
            'tracking_number' => 'nullable|string|max:100',
            'payment_method' => 'nullable|string|in:upi_qr,cod,bank_transfer,b2b_credit,marketplace_prepaid',
            'payment_status' => 'nullable|string|in:pending,verified',
            'payment_reference_id' => 'nullable|string|max:100',
            'admin_notes' => 'nullable|string|max:500',
            'auto_confirm' => 'nullable|boolean',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Please provide valid order details.',
                'errors' => $validator->errors(),
            ], 422);
        }

        if ($isFlipkart && $request->filled('external_order_id')) {
            $extId = trim((string) $request->external_order_id);
            if (Order::where('source', 'flipkart')->where('external_order_id', $extId)->exists()) {
                return response()->json([
                    'success' => false,
                    'message' => "Flipkart Order {$extId} is already recorded in OROVA.",
                ], 422);
            }
        }

        return DB::transaction(function () use ($request, $source, $isFlipkart) {
            $user = auth()->user();
            $itemsData = $request->items;
            $itemsSubtotal = 0.00;
            $totalTax = 0.00;
            $preparedItems = [];

            foreach ($itemsData as $row) {
                $variant = ProductVariant::with('product')->lockForUpdate()->findOrFail($row['product_variant_id']);
                $qty = intval($row['quantity']);
                $unitPrice = isset($row['unit_price']) && floatval($row['unit_price']) > 0
                    ? floatval($row['unit_price'])
                    : floatval($variant->selling_price);

                $lineSubtotal = round($unitPrice * $qty, 2);
                $taxRate = floatval($variant->tax_rate ?? 5.00);
                $taxComponent = round($lineSubtotal - ($lineSubtotal / (1 + ($taxRate / 100))), 2);

                $itemsSubtotal += $lineSubtotal;
                $totalTax += $taxComponent;

                $preparedItems[] = [
                    'variant' => $variant,
                    'quantity' => $qty,
                    'unit_price' => $unitPrice,
                    'line_subtotal' => $lineSubtotal,
                    'tax_rate' => $taxRate,
                    'tax_amount' => $taxComponent,
                ];
            }

            $shippingCharge = floatval($request->shipping_charge ?? 0.00);
            $discountAmount = floatval($request->discount_amount ?? 0.00);
            $totalAmount = max(0, $itemsSubtotal + $shippingCharge - $discountAmount);
            $marketplaceFee = round(floatval($request->marketplace_fee ?? 0.00), 2);
            $netSettlement = max(0, round($totalAmount - $marketplaceFee, 2));

            $autoConfirm = filter_var($request->auto_confirm, FILTER_VALIDATE_BOOLEAN);
            $orderNumber = Order::generateOrderNumber();

            $defaultEmail = $isFlipkart ? 'flipkart@marketplace.local' : 'b2b@orova.in';
            $defaultPaymentMethod = $isFlipkart ? 'marketplace_prepaid' : 'b2b_credit';

            $order = Order::create([
                'order_number' => $orderNumber,
                'external_order_id' => $request->filled('external_order_id') ? trim((string) $request->external_order_id) : null,
                'external_order_item_id' => $request->filled('external_order_item_id') ? trim((string) $request->external_order_item_id) : null,
                'customer_name' => trim((string) ($request->customer_name ?: ($isFlipkart ? 'Flipkart Buyer' : 'Customer'))),
                'customer_email' => $request->customer_email ?: $defaultEmail,
                'customer_phone' => trim((string) ($request->customer_phone ?: ($isFlipkart ? 'Flipkart Masked' : ''))),
                'shipping_address' => trim((string) ($request->shipping_address ?: ($isFlipkart ? 'Flipkart Fulfillment Address' : ''))),
                'shipping_city' => trim((string) ($request->shipping_city ?: 'India')),
                'shipping_state' => trim((string) ($request->shipping_state ?: 'India')),
                'shipping_pincode' => trim((string) ($request->shipping_pincode ?: '000000')),
                'shipping_country' => 'India',
                'items_subtotal' => $itemsSubtotal,
                'shipping_charge' => $shippingCharge,
                'discount_amount' => $discountAmount,
                'tax_amount' => $totalTax,
                'total_amount' => $totalAmount,
                'marketplace_fee' => $marketplaceFee,
                'net_settlement_amount' => $netSettlement,
                'courier_partner' => $request->courier_partner ?: ($isFlipkart ? 'Ekart Logistics' : null),
                'tracking_number' => $request->tracking_number ?: null,
                'payment_method' => $request->payment_method ?: $defaultPaymentMethod,
                'payment_status' => $request->payment_status ?: ($isFlipkart ? 'verified' : 'pending'),
                'payment_reference_id' => $request->payment_reference_id ?: ($request->filled('external_order_id') ? trim((string) $request->external_order_id) : null),
                'status' => $autoConfirm ? 'confirmed' : 'pending_verification',
                'confirmed_at' => $autoConfirm ? now() : null,
                'call_verified' => $autoConfirm,
                'call_verified_at' => $autoConfirm ? now() : null,
                'call_verified_by' => $autoConfirm && $user ? $user->id : null,
                'admin_notes' => $request->admin_notes,
                'source' => $source,
            ]);

            foreach ($preparedItems as $prep) {
                $variant = $prep['variant'];
                $order->items()->create([
                    'product_id' => $variant->product_id,
                    'product_variant_id' => $variant->id,
                    'product_name' => $variant->product->name,
                    'variant_name' => $variant->name ?: "{$variant->weight_grams}g Pouch",
                    'weight_grams' => $variant->weight_grams ?: 0,
                    'sku' => $variant->sku,
                    'hsn_code' => $variant->hsn_code ?: '07129090',
                    'unit_price' => $prep['unit_price'],
                    'quantity' => $prep['quantity'],
                    'tax_rate' => $prep['tax_rate'],
                    'tax_amount' => $prep['tax_amount'],
                    'total_price' => $prep['line_subtotal'],
                ]);

                if ($autoConfirm) {
                    InventoryLedgerService::adjustStock($variant, -$prep['quantity'], 'order_confirmed', [
                        'reference_type' => 'order',
                        'reference_id' => $order->id,
                        'reference_label' => $order->order_number,
                        'notes' => "Stock deducted upon {$source} order creation ({$order->order_number}).",
                        'created_by' => $user ? $user->id : null,
                    ]);
                }
            }

            $channelLabel = $isFlipkart ? 'Flipkart Marketplace' : 'Manual / B2B';
            $order->logStatusTransition(
                $order->status,
                $isFlipkart ? 'flipkart_order_created' : 'b2b_order_created',
                "{$channelLabel} order logged by " . ($user ? $user->name : 'Staff')
                    . ($order->external_order_id ? " (Flipkart ID: {$order->external_order_id})" : '')
                    . ($autoConfirm ? ' with immediate stock deduction.' : '.'),
                $user ? $user->id : null
            );

            DB::afterCommit(function () use ($order, $autoConfirm, $isFlipkart) {
                if (!$isFlipkart && $order->customer_email && strtolower($order->customer_email) !== 'b2b@orova.in') {
                    if ($autoConfirm) {
                        \App\Services\CustomerNotificationService::sendOrderConfirmedEmail($order);
                    } else {
                        \App\Services\CustomerNotificationService::sendOrderPlacedEmail($order);
                    }
                }
            });

            return response()->json([
                'success' => true,
                'message' => "Order {$order->order_number}" . ($order->external_order_id ? " (Flipkart {$order->external_order_id})" : '') . " created successfully.",
                'order' => $order->fresh('items.variant'),
            ], 201);
        });
    }

    /**
     * Bulk Import Flipkart Seller Hub Orders from parsed CSV/TSV rows.
     * Groups multi-item lines sharing the same Flipkart Order ID into one Order.
     */
    public function importFlipkartCsv(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'rows' => 'required|array|min:1|max:500',
            'rows.*.external_order_id' => 'required|string|max:100',
            'rows.*.product_variant_id' => 'required|exists:product_variants,id',
            'rows.*.quantity' => 'required|integer|min:1',
            'rows.*.unit_price' => 'nullable|numeric|min:0',
            'rows.*.shipping_charge' => 'nullable|numeric|min:0',
            'rows.*.marketplace_fee' => 'nullable|numeric|min:0',
            'rows.*.customer_name' => 'nullable|string|max:150',
            'rows.*.customer_phone' => 'nullable|string|max:30',
            'rows.*.shipping_address' => 'nullable|string|max:500',
            'rows.*.shipping_city' => 'nullable|string|max:100',
            'rows.*.shipping_state' => 'nullable|string|max:100',
            'rows.*.shipping_pincode' => 'nullable|string|max:10',
            'rows.*.payment_method' => 'nullable|string|in:cod,marketplace_prepaid,upi_qr',
            'rows.*.courier_partner' => 'nullable|string|max:100',
            'rows.*.tracking_number' => 'nullable|string|max:100',
            'rows.*.external_order_item_id' => 'nullable|string|max:100',
            'rows.*.order_date' => 'nullable|date',
            'auto_confirm' => 'nullable|boolean',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Some Flipkart CSV rows are missing required fields or mapped SKUs.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $autoConfirm = $request->has('auto_confirm')
            ? filter_var($request->auto_confirm, FILTER_VALIDATE_BOOLEAN)
            : true;
        $user = auth()->user();

        // Group rows by Flipkart Order ID cleanly so multi-SKU orders combine into 1 Order
        $grouped = [];
        foreach ($request->rows as $row) {
            $extId = trim((string) $row['external_order_id']);
            $grouped[$extId][] = $row;
        }

        $existingExtIds = Order::where('source', 'flipkart')
            ->whereIn('external_order_id', array_keys($grouped))
            ->pluck('external_order_id')
            ->map(fn ($id) => strtolower(trim((string) $id)))
            ->all();
        $existingLookup = array_flip($existingExtIds);

        $importedOrders = [];
        $skippedDuplicates = [];

        DB::transaction(function () use ($grouped, $existingLookup, $autoConfirm, $user, &$importedOrders, &$skippedDuplicates) {
            foreach ($grouped as $extId => $lines) {
                if (isset($existingLookup[strtolower($extId)])) {
                    $skippedDuplicates[] = $extId;
                    continue;
                }

                $first = $lines[0];
                $itemsSubtotal = 0.00;
                $totalTax = 0.00;
                $shippingCharge = 0.00;
                $marketplaceFee = 0.00;
                $preparedItems = [];

                foreach ($lines as $idx => $line) {
                    $variant = ProductVariant::with('product')->lockForUpdate()->findOrFail($line['product_variant_id']);
                    $qty = intval($line['quantity']);
                    $unitPrice = isset($line['unit_price']) && floatval($line['unit_price']) >= 0
                        ? floatval($line['unit_price'])
                        : floatval($variant->selling_price);
                    if ($unitPrice == 0 && !isset($line['unit_price'])) {
                        $unitPrice = floatval($variant->selling_price);
                    }

                    $lineSubtotal = round($unitPrice * $qty, 2);
                    $taxRate = floatval($variant->tax_rate ?? 5.00);
                    $taxComponent = round($lineSubtotal - ($lineSubtotal / (1 + ($taxRate / 100))), 2);

                    $itemsSubtotal += $lineSubtotal;
                    $totalTax += $taxComponent;
                    if ($idx === 0 || isset($line['shipping_charge'])) {
                        $shippingCharge += floatval($line['shipping_charge'] ?? 0);
                    }
                    $marketplaceFee += floatval($line['marketplace_fee'] ?? 0);

                    $preparedItems[] = [
                        'variant' => $variant,
                        'quantity' => $qty,
                        'unit_price' => $unitPrice,
                        'line_subtotal' => $lineSubtotal,
                        'tax_rate' => $taxRate,
                        'tax_amount' => $taxComponent,
                    ];
                }

                $totalAmount = max(0, round($itemsSubtotal + $shippingCharge, 2));
                $marketplaceFee = round($marketplaceFee, 2);
                $netSettlement = max(0, round($totalAmount - $marketplaceFee, 2));
                $orderNumber = Order::generateOrderNumber();

                $order = Order::create([
                    'order_number' => $orderNumber,
                    'external_order_id' => $extId,
                    'external_order_item_id' => !empty($first['external_order_item_id']) ? trim((string) $first['external_order_item_id']) : null,
                    'customer_name' => trim((string) ($first['customer_name'] ?? '')) ?: 'Flipkart Buyer',
                    'customer_email' => 'flipkart@marketplace.local',
                    'customer_phone' => trim((string) ($first['customer_phone'] ?? '')) ?: 'Flipkart Masked',
                    'shipping_address' => trim((string) ($first['shipping_address'] ?? '')) ?: 'Flipkart Fulfillment Address',
                    'shipping_city' => trim((string) ($first['shipping_city'] ?? '')) ?: 'India',
                    'shipping_state' => trim((string) ($first['shipping_state'] ?? '')) ?: 'India',
                    'shipping_pincode' => trim((string) ($first['shipping_pincode'] ?? '')) ?: '000000',
                    'shipping_country' => 'India',
                    'items_subtotal' => $itemsSubtotal,
                    'shipping_charge' => $shippingCharge,
                    'discount_amount' => 0.00,
                    'tax_amount' => $totalTax,
                    'total_amount' => $totalAmount,
                    'marketplace_fee' => $marketplaceFee,
                    'net_settlement_amount' => $netSettlement,
                    'courier_partner' => trim((string) ($first['courier_partner'] ?? '')) ?: 'Ekart Logistics',
                    'tracking_number' => !empty($first['tracking_number']) ? trim((string) $first['tracking_number']) : null,
                    'payment_method' => $first['payment_method'] ?? 'marketplace_prepaid',
                    'payment_status' => ($first['payment_method'] ?? '') === 'cod' ? 'pending' : 'verified',
                    'payment_reference_id' => $extId,
                    'status' => $autoConfirm ? 'confirmed' : 'pending_verification',
                    'confirmed_at' => $autoConfirm ? now() : null,
                    'call_verified' => $autoConfirm,
                    'call_verified_at' => $autoConfirm ? now() : null,
                    'call_verified_by' => $autoConfirm && $user ? $user->id : null,
                    'source' => 'flipkart',
                ]);

                if (!empty($first['order_date'])) {
                    try {
                        $order->created_at = \Carbon\Carbon::parse($first['order_date']);
                        $order->save();
                    } catch (\Throwable $e) {
                        // Keep current timestamp if CSV date format is non-standard
                    }
                }

                foreach ($preparedItems as $prep) {
                    $variant = $prep['variant'];
                    $order->items()->create([
                        'product_id' => $variant->product_id,
                        'product_variant_id' => $variant->id,
                        'product_name' => $variant->product->name,
                        'variant_name' => $variant->name ?: "{$variant->weight_grams}g Pouch",
                        'weight_grams' => $variant->weight_grams ?: 0,
                        'sku' => $variant->sku,
                        'hsn_code' => $variant->hsn_code ?: '07129090',
                        'unit_price' => $prep['unit_price'],
                        'quantity' => $prep['quantity'],
                        'tax_rate' => $prep['tax_rate'],
                        'tax_amount' => $prep['tax_amount'],
                        'total_price' => $prep['line_subtotal'],
                    ]);

                    if ($autoConfirm) {
                        InventoryLedgerService::adjustStock($variant, -$prep['quantity'], 'order_confirmed', [
                            'reference_type' => 'order',
                            'reference_id' => $order->id,
                            'reference_label' => $order->order_number,
                            'notes' => "Stock deducted upon Flipkart CSV import ({$order->order_number}).",
                            'created_by' => $user ? $user->id : null,
                        ]);
                    }
                }

                $order->logStatusTransition(
                    $order->status,
                    'flipkart_csv_imported',
                    "Imported via Flipkart Seller CSV by " . ($user ? $user->name : 'Staff') . " (Flipkart ID: {$extId}).",
                    $user ? $user->id : null
                );

                $importedOrders[] = $order->order_number;
            }
        });

        return response()->json([
            'success' => true,
            'imported_count' => count($importedOrders),
            'skipped_count' => count($skippedDuplicates),
            'skipped_duplicates' => $skippedDuplicates,
            'imported_orders' => $importedOrders,
            'message' => count($importedOrders) > 0
                ? 'Imported ' . count($importedOrders) . ' Flipkart order(s) successfully' . (count($skippedDuplicates) > 0 ? ' (' . count($skippedDuplicates) . ' duplicates skipped).' : '.')
                : 'No new Flipkart orders imported — all rows already existed.',
        ], 201);
    }

    /**
     * Thermal Packing Slip Data Format
     */
    public function packingSlip($id)
    {
        $order = Order::with(['items.product', 'items.variant'])->findOrFail($id);

        $profile = \App\Models\Setting::getBrandProfile();

        return response()->json([
            'order' => $order,
            'packing_date' => now()->format('d M Y, h:i A'),
            'facility' => $profile['full_address'] ?: $profile['brand_name'],
            'fssai_licence' => $profile['fssai_license_number'],
        ]);
    }

    /**
     * GST Tax Invoice Data Format
     */
    public function invoice($id)
    {
        $order = Order::with(['items.product', 'items.variant'])->findOrFail($id);
        $profile = \App\Models\Setting::getBrandProfile();

        $invNumber = \App\Services\DocumentNumberService::renderPattern(
            \App\Services\DocumentNumberService::getPattern('invoice_id_pattern'),
            ['date' => $order->created_at, 'seq' => $order->id]
        );

        $stateLabel = trim($profile['state_code'] . ($profile['state'] !== '' ? " ({$profile['state']})" : ''));

        return response()->json([
            'invoice_number' => $invNumber,
            'invoice_date' => $order->created_at->format('d M Y'),
            'order' => $order,
            'company' => [
                'name' => $profile['legal_name'],
                'address' => $profile['full_address'],
                'gstin' => $profile['gstin'],
                'pan' => $profile['pan_number'],
                'state_code' => $stateLabel,
                'email' => $profile['support_email'],
                'phone' => $profile['support_phone'],
            ],
        ]);
    }

    /**
     * Scan / Type Barcode to Dispatch:
     * - Matches existing tracking_number, order_number, external_order_id, or Packing Slip QR verify URL
     * - If order is confirmed/packed -> transitions immediately to 'shipped'
     * - If new courier tracking ID isn't attached yet -> returns 'needs_order_match' with pending packed/confirmed orders
     * - If order_id is provided -> attaches scanned tracking ID to that order & marks 'shipped'
     */
    public function scanDispatch(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'code' => 'required|string|max:250',
            'order_id' => 'nullable|integer|exists:orders,id',
            'courier_partner' => 'nullable|string|max:100',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
            ], 422);
        }

        $raw = trim((string) $request->input('code'));
        $tokens = [$raw];

        if (str_contains($raw, '|')) {
            foreach (explode('|', $raw) as $part) {
                $p = trim($part);
                if ($p !== '') {
                    $tokens[] = $p;
                }
            }
        }
        if (preg_match('~/(?:verify/invoice|orders)/([^/?#\s]+)~i', $raw, $m)) {
            $tokens[] = trim($m[1]);
        }
        $tokens = array_values(array_unique(array_filter($tokens)));

        $user = auth()->user();

        return DB::transaction(function () use ($request, $raw, $tokens, $user) {
            if ($request->filled('order_id')) {
                $order = Order::with(['items.variant'])->lockForUpdate()->findOrFail((int) $request->input('order_id'));

                if (! in_array($order->status, ['confirmed', 'packed'])) {
                    return response()->json([
                        'success' => false,
                        'message' => "Order {$order->order_number} cannot be dispatched from status '{$order->status}'.",
                    ], 422);
                }

                $conflict = Order::where('tracking_number', $raw)
                    ->where('id', '!=', $order->id)
                    ->first();
                if ($conflict) {
                    return response()->json([
                        'success' => false,
                        'message' => "Tracking ID {$raw} is already assigned to order {$conflict->order_number}.",
                    ], 422);
                }

                $order->tracking_number = $raw;
                $defaultCourier = $order->source === 'flipkart' ? 'Ekart Logistics' : 'Delhivery';
                $order->courier_partner = $request->filled('courier_partner')
                    ? trim((string) $request->input('courier_partner'))
                    : ($order->courier_partner ?: $defaultCourier);
                if ($order->source === 'flipkart' && empty($order->tracking_url)) {
                    $order->tracking_url = 'https://ekartlogistics.com/ekartlogistics-web/shipmenttrack/' . rawurlencode((string) $order->tracking_number);
                }
                $order->status = 'shipped';
                $order->packed_at = $order->packed_at ?: now();
                $order->shipped_at = now();
                $order->save();

                $order->logStatusTransition(
                    'shipped',
                    'order_scan_dispatched',
                    "Barcode scan dispatched via {$order->courier_partner}. Tracking #: {$order->tracking_number}.",
                    $user ? $user->id : null
                );

                \App\Services\SecurityService::logAudit(
                    'order.scan_dispatched',
                    'orders',
                    "Order {$order->order_number} assigned AWB {$order->tracking_number} & dispatched via scan",
                    $user,
                    [
                        'severity' => 'info',
                        'target_type' => 'order',
                        'target_id' => $order->id,
                        'target_label' => $order->order_number,
                        'request' => $request,
                    ]
                );

                return response()->json([
                    'success' => true,
                    'status' => 'dispatched',
                    'message' => "Dispatched {$order->order_number} ({$order->customer_name}) • AWB: {$order->tracking_number}",
                    'order' => $order->fresh(['items.variant', 'returnProcessor:id,name', 'statusLogs.user:id,name']),
                ]);
            }

            // Look up order by tracking_number, order_number, external_order_id, or invoice/id token
            $matched = Order::with(['items.variant'])
                ->where(function ($q) use ($tokens) {
                    $q->whereIn('tracking_number', $tokens)
                      ->orWhereIn('order_number', $tokens)
                      ->orWhereIn('external_order_id', $tokens);

                    $numericIds = array_values(array_filter($tokens, fn ($t) => ctype_digit((string) $t)));
                    if (! empty($numericIds)) {
                        $q->orWhereIn('id', array_map('intval', $numericIds));
                    }
                })
                ->lockForUpdate()
                ->orderByRaw("CASE WHEN status = 'packed' THEN 0 WHEN status = 'confirmed' THEN 1 ELSE 2 END")
                ->first();

            if ($matched) {
                if (in_array($matched->status, ['shipped', 'delivered'])) {
                    return response()->json([
                        'success' => true,
                        'status' => 'already_processed',
                        'message' => "{$matched->order_number} ({$matched->customer_name}) is already marked {$matched->status}.",
                        'order' => $matched,
                    ]);
                }

                if (! in_array($matched->status, ['confirmed', 'packed'])) {
                    return response()->json([
                        'success' => false,
                        'message' => "Order {$matched->order_number} is '{$matched->status}' and cannot be dispatched yet.",
                    ], 422);
                }

                $defaultCourier = $matched->source === 'flipkart' ? 'Ekart Logistics' : 'Delhivery';
                $matched->courier_partner = $request->filled('courier_partner')
                    ? trim((string) $request->input('courier_partner'))
                    : ($matched->courier_partner ?: $defaultCourier);
                if (! $matched->tracking_number) {
                    $matched->tracking_number = \App\Services\DocumentNumberService::generateShipmentId();
                }
                if ($matched->source === 'flipkart' && empty($matched->tracking_url) && !empty($matched->tracking_number)) {
                    $matched->tracking_url = 'https://ekartlogistics.com/ekartlogistics-web/shipmenttrack/' . rawurlencode((string) $matched->tracking_number);
                }
                $matched->status = 'shipped';
                $matched->packed_at = $matched->packed_at ?: now();
                $matched->shipped_at = now();
                $matched->save();

                $matched->logStatusTransition(
                    'shipped',
                    'order_scan_dispatched',
                    "Dispatched via barcode scan ({$matched->courier_partner}, AWB: {$matched->tracking_number}).",
                    $user ? $user->id : null
                );

                \App\Services\SecurityService::logAudit(
                    'order.scan_dispatched',
                    'orders',
                    "Order {$matched->order_number} auto-dispatched via scan ({$raw})",
                    $user,
                    [
                        'severity' => 'info',
                        'target_type' => 'order',
                        'target_id' => $matched->id,
                        'target_label' => $matched->order_number,
                        'request' => $request,
                    ]
                );

                return response()->json([
                    'success' => true,
                    'status' => 'dispatched',
                    'message' => "Dispatched {$matched->order_number} ({$matched->customer_name}) • AWB: {$matched->tracking_number}",
                    'order' => $matched->fresh(['items.variant', 'returnProcessor:id,name', 'statusLogs.user:id,name']),
                ]);
            }

            // Unknown courier tracking sticker -> return awaiting dispatch orders for 1-tap attach & dispatch
            $candidates = Order::with(['items:id,order_id,product_name,variant_name,quantity'])
                ->whereIn('status', ['packed', 'confirmed'])
                ->orderByRaw("CASE WHEN status = 'packed' THEN 0 ELSE 1 END")
                ->orderByDesc('id')
                ->limit(30)
                ->get([
                    'id',
                    'order_number',
                    'external_order_id',
                    'customer_name',
                    'customer_phone',
                    'shipping_city',
                    'shipping_pincode',
                    'courier_partner',
                    'tracking_number',
                    'total_amount',
                    'status',
                    'source',
                    'created_at',
                ]);

            return response()->json([
                'success' => true,
                'status' => 'needs_order_match',
                'scanned_code' => $raw,
                'candidates' => $candidates,
                'message' => "Tracking ID '{$raw}' not linked to an order yet. Select an awaiting order below to attach & dispatch.",
            ]);
        });
    }

    /**
     * Manually trigger live Ekart tracking check for one Flipkart shipped order or all shipped Flipkart orders.
     */
    public function syncEkart(Request $request)
    {
        $orderId = $request->filled('order_id') ? (int) $request->input('order_id') : null;
        $user = auth()->user();

        $summary = \App\Services\EkartTrackingService::syncShippedFlipkartOrders(
            $orderId,
            $user ? $user->id : null
        );

        $singleOrder = $orderId
            ? Order::with(['items.product', 'items.variant', 'callVerifier:id,name', 'paymentVerifier:id,name', 'returnProcessor:id,name', 'statusLogs.user:id,name'])->find($orderId)
            : null;

        return response()->json([
            'success' => true,
            'message' => $summary['checked'] === 0
                ? 'No active in-transit (shipped) Flipkart orders with tracking numbers found.'
                : "Checked {$summary['checked']} Ekart shipment(s): {$summary['delivered']} marked Delivered, {$summary['in_transit']} still in transit" . ($summary['failed'] > 0 ? ", {$summary['failed']} unavailable." : '.'),
            'summary' => $summary,
            'order' => $singleOrder,
        ]);
    }

    /**
     * Public hourly cron hook for external uptime pingers (rate-limited + cooldown protected).
     */
    public function cronEkartSync(Request $request)
    {
        $configuredKey = env('CRON_SECRET_KEY') ?: env('SEED_SECRET_KEY');
        if ($configuredKey && $request->query('key') && ! hash_equals((string) $configuredKey, (string) $request->query('key'))) {
            return response()->json(['message' => 'Invalid cron key'], 403);
        }

        $lockKey = 'orova_ekart_cron_cooldown';
        if (\Illuminate\Support\Facades\Cache::store('file')->has($lockKey) && ! $request->boolean('force')) {
            return response()->json([
                'success' => true,
                'skipped' => true,
                'message' => 'Ekart sync recently ran (cooldown active).',
            ]);
        }

        \Illuminate\Support\Facades\Cache::store('file')->put($lockKey, now()->toIso8601String(), 1800);
        $summary = \App\Services\EkartTrackingService::syncShippedFlipkartOrders();

        return response()->json([
            'success' => true,
            'summary' => $summary,
        ]);
    }

    /**
     * Parse an uploaded Flipkart 1-page (or 2-page) Label + Invoice PDF and return auto-extracted fields.
     */
    public function parseFlipkartPdf(Request $request)
    {
        $request->validate([
            'pdf' => 'required|file|mimes:pdf|max:15360',
        ]);

        $file = $request->file('pdf');
        $rawBytes = file_get_contents($file->getRealPath());
        if ($rawBytes === false || $rawBytes === '') {
            return response()->json(['message' => 'Could not read uploaded PDF file.'], 422);
        }

        $service = app(FlipkartPdfService::class);
        $parsed = $service->parsePdf($rawBytes);

        $variants = ProductVariant::with('product:id,name,product_code')
            ->where('is_active', true)
            ->orderBy('product_id')
            ->orderBy('weight_grams')
            ->get()
            ->map(fn ($v) => [
                'id' => $v->id,
                'sku' => $v->sku,
                'name' => $v->name,
                'weight_grams' => $v->weight_grams,
                'selling_price' => floatval($v->selling_price),
                'label' => ($v->product?->name ?? 'Product') . ' — ' . ($v->name ?: "{$v->weight_grams}g") . " ({$v->sku})",
            ])
            ->values();

        return response()->json([
            'success' => true,
            'parsed' => $parsed,
            'variants' => $variants,
        ]);
    }

    /**
     * Create a new Flipkart order OR overwrite/update a matching past order, and save combined + split Label/Invoice PDFs.
     */
    public function commitFlipkartPdf(Request $request)
    {
        $rawItems = $request->input('items');
        if (is_string($rawItems)) {
            $decoded = json_decode($rawItems, true);
            $request->merge(['items' => is_array($decoded) ? $decoded : []]);
        }

        $validator = Validator::make($request->all(), [
            'pdf' => 'required|file|mimes:pdf|max:15360',
            'overwrite_order_id' => 'nullable|integer|exists:orders,id',
            'external_order_id' => 'nullable|string|max:100',
            'external_order_item_id' => 'nullable|string|max:100',
            'flipkart_invoice_number' => 'nullable|string|max:100',
            'flipkart_invoice_date' => 'nullable|date',
            'order_date' => 'nullable|date',
            'tracking_number' => 'nullable|string|max:100',
            'courier_partner' => 'nullable|string|max:100',
            'payment_method' => 'nullable|string|in:cod,marketplace_prepaid,upi_qr',
            'status' => 'nullable|string|in:confirmed,packed,shipped,delivered',
            'total_amount' => 'nullable|numeric|min:0',
            'tax_amount' => 'nullable|numeric|min:0',
            'shipping_charge' => 'nullable|numeric|min:0',
            'marketplace_fee' => 'nullable|numeric|min:0',
            'customer_name' => 'nullable|string|max:150',
            'customer_phone' => 'nullable|string|max:30',
            'shipping_address' => 'nullable|string|max:500',
            'shipping_city' => 'nullable|string|max:100',
            'shipping_state' => 'nullable|string|max:100',
            'shipping_pincode' => 'nullable|string|max:10',
            'admin_notes' => 'nullable|string|max:500',
            'replace_items' => 'nullable|boolean',
            'items' => 'nullable|array',
            'items.*.product_variant_id' => 'required_with:items|exists:product_variants,id',
            'items.*.quantity' => 'required_with:items|integer|min:1',
            'items.*.unit_price' => 'nullable|numeric|min:0',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Please verify the Flipkart order fields before saving.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $file = $request->file('pdf');
        $rawBytes = file_get_contents($file->getRealPath());
        if ($rawBytes === false || $rawBytes === '') {
            return response()->json(['message' => 'Could not read uploaded PDF.'], 422);
        }
        $origName = $file->getClientOriginalName();

        $user = auth()->user();
        $extOrderId = trim((string) $request->input('external_order_id', ''));
        $trackingNo = trim((string) $request->input('tracking_number', ''));

        $existing = null;
        if ($request->filled('overwrite_order_id')) {
            $existing = Order::with('items.variant')->find($request->input('overwrite_order_id'));
        }
        if (!$existing && $extOrderId !== '') {
            $existing = Order::with('items.variant')
                ->whereRaw('LOWER(external_order_id) = ?', [strtolower($extOrderId)])
                ->orderByDesc('id')
                ->first();
        }
        if (!$existing && $trackingNo !== '') {
            $existing = Order::with('items.variant')
                ->whereRaw('LOWER(tracking_number) = ?', [strtolower($trackingNo)])
                ->orderByDesc('id')
                ->first();
        }

        $itemsInput = is_array($request->input('items')) ? $request->input('items') : [];
        if (!$existing && empty($itemsInput)) {
            return response()->json([
                'success' => false,
                'message' => 'Please select at least one Product Variant / SKU for this new Flipkart order.',
            ], 422);
        }

        $pdfService = app(FlipkartPdfService::class);

        return DB::transaction(function () use (
            $request,
            $existing,
            $itemsInput,
            $rawBytes,
            $origName,
            $user,
            $extOrderId,
            $trackingNo,
            $pdfService
        ) {
            $targetStatus = $request->input('status') ?: ($trackingNo !== '' ? 'packed' : 'confirmed');
            $paymentMethod = $request->input('payment_method') ?: 'marketplace_prepaid';
            $paymentStatus = $paymentMethod === 'cod'
                ? ($targetStatus === 'delivered' ? 'verified' : 'pending')
                : 'verified';

            $invoiceDate = $request->filled('flipkart_invoice_date')
                ? Carbon::parse($request->input('flipkart_invoice_date'))
                : ($request->filled('order_date') ? Carbon::parse($request->input('order_date')) : null);
            $orderDate = $request->filled('order_date') ? Carbon::parse($request->input('order_date')) : $invoiceDate;

            $shippingCharge = round(floatval($request->input('shipping_charge', 0)), 2);
            $marketplaceFee = round(floatval($request->input('marketplace_fee', 0)), 2);

            $preparedItems = [];
            $computedItemsSubtotal = 0.00;
            $computedTax = 0.00;

            foreach ($itemsInput as $row) {
                $variant = ProductVariant::with('product')->lockForUpdate()->findOrFail($row['product_variant_id']);
                $qty = max(1, intval($row['quantity']));
                $unitPrice = isset($row['unit_price']) && floatval($row['unit_price']) >= 0
                    ? floatval($row['unit_price'])
                    : floatval($variant->selling_price);
                $lineSubtotal = round($unitPrice * $qty, 2);
                $taxRate = floatval($variant->tax_rate ?? 5.00);
                $taxComponent = round($lineSubtotal - ($lineSubtotal / (1 + ($taxRate / 100))), 2);

                $computedItemsSubtotal += $lineSubtotal;
                $computedTax += $taxComponent;

                $preparedItems[] = [
                    'variant' => $variant,
                    'quantity' => $qty,
                    'unit_price' => $unitPrice,
                    'line_subtotal' => $lineSubtotal,
                    'tax_rate' => $taxRate,
                    'tax_amount' => $taxComponent,
                ];
            }

            $totalAmount = $request->filled('total_amount')
                ? round(floatval($request->input('total_amount')), 2)
                : round($computedItemsSubtotal + $shippingCharge, 2);
            $taxAmount = $request->filled('tax_amount')
                ? round(floatval($request->input('tax_amount')), 2)
                : round($computedTax, 2);
            $itemsSubtotal = $computedItemsSubtotal > 0
                ? round($computedItemsSubtotal, 2)
                : max(0, round($totalAmount - $shippingCharge, 2));
            $netSettlement = max(0, round($totalAmount - $marketplaceFee, 2));

            if ($existing) {
                $mode = 'overwritten';
                $order = $existing;
                $replaceItems = filter_var($request->input('replace_items', false), FILTER_VALIDATE_BOOLEAN)
                    || $order->items->count() === 0;

                if ($replaceItems && !empty($preparedItems)) {
                    // Restore prior active order stock before replacing items
                    if (!in_array($order->status, ['cancelled', 'returned', 'pending_verification'], true)) {
                        foreach ($order->items as $oldItem) {
                            if ($oldItem->variant) {
                                InventoryLedgerService::adjustStock($oldItem->variant, intval($oldItem->quantity), 'flipkart_overwrite_reconcile', [
                                    'reference_type' => 'order',
                                    'reference_id' => $order->id,
                                    'reference_label' => $order->order_number,
                                    'notes' => "Reconciled previous item before Flipkart PDF overwrite ({$order->order_number}).",
                                    'created_by' => $user ? $user->id : null,
                                ]);
                            }
                        }
                    }
                    $order->items()->delete();

                    foreach ($preparedItems as $prep) {
                        $variant = $prep['variant'];
                        $order->items()->create([
                            'product_id' => $variant->product_id,
                            'product_variant_id' => $variant->id,
                            'product_name' => $variant->product->name,
                            'variant_name' => $variant->name ?: "{$variant->weight_grams}g Pouch",
                            'weight_grams' => $variant->weight_grams ?: 0,
                            'sku' => $variant->sku,
                            'hsn_code' => $variant->hsn_code ?: '07129090',
                            'unit_price' => $prep['unit_price'],
                            'quantity' => $prep['quantity'],
                            'tax_rate' => $prep['tax_rate'],
                            'tax_amount' => $prep['tax_amount'],
                            'total_price' => $prep['line_subtotal'],
                        ]);

                        if (!in_array($targetStatus, ['cancelled', 'returned', 'pending_verification'], true)) {
                            InventoryLedgerService::adjustStock($variant, -$prep['quantity'], 'order_confirmed', [
                                'reference_type' => 'order',
                                'reference_id' => $order->id,
                                'reference_label' => $order->order_number,
                                'notes' => "Stock updated from Flipkart PDF overwrite ({$order->order_number}).",
                                'created_by' => $user ? $user->id : null,
                            ]);
                        }
                    }
                }

                $updateFields = [
                    'source' => 'flipkart',
                    'external_order_id' => $extOrderId ?: $order->external_order_id,
                    'external_order_item_id' => $request->input('external_order_item_id') ?: $order->external_order_item_id,
                    'flipkart_invoice_number' => $request->input('flipkart_invoice_number') ?: $order->flipkart_invoice_number,
                    'flipkart_invoice_date' => $invoiceDate ?: $order->flipkart_invoice_date,
                    'customer_name' => trim((string) ($request->input('customer_name') ?: $order->customer_name)),
                    'customer_phone' => trim((string) ($request->input('customer_phone') ?: $order->customer_phone)),
                    'shipping_address' => trim((string) ($request->input('shipping_address') ?: $order->shipping_address)),
                    'shipping_city' => trim((string) ($request->input('shipping_city') ?: $order->shipping_city)),
                    'shipping_state' => trim((string) ($request->input('shipping_state') ?: $order->shipping_state)),
                    'shipping_pincode' => trim((string) ($request->input('shipping_pincode') ?: $order->shipping_pincode)),
                    'courier_partner' => trim((string) ($request->input('courier_partner') ?: $order->courier_partner ?: 'Ekart Logistics')),
                    'tracking_number' => $trackingNo ?: $order->tracking_number,
                    'payment_method' => $paymentMethod,
                    'payment_status' => $paymentStatus,
                    'items_subtotal' => $itemsSubtotal ?: $order->items_subtotal,
                    'shipping_charge' => $shippingCharge,
                    'tax_amount' => $taxAmount ?: $order->tax_amount,
                    'total_amount' => $totalAmount ?: $order->total_amount,
                    'marketplace_fee' => $marketplaceFee,
                    'net_settlement_amount' => $netSettlement,
                    'admin_notes' => $request->filled('admin_notes') ? $request->input('admin_notes') : $order->admin_notes,
                    'status' => $targetStatus,
                    'confirmed_at' => $order->confirmed_at ?: ($orderDate ?: now()),
                    'packed_at' => in_array($targetStatus, ['packed', 'shipped', 'delivered'], true) ? ($order->packed_at ?: now()) : $order->packed_at,
                    'shipped_at' => in_array($targetStatus, ['shipped', 'delivered'], true) ? ($order->shipped_at ?: now()) : $order->shipped_at,
                    'delivered_at' => $targetStatus === 'delivered' ? ($order->delivered_at ?: now()) : $order->delivered_at,
                ];
                if ($orderDate) {
                    $updateFields['created_at'] = $orderDate;
                }
                $order->update($updateFields);

                $pdfInfo = $pdfService->storeOrderPdfs($order, $rawBytes, $origName, $user ? $user->id : null);
                $order->logStatusTransition(
                    $order->status,
                    'flipkart_pdf_overwritten',
                    'Existing order overwritten & Flipkart Label/Invoice PDFs attached by ' . ($user ? $user->name : 'Staff') . '.',
                    $user ? $user->id : null
                );
            } else {
                $mode = 'created';
                $orderNumber = Order::generateOrderNumber();

                $order = Order::create([
                    'order_number' => $orderNumber,
                    'external_order_id' => $extOrderId ?: null,
                    'external_order_item_id' => $request->input('external_order_item_id') ?: null,
                    'flipkart_invoice_number' => $request->input('flipkart_invoice_number') ?: null,
                    'flipkart_invoice_date' => $invoiceDate,
                    'customer_name' => trim((string) ($request->input('customer_name') ?: 'Flipkart Buyer')),
                    'customer_email' => 'flipkart@marketplace.local',
                    'customer_phone' => trim((string) ($request->input('customer_phone') ?: 'Flipkart Masked')),
                    'shipping_address' => trim((string) ($request->input('shipping_address') ?: 'Flipkart Fulfillment Address')),
                    'shipping_city' => trim((string) ($request->input('shipping_city') ?: 'India')),
                    'shipping_state' => trim((string) ($request->input('shipping_state') ?: 'India')),
                    'shipping_pincode' => trim((string) ($request->input('shipping_pincode') ?: '000000')),
                    'shipping_country' => 'India',
                    'items_subtotal' => $itemsSubtotal,
                    'shipping_charge' => $shippingCharge,
                    'discount_amount' => 0.00,
                    'tax_amount' => $taxAmount,
                    'total_amount' => $totalAmount,
                    'marketplace_fee' => $marketplaceFee,
                    'net_settlement_amount' => $netSettlement,
                    'courier_partner' => trim((string) ($request->input('courier_partner') ?: 'Ekart Logistics')),
                    'tracking_number' => $trackingNo ?: null,
                    'payment_method' => $paymentMethod,
                    'payment_status' => $paymentStatus,
                    'payment_reference_id' => $extOrderId ?: null,
                    'status' => $targetStatus,
                    'confirmed_at' => $orderDate ?: now(),
                    'packed_at' => in_array($targetStatus, ['packed', 'shipped', 'delivered'], true) ? now() : null,
                    'shipped_at' => in_array($targetStatus, ['shipped', 'delivered'], true) ? now() : null,
                    'delivered_at' => $targetStatus === 'delivered' ? now() : null,
                    'call_verified' => true,
                    'call_verified_at' => now(),
                    'call_verified_by' => $user ? $user->id : null,
                    'admin_notes' => $request->input('admin_notes') ?: 'Imported via Flipkart Label/Invoice PDF',
                    'source' => 'flipkart',
                ]);

                if ($orderDate) {
                    $order->created_at = $orderDate;
                    $order->save();
                }

                foreach ($preparedItems as $prep) {
                    $variant = $prep['variant'];
                    $order->items()->create([
                        'product_id' => $variant->product_id,
                        'product_variant_id' => $variant->id,
                        'product_name' => $variant->product->name,
                        'variant_name' => $variant->name ?: "{$variant->weight_grams}g Pouch",
                        'weight_grams' => $variant->weight_grams ?: 0,
                        'sku' => $variant->sku,
                        'hsn_code' => $variant->hsn_code ?: '07129090',
                        'unit_price' => $prep['unit_price'],
                        'quantity' => $prep['quantity'],
                        'tax_rate' => $prep['tax_rate'],
                        'tax_amount' => $prep['tax_amount'],
                        'total_price' => $prep['line_subtotal'],
                    ]);

                    InventoryLedgerService::adjustStock($variant, -$prep['quantity'], 'order_confirmed', [
                        'reference_type' => 'order',
                        'reference_id' => $order->id,
                        'reference_label' => $order->order_number,
                        'notes' => "Stock deducted upon Flipkart PDF import ({$order->order_number}).",
                        'created_by' => $user ? $user->id : null,
                    ]);
                }

                $pdfInfo = $pdfService->storeOrderPdfs($order, $rawBytes, $origName, $user ? $user->id : null);
                $order->logStatusTransition(
                    $order->status,
                    'flipkart_pdf_created',
                    'Order auto-generated from Flipkart Label/Invoice PDF by ' . ($user ? $user->name : 'Staff') . '.',
                    $user ? $user->id : null
                );
            }

            return response()->json([
                'success' => true,
                'mode' => $mode,
                'message' => $mode === 'overwritten'
                    ? "Existing Order {$order->order_number} overwritten and Flipkart Label & Invoice PDFs saved."
                    : "Order {$order->order_number} generated from Flipkart PDF with Label & Invoice saved.",
                'pdf_info' => $pdfInfo,
                'order' => $order->fresh(['items.product', 'items.variant', 'callVerifier:id,name', 'paymentVerifier:id,name', 'returnProcessor:id,name', 'statusLogs.user:id,name']),
            ], $mode === 'created' ? 201 : 200);
        });
    }

    /**
     * Attach or replace Flipkart Label/Invoice PDF directly on an existing order.
     */
    public function uploadFlipkartPdfToOrder(Request $request, $id)
    {
        $order = Order::findOrFail($id);
        $request->validate([
            'pdf' => 'required|file|mimes:pdf|max:15360',
            'sync_metadata' => 'nullable|boolean',
        ]);

        $file = $request->file('pdf');
        $rawBytes = file_get_contents($file->getRealPath());
        if ($rawBytes === false || $rawBytes === '') {
            return response()->json(['message' => 'Could not read uploaded PDF.'], 422);
        }

        $user = auth()->user();
        $pdfService = app(FlipkartPdfService::class);
        $parsed = $pdfService->parsePdf($rawBytes);

        if ($request->boolean('sync_metadata', true)) {
            $updates = [];
            if (empty($order->external_order_id) && !empty($parsed['external_order_id'])) {
                $updates['external_order_id'] = $parsed['external_order_id'];
            }
            if (empty($order->tracking_number) && !empty($parsed['tracking_number'])) {
                $updates['tracking_number'] = $parsed['tracking_number'];
            }
            if (empty($order->flipkart_invoice_number) && !empty($parsed['flipkart_invoice_number'])) {
                $updates['flipkart_invoice_number'] = $parsed['flipkart_invoice_number'];
            }
            if (empty($order->flipkart_invoice_date) && !empty($parsed['flipkart_invoice_date'])) {
                $updates['flipkart_invoice_date'] = Carbon::parse($parsed['flipkart_invoice_date']);
            }
            if (!empty($updates)) {
                $order->update($updates);
            }
        }

        $pdfInfo = $pdfService->storeOrderPdfs($order, $rawBytes, $file->getClientOriginalName(), $user ? $user->id : null);
        $order->logStatusTransition(
            $order->status,
            'flipkart_pdf_attached',
            'Flipkart Label/Invoice PDF attached to order by ' . ($user ? $user->name : 'Staff') . '.',
            $user ? $user->id : null
        );

        return response()->json([
            'success' => true,
            'message' => 'Flipkart PDF saved on order (Label + Invoice ready to print/download).',
            'pdf_info' => $pdfInfo,
            'order' => $order->fresh(['items.product', 'items.variant', 'callVerifier:id,name', 'paymentVerifier:id,name', 'returnProcessor:id,name', 'statusLogs.user:id,name']),
        ]);
    }

    /**
     * Stream saved Flipkart Label, Tax Invoice, or Combined 1-page PDF from MySQL.
     */
    public function downloadFlipkartPdf(Request $request, $id)
    {
        $order = Order::findOrFail($id);
        $type = strtolower((string) $request->query('type', 'combined'));

        $desiredDocType = match ($type) {
            'label', 'slip', 'shipping_label' => 'flipkart_label',
            'invoice', 'tax_invoice' => 'flipkart_invoice',
            default => 'flipkart_combined',
        };

        $doc = OrderDocument::where('order_id', $order->id)
            ->where('doc_type', $desiredDocType)
            ->first();

        // Fallback to combined 1-page PDF if half-page split isn't present
        if (!$doc && $desiredDocType !== 'flipkart_combined') {
            $doc = OrderDocument::where('order_id', $order->id)
                ->where('doc_type', 'flipkart_combined')
                ->first();
        }

        if (!$doc) {
            return response()->json(['message' => 'No Flipkart PDF stored for this order yet.'], 404);
        }

        $bytes = base64_decode($doc->file_data_b64, true);
        if ($bytes === false) {
            return response()->json(['message' => 'Stored PDF unreadable.'], 500);
        }

        $disposition = $request->boolean('download') ? 'attachment' : 'inline';
        $safeName = str_replace(['"', "\r", "\n"], '', $doc->file_name);

        return response($bytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Length' => strlen($bytes),
            'Content-Disposition' => "{$disposition}; filename=\"{$safeName}\"",
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
