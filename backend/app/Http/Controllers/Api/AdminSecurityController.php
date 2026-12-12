<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SecurityAuditLog;
use App\Models\SecurityBlockedIp;
use App\Models\SecurityLoginAttempt;
use App\Models\Setting;
use App\Models\User;
use App\Models\VisitorSession;
use App\Services\SecurityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;

class AdminSecurityController extends Controller
{
    /**
     * Security overview KPIs, environment safety checks, active policies & role matrix.
     */
    public function overview(Request $request): JsonResponse
    {
        $since24h = now()->subHours(24);
        $policies = SecurityService::getPolicies();
        $envChecks = SecurityService::getEnvironmentChecks();

        $activeSessionsCount = PersonalAccessToken::where(function ($q) {
            $q->whereNull('expires_at')->orWhere('expires_at', '>', now());
        })->count();

        $failedLogins24h = SecurityLoginAttempt::whereIn('status', ['failed', 'locked', 'blocked_ip'])
            ->where('created_at', '>=', $since24h)
            ->count();

        $successLogins24h = SecurityLoginAttempt::where('status', 'success')
            ->where('created_at', '>=', $since24h)
            ->count();

        $blockedIpsCount = SecurityBlockedIp::currentlyEffective()
            ->where('type', 'block')
            ->count();

        $allowlistCount = SecurityBlockedIp::currentlyEffective()
            ->where('type', 'allow')
            ->count();

        $inactiveUsersCount = User::where('status', '!=', 'active')->count();
        $pendingInviteCount = User::whereNull('password')->orWhere('password', '')->count();
        $auditEvents24h = SecurityAuditLog::where('created_at', '>=', $since24h)->count();
        $criticalEvents24h = SecurityAuditLog::whereIn('severity', ['warning', 'critical'])
            ->where('created_at', '>=', $since24h)
            ->count();

        return response()->json([
            'success' => true,
            'your_ip' => $request->ip(),
            'summary' => [
                'active_sessions' => $activeSessionsCount,
                'failed_logins_24h' => $failedLogins24h,
                'success_logins_24h' => $successLogins24h,
                'blocked_ips' => $blockedIpsCount,
                'allowlisted_ips' => $allowlistCount,
                'inactive_users' => $inactiveUsersCount,
                'pending_invites' => $pendingInviteCount,
                'audit_events_24h' => $auditEvents24h,
                'critical_events_24h' => $criticalEvents24h,
                'security_score' => $envChecks['score'],
            ],
            'environment_checks' => $envChecks['checks'],
            'policies' => $policies,
            'role_matrix' => SecurityService::getRolePermissionMatrix(),
        ]);
    }

    /**
     * Paginated searchable security audit log.
     */
    public function auditLogs(Request $request): JsonResponse
    {
        $module = trim((string) $request->query('module', 'all'));
        $severity = trim((string) $request->query('severity', 'all'));
        $search = trim((string) $request->query('search', ''));
        $perPage = min(100, max(10, (int) $request->query('per_page', 25)));

        $query = SecurityAuditLog::query();

        if ($module !== '' && $module !== 'all') {
            $query->where('module', $module);
        }
        if ($severity !== '' && $severity !== 'all') {
            $query->where('severity', $severity);
        }
        if ($search !== '') {
            $like = "%{$search}%";
            $query->where(function ($q) use ($like) {
                $q->where('actor_name', 'like', $like)
                    ->orWhere('actor_email', 'like', $like)
                    ->orWhere('action', 'like', $like)
                    ->orWhere('summary', 'like', $like)
                    ->orWhere('ip_address', 'like', $like)
                    ->orWhere('target_label', 'like', $like);
            });
        }

        $logs = $query->orderByDesc('id')->paginate($perPage);

        return response()->json([
            'success' => true,
            'logs' => $logs,
        ]);
    }

    /**
     * Clear audit logs older than selected retention days (keeps a tamper record of the purge).
     */
    public function purgeAuditLogs(Request $request): JsonResponse
    {
        $days = max(0, (int) $request->input('older_than_days', 30));

        $query = SecurityAuditLog::query();
        if ($days > 0) {
            $query->where('created_at', '<', now()->subDays($days));
        }
        $deleted = $query->delete();

        SecurityService::logAudit(
            'security.audit_purged',
            'security',
            $days > 0
                ? "Purged {$deleted} audit log entries older than {$days} days"
                : "Cleared {$deleted} audit log entries",
            $request->user(),
            ['severity' => 'critical', 'request' => $request]
        );

        return response()->json([
            'success' => true,
            'deleted' => $deleted,
            'message' => "Cleared {$deleted} audit log entries.",
        ]);
    }

