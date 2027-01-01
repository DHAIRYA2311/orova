<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\SocialAuthController;
use App\Http\Controllers\Api\PublicCatalogController;
use App\Http\Controllers\Api\AdminProductController;
use App\Http\Controllers\Api\AdminCategoryController;
use App\Http\Controllers\Api\AdminCollectionController;
use App\Http\Controllers\Api\RawMaterialController;
use App\Http\Controllers\Api\ProductionBatchController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\PublicCheckoutController;
use App\Http\Controllers\Api\AdminOrderController;
use App\Http\Controllers\Api\AdminCustomerController;
use App\Http\Controllers\Api\AdminCouponController;
use App\Http\Controllers\Api\PublicCouponController;
use App\Http\Controllers\Api\AdminReviewController;
use App\Http\Controllers\Api\PublicReviewController;
use App\Http\Controllers\Api\AdminShippingController;
use App\Http\Controllers\Api\AdminReportController;
use App\Http\Controllers\Api\AdminSettingController;
use App\Http\Controllers\Api\AdminSearchController;
use App\Http\Controllers\Api\PublicTelemetryController;
use App\Http\Controllers\Api\AdminTelemetryController;
use App\Http\Controllers\Api\AdminNotificationController;
use App\Http\Controllers\Api\AdminUserController;
use App\Http\Controllers\Api\AdminSecurityController;
use App\Http\Controllers\Api\SystemSetupController;

/*
|--------------------------------------------------------------------------
| Phase 1: Authentication & User Endpoints
|--------------------------------------------------------------------------
*/

// Public Authentication
Route::post('/login', [AuthController::class, 'login']);
Route::post('/auth/code-login', [AuthController::class, 'codeLogin'])->middleware('throttle:10,1');
Route::post('/register', [AuthController::class, 'register']);
Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:10,1');

// Social OAuth (Google)
Route::get('/auth/{provider}/redirect', [SocialAuthController::class, 'redirect']);
Route::get('/auth/{provider}/callback', [SocialAuthController::class, 'callback']);

// Authenticated User Routes (Sanctum)
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/user', [AuthController::class, 'user']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::put('/user/profile', [AuthController::class, 'updateProfile']);
    Route::post('/user/change-password', [AuthController::class, 'changePassword']);
    Route::get('/user/addresses', [AdminCustomerController::class, 'userAddresses']);

    // Role Verification Checks
    Route::middleware('role:admin')->get('/admin/verify', fn () => response()->json(['status' => 'success', 'message' => 'Admin verified', 'user' => auth()->user()]));
    Route::middleware('role:admin,manager')->get('/manager/verify', fn () => response()->json(['status' => 'success', 'message' => 'Manager verified', 'user' => auth()->user()]));
    Route::middleware('role:admin,manager,staff')->get('/staff/verify', fn () => response()->json(['status' => 'success', 'message' => 'Staff verified', 'user' => auth()->user()]));
});

