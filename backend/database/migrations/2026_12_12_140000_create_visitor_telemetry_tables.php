<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('visitor_sessions', function (Blueprint $table) {
            $table->id();
            $table->string('session_key', 100)->unique();
            $table->string('visitor_id', 100)->index();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('ip_address', 64)->nullable();
            $table->string('user_agent', 512)->nullable();
            $table->string('device_type', 32)->default('desktop');
            $table->string('browser', 64)->nullable();
            $table->string('os', 64)->nullable();
            $table->string('referrer', 500)->nullable();
            $table->string('entry_path', 500)->default('/');
            $table->string('current_path', 500)->nullable();
            $table->string('exit_path', 500)->nullable();
            $table->unsignedInteger('page_views_count')->default(0);
            $table->unsignedInteger('error_count')->default(0);
            $table->unsignedInteger('duration_seconds')->default(0);
            $table->timestamp('started_at')->useCurrent()->index();
            $table->timestamp('last_seen_at')->useCurrent()->index();
            $table->timestamp('ended_at')->nullable();
            $table->timestamps();
        });

        Schema::create('visitor_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('visitor_session_id')->constrained('visitor_sessions')->cascadeOnDelete();
            $table->string('event_type', 40)->default('page_view')->index(); // page_view | not_found | boundary_error | js_error | api_error | exit
            $table->string('path', 500);
            $table->string('page_title', 255)->nullable();
            $table->unsignedSmallInteger('status_code')->nullable();
            $table->unsignedInteger('duration_seconds')->default(0);
            $table->text('error_message')->nullable();
            $table->text('error_stack')->nullable();
            $table->json('meta')->nullable();
            $table->timestamp('occurred_at')->useCurrent()->index();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('visitor_events');
        Schema::dropIfExists('visitor_sessions');
    }
};
