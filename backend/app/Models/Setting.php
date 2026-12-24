<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class Setting extends Model
{
    use HasFactory;

    protected $fillable = [
        'key',
        'value',
        'group',
        'type',
    ];

    /**
     * Get typed value of a setting.
     */
    public function getCastedValueAttribute()
    {
        if ($this->value === null) {
            return null;
        }

        return match ($this->type) {
            'boolean' => filter_var($this->value, FILTER_VALIDATE_BOOLEAN),
            'number', 'integer' => is_numeric($this->value) ? ($this->value + 0) : 0,
            'float' => (float) $this->value,
            'json', 'array' => json_decode($this->value, true) ?? [],
            default => (string) $this->value,
        };
    }

    private static ?array $memoizedAll = null;

    public static function flushCache(): void
    {
        static::$memoizedAll = null;
        try {
            Cache::store('file')->forget('orova_settings_kv');
            Cache::store('file')->forget('orova_public_settings_payload');
        } catch (\Throwable $e) {
        }
    }

    /**
     * Get a setting by key with optional fallback.
     */
    public static function get(string $key, mixed $default = null): mixed
    {
        $all = static::getAllKeyValue();
        return array_key_exists($key, $all) ? $all[$key] : $default;
    }

    /**
     * Set a setting value by key.
     */
    public static function set(string $key, mixed $value, string $group = 'general', ?string $type = null): static
    {
        if ($type === null) {
            if (is_bool($value)) {
                $type = 'boolean';
            } elseif (is_int($value) || is_float($value)) {
                $type = 'number';
            } elseif (is_array($value)) {
                $type = 'json';
            } else {
                $type = 'string';
            }
        }

        $rawVal = match ($type) {
            'boolean' => $value ? '1' : '0',
            'json', 'array' => json_encode($value),
            default => (string) $value,
        };

        $model = static::updateOrCreate(
            ['key' => $key],
            [
                'value' => $rawVal,
                'group' => $group,
                'type' => $type,
            ]
        );
        static::flushCache();
        return $model;
    }

    /**
     * Set many settings in one pass.
     */
    public static function setMany(array $settings, string $group = 'general'): void
    {
        foreach ($settings as $key => $value) {
            static::set($key, $value, $group);
        }
        static::flushCache();
    }

    /**
     * Get all settings as flat associative array [key => value].
     */
    public static function getAllKeyValue(): array
    {
        if (static::$memoizedAll !== null) {
            return static::$memoizedAll;
        }

        try {
            static::$memoizedAll = Cache::store('file')->remember('orova_settings_kv', 300, function () {
                return static::all()->mapWithKeys(function ($setting) {
                    return [$setting->key => $setting->casted_value];
                })->toArray();
            });
            return static::$memoizedAll;
        } catch (\Throwable $e) {
            return static::all()->mapWithKeys(function ($setting) {
                return [$setting->key => $setting->casted_value];
            })->toArray();
        }
    }

    /**
     * Get settings grouped by group.
     */
    public static function getGrouped(): array
    {
        return static::all()->groupBy('group')->map(function ($items) {
            return $items->mapWithKeys(function ($setting) {
                return [$setting->key => $setting->casted_value];
            });
        })->toArray();
    }

    /**
     * Resolve Legal / Company display name from Brand Settings,
     * falling back to Brand Name or Support Email if unset.
     */
    public static function getBrandDisplayName(): string
    {
        $legal = trim((string) static::get('legal_name', ''));
        if ($legal !== '') {
            return $legal;
        }
        $brand = trim((string) static::get('brand_name', ''));
        if ($brand !== '') {
            return $brand;
        }
        $email = trim((string) static::get('support_email', ''));
        return $email !== '' ? $email : 'OROVA';
    }

    /**
     * Resolve Short Brand Name from Brand Settings,
     * falling back to Support Email if unset.
     */
    public static function getShortBrandName(): string
    {
        $brand = trim((string) static::get('brand_name', ''));
        if ($brand !== '') {
            return $brand;
        }
        $email = trim((string) static::get('support_email', ''));
        return $email !== '' ? $email : 'OROVA';
    }

    /**
     * Canonical configured Brand, Contact, Facility & Statutory Profile.
     * Always returns exact Settings values without injecting dummy contact strings.
     */
    public static function getBrandProfile(?array $all = null): array
    {
        $all ??= static::getAllKeyValue();

        $brandName = trim((string) ($all['brand_name'] ?? ''));
        $legalName = trim((string) ($all['legal_name'] ?? ''));
        $supportEmail = trim((string) ($all['support_email'] ?? ''));
        $accountsEmail = trim((string) ($all['accounts_email'] ?? ''));
        $supportPhone = trim((string) ($all['support_phone'] ?? ''));
        $whatsapp = trim((string) ($all['whatsapp_number'] ?? ''));
        $facility = trim((string) ($all['facility_address'] ?? ''));
        $city = trim((string) ($all['city'] ?? ''));
        $state = trim((string) ($all['state'] ?? ''));
        $stateCode = trim((string) ($all['state_code'] ?? ''));
        $pincode = trim((string) ($all['pincode'] ?? ''));
        $country = trim((string) ($all['country'] ?? ''));

        $statePin = trim($state . ($pincode !== '' ? " - {$pincode}" : ''), ' -');
        $fullAddress = implode(', ', array_filter([$facility, $city, $statePin, $country]));

        $resolvedBrand = $brandName !== '' ? $brandName : ($supportEmail !== '' ? $supportEmail : 'OROVA');
        $resolvedLegal = $legalName !== '' ? $legalName : $resolvedBrand;

        return [
            'brand_name' => $resolvedBrand,
            'legal_name' => $resolvedLegal,
            'brand_tagline' => trim((string) ($all['brand_tagline'] ?? '')),
            'logo_url' => trim((string) ($all['logo_url'] ?? '')),
            'support_email' => $supportEmail,
            'accounts_email' => $accountsEmail,
            'support_phone' => $supportPhone,
            'whatsapp_number' => $whatsapp,
            'facility_address' => $facility,
            'city' => $city,
            'state' => $state,
            'state_code' => $stateCode,
            'pincode' => $pincode,
            'country' => $country,
            'full_address' => $fullAddress,
            'gstin' => trim((string) ($all['gstin'] ?? '')),
            'pan_number' => trim((string) ($all['pan_number'] ?? '')),
            'fssai_license_number' => trim((string) ($all['fssai_license_number'] ?? '')),
            'bank_upi_id' => trim((string) ($all['bank_upi_id'] ?? '')),
        ];
    }
}
