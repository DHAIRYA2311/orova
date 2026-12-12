<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Coupon;
use Illuminate\Http\Request;

class PublicCouponController extends Controller
{
    /**
     * Apply & Validate Promo Code for Cart / Checkout
     */
    public function apply(Request $request)
    {
        $request->validate([
            'code' => 'required|string',
            'cart_total' => 'required|numeric|min:0',
            'shipping_charge' => 'nullable|numeric|min:0',
            'customer_phone' => 'nullable|string',
            'customer_email' => 'nullable|email',
        ]);

        $code = strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', trim($request->code)));
        $cartTotal = floatval($request->cart_total);
        $shippingCharge = floatval($request->shipping_charge ?? 0.00);
        $phone = $request->customer_phone;
        $email = $request->customer_email;
        $userId = auth('sanctum')->id();

        $coupon = Coupon::where('code', $code)->first();

        if (!$coupon) {
            return response()->json([
                'valid' => false,
                'message' => "Coupon code '{$code}' does not exist.",
            ], 422);
        }

        $validation = $coupon->validateForCart($cartTotal, $phone, $email, $userId);

        if (!$validation['valid']) {
            return response()->json([
                'valid' => false,
                'message' => $validation['message'],
            ], 422);
        }

        $discountAmount = $coupon->computeDiscount($cartTotal, $shippingCharge);

        return response()->json([
            'valid' => true,
            'code' => $coupon->code,
            'discount_type' => $coupon->discount_type,
            'discount_value' => floatval($coupon->discount_value),
            'discount_amount' => $discountAmount,
            'description' => $coupon->description,
            'message' => "Promo code '{$coupon->code}' applied! You saved ₹" . number_format($discountAmount, 2) . ".",
        ]);
    }
}
