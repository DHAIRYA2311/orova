<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Supplier extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'contact_person',
        'phone',
        'email',
        'location',
        'gstin',
        'payment_terms',
        'notes',
    ];

    public function purchases(): HasMany
    {
        return $this->hasMany(RawMaterialPurchase::class);
    }
}