    /**
     * List active Sanctum personal access tokens / sessions with user details & last known login IP.
     */
    public function sessions(Request $request): JsonResponse
    {
        $currentTokenId = $request->user()?->currentAccessToken()?->id;

        $tokens = PersonalAccessToken::with('tokenable')
            ->orderByDesc('last_used_at')
            ->orderByDesc('id')
            ->limit(100)
            ->get();

        $userIds = $tokens->pluck('tokenable_id')->filter()->unique()->values()->all();
        $lastLogins = SecurityLoginAttempt::whereIn('user_id', $userIds)
            ->where('status', 'success')
            ->orderByDesc('id')
            ->get()
            ->unique('user_id')
            ->keyBy('user_id');

        $formatted = $tokens->map(function (PersonalAccessToken $token) use ($currentTokenId, $lastLogins) {
            $user = $token->tokenable;
            $lastAttempt = $user ? ($lastLogins[$user->id] ?? null) : null;
            return [
                'id' => $token->id,
                'name' => $token->name,
                'is_current' => $currentTokenId && (int) $token->id === (int) $currentTokenId,
                'user_id' => $user?->id,
                'user_name' => $user?->name ?? 'Deleted User',
                'user_email' => $user?->email ?? '-',
                'user_role' => $user?->role ?? 'unknown',
                'user_status' => $user?->status ?? 'unknown',
                'ip_address' => $lastAttempt?->ip_address,
                'last_used_at' => $token->last_used_at?->toIso8601String(),
                'created_at' => $token->created_at?->toIso8601String(),
                'expires_at' => $token->expires_at?->toIso8601String(),
            ];
        })->values();

        return response()->json([
            'success' => true,
            'sessions' => $formatted,
        ]);
    }

    /**
     * Revoke a specific active session token.
     */
    public function revokeSession(Request $request, $id): JsonResponse
    {
        $token = PersonalAccessToken::with('tokenable')->findOrFail($id);
        $currentTokenId = $request->user()?->currentAccessToken()?->id;

        if ($currentTokenId && (int) $token->id === (int) $currentTokenId) {
            return response()->json([
                'success' => false,
                'message' => 'Cannot revoke your own active session from here. Use Log out instead.',
            ], 422);
        }

        $targetUser = $token->tokenable;
        $device = $token->name;
        $token->delete();

        SecurityService::logAudit(
            'security.session_revoked',
            'security',
            "Force-terminated session ({$device}) for " . ($targetUser?->email ?? "User #{$token->tokenable_id}"),
            $request->user(),
            ['severity' => 'warning', 'target_type' => 'user', 'target_id' => $token->tokenable_id, 'target_label' => $targetUser?->email, 'request' => $request]
        );

        return response()->json([
            'success' => true,
            'message' => 'Session terminated immediately.',
        ]);
    }

    /**
     * Emergency lockdown: revoke all Sanctum sessions except caller's current token.
     */
    public function revokeAllOtherSessions(Request $request): JsonResponse
    {
        $currentTokenId = $request->user()?->currentAccessToken()?->id;
        $query = PersonalAccessToken::query();
        if ($currentTokenId) {
            $query->where('id', '!=', $currentTokenId);
        }
        $revoked = $query->delete();

        SecurityService::logAudit(
            'security.sessions_revoked_all',
            'security',
            "Emergency session lockdown: terminated {$revoked} active session(s) across the system",
            $request->user(),
            ['severity' => 'critical', 'request' => $request]
        );

        return response()->json([
            'success' => true,
            'revoked_count' => $revoked,
            'message' => "Terminated {$revoked} active session(s).",
        ]);
    }

