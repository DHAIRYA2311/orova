<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\VisitorEvent;
use App\Models\VisitorSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminTelemetryController extends Controller
{
    /**
     * Visitor Telemetry overview: live count, sessions, visited page trails & errors.
     */
    public function index(Request $request): JsonResponse
    {
        $range = $request->get('range', '24h'); // 24h | today | 7d | 30d | all
        $filter = $request->get('filter', 'all'); // all | live | errors
        $search = trim((string) $request->get('search', ''));
        $perPage = min(50, max(5, (int) $request->get('per_page', 20)));

        $since = match ($range) {
            'today' => now()->startOfDay(),
            '7d' => now()->subDays(7),
            '30d' => now()->subDays(30),
            'all' => null,
            default => now()->subHours(24),
        };

        $baseQuery = VisitorSession::query();
        if ($since) {
            $baseQuery->where('started_at', '>=', $since);
        }

        $liveThreshold = now()->subMinutes(3);

        // Summary metrics across filtered time range
        $liveNow = VisitorSession::where('last_seen_at', '>=', $liveThreshold)
            ->whereNull('ended_at')
            ->count();

        $totalSessions = (clone $baseQuery)->count();
        $uniqueVisitors = (clone $baseQuery)->distinct('visitor_id')->count('visitor_id');
        $totalPageViews = (int) (clone $baseQuery)->sum('page_views_count');
        $avgDuration = (int) round((float) ((clone $baseQuery)->avg('duration_seconds') ?? 0));
        $totalErrors = (int) (clone $baseQuery)->sum('error_count');
        $sessionsWithErrors = (clone $baseQuery)->where('error_count', '>', 0)->count();

        $errorEventBase = VisitorEvent::whereIn('event_type', ['not_found', 'boundary_error', 'js_error', 'api_error']);
        if ($since) {
            $errorEventBase->where('occurred_at', '>=', $since);
        }
        $notFoundCount = (clone $errorEventBase)->where('event_type', 'not_found')->count();

        // Top visited pages
        $topPagesQuery = VisitorEvent::where('event_type', 'page_view')
            ->select(
                'path',
                DB::raw('COUNT(*) as views'),
                DB::raw('ROUND(AVG(duration_seconds)) as avg_duration_seconds')
            )
            ->groupBy('path')
            ->orderByDesc('views')
            ->limit(8);
        if ($since) {
            $topPagesQuery->where('occurred_at', '>=', $since);
        }
        $topPages = $topPagesQuery->get();

        // Recent errors / 404s feed
        $recentErrors = VisitorEvent::with(['session.user:id,name,email,customer_code'])
            ->whereIn('event_type', ['not_found', 'boundary_error', 'js_error', 'api_error'])
            ->when($since, fn ($q) => $q->where('occurred_at', '>=', $since))
            ->orderByDesc('occurred_at')
            ->limit(15)
            ->get()
            ->map(function ($ev) {
                return [
                    'id' => $ev->id,
                    'visitor_session_id' => $ev->visitor_session_id,
                    'event_type' => $ev->event_type,
                    'path' => $ev->path,
                    'status_code' => $ev->status_code,
                    'error_message' => $ev->error_message,
                    'occurred_at' => $ev->occurred_at?->toIso8601String(),
                    'device_type' => $ev->session?->device_type,
                    'browser' => $ev->session?->browser,
                    'visitor_name' => $ev->session?->user?->name ?: 'Guest Visitor',
                    'ip_address' => $ev->session?->ip_address,
                ];
            });

        // Sessions list query with filter & search
        $sessionsQuery = VisitorSession::with([
            'user:id,name,email,customer_code',
            'events',
        ]);
        if ($since) {
            $sessionsQuery->where('started_at', '>=', $since);
        }

        if ($filter === 'live') {
            $sessionsQuery->where('last_seen_at', '>=', $liveThreshold)->whereNull('ended_at');
        } elseif ($filter === 'errors') {
            $sessionsQuery->where('error_count', '>', 0);
        }

        if ($search !== '') {
            $like = "%{$search}%";
            $sessionsQuery->where(function ($q) use ($like) {
                $q->where('entry_path', 'like', $like)
                    ->orWhere('current_path', 'like', $like)
                    ->orWhere('exit_path', 'like', $like)
                    ->orWhere('ip_address', 'like', $like)
                    ->orWhere('browser', 'like', $like)
                    ->orWhereHas('user', function ($uq) use ($like) {
                        $uq->where('name', 'like', $like)
                            ->orWhere('email', 'like', $like)
                            ->orWhere('customer_code', 'like', $like);
                    })
                    ->orWhereHas('events', function ($eq) use ($like) {
                        $eq->where('path', 'like', $like)
                            ->orWhere('error_message', 'like', $like);
                    });
            });
        }

        $sessions = $sessionsQuery->orderByDesc('last_seen_at')->paginate($perPage);

        // Annotate computed is_live flag cleanly
        $sessions->getCollection()->transform(function ($s) use ($liveThreshold) {
            $s->is_live = $s->ended_at === null && $s->last_seen_at && $s->last_seen_at->gte($liveThreshold);
            return $s;
        });

        return response()->json([
            'success' => true,
            'summary' => [
                'live_now' => $liveNow,
                'total_sessions' => $totalSessions,
                'unique_visitors' => $uniqueVisitors,
                'total_page_views' => $totalPageViews,
                'avg_duration_seconds' => $avgDuration,
                'total_errors' => $totalErrors,
                'sessions_with_errors' => $sessionsWithErrors,
                'not_found_count' => $notFoundCount,
            ],
            'top_pages' => $topPages,
            'recent_errors' => $recentErrors,
            'sessions' => $sessions,
        ]);
    }

    /**
     * Full single visitor session details and chronological page/error timeline.
     */
    public function show($id): JsonResponse
    {
        $session = VisitorSession::with(['user:id,name,email,customer_code', 'events'])->findOrFail($id);
        $session->is_live = $session->ended_at === null && $session->last_seen_at && $session->last_seen_at->gte(now()->subMinutes(3));

        return response()->json([
            'success' => true,
            'session' => $session,
        ]);
    }

    /**
     * Clear telemetry history (all or older than N days).
     */
    public function clear(Request $request): JsonResponse
    {
        $days = $request->input('older_than_days');
        if ($days !== null && is_numeric($days) && (int) $days > 0) {
            $deleted = VisitorSession::where('started_at', '<', now()->subDays((int) $days))->delete();
        } else {
            $deleted = VisitorSession::query()->delete();
        }

        return response()->json([
            'success' => true,
            'deleted_sessions' => $deleted,
            'message' => "Cleared {$deleted} visitor telemetry session(s).",
        ]);
    }
}
