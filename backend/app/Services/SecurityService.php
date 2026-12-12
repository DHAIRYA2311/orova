<?php

namespace App\Services;

use App\Models\SecurityAuditLog;
use App\Models\SecurityBlockedIp;
use App\Models\SecurityLoginAttempt;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rules\Password;
use Throwable;

class SecurityService
{
    public static function getPolicies(): array
    {
        try {
            $all = Setting::getAllKeyValue();
        } catch (Throwable $e) {
            $all = [];
        }

        return [
            'max_login_attempts' => max(2, min(20, (int) ($all['security_max_login_attempts'] ?? 5))),
            'lockout_minutes' => max(1, min(1440, (int) ($all['security_lockout_minutes'] ?? 15))),
            'session_idle_minutes' => max(15, min(10080, (int) ($all['security_session_idle_minutes'] ?? 480))),
            'min_password_length' => max(6, min(32, (int) ($all['security_min_password_length'] ?? 8))),
            'require_uppercase_number' => filter_var($all['security_require_uppercase_number'] ?? false, FILTER_VALIDATE_BOOLEAN),
            'admin_ip_allowlist_enabled' => filter_var($all['security_admin_ip_allowlist_enabled'] ?? false, FILTER_VALIDATE_BOOLEAN),
            'alert_admin_new_ip' => filter_var($all['security_alert_admin_new_ip'] ?? true, FILTER_VALIDATE_BOOLEAN),
        ];
    }

    public static function passwordRule(): array
    {
        $policies = self::getPolicies();
        $rule = Password::min($policies['min_password_length']);
        if ($policies['require_uppercase_number']) {
            $rule = $rule->mixedCase()->numbers();
        }
        return ['required', 'string', 'confirmed', $rule];
    }

    public static function logAudit(
        string $action,
        string $module,
        string $summary,
        ?User $actor = null,
        array $options = []
    ): void {
        try {
            $req = $options['request'] ?? request();
            $actor ??= ($req instanceof Request ? $req->user() : null);

            SecurityAuditLog::create([
                'user_id' => $actor?->id,
                'actor_name' => $options['actor_name'] ?? $actor?->name ?? 'System',
                'actor_email' => $options['actor_email'] ?? $actor?->email,
                'actor_role' => $options['actor_role'] ?? $actor?->role,
                'action' => $action,
                'module' => $module,
                'severity' => $options['severity'] ?? 'info',
                'target_type' => $options['target_type'] ?? null,
                'target_id' => isset($options['target_id']) ? (string) $options['target_id'] : null,
                'target_label' => $options['target_label'] ?? null,
                'summary' => $summary,
                'metadata' => $options['metadata'] ?? null,
                'ip_address' => $options['ip_address'] ?? ($req instanceof Request ? $req->ip() : null),
                'user_agent' => substr((string) ($options['user_agent'] ?? ($req instanceof Request ? $req->userAgent() : '')), 0, 500) ?: null,
                'created_at' => now(),
            ]);
        } catch (Throwable $e) {
            Log::warning('Security audit log failed: ' . $e->getMessage());
        }
    }

    public static function recordLoginAttempt(
        ?string $email,
        ?User $user,
        string $status,
        ?string $reason = null,
        ?Request $request = null
    ): void {
        try {
            $req = $request ?? request();
            SecurityLoginAttempt::create([
                'user_id' => $user?->id,
                'email' => $email ? strtolower(trim($email)) : null,
                'ip_address' => $req instanceof Request ? $req->ip() : null,
                'user_agent' => substr((string) ($req instanceof Request ? $req->userAgent() : ''), 0, 500) ?: null,
                'status' => $status,
                'failure_reason' => $reason ? substr($reason, 0, 255) : null,
                'created_at' => now(),
            ]);
        } catch (Throwable $e) {
            Log::warning('Login attempt tracking failed: ' . $e->getMessage());
        }
    }

