<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('production_batch_items')) {
            Schema::create('production_batch_items', function (Blueprint $table) {
                $table->id();
                $table->foreignId('production_batch_id')->constrained('production_batches')->cascadeOnDelete();
                $table->foreignId('raw_material_id')->constrained('raw_materials')->cascadeOnDelete();
                $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
                $table->decimal('raw_input_weight_kg', 10, 2)->default(0);
                $table->decimal('raw_material_cost', 10, 2)->default(0);
                $table->decimal('allocated_overheads_cost', 10, 2)->default(0);
                $table->decimal('dehydrated_yield_kg', 10, 2)->default(0);
                $table->decimal('yield_percentage', 5, 2)->default(0);
                $table->decimal('shrinkage_percentage', 5, 2)->default(0);
                $table->decimal('cost_per_dried_kg', 10, 2)->default(0);
                $table->string('quality_grade', 50)->nullable();
                $table->text('quality_notes')->nullable();
                $table->timestamps();

                $table->index(['production_batch_id', 'product_id'], 'idx_pbi_batch_product');
                $table->index(['production_batch_id', 'raw_material_id'], 'idx_pbi_batch_raw');
            });
        }

        if (Schema::hasTable('batch_packaging_items') && !Schema::hasColumn('batch_packaging_items', 'production_batch_item_id')) {
            Schema::table('batch_packaging_items', function (Blueprint $table) {
                $table->foreignId('production_batch_item_id')
                    ->nullable()
                    ->constrained('production_batch_items')
                    ->nullOnDelete();
            });
        }

        // Backfill existing production_batches into production_batch_items so every batch works uniformly
        if (Schema::hasTable('production_batches') && Schema::hasTable('production_batch_items')) {
            $batches = DB::table('production_batches')->get();
            foreach ($batches as $batch) {
                $exists = DB::table('production_batch_items')
                    ->where('production_batch_id', $batch->id)
                    ->exists();
                if ($exists || empty($batch->raw_material_id) || empty($batch->product_id)) {
                    continue;
                }

                $itemId = DB::table('production_batch_items')->insertGetId([
                    'production_batch_id' => $batch->id,
                    'raw_material_id' => $batch->raw_material_id,
                    'product_id' => $batch->product_id,
                    'raw_input_weight_kg' => $batch->raw_input_weight_kg ?? 0,
                    'raw_material_cost' => $batch->raw_material_cost ?? 0,
                    'allocated_overheads_cost' => $batch->other_overheads_cost ?? 0,
                    'dehydrated_yield_kg' => $batch->dehydrated_yield_kg ?? 0,
                    'yield_percentage' => $batch->yield_percentage ?? 0,
                    'shrinkage_percentage' => $batch->shrinkage_percentage ?? 0,
                    'cost_per_dried_kg' => $batch->cost_per_dried_kg ?? 0,
                    'quality_grade' => null,
                    'quality_notes' => null,
                    'created_at' => $batch->created_at ?? now(),
                    'updated_at' => $batch->updated_at ?? now(),
                ]);

                DB::table('batch_packaging_items')
                    ->where('production_batch_id', $batch->id)
                    ->whereNull('production_batch_item_id')
                    ->update(['production_batch_item_id' => $itemId]);
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('batch_packaging_items') && Schema::hasColumn('batch_packaging_items', 'production_batch_item_id')) {
            Schema::table('batch_packaging_items', function (Blueprint $table) {
                try {
                    $table->dropForeign(['production_batch_item_id']);
                } catch (\Throwable $e) {
                }
                $table->dropColumn('production_batch_item_id');
            });
        }

        Schema::dropIfExists('production_batch_items');
    }
};
