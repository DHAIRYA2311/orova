<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Setting;

class SettingSeeder extends Seeder
{
    public function run(): void
    {
        $defaults = [
            // Brand Profile
            ['key' => 'brand_name', 'value' => 'OROVA', 'group' => 'brand', 'type' => 'string'],
            ['key' => 'legal_name', 'value' => '', 'group' => 'brand', 'type' => 'string'],
            ['key' => 'brand_tagline', 'value' => 'Pure Farm-Fresh Dehydrated Foods & Gourmet Powders', 'group' => 'brand', 'type' => 'string'],
            ['key' => 'logo_url', 'value' => 'https://storage.googleapis.com/gpt-engineer-file-uploads/HkLPvQKrbna5WQIgY3UJQwNBi2n1/social-images/social-1783097806970-OROVA_-_Logo_ICON__PNG_.webp', 'group' => 'brand', 'type' => 'string'],
            ['key' => 'support_email', 'value' => 'care@orovafoods.com', 'group' => 'brand', 'type' => 'string'],
            ['key' => 'accounts_email', 'value' => 'accounts@orovafoods.com', 'group' => 'brand', 'type' => 'string'],
            ['key' => 'support_phone', 'value' => '+91 98765 43210', 'group' => 'brand', 'type' => 'string'],
            ['key' => 'whatsapp_number', 'value' => '+91 98765 43210', 'group' => 'brand', 'type' => 'string'],
            ['key' => 'facility_address', 'value' => 'Plot 42, Agro-Processing Industrial Zone, Dindori', 'group' => 'brand', 'type' => 'string'],
            ['key' => 'city', 'value' => 'Nashik', 'group' => 'brand', 'type' => 'string'],
            ['key' => 'state', 'value' => 'Maharashtra', 'group' => 'brand', 'type' => 'string'],
            ['key' => 'state_code', 'value' => '27', 'group' => 'brand', 'type' => 'string'],
            ['key' => 'pincode', 'value' => '422202', 'group' => 'brand', 'type' => 'string'],
            ['key' => 'country', 'value' => 'India', 'group' => 'brand', 'type' => 'string'],

            // FSSAI & Food Safety
            ['key' => 'fssai_license_number', 'value' => '11524000000000', 'group' => 'fssai', 'type' => 'string'],
            ['key' => 'fssai_expiry_date', 'value' => '2028-12-31', 'group' => 'fssai', 'type' => 'string'],
            ['key' => 'fssai_category', 'value' => 'Proprietary Food - Dehydrated Vegetables & Fruits', 'group' => 'fssai', 'type' => 'string'],
            ['key' => 'fssai_declaration', 'value' => '100% Pure & Natural • No Added Preservatives or Chemicals • Best Before 12 Months from Packaging', 'group' => 'fssai', 'type' => 'text'],
            ['key' => 'storage_instructions', 'value' => 'Store in a cool, dry place. Keep pouch sealed or transfer to an airtight container to avoid moisture absorption.', 'group' => 'fssai', 'type' => 'text'],
            ['key' => 'show_batch_on_invoice', 'value' => '1', 'group' => 'fssai', 'type' => 'boolean'],

            // Tax & GSTIN
            ['key' => 'gstin', 'value' => '27AAFCO8912K1Z5', 'group' => 'tax', 'type' => 'string'],
            ['key' => 'pan_number', 'value' => 'AAFCO8912K', 'group' => 'tax', 'type' => 'string'],
            ['key' => 'default_hsn', 'value' => '07129090', 'group' => 'tax', 'type' => 'string'],
            ['key' => 'default_gst_rate', 'value' => '5.0', 'group' => 'tax', 'type' => 'number'],
            ['key' => 'tax_inclusive_pricing', 'value' => '1', 'group' => 'tax', 'type' => 'boolean'],
            ['key' => 'tax_scheme', 'value' => 'regular', 'group' => 'tax', 'type' => 'string'],

            // Invoice & Thermal Slips
            ['key' => 'invoice_prefix', 'value' => 'ORO-INV-', 'group' => 'invoice', 'type' => 'string'],
            ['key' => 'invoice_fiscal_suffix', 'value' => '/2026-27', 'group' => 'invoice', 'type' => 'string'],
            ['key' => 'invoice_next_seq', 'value' => '1001', 'group' => 'invoice', 'type' => 'number'],
            ['key' => 'invoice_template', 'value' => 'artisanal', 'group' => 'invoice', 'type' => 'string'], // artisanal | standard_b2b | thermal
            ['key' => 'thermal_slip_width', 'value' => '80mm', 'group' => 'invoice', 'type' => 'string'],
            ['key' => 'invoice_footer_note', 'value' => 'Thank you for choosing farm-fresh dehydrated superfoods! Enjoy the intense natural flavors.', 'group' => 'invoice', 'type' => 'text'],
            ['key' => 'invoice_terms', 'value' => "1. Food items are perishable and sealed for freshness. Returns accepted only for transit damage reported within 48 hours with unboxing video proof.\n2. Store in an airtight container away from direct sunlight.\n3. All legal disputes are subject to Nashik jurisdiction.", 'group' => 'invoice', 'type' => 'text'],
            ['key' => 'authorized_signatory', 'value' => '', 'group' => 'invoice', 'type' => 'string'],
            ['key' => 'authorized_signatory_title', 'value' => 'Authorized Signatory', 'group' => 'invoice', 'type' => 'string'],

            // Bank Details
            ['key' => 'bank_name', 'value' => 'HDFC Bank', 'group' => 'bank', 'type' => 'string'],
            ['key' => 'bank_account_name', 'value' => '', 'group' => 'bank', 'type' => 'string'],
            ['key' => 'bank_account_number', 'value' => '50200084920194', 'group' => 'bank', 'type' => 'string'],
            ['key' => 'bank_ifsc', 'value' => 'HDFC0001234', 'group' => 'bank', 'type' => 'string'],
            ['key' => 'bank_branch', 'value' => 'Nashik City Branch', 'group' => 'bank', 'type' => 'string'],
            ['key' => 'bank_upi_id', 'value' => 'orova@hdfcbank', 'group' => 'bank', 'type' => 'string'],

            // Storefront Operations
            ['key' => 'is_announcement_enabled', 'value' => '1', 'group' => 'storefront', 'type' => 'boolean'],
            ['key' => 'announcement_text', 'value' => '🎉 Free Express Delivery Across India on Orders Above ₹499 • 100% Preservative-Free Farm Fresh', 'group' => 'storefront', 'type' => 'string'],
            ['key' => 'announcement_bg_color', 'value' => 'bg-forest', 'group' => 'storefront', 'type' => 'string'],
            ['key' => 'announcement_text_color', 'value' => 'text-primary-foreground', 'group' => 'storefront', 'type' => 'string'],
            ['key' => 'announcement_link', 'value' => '/shop', 'group' => 'storefront', 'type' => 'string'],
            ['key' => 'is_coming_soon', 'value' => '0', 'group' => 'storefront', 'type' => 'boolean'],
            ['key' => 'coming_soon_note', 'value' => 'We are currently dehydrating fresh seasonal harvests. Our storefront will reopen shortly!', 'group' => 'storefront', 'type' => 'text'],
            ['key' => 'maintenance_mode', 'value' => '0', 'group' => 'storefront', 'type' => 'boolean'],
            ['key' => 'maintenance_title', 'value' => 'Scheduled Dehydration Facility Maintenance', 'group' => 'storefront', 'type' => 'string'],
            ['key' => 'maintenance_message', 'value' => 'Our online store is briefly offline for scheduled system upgrades and batch packaging synchronization. Please check back shortly!', 'group' => 'storefront', 'type' => 'text'],
            ['key' => 'min_order_value', 'value' => '199', 'group' => 'storefront', 'type' => 'number'],
            ['key' => 'enable_cod', 'value' => '1', 'group' => 'storefront', 'type' => 'boolean'],
            ['key' => 'cod_fee', 'value' => '49', 'group' => 'storefront', 'type' => 'number'],
            ['key' => 'free_shipping_threshold', 'value' => '499', 'group' => 'storefront', 'type' => 'number'],

            // ID & Numbering Formats
            ['key' => 'id_brand_code', 'value' => 'ORO', 'group' => 'numbering', 'type' => 'string'],
            ['key' => 'order_id_pattern', 'value' => 'ORD{YYYY}{DD}{MM}{ALNUM4}', 'group' => 'numbering', 'type' => 'string'],
            ['key' => 'customer_id_pattern', 'value' => 'ORO-CUS-{YYYY}{MM}-{SEQ4}', 'group' => 'numbering', 'type' => 'string'],
            ['key' => 'batch_id_pattern', 'value' => '{BRAND}-{PROD}-{VAR}-{DDMMYYYY}-{RAND3}', 'group' => 'numbering', 'type' => 'string'],
            ['key' => 'invoice_id_pattern', 'value' => '{INV_PREFIX}{SEQ4}{FISCAL}', 'group' => 'numbering', 'type' => 'string'],
            ['key' => 'product_code_pattern', 'value' => '{BRAND}-{PROD}', 'group' => 'numbering', 'type' => 'string'],
            ['key' => 'sku_pattern', 'value' => '{BRAND}-{PROD}-{WEIGHT}G-{ALNUM4}', 'group' => 'numbering', 'type' => 'string'],
            ['key' => 'shipment_id_pattern', 'value' => 'SHP-{YYYY}{MM}{DD}-{ALNUM4}', 'group' => 'numbering', 'type' => 'string'],
            ['key' => 'inquiry_id_pattern', 'value' => '{BRAND}-B2B-{YYYY}{MM}-{SEQ4}', 'group' => 'numbering', 'type' => 'string'],

            // Email & Customer Notifications
            ['key' => 'mail_enabled', 'value' => '1', 'group' => 'email', 'type' => 'boolean'],
            ['key' => 'mail_mailer', 'value' => 'log', 'group' => 'email', 'type' => 'string'],
            ['key' => 'mail_host', 'value' => '', 'group' => 'email', 'type' => 'string'],
            ['key' => 'mail_port', 'value' => '587', 'group' => 'email', 'type' => 'string'],
            ['key' => 'mail_encryption', 'value' => 'tls', 'group' => 'email', 'type' => 'string'],
            ['key' => 'mail_username', 'value' => '', 'group' => 'email', 'type' => 'string'],
            ['key' => 'mail_password', 'value' => '', 'group' => 'email', 'type' => 'string'],
            ['key' => 'mail_from_address', 'value' => 'care@orovafoods.com', 'group' => 'email', 'type' => 'string'],
            ['key' => 'mail_from_name', 'value' => '', 'group' => 'email', 'type' => 'string'],
            ['key' => 'notify_customer_welcome', 'value' => '1', 'group' => 'email', 'type' => 'boolean'],
            ['key' => 'notify_order_placed', 'value' => '1', 'group' => 'email', 'type' => 'boolean'],
            ['key' => 'notify_order_confirmed', 'value' => '1', 'group' => 'email', 'type' => 'boolean'],
            ['key' => 'notify_order_delivered', 'value' => '1', 'group' => 'email', 'type' => 'boolean'],
        ];

        foreach ($defaults as $item) {
            Setting::updateOrCreate(
                ['key' => $item['key']],
                [
                    'value' => $item['value'],
                    'group' => $item['group'],
                    'type' => $item['type'],
                ]
            );
        }
    }
}
