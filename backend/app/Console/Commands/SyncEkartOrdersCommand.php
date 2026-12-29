<?php

namespace App\Console\Commands;

use App\Services\EkartTrackingService;
use Illuminate\Console\Command;

class SyncEkartOrdersCommand extends Command
{
    protected $signature = 'orders:sync-ekart {--order-id= : Optional single order ID to sync}';

    protected $description = 'Poll Ekart live web tracking for shipped Flipkart orders and mark delivered orders automatically';

    public function handle(): int
    {
        $orderIdOpt = $this->option('order-id');
        $orderId = $orderIdOpt !== null ? (int) $orderIdOpt : null;

        $summary = EkartTrackingService::syncShippedFlipkartOrders($orderId);

        $this->info(sprintf(
            'Ekart sync complete: checked=%d delivered=%d in_transit=%d failed=%d',
            $summary['checked'],
            $summary['delivered'],
            $summary['in_transit'],
            $summary['failed']
        ));

        return self::SUCCESS;
    }
}
