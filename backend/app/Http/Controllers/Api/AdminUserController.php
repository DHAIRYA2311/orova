<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\CustomerNotificationService;
use App\Services\DocumentNumberService;
use App\Services\SecurityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class AdminUserController extends Controller
{
    private function formatUser(User $u): array
    {
        return [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'phone' => $u->phone,
            'customer_code' => $u->customer_code,
            'role' => $u->role ?: User::ROLE_CUSTOMER,
            'status' => $u->status ?: 'active',
            'has_password_set' => !empty($u->password),
            'has_mobile_code' => !empty($u->mobile_access_code_hash),
            'mobile_code_hint' => $u->mobile_access_code_hint,
            'mobile_code_updated_at' => $u->mobile_access_code_updated_at?->toIso8601String(),
            'auth_provider' => $u->auth_provider ?: 'email',
            'email_verified_at' => $u->email_verified_at?->toIso8601String(),
            'created_at' => $u->created_at?->toIso8601String(),
        ];
    }

    /**
     * Issue a single-use 48-hour hashed token in password_reset_tokens and email it.
     * Never returns the plaintext token or any password to the caller.
     */
    private function issuePasswordSetupEmail(User $user, bool $isResend = false): array
    {
        $plainToken = Str::random(64);

        DB::table('password_reset_tokens')->updateOrInsert(
            ['email' => strtolower($user->email)],
            [
                'token' => Hash::make($plainToken),
                'created_at' => now(),
            ]
        );

        return CustomerNotificationService::sendUserInvitePasswordSetupEmail($user, $plainToken, $isResend);
    }

    /**
     * List all system users with role/status filters and summary counts.
     */
    public function index(Request $request): JsonResponse
    {
        $role = $request->query('role', 'all');
        $status = $request->query('status', 'all');
        $search = trim((string) $request->query('search', ''));
        $perPage = min(100, max(10, (int) $request->query('per_page', 30)));

        $query = User::query();

        if ($role !== '' && $role !== 'all') {
            $query->where('role', $role);
        }

        if ($status !== '' && $status !== 'all') {
            $query->where('status', $status);
        }

        if ($search !== '') {
            $like = "%{$search}%";
            $query->where(function ($q) use ($like) {
                $q->where('name', 'like', $like)
                    ->orWhere('email', 'like', $like)
                    ->orWhere('phone', 'like', $like)
                    ->orWhere('customer_code', 'like', $like);
            });
        }

        $paginated = $query->orderByDesc('id')->paginate($perPage);
        $paginated->getCollection()->transform(fn (User $u) => $this->formatUser($u));

        $summary = [
            'total_users' => User::count(),
            'active_users' => User::where('status', 'active')->count(),
            'inactive_users' => User::where('status', '!=', 'active')->count(),
            'pending_password' => User::whereNull('password')->orWhere('password', '')->count(),
            'by_role' => [
                'admin' => User::where('role', User::ROLE_ADMIN)->count(),
                'manager' => User::where('role', User::ROLE_MANAGER)->count(),
                'staff' => User::where('role', User::ROLE_STAFF)->count(),
                'customer' => User::where('role', User::ROLE_CUSTOMER)->count(),
            ],
        ];

        return response()->json([
            'success' => true,
            'summary' => $summary,
            'users' => $paginated,
        ]);
    }

    /**
     * Invite / create a new user by email and automatically email a Set Password link.
     * No password is supplied or visible in Admin.
     */
    public function store(Request $request): JsonResponse
    {
        $actor = $request->user();

        $validated = $request->validate([
            'name' => 'required|string|max:150',
            'email' => 'required|email|max:180|unique:users,email',
            'phone' => 'nullable|string|max:25',
            'role' => 'required|string|in:admin,manager,staff,customer',
            'status' => 'nullable|string|in:active,inactive',
        ]);

        if ($validated['role'] === User::ROLE_ADMIN && $actor && !$actor->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Only an Admin can create another Admin account.',
            ], 403);
        }

        $email = strtolower(trim($validated['email']));
        $status = $validated['status'] ?? 'active';

        $user = User::create([
            'name' => trim($validated['name']),
            'email' => $email,
            'phone' => !empty($validated['phone']) ? trim($validated['phone']) : null,
            'customer_code' => $validated['role'] === User::ROLE_CUSTOMER
                ? DocumentNumberService::generateCustomerCode()
                : null,
            'password' => null, // User chooses their own password via email setup link
            'role' => $validated['role'],
            'status' => $status,
        ]);

        $mailResult = $this->issuePasswordSetupEmail($user, false);

        SecurityService::logAudit(
            'user.invited',
            'users',
            "Created user {$user->name} ({$user->email}) with role {$user->role}",
            $actor,
            ['severity' => $user->role === User::ROLE_ADMIN ? 'warning' : 'info', 'target_type' => 'user', 'target_id' => $user->id, 'target_label' => $user->email, 'request' => $request]
        );

        $msg = $mailResult['sent']
            ? ($mailResult['mode'] === 'log'
                ? "User {$user->name} added. Set-password email written to laravel.log (SMTP in Log Driver mode)."
                : "User {$user->name} added and Set-Password email sent to {$user->email}.")
            : "User {$user->name} created, but sending the email failed ({$mailResult['error']}). Check Settings → Email.";

        return response()->json([
            'success' => true,
            'email_sent' => (bool) ($mailResult['sent'] ?? false),
            'mail_mode' => $mailResult['mode'] ?? null,
            'message' => $msg,
            'user' => $this->formatUser($user),
        ], 201);
    }

    /**
     * Update user profile info, assigned role, or active/inactive status.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $actor = $request->user();
        $user = User::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:150',
            'email' => "sometimes|required|email|max:180|unique:users,email,{$id}",
            'phone' => 'nullable|string|max:25',
            'role' => 'sometimes|required|string|in:admin,manager,staff,customer',
            'status' => 'sometimes|required|string|in:active,inactive',
        ]);

        if ($actor && (int) $actor->id === (int) $user->id) {
            if (isset($validated['status']) && $validated['status'] !== 'active') {
                return response()->json([
                    'success' => false,
                    'message' => 'You cannot deactivate your own active account.',
                ], 422);
            }
            if (isset($validated['role']) && $validated['role'] !== $user->role) {
                return response()->json([
                    'success' => false,
                    'message' => 'You cannot change your own role while signed in.',
                ], 422);
            }
        }

        if ($actor && !$actor->isAdmin()) {
            if ($user->isAdmin() || (($validated['role'] ?? null) === User::ROLE_ADMIN)) {
                return response()->json([
                    'success' => false,
                    'message' => 'Only Admin users can modify Admin privileges.',
                ], 403);
            }
        }

        if (isset($validated['email'])) {
            $validated['email'] = strtolower(trim($validated['email']));
        }
        if (($validated['role'] ?? null) === User::ROLE_CUSTOMER && empty($user->customer_code)) {
            $validated['customer_code'] = DocumentNumberService::generateCustomerCode($user->created_at);
        }

        $user->update($validated);

        if ($user->status !== 'active') {
            $user->tokens()->delete();
        }

        SecurityService::logAudit(
            'user.updated',
            'users',
            "Updated account {$user->name} ({$user->email}) — role: {$user->role}, status: {$user->status}",
            $actor,
            ['severity' => $user->role === User::ROLE_ADMIN ? 'warning' : 'info', 'target_type' => 'user', 'target_id' => $user->id, 'target_label' => $user->email, 'request' => $request]
        );

        return response()->json([
            'success' => true,
            'message' => "User {$user->name} updated successfully.",
            'user' => $this->formatUser($user->fresh()),
        ]);
    }

    /**
     * Toggle active <-> inactive status and revoke API tokens when inactivated.
     */
    public function toggleStatus(Request $request, $id): JsonResponse
    {
        $actor = $request->user();
        $user = User::findOrFail($id);

        if ($actor && (int) $actor->id === (int) $user->id) {
            return response()->json([
                'success' => false,
                'message' => 'You cannot deactivate your own logged-in account.',
            ], 422);
        }

        if ($actor && !$actor->isAdmin() && $user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Only Admin users can change an Admin account status.',
            ], 403);
        }

        $user->status = $user->status === 'active' ? 'inactive' : 'active';
        $user->save();

        if ($user->status !== 'active') {
            $user->tokens()->delete();
        }

        SecurityService::logAudit(
            'user.status_toggled',
            'users',
            "Changed {$user->name} ({$user->email}) status to {$user->status}",
            $actor,
            ['severity' => $user->status === 'inactive' ? 'warning' : 'info', 'target_type' => 'user', 'target_id' => $user->id, 'target_label' => $user->email, 'request' => $request]
        );

        return response()->json([
            'success' => true,
            'status' => $user->status,
            'message' => "{$user->name} is now " . ($user->status === 'active' ? 'Active' : 'Inactive') . '.',
            'user' => $this->formatUser($user),
        ]);
    }

    /**
     * Send a fresh password setup link to the user's email without exposing it.
     */
    public function resendSetupEmail($id): JsonResponse
    {
        $user = User::findOrFail($id);
        $mailResult = $this->issuePasswordSetupEmail($user, true);

        if (!($mailResult['sent'] ?? false)) {
            return response()->json([
                'success' => false,
                'message' => 'Failed to send setup email: ' . ($mailResult['error'] ?? 'Unknown mail error'),
            ], 422);
        }

        $msg = ($mailResult['mode'] ?? '') === 'log'
            ? "Fresh password setup email written to laravel.log for {$user->email} (Log Driver mode)."
            : "Fresh password setup email sent to {$user->email}.";

        SecurityService::logAudit(
            'user.invite_resent',
            'users',
            "Resent set-password link to {$user->name} ({$user->email})",
            request()->user(),
            ['severity' => 'info', 'target_type' => 'user', 'target_id' => $user->id, 'target_label' => $user->email]
        );

        return response()->json([
            'success' => true,
            'message' => $msg,
        ]);
    }

    /**
     * Generate or assign a unique personal Mobile Access Code for an Admin or Manager.
     */
    public function setMobileAccessCode(Request $request, $id): JsonResponse
    {
        $actor = $request->user();
        $user = User::findOrFail($id);

        if (!in_array($user->role, [User::ROLE_ADMIN, User::ROLE_MANAGER], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Mobile access codes are restricted to Admin and Manager accounts only.',
            ], 422);
        }

        if ($actor && !$actor->isAdmin() && $user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Only Admin users can manage an Admin mobile access code.',
            ], 403);
        }

        $validated = $request->validate([
            'generate' => 'nullable|boolean',
            'code' => 'nullable|string|min:6|max:32',
        ]);

        $otherAdmins = User::whereIn('role', [User::ROLE_ADMIN, User::ROLE_MANAGER])
            ->where('id', '!=', $user->id)
            ->whereNotNull('mobile_access_code_hash')
            ->get();

        if (!empty($validated['code'])) {
            $plainCode = trim((string) $validated['code']);
            if (strlen($plainCode) < 6) {
                return response()->json([
                    'success' => false,
                    'message' => 'Access code must be at least 6 characters.',
                ], 422);
            }
            foreach ($otherAdmins as $other) {
                if (Hash::check($plainCode, $other->mobile_access_code_hash)) {
                    return response()->json([
                        'success' => false,
                        'message' => 'This access code is already assigned to another Admin/Manager. Please choose a different code.',
                    ], 422);
                }
            }
        } else {
            $plainCode = '';
            for ($attempt = 0; $attempt < 20; $attempt++) {
                $candidate = (string) random_int(100000, 999999);
                $collision = false;
                foreach ($otherAdmins as $other) {
                    if (Hash::check($candidate, $other->mobile_access_code_hash)) {
                        $collision = true;
                        break;
                    }
                }
                if (!$collision) {
                    $plainCode = $candidate;
                    break;
                }
            }
        }

        $hint = str_repeat('•', max(2, strlen($plainCode) - 2)) . substr($plainCode, -2);

        $user->update([
            'mobile_access_code_hash' => Hash::make($plainCode),
            'mobile_access_code_hint' => $hint,
            'mobile_access_code_updated_at' => now(),
        ]);

        SecurityService::logAudit(
            'user.mobile_code_set',
            'users',
            "Updated mobile access code for {$user->name} ({$user->email})",
            $actor,
            ['severity' => 'warning', 'target_type' => 'user', 'target_id' => $user->id, 'target_label' => $user->email, 'request' => $request]
        );

        return response()->json([
            'success' => true,
            'access_code' => $plainCode,
            'message' => "Personal mobile access code updated for {$user->name}. Copy it now — it won't be shown again.",
            'user' => $this->formatUser($user->fresh()),
        ]);
    }

    /**
     * Revoke a user's Mobile Access Code and invalidate active Expo app tokens.
     */
    public function revokeMobileAccessCode(Request $request, $id): JsonResponse
    {
        $actor = $request->user();
        $user = User::findOrFail($id);

        if ($actor && !$actor->isAdmin() && $user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Only Admin users can revoke an Admin mobile access code.',
            ], 403);
        }

        $user->update([
            'mobile_access_code_hash' => null,
            'mobile_access_code_hint' => null,
            'mobile_access_code_updated_at' => null,
        ]);

        $user->tokens()->where('name', 'like', 'Expo App%')->delete();

        SecurityService::logAudit(
            'user.mobile_code_revoked',
            'users',
            "Revoked mobile access code for {$user->name} ({$user->email})",
            $actor,
            ['severity' => 'warning', 'target_type' => 'user', 'target_id' => $user->id, 'target_label' => $user->email, 'request' => $request]
        );

        return response()->json([
            'success' => true,
            'message' => "Mobile access code revoked for {$user->name}.",
            'user' => $this->formatUser($user->fresh()),
        ]);
    }

    /**
     * Delete user (non-self).
     */
    public function destroy(Request $request, $id): JsonResponse
    {
        $actor = $request->user();
        $user = User::findOrFail($id);

        if ($actor && (int) $actor->id === (int) $user->id) {
            return response()->json([
                'success' => false,
                'message' => 'You cannot delete your own logged-in account.',
            ], 422);
        }

        if ($actor && !$actor->isAdmin() && $user->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Only Admin users can delete an Admin account.',
            ], 403);
        }

        DB::table('password_reset_tokens')->where('email', strtolower($user->email))->delete();
        $user->tokens()->delete();
        $deletedEmail = $user->email;
        $deletedName = $user->name;
        $user->delete();

        SecurityService::logAudit(
            'user.deleted',
            'users',
            "Deleted user account {$deletedName} ({$deletedEmail})",
            $actor,
            ['severity' => 'critical', 'target_type' => 'user', 'target_id' => $id, 'target_label' => $deletedEmail, 'request' => $request]
        );

        return response()->json([
            'success' => true,
            'message' => 'User account removed.',
        ]);
    }
}