/*
|--------------------------------------------------------------------------
| Phase 3: Public Products & Catalog Endpoints
|--------------------------------------------------------------------------
*/
Route::prefix('public')->group(function () {
    Route::get('/categories', [PublicCatalogController::class, 'categories']);
    Route::get('/collections', [PublicCatalogController::class, 'collections']);
    Route::get('/collections/{slug}', [PublicCatalogController::class, 'collection']);
    Route::get('/products', [PublicCatalogController::class, 'products']);
    Route::get('/products/{slug}', [PublicCatalogController::class, 'product']);

    // Phase 5: Public Shipping, Checkout & UPI QR Flow
    Route::post('/shipping/calculate', [PublicCheckoutController::class, 'calculateShipping']);
    Route::post('/checkout', [PublicCheckoutController::class, 'checkout']);
    Route::post('/orders/{orderNumber}/utr', [PublicCheckoutController::class, 'submitUtr']);
    Route::get('/orders/{orderNumber}', [PublicCheckoutController::class, 'getOrder']);

    // Phase 6: Public Wholesale / B2B Bulk Inquiries
    Route::post('/wholesale-inquiry', [AdminCustomerController::class, 'storeInquiry']);

    // Phase 7: Public Promo Code Validation
    Route::post('/coupons/apply', [PublicCouponController::class, 'apply']);

    // Phase 8: Public Reviews & Ratings
    Route::get('/products/{productId}/reviews', [PublicReviewController::class, 'index']);
    Route::post('/products/{productId}/reviews', [PublicReviewController::class, 'store']);
    Route::post('/reviews/{id}/helpful', [PublicReviewController::class, 'voteHelpful']);
    Route::get('/reviews/featured', [PublicReviewController::class, 'featured']);
    Route::get('/orders/{orderNumber}/review-context', [PublicReviewController::class, 'orderContext']);
    Route::post('/orders/{orderNumber}/reviews', [PublicReviewController::class, 'submitOrderReviews']);

    // Phase 11: Settings & Public Invoice Verification
    Route::get('/settings', [AdminSettingController::class, 'publicSettings']);
    Route::get('/invoices/{id}/verify', [AdminSettingController::class, 'verifyInvoice']);

    // Visitor Telemetry Tracking (Unauthenticated / Storefront)
    Route::post('/telemetry/track', [PublicTelemetryController::class, 'track']);
    Route::post('/telemetry/heartbeat', [PublicTelemetryController::class, 'heartbeat']);

    // Invited User Password Setup & Password Reset Verification (Token verified from email)
    Route::get('/auth/verify-setup-token', [AuthController::class, 'verifySetupToken']);
    Route::post('/auth/set-password', [AuthController::class, 'setPassword']);
    Route::get('/auth/verify-reset-token', [AuthController::class, 'verifyResetToken']);
});

// Root-level public settings & persisted product media
Route::get('/settings', [AdminSettingController::class, 'publicSettings']);
Route::get('/media/{assetKey}', [AdminProductController::class, 'serveMediaAsset']);

// One-time browser database seed endpoint (protected by SEED_SECRET_KEY)
Route::get('/setup/seed', [SystemSetupController::class, 'seed'])->middleware('throttle:5,1');

// Optional hourly cron webhook for Ekart delivery check
Route::get('/cron/ekart-sync', [AdminOrderController::class, 'cronEkartSync'])->middleware('throttle:12,60');

