<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ShippingRule extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'code',
        'rule_type',
        'base_charge',
        'free_shipping_threshold',
        'min_order_value',
        'base_weight_grams',
        'weight_rate_per_kg',
        'estimated_days_min',
        'estimated_days_max',
        'is_cod_allowed',
        'cod_charge',
        'is_active',
        'is_default',
    ];

    protected $casts = [
        'base_charge' => 'decimal:2',
        'free_shipping_threshold' => 'decimal:2',
        'min_order_value' => 'decimal:2',
        'weight_rate_per_kg' => 'decimal:2',
        'cod_charge' => 'decimal:2',
        'base_weight_grams' => 'integer',
        'estimated_days_min' => 'integer',
        'estimated_days_max' => 'integer',
        'is_cod_allowed' => 'boolean',
        'is_active' => 'boolean',
        'is_default' => 'boolean',
    ];

    public function pincodes(): HasMany
    {
        return $this->hasMany(ShippingPincode::class);
    }

    /**
     * Compute delivery fee for given cart subtotal & package weight.
     */
    public function computeCharge(float $cartTotal, int $weightGrams = 250): array
    {
        $freeThreshold = floatval($this->free_shipping_threshold ?? 0.00);
        $isFree = $freeThreshold > 0 && $cartTotal >= $freeThreshold;

        if ($isFree) {
            $charge = 0.00;
        } else {
            $charge = floatval($this->base_charge);

            // Weight tiered surcharge for packages exceeding base weight
            if ($this->rule_type === 'weight_tiered' && $weightGrams > $this->base_weight_grams) {
                $extraWeight = $weightGrams - $this->base_weight_grams;
                $extraKg = ceil($extraWeight / 1000);
                $charge += ($extraKg * floatval($this->weight_rate_per_kg ?? 40.00));
            }
        }

        $deliveryDays = "{$this->estimated_days_min}-{$this->estimated_days_max} Days";

        return [
            'shipping_charge' => round($charge, 2),
            'is_free_shipping' => $isFree,
            'free_shipping_threshold' => $freeThreshold,
            'estimated_delivery_time' => $deliveryDays,
            'is_cod_available' => $this->is_cod_allowed,
            'cod_charge' => floatval($this->cod_charge ?? 0.00),
            'rule_name' => $this->name,
        ];
    }
}
