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
        // 1. Suppliers
        Schema::create('suppliers', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('contact_person')->nullable();
            $table->string('phone')->nullable();
            $table->string('email')->nullable();
            $table->string('location')->nullable(); // Mandi/City/Farm e.g. Nashik, Mahuva
            $table->string('gstin')->nullable();
            $table->string('payment_terms')->nullable(); // e.g. "Net 15", "Cash on Delivery"
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        // 2. Raw Materials Master (Inventory Tier 1)
        Schema::create('raw_materials', function (Blueprint $table) {
            $table->id();
            $table->string('name'); // e.g. "Fresh Red Onion", "Fresh Garlic", "Raw Mango"
            $table->string('category')->default('Vegetable'); // Vegetable, Herb, Fruit, Spice
            $table->string('unit')->default('kg'); // kg, quintal, grams
            $table->decimal('current_stock_kg', 12, 2)->default(0);
            $table->decimal('reorder_threshold_kg', 12, 2)->default(50);
            $table->decimal('average_cost_per_kg', 10, 2)->default(0);
            $table->timestamps();
        });

        // 3. Raw Material Inward Purchases
        Schema::create('raw_material_purchases', function (Blueprint $table) {
            $table->id();
            $table->foreignId('raw_material_id')->constrained('raw_materials')->cascadeOnDelete();
            $table->foreignId('supplier_id')->nullable()->constrained('suppliers')->nullOnDelete();
            $table->date('purchase_date');
            $table->string('invoice_challan_no')->nullable();
            $table->decimal('quantity_kg', 12, 2);
            $table->decimal('rate_per_kg', 10, 2);
            $table->decimal('total_cost', 12, 2);
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        // 4. Production & Dehydration Batches (Core Transformation)
        Schema::create('production_batches', function (Blueprint $table) {
            $table->id();
            $table->string('batch_code')->unique(); // e.g. "BATCH-202611-ON01"
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->foreignId('raw_material_id')->constrained('raw_materials')->cascadeOnDelete();
            $table->decimal('raw_input_weight_kg', 10, 2); // e.g. 100.00 kg fresh
            $table->decimal('raw_material_cost', 10, 2)->default(0);
            $table->decimal('other_overheads_cost', 10, 2)->default(0); // electricity, labor, machine run
            $table->decimal('dehydrated_yield_kg', 10, 2)->default(0); // e.g. 8.00 kg dried
            $table->decimal('shrinkage_percentage', 5, 2)->default(0); // e.g. 92.00%
            $table->decimal('yield_percentage', 5, 2)->default(0); // e.g. 8.00%
            $table->decimal('cost_per_dried_kg', 10, 2)->default(0); // Total cost / yield kg
            $table->string('dehydrator_machine_id')->nullable(); // e.g. "DEHYDRATOR-01"
            $table->foreignId('operator_id')->nullable()->constrained('users')->nullOnDelete();
            $table->enum('status', ['in_progress', 'completed', 'cancelled'])->default('in_progress');
            $table->date('mfd_date')->nullable();
            $table->date('expiry_date')->nullable();
            $table->text('processing_notes')->nullable(); // e.g. "Dried at 60C for 16 hours"
            $table->timestamps();
        });

        // 5. Batch Packaging Matrix (Dividing Yield into Retail Pouches)
        Schema::create('batch_packaging_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('production_batch_id')->constrained('production_batches')->cascadeOnDelete();
            $table->foreignId('product_variant_id')->constrained('product_variants')->cascadeOnDelete();
            $table->integer('pouch_size_grams'); // e.g. 100, 200, 500
            $table->integer('quantity_pouches_packed'); // e.g. 50
            $table->decimal('total_grams_allocated', 12, 2); // 100g * 50 = 5000g
            $table->decimal('unit_cost_allocated', 10, 2)->default(0); // Cost per pouch
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('batch_packaging_items');
        Schema::dropIfExists('production_batches');
        Schema::dropIfExists('raw_material_purchases');
        Schema::dropIfExists('raw_materials');
        Schema::dropIfExists('suppliers');
    }
};