    /**
     * Login attempts history + top offending IPs over 24h.
     */
    public function loginAttempts(Request $request): JsonResponse
    {
        $status = trim((string) $request->query('status', 'all'));
        $search = trim((string) $request->query('search', ''));
        $perPage = min(100, max(10, (int) $request->query('per_page', 25)));

        $query = SecurityLoginAttempt::with('user:id,name,role');
        if ($status !== '' && $status !== 'all') {
            $query->where('status', $status);
        }
        if ($search !== '') {
            $like = "%{$search}%";
            $query->where(function ($q) use ($like) {
                $q->where('email', 'like', $like)
                    ->orWhere('ip_address', 'like', $like)
                    ->orWhere('failure_reason', 'like', $like);
            });
        }

        $attempts = $query->orderByDesc('id')->paginate($perPage);

        $blockedSet = SecurityBlockedIp::currentlyEffective()
            ->where('type', 'block')
            ->pluck('ip_address')
            ->flip()
            ->all();

        $suspiciousIps = SecurityLoginAttempt::whereIn('status', ['failed', 'locked'])
            ->where('created_at', '>=', now()->subHours(24))
            ->whereNotNull('ip_address')
            ->selectRaw('ip_address, COUNT(*) as fail_count, MAX(created_at) as last_attempt_at')
            ->groupBy('ip_address')
            ->orderByDesc('fail_count')
            ->limit(10)
            ->get()
            ->map(function ($row) use ($blockedSet) {
                return [
                    'ip_address' => $row->ip_address,
                    'fail_count' => (int) $row->fail_count,
                    'last_attempt_at' => $row->last_attempt_at,
                    'is_blocked' => isset($blockedSet[$row->ip_address]),
                ];
            });

        return response()->json([
            'success' => true,
            'attempts' => $attempts,
            'suspicious_ips' => $suspiciousIps,
        ]);
    }

    /**
     * Blocked / Allowlisted IPs + flagged high-error visitor IPs from Telemetry.
     */
    public function blockedIps(Request $request): JsonResponse
    {
        $rules = SecurityBlockedIp::with('creator:id,name,email')
            ->orderByDesc('is_active')
            ->orderByDesc('id')
            ->get();

        $activeRuleIps = $rules->pluck('ip_address')->flip()->all();

        // Surface visitor IPs from Telemetry with repeated errors so admin can block them in 1 click
        $flaggedVisitors = VisitorSession::where('error_count', '>', 0)
            ->whereNotNull('ip_address')
            ->where('last_seen_at', '>=', now()->subDays(7))
            ->selectRaw('ip_address, SUM(error_count) as total_errors, COUNT(*) as sessions_count, MAX(last_seen_at) as last_seen_at')
            ->groupBy('ip_address')
            ->orderByDesc('total_errors')
            ->limit(12)
            ->get()
            ->map(function ($row) use ($activeRuleIps) {
                return [
                    'ip_address' => $row->ip_address,
                    'total_errors' => (int) $row->total_errors,
                    'sessions_count' => (int) $row->sessions_count,
                    'last_seen_at' => $row->last_seen_at,
                    'has_rule' => isset($activeRuleIps[$row->ip_address]),
                ];
            });

        return response()->json([
            'success' => true,
            'your_ip' => $request->ip(),
            'rules' => $rules,
            'flagged_visitor_ips' => $flaggedVisitors,
        ]);
    }

