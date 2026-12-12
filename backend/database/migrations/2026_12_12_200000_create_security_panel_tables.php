<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('security_audit_logs')) {
            Schema::create('security_audit_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('actor_name', 150)->nullable();
                $table->string('actor_email', 180)->nullable()->index();
                $table->string('actor_role', 40)->nullable()->index();
                $table->string('action', 100)->index();
                $table->string('module', 60)->index();
                $table->string('severity', 20)->default('info')->index(); // info | warning | critical
                $table->string('target_type', 80)->nullable();
                $table->string('target_id', 80)->nullable();
                $table->string('target_label', 200)->nullable();
                $table->text('summary');
                $table->json('metadata')->nullable();
                $table->string('ip_address', 64)->nullable()->index();
                $table->string('user_agent', 500)->nullable();
                $table->timestamp('created_at')->useCurrent()->index();
            });
        }

        if (!Schema::hasTable('security_login_attempts')) {
            Schema::create('security_login_attempts', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('email', 180)->nullable()->index();
                $table->string('ip_address', 64)->nullable()->index();
                $table->string('user_agent', 500)->nullable();
                $table->string('status', 30)->index(); // success | failed | locked | blocked_ip
                $table->string('failure_reason', 255)->nullable();
                $table->timestamp('created_at')->useCurrent()->index();
            });
        }

        if (!Schema::hasTable('security_blocked_ips')) {
            Schema::create('security_blocked_ips', function (Blueprint $table) {
                $table->id();
                $table->string('ip_address', 64)->unique();
                $table->string('type', 20)->default('block')->index(); // block | allow
                $table->string('reason', 255)->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->unsignedInteger('hit_count')->default(0);
                $table->timestamp('last_hit_at')->nullable();
                $table->timestamp('expires_at')->nullable()->index();
                $table->boolean('is_active')->default(true)->index();
                $table->timestamps();
            });
        }

        $now = now();
        $defaults = [
            ['key' => 'security_max_login_attempts', 'value' => '5', 'group' => 'security', 'type' => 'number'],
            ['key' => 'security_lockout_minutes', 'value' => '15', 'group' => 'security', 'type' => 'number'],
            ['key' => 'security_session_idle_minutes', 'value' => '480', 'group' => 'security', 'type' => 'number'],
            ['key' => 'security_min_password_length', 'value' => '8', 'group' => 'security', 'type' => 'number'],
            ['key' => 'security_require_uppercase_number', 'value' => '0', 'group' => 'security', 'type' => 'boolean'],
            ['key' => 'security_admin_ip_allowlist_enabled', 'value' => '0', 'group' => 'security', 'type' => 'boolean'],
            ['key' => 'security_alert_admin_new_ip', 'value' => '1', 'group' => 'security', 'type' => 'boolean'],
        ];

        foreach ($defaults as $row) {
            $exists = DB::table('settings')->where('key', $row['key'])->exists();
            if (!$exists) {
                DB::table('settings')->insert(array_merge($row, [
                    'created_at' => $now,
                    'updated_at' => $now,
                ]));
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('security_blocked_ips');
        Schema::dropIfExists('security_login_attempts');
        Schema::dropIfExists('security_audit_logs');
    }
};
