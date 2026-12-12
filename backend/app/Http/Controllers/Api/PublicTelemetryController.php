<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\VisitorEvent;
use App\Models\VisitorSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicTelemetryController extends Controller
{
    private const ERROR_TYPES = [
        'not_found',
        'boundary_error',
        'js_error',
        'api_error',
    ];

    /**
     * Parse JSON payload cleanly even when delivered as text/plain by navigator.sendBeacon().
     */
    private function extractPayload(Request $request): array
    {
        $data = $request->all();
        if (!empty($data)) {
            return $data;
        }
        $raw = $request->getContent();
        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }
        return [];
    }

    private function parseUserAgent(?string $ua): array
    {
        $uaStr = (string) $ua;
        $lower = strtolower($uaStr);

        $device = 'desktop';
        if (preg_match('/ipad|tablet|playbook|silk/i', $uaStr)) {
            $device = 'tablet';
        } elseif (preg_match('/mobile|iphone|ipod|android.*mobile|windows phone|blackberry/i', $uaStr)) {
            $device = 'mobile';
        }

        $browser = 'Other';
        if (str_contains($lower, 'edg')) {
            $browser = 'Edge';
        } elseif (str_contains($lower, 'opr') || str_contains($lower, 'opera')) {
            $browser = 'Opera';
        } elseif (str_contains($lower, 'chrome') || str_contains($lower, 'crios')) {
            $browser = 'Chrome';
        } elseif (str_contains($lower, 'firefox') || str_contains($lower, 'fxios')) {
            $browser = 'Firefox';
        } elseif (str_contains($lower, 'safari')) {
            $browser = 'Safari';
        }

        $os = 'Other';
        if (str_contains($lower, 'windows')) {
            $os = 'Windows';
        } elseif (str_contains($lower, 'iphone') || str_contains($lower, 'ipad')) {
            $os = 'iOS';
        } elseif (str_contains($lower, 'mac os') || str_contains($lower, 'macintosh')) {
            $os = 'macOS';
        } elseif (str_contains($lower, 'android')) {
            $os = 'Android';
        } elseif (str_contains($lower, 'linux')) {
            $os = 'Linux';
        }

        return compact('device', 'browser', 'os');
    }

    /**
     * Track a storefront page view, 404, or runtime error event.
     */
    public function track(Request $request): JsonResponse
    {
        $data = $this->extractPayload($request);

        $sessionKey = trim((string) ($data['session_key'] ?? ''));
        $visitorId = trim((string) ($data['visitor_id'] ?? $sessionKey));
        $path = substr(trim((string) ($data['path'] ?? '/')), 0, 500) ?: '/';
        $eventType = trim((string) ($data['event_type'] ?? 'page_view'));

        if ($sessionKey === '') {
            return response()->json(['ok' => false], 422);
        }

        $allowedTypes = ['page_view', 'not_found', 'boundary_error', 'js_error', 'api_error', 'exit'];
        if (!in_array($eventType, $allowedTypes, true)) {
            $eventType = 'page_view';
        }

        $ua = substr((string) $request->userAgent(), 0, 512);
        $parsed = $this->parseUserAgent($ua);
        $userId = auth('sanctum')->user()?->id;

        $session = VisitorSession::where('session_key', $sessionKey)->first();
        if (!$session) {
            $session = VisitorSession::create([
                'session_key' => substr($sessionKey, 0, 100),
                'visitor_id' => substr($visitorId ?: $sessionKey, 0, 100),
                'user_id' => $userId,
                'ip_address' => substr((string) $request->ip(), 0, 64),
                'user_agent' => $ua,
                'device_type' => $parsed['device'],
                'browser' => $parsed['browser'],
                'os' => $parsed['os'],
                'referrer' => !empty($data['referrer']) ? substr((string) $data['referrer'], 0, 500) : null,
                'entry_path' => $path,
                'current_path' => $path,
                'started_at' => now(),
                'last_seen_at' => now(),
            ]);
        } else {
            if ($userId && !$session->user_id) {
                $session->user_id = $userId;
            }
            $session->current_path = $path;
            $session->last_seen_at = now();
            $session->ended_at = null;
            if (isset($data['duration_seconds']) && is_numeric($data['duration_seconds'])) {
                $session->duration_seconds = max($session->duration_seconds, (int) $data['duration_seconds']);
            }
            $session->save();
        }

        // Update time spent on the previous page view before recording the next one
        if (!empty($data['prev_event_id']) && isset($data['prev_duration_seconds'])) {
            $prevDur = max(0, (int) $data['prev_duration_seconds']);
            VisitorEvent::where('id', (int) $data['prev_event_id'])
                ->where('visitor_session_id', $session->id)
                ->update(['duration_seconds' => $prevDur]);
        }

        $isError = in_array($eventType, self::ERROR_TYPES, true);
        $statusCode = isset($data['status_code']) && is_numeric($data['status_code'])
            ? (int) $data['status_code']
            : ($eventType === 'not_found' ? 404 : null);

        $event = VisitorEvent::create([
            'visitor_session_id' => $session->id,
            'event_type' => $eventType,
            'path' => $path,
            'page_title' => !empty($data['page_title']) ? substr((string) $data['page_title'], 0, 255) : null,
            'status_code' => $statusCode,
            'duration_seconds' => 0,
            'error_message' => !empty($data['error_message']) ? substr((string) $data['error_message'], 0, 2000) : null,
            'error_stack' => !empty($data['error_stack']) ? substr((string) $data['error_stack'], 0, 4000) : null,
            'meta' => isset($data['meta']) && is_array($data['meta']) ? $data['meta'] : null,
            'occurred_at' => now(),
        ]);

        if ($eventType === 'page_view') {
            $session->increment('page_views_count');
        } elseif ($isError) {
            $session->increment('error_count');
        }

        return response()->json([
            'ok' => true,
            'session_id' => $session->id,
            'event_id' => $event->id,
        ]);
    }

    /**
     * Update active session duration, current page time spent, and optional exit path.
     */
    public function heartbeat(Request $request): JsonResponse
    {
        $data = $this->extractPayload($request);
        $sessionKey = trim((string) ($data['session_key'] ?? ''));

        if ($sessionKey === '') {
            return response()->json(['ok' => false], 422);
        }

        $session = VisitorSession::where('session_key', $sessionKey)->first();
        if (!$session) {
            return response()->json(['ok' => false], 404);
        }

        $userId = auth('sanctum')->user()?->id;
        if ($userId && !$session->user_id) {
            $session->user_id = $userId;
        }

        if (isset($data['duration_seconds']) && is_numeric($data['duration_seconds'])) {
            $session->duration_seconds = max($session->duration_seconds, (int) $data['duration_seconds']);
        } else {
            $session->duration_seconds = max($session->duration_seconds, (int) now()->diffInSeconds($session->started_at));
        }

        if (!empty($data['path'])) {
            $path = substr(trim((string) $data['path']), 0, 500);
            $session->current_path = $path;
            if (!empty($data['is_exit'])) {
                $session->exit_path = $path;
            }
        }

        $session->last_seen_at = now();
        if (!empty($data['is_exit'])) {
            $session->ended_at = now();
        }
        $session->save();

        if (!empty($data['event_id']) && isset($data['event_duration_seconds']) && is_numeric($data['event_duration_seconds'])) {
            $evtDur = max(0, (int) $data['event_duration_seconds']);
            VisitorEvent::where('id', (int) $data['event_id'])
                ->where('visitor_session_id', $session->id)
                ->update(['duration_seconds' => $evtDur]);
        }

        return response()->json(['ok' => true]);
    }
}
