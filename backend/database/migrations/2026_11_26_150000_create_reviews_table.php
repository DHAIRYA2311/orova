<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reviews', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('order_id')->nullable()->constrained('orders')->nullOnDelete();
            
            // Customer Info & Rating
            $table->string('customer_name');
            $table->string('customer_email')->nullable()->index();
            $table->unsignedTinyInteger('rating')->default(5); // 1 - 5 stars
            $table->string('headline')->nullable(); // e.g. "Pure vibrant flavor!"
            $table->text('comment'); // In-depth review text
            $table->json('photos')->nullable(); // Customer uploaded photo URLs
            
            // Social Proof & Moderation
            $table->enum('status', ['pending', 'approved', 'rejected'])->default('pending')->index();
            $table->boolean('is_featured')->default(false)->index();
            $table->boolean('is_verified_purchase')->default(false)->index();
            
            // Brand Response
            $table->text('admin_reply')->nullable();
            $table->timestamp('admin_replied_at')->nullable();
            
            // Social Interaction
            $table->unsignedInteger('helpful_count')->default(0);
            
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reviews');
    }
};
