<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProductionBatch extends Model
{
    use HasFactory;

    protected $fillable = [
        'batch_code',
        'product_id',
        'product_variant_id',
        'raw_material_id',
        'raw_input_weight_kg',
        'raw_material_cost',
        'other_overheads_cost',
        'dehydrated_yield_kg',
        'shrinkage_percentage',
        'yield_percentage',
        'cost_per_dried_kg',
        'dehydrator_machine_id',
        'started_at',
        'completed_at',
        'drying_duration_minutes',
        'operator_id',
        'status',
        'mfd_date',
        'expiry_date',
        'processing_notes',
    ];

    protected $casts = [
        'raw_input_weight_kg' => 'decimal:2',
        'raw_material_cost' => 'decimal:2',
        'other_overheads_cost' => 'decimal:2',
        'dehydrated_yield_kg' => 'decimal:2',
        'shrinkage_percentage' => 'decimal:2',
        'yield_percentage' => 'decimal:2',
        'cost_per_dried_kg' => 'decimal:2',
        'mfd_date' => 'date',
        'expiry_date' => 'date',
        'started_at' => 'datetime',
        'completed_at' => 'datetime',
        'drying_duration_minutes' => 'integer',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'product_variant_id');
    }

    public function rawMaterial(): BelongsTo
    {
        return $this->belongsTo(RawMaterial::class);
    }

    public function operator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'operator_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(ProductionBatchItem::class)->orderBy('id');
    }

    public function packagingItems(): HasMany
    {
        return $this->hasMany(BatchPackagingItem::class);
    }
}
