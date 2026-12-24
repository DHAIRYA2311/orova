<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Collection;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

class PublicCatalogController extends Controller
{
    public static function getCacheVersion(): int
    {
        try {
            return (int) Cache::store('file')->get('orova_catalog_version', 1);
        } catch (\Throwable $e) {
            return 1;
        }
    }

    public static function flushCatalogCache(): void
    {
        try {
            $next = self::getCacheVersion() + 1;
            Cache::store('file')->put('orova_catalog_version', $next, 86400 * 30);
        } catch (\Throwable $e) {
        }
    }

    /**
     * Get all active categories with product counts.
     */
    public function categories()
    {
        $ver = self::getCacheVersion();
        $categories = Cache::store('file')->remember("orova_catalog_categories_v{$ver}", 1800, function () {
            return Category::where('is_active', true)
                ->withCount(['products' => function ($q) {
                    $q->where('status', 'published');
                }])
                ->orderBy('sort_order', 'asc')
                ->get();
        });

        return response()->json($categories)
            ->header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    }

    /**
     * Get active/featured collections.
     */
    public function collections()
    {
        $ver = self::getCacheVersion();
        $collections = Cache::store('file')->remember("orova_catalog_collections_v{$ver}", 1800, function () {
            return Collection::where('is_active', true)
                ->withCount(['products' => function ($q) {
                    $q->where('status', 'published');
                }])
                ->get();
        });

        return response()->json($collections)
            ->header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    }

    /**
     * Get single collection by slug with published products.
     */
    public function collection(string $slug)
    {
        $ver = self::getCacheVersion();
        $collection = Cache::store('file')->remember("orova_catalog_collection_v{$ver}_" . md5($slug), 1800, function () use ($slug) {
            return Collection::where('slug', $slug)
                ->where('is_active', true)
                ->with(['products' => function ($q) {
                    $q->where('status', 'published')
                        ->with(['category', 'variants' => function ($v) {
                            $v->where('is_active', true);
                        }]);
                }])
                ->firstOrFail();
        });

        return response()->json($collection)
            ->header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    }

    /**
     * List and filter published products for the store.
     */
    public function products(Request $request)
    {
        $query = Product::where('status', 'published')
            ->with(['category', 'variants' => function ($v) {
                $v->where('is_active', true);
            }]);

        // Search
        if ($search = $request->input('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('short_description', 'like', "%{$search}%")
                  ->orWhere('description', 'like', "%{$search}%");
            });
        }

        // Category filter
        if ($category = $request->input('category')) {
            $query->whereHas('category', function ($q) use ($category) {
                $q->where('slug', $category)->orWhere('id', $category);
            });
        }

        // Collection filter
        if ($collection = $request->input('collection')) {
            $query->whereHas('collections', function ($q) use ($collection) {
                $q->where('slug', $collection)->orWhere('id', $collection);
            });
        }

        // Price range
        if ($minPrice = $request->input('min_price')) {
            $query->where('base_price', '>=', $minPrice);
        }
        if ($maxPrice = $request->input('max_price')) {
            $query->where('base_price', '<=', $maxPrice);
        }

        // Featured only
        if ($request->boolean('featured')) {
            $query->where('is_featured', true);
        }

        // Sorting
        switch ($request->input('sort')) {
            case 'price_asc':
                $query->orderBy('base_price', 'asc');
                break;
            case 'price_desc':
                $query->orderBy('base_price', 'desc');
                break;
            case 'name_asc':
                $query->orderBy('name', 'asc');
                break;
            case 'name_desc':
                $query->orderBy('name', 'desc');
                break;
            default:
                $query->orderBy('created_at', 'desc');
                break;
        }

        $perPage = $request->integer('per_page', 12);
        $ver = self::getCacheVersion();
        $cacheKey = 'orova_catalog_products_v' . $ver . '_' . md5(json_encode([
            'search' => $request->input('search'),
            'category' => $request->input('category'),
            'collection' => $request->input('collection'),
            'min_price' => $request->input('min_price'),
            'max_price' => $request->input('max_price'),
            'featured' => $request->boolean('featured'),
            'sort' => $request->input('sort'),
            'per_page' => $perPage,
            'page' => $request->integer('page', 1),
        ]));

        $result = Cache::store('file')->remember($cacheKey, 1800, function () use ($query, $perPage) {
            return $query->paginate($perPage);
        });

        return response()->json($result)
            ->header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    }

    /**
     * Get single product by slug with full variant matrix.
     */
    public function product(string $slug)
    {
        $ver = self::getCacheVersion();
        $product = Cache::store('file')->remember("orova_catalog_product_v{$ver}_" . md5($slug), 1800, function () use ($slug) {
            return Product::where('slug', $slug)
                ->where('status', 'published')
                ->with([
                    'category',
                    'collections',
                    'variants' => function ($v) {
                        $v->where('is_active', true)->orderBy('weight_grams', 'asc');
                    }
                ])
                ->firstOrFail();
        });

        return response()->json($product)
            ->header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    }
}
