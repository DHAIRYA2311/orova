<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CheckRole
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next, ...$roles): Response
    {
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'message' => 'Unauthenticated.'
            ], 401);
        }

        if (!empty($roles)) {
            $hasAccess = method_exists($user, 'hasRole')
                ? $user->hasRole($roles)
                : in_array($user->role, (array) $roles, true);

            if (!$hasAccess) {
                return response()->json([
                    'message' => 'Forbidden. You do not have permission to access this resource.',
                    'required_roles' => $roles,
                    'your_role' => $user->role ?? null
                ], 403);
            }
        }

        if ($user->status !== 'active') {
            return response()->json([
                'message' => 'Your account has been deactivated. Please contact an administrator.'
            ], 403);
        }

        return $next($request);
    }
}
