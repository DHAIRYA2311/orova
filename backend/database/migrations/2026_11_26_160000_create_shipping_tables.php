<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('shipping_rules', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('code')->unique();
            $table->string('rule_type')->default('flat_rate'); // flat_rate, weight_tiered, order_value_tiered
            $table->decimal('base_charge', 10, 2)->default(50.00);
            $table->decimal('free_shipping_threshold', 10, 2)->nullable()->default(499.00);
            $table->decimal('min_order_value', 10, 2)->default(0.00);
            $table->integer('base_weight_grams')->default(1000); // 1kg
            $table->decimal('weight_rate_per_kg', 10, 2)->nullable()->default(40.00);
            $table->integer('estimated_days_min')->default(3);
            $table->integer('estimated_days_max')->default(5);
            $table->boolean('is_cod_allowed')->default(true);
            $table->decimal('cod_charge', 10, 2)->default(0.00);
            $table->boolean('is_active')->default(true)->index();
            $table->boolean('is_default')->default(false)->index();
            $table->timestamps();
        });

        Schema::create('shipping_pincodes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('shipping_rule_id')->nullable()->constrained('shipping_rules')->nullOnDelete();
            $table->string('pincode', 6)->unique()->index();
            $table->string('city_district')->index();
            $table->string('state')->index();
            $table->string('zone_tier')->default('Tier-1'); // Metro, Tier-1, Tier-2, Remote / North-East
            $table->string('courier_partner')->default('Delhivery');
            $table->string('estimated_delivery_days')->default('3-5 Days');
            $table->boolean('is_serviceable')->default(true)->index();
            $table->boolean('is_cod_available')->default(true)->index();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('shipping_pincodes');
        Schema::dropIfExists('shipping_rules');
    }
};
