<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Coupon;
use App\Models\CouponUsage;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class AdminCouponController extends Controller
{
    /**
     * Get paginated coupons list with filter tabs & metrics
     */
    public function index(Request $request)
    {
        $status = $request->query('status', 'all');
        $search = strtolower(trim($request->query('search', '')));
        $perPage = intval($request->query('per_page', 20));

        $query = Coupon::withCount('usages')->orderBy('id', 'desc');

        $now = now();

        if ($status === 'active') {
            $query->where('is_active', true)
                  ->where(function ($q) use ($now) {
                      $q->whereNull('start_date')->orWhere('start_date', '<=', $now);
                  })
                  ->where(function ($q) use ($now) {
                      $q->whereNull('end_date')->orWhere('end_date', '>=', $now);
                  });
        } elseif ($status === 'scheduled') {
            $query->where('start_date', '>', $now);
        } elseif ($status === 'expired') {
            $query->where(function ($q) use ($now) {
                $q->where('is_active', false)
                  ->orWhere('end_date', '<', $now);
            });
        }

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('code', 'LIKE', "%{$search}%")
                  ->orWhere('description', 'LIKE', "%{$search}%");
            });
        }

        $coupons = $query->paginate($perPage);

        // Overall Metrics
        $totalCoupons = Coupon::count();
        $activeCoupons = Coupon::where('is_active', true)
            ->where(function ($q) use ($now) {
                $q->whereNull('start_date')->orWhere('start_date', '<=', $now);
            })
            ->where(function ($q) use ($now) {
                $q->whereNull('end_date')->orWhere('end_date', '>=', $now);
            })
            ->count();

        $totalRedemptions = CouponUsage::count();
        $totalDiscountGiven = floatval(CouponUsage::sum('discount_amount'));
        
        $mostPopular = Coupon::orderBy('total_used_count', 'desc')->first();

        return response()->json([
            'coupons' => $coupons,
            'metrics' => [
                'total_coupons' => $totalCoupons,
                'active_coupons' => $activeCoupons,
                'total_redemptions' => $totalRedemptions,
                'total_discount_given' => $totalDiscountGiven,
                'most_popular_code' => $mostPopular && $mostPopular->total_used_count > 0 ? $mostPopular->code : 'None yet',
            ],
        ]);
    }

    /**
     * Store new coupon
     */
    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'code' => 'required|string|max:50|unique:coupons,code',
            'description' => 'nullable|string|max:255',
            'discount_type' => 'required|string|in:percentage,fixed_amount,free_shipping',
            'discount_value' => 'required|numeric|min:0',
            'max_discount_amount' => 'nullable|numeric|min:0',
            'min_order_value' => 'nullable|numeric|min:0',
            'usage_limit_total' => 'nullable|integer|min:1',
            'usage_limit_per_user' => 'nullable|integer|min:1',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date|after_or_equal:start_date',
            'first_order_only' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Please check the coupon parameters.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $code = strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', trim($request->code)));

        $coupon = Coupon::create([
            'code' => $code,
            'description' => $request->description,
            'discount_type' => $request->discount_type,
            'discount_value' => floatval($request->discount_value),
            'max_discount_amount' => $request->filled('max_discount_amount') ? floatval($request->max_discount_amount) : null,
            'min_order_value' => floatval($request->min_order_value ?? 0.00),
            'usage_limit_total' => $request->filled('usage_limit_total') ? intval($request->usage_limit_total) : null,
            'usage_limit_per_user' => intval($request->usage_limit_per_user ?? 1),
            'start_date' => $request->start_date,
            'end_date' => $request->end_date,
            'first_order_only' => filter_var($request->first_order_only, FILTER_VALIDATE_BOOLEAN),
            'is_active' => $request->has('is_active') ? filter_var($request->is_active, FILTER_VALIDATE_BOOLEAN) : true,
        ]);

        return response()->json([
            'success' => true,
            'message' => "Coupon '{$coupon->code}' created successfully.",
            'coupon' => $coupon,
        ], 201);
    }

    /**
     * Show coupon details and redemptions history
     */
    public function show($id)
    {
        $coupon = Coupon::with(['usages.order', 'usages.user:id,name,email'])->findOrFail($id);

        return response()->json([
            'coupon' => $coupon,
        ]);
    }

    /**
     * Update coupon
     */
    public function update(Request $request, $id)
    {
        $coupon = Coupon::findOrFail($id);

        $validator = Validator::make($request->all(), [
            'code' => 'required|string|max:50|unique:coupons,code,' . $coupon->id,
            'description' => 'nullable|string|max:255',
            'discount_type' => 'required|string|in:percentage,fixed_amount,free_shipping',
            'discount_value' => 'required|numeric|min:0',
            'max_discount_amount' => 'nullable|numeric|min:0',
            'min_order_value' => 'nullable|numeric|min:0',
            'usage_limit_total' => 'nullable|integer|min:1',
            'usage_limit_per_user' => 'nullable|integer|min:1',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date',
            'first_order_only' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Please check the coupon parameters.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $code = strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', trim($request->code)));

        $coupon->update([
            'code' => $code,
            'description' => $request->description,
            'discount_type' => $request->discount_type,
            'discount_value' => floatval($request->discount_value),
            'max_discount_amount' => $request->filled('max_discount_amount') ? floatval($request->max_discount_amount) : null,
            'min_order_value' => floatval($request->min_order_value ?? 0.00),
            'usage_limit_total' => $request->filled('usage_limit_total') ? intval($request->usage_limit_total) : null,
            'usage_limit_per_user' => intval($request->usage_limit_per_user ?? 1),
            'start_date' => $request->start_date,
            'end_date' => $request->end_date,
            'first_order_only' => filter_var($request->first_order_only, FILTER_VALIDATE_BOOLEAN),
            'is_active' => filter_var($request->is_active, FILTER_VALIDATE_BOOLEAN),
        ]);

        return response()->json([
            'success' => true,
            'message' => "Coupon '{$coupon->code}' updated successfully.",
            'coupon' => $coupon,
        ]);
    }

    /**
     * Delete coupon
     */
    public function destroy($id)
    {
        $coupon = Coupon::findOrFail($id);
        $code = $coupon->code;
        $coupon->delete();

        return response()->json([
            'success' => true,
            'message' => "Coupon '{$code}' deleted successfully.",
        ]);
    }

    /**
     * Toggle Active Status
     */
    public function toggleStatus($id)
    {
        $coupon = Coupon::findOrFail($id);
        $coupon->is_active = !$coupon->is_active;
        $coupon->save();

        $statusLabel = $coupon->is_active ? 'Activated' : 'Deactivated';

        return response()->json([
            'success' => true,
            'message' => "Coupon '{$coupon->code}' is now {$statusLabel}.",
            'coupon' => $coupon,
        ]);
    }
}
