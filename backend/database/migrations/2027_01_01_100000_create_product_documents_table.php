<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('product_documents')) {
            Schema::create('product_documents', function (Blueprint $table) {
                $table->id();
                $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
                $table->string('title', 255);
                $table->string('category', 80)->default('general')->index();
                $table->string('file_name', 255);
                $table->string('mime_type', 120)->default('application/pdf');
                $table->unsignedBigInteger('file_size')->default(0);
                $table->longText('file_data_b64');
                $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->index(['product_id', 'created_at'], 'idx_prod_docs_prod_created');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('product_documents');
    }
};
