<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ProductVariant extends Model
{
    use HasFactory;

    protected $fillable = [
        'product_id',
        'name',
        'weight_grams',
        'sku',
        'barcode',
        'hsn_code',
        'tax_rate',
        'packaging_type',
        'mrp',
        'selling_price',
        'cost_price',
        'stock_quantity',
        'low_stock_threshold',
        'is_active',
    ];

    protected $casts = [
        'weight_grams' => 'integer',
        'tax_rate' => 'decimal:2',
        'mrp' => 'decimal:2',
        'selling_price' => 'decimal:2',
        'cost_price' => 'decimal:2',
        'stock_quantity' => 'integer',
        'low_stock_threshold' => 'integer',
        'is_active' => 'boolean',
    ];

    public function product()
    {
        return $this->belongsTo(Product::class);
    }

    /**
     * Calculate gross profit margin percentage.
     */
    public function getMarginPercentageAttribute(): float
    {
        if ($this->selling_price > 0 && $this->cost_price > 0) {
            return round((($this->selling_price - $this->cost_price) / $this->selling_price) * 100, 1);
        }
        return 0.0;
    }

    /**
     * Check if this variant is low on ready-to-sell stock.
     */
    public function isLowStock(): bool
    {
        return $this->stock_quantity <= $this->low_stock_threshold;
    }
}
