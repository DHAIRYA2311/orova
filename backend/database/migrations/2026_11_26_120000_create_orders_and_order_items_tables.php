<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->string('order_number')->unique()->index();
            $table->foreignId('customer_id')->nullable()->constrained('users')->nullOnDelete();
            
            // Customer & Delivery Details
            $table->string('customer_name');
            $table->string('customer_email');
            $table->string('customer_phone');
            $table->text('shipping_address');
            $table->string('shipping_city');
            $table->string('shipping_state');
            $table->string('shipping_pincode');
            $table->string('shipping_country')->default('India');
            
            // Financial Breakdown
            $table->decimal('items_subtotal', 10, 2);
            $table->decimal('shipping_charge', 10, 2)->default(0.00);
            $table->decimal('discount_amount', 10, 2)->default(0.00);
            $table->decimal('tax_amount', 10, 2)->default(0.00);
            $table->decimal('total_amount', 10, 2);
            
            // Payment & Verification Details
            $table->string('payment_method')->default('upi_qr'); // upi_qr, cod, bank_transfer, b2b_credit
            $table->string('payment_status')->default('pending'); // pending, verified, failed, refunded
            $table->string('payment_reference_id')->nullable(); // Customer's 12-digit UPI UTR / Transaction ID
            $table->timestamp('payment_verified_at')->nullable();
            $table->foreignId('payment_verified_by')->nullable()->constrained('users')->nullOnDelete();
            
            // Phone Call Verification Details (User specified flow)
            $table->boolean('call_verified')->default(false);
            $table->timestamp('call_verified_at')->nullable();
            $table->foreignId('call_verified_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('call_notes')->nullable();
            
            // Order Lifecycle State Machine
            // pending_verification -> confirmed -> packed -> shipped -> delivered (or cancelled)
            $table->string('status')->default('pending_verification')->index();
            $table->timestamp('confirmed_at')->nullable();
            $table->timestamp('packed_at')->nullable();
            $table->timestamp('shipped_at')->nullable();
            $table->timestamp('delivered_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->text('cancel_reason')->nullable();
            
            // Logistics & Tracking
            $table->string('courier_partner')->nullable(); // Delhivery, Blue Dart, DTDC, Speed Post, etc.
            $table->string('tracking_number')->nullable();
            $table->string('tracking_url')->nullable();
            
            // Internal Notes & Channel Source
            $table->text('customer_notes')->nullable();
            $table->text('admin_notes')->nullable();
            $table->string('source')->default('web_store'); // web_store, b2b_manual, phone, whatsapp
            
            $table->timestamps();
        });

        Schema::create('order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained('orders')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('product_variant_id')->constrained('product_variants')->restrictOnDelete();
            
            $table->string('product_name');
            $table->string('variant_name'); // e.g. "100g Stand-up Pouch"
            $table->integer('weight_grams')->default(0);
            $table->string('sku')->nullable();
            $table->string('hsn_code')->nullable()->default('07129090');
            
            $table->decimal('unit_price', 10, 2);
            $table->integer('quantity');
            $table->decimal('tax_rate', 5, 2)->default(5.00);
            $table->decimal('tax_amount', 10, 2)->default(0.00);
            $table->decimal('total_price', 10, 2);
            
            $table->timestamps();
        });

        Schema::create('order_status_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained('orders')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('from_status')->nullable();
            $table->string('to_status');
            $table->string('action'); // order_placed, call_verified, payment_verified, confirmed, packed, shipped, delivered, cancelled
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('order_status_logs');
        Schema::dropIfExists('order_items');
        Schema::dropIfExists('orders');
    }
};
