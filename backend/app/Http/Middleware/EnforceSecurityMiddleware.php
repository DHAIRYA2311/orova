<?php

namespace App\Http\Middleware;

use App\Services\SecurityService;
use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

class EnforceSecurityMiddleware
{
    /**
     * Enforce IP blocklist, Admin IP allowlist, and Sanctum token idle expiration.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $ip = $request->ip();

        // 1. Reject permanently or temporarily blocked IPs immediately
        $blocked = SecurityService::isIpBlocked($ip, true);
        if ($blocked) {
            return response()->json([
                'message' => 'Access denied from your IP address.' . ($blocked->reason ? ' Reason: ' . $blocked->reason : ''),
                'code' => 'IP_BLOCKED',
            ], 403);
        }

        // 2. Enforce optional Admin IP Allowlist on /api/admin/* endpoints
        if ($request->is('api/admin/*') && !SecurityService::isIpAllowedForAdmin($ip)) {
            SecurityService::logAudit(
                'security.allowlist_denied',
                'security',
                "Blocked admin API access from non-allowlisted IP {$ip}",
                $request->user(),
                ['severity' => 'critical', 'ip_address' => $ip, 'request' => $request]
            );

            return response()->json([
                'message' => 'Admin access restricted to allowlisted IP addresses.',
                'code' => 'IP_NOT_ALLOWLISTED',
            ], 403);
        }

        // 3. Enforce idle timeout on Sanctum personal access tokens (if user is authenticated via Bearer token)
        $user = $request->user();
        if ($user) {
            $token = $user->currentAccessToken();
            if ($token instanceof PersonalAccessToken) {
                $policies = SecurityService::getPolicies();
                $idleMinutes = (int) ($policies['session_idle_minutes'] ?? 480);
                $lastActivity = $token->last_used_at ?? $token->created_at;

                if ($idleMinutes > 0 && $lastActivity && $lastActivity->lt(now()->subMinutes($idleMinutes))) {
                    $token->delete();
                    return response()->json([
                        'message' => 'Your session expired due to inactivity. Please sign in again.',
                        'code' => 'SESSION_IDLE_EXPIRED',
                    ], 401);
                }
            }
        }

        return $next($request);
    }
}
