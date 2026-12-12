<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\ProductVariant;
use App\Models\ShippingPincode;
use App\Models\ShippingRule;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class PublicCheckoutController extends Controller
{
    /**
     * Calculate dynamic shipping charge based on pincode & cart total
     */
    public function calculateShipping(Request $request)
    {
        $request->validate([
            'pincode' => 'required|string',
            'cart_total' => 'required|numeric|min:0',
            'cart_weight_grams' => 'nullable|integer|min:0',
        ]);

        $pincode = trim($request->pincode);
        $cartTotal = floatval($request->cart_total);
        $cartWeight = intval($request->cart_weight_grams ?? 250);

        // Basic Indian 6-digit pincode format validation
        if (!preg_match('/^[1-9][0-9]{5}$/', $pincode)) {
            return response()->json([
                'available' => false,
                'message' => 'Please enter a valid 6-digit Indian PIN code.',
                'shipping_charge' => 0,
            ], 422);
        }

        // Look up pincode in database
        $pincodeRecord = ShippingPincode::where('pincode', $pincode)->first();

        // If explicitly registered as unserviceable
        if ($pincodeRecord && !$pincodeRecord->is_serviceable) {
            return response()->json([
                'available' => false,
                'message' => "PIN code {$pincode} ({$pincodeRecord->city_district}, {$pincodeRecord->state}) is currently unserviceable. Join our waitlist to get notified when we deliver to your area!",
                'shipping_charge' => 0,
                'is_serviceable' => false,
                'city' => $pincodeRecord->city_district,
                'state' => $pincodeRecord->state,
            ]);
        }

        // Resolve shipping rule: specific rule linked to pincode, or active default rule
        $rule = null;
        if ($pincodeRecord && $pincodeRecord->shipping_rule_id) {
            $rule = ShippingRule::where('id', $pincodeRecord->shipping_rule_id)
                ->where('is_active', true)
                ->first();
        }

        if (!$rule) {
            $rule = ShippingRule::where('is_default', true)
                ->where('is_active', true)
                ->first()
                ?: ShippingRule::where('is_active', true)->first();
        }

        // If no rule exists in database, use standard artisanal default
        if ($rule) {
            $calc = $rule->computeCharge($cartTotal, $cartWeight);
            $shippingCharge = $calc['shipping_charge'];
            $isFreeShipping = $calc['is_free_shipping'];
            $freeShippingThreshold = $calc['free_shipping_threshold'];
            $estimatedTime = $pincodeRecord?->estimated_delivery_days ?: $calc['estimated_delivery_time'];
            $isCod = $pincodeRecord ? ($pincodeRecord->is_cod_available && $calc['is_cod_available']) : $calc['is_cod_available'];
            $courier = $pincodeRecord?->courier_partner ?: 'Delhivery';
        } else {
            $freeShippingThreshold = 499.00;
            $isFreeShipping = $cartTotal >= $freeShippingThreshold;
            $shippingCharge = $isFreeShipping ? 0.00 : 50.00;
            $estimatedTime = $pincodeRecord?->estimated_delivery_days ?: '3 - 5 Business Days';
            $isCod = $pincodeRecord ? $pincodeRecord->is_cod_available : true;
            $courier = $pincodeRecord?->courier_partner ?: 'Delhivery';
        }

        $city = $pincodeRecord?->city_district;
        $state = $pincodeRecord?->state;
        $locationMsg = $city ? " ({$city}, {$state})" : "";

        return response()->json([
            'available' => true,
            'message' => $isFreeShipping 
                ? "Free Artisanal Delivery unlocked for {$pincode}{$locationMsg}!" 
                : "Fast Courier Delivery to {$pincode}{$locationMsg} via {$courier}",
            'shipping_charge' => $shippingCharge,
            'is_free_shipping' => $isFreeShipping,
            'free_shipping_threshold' => $freeShippingThreshold,
            'estimated_delivery_time' => $estimatedTime,
            'is_cod_available' => $isCod,
            'courier_partner' => $courier,
            'city' => $city,
            'state' => $state,
        ]);
    }

    /**
     * Handle Public Storefront Checkout
     */
    public function checkout(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'first_name' => 'required|string|max:100',
            'last_name' => 'required|string|max:100',
            'email' => 'required|email|max:150',
            'phone' => 'required|string|max:20',
            'address' => 'required|string|max:500',
            'city' => 'required|string|max:100',
            'state' => 'required|string|max:100',
            'pincode' => 'required|string|max:10',
            'cart_items' => 'required|array|min:1',
            'cart_items.*.quantity' => 'required|integer|min:1',
            'payment_method' => 'nullable|string|in:upi_qr,cod,bank_transfer',
            'customer_notes' => 'nullable|string|max:500',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Please check the entered checkout information.',
                'errors' => $validator->errors(),
            ], 422);
        }

        if (\App\Models\Setting::get('checkout_booking_paused', false)) {
            $profile = \App\Models\Setting::getBrandProfile();
            $wa = $profile['whatsapp_number'] ?: $profile['support_phone'];
            $pausedMsg = trim((string) \App\Models\Setting::get('checkout_paused_message', ''));
            return response()->json([
                'success' => false,
                'message' => ($pausedMsg ?: 'Currently we are not accepting payments online or direct booking.') . ($wa ? " Kindly WhatsApp us on {$wa}." : ''),
            ], 422);
        }

        if ($request->input('payment_method') === 'cod' && !\App\Models\Setting::get('enable_cod', false)) {
            return response()->json([
                'success' => false,
                'message' => 'Cash on Delivery (COD) is not available for parcel delivery.',
            ], 422);
        }

        $cartItemsData = $request->cart_items;
        $customerName = trim($request->first_name . ' ' . $request->last_name);

        return DB::transaction(function () use ($request, $cartItemsData, $customerName) {
            $itemsSubtotal = 0.00;
            $totalTax = 0.00;
            $validatedItems = [];

            // 1. Validate Variant Existence & Stock
            foreach ($cartItemsData as $item) {
                // Support both item.variant_id or composite item.id ("{productId}-{variantId}")
                $rawId = strval($item['variant_id'] ?? $item['product_variant_id'] ?? $item['id'] ?? '');
                $variantId = null;

                if (str_contains($rawId, '-')) {
                    $parts = explode('-', $rawId);
                    $variantId = intval(end($parts));
                } elseif (is_numeric($rawId)) {
                    $variantId = intval($rawId);
                }

                $variant = ProductVariant::with('product')->lockForUpdate()->find($variantId);

                // If not found directly by ID, check if rawId was a Product ID and grab its primary active variant
                if (!$variant && is_numeric($rawId)) {
                    $variant = ProductVariant::with('product')
                        ->where('product_id', intval($rawId))
                        ->where('is_active', true)
                        ->lockForUpdate()
                        ->first();
                }

                if (!$variant) {
                    return response()->json([
                        'success' => false,
                        'message' => 'One of the selected pouch items is no longer available.',
                    ], 422);
                }

                if (!$variant->is_active) {
                    return response()->json([
                        'success' => false,
                        'message' => "{$variant->product->name} ({$variant->name}) is currently out of season or disabled.",
                    ], 422);
                }

                // Check available stock
                if ($variant->stock_quantity < $requestedQty) {
                    return response()->json([
                        'success' => false,
                        'message' => "Insufficient stock for {$variant->product->name} ({$variant->name}). Only {$variant->stock_quantity} pouches left on shelf.",
                    ], 422);
                }

                $unitPrice = floatval($variant->selling_price);
                $lineSubtotal = round($unitPrice * $requestedQty, 2);
                
                // GST rate (5% standard for dehydrated food HSN 07129090)
                $taxRate = floatval($variant->tax_rate ?? 5.00);
                // Prices in India are GST-inclusive, compute component for invoice:
                $taxComponent = round($lineSubtotal - ($lineSubtotal / (1 + ($taxRate / 100))), 2);

                $itemsSubtotal += $lineSubtotal;
                $totalTax += $taxComponent;

                $validatedItems[] = [
                    'variant' => $variant,
                    'quantity' => $requestedQty,
                    'unit_price' => $unitPrice,
                    'line_subtotal' => $lineSubtotal,
                    'tax_rate' => $taxRate,
                    'tax_amount' => $taxComponent,
                ];
            }

            // 2. Shipping calculation
            $freeShippingThreshold = 499.00;
            $shippingCharge = ($itemsSubtotal >= $freeShippingThreshold) ? 0.00 : 50.00;

            // 2b. Coupon Discount Calculation
            $discountAmount = 0.00;
            $appliedCoupon = null;
            if ($request->filled('coupon_code')) {
                $couponCode = strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', trim($request->coupon_code)));
                $appliedCoupon = \App\Models\Coupon::where('code', $couponCode)->first();
                if ($appliedCoupon) {
                    $validation = $appliedCoupon->validateForCart(
                        $itemsSubtotal, 
                        $request->phone, 
                        $request->email, 
                        auth('sanctum')->id()
                    );
                    if ($validation['valid']) {
                        $discountAmount = $appliedCoupon->computeDiscount($itemsSubtotal, $shippingCharge);
                        if ($appliedCoupon->discount_type === 'free_shipping') {
                            $shippingCharge = 0.00;
                        }
                    }
                }
            }

            $totalAmount = max(0, round($itemsSubtotal + $shippingCharge - $discountAmount, 2));

            // 3. Generate Order Record
            $orderNumber = Order::generateOrderNumber();
            $paymentMethod = $request->payment_method ?? 'upi_qr';

            $order = Order::create([
                'order_number' => $orderNumber,
                'customer_id' => auth('sanctum')->id() ?? null,
                'customer_name' => $customerName,
                'customer_email' => $request->email,
                'customer_phone' => $request->phone,
                'shipping_address' => $request->address,
                'shipping_city' => $request->city,
                'shipping_state' => $request->state,
                'shipping_pincode' => $request->pincode,
                'shipping_country' => 'India',
                'items_subtotal' => $itemsSubtotal,
                'shipping_charge' => $shippingCharge,
                'discount_amount' => $discountAmount,
                'tax_amount' => $totalTax,
                'total_amount' => $totalAmount,
                'payment_method' => $paymentMethod,
                'payment_status' => 'pending',
                'status' => 'pending_verification', // Awaiting Phone Call & UPI Verification
                'customer_notes' => $request->customer_notes,
                'source' => 'web_store',
            ]);

            // Record Coupon Usage if applied
            if ($appliedCoupon && $discountAmount > 0) {
                $appliedCoupon->increment('total_used_count');
                \App\Models\CouponUsage::create([
                    'coupon_id' => $appliedCoupon->id,
                    'order_id' => $order->id,
                    'user_id' => auth('sanctum')->id(),
                    'customer_phone' => $request->phone,
                    'customer_email' => $request->email,
                    'discount_amount' => $discountAmount,
                ]);
            }

            // 4. Create Order Line Items
            foreach ($validatedItems as $valItem) {
                $variant = $valItem['variant'];
                $order->items()->create([
                    'product_id' => $variant->product_id,
                    'product_variant_id' => $variant->id,
                    'product_name' => $variant->product->name,
                    'variant_name' => $variant->name ?: "{$variant->weight_grams}g Pouch",
                    'weight_grams' => $variant->weight_grams ?: 0,
                    'sku' => $variant->sku,
                    'hsn_code' => $variant->hsn_code ?: '07129090',
                    'unit_price' => $valItem['unit_price'],
                    'quantity' => $valItem['quantity'],
                    'tax_rate' => $valItem['tax_rate'],
                    'tax_amount' => $valItem['tax_amount'],
                    'total_price' => $valItem['line_subtotal'],
                ]);
            }

            // 5. Log Initial Status Transition
            $order->logStatusTransition(
                'pending_verification',
                'order_placed',
                "Order placed by customer via Web Store. Awaiting operations phone call confirmation & UPI QR payment verification."
            );

            // 6. Generate UPI QR details using configured Settings
            $upiId = trim((string) \App\Models\Setting::get('bank_upi_id', ''));
            $staticQrUrl = trim((string) \App\Models\Setting::get('static_qr_url', ''));
            $merchantName = \App\Models\Setting::getBrandDisplayName();
            $encodedName = rawurlencode($merchantName);
            $amountFormatted = number_format($totalAmount, 2, '.', '');
            $transNote = rawurlencode("Order " . $orderNumber);
            $upiUri = $upiId ? "upi://pay?pa={$upiId}&pn={$encodedName}&am={$amountFormatted}&cu=INR&tn={$transNote}" : '';
            
            // Standard dynamic QR code endpoint (plus optional static QR configured in Settings)
            $qrCodeUrl = $upiUri ? ("https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=" . urlencode($upiUri)) : '';

            DB::afterCommit(function () use ($order) {
                \App\Services\CustomerNotificationService::sendOrderPlacedEmail($order);
            });

            return response()->json([
                'success' => true,
                'order_number' => $order->order_number,
                'order_id' => $order->id,
                'total_amount' => $totalAmount,
                'payment_method' => $paymentMethod,
                'upi_id' => $upiId,
                'upi_uri' => $upiUri,
                'upi_qr_url' => $qrCodeUrl,
                'static_qr_url' => $staticQrUrl,
                'message' => 'Your order has been reserved! Please complete the UPI payment using the QR code. Our team will call you to confirm before packing.',
            ], 201);
        });
    }

    /**
     * Submit UPI UTR / Transaction Reference ID by Customer
     */
    public function submitUtr(Request $request, $orderNumber)
    {
        $request->validate([
            'payment_reference_id' => 'required|string|min:6|max:50',
        ]);

        $order = Order::where('order_number', $orderNumber)->firstOrFail();

        $utr = trim($request->payment_reference_id);
        $order->payment_reference_id = $utr;
        $order->save();

        $order->logStatusTransition(
            $order->status,
            'utr_submitted',
            "Customer submitted UPI Transaction / UTR Ref: {$utr}."
        );

        return response()->json([
            'success' => true,
            'message' => 'UPI transaction reference recorded! Our team will verify this during your order confirmation call.',
            'payment_reference_id' => $utr,
        ]);
    }

    /**
     * Get Public Order Summary for Checkout Success Page
     */
    public function getOrder($orderNumber)
    {
        $order = Order::with(['items.product', 'items.variant'])
            ->where('order_number', $orderNumber)
            ->firstOrFail();

        $amountFormatted = number_format($order->total_amount, 2, '.', '');
        $upiId = trim((string) \App\Models\Setting::get('bank_upi_id', ''));
        $staticQrUrl = trim((string) \App\Models\Setting::get('static_qr_url', ''));
        $merchantName = \App\Models\Setting::getBrandDisplayName();
        $encodedName = rawurlencode($merchantName);
        $transNote = rawurlencode("Order " . $order->order_number);
        $upiUri = $upiId ? "upi://pay?pa={$upiId}&pn={$encodedName}&am={$amountFormatted}&cu=INR&tn={$transNote}" : '';
        $qrCodeUrl = $upiUri ? ("https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=" . urlencode($upiUri)) : '';

        return response()->json([
            'order' => $order,
            'upi_id' => $upiId,
            'upi_uri' => $upiUri,
            'upi_qr_url' => $qrCodeUrl,
            'static_qr_url' => $staticQrUrl,
        ]);
    }
}
