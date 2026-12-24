<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use App\Models\Setting;
use App\Models\Order;

class AdminSettingController extends Controller
{
    /**
     * Get all administrative settings (flat + grouped).
     */
    public function index()
    {
        $settings = Setting::getAllKeyValue();
        $grouped = Setting::getGrouped();

        return response()->json([
            'settings' => $settings,
            'grouped' => $grouped,
        ]);
    }

    /**
     * Update settings in batch.
     */
    public function update(Request $request)
    {
        $payload = $request->all();

        // Map known keys to groups
        $groupMap = [
            // Brand
            'brand_name' => 'brand',
            'legal_name' => 'brand',
            'brand_tagline' => 'brand',
            'logo_url' => 'brand',
            'support_email' => 'brand',
            'accounts_email' => 'brand',
            'support_phone' => 'brand',
            'whatsapp_number' => 'brand',
            'facility_address' => 'brand',
            'city' => 'brand',
            'state' => 'brand',
            'state_code' => 'brand',
            'pincode' => 'brand',
            'country' => 'brand',

            // FSSAI
            'fssai_license_number' => 'fssai',
            'fssai_expiry_date' => 'fssai',
            'fssai_category' => 'fssai',
            'fssai_declaration' => 'fssai',
            'storage_instructions' => 'fssai',
            'show_batch_on_invoice' => 'fssai',

            // Tax
            'gstin' => 'tax',
            'pan_number' => 'tax',
            'default_hsn' => 'tax',
            'default_gst_rate' => 'tax',
            'tax_inclusive_pricing' => 'tax',
            'tax_scheme' => 'tax',

            // Invoice
            'invoice_prefix' => 'invoice',
            'invoice_fiscal_suffix' => 'invoice',
            'invoice_next_seq' => 'invoice',
            'invoice_template' => 'invoice',
            'thermal_slip_width' => 'invoice',
            'invoice_footer_note' => 'invoice',
            'invoice_terms' => 'invoice',
            'authorized_signatory' => 'invoice',
            'authorized_signatory_title' => 'invoice',

            // Bank
            'bank_name' => 'bank',
            'bank_account_name' => 'bank',
            'bank_account_number' => 'bank',
            'bank_ifsc' => 'bank',
            'bank_branch' => 'bank',
            'bank_upi_id' => 'bank',
            'static_qr_url' => 'bank',

            // Storefront
            'is_announcement_enabled' => 'storefront',
            'announcement_text' => 'storefront',
            'announcement_bg_color' => 'storefront',
            'announcement_text_color' => 'storefront',
            'announcement_link' => 'storefront',
            'is_coming_soon' => 'storefront',
            'coming_soon_note' => 'storefront',
            'maintenance_mode' => 'storefront',
            'maintenance_title' => 'storefront',
            'maintenance_message' => 'storefront',
            'min_order_value' => 'storefront',
            'enable_cod' => 'storefront',
            'cod_fee' => 'storefront',
            'free_shipping_threshold' => 'storefront',
            'checkout_booking_paused' => 'storefront',
            'checkout_paused_message' => 'storefront',

            // ID & Numbering Formats
            'id_brand_code' => 'numbering',
            'order_id_pattern' => 'numbering',
            'customer_id_pattern' => 'numbering',
            'batch_id_pattern' => 'numbering',
            'invoice_id_pattern' => 'numbering',
            'product_code_pattern' => 'numbering',
            'sku_pattern' => 'numbering',
            'shipment_id_pattern' => 'numbering',
            'inquiry_id_pattern' => 'numbering',

            // Email & Notifications
            'mail_enabled' => 'email',
            'mail_mailer' => 'email',
            'mail_host' => 'email',
            'mail_port' => 'email',
            'mail_encryption' => 'email',
            'mail_username' => 'email',
            'mail_password' => 'email',
            'mail_from_address' => 'email',
            'mail_from_name' => 'email',
            'notify_customer_welcome' => 'email',
            'notify_order_placed' => 'email',
            'notify_order_confirmed' => 'email',
            'notify_order_delivered' => 'email',
        ];

        foreach ($payload as $key => $value) {
            $group = $groupMap[$key] ?? 'general';
            Setting::set($key, $value, $group);
        }

        $changedKeys = array_values(array_diff(array_keys($payload), ['mail_password']));
        \App\Services\SecurityService::logAudit(
            'settings.updated',
            'settings',
            'Updated System Settings (' . count($changedKeys) . ' keys: ' . implode(', ', array_slice($changedKeys, 0, 5)) . (count($changedKeys) > 5 ? '...' : '') . ')',
            $request->user(),
            ['severity' => 'warning', 'metadata' => ['keys' => $changedKeys], 'request' => $request]
        );

        return response()->json([
            'message' => 'Settings updated successfully.',
            'settings' => Setting::getAllKeyValue(),
            'grouped' => Setting::getGrouped(),
        ]);
    }