/*
|--------------------------------------------------------------------------
| Phase 2, 3, 4, 5, 6, 7 & 8: Admin & Manager Protected Operations
|--------------------------------------------------------------------------
*/
Route::middleware(['auth:sanctum', 'role:admin,manager'])->prefix('admin')->group(function () {
    // Global Admin Command Search
    Route::get('/search', [AdminSearchController::class, 'search']);

    // Phase 2: Operations & KPI Dashboard
    Route::get('/dashboard', [DashboardController::class, 'metrics']);

    // Phase 3: Products, Categories & Collections
    Route::get('inventory', [AdminProductController::class, 'inventoryOverview']);
    Route::get('inventory/movements', [AdminProductController::class, 'inventoryMovements']);
    Route::apiResource('categories', AdminCategoryController::class);
    Route::apiResource('collections', AdminCollectionController::class);
    Route::apiResource('products', AdminProductController::class);
    Route::post('products/{id}/images', [AdminProductController::class, 'uploadProductImages']);
    Route::get('products/{id}/documents', [AdminProductController::class, 'listDocuments']);
    Route::post('products/{id}/documents', [AdminProductController::class, 'storeDocument']);
    Route::get('products/{productId}/documents/{docId}', [AdminProductController::class, 'downloadDocument']);
    Route::delete('products/{productId}/documents/{docId}', [AdminProductController::class, 'destroyDocument']);
    Route::post('products/{productId}/variants', [AdminProductController::class, 'storeVariant']);
    Route::put('variants/{variantId}', [AdminProductController::class, 'updateVariant']);
    Route::delete('variants/{variantId}', [AdminProductController::class, 'destroyVariant']);
    Route::patch('variants/{variantId}/stock', [AdminProductController::class, 'updateStock']);
    Route::post('media/upload', [AdminProductController::class, 'uploadMedia']);

    // Phase 4: Suppliers Master
    Route::get('suppliers', [RawMaterialController::class, 'suppliers']);
    Route::post('suppliers', [RawMaterialController::class, 'storeSupplier']);
    Route::put('suppliers/{id}', [RawMaterialController::class, 'updateSupplier']);
    Route::delete('suppliers/{id}', [RawMaterialController::class, 'destroySupplier']);

    // Phase 4: Raw Material Inventory & Purchases (Tier 1)
    Route::apiResource('raw-materials', RawMaterialController::class);
    Route::get('purchases', [RawMaterialController::class, 'purchases']);
    Route::post('purchases', [RawMaterialController::class, 'recordPurchase']);

    // Phase 4: Dehydration Batches & Packaging Matrix (Core Transformation)
    Route::apiResource('batches', ProductionBatchController::class);
    Route::post('batches/{id}/complete', [ProductionBatchController::class, 'packageAndComplete']);
    Route::post('batches/{id}/cancel', [ProductionBatchController::class, 'cancel']);

    // Phase 5: Orders & Fulfillment Engine
    Route::post('orders/import-flipkart', [AdminOrderController::class, 'importFlipkartCsv']);
    Route::post('orders/flipkart-pdf/parse', [AdminOrderController::class, 'parseFlipkartPdf']);
    Route::post('orders/flipkart-pdf/commit', [AdminOrderController::class, 'commitFlipkartPdf']);
    Route::post('orders/scan-dispatch', [AdminOrderController::class, 'scanDispatch']);
    Route::post('orders/sync-ekart', [AdminOrderController::class, 'syncEkart']);
    Route::apiResource('orders', AdminOrderController::class);
    Route::post('orders/{id}/flipkart-pdf', [AdminOrderController::class, 'uploadFlipkartPdfToOrder']);
    Route::get('orders/{id}/flipkart-pdf', [AdminOrderController::class, 'downloadFlipkartPdf']);
    Route::post('orders/{id}/verify-call-payment', [AdminOrderController::class, 'verifyCallAndPayment']);
    Route::patch('orders/{id}/status', [AdminOrderController::class, 'updateStatus']);
    Route::post('orders/{id}/return', [AdminOrderController::class, 'processReturn']);
    Route::get('orders/{id}/packing-slip', [AdminOrderController::class, 'packingSlip']);
    Route::get('orders/{id}/invoice', [AdminOrderController::class, 'invoice']);

    // Phase 6: Customers & CRM Engine
    Route::get('customers', [AdminCustomerController::class, 'index']);
    Route::get('customers/{identifier}', [AdminCustomerController::class, 'show']);
    Route::post('customers/notes', [AdminCustomerController::class, 'storeNote']);
    Route::get('wholesale-inquiries', [AdminCustomerController::class, 'wholesaleInquiries']);
    Route::post('wholesale-inquiries', [AdminCustomerController::class, 'storeInquiry']);
    Route::patch('wholesale-inquiries/{id}', [AdminCustomerController::class, 'updateInquiry']);

    // Phase 7: Coupons & Promo Engine
    Route::apiResource('coupons', AdminCouponController::class);
    Route::patch('coupons/{id}/toggle-status', [AdminCouponController::class, 'toggleStatus']);

    // Phase 8: Customer Reviews & Social Proof Engine
    Route::apiResource('reviews', AdminReviewController::class)->except(['update', 'show']);
    Route::patch('reviews/{id}/status', [AdminReviewController::class, 'updateStatus']);
    Route::patch('reviews/{id}/featured', [AdminReviewController::class, 'toggleFeatured']);
    Route::post('reviews/{id}/reply', [AdminReviewController::class, 'reply']);

    // Phase 9: Shipping Rules & India Pincode Serviceability
    Route::get('shipping/rules', [AdminShippingController::class, 'rules']);
    Route::post('shipping/rules', [AdminShippingController::class, 'storeRule']);
    Route::put('shipping/rules/{id}', [AdminShippingController::class, 'updateRule']);
    Route::delete('shipping/rules/{id}', [AdminShippingController::class, 'destroyRule']);
    Route::patch('shipping/rules/{id}/toggle', [AdminShippingController::class, 'toggleRule']);
    Route::get('shipping/pincodes', [AdminShippingController::class, 'pincodes']);
    Route::post('shipping/pincodes', [AdminShippingController::class, 'storePincode']);
    Route::put('shipping/pincodes/{id}', [AdminShippingController::class, 'updatePincode']);
    Route::delete('shipping/pincodes/{id}', [AdminShippingController::class, 'destroyPincode']);
    Route::patch('shipping/pincodes/{id}/toggle-service', [AdminShippingController::class, 'toggleServiceable']);
    Route::patch('shipping/pincodes/{id}/toggle-cod', [AdminShippingController::class, 'toggleCod']);
    Route::post('shipping/pincodes/bulk-import', [AdminShippingController::class, 'bulkImport']);
    Route::post('shipping/threshold', [AdminShippingController::class, 'updateGlobalThreshold']);

    // Phase 10: Executive Reports & Profit Margin Analytics
    Route::get('reports/summary', [AdminReportController::class, 'summary']);
    Route::get('reports/profit-margins', [AdminReportController::class, 'profitMargins']);
    Route::get('reports/dehydration-yield', [AdminReportController::class, 'dehydrationYield']);
    Route::get('reports/tax', [AdminReportController::class, 'taxReport']);
    Route::get('reports/sales-trends', [AdminReportController::class, 'salesTrends']);
    Route::get('reports/suite', [AdminReportController::class, 'suite']);

    // Phase 11: Brand Settings & FSSAI Legal Configurations
    Route::get('settings', [AdminSettingController::class, 'index']);
    Route::post('settings', [AdminSettingController::class, 'update']);
    Route::post('settings/logo', [AdminSettingController::class, 'uploadLogo']);
    Route::post('settings/static-qr', [AdminSettingController::class, 'uploadStaticQr']);
    Route::post('settings/test-email', [AdminSettingController::class, 'sendTestEmail']);

    // Visitor Telemetry Monitor
    Route::get('telemetry', [AdminTelemetryController::class, 'index']);
    Route::delete('telemetry/clear', [AdminTelemetryController::class, 'clear']);
    Route::get('telemetry/{id}', [AdminTelemetryController::class, 'show']);

    // Live Portal Notification Feed
    Route::get('notifications/feed', [AdminNotificationController::class, 'feed']);

    // User & Role Management
    Route::apiResource('users', AdminUserController::class)->except(['show', 'create', 'edit']);
    Route::patch('users/{id}/toggle-status', [AdminUserController::class, 'toggleStatus']);
    Route::post('users/{id}/resend-invite', [AdminUserController::class, 'resendSetupEmail']);
    Route::post('users/{id}/mobile-code', [AdminUserController::class, 'setMobileAccessCode']);
    Route::delete('users/{id}/mobile-code', [AdminUserController::class, 'revokeMobileAccessCode']);

    // Security Panel
    Route::prefix('security')->group(function () {
        Route::get('/overview', [AdminSecurityController::class, 'overview']);
        Route::get('/audit-logs', [AdminSecurityController::class, 'auditLogs']);
        Route::delete('/audit-logs/purge', [AdminSecurityController::class, 'purgeAuditLogs']);
        Route::get('/sessions', [AdminSecurityController::class, 'sessions']);
        Route::delete('/sessions/{id}', [AdminSecurityController::class, 'revokeSession']);
        Route::post('/sessions/revoke-others', [AdminSecurityController::class, 'revokeAllOtherSessions']);
        Route::get('/login-attempts', [AdminSecurityController::class, 'loginAttempts']);
        Route::get('/blocked-ips', [AdminSecurityController::class, 'blockedIps']);
        Route::post('/blocked-ips', [AdminSecurityController::class, 'storeIpRule']);
        Route::patch('/blocked-ips/{id}/toggle', [AdminSecurityController::class, 'toggleIpRule']);
        Route::delete('/blocked-ips/{id}', [AdminSecurityController::class, 'destroyIpRule']);
        Route::put('/policies', [AdminSecurityController::class, 'updatePolicies']);
    });
});
