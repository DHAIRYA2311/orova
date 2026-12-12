<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;

class Coupon extends Model
{
    use HasFactory;

    protected $fillable = [
        'code',
        'description',
        'discount_type',
        'discount_value',
        'max_discount_amount',
        'min_order_value',
        'usage_limit_total',
        'usage_limit_per_user',
        'total_used_count',
        'start_date',
        'end_date',
        'first_order_only',
        'is_active',
    ];

    protected $casts = [
        'discount_value' => 'decimal:2',
        'max_discount_amount' => 'decimal:2',
        'min_order_value' => 'decimal:2',
        'usage_limit_total' => 'integer',
        'usage_limit_per_user' => 'integer',
        'total_used_count' => 'integer',
        'start_date' => 'datetime',
        'end_date' => 'datetime',
        'first_order_only' => 'boolean',
        'is_active' => 'boolean',
    ];

    public function usages(): HasMany
    {
        return $this->hasMany(CouponUsage::class)->orderBy('created_at', 'desc');
    }

    public function orders(): HasManyThrough
    {
        return $this->hasManyThrough(Order::class, CouponUsage::class, 'coupon_id', 'id', 'id', 'order_id');
    }

    /**
     * Check if coupon is currently valid for given cart & customer
     */
    public function validateForCart(float $cartTotal, ?string $customerPhone = null, ?string $customerEmail = null, ?int $userId = null): array
    {
        if (!$this->is_active) {
            return ['valid' => false, 'message' => "Coupon code '{$this->code}' is no longer active."];
        }

        $now = now();
        if ($this->start_date && $now->lt($this->start_date)) {
            return ['valid' => false, 'message' => "Coupon code '{$this->code}' starts on " . $this->start_date->format('d M Y') . "."];
        }

        if ($this->end_date && $now->gt($this->end_date)) {
            return ['valid' => false, 'message' => "Coupon code '{$this->code}' expired on " . $this->end_date->format('d M Y') . "."];
        }

        if ($cartTotal < floatval($this->min_order_value)) {
            return [
                'valid' => false, 
                'message' => "Add ₹" . number_format($this->min_order_value - $cartTotal, 2) . " more to use coupon '{$this->code}'. Minimum order value is ₹" . number_format($this->min_order_value, 2) . "."
            ];
        }

        if ($this->usage_limit_total && $this->total_used_count >= $this->usage_limit_total) {
            return ['valid' => false, 'message' => "Coupon code '{$this->code}' has reached its maximum total redemption limit."];
        }

        // Check per-user usage limit
        if ($this->usage_limit_per_user) {
            $userUsageQuery = $this->usages();
            $userUsageQuery->where(function ($q) use ($userId, $customerPhone, $customerEmail) {
                if ($userId) $q->orWhere('user_id', $userId);
                if ($customerPhone) $q->orWhere('customer_phone', 'LIKE', "%{$customerPhone}%");
                if ($customerEmail) $q->orWhere('customer_email', strtolower($customerEmail));
            });

            $usedTimes = $userUsageQuery->count();
            if ($usedTimes >= $this->usage_limit_per_user) {
                return ['valid' => false, 'message' => "You have already used coupon '{$this->code}' the maximum allowed number of times ({$this->usage_limit_per_user}x)."];
            }
        }

        // Check first order only rule
        if ($this->first_order_only) {
            $priorOrdersQuery = Order::where('status', '!=', 'cancelled');
            $priorOrdersQuery->where(function ($q) use ($userId, $customerPhone, $customerEmail) {
                if ($userId) $q->orWhere('customer_id', $userId);
                if ($customerPhone) $q->orWhere('customer_phone', 'LIKE', "%{$customerPhone}%");
                if ($customerEmail) $q->orWhere('customer_email', strtolower($customerEmail));
            });

            if ($priorOrdersQuery->exists()) {
                return ['valid' => false, 'message' => "Coupon '{$this->code}' is strictly valid for first-time buyers only."];
            }
        }

        return ['valid' => true, 'message' => 'Coupon code applied successfully!'];
    }

    /**
     * Compute actual discount amount
     */
    public function computeDiscount(float $cartTotal, float $shippingCharge = 0.00): float
    {
        $discount = 0.00;

        if ($this->discount_type === 'percentage') {
            $discount = round($cartTotal * (floatval($this->discount_value) / 100), 2);
            if ($this->max_discount_amount && $discount > floatval($this->max_discount_amount)) {
                $discount = floatval($this->max_discount_amount);
            }
        } elseif ($this->discount_type === 'fixed_amount') {
            $discount = min($cartTotal, floatval($this->discount_value));
        } elseif ($this->discount_type === 'free_shipping') {
            $discount = $shippingCharge;
        }

        return round($discount, 2);
    }
}
