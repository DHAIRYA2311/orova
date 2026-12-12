<?php

use App\Models\Setting;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        // Parcel delivery model does not accept COD; enable WhatsApp booking notice until online QR/PG is turned on
        Setting::set('enable_cod', false, 'storefront', 'boolean');
        Setting::set('checkout_booking_paused', true, 'storefront', 'boolean');
        Setting::set(
            'checkout_paused_message',
            'Currently we are not accepting payments online or booking directly here. Kindly WhatsApp us on the number below to confirm and book your parcel order.',
            'storefront',
            'text'
        );

        if (Setting::get('static_qr_url') === null) {
            Setting::set('static_qr_url', '', 'bank', 'string');
        }
    }

    public function down(): void
    {
        Setting::whereIn('key', ['checkout_booking_paused', 'checkout_paused_message', 'static_qr_url'])->delete();
    }
};
