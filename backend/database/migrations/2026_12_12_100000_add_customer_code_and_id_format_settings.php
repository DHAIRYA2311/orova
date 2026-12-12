<?php

use App\Models\Setting;
use App\Models\User;
use App\Services\DocumentNumberService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('users', 'customer_code')) {
            Schema::table('users', function (Blueprint $table) {
                $table->string('customer_code', 50)->nullable()->unique()->after('phone');
            });
        }

        // Seed default ID & Numbering format settings so live installations immediately have them
        foreach (DocumentNumberService::DEFAULTS as $key => $defaultValue) {
            Setting::firstOrCreate(
                ['key' => $key],
                [
                    'value' => $defaultValue,
                    'type' => 'string',
                    'group' => 'numbering',
                ]
            );
        }

        // Also allow optional product_variant_id on production_batches when variants are differentiated
        if (Schema::hasTable('production_batches') && !Schema::hasColumn('production_batches', 'product_variant_id')) {
            Schema::table('production_batches', function (Blueprint $table) {
                $table->foreignId('product_variant_id')->nullable()->after('product_id')->constrained('product_variants')->nullOnDelete();
            });
        }

        // Backfill customer_code for existing customers
        $customers = User::whereNull('customer_code')
            ->where(function ($q) {
                $q->where('role', 'customer')->orWhereNull('role');
            })
            ->orderBy('id')
            ->get();

        foreach ($customers as $user) {
            $user->customer_code = DocumentNumberService::generateCustomerCode($user->created_at);
            $user->save();
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('production_batches') && Schema::hasColumn('production_batches', 'product_variant_id')) {
            Schema::table('production_batches', function (Blueprint $table) {
                $table->dropConstrainedForeignId('product_variant_id');
            });
        }

        if (Schema::hasColumn('users', 'customer_code')) {
            Schema::table('users', function (Blueprint $table) {
                $table->dropUnique(['customer_code']);
                $table->dropColumn('customer_code');
            });
        }
    }
};
