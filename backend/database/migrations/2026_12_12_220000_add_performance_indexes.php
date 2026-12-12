<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private function addIndexIfMissing(string $table, array $columns, string $indexName): void
    {
        $exists = DB::select("SHOW INDEX FROM `{$table}` WHERE Key_name = ?", [$indexName]);
        if (empty($exists)) {
            Schema::table($table, function (Blueprint $t) use ($columns, $indexName) {
                $t->index($columns, $indexName);
            });
        }
    }

    public function up(): void
    {
        $this->addIndexIfMissing('products', ['status', 'created_at'], 'idx_products_status_created');
        $this->addIndexIfMissing('products', ['is_featured', 'status'], 'idx_products_featured_status');
        $this->addIndexIfMissing('product_variants', ['product_id', 'is_active'], 'idx_variants_prod_active');
        $this->addIndexIfMissing('orders', ['status', 'created_at'], 'idx_orders_status_created');
        $this->addIndexIfMissing('orders', ['source', 'created_at'], 'idx_orders_source_created');
        $this->addIndexIfMissing('visitor_sessions', ['last_seen_at', 'ended_at'], 'idx_vis_sess_seen_ended');
        $this->addIndexIfMissing('visitor_events', ['event_type', 'occurred_at'], 'idx_vis_ev_type_occurred');
    }

    public function down(): void
    {
        $drops = [
            ['products', 'idx_products_status_created'],
            ['products', 'idx_products_featured_status'],
            ['product_variants', 'idx_variants_prod_active'],
            ['orders', 'idx_orders_status_created'],
            ['orders', 'idx_orders_source_created'],
            ['visitor_sessions', 'idx_vis_sess_seen_ended'],
            ['visitor_events', 'idx_vis_ev_type_occurred'],
        ];

        foreach ($drops as [$table, $index]) {
            try {
                Schema::table($table, fn (Blueprint $t) => $t->dropIndex($index));
            } catch (\Throwable $e) {
            }
        }
    }
};
