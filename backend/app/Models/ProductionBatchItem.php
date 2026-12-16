<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProductionBatchItem extends Model
{
    use HasFactory;

    protected $fillable = [
        'production_batch_id',
        'batch_code',
        'raw_material_id',
        'product_id',
        'raw_input_weight_kg',
        'raw_material_cost',
        'allocated_overheads_cost',
        'dehydrated_yield_kg',
        'yield_percentage',
        'shrinkage_percentage',
        'cost_per_dried_kg',
        'quality_grade',
        'quality_notes',
    ];

    protected $casts = [
        'raw_input_weight_kg' => 'decimal:2',
        'raw_material_cost' => 'decimal:2',
        'allocated_overheads_cost' => 'decimal:2',
        'dehydrated_yield_kg' => 'decimal:2',
        'yield_percentage' => 'decimal:2',
        'shrinkage_percentage' => 'decimal:2',
        'cost_per_dried_kg' => 'decimal:2',
    ];

    public function productionBatch(): BelongsTo
    {
        return $this->belongsTo(ProductionBatch::class);
    }

    public function rawMaterial(): BelongsTo
    {
        return $this->belongsTo(RawMaterial::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function packagingItems(): HasMany
    {
        return $this->hasMany(BatchPackagingItem::class, 'production_batch_item_id');
    }
}