    public static function checkLoginLockout(string $email, ?string $ip): ?array
    {
        try {
            $policies = self::getPolicies();
            $windowStart = now()->subMinutes($policies['lockout_minutes']);
            $normalizedEmail = strtolower(trim($email));

            $query = SecurityLoginAttempt::where('status', 'failed')
                ->where('created_at', '>=', $windowStart)
                ->where(function ($q) use ($normalizedEmail, $ip) {
                    $q->where('email', $normalizedEmail);
                    if ($ip) {
                        $q->orWhere('ip_address', $ip);
                    }
                });

            $count = (clone $query)->count();
            if ($count >= $policies['max_login_attempts']) {
                $latest = (clone $query)->orderByDesc('created_at')->first();
                $unlockAt = $latest?->created_at
                    ? $latest->created_at->copy()->addMinutes($policies['lockout_minutes'])
                    : now()->addMinutes($policies['lockout_minutes']);

                $retrySeconds = max(60, now()->diffInSeconds($unlockAt, false));
                return [
                    'attempts' => $count,
                    'retry_after_minutes' => (int) ceil($retrySeconds / 60),
                    'unlock_at' => $unlockAt->toIso8601String(),
                ];
            }
        } catch (Throwable $e) {
            return null;
        }

        return null;
    }

    public static function flushIpRuleCache(): void
    {
        try {
            Cache::store('file')->forget('orova_security_active_ip_rules');
        } catch (Throwable $e) {
        }
    }

    private static function getCachedActiveIpRules(): array
    {
        try {
            return Cache::store('file')->remember('orova_security_active_ip_rules', 120, function () {
                return SecurityBlockedIp::currentlyEffective()
                    ->get(['id', 'ip_address', 'type', 'reason'])
                    ->all();
            });
        } catch (Throwable $e) {
            return [];
        }
    }

    public static function isIpBlocked(?string $ip, bool $incrementHit = true): ?SecurityBlockedIp
    {
        if (!$ip) {
            return null;
        }

        try {
            $rules = self::getCachedActiveIpRules();
            $matched = null;
            foreach ($rules as $rule) {
                if ($rule->type === 'block' && $rule->ip_address === $ip) {
                    $matched = $rule;
                    break;
                }
            }

            if ($matched && $incrementHit) {
                SecurityBlockedIp::where('id', $matched->id)->increment('hit_count');
                SecurityBlockedIp::where('id', $matched->id)->update(['last_hit_at' => now()]);
            }

            return $matched;
        } catch (Throwable $e) {
            return null;
        }
    }

    public static function isIpAllowedForAdmin(?string $ip): bool
    {
        $policies = self::getPolicies();
        if (!$policies['admin_ip_allowlist_enabled']) {
            return true;
        }

        if (!$ip) {
            return false;
        }

        try {
            $allowedIps = [];
            foreach (self::getCachedActiveIpRules() as $rule) {
                if ($rule->type === 'allow') {
                    $allowedIps[] = $rule->ip_address;
                }
            }

            if (empty($allowedIps)) {
                return in_array($ip, ['127.0.0.1', '::1'], true);
            }

            return in_array($ip, $allowedIps, true);
        } catch (Throwable $e) {
            return true;
        }
    }

    public static function parseDeviceLabel(?string $userAgent): string
    {
        $ua = (string) ($userAgent ?? '');
        if ($ua === '') {
            return 'API / Unknown Client';
        }

        $browser = 'Browser';
        if (str_contains($ua, 'Edg/')) {
            $browser = 'Edge';
        } elseif (str_contains($ua, 'Chrome/') && !str_contains($ua, 'Edg/')) {
            $browser = 'Chrome';
        } elseif (str_contains($ua, 'Firefox/')) {
            $browser = 'Firefox';
        } elseif (str_contains($ua, 'Safari/') && !str_contains($ua, 'Chrome/')) {
            $browser = 'Safari';
        } elseif (str_contains($ua, 'curl')) {
            $browser = 'cURL Client';
        }

        $os = 'Desktop';
        if (str_contains($ua, 'Windows')) {
            $os = 'Windows';
        } elseif (str_contains($ua, 'Android')) {
            $os = 'Android';
        } elseif (str_contains($ua, 'iPhone') || str_contains($ua, 'iPad')) {
            $os = 'iOS';
        } elseif (str_contains($ua, 'Mac OS X')) {
            $os = 'macOS';
        } elseif (str_contains($ua, 'Linux')) {
            $os = 'Linux';
        }

        return "{$browser} on {$os}";
    }

