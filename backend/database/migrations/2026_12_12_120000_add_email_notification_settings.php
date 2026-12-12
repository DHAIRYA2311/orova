<?php

use App\Models\Setting;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        $defaults = [
            'mail_enabled' => '1',
            'mail_mailer' => 'log',
            'mail_host' => '',
            'mail_port' => '587',
            'mail_encryption' => 'tls',
            'mail_username' => '',
            'mail_password' => '',
            'mail_from_address' => 'care@orovafoods.com',
            'mail_from_name' => '',
            'notify_customer_welcome' => '1',
            'notify_order_placed' => '1',
            'notify_order_confirmed' => '1',
            'notify_order_delivered' => '1',
        ];

        foreach ($defaults as $key => $value) {
            $type = str_starts_with($key, 'mail_enabled') || str_starts_with($key, 'notify_')
                ? 'boolean'
                : 'string';

            Setting::firstOrCreate(
                ['key' => $key],
                [
                    'value' => $value,
                    'type' => $type,
                    'group' => 'email',
                ]
            );
        }
    }

    public function down(): void
    {
        Setting::where('group', 'email')->delete();
    }
};
