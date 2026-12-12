<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ShippingPincode extends Model
{
    use HasFactory;

    protected $fillable = [
        'shipping_rule_id',
        'pincode',
        'city_district',
        'state',
        'zone_tier',
        'courier_partner',
        'estimated_delivery_days',
        'is_serviceable',
        'is_cod_available',
    ];

    protected $casts = [
        'is_serviceable' => 'boolean',
        'is_cod_available' => 'boolean',
    ];

    public function shippingRule(): BelongsTo
    {
        return $this->belongsTo(ShippingRule::class);
    }

    public function scopeServiceable($query)
    {
        return $query->where('is_serviceable', true);
    }

    public function scopeCodAvailable($query)
    {
        return $query->where('is_cod_available', true);
    }
}
