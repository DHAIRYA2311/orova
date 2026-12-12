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
        Schema::table('products', function (Blueprint $table) {
            $table->string('display_name')->nullable()->after('name');
            $table->string('product_code')->nullable()->after('slug');
            $table->string('subcategory')->nullable()->after('category_id');
            $table->string('product_form')->nullable()->after('description'); // Slices / Flakes / Powder / Granules
            $table->string('processing_method')->default('Dehydration')->after('product_form');
            $table->string('origin')->default('India')->after('processing_method');
            $table->string('shelf_life')->nullable()->after('storage_instructions');
            $table->string('allergen_info')->nullable()->after('shelf_life');
            $table->string('fssai_details')->nullable()->after('allergen_info');
        });

        Schema::table('product_variants', function (Blueprint $table) {
            $table->string('hsn_code')->nullable()->after('barcode');
            $table->decimal('tax_rate', 5, 2)->default(5.00)->after('hsn_code');
            $table->string('packaging_type')->nullable()->after('tax_rate'); // Stand-up Pouch, Eco Kraft, Jar
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('product_variants', function (Blueprint $table) {
            $table->dropColumn(['hsn_code', 'tax_rate', 'packaging_type']);
        });

        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn([
                'display_name',
                'product_code',
                'subcategory',
                'product_form',
                'processing_method',
                'origin',
                'shelf_life',
                'allergen_info',
                'fssai_details',
            ]);
        });
    }
};
