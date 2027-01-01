<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class Product extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'display_name',
        'slug',
        'product_code',
        'category_id',
        'subcategory',
        'short_description',
        'description',
        'product_form',
        'processing_method',
        'origin',
        'shelf_life',
        'allergen_info',
        'fssai_details',
        'ingredients',
        'nutritional_facts',
        'rehydration_guide',
        'storage_instructions',
        'primary_image',
        'gallery_images',
        'status',
        'is_featured',
        'base_price',
    ];

    protected $casts = [
        'ingredients' => 'array',
        'nutritional_facts' => 'array',
        'gallery_images' => 'array',
        'is_featured' => 'boolean',
        'base_price' => 'decimal:2',
    ];

    public static function booted()
    {
        static::creating(function ($product) {
            if (empty($product->slug)) {
                $product->slug = Str::slug($product->name);
            }
            if (empty($product->display_name)) {
                $product->display_name = $product->name;
            }
        });
    }

    public function category()
    {
        return $this->belongsTo(Category::class);
    }

    public function collections()
    {
        return $this->belongsToMany(Collection::class, 'collection_product');
    }

    public function variants()
    {
        return $this->hasMany(ProductVariant::class)->orderBy('weight_grams', 'asc');
    }

    public function productionBatches()
    {
        return $this->hasMany(ProductionBatch::class)->orderBy('created_at', 'desc');
    }

    public function reviews()
    {
        return $this->hasMany(Review::class)->orderBy('created_at', 'desc');
    }

    public function approvedReviews()
    {
        return $this->hasMany(Review::class)->where('status', 'approved')->orderBy('created_at', 'desc');
    }

    public function documents()
    {
        return $this->hasMany(ProductDocument::class)->orderBy('created_at', 'desc');
    }

    public function getAverageRatingAttribute(): float
    {
        $avg = $this->approvedReviews()->avg('rating');
        return $avg ? round((float) $avg, 1) : 5.0;
    }

    public function getReviewsCountAttribute(): int
    {
        return (int) $this->approvedReviews()->count();
    }

    /**
     * Total finished goods stock across all pouch variants.
     */
    public function getTotalStockAttribute(): int
    {
        return (int) $this->variants->sum('stock_quantity');
    }

    /**
     * Update the product base price from its lowest active variant price.
     */
    public function syncBasePrice(): void
    {
        $lowestPrice = $this->variants()
            ->where('is_active', true)
            ->min('selling_price');

        if ($lowestPrice !== null) {
            $this->update(['base_price' => $lowestPrice]);
        }
    }
}
