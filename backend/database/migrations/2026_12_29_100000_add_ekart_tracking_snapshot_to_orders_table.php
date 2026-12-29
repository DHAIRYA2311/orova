<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            if (! Schema::hasColumn('orders', 'ekart_last_status')) {
                $table->string('ekart_last_status', 255)->nullable()->after('tracking_url');
            }
            if (! Schema::hasColumn('orders', 'ekart_last_city')) {
                $table->string('ekart_last_city', 120)->nullable()->after('ekart_last_status');
            }
            if (! Schema::hasColumn('orders', 'ekart_last_synced_at')) {
                $table->timestamp('ekart_last_synced_at')->nullable()->after('ekart_last_city');
            }
            if (! Schema::hasColumn('orders', 'ekart_tracking_events')) {
                $table->json('ekart_tracking_events')->nullable()->after('ekart_last_synced_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            foreach (['ekart_last_status', 'ekart_last_city', 'ekart_last_synced_at', 'ekart_tracking_events'] as $col) {
                if (Schema::hasColumn('orders', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
