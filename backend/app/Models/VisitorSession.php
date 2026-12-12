<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class VisitorSession extends Model
{
    use HasFactory;

    protected $fillable = [
        'session_key',
        'visitor_id',
        'user_id',
        'ip_address',
        'user_agent',
        'device_type',
        'browser',
        'os',
        'referrer',
        'entry_path',
        'current_path',
        'exit_path',
        'page_views_count',
        'error_count',
        'duration_seconds',
        'started_at',
        'last_seen_at',
        'ended_at',
    ];

    protected $casts = [
        'page_views_count' => 'integer',
        'error_count' => 'integer',
        'duration_seconds' => 'integer',
        'started_at' => 'datetime',
        'last_seen_at' => 'datetime',
        'ended_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function events(): HasMany
    {
        return $this->hasMany(VisitorEvent::class)->orderBy('occurred_at', 'asc')->orderBy('id', 'asc');
    }
}
