<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

class SystemSetupController extends Controller
{
    /**
     * Run `php artisan db:seed --force` once via browser using a secret setup key.
     * URL: GET /api/setup/seed?key=YOUR_SEED_SECRET_KEY
     */
    public function seed(Request $request): JsonResponse
    {
        $configuredKey = (string) config('app.seed_secret_key', '');
        if ($configuredKey === '') {
            return response()->json([
                'status' => 'error',
                'message' => 'SEED_SECRET_KEY is not configured. Add SEED_SECRET_KEY to your environment variables first.',
            ], 403);
        }

        $providedKey = (string) ($request->query('key') ?: $request->header('X-Seed-Key', ''));
        if ($providedKey === '' || !hash_equals($configuredKey, $providedKey)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Unauthorized: invalid or missing setup key.',
            ], 403);
        }

        // Prevent duplicate seeding on an already initialized database
        if (User::where('email', 'admin@example.com')->exists() || Category::exists() || Product::exists()) {
            return response()->json([
                'status' => 'already_seeded',
                'message' => 'Database is already seeded. Skipping duplicate seeding.',
                'counts' => [
                    'users' => User::count(),
                    'categories' => Category::count(),
                    'products' => Product::count(),
                ],
            ]);
        }

        try {
            $exitCode = Artisan::call('db:seed', ['--force' => true]);
            $output = trim(Artisan::output());
            Cache::flush();

            return response()->json([
                'status' => $exitCode === 0 ? 'success' : 'error',
                'exit_code' => $exitCode,
                'message' => $exitCode === 0
                    ? 'Database seeded successfully (`php artisan db:seed --force`). You can remove SEED_SECRET_KEY later if no longer needed.'
                    : 'Seeding completed with a non-zero exit code.',
                'output' => $output,
                'counts' => [
                    'users' => User::count(),
                    'categories' => Category::count(),
                    'products' => Product::count(),
                ],
            ], $exitCode === 0 ? 200 : 500);
        } catch (Throwable $e) {
            Log::error('Browser db:seed execution failed', ['error' => $e->getMessage()]);

            return response()->json([
                'status' => 'error',
                'message' => 'Database seeding failed: ' . $e->getMessage(),
            ], 500);
        }
    }
}
