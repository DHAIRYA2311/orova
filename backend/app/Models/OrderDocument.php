<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrderDocument extends Model
{
    use HasFactory;

    protected $fillable = [
        'order_id',
        'doc_type',
        'file_name',
        'mime_type',
        'file_size',
        'file_data_b64',
        'uploaded_by',
    ];

    protected $hidden = [
        'file_data_b64',
    ];

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
