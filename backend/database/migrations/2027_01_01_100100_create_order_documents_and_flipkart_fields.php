<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('order_documents')) {
            Schema::create('order_documents', function (Blueprint $table) {
                $table->id();
                $table->foreignId('order_id')->constrained('orders')->cascadeOnDelete();
                $table->string('doc_type', 40); // flipkart_combined | flipkart_label | flipkart_invoice
                $table->string('file_name', 255);
                $table->string('mime_type', 120)->default('application/pdf');
                $table->unsignedBigInteger('file_size')->default(0);
                $table->longText('file_data_b64');
                $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->unique(['order_id', 'doc_type'], 'uniq_order_doc_type');
            });
        }

        Schema::table('orders', function (Blueprint $table) {
            if (!Schema::hasColumn('orders', 'flipkart_invoice_number')) {
                $table->string('flipkart_invoice_number', 100)->nullable()->after('external_order_item_id');
            }
            if (!Schema::hasColumn('orders', 'flipkart_invoice_date')) {
                $table->timestamp('flipkart_invoice_date')->nullable()->after('flipkart_invoice_number');
            }
            if (!Schema::hasColumn('orders', 'has_flipkart_label')) {
                $table->boolean('has_flipkart_label')->default(false)->after('tracking_url');
            }
            if (!Schema::hasColumn('orders', 'has_flipkart_invoice')) {
                $table->boolean('has_flipkart_invoice')->default(false)->after('has_flipkart_label');
            }
            if (!Schema::hasColumn('orders', 'has_flipkart_combined')) {
                $table->boolean('has_flipkart_combined')->default(false)->after('has_flipkart_invoice');
            }
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_documents');

        Schema::table('orders', function (Blueprint $table) {
            foreach ([
                'has_flipkart_combined',
                'has_flipkart_invoice',
                'has_flipkart_label',
                'flipkart_invoice_date',
                'flipkart_invoice_number',
            ] as $col) {
                if (Schema::hasColumn('orders', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
