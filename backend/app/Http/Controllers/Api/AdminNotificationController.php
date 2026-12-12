<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\VisitorSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminNotificationController extends Controller
{
    /**
     * Live in-portal notifications feed for active admin sessions.
     * Supports bootstrap mode (cursor init without alerting past events)
     * and active live polling capped to the last 45 seconds so returning
     * admins never get flooded with stale historical chimes.
     */
    public function feed(Request $request): JsonResponse
    {
        $bootstrap = filter_var($request->query('bootstrap', false), FILTER_VALIDATE_BOOLEAN);
        $sinceVisitorId = (int) $request->query('since_visitor_id', 0);
        $sinceOrderId = (int) $request->query('since_order_id', 0);

        $latestVisitorId = (int) VisitorSession::max('id');
        $latestOrderId = (int) Order::max('id');

        // Build compact recent list (last 8 items combined) for the Bell dropdown
        $recentVisitors = VisitorSession::with('user:id,name')
            ->orderByDesc('id')
            ->limit(5)
            ->get()
            ->map(fn ($v) => $this->formatVisitorNotification($v));

        $recentOrders = Order::orderByDesc('id')
            ->limit(5)
            ->get()
            ->map(fn ($o) => $this->formatOrderNotification($o));

        $recent = $recentVisitors
            ->concat($recentOrders)
            ->sortByDesc('created_at')
            ->values()
            ->take(10)
            ->all();

        // Initial connect / tab-return resync: return cursors only, NO live alert triggers
        if ($bootstrap || ($sinceVisitorId === 0 && $sinceOrderId === 0)) {
            return response()->json([
                'success' => true,
                'bootstrap' => true,
                'latest_visitor_id' => $latestVisitorId,
                'latest_order_id' => $latestOrderId,
                'events' => [],
                'recent' => $recent,
            ]);
        }

        // Only emit genuinely fresh events from the last 45 seconds to prevent replay floods
        $freshCutoff = now()->subSeconds(45);

        $newVisitors = VisitorSession::with('user:id,name')
            ->where('id', '>', $sinceVisitorId)
            ->where('started_at', '>=', $freshCutoff)
            ->orderBy('id')
            ->limit(10)
            ->get()
            ->map(fn ($v) => $this->formatVisitorNotification($v));

        $newOrders = Order::where('id', '>', $sinceOrderId)
            ->where('created_at', '>=', $freshCutoff)
            ->orderBy('id')
            ->limit(10)
            ->get()
            ->map(fn ($o) => $this->formatOrderNotification($o));

        $events = $newOrders
            ->concat($newVisitors)
            ->sortBy('created_at')
            ->values()
            ->all();

        return response()->json([
            'success' => true,
            'bootstrap' => false,
            'latest_visitor_id' => $latestVisitorId,
            'latest_order_id' => $latestOrderId,
            'events' => $events,
            'recent' => $recent,
        ]);
    }

    private function formatVisitorNotification(VisitorSession $v): array
    {
        $who = $v->user?->name ?: 'Guest Visitor';
        $device = ucfirst((string) ($v->device_type ?: 'desktop'));
        $browser = $v->browser ?: 'Browser';

        return [
            'id' => "vis_{$v->id}",
            'type' => 'visitor',
            'title' => '1 Visitor entered',
            'detail' => "{$who} visited {$v->entry_path} ({$browser} • {$device})",
            'path' => $v->entry_path,
            'href' => '/admin/telemetry',
            'created_at' => $v->started_at?->toIso8601String() ?? now()->toIso8601String(),
        ];
    }

    private function formatOrderNotification(Order $o): array
    {
        $total = number_format((float) $o->total_amount, 2);

        return [
            'id' => "ord_{$o->id}",
            'type' => 'order',
            'title' => '1 Order created',
            'detail' => "{$o->order_number} by {$o->customer_name} • ₹{$total}",
            'order_number' => $o->order_number,
            'href' => "/admin/orders/{$o->id}",
            'created_at' => $o->created_at?->toIso8601String() ?? now()->toIso8601String(),
        ];
    }
}
