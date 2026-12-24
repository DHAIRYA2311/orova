<?php

namespace App\Services;

use App\Models\InventoryMovement;
use App\Models\ProductVariant;

class InventoryLedgerService
{
    /**
     * Adjust sellable shelf stock by signed delta and log an immutable movement entry.
     */
    public static function adjustStock(
        ProductVariant $variant,
        int $delta,
        string $movementType,
        array $meta = []
    ): InventoryMovement {
        $before = (int) $variant->stock_quantity;
        $after = max(0, $before + $delta);
        $variant->stock_quantity = $after;
        $variant->save();

        return InventoryMovement::create([
            'product_variant_id' => $variant->id,
            'product_id' => $variant->product_id,
            'movement_type' => $movementType,
            'quantity_change' => $after - $before,
            'damaged_quantity' => (int) ($meta['damaged_quantity'] ?? 0),
            'balance_before' => $before,
            'balance_after' => $after,
            'reference_type' => $meta['reference_type'] ?? null,
            'reference_id' => $meta['reference_id'] ?? null,
            'reference_label' => $meta['reference_label'] ?? $variant->sku,
            'notes' => $meta['notes'] ?? null,
            'created_by' => $meta['created_by'] ?? auth()->id(),
        ]);
    }

    /**
     * Set sellable shelf stock directly (e.g. physical audit count) and log delta if changed.
     */
    public static function setStock(
        ProductVariant $variant,
        int $targetQuantity,
        string $movementType = 'manual_adjustment',
        array $meta = []
    ): ?InventoryMovement {
        $before = (int) $variant->stock_quantity;
        $after = max(0, $targetQuantity);
        $variant->stock_quantity = $after;
        $variant->save();

        if ($before === $after && empty($meta['force_log'])) {
            return null;
        }

        return InventoryMovement::create([
            'product_variant_id' => $variant->id,
            'product_id' => $variant->product_id,
            'movement_type' => $movementType,
            'quantity_change' => $after - $before,
            'damaged_quantity' => (int) ($meta['damaged_quantity'] ?? 0),
            'balance_before' => $before,
            'balance_after' => $after,
            'reference_type' => $meta['reference_type'] ?? 'variant',
            'reference_id' => $meta['reference_id'] ?? $variant->id,
            'reference_label' => $meta['reference_label'] ?? $variant->sku,
            'notes' => $meta['notes'] ?? "Manual shelf adjustment from {$before} to {$after} pouches.",
            'created_by' => $meta['created_by'] ?? auth()->id(),
        ]);
    }

    /**
     * Record a non-sellable damaged/spoiled return quarantine write-off without altering sellable shelf count.
     */
    public static function recordDamagedWriteOff(
        ProductVariant $variant,
        int $damagedQuantity,
        array $meta = []
    ): InventoryMovement {
        $current = (int) $variant->stock_quantity;

        return InventoryMovement::create([
            'product_variant_id' => $variant->id,
            'product_id' => $variant->product_id,
            'movement_type' => 'order_return_damaged',
            'quantity_change' => 0,
            'damaged_quantity' => max(0, $damagedQuantity),
            'balance_before' => $current,
            'balance_after' => $current,
            'reference_type' => $meta['reference_type'] ?? 'order',
            'reference_id' => $meta['reference_id'] ?? null,
            'reference_label' => $meta['reference_label'] ?? $variant->sku,
            'notes' => $meta['notes'] ?? 'Damaged/opened returned pouches written off (excluded from shelf stock).',
            'created_by' => $meta['created_by'] ?? auth()->id(),
        ]);
    }
}
