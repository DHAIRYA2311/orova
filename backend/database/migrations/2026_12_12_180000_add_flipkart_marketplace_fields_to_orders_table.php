<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            if (!Schema::hasColumn('orders', 'external_order_id')) {
                $table->string('external_order_id', 100)->nullable()->index()->after('order_number');
            }
            if (!Schema::hasColumn('orders', 'external_order_item_id')) {
                $table->string('external_order_item_id', 100)->nullable()->after('external_order_id');
            }
            if (!Schema::hasColumn('orders', 'marketplace_fee')) {
                $table->decimal('marketplace_fee', 10, 2)->default(0.00)->after('total_amount');
            }
            if (!Schema::hasColumn('orders', 'net_settlement_amount')) {
                $table->decimal('net_settlement_amount', 10, 2)->nullable()->after('marketplace_fee');
            }
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            foreach (['net_settlement_amount', 'marketplace_fee', 'external_order_item_id', 'external_order_id'] as $col) {
                if (Schema::hasColumn('orders', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
