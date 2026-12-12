<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WholesaleInquiry extends Model
{
    use HasFactory;

    protected $fillable = [
        'inquiry_code',
        'company_name',
        'business_type',
        'contact_name',
        'email',
        'phone',
        'city',
        'state',
        'estimated_monthly_volume',
        'interested_products',
        'message',
        'status',
        'assigned_to',
        'internal_notes',
        'contacted_at',
        'converted_at',
    ];

    protected $casts = [
        'interested_products' => 'array',
        'contacted_at' => 'datetime',
        'converted_at' => 'datetime',
    ];

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public static function generateInquiryCode(): string
    {
        return \App\Services\DocumentNumberService::generateInquiryCode();
    }
}
