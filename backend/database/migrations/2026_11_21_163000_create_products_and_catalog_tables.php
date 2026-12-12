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
        Schema::create('categories', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->text('description')->nullable();
            $table->string('image')->nullable();
            $table->boolean('is_active')->default(true);
            $table->integer('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('collections', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->text('description')->nullable();
            $table->string('banner_image')->nullable();
            $table->boolean('is_featured')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->foreignId('category_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->string('short_description')->nullable();
            $table->text('description')->nullable();
            $table->json('ingredients')->nullable(); // e.g. ["100% Farm Fresh Red Onion", "No Preservatives"]
            $table->json('nutritional_facts')->nullable(); // e.g. {"energy": "340 kcal", "protein": "9.5g", "carbs": "74g"}
            $table->text('rehydration_guide')->nullable(); // e.g. "Soak 1 part flakes in 3 parts warm water for 10 mins"
            $table->text('storage_instructions')->nullable(); // e.g. "Store in a cool dry place, seal pouch tightly"
            $table->string('primary_image')->nullable();
            $table->json('gallery_images')->nullable();
            $table->enum('status', ['published', 'draft', 'archived'])->default('published');
            $table->boolean('is_featured')->default(false);
            $table->decimal('base_price', 10, 2)->default(0); // lowest variant price for quick display
            $table->timestamps();
        });

        Schema::create('product_variants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->string('name'); // e.g. "100g Pouch", "200g Pouch"
            $table->integer('weight_grams'); // 50, 100, 200, 500, 1000
            $table->string('sku')->unique();
            $table->string('barcode')->nullable();
            $table->decimal('mrp', 10, 2); // Max Retail Price
            $table->decimal('selling_price', 10, 2); // Current Selling Price
            $table->decimal('cost_price', 10, 2)->default(0); // COGS per pouch
            $table->integer('stock_quantity')->default(0); // Ready-to-sell shelf units
            $table->integer('low_stock_threshold')->default(10);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('collection_product', function (Blueprint $table) {
            $table->id();
            $table->foreignId('collection_id')->constrained('collections')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->unique(['collection_id', 'product_id']);
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('collection_product');
        Schema::dropIfExists('product_variants');
        Schema::dropIfExists('products');
        Schema::dropIfExists('collections');
        Schema::dropIfExists('categories');
    }
};
