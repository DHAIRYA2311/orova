<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RawMaterialPurchase extends Model
{
    use HasFactory;

    protected $fillable = [
        'raw_material_id',
        'supplier_id',
        'purchase_date',
        'invoice_challan_no',
        'quantity_kg',
        'rate_per_kg',
        'total_cost',
        'notes',
    ];

    protected $casts = [
        'purchase_date' => 'date',
        'quantity_kg' => 'decimal:2',
        'rate_per_kg' => 'decimal:2',
        'total_cost' => 'decimal:2',
    ];

    public function rawMaterial(): BelongsTo
    {
        return $this->belongsTo(RawMaterial::class);
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }
}
