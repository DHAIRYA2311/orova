<?php

namespace App\Services;

use App\Models\Order;
use Carbon\Carbon;
use GuzzleHttp\Cookie\CookieJar;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

class EkartTrackingService
{
    private const TRACK_PAGE_BASE = 'https://ekartlogistics.com/ekartlogistics-web/shipmenttrack/';
    private const TRACK_API_URL = 'https://ekartlogistics.com/ekartlogistics-web-routes-api/ekartlogistics-web-proxy/trackings/v2';

    /**
     * Establish an Ekart web session cookie + CSRF token from the public tracking shell.
     */
    private static function openSession(string $sampleTrackingId): ?array
    {
        $jar = new CookieJar();
        $pageUrl = self::TRACK_PAGE_BASE . rawurlencode($sampleTrackingId);

        $resp = Http::withOptions(['cookies' => $jar])
            ->timeout(12)
            ->withHeaders([
                'User-Agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
                'Accept' => 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            ])
            ->get($pageUrl);

        if (! $resp->successful()) {
            return null;
        }

        $html = (string) $resp->body();
        if (! preg_match('/<meta\s+name="csrf-token"\s+content="([^"]+)"/i', $html, $m)) {
            return null;
        }

        return [
            'jar' => $jar,
            'csrf' => $m[1],
        ];
    }

    /**
     * Fetch structured tracking events for one tracking ID using an active Ekart web session.
     */
    public static function fetchTracking(string $trackingId, ?array &$session = null): array
    {
        $trackingId = trim($trackingId);
        if ($trackingId === '') {
            return ['ok' => false, 'error' => 'Empty tracking number'];
        }

        try {
            if (! $session) {
                $session = self::openSession($trackingId);
                if (! $session) {
                    return ['ok' => false, 'error' => 'Could not establish Ekart web session (HTML/CSRF unavailable).'];
                }
            }

            $callApi = function (array $sess) use ($trackingId) {
                return Http::withOptions(['cookies' => $sess['jar']])
                    ->timeout(12)
                    ->withHeaders([
                        'User-Agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
                        'Accept' => 'application/json',
                        'Content-Type' => 'application/json',
                        'X-CSRF-Token' => $sess['csrf'],
                        'csrf-token' => $sess['csrf'],
                        'Origin' => 'https://ekartlogistics.com',
                        'Referer' => self::TRACK_PAGE_BASE . rawurlencode($trackingId),
                    ])
                    ->post(self::TRACK_API_URL, ['tracking_ids' => $trackingId]);
            };

            $resp = $callApi($session);

            // Retry once with a fresh session if CSRF expired
            if ($resp->status() === 403 || str_contains((string) $resp->body(), 'EBADCSRFTOKEN')) {
                $session = self::openSession($trackingId);
                if (! $session) {
                    return ['ok' => false, 'error' => 'Ekart CSRF refresh failed.'];
                }
                $resp = $callApi($session);
            }

            if (! $resp->successful()) {
                return ['ok' => false, 'error' => 'Ekart returned HTTP ' . $resp->status()];
            }

            $json = $resp->json();
            if (! is_array($json) || isset($json['csrfError'])) {
                return ['ok' => false, 'error' => $json['csrfError']['message'] ?? 'Invalid JSON / CSRF response'];
            }

            $entry = $json[$trackingId] ?? (is_array($json) && count($json) === 1 ? reset($json) : null);
            if (! is_array($entry)) {
                return ['ok' => false, 'error' => 'No tracking data available on Ekart for ' . $trackingId];
            }

            $details = is_array($entry['shipmentTrackingDetails'] ?? null) ? $entry['shipmentTrackingDetails'] : [];

            $deliveredEvent = null;
            $latestEvent = null;

            foreach ($details as $ev) {
                $statusText = trim((string) ($ev['statusDetails'] ?? ''));
                $evTs = isset($ev['date']) ? (int) $ev['date'] : 0;

                if ($latestEvent === null || $evTs >= ((int) ($latestEvent['date'] ?? 0))) {
                    $latestEvent = $ev;
                }

                if (strcasecmp($statusText, 'Delivered') === 0 || stripos($statusText, 'Delivered to') === 0) {
                    $deliveredEvent = $ev;
                }
            }

            $isDelivered = $deliveredEvent !== null;
            $deliveredAt = null;
            if ($isDelivered && ! empty($deliveredEvent['date'])) {
                $deliveredAt = Carbon::createFromTimestampMs((int) $deliveredEvent['date']);
            }

            return [
                'ok' => true,
                'tracking_id' => $trackingId,
                'is_delivered' => $isDelivered,
                'delivered_at' => $deliveredAt,
                'latest_status' => $latestEvent['statusDetails'] ?? ($entry['reachedNearestHub'] ? 'Reached Nearest Hub' : 'In Transit'),
                'latest_city' => $latestEvent['city'] ?? ($entry['destinationCity'] ?? null),
                'expected_delivery_ms' => $entry['expectedDeliveryDate'] ?? null,
                'events' => $details,
            ];
        } catch (Throwable $e) {
            return ['ok' => false, 'error' => $e->getMessage()];
        }
    }

