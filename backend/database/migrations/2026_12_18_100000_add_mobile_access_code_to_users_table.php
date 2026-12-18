<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('users')) {
            Schema::table('users', function (Blueprint $table) {
                if (!Schema::hasColumn('users', 'mobile_access_code_hash')) {
                    $table->string('mobile_access_code_hash')->nullable()->after('password');
                }
                if (!Schema::hasColumn('users', 'mobile_access_code_hint')) {
                    $table->string('mobile_access_code_hint', 20)->nullable()->after('mobile_access_code_hash');
                }
                if (!Schema::hasColumn('users', 'mobile_access_code_updated_at')) {
                    $table->timestamp('mobile_access_code_updated_at')->nullable()->after('mobile_access_code_hint');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('users')) {
            Schema::table('users', function (Blueprint $table) {
                $cols = array_values(array_filter([
                    Schema::hasColumn('users', 'mobile_access_code_hash') ? 'mobile_access_code_hash' : null,
                    Schema::hasColumn('users', 'mobile_access_code_hint') ? 'mobile_access_code_hint' : null,
                    Schema::hasColumn('users', 'mobile_access_code_updated_at') ? 'mobile_access_code_updated_at' : null,
                ]));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }
    }
};
