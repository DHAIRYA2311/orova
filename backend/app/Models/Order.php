<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Order extends Model
{
    use HasFactory;

    protected $fillable = [
        'order_number',
        'external_order_id',
        'external_order_item_id',
        'flipkart_invoice_number',
        'flipkart_invoice_date',
        'customer_id',
        'customer_name',
        'customer_email',
        'customer_phone',
        'shipping_address',
        'shipping_city',
        'shipping_state',
        'shipping_pincode',
        'shipping_country',
        'items_subtotal',
        'shipping_charge',
        'discount_amount',
        'tax_amount',
        'total_amount',
        'marketplace_fee',
        'net_settlement_amount',
        'payment_method',
        'payment_status',
        'payment_reference_id',
        'payment_verified_at',
        'payment_verified_by',
        'call_verified',
        'call_verified_at',
        'call_verified_by',
        'call_notes',
        'status',
        'confirmed_at',
        'packed_at',
        'shipped_at',
        'delivered_at',
        'cancelled_at',
        'cancel_reason',
        'return_type',
        'return_reason',
        'return_notes',
        'refund_status',
        'refund_amount',
        'return_shipping_loss',
        'returned_at',
        'return_processed_by',
        'courier_partner',
        'tracking_number',
        'tracking_url',
        'has_flipkart_label',
        'has_flipkart_invoice',
        'has_flipkart_combined',
        'ekart_last_status',
        'ekart_last_city',
        'ekart_last_synced_at',
        'ekart_tracking_events',
        'customer_notes',
        'admin_notes',
        'source',
    ];

    protected $casts = [
        'items_subtotal' => 'decimal:2',
        'shipping_charge' => 'decimal:2',
        'discount_amount' => 'decimal:2',
        'tax_amount' => 'decimal:2',
        'total_amount' => 'decimal:2',
        'marketplace_fee' => 'decimal:2',
        'net_settlement_amount' => 'decimal:2',
        'refund_amount' => 'decimal:2',
        'return_shipping_loss' => 'decimal:2',
        'call_verified' => 'boolean',
        'payment_verified_at' => 'datetime',
        'call_verified_at' => 'datetime',
        'confirmed_at' => 'datetime',
        'packed_at' => 'datetime',
        'shipped_at' => 'datetime',
        'delivered_at' => 'datetime',
        'cancelled_at' => 'datetime',
        'returned_at' => 'datetime',
        'ekart_last_synced_at' => 'datetime',
        'ekart_tracking_events' => 'array',
        'flipkart_invoice_date' => 'datetime',
        'has_flipkart_label' => 'boolean',
        'has_flipkart_invoice' => 'boolean',
        'has_flipkart_combined' => 'boolean',
    ];

    public function documents(): HasMany
    {
        return $this->hasMany(OrderDocument::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'customer_id');
    }

    public function paymentVerifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'payment_verified_by');
    }

    public function callVerifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'call_verified_by');
    }

    public function returnProcessor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'return_processed_by');
    }

    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    public function statusLogs(): HasMany
    {
        return $this->hasMany(OrderStatusLog::class)->orderBy('created_at', 'desc');
    }

    /**
     * Generate unique order number using configured System Settings pattern
     */
    public static function generateOrderNumber(): string
    {
        return \App\Services\DocumentNumberService::generateOrderNumber();
    }

    /**
     * Helper to log status transition
     */
    public function logStatusTransition(string $toStatus, string $action, ?string $notes = null, ?int $userId = null): void
    {
        $this->statusLogs()->create([
            'user_id' => $userId ?? auth()->id(),
            'from_status' => $this->status,
            'to_status' => $toStatus,
            'action' => $action,
            'notes' => $notes,
        ]);
    }
}
