<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('production_batch_items') && !Schema::hasColumn('production_batch_items', 'batch_code')) {
            Schema::table('production_batch_items', function (Blueprint $table) {
                $table->string('batch_code', 100)->nullable()->unique()->after('production_batch_id');
            });

            // Backfill unique batch codes for any existing stream rows
            $batches = DB::table('production_batches')->get()->keyBy('id');
            $items = DB::table('production_batch_items')->orderBy('production_batch_id')->orderBy('id')->get();
            $countsPerBatch = [];

            foreach ($items as $item) {
                if (!empty($item->batch_code)) {
                    continue;
                }
                $parent = $batches->get($item->production_batch_id);
                $base = $parent?->batch_code ?: ('BATCH-' . $item->production_batch_id);
                $idx = ($countsPerBatch[$item->production_batch_id] ?? 0) + 1;
                $countsPerBatch[$item->production_batch_id] = $idx;

                $candidate = $idx === 1 ? $base : "{$base}-{$idx}";
                $suffix = $idx;
                while (DB::table('production_batch_items')->where('batch_code', $candidate)->exists()) {
                    $suffix++;
                    $candidate = "{$base}-{$suffix}";
                }

                DB::table('production_batch_items')
                    ->where('id', $item->id)
                    ->update(['batch_code' => $candidate]);
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('production_batch_items') && Schema::hasColumn('production_batch_items', 'batch_code')) {
            Schema::table('production_batch_items', function (Blueprint $table) {
                try {
                    $table->dropUnique(['batch_code']);
                } catch (\Throwable $e) {
                }
                $table->dropColumn('batch_code');
            });
        }
    }
};
