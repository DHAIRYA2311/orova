<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VisitorEvent extends Model
{
    use HasFactory;

    protected $fillable = [
        'visitor_session_id',
        'event_type',
        'path',
        'page_title',
        'status_code',
        'duration_seconds',
        'error_message',
        'error_stack',
        'meta',
        'occurred_at',
    ];

    protected $casts = [
        'status_code' => 'integer',
        'duration_seconds' => 'integer',
        'meta' => 'array',
        'occurred_at' => 'datetime',
    ];

    public function session(): BelongsTo
    {
        return $this->belongsTo(VisitorSession::class, 'visitor_session_id');
    }
}