    /**
     * Get public settings for storefront.
     */
    public function publicSettings()
    {
        $payload = \Illuminate\Support\Facades\Cache::store('file')->remember('orova_public_settings_payload', 1800, function () {
            $all = Setting::getAllKeyValue();
            $profile = Setting::getBrandProfile($all);

            return [
                // Identity
                'brand_name' => $profile['brand_name'],
                'legal_name' => $profile['legal_name'],
                'brand_tagline' => $profile['brand_tagline'],
                'logo_url' => $profile['logo_url'],
                'support_email' => $profile['support_email'],
                'accounts_email' => $profile['accounts_email'],
                'support_phone' => $profile['support_phone'],
                'whatsapp_number' => $profile['whatsapp_number'],
                'bank_upi_id' => $profile['bank_upi_id'],

                // Compliance & Tax
                'fssai_license_number' => $profile['fssai_license_number'],
                'gstin' => $profile['gstin'],
                'default_hsn' => $all['default_hsn'] ?? '',
                'default_gst_rate' => $all['default_gst_rate'] ?? 5.0,

                // Announcement & Maintenance
                'is_announcement_enabled' => (bool) ($all['is_announcement_enabled'] ?? true),
                'announcement_text' => $all['announcement_text'] ?? '',
                'announcement_bg_color' => $all['announcement_bg_color'] ?? 'bg-forest',
                'announcement_text_color' => $all['announcement_text_color'] ?? 'text-primary-foreground',
                'announcement_link' => $all['announcement_link'] ?? '/shop',

                // Coming Soon & Maintenance
                'is_coming_soon' => (bool) ($all['is_coming_soon'] ?? false),
                'coming_soon_note' => $all['coming_soon_note'] ?? '',
                'maintenance_mode' => (bool) ($all['maintenance_mode'] ?? false),
                'maintenance_title' => $all['maintenance_title'] ?? 'Scheduled Maintenance',
                'maintenance_message' => $all['maintenance_message'] ?? 'Our store is briefly offline for updates.',

                // Order thresholds & Payment
                'min_order_value' => (float) ($all['min_order_value'] ?? 199),
                'enable_cod' => filter_var($all['enable_cod'] ?? false, FILTER_VALIDATE_BOOLEAN),
                'cod_fee' => (float) ($all['cod_fee'] ?? 49),
                'free_shipping_threshold' => (float) ($all['free_shipping_threshold'] ?? 499),
                'checkout_booking_paused' => filter_var($all['checkout_booking_paused'] ?? false, FILTER_VALIDATE_BOOLEAN),
                'checkout_paused_message' => $all['checkout_paused_message'] ?? '',
                'static_qr_url' => $all['static_qr_url'] ?? '',

                // Facility address
                'facility_address' => $profile['facility_address'],
                'city' => $profile['city'],
                'state' => $profile['state'],
                'state_code' => $profile['state_code'],
                'pincode' => $profile['pincode'],
                'country' => $profile['country'],
                'full_address' => $profile['full_address'],
            ];
        });

        // Return storefront-safe configured settings without inventing static dummy contact strings
        return response()->json($payload)->header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    }

    /**
     * Public document verification endpoint for QR codes on Invoices.
     * Maps to GET /api/public/invoices/{id}/verify
     */
    public function verifyInvoice($id)
    {
        // Try finding by id or order_number
        $order = Order::with('items')->where('id', $id)
            ->orWhere('order_number', $id)
            ->orWhere('order_number', 'LIKE', "%{$id}%")
            ->first();

        if (!$order) {
            return response()->json([
                'message' => 'Invoice not found or invalid document verification token.',
            ], 404);
        }

        $profile = Setting::getBrandProfile();
        $legalName = $profile['legal_name'];
        $gstin = $profile['gstin'];
        $fssai = $profile['fssai_license_number'];
        $prefix = Setting::get('invoice_prefix', 'ORO-INV-');
        $invNum = $prefix . str_replace('ORO-ORD-', '', $order->order_number);

        return response()->json([
            'company_name' => $legalName,
            'gstin' => $gstin,
            'fssai_number' => $fssai,
            'invoice_number' => $invNum,
            'order_number' => $order->order_number,
            'date' => $order->created_at->format('Y-m-d'),
            'customer_name' => $order->customer_name,
            'amount' => (string) $order->total_amount,
            'status' => $order->status,
            'payment_status' => $order->payment_status,
            'items_count' => $order->items->count(),
        ]);
    }

    /**
     * Upload Brand Logo image file and persist logo_url setting.
     */
    public function uploadLogo(Request $request)
    {
        $request->validate([
            'logo' => 'required|file|image|mimes:jpeg,png,jpg,webp,svg|max:5120',
        ]);

        $file = $request->file('logo');
        $stored = \App\Services\ImageOptimizationService::storeOptimized($file, 'brand', 'orova_logo', 600, 86);
        $url = $stored['url'];

        Setting::set('logo_url', $url, 'brand');

        return response()->json([
            'message' => 'Brand logo uploaded successfully.',
            'url' => $url,
            'settings' => Setting::getAllKeyValue(),
        ]);
    }

    /**
     * Upload Static Payment QR Code image and persist static_qr_url setting.
     */
    public function uploadStaticQr(Request $request)
    {
        $request->validate([
            'qr_image' => 'required|file|image|mimes:jpeg,png,jpg,webp,svg|max:5120',
        ]);

        $file = $request->file('qr_image');
        $stored = \App\Services\ImageOptimizationService::storeOptimized($file, 'brand', 'orova_static_qr', 800, 88);
        $url = $stored['url'];

        Setting::set('static_qr_url', $url, 'bank');

        return response()->json([
            'message' => 'Static payment QR uploaded successfully.',
            'url' => $url,
            'settings' => Setting::getAllKeyValue(),
        ]);
    }

    /**
     * Send a test email using either passed unsaved SMTP config or stored settings.
     */
    public function sendTestEmail(Request $request)
    {
        $validated = $request->validate([
            'to_email' => 'required|email|max:180',
            'overrides' => 'nullable|array',
        ]);

        try {
            $result = \App\Services\CustomerNotificationService::sendTestEmail(
                $validated['to_email'],
                $validated['overrides'] ?? []
            );

            if (!($result['success'] ?? false)) {
                return response()->json($result, 422);
            }

            return response()->json($result);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Failed to send test email: ' . $e->getMessage(),
            ], 422);
        }
    }
}