    /**
     * Poll all active in-transit ('shipped') Flipkart orders (or one order) and auto-mark Delivered when Ekart confirms Delivered.
     */
    public static function syncShippedFlipkartOrders(?int $onlyOrderId = null, ?int $actorUserId = null): array
    {
        $query = Order::where('source', 'flipkart')
            ->where('status', 'shipped')
            ->whereNotNull('tracking_number')
            ->where('tracking_number', '!=', '');

        if ($onlyOrderId !== null) {
            $query->where('id', $onlyOrderId);
        }

        $orders = $query->orderBy('id', 'desc')->get();
        $session = null;

        $checked = 0;
        $deliveredCount = 0;
        $failedCount = 0;
        $deliveredOrders = [];
        $results = [];

        foreach ($orders as $order) {
            $checked++;
            $awb = trim((string) $order->tracking_number);
            $res = self::fetchTracking($awb, $session);

            if (! ($res['ok'] ?? false)) {
                $failedCount++;
                $results[] = [
                    'order_id' => $order->id,
                    'order_number' => $order->order_number,
                    'tracking_number' => $awb,
                    'ok' => false,
                    'error' => $res['error'] ?? 'Ekart sync error',
                ];
                continue;
            }

            $order->ekart_last_status = substr((string) ($res['latest_status'] ?? 'In Transit'), 0, 250);
            $order->ekart_last_city = $res['latest_city'] ? substr((string) $res['latest_city'], 0, 120) : null;
            $order->ekart_last_synced_at = now();
            $order->ekart_tracking_events = $res['events'] ?? [];
            if (empty($order->tracking_url)) {
                $order->tracking_url = self::TRACK_PAGE_BASE . rawurlencode($awb);
            }

            if ($res['is_delivered']) {
                $order->status = 'delivered';
                $order->delivered_at = $res['delivered_at'] ?: now();
                $order->save();

                $order->logStatusTransition(
                    'delivered',
                    'ekart_auto_delivered',
                    "Auto-marked Delivered via Ekart live check ({$awb}" . ($order->ekart_last_city ? " • {$order->ekart_last_city}" : '') . ').',
                    $actorUserId
                );

                SecurityService::logAudit(
                    'order.ekart_auto_delivered',
                    'orders',
                    "Order {$order->order_number} auto-marked Delivered via Ekart tracking ({$awb})",
                    null,
                    [
                        'severity' => 'info',
                        'target_type' => 'order',
                        'target_id' => $order->id,
                        'target_label' => $order->order_number,
                    ]
                );

                $deliveredCount++;
                $deliveredOrders[] = $order->order_number;
            } else {
                $order->save();
            }

            $results[] = [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
                'tracking_number' => $awb,
                'ok' => true,
                'is_delivered' => (bool) $res['is_delivered'],
                'latest_status' => $order->ekart_last_status,
                'latest_city' => $order->ekart_last_city,
            ];
        }

        if ($failedCount > 0) {
            Log::info('EkartTrackingService completed with some failures', [
                'checked' => $checked,
                'delivered' => $deliveredCount,
                'failed' => $failedCount,
            ]);
        }

        return [
            'checked' => $checked,
            'delivered' => $deliveredCount,
            'in_transit' => max(0, $checked - $deliveredCount - $failedCount),
            'failed' => $failedCount,
            'delivered_orders' => $deliveredOrders,
            'results' => $results,
            'synced_at' => now()->toIso8601String(),
        ];
    }
}
