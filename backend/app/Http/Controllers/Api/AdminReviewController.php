<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\Review;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminReviewController extends Controller
{
    /**
     * Display a listing of all customer reviews with metrics & filters.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Review::with([
            'product:id,name,slug,primary_image,product_code',
            'user:id,name,email',
            'order:id,order_number,status,total_amount',
        ]);

        // Status Filter
        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        // Rating Filter
        if ($request->filled('rating') && $request->rating !== 'all') {
            $query->where('rating', (int) $request->rating);
        }

        // Product Filter
        if ($request->filled('product_id') && $request->product_id !== 'all') {
            $query->where('product_id', $request->product_id);
        }

        // Featured Filter
        if ($request->has('is_featured') && $request->is_featured !== 'all') {
            $isFeatured = filter_var($request->is_featured, FILTER_VALIDATE_BOOLEAN);
            $query->where('is_featured', $isFeatured);
        }

        // Verified Purchase Filter
        if ($request->has('is_verified') && $request->is_verified !== 'all') {
            $isVerified = filter_var($request->is_verified, FILTER_VALIDATE_BOOLEAN);
            $query->where('is_verified_purchase', $isVerified);
        }

        // Search Query
        if ($request->filled('search')) {
            $s = trim($request->search);
            $query->where(function ($q) use ($s) {
                $q->where('customer_name', 'like', "%{$s}%")
                  ->orWhere('customer_email', 'like', "%{$s}%")
                  ->orWhere('headline', 'like', "%{$s}%")
                  ->orWhere('comment', 'like', "%{$s}%")
                  ->orWhereHas('product', function ($pq) use ($s) {
                      $pq->where('name', 'like', "%{$s}%")
                         ->orWhere('product_code', 'like', "%{$s}%");
                  });
            });
        }

        // Sort
        $sortBy = $request->get('sort_by', 'created_at');
        $sortOrder = $request->get('sort_order', 'desc');
        $query->orderBy($sortBy, $sortOrder);

        // Calculate KPI Metrics across the reviews engine
        $totalReviews = Review::count();
        $pendingCount = Review::where('status', 'pending')->count();
        $approvedCount = Review::where('status', 'approved')->count();
        $rejectedCount = Review::where('status', 'rejected')->count();
        $featuredCount = Review::where('is_featured', true)->count();
        $verifiedCount = Review::where('is_verified_purchase', true)->count();
        $avgRating = $totalReviews > 0 ? round((float) Review::where('status', 'approved')->avg('rating'), 2) : 5.0;

        $reviews = $query->paginate($request->get('per_page', 15));

        // Rating breakdown for stats
        $ratingBreakdown = [
            5 => Review::where('rating', 5)->count(),
            4 => Review::where('rating', 4)->count(),
            3 => Review::where('rating', 3)->count(),
            2 => Review::where('rating', 2)->count(),
            1 => Review::where('rating', 1)->count(),
        ];

        return response()->json([
            'success' => true,
            'metrics' => [
                'total_reviews' => $totalReviews,
                'pending_count' => $pendingCount,
                'approved_count' => $approvedCount,
                'rejected_count' => $rejectedCount,
                'featured_count' => $featuredCount,
                'verified_count' => $verifiedCount,
                'average_rating' => $avgRating,
                'rating_breakdown' => $ratingBreakdown,
            ],
            'data' => $reviews->items(),
            'current_page' => $reviews->currentPage(),
            'last_page' => $reviews->lastPage(),
            'per_page' => $reviews->perPage(),
            'total' => $reviews->total(),
        ]);
    }

    /**
     * Update review status (approve, reject, pending).
     */
    public function updateStatus($id, Request $request): JsonResponse
    {
        $request->validate([
            'status' => 'required|in:pending,approved,rejected',
        ]);

        $review = Review::findOrFail($id);
        $review->update(['status' => $request->status]);

        return response()->json([
            'success' => true,
            'message' => "Review marked as '{$request->status}'.",
            'data' => $review->fresh(['product:id,name']),
        ]);
    }

    /**
     * Toggle featured status for social proof showcases.
     */
    public function toggleFeatured($id): JsonResponse
    {
        $review = Review::findOrFail($id);
        $review->update(['is_featured' => !$review->is_featured]);

        $statusStr = $review->is_featured ? 'featured on storefront' : 'removed from featured';

        return response()->json([
            'success' => true,
            'message' => "Review {$statusStr}.",
            'is_featured' => $review->is_featured,
            'data' => $review,
        ]);
    }

    /**
     * Add or edit official seller reply to customer review.
     */
    public function reply($id, Request $request): JsonResponse
    {
        $request->validate([
            'admin_reply' => 'nullable|string|max:1500',
        ]);

        $review = Review::findOrFail($id);
        $review->update([
            'admin_reply' => $request->admin_reply ? trim($request->admin_reply) : null,
            'admin_replied_at' => $request->admin_reply ? now() : null,
        ]);

        return response()->json([
            'success' => true,
            'message' => $request->admin_reply ? 'Brand reply published successfully.' : 'Brand reply removed.',
            'data' => $review,
        ]);
    }

    /**
     * Store a manual review (offline customer feedback, WhatsApp reviews).
     */
    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'product_id' => 'required|exists:products,id',
            'customer_name' => 'required|string|max:100',
            'customer_email' => 'nullable|email|max:150',
            'rating' => 'required|integer|min:1|max:5',
            'headline' => 'nullable|string|max:200',
            'comment' => 'required|string|min:4|max:3000',
            'photos' => 'nullable|array',
            'status' => 'nullable|in:pending,approved,rejected',
            'is_featured' => 'nullable|boolean',
            'is_verified_purchase' => 'nullable|boolean',
            'admin_reply' => 'nullable|string|max:1500',
        ]);

        $review = Review::create([
            'product_id' => $request->product_id,
            'customer_name' => trim($request->customer_name),
            'customer_email' => $request->customer_email ? strtolower(trim($request->customer_email)) : null,
            'rating' => (int) $request->rating,
            'headline' => $request->headline ? trim($request->headline) : null,
            'comment' => trim($request->comment),
            'photos' => $request->photos ?: [],
            'status' => $request->status ?: 'approved',
            'is_featured' => (bool) ($request->is_featured ?? false),
            'is_verified_purchase' => (bool) ($request->is_verified_purchase ?? true),
            'admin_reply' => $request->admin_reply ? trim($request->admin_reply) : null,
            'admin_replied_at' => $request->admin_reply ? now() : null,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Customer review created successfully.',
            'data' => $review->load('product:id,name,primary_image'),
        ], 201);
    }

    /**
     * Delete a review.
     */
    public function destroy($id): JsonResponse
    {
        $review = Review::findOrFail($id);
        $review->delete();

        return response()->json([
            'success' => true,
            'message' => 'Review deleted successfully.',
        ]);
    }
}
