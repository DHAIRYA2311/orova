<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RawMaterial extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'category',
        'unit',
        'current_stock_kg',
        'reorder_threshold_kg',
        'average_cost_per_kg',
    ];

    protected $casts = [
        'current_stock_kg' => 'decimal:2',
        'reorder_threshold_kg' => 'decimal:2',
        'average_cost_per_kg' => 'decimal:2',
    ];

    public function purchases(): HasMany
    {
        return $this->hasMany(RawMaterialPurchase::class);
    }

    public function batches(): HasMany
    {
        return $this->hasMany(ProductionBatch::class);
    }

    public function isLowStock(): bool
    {
        return $this->current_stock_kg <= $this->reorder_threshold_kg;
    }
}
