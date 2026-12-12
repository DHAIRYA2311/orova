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
        // 1. Saved Customer Delivery Addresses
        Schema::create('addresses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('full_name');
            $table->string('phone_number');
            $table->text('address_line_1');
            $table->text('address_line_2')->nullable();
            $table->string('area')->nullable();
            $table->string('district')->nullable();
            $table->string('city');
            $table->string('state');
            $table->string('pincode', 10);
            $table->string('country')->default('India');
            $table->boolean('is_default')->default(false);
            $table->timestamps();
        });

        // 2. Internal Staff CRM Notes (Linked to registered user or phone/email identifier)
        Schema::create('customer_notes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('customer_phone')->nullable()->index();
            $table->string('customer_email')->nullable()->index();
            $table->text('note');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        // 3. Wholesale & B2B Inquiries / Commercial Leads
        Schema::create('wholesale_inquiries', function (Blueprint $table) {
            $table->id();
            $table->string('inquiry_code')->unique()->index();
            $table->string('company_name')->nullable();
            $table->string('business_type')->nullable(); // Restaurant, Cafe, Cloud Kitchen, Bakery, Food Processor, Retailer, Exporter
            $table->string('contact_name');
            $table->string('email');
            $table->string('phone');
            $table->string('city')->nullable();
            $table->string('state')->nullable();
            $table->string('estimated_monthly_volume')->nullable(); // e.g. "25-50 kg", "100-500 kg", "1,000+ kg"
            $table->json('interested_products')->nullable(); // array of product names
            $table->text('message')->nullable();
            $table->string('status')->default('new')->index(); // new, contacted, sampling, converted, closed
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->text('internal_notes')->nullable();
            $table->timestamp('contacted_at')->nullable();
            $table->timestamp('converted_at')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('wholesale_inquiries');
        Schema::dropIfExists('customer_notes');
        Schema::dropIfExists('addresses');
    }
};