    /**
     * Add or update an IP Block / Admin Allowlist rule.
     */
    public function storeIpRule(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'ip_address' => 'required|ip',
            'type' => 'required|in:block,allow',
            'reason' => 'nullable|string|max:255',
            'duration_hours' => 'nullable|integer|min:0|max:8760', // 0 or null = permanent
        ]);

        $ip = trim($validated['ip_address']);
        if ($validated['type'] === 'block' && $ip === $request->ip()) {
            return response()->json([
                'success' => false,
                'message' => 'You cannot block your own current IP address.',
            ], 422);
        }

        $hours = (int) ($validated['duration_hours'] ?? 0);
        $expiresAt = $hours > 0 ? now()->addHours($hours) : null;

        $rule = SecurityBlockedIp::updateOrCreate(
            ['ip_address' => $ip],
            [
                'type' => $validated['type'],
                'reason' => $validated['reason'] ?: ($validated['type'] === 'block' ? 'Blocked by Admin via Security Panel' : 'Trusted Admin IP'),
                'created_by' => $request->user()?->id,
                'expires_at' => $expiresAt,
                'is_active' => true,
            ]
        );
        SecurityService::flushIpRuleCache();

        SecurityService::logAudit(
            $validated['type'] === 'block' ? 'security.ip_blocked' : 'security.ip_allowlisted',
            'security',
            ($validated['type'] === 'block' ? "Blocked IP {$ip}" : "Added IP {$ip} to Admin Allowlist") . ($rule->reason ? " ({$rule->reason})" : ''),
            $request->user(),
            ['severity' => $validated['type'] === 'block' ? 'warning' : 'info', 'target_type' => 'ip', 'target_label' => $ip, 'request' => $request]
        );

        return response()->json([
            'success' => true,
            'message' => $validated['type'] === 'block'
                ? "IP {$ip} is now blocked."
                : "IP {$ip} added to trusted Admin Allowlist.",
            'rule' => $rule->load('creator:id,name,email'),
        ], 201);
    }

    /**
     * Enable or disable an IP rule.
     */
    public function toggleIpRule(Request $request, $id): JsonResponse
    {
        $rule = SecurityBlockedIp::findOrFail($id);
        if (!$rule->is_active && $rule->type === 'block' && $rule->ip_address === $request->ip()) {
            return response()->json([
                'success' => false,
                'message' => 'Cannot re-enable a block rule matching your own current IP.',
            ], 422);
        }

        $rule->is_active = !$rule->is_active;
        $rule->save();
        SecurityService::flushIpRuleCache();

        SecurityService::logAudit(
            'security.ip_rule_toggled',
            'security',
            ($rule->is_active ? 'Activated' : 'Paused') . " {$rule->type} rule for IP {$rule->ip_address}",
            $request->user(),
            ['severity' => 'info', 'target_type' => 'ip', 'target_label' => $rule->ip_address, 'request' => $request]
        );

        return response()->json([
            'success' => true,
            'rule' => $rule,
            'message' => "Rule for {$rule->ip_address} " . ($rule->is_active ? 'enabled.' : 'paused.'),
        ]);
    }

    /**
     * Delete an IP rule completely.
     */
    public function destroyIpRule(Request $request, $id): JsonResponse
    {
        $rule = SecurityBlockedIp::findOrFail($id);
        $ip = $rule->ip_address;
        $type = $rule->type;
        $rule->delete();
        SecurityService::flushIpRuleCache();

        SecurityService::logAudit(
            'security.ip_rule_deleted',
            'security',
            "Removed {$type} rule for IP {$ip}",
            $request->user(),
            ['severity' => 'info', 'target_type' => 'ip', 'target_label' => $ip, 'request' => $request]
        );

        return response()->json([
            'success' => true,
            'message' => "Removed firewall rule for {$ip}.",
        ]);
    }

    /**
     * Update security policies stored in Settings.
     */
    public function updatePolicies(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'max_login_attempts' => 'required|integer|min:2|max:20',
            'lockout_minutes' => 'required|integer|min:1|max:1440',
            'session_idle_minutes' => 'required|integer|min:15|max:10080',
            'min_password_length' => 'required|integer|min:6|max:32',
            'require_uppercase_number' => 'required|boolean',
            'admin_ip_allowlist_enabled' => 'required|boolean',
            'alert_admin_new_ip' => 'required|boolean',
        ]);

        // Safety check: if enabling allowlist, ensure caller's own IP is automatically trusted if allowlist was empty
        if ($validated['admin_ip_allowlist_enabled']) {
            $currentIp = $request->ip();
            $hasAllow = SecurityBlockedIp::currentlyEffective()->where('type', 'allow')->exists();
            if (!$hasAllow && $currentIp) {
                SecurityBlockedIp::updateOrCreate(
                    ['ip_address' => $currentIp],
                    [
                        'type' => 'allow',
                        'reason' => 'Auto-trusted current Admin session IP when Allowlist was enabled',
                        'created_by' => $request->user()?->id,
                        'is_active' => true,
                    ]
                );
            }
        }

        Setting::set('security_max_login_attempts', (string) $validated['max_login_attempts'], 'security');
        Setting::set('security_lockout_minutes', (string) $validated['lockout_minutes'], 'security');
        Setting::set('security_session_idle_minutes', (string) $validated['session_idle_minutes'], 'security');
        Setting::set('security_min_password_length', (string) $validated['min_password_length'], 'security');
        Setting::set('security_require_uppercase_number', $validated['require_uppercase_number'] ? '1' : '0', 'security');
        Setting::set('security_admin_ip_allowlist_enabled', $validated['admin_ip_allowlist_enabled'] ? '1' : '0', 'security');
        Setting::set('security_alert_admin_new_ip', $validated['alert_admin_new_ip'] ? '1' : '0', 'security');

        SecurityService::logAudit(
            'security.policies_updated',
            'security',
            'Updated authentication, session timeout & firewall policies',
            $request->user(),
            ['severity' => 'warning', 'metadata' => $validated, 'request' => $request]
        );

        return response()->json([
            'success' => true,
            'message' => 'Security policies updated successfully.',
            'policies' => SecurityService::getPolicies(),
        ]);
    }
}