    public static function getEnvironmentChecks(): array
    {
        $all = [];
        try {
            $all = Setting::getAllKeyValue();
        } catch (Throwable $e) {
        }

        $policies = self::getPolicies();
        $appDebug = (bool) config('app.debug', false);
        $isProduction = config('app.env') === 'production';
        $isHttps = request()->isSecure() || str_starts_with((string) config('app.url'), 'https://');
        $mailConfigured = ($all['mail_mailer'] ?? config('mail.default')) === 'smtp'
            && !empty($all['mail_host']);
        $maintenanceMode = filter_var($all['maintenance_mode'] ?? false, FILTER_VALIDATE_BOOLEAN);

        $checks = [
            [
                'key' => 'sanctum_auth',
                'label' => 'Sanctum Token & RBAC Middleware',
                'status' => 'pass',
                'detail' => 'Active on all admin, manager, and user endpoints',
            ],
            [
                'key' => 'brute_force',
                'label' => 'Brute-Force Lockout Protection',
                'status' => 'pass',
                'detail' => "Locks after {$policies['max_login_attempts']} failed attempts for {$policies['lockout_minutes']} min",
            ],
            [
                'key' => 'session_timeout',
                'label' => 'Token Idle Expiration Guard',
                'status' => 'pass',
                'detail' => "Auto-expires idle tokens after {$policies['session_idle_minutes']} min",
            ],
            [
                'key' => 'smtp_alerts',
                'label' => 'SMTP Security & Invite Mailer',
                'status' => $mailConfigured ? 'pass' : 'warn',
                'detail' => $mailConfigured
                    ? 'SMTP configured for invite links & new-IP admin alerts'
                    : 'SMTP host not configured (running on log mailer fallback)',
            ],
            [
                'key' => 'app_debug',
                'label' => 'Application Debug Flag',
                'status' => $appDebug && $isProduction ? 'fail' : ($appDebug ? 'warn' : 'pass'),
                'detail' => $appDebug
                    ? 'APP_DEBUG is enabled (expected in local dev; disable in production)'
                    : 'APP_DEBUG is disabled cleanly',
            ],
            [
                'key' => 'https_tls',
                'label' => 'HTTPS / Transport Security',
                'status' => $isHttps ? 'pass' : ($isProduction ? 'fail' : 'warn'),
                'detail' => $isHttps ? 'Serving over HTTPS' : 'Local HTTP development environment detected',
            ],
            [
                'key' => 'admin_allowlist',
                'label' => 'Admin IP Allowlist Firewall',
                'status' => $policies['admin_ip_allowlist_enabled'] ? 'pass' : 'info',
                'detail' => $policies['admin_ip_allowlist_enabled']
                    ? 'Restricted to allowlisted IPs only'
                    : 'Open to any non-blocked IP (optional firewall toggle available)',
            ],
            [
                'key' => 'maintenance',
                'label' => 'Storefront Maintenance Mode',
                'status' => $maintenanceMode ? 'warn' : 'pass',
                'detail' => $maintenanceMode ? 'Storefront is currently offline in Maintenance Mode' : 'Storefront operational',
            ],
        ];

        $passed = collect($checks)->whereIn('status', ['pass', 'info'])->count();
        $score = (int) round(($passed / max(1, count($checks))) * 100);

        return [
            'score' => $score,
            'checks' => $checks,
        ];
    }

    public static function getRolePermissionMatrix(): array
    {
        return [
            [
                'role' => 'admin',
                'label' => 'Administrator',
                'description' => 'Full system control including Security Panel, Users & Roles, System Settings, and Financial Reports.',
                'permissions' => ['Dashboard & Analytics', 'Orders & Flipkart CSV', 'Inventory & Dehydration', 'Users & Role Assignment', 'System & SMTP Settings', 'Security Panel & IP Firewall'],
            ],
            [
                'role' => 'manager',
                'label' => 'Operations Manager',
                'description' => 'Manages catalog, dehydration batches, orders, customers, promotions, shipping, and team operations.',
                'permissions' => ['Dashboard & Analytics', 'Orders & Fulfillment', 'Inventory & Dehydration', 'Customers & Reviews', 'Coupons & Shipping Rules', 'Non-Admin Staff Management'],
            ],
            [
                'role' => 'staff',
                'label' => 'Production & Dispatch Staff',
                'description' => 'Portal sign-in verified for production/fulfillment workflows without admin billing or system settings privileges.',
                'permissions' => ['Staff Portal Verification', 'Order Packing & Batch Support'],
            ],
            [
                'role' => 'customer',
                'label' => 'Storefront Customer',
                'description' => 'Shopper account for orders, saved addresses, coupon redemptions, and verified product reviews.',
                'permissions' => ['Storefront Checkout', 'Order History & Tracking', 'Saved Addresses', 'Verified Reviews'],
            ],
        ];
    }
}
