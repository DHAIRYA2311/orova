<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BatchPackagingItem extends Model
{
    use HasFactory;

    protected $fillable = [
        'production_batch_id',
        'production_batch_item_id',
        'product_variant_id',
        'pouch_size_grams',
        'quantity_pouches_packed',
        'total_grams_allocated',
        'unit_cost_allocated',
    ];

    protected $casts = [
        'pouch_size_grams' => 'integer',
        'quantity_pouches_packed' => 'integer',
        'total_grams_allocated' => 'decimal:2',
        'unit_cost_allocated' => 'decimal:2',
    ];

    public function productionBatch(): BelongsTo
    {
        return $this->belongsTo(ProductionBatch::class);
    }

    public function batchItem(): BelongsTo
    {
        return $this->belongsTo(ProductionBatchItem::class, 'production_batch_item_id');
    }

    public function productVariant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class);
    }
}
