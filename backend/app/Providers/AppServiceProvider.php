<?php

namespace App\Providers;

use App\Http\Controllers\Api\PublicCatalogController;
use App\Models\Category;
use App\Models\Collection;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Review;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $flushCatalog = fn () => PublicCatalogController::flushCatalogCache();

        foreach ([Product::class, ProductVariant::class, Category::class, Collection::class] as $model) {
            $model::saved($flushCatalog);
            $model::deleted($flushCatalog);
        }

        $flushReviews = function () {
            try {
                Cache::store('file')->forget('orova_featured_reviews');
            } catch (\Throwable $e) {
            }
        };
        Review::saved($flushReviews);
        Review::deleted($flushReviews);
    }
}
