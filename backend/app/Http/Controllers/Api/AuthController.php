<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SecurityLoginAttempt;
use App\Models\User;
use App\Services\CustomerNotificationService;
use App\Services\SecurityService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    /**
     * Authenticate user and issue Sanctum token/session.
     */
    public function login(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'password' => 'required|string',
        ]);

        $email = strtolower(trim((string) $request->email));
        $ip = $request->ip();

        $lockout = SecurityService::checkLoginLockout($email, $ip);
        if ($lockout) {
            SecurityService::recordLoginAttempt($email, null, 'locked', 'Too many failed login attempts', $request);
            SecurityService::logAudit(
                'login.locked',
                'auth',
                "Blocked login attempt for {$email} due to brute-force lockout ({$lockout['attempts']} failures)",
                null,
                ['severity' => 'warning', 'actor_email' => $email, 'request' => $request]
            );
            return response()->json([
                'message' => "Too many failed login attempts. Try again in {$lockout['retry_after_minutes']} minute(s).",
            ], 429);
        }

        $existingUser = User::where('email', $email)->first();
        if ($existingUser && empty($existingUser->password)) {
            SecurityService::recordLoginAttempt($email, $existingUser, 'failed', 'Password not yet configured via invite link', $request);
            return response()->json([
                'message' => 'Your password has not been set yet. Please open the Set Password link sent to your email.',
            ], 422);
        }

        if (!Auth::attempt(['email' => $email, 'password' => $request->password], $request->boolean('remember'))) {
            SecurityService::recordLoginAttempt($email, $existingUser, 'failed', 'Invalid credentials', $request);
            SecurityService::logAudit(
                'login.failed',
                'auth',
                "Failed login attempt for {$email}",
                $existingUser,
                ['severity' => 'warning', 'actor_email' => $email, 'request' => $request]
            );
            throw ValidationException::withMessages([
                'email' => ['Invalid email or password.'],
            ]);
        }

        $user = Auth::user();

        if ($user->status !== 'active') {
            Auth::logout();
            SecurityService::recordLoginAttempt($email, $user, 'failed', 'Account deactivated', $request);
            SecurityService::logAudit(
                'login.deactivated',
                'auth',
                "Deactivated account {$email} attempted to sign in",
                $user,
                ['severity' => 'warning', 'request' => $request]
            );
            return response()->json([
                'message' => 'Your account is currently deactivated.'
            ], 403);
        }

        // Check if this is an unseen IP for an admin before recording success
        $policies = SecurityService::getPolicies();
        $isNewAdminIp = false;
        if ($user->isAdmin() && $policies['alert_admin_new_ip'] && $ip) {
            $seenBefore = SecurityLoginAttempt::where('user_id', $user->id)
                ->where('status', 'success')
                ->where('ip_address', $ip)
                ->exists();
            $hasAnyPreviousSuccess = SecurityLoginAttempt::where('user_id', $user->id)
                ->where('status', 'success')
                ->exists();
            $isNewAdminIp = $hasAnyPreviousSuccess && !$seenBefore;
        }

        $deviceLabel = SecurityService::parseDeviceLabel($request->userAgent());
        $token = $user->createToken($deviceLabel)->plainTextToken;

        SecurityService::recordLoginAttempt($email, $user, 'success', null, $request);
        SecurityService::logAudit(
            'login.success',
            'auth',
            "{$user->name} ({$user->role}) signed in via {$deviceLabel}",
            $user,
            ['severity' => 'info', 'request' => $request]
        );

        if ($isNewAdminIp && $ip) {
            CustomerNotificationService::sendAdminNewIpAlert($user, $ip, $deviceLabel);
        }

        return response()->json([
            'message' => 'Login successful',
            'user' => $user,
            'token' => $token,
        ]);
    }

    /**
     * Authenticate an active Admin or Manager using only their personal Mobile Access Code.
     */
    public function codeLogin(Request $request)
    {
        $request->validate([
            'code' => 'required|string|min:4|max:32',
        ]);

        $rawCode = trim((string) $request->input('code'));
        $ip = $request->ip();
        $lockKey = 'mobile-code:' . ($ip ?: 'unknown');

        $lockout = SecurityService::checkLoginLockout($lockKey, $ip);
        if ($lockout) {
            SecurityService::recordLoginAttempt($lockKey, null, 'locked', 'Too many invalid access code attempts', $request);
            SecurityService::logAudit(
                'login.code_locked',
                'auth',
                "Blocked mobile access code attempts from IP {$ip} ({$lockout['attempts']} failures)",
                null,
                ['severity' => 'critical', 'ip_address' => $ip, 'request' => $request]
            );
            return response()->json([
                'message' => "Too many invalid code attempts. Try again in {$lockout['retry_after_minutes']} minute(s).",
            ], 429);
        }

        $candidates = User::whereIn('role', [User::ROLE_ADMIN, User::ROLE_MANAGER])
            ->where('status', 'active')
            ->whereNotNull('mobile_access_code_hash')
            ->get();

        $matchedUser = null;
        foreach ($candidates as $candidate) {
            if (!empty($candidate->mobile_access_code_hash) && Hash::check($rawCode, $candidate->mobile_access_code_hash)) {
                $matchedUser = $candidate;
                break;
            }
        }

        if (!$matchedUser) {
            SecurityService::recordLoginAttempt($lockKey, null, 'failed', 'Invalid mobile access code', $request);
            SecurityService::logAudit(
                'login.code_failed',
                'auth',
                "Invalid mobile access code entered from IP {$ip}",
                null,
                ['severity' => 'warning', 'ip_address' => $ip, 'request' => $request]
            );

            return response()->json([
                'message' => 'Invalid access code. Ask an Admin in Portal → Users & Roles to generate or check your code.',
            ], 401);
        }

        $deviceLabel = SecurityService::parseDeviceLabel($request->userAgent());
        $token = $matchedUser->createToken("Expo App ({$deviceLabel})")->plainTextToken;

        SecurityService::recordLoginAttempt($matchedUser->email, $matchedUser, 'success', 'Mobile access code login', $request);
        SecurityService::logAudit(
            'login.code_success',
            'auth',
            "{$matchedUser->name} ({$matchedUser->role}) signed into Expo app via personal access code",
            $matchedUser,
            ['severity' => 'info', 'request' => $request]
        );

        return response()->json([
            'message' => 'Access code verified',
            'user' => $matchedUser,
            'token' => $token,
        ]);
    }

    /**
     * Register a new customer account.
     */
    public function register(Request $request)
    {
        $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users',
            'password' => SecurityService::passwordRule(),
            'phone' => 'nullable|string|max:20',
        ]);

        $user = User::create([
            'name' => $request->name,
            'email' => $request->email,
            'phone' => $request->phone,
            'customer_code' => \App\Services\DocumentNumberService::generateCustomerCode(),
            'password' => Hash::make($request->password),
            'role' => User::ROLE_CUSTOMER,
            'status' => 'active',
        ]);

        Auth::login($user);
        $token = $user->createToken('auth_token')->plainTextToken;

        \App\Services\CustomerNotificationService::sendWelcomeEmail($user);

        return response()->json([
            'message' => 'Registration successful',
            'user' => $user,
            'token' => $token,
        ], 201);
    }

    /**
     * Get the authenticated user profile.
     */
    public function user(Request $request)
    {
        return response()->json([
            'user' => $request->user(),
        ]);
    }

    /**
     * Update user profile information.
     */
    public function updateProfile(Request $request)
    {
        $user = $request->user();

        $request->validate([
            'name' => 'required|string|max:255',
            'phone' => 'nullable|string|max:20',
        ]);

        $user->update($request->only('name', 'phone'));

        return response()->json([
            'message' => 'Profile updated successfully',
            'user' => $user,
        ]);
    }

    /**
     * Change user password.
     */
    public function changePassword(Request $request)
    {
        $request->validate([
            'current_password' => 'required|string',
            'password' => SecurityService::passwordRule(),
        ]);

        $user = $request->user();

        if (!Hash::check($request->current_password, $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['The provided current password does not match our records.'],
            ]);
        }

        $user->update([
            'password' => Hash::make($request->password),
        ]);

        SecurityService::logAudit(
            'password.changed',
            'auth',
            "{$user->name} changed their account password",
            $user,
            ['severity' => 'info', 'request' => $request]
        );

        return response()->json([
            'message' => 'Password changed successfully',
        ]);
    }

    /**
     * Log out user and revoke tokens.
     */
    public function logout(Request $request)
    {
        $user = $request->user();
        if ($user) {
            SecurityService::logAudit(
                'logout',
                'auth',
                "{$user->name} logged out",
                $user,
                ['severity' => 'info', 'request' => $request]
            );
            $token = $user->currentAccessToken();
            if ($token instanceof PersonalAccessToken) {
                $token->delete();
            }
        }

        try {
            Auth::guard('web')->logout();
            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }
        } catch (\Throwable $e) {
            // Stateless Bearer logout without active cookie session is already complete
        }

        return response()->json([
            'message' => 'Logged out successfully',
        ]);
    }

    /**
     * Request a secure password reset email without leaking whether the email exists.
     */
    public function forgotPassword(Request $request)
    {
        $validated = $request->validate([
            'email' => 'required|email|max:180',
        ]);

        $email = strtolower(trim($validated['email']));
        $user = User::where('email', $email)->first();

        if ($user && $user->status === 'active') {
            $plainToken = Str::random(64);

            DB::table('password_reset_tokens')->updateOrInsert(
                ['email' => $email],
                [
                    'token' => Hash::make($plainToken),
                    'created_at' => now(),
                ]
            );

            $mailResult = CustomerNotificationService::sendPasswordResetEmail($user, $plainToken, $request->ip());

            SecurityService::logAudit(
                'password.reset_requested',
                'auth',
                "Password reset link generated for {$user->email}" . (!($mailResult['sent'] ?? false) ? ' (SMTP error)' : ''),
                $user,
                ['severity' => 'info', 'target_type' => 'user', 'target_id' => $user->id, 'target_label' => $user->email, 'request' => $request]
            );

            if (!($mailResult['sent'] ?? false)) {
                return response()->json([
                    'success' => false,
                    'message' => 'Unable to send reset email right now (' . ($mailResult['error'] ?? 'mail driver error') . '). Check Settings → Email.',
                ], 500);
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'If an account matches that email, a secure password reset link has been sent (valid for 60 minutes).',
        ]);
    }

    /**
     * Validate reset token safely before displaying the reset form.
     */
    public function verifyResetToken(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'token' => 'required|string',
        ]);

        $email = strtolower(trim((string) $request->query('email', $request->input('email'))));
        $token = (string) $request->query('token', $request->input('token'));

        $user = User::where('email', $email)->first();
        $record = DB::table('password_reset_tokens')->where('email', $email)->first();

        if (!$user || !$record || !Hash::check($token, $record->token)) {
            return response()->json([
                'valid' => false,
                'message' => 'This password reset link is invalid or has already been used.',
            ], 422);
        }

        if ($record->created_at && \Carbon\Carbon::parse($record->created_at)->lt(now()->subMinutes(60))) {
            return response()->json([
                'valid' => false,
                'message' => 'This password reset link has expired (60-minute limit). Please request a new link.',
            ], 422);
        }

        return response()->json([
            'valid' => true,
            'email' => $user->email,
        ]);
    }

    /**
     * Reset password via single-use emailed token, revoke all Sanctum sessions, and log audit event.
     */
    public function resetPassword(Request $request)
    {
        $validated = $request->validate([
            'email' => 'required|email',
            'token' => 'required|string',
            'password' => SecurityService::passwordRule(),
        ]);

        $email = strtolower(trim($validated['email']));
        $user = User::where('email', $email)->first();
        $record = DB::table('password_reset_tokens')->where('email', $email)->first();

        if (!$user || !$record || !Hash::check($validated['token'], $record->token)) {
            return response()->json([
                'success' => false,
                'message' => 'This password reset link is invalid or has already been used.',
            ], 422);
        }

        if ($record->created_at && \Carbon\Carbon::parse($record->created_at)->lt(now()->subMinutes(60))) {
            return response()->json([
                'success' => false,
                'message' => 'This password reset link has expired. Please request a fresh link.',
            ], 422);
        }

        $user->password = Hash::make($validated['password']);
        if (empty($user->email_verified_at)) {
            $user->email_verified_at = now();
        }
        $user->save();

        DB::table('password_reset_tokens')->where('email', $email)->delete();
        $user->tokens()->delete();

        SecurityService::logAudit(
            'password.reset_completed',
            'auth',
            "{$user->name} ({$user->email}) reset their password and invalidated existing sessions",
            $user,
            ['severity' => 'warning', 'target_type' => 'user', 'target_id' => $user->id, 'target_label' => $user->email, 'request' => $request]
        );

        return response()->json([
            'success' => true,
            'message' => 'Your password has been reset securely. You can now sign in.',
        ]);
    }

    /**
     * Verify a password-setup invite token without exposing user secrets.
     */
    public function verifySetupToken(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'token' => 'required|string',
        ]);

        $email = strtolower(trim((string) $request->query('email', $request->input('email'))));
        $token = (string) $request->query('token', $request->input('token'));

        $user = User::where('email', $email)->first();
        $record = DB::table('password_reset_tokens')->where('email', $email)->first();

        if (!$user || !$record || !Hash::check($token, $record->token)) {
            return response()->json([
                'valid' => false,
                'message' => 'This password setup link is invalid or has already been used.',
            ], 422);
        }

        if ($record->created_at && \Carbon\Carbon::parse($record->created_at)->lt(now()->subHours(48))) {
            return response()->json([
                'valid' => false,
                'message' => 'This password setup link has expired. Ask your admin to resend an invite.',
            ], 422);
        }

        return response()->json([
            'valid' => true,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role,
        ]);
    }

    /**
     * Complete invited user's personal password setup via emailed token.
     */
    public function setPassword(Request $request)
    {
        $validated = $request->validate([
            'email' => 'required|email',
            'token' => 'required|string',
            'password' => SecurityService::passwordRule(),
        ]);

        $email = strtolower(trim($validated['email']));
        $user = User::where('email', $email)->first();
        $record = DB::table('password_reset_tokens')->where('email', $email)->first();

        if (!$user || !$record || !Hash::check($validated['token'], $record->token)) {
            return response()->json([
                'success' => false,
                'message' => 'This password setup link is invalid or has already been used.',
            ], 422);
        }

        if ($record->created_at && \Carbon\Carbon::parse($record->created_at)->lt(now()->subHours(48))) {
            return response()->json([
                'success' => false,
                'message' => 'This password setup link has expired. Please ask an administrator to resend it.',
            ], 422);
        }

        $user->password = Hash::make($validated['password']);
        if (empty($user->email_verified_at)) {
            $user->email_verified_at = now();
        }
        $user->save();

        DB::table('password_reset_tokens')->where('email', $email)->delete();
        $user->tokens()->delete();

        SecurityService::logAudit(
            'password.setup_completed',
            'auth',
            "{$user->name} ({$user->email}) completed invited password setup",
            $user,
            ['severity' => 'info', 'target_type' => 'user', 'target_id' => $user->id, 'target_label' => $user->email, 'request' => $request]
        );

        return response()->json([
            'success' => true,
            'message' => 'Your password has been set successfully! You can now log in.',
        ]);
    }
}
