<?php

use App\Models\Setting;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        $legacyValues = [
            'OROVA Artisanal Foods Pvt. Ltd.',
            'OROVA Artisanal Foods Pvt Ltd',
            'For OROVA Artisanal Foods Pvt. Ltd.',
            'OROVA Artisanal Foods',
        ];

        $keys = ['legal_name', 'authorized_signatory', 'bank_account_name', 'mail_from_name'];

        foreach ($keys as $key) {
            $setting = Setting::where('key', $key)->first();
            if ($setting && in_array(trim((string) $setting->value), $legacyValues, true)) {
                $setting->value = '';
                $setting->save();
            }
        }
    }

    public function down(): void
    {
        // Non-destructive normalization
    }
};
