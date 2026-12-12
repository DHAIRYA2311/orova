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
        Schema::table('production_batches', function (Blueprint $table) {
            $table->timestamp('started_at')->nullable()->after('dehydrator_machine_id');
            $table->timestamp('completed_at')->nullable()->after('started_at');
            $table->unsignedInteger('drying_duration_minutes')->nullable()->after('completed_at');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('production_batches', function (Blueprint $table) {
            $table->dropColumn(['started_at', 'completed_at', 'drying_duration_minutes']);
        });
    }
};
