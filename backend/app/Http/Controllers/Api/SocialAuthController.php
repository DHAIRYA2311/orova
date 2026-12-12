<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;

class SocialAuthController extends Controller
{
    /**
     * Redirect to the OAuth provider (e.g. google).
     */
    public function redirect(string $provider)
    {
        if ($provider !== 'google') {
            return response()->json(['message' => 'Provider not supported'], 400);
        }

        return Socialite::driver($provider)->stateless()->redirect();
    }

    /**
     * Handle the OAuth provider callback.
     */
    public function callback(string $provider)
    {
        if ($provider !== 'google') {
            return redirect(env('FRONTEND_URL', 'http://localhost:5173') . '/login?error=invalid_provider');
        }

        try {
            $socialUser = Socialite::driver($provider)->stateless()->user();
        } catch (\Exception $e) {
            return redirect(env('FRONTEND_URL', 'http://localhost:5173') . '/login?error=auth_failed');
        }

        $user = User::where('google_id', $socialUser->getId())
            ->orWhere('email', $socialUser->getEmail())
            ->first();

        if ($user) {
            $user->update([
                'google_id' => $socialUser->getId(),
                'auth_provider' => $provider,
                'avatar' => $socialUser->getAvatar(),
            ]);
        } else {
            $user = User::create([
                'name' => $socialUser->getName() ?? 'OROVA Customer',
                'email' => $socialUser->getEmail(),
                'customer_code' => \App\Services\DocumentNumberService::generateCustomerCode(),
                'google_id' => $socialUser->getId(),
                'auth_provider' => $provider,
                'avatar' => $socialUser->getAvatar(),
                'role' => User::ROLE_CUSTOMER,
                'status' => 'active',
                'password' => bcrypt(Str::random(24)),
            ]);

            \App\Services\CustomerNotificationService::sendWelcomeEmail($user);
        }

        Auth::login($user);
        $token = $user->createToken('auth_token')->plainTextToken;

        // Redirect back to frontend with token
        return redirect(env('FRONTEND_URL', 'http://localhost:5173') . '/login?token=' . urlencode($token));
    }
}
