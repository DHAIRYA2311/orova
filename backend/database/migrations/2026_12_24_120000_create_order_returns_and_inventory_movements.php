<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            if (! Schema::hasColumn('orders', 'return_type')) {
                $table->string('return_type', 40)->nullable()->after('cancel_reason');
            }
            if (! Schema::hasColumn('orders', 'return_reason')) {
                $table->text('return_reason')->nullable()->after('return_type');
            }
            if (! Schema::hasColumn('orders', 'return_notes')) {
                $table->text('return_notes')->nullable()->after('return_reason');
            }
            if (! Schema::hasColumn('orders', 'refund_status')) {
                $table->string('refund_status', 30)->default('none')->after('return_notes');
            }
            if (! Schema::hasColumn('orders', 'refund_amount')) {
                $table->decimal('refund_amount', 10, 2)->default(0)->after('refund_status');
            }
            if (! Schema::hasColumn('orders', 'return_shipping_loss')) {
                $table->decimal('return_shipping_loss', 10, 2)->default(0)->after('refund_amount');
            }
            if (! Schema::hasColumn('orders', 'returned_at')) {
                $table->timestamp('returned_at')->nullable()->after('cancelled_at');
            }
            if (! Schema::hasColumn('orders', 'return_processed_by')) {
                $table->foreignId('return_processed_by')->nullable()->after('returned_at')->constrained('users')->nullOnDelete();
            }
        });

        Schema::table('order_items', function (Blueprint $table) {
            if (! Schema::hasColumn('order_items', 'returned_restock_quantity')) {
                $table->integer('returned_restock_quantity')->default(0)->after('total_price');
            }
            if (! Schema::hasColumn('order_items', 'returned_damaged_quantity')) {
                $table->integer('returned_damaged_quantity')->default(0)->after('returned_restock_quantity');
            }
            if (! Schema::hasColumn('order_items', 'return_condition_notes')) {
                $table->string('return_condition_notes', 300)->nullable()->after('returned_damaged_quantity');
            }
        });

        if (! Schema::hasTable('inventory_movements')) {
            Schema::create('inventory_movements', function (Blueprint $table) {
                $table->id();
                $table->foreignId('product_variant_id')->constrained('product_variants')->cascadeOnDelete();
                $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
                $table->string('movement_type', 50)->index();
                $table->integer('quantity_change')->default(0);
                $table->integer('damaged_quantity')->default(0);
                $table->integer('balance_before')->default(0);
                $table->integer('balance_after')->default(0);
                $table->string('reference_type', 40)->nullable();
                $table->unsignedBigInteger('reference_id')->nullable();
                $table->string('reference_label', 100)->nullable()->index();
                $table->text('notes')->nullable();
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->index(['product_variant_id', 'created_at'], 'idx_inv_mov_var_created');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_movements');

        Schema::table('order_items', function (Blueprint $table) {
            foreach (['returned_restock_quantity', 'returned_damaged_quantity', 'return_condition_notes'] as $col) {
                if (Schema::hasColumn('order_items', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::table('orders', function (Blueprint $table) {
            if (Schema::hasColumn('orders', 'return_processed_by')) {
                $table->dropConstrainedForeignId('return_processed_by');
            }
            foreach (['return_type', 'return_reason', 'return_notes', 'refund_status', 'refund_amount', 'return_shipping_loss', 'returned_at'] as $col) {
                if (Schema::hasColumn('orders', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
