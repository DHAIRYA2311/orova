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
        Schema::create('coupons', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique()->index();
            $table->string('description')->nullable();
            
            // Discount Rules
            $table->string('discount_type')->default('percentage'); // percentage, fixed_amount, free_shipping
            $table->decimal('discount_value', 10, 2); // 10.00 for 10% or 100.00 for ₹100
            $table->decimal('max_discount_amount', 10, 2)->nullable(); // Cap for percentage discounts (e.g. max ₹250 off)
            $table->decimal('min_order_value', 10, 2)->default(0.00); // Minimum cart subtotal
            
            // Usage Constraints
            $table->integer('usage_limit_total')->nullable(); // Total times this coupon can be redeemed
            $table->integer('usage_limit_per_user')->default(1); // Per customer limit
            $table->integer('total_used_count')->default(0);
            
            // Schedule & Audience Rules
            $table->timestamp('start_date')->nullable();
            $table->timestamp('end_date')->nullable();
            $table->boolean('first_order_only')->default(false); // Welcome promo for new buyers
            $table->boolean('is_active')->default(true)->index();
            
            $table->timestamps();
        });

        Schema::create('coupon_usages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('coupon_id')->constrained('coupons')->cascadeOnDelete();
            $table->foreignId('order_id')->constrained('orders')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('customer_phone')->nullable()->index();
            $table->string('customer_email')->nullable()->index();
            $table->decimal('discount_amount', 10, 2);
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('coupon_usages');
        Schema::dropIfExists('coupons');
    }
};
