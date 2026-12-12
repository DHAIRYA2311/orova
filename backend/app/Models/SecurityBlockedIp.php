<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SecurityBlockedIp extends Model
{
    protected $fillable = [
        'ip_address',
        'type',
        'reason',
        'created_by',
        'hit_count',
        'last_hit_at',
        'expires_at',
        'is_active',
    ];

    protected $casts = [
        'hit_count' => 'integer',
        'is_active' => 'boolean',
        'last_hit_at' => 'datetime',
        'expires_at' => 'datetime',
    ];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function scopeCurrentlyEffective($query)
    {
        return $query->where('is_active', true)
            ->where(function ($q) {
                $q->whereNull('expires_at')->orWhere('expires_at', '>', now());
            });
    }
}
