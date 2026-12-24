<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\Product;
use App\Models\Review;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicReviewController extends Controller
{
    /**
     * Get approved reviews for a given product or all products.
     */
    public function index($productId, Request $request): JsonResponse
    {
        $query = Review::with(['product:id,name,slug,primary_image'])
            ->where('status', 'approved');

        if ($productId !== 'all') {
            // Find by product ID or slug
            if (!is_numeric($productId)) {
                $product = Product::where('slug', $productId)->first();
                $id = $product ? $product->id : 0;
            } else {
                $id = (int) $productId;
            }
            $query->where('product_id', $id);
        }

        // Sorting
        $sort = $request->get('sort', 'latest');
        if ($sort === 'highest') {
            $query->orderBy('rating', 'desc')->orderBy('created_at', 'desc');
        } elseif ($sort === 'lowest') {
            $query->orderBy('rating', 'asc')->orderBy('created_at', 'desc');
        } elseif ($sort === 'photos') {
            $query->whereNotNull('photos')->orderBy('created_at', 'desc');
        } else {
            $query->orderBy('created_at', 'desc');
        }

        // Aggregate stats for this product
        $statsQuery = Review::where('status', 'approved');
        if ($productId !== 'all') {
            $statsQuery->where('product_id', $id ?? 0);
        }

        $totalReviews = (clone $statsQuery)->count();
        $avgRating = $totalReviews > 0 ? round((float) (clone $statsQuery)->avg('rating'), 1) : 5.0;

        // Breakdown distribution 5..1
        $distribution = [
            5 => (clone $statsQuery)->where('rating', 5)->count(),
            4 => (clone $statsQuery)->where('rating', 4)->count(),
            3 => (clone $statsQuery)->where('rating', 3)->count(),
            2 => (clone $statsQuery)->where('rating', 2)->count(),
            1 => (clone $statsQuery)->where('rating', 1)->count(),
        ];

        $reviews = $query->paginate($request->get('per_page', 10));

        return response()->json([
            'success' => true,
            'summary' => [
                'total_reviews' => $totalReviews,
                'average_rating' => $avgRating,
                'distribution' => $distribution,
            ],
            'data' => $reviews->items(),
            'current_page' => $reviews->currentPage(),
            'last_page' => $reviews->lastPage(),
            'total' => $reviews->total(),
        ]);
    }

    /**
     * Submit a customer review for a product.
     */
    public function store($productId, Request $request): JsonResponse
    {
        $request->validate([
            'customer_name' => 'required|string|max:100',
            'customer_email' => 'nullable|email|max:150',
            'rating' => 'required|integer|min:1|max:5',
            'headline' => 'nullable|string|max:200',
            'comment' => 'required|string|min:4|max:3000',
            'photos' => 'nullable|array',
            'photos.*' => 'string|url|max:1000',
        ]);

        if (!is_numeric($productId)) {
            $product = Product::where('slug', $productId)->firstOrFail();
            $resolvedProductId = $product->id;
        } else {
            $product = Product::findOrFail($productId);
            $resolvedProductId = $product->id;
        }

        $user = auth('sanctum')->user();
        $userId = $user ? $user->id : null;
        $email = $request->customer_email ?: ($user ? $user->email : null);

        // Check if verified purchase (matching customer email or user with an order containing this product)
        $isVerifiedPurchase = false;
        $orderId = null;

        if ($email || $userId) {
            $verifiedOrder = Order::where(function ($q) use ($userId, $email) {
                if ($userId) $q->orWhere('customer_id', $userId);
                if ($email) $q->orWhere('customer_email', strtolower($email));
            })
            ->whereHas('items', function ($itemQuery) use ($resolvedProductId) {
                $itemQuery->where('product_id', $resolvedProductId);
            })
            ->latest()
            ->first();

            if ($verifiedOrder) {
                $isVerifiedPurchase = true;
                $orderId = $verifiedOrder->id;
            }
        }

        // Create review (auto-approved by default for high responsiveness, admin can reject/moderate)
        $review = Review::create([
            'product_id' => $resolvedProductId,
            'user_id' => $userId,
            'order_id' => $orderId,
            'customer_name' => trim($request->customer_name),
            'customer_email' => $email ? strtolower(trim($email)) : null,
            'rating' => (int) $request->rating,
            'headline' => $request->headline ? trim($request->headline) : null,
            'comment' => trim($request->comment),
            'photos' => $request->photos ?: [],
            'status' => 'approved',
            'is_featured' => false,
            'is_verified_purchase' => $isVerifiedPurchase,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Thank you! Your review has been submitted successfully.',
            'data' => $review->load('product:id,name,slug'),
        ], 201);
    }

    /**
     * Upvote helpfulness of a review.
     */
    public function voteHelpful($id): JsonResponse
    {
        $review = Review::findOrFail($id);
        $review->increment('helpful_count');

        return response()->json([
            'success' => true,
            'helpful_count' => $review->helpful_count,
        ]);
    }

    /**
     * Get featured reviews for homepage or social proof banner.
     */
    public function featured(): JsonResponse
    {
        $reviews = \Illuminate\Support\Facades\Cache::store('file')->remember('orova_featured_reviews', 600, function () {
            $list = Review::with(['product:id,name,slug,primary_image'])
                ->where('status', 'approved')
                ->where('is_featured', true)
                ->orderBy('created_at', 'desc')
                ->limit(10)
                ->get();

            // If no featured reviews yet, grab the highest rated approved reviews
            if ($list->isEmpty()) {
                $list = Review::with(['product:id,name,slug,primary_image'])
                    ->where('status', 'approved')
                    ->where('rating', '>=', 4)
                    ->orderBy('created_at', 'desc')
                    ->limit(6)
                    ->get();
            }

            return $list;
        });

        return response()->json([
            'success' => true,
            'data' => $reviews,
        ])->header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    }

    /**
     * Load order products & existing submitted reviews for the Order Review Page.
     * Maps to GET /api/public/orders/{orderNumber}/review-context
     */
    public function orderContext(string $orderNumber): JsonResponse
    {
        $order = Order::with(['items.product:id,name,display_name,slug,primary_image'])
            ->where('order_number', $orderNumber)
            ->first();

        if (!$order) {
            return response()->json([
                'success' => false,
                'message' => "Order '{$orderNumber}' was not found. Please check your Order ID.",
            ], 404);
        }

        $existingReviews = Review::where('order_id', $order->id)
            ->get()
            ->keyBy('product_id');

        $productsMap = [];
        foreach ($order->items as $item) {
            $pid = (int) $item->product_id;
            if (!isset($productsMap[$pid])) {
                $existing = $existingReviews->get($pid);
                $productsMap[$pid] = [
                    'product_id' => $pid,
                    'product_name' => $item->product?->display_name ?: ($item->product?->name ?: $item->product_name),
                    'slug' => $item->product?->slug,
                    'primary_image' => $item->product?->primary_image,
                    'variants' => [],
                    'total_quantity' => 0,
                    'existing_review' => $existing ? [
                        'id' => $existing->id,
                        'rating' => $existing->rating,
                        'headline' => $existing->headline,
                        'comment' => $existing->comment,
                        'status' => $existing->status,
                        'created_at' => $existing->created_at?->format('d M Y'),
                    ] : null,
                ];
            }
            $productsMap[$pid]['variants'][] = trim("{$item->variant_name} × {$item->quantity}");
            $productsMap[$pid]['total_quantity'] += (int) $item->quantity;
        }

        return response()->json([
            'success' => true,
            'order' => [
                'id' => $order->id,
                'order_number' => $order->order_number,
                'customer_name' => $order->customer_name,
                'customer_email' => $order->customer_email,
                'status' => $order->status,
                'delivered_at' => $order->delivered_at?->format('d M Y'),
                'created_at' => $order->created_at?->format('d M Y'),
            ],
            'products' => array_values($productsMap),
        ]);
    }

    /**
     * Submit or update product reviews tied to a specific Order ID.
     * Maps to POST /api/public/orders/{orderNumber}/reviews
     */
    public function submitOrderReviews(string $orderNumber, Request $request): JsonResponse
    {
        $order = Order::with('items')->where('order_number', $orderNumber)->first();

        if (!$order) {
            return response()->json([
                'success' => false,
                'message' => "Order '{$orderNumber}' not found.",
            ], 404);
        }

        $validated = $request->validate([
            'customer_name' => 'nullable|string|max:100',
            'customer_email' => 'nullable|email|max:150',
            'reviews' => 'required|array|min:1',
            'reviews.*.product_id' => 'required|integer|exists:products,id',
            'reviews.*.rating' => 'required|integer|min:1|max:5',
            'reviews.*.headline' => 'nullable|string|max:200',
            'reviews.*.comment' => 'required|string|min:4|max:3000',
        ]);

        $orderProductIds = $order->items->pluck('product_id')->map(fn ($id) => (int) $id)->unique()->all();
        $reviewerName = trim((string) ($validated['customer_name'] ?? '')) ?: $order->customer_name;
        $reviewerEmail = strtolower(trim((string) ($validated['customer_email'] ?? $order->customer_email ?? '')));
        $userId = $order->customer_id ?: auth('sanctum')->id();

        $saved = [];
        foreach ($validated['reviews'] as $entry) {
            $productId = (int) $entry['product_id'];
            if (!in_array($productId, $orderProductIds, true)) {
                return response()->json([
                    'success' => false,
                    'message' => "Product #{$productId} is not part of order {$order->order_number}.",
                ], 422);
            }

            $review = Review::updateOrCreate(
                [
                    'order_id' => $order->id,
                    'product_id' => $productId,
                ],
                [
                    'user_id' => $userId,
                    'customer_name' => $reviewerName,
                    'customer_email' => $reviewerEmail !== '' ? $reviewerEmail : null,
                    'rating' => (int) $entry['rating'],
                    'headline' => !empty($entry['headline']) ? trim($entry['headline']) : null,
                    'comment' => trim($entry['comment']),
                    'photos' => [],
                    'status' => 'approved',
                    'is_featured' => false,
                    'is_verified_purchase' => true,
                ]
            );

            $saved[] = $review;
        }

        return response()->json([
            'success' => true,
            'message' => 'Thank you! Your verified order review has been recorded.',
            'reviews' => $saved,
        ], 201);
    }
}
