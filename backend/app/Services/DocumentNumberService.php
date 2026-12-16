<?php

namespace App\Services;

use App\Models\Order;
use App\Models\Product;
use App\Models\ProductionBatch;
use App\Models\ProductVariant;
use App\Models\RawMaterial;
use App\Models\Setting;
use App\Models\User;
use App\Models\WholesaleInquiry;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class DocumentNumberService
{
    public const DEFAULTS = [
        'id_brand_code' => 'ORO',
        'order_id_pattern' => 'ORD{YYYY}{DD}{MM}{ALNUM4}',
        'customer_id_pattern' => 'ORO-CUS-{YYYY}{MM}-{SEQ4}',
        'batch_id_pattern' => '{BRAND}-{PROD}-{VAR}-{DDMMYYYY}-{RAND3}',
        'invoice_id_pattern' => '{INV_PREFIX}{SEQ4}{FISCAL}',
        'product_code_pattern' => '{BRAND}-{PROD}',
        'sku_pattern' => '{BRAND}-{PROD}-{WEIGHT}G-{ALNUM4}',
        'shipment_id_pattern' => 'SHP-{YYYY}{MM}{DD}-{ALNUM4}',
        'inquiry_id_pattern' => '{BRAND}-B2B-{YYYY}{MM}-{SEQ4}',
    ];

    /**
     * Common botanical / ingredient abbreviations for OROVA dehydrated products.
     */
    private const PRODUCT_ABBR_MAP = [
        'beetroot' => 'BT',
        'beet root' => 'BT',
        'mango' => 'MG',
        'tomato' => 'TM',
        'spinach' => 'SP',
        'onion' => 'ON',
        'garlic' => 'GR',
        'turmeric' => 'TR',
        'ginger' => 'GN',
        'carrot' => 'CR',
        'potato' => 'PT',
        'sweet potato' => 'SPT',
        'banana' => 'BN',
        'strawberry' => 'SB',
        'apple' => 'AP',
        'pineapple' => 'PA',
        'orange' => 'OR',
        'lemon' => 'LM',
        'moringa' => 'MR',
        'curry leaf' => 'CL',
        'curry leaves' => 'CL',
        'coriander' => 'CO',
        'mint' => 'MN',
        'chilli' => 'CH',
        'chili' => 'CH',
        'papaya' => 'PP',
        'pumpkin' => 'PK',
        'mushroom' => 'MS',
        'broccoli' => 'BR',
        'cabbage' => 'CB',
        'ashwagandha' => 'AW',
        'amla' => 'AM',
        'hibiscus' => 'HB',
        'rose' => 'RS',
    ];

    public static function getBrandCode(?string $override = null): string
    {
        $raw = $override ?? (string) Setting::get('id_brand_code', self::DEFAULTS['id_brand_code']);
        $clean = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', trim($raw)));
        return $clean !== '' ? substr($clean, 0, 6) : 'ORO';
    }

    public static function getPattern(string $key, ?string $override = null): string
    {
        if ($override !== null && trim($override) !== '') {
            return trim($override);
        }

        $default = self::DEFAULTS[$key] ?? '{BRAND}-{ALNUM4}';
        $stored = (string) Setting::get($key, $default);
        return trim($stored) !== '' ? trim($stored) : $default;
    }

    /**
     * Derive a concise uppercase product token (e.g. Beetroot -> BT).
     */
    public static function deriveProductToken(?string $nameOrCode): string
    {
        $raw = trim((string) $nameOrCode);
        if ($raw === '') {
            return 'PRD';
        }

        // If given an existing code like "ORO-BT" or "BT", extract the short suffix
        if (str_contains($raw, '-')) {
            $parts = array_values(array_filter(explode('-', strtoupper($raw))));
            if (count($parts) >= 2 && strlen($parts[0]) <= 4) {
                $candidate = preg_replace('/[^A-Z0-9]/', '', $parts[1]);
                if ($candidate !== '') {
                    return substr($candidate, 0, 4);
                }
            }
        }

        $lower = strtolower(preg_replace('/[^a-zA-Z0-9\s]/', ' ', $raw));
        $lower = preg_replace('/\s+/', ' ', trim($lower));

        // Exact map or substring match for canonical vegetables/fruits
        if (isset(self::PRODUCT_ABBR_MAP[$lower])) {
            return self::PRODUCT_ABBR_MAP[$lower];
        }
        foreach (self::PRODUCT_ABBR_MAP as $keyword => $abbr) {
            if (str_contains($lower, $keyword)) {
                return $abbr;
            }
        }

        // Multi-word initials (e.g. "Red Onion" -> "RO", "Green Chilli Powder" -> "GC")
        $words = array_values(array_filter(explode(' ', $lower), function ($w) {
            return !in_array($w, ['dehydrated', 'powder', 'flakes', 'slices', 'granules', 'organic', 'pure', 'orova'], true);
        }));
        if (count($words) >= 2) {
            return strtoupper(substr($words[0], 0, 1) . substr($words[1], 0, 1));
        }

        // Single word: first letter + next distinctive consonant/letter -> 2 chars (or 3 if short)
        $word = strtoupper(preg_replace('/[^A-Z0-9]/i', '', $words[0] ?? $lower));
        if (strlen($word) <= 3) {
            return $word !== '' ? $word : 'PRD';
        }

        $consonants = preg_replace('/[AEIOU]/', '', substr($word, 1));
        if (strlen($consonants) >= 1) {
            return substr($word, 0, 1) . substr($consonants, 0, 1);
        }

        return substr($word, 0, 2);
    }

    /**
     * Derive a concise uppercase variant token (e.g. "100g Pouch" -> "100G", "Powder" -> "PWD").
     */
    public static function deriveVariantToken(?ProductVariant $variant = null, ?string $fallbackName = null, ?int $weightGrams = null): string
    {
        if ($variant) {
            if (!empty($variant->weight_grams)) {
                return ((int) $variant->weight_grams) . 'G';
            }
            $fallbackName = $variant->name ?? $variant->variant_name ?? $fallbackName;
        }

        if ($weightGrams !== null && $weightGrams > 0) {
            return $weightGrams . 'G';
        }

        $name = trim((string) $fallbackName);
        if ($name === '') {
            return '';
        }

        // Extract weight pattern like "100g", "250 g", "1kg"
        if (preg_match('/(\d+\s*(?:kg|g|gm|ml|l))/i', $name, $m)) {
            $clean = strtoupper(preg_replace('/\s+/', '', $m[1]));
            return str_replace('GM', 'G', $clean);
        }

        $clean = strtoupper(preg_replace('/[^A-Z0-9]/i', '', $name));
        return $clean !== '' ? substr($clean, 0, 4) : '';
    }

    public static function generateAlnum(int $length = 4): string
    {
        // Avoid ambiguous 0/O and 1/I characters for crisp labels & thermal slips
        $alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
        $max = strlen($alphabet) - 1;
        $out = '';
        for ($i = 0; $i < $length; $i++) {
            $out .= $alphabet[random_int(0, $max)];
        }
        return $out;
    }

    public static function generateNumeric(int $length = 3): string
    {
        $max = (10 ** $length) - 1;
        return str_pad((string) random_int(1, $max), $length, '0', STR_PAD_LEFT);
    }

    /**
     * Render any pattern string with the provided token context.
     */
    public static function renderPattern(string $pattern, array $context = []): string
    {
        $date = $context['date'] ?? now();
        if (!$date instanceof Carbon) {
            $date = Carbon::parse((string) $date);
        }

        $brand = self::getBrandCode($context['brand'] ?? null);
        $seqNum = (int) ($context['seq'] ?? 1);
        $seq4 = str_pad((string) $seqNum, 4, '0', STR_PAD_LEFT);
        $seq3 = str_pad((string) $seqNum, 3, '0', STR_PAD_LEFT);

        $invPrefix = strtoupper(trim((string) ($context['inv_prefix'] ?? Setting::get('invoice_prefix', 'ORO-INV-'))));
        $fiscal = trim((string) ($context['fiscal'] ?? Setting::get('invoice_fiscal_suffix', '/2026-27')));

        $replacements = [
            '{BRAND}' => $brand,
            '{PREFIX}' => $context['prefix'] ?? $brand,
            '{INV_PREFIX}' => $invPrefix !== '' ? $invPrefix : $brand . '-INV-',
            '{FISCAL}' => $fiscal !== '' ? $fiscal : '/' . $date->format('Y') . '-' . $date->copy()->addYear()->format('y'),
            '{YYYY}' => $date->format('Y'),
            '{YY}' => $date->format('y'),
            '{MM}' => $date->format('m'),
            '{DD}' => $date->format('d'),
            '{DDMMYYYY}' => $date->format('dmY'),
            '{YYYYDDMM}' => $date->format('Ydm'),
            '{YYYYMMDD}' => $date->format('Ymd'),
            '{YYYYMM}' => $date->format('Ym'),
            '{PROD}' => strtoupper((string) ($context['prod'] ?? 'PRD')),
            '{PROD_FULL}' => strtoupper(preg_replace('/[^A-Z0-9]/i', '', (string) ($context['prod_full'] ?? 'PRODUCT'))),
            '{VAR}' => strtoupper((string) ($context['var'] ?? '')),
            '{WEIGHT}' => (string) ($context['weight'] ?? ''),
            '{SEQ}' => (string) $seqNum,
            '{SEQ3}' => $seq3,
            '{SEQ4}' => $seq4,
            '{RAND3}' => $context['rand3'] ?? self::generateNumeric(3),
            '{RAND4}' => $context['rand4'] ?? self::generateNumeric(4),
            '{ALNUM3}' => $context['alnum3'] ?? self::generateAlnum(3),
            '{ALNUM4}' => $context['alnum4'] ?? self::generateAlnum(4),
            '{ALNUM6}' => $context['alnum6'] ?? self::generateAlnum(6),
        ];

        $rendered = strtr($pattern, $replacements);

        // Collapse empty optional tokens cleanly (e.g. {PROD}-{VAR}-{DDMMYYYY} when {VAR} is "")
        $rendered = preg_replace('/-+/', '-', $rendered);
        $rendered = preg_replace('/\/+/', '/', $rendered);
        $rendered = trim((string) $rendered, '-/');

        return strtoupper($rendered);
    }

    /**
     * Ensure rendered ID is unique against a given table/column.
     */
    private static function generateUnique(string $pattern, array $context, string $table, string $column, int $maxAttempts = 25): string
    {
        for ($attempt = 0; $attempt < $maxAttempts; $attempt++) {
            $ctx = $context;
            unset($ctx['alnum3'], $ctx['alnum4'], $ctx['alnum6'], $ctx['rand3'], $ctx['rand4']);
            $candidate = self::renderPattern($pattern, $ctx);

            if (!Schema::hasTable($table) || !Schema::hasColumn($table, $column)) {
                return $candidate;
            }

            $exists = DB::table($table)->where($column, $candidate)->exists();
            if (!$exists) {
                return $candidate;
            }

            // If pattern had only {SEQ*} without random tokens, bump sequence to resolve collision
            if (str_contains($pattern, '{SEQ')) {
                $context['seq'] = ((int) ($context['seq'] ?? 1)) + 1;
            }
        }

        // Guaranteed unique fallback suffix
        return self::renderPattern($pattern, $context) . '-' . self::generateAlnum(3);
    }

    public static function generateOrderNumber(?\DateTimeInterface $date = null): string
    {
        $pattern = self::getPattern('order_id_pattern');
        $seq = self::nextSequenceForTable('orders', 'id');
        return self::generateUnique(
            $pattern,
            ['date' => $date ? Carbon::instance($date) : now(), 'seq' => $seq],
            'orders',
            'order_number'
        );
    }

    public static function generateCustomerCode(?\DateTimeInterface $date = null): string
    {
        $pattern = self::getPattern('customer_id_pattern');
        $seq = self::nextSequenceFromColumn('users', 'customer_code', 'id');

        return self::generateUnique(
            $pattern,
            ['date' => $date ? Carbon::instance($date) : now(), 'seq' => $seq],
            'users',
            'customer_code'
        );
    }

    /**
     * Generate deterministic customer code for guest buyers based on normalized phone/email.
     */
    public static function generateGuestCustomerCode(string $identifier, ?\DateTimeInterface $date = null): string
    {
        $brand = self::getBrandCode();
        $dateObj = $date ? Carbon::instance($date) : now();
        $hash = strtoupper(substr(md5($identifier), 0, 4));
        return "{$brand}-GST-{$dateObj->format('Ym')}-{$hash}";
    }

    public static function generateBatchCode(
        ?Product $product = null,
        ?ProductVariant $variant = null,
        ?string $mfdDate = null,
        ?int $sequenceHint = null
    ): string {
        $pattern = self::getPattern('batch_id_pattern');
        $date = $mfdDate ? Carbon::parse($mfdDate) : now();

        $prodToken = self::deriveProductToken($product?->name ?? $product?->product_code ?? 'PRD');
        $varToken = self::deriveVariantToken($variant);

        // Next sequential or 3-digit series if pattern uses {SEQ*} vs random 3-digit {RAND3}
        $seq = $sequenceHint ?? self::nextSequenceForTable('production_batches', 'id');

        return self::generateUnique(
            $pattern,
            [
                'date' => $date,
                'prod' => $prodToken,
                'prod_full' => $product?->name ?? 'PRODUCT',
                'var' => $varToken,
                'weight' => $variant?->weight_grams ?? '',
                'seq' => $seq,
            ],
            'production_batches',
            'batch_code'
        );
    }

    /**
     * Generate a unique batch code per raw-material stream using the System Settings batch pattern.
     */
    public static function generateStreamBatchCode(
        ?Product $product = null,
        ?RawMaterial $rawMaterial = null,
        ?string $mfdDate = null,
        array $excludeCodes = [],
        ?int $sequenceHint = null
    ): string {
        $pattern = self::getPattern('batch_id_pattern');
        $date = $mfdDate ? Carbon::parse($mfdDate) : now();

        $tokenSource = $rawMaterial?->name ?: ($product?->name ?? $product?->product_code ?? 'PRD');
        $prodToken = self::deriveProductToken($product?->product_code ?: $product?->name ?: $rawMaterial?->name ?: 'PRD');
        // Distinguish raw material if product token would collide cleanly
        if ($rawMaterial && !$product) {
            $prodToken = self::deriveProductToken($rawMaterial->name);
        }

        $seq = $sequenceHint ?? self::nextSequenceForTable('production_batch_items', 'id');

        for ($attempt = 0; $attempt < 30; $attempt++) {
            $candidate = self::renderPattern($pattern, [
                'date' => $date,
                'prod' => $prodToken,
                'prod_full' => $product?->name ?? $tokenSource,
                'var' => '',
                'weight' => '',
                'seq' => $seq + $attempt,
            ]);

            $taken = in_array($candidate, $excludeCodes, true)
                || (Schema::hasTable('production_batch_items') && Schema::hasColumn('production_batch_items', 'batch_code')
                    && DB::table('production_batch_items')->where('batch_code', $candidate)->exists())
                || (Schema::hasTable('production_batches')
                    && DB::table('production_batches')->where('batch_code', $candidate)->exists());

            if (!$taken) {
                return $candidate;
            }
        }

        return self::renderPattern($pattern, [
            'date' => $date,
            'prod' => $prodToken,
            'prod_full' => $product?->name ?? $tokenSource,
            'seq' => $seq,
        ]) . '-' . self::generateAlnum(3);
    }

    /**
     * Generate a distinct chamber run ID when multiple raw-material streams share one dehydrator cycle.
     */
    public static function generateRunCode(?string $mfdDate = null): string
    {
        $brand = self::getBrandCode();
        $date = $mfdDate ? Carbon::parse($mfdDate) : now();
        $seq = self::nextSequenceForTable('production_batches', 'id');

        return self::generateUnique(
            "{$brand}-RUN-{DDMMYYYY}-{RAND3}",
            ['date' => $date, 'seq' => $seq],
            'production_batches',
            'batch_code'
        );
    }

    public static function generateInvoiceNumber(?Order $order = null): string
    {
        if ($order && !empty($order->invoice_number)) {
            return $order->invoice_number;
        }

        $pattern = self::getPattern('invoice_id_pattern');
        $nextSeq = max(1, (int) Setting::get('invoice_next_seq', 1));

        $generated = self::generateUnique(
            $pattern,
            [
                'date' => $order?->created_at ?? now(),
                'seq' => $nextSeq,
            ],
            'orders',
            'invoice_number'
        );

        Setting::set('invoice_next_seq', (string) ($nextSeq + 1), 'invoice');

        return $generated;
    }

    public static function generateProductCode(string $productName): string
    {
        $pattern = self::getPattern('product_code_pattern');
        $prodToken = self::deriveProductToken($productName);
        $seq = self::nextSequenceForTable('products', 'id');

        return self::generateUnique(
            $pattern,
            [
                'prod' => $prodToken,
                'prod_full' => $productName,
                'seq' => $seq,
            ],
            'products',
            'product_code'
        );
    }

    public static function generateSku(Product $product, int $weightGrams = 100, ?string $variantName = null): string
    {
        $pattern = self::getPattern('sku_pattern');
        $prodToken = self::deriveProductToken($product->product_code ?: $product->name);
        $varToken = self::deriveVariantToken(null, $variantName, $weightGrams);
        $seq = self::nextSequenceForTable('product_variants', 'id');

        return self::generateUnique(
            $pattern,
            [
                'prod' => $prodToken,
                'prod_full' => $product->name,
                'var' => $varToken,
                'weight' => (string) $weightGrams,
                'seq' => $seq,
            ],
            'product_variants',
            'sku'
        );
    }

    public static function generateShipmentId(?\DateTimeInterface $date = null): string
    {
        $pattern = self::getPattern('shipment_id_pattern');
        $seq = self::nextSequenceForTable('orders', 'id');

        return self::generateUnique(
            $pattern,
            ['date' => $date ? Carbon::instance($date) : now(), 'seq' => $seq],
            'orders',
            'tracking_number'
        );
    }

    public static function generateInquiryCode(?\DateTimeInterface $date = null): string
    {
        $pattern = self::getPattern('inquiry_id_pattern');
        $seq = self::nextSequenceForTable('wholesale_inquiries', 'id');

        return self::generateUnique(
            $pattern,
            ['date' => $date ? Carbon::instance($date) : now(), 'seq' => $seq],
            'wholesale_inquiries',
            'inquiry_code'
        );
    }

    /**
     * Produce sample formatted IDs for live preview inside System Settings.
     */
    public static function previewAllFormats(array $overrides = []): array
    {
        $brand = self::getBrandCode($overrides['id_brand_code'] ?? null);
        $sampleDate = Carbon::now();
        $batchDate = Carbon::createFromDate(2026, 10, 20);

        return [
            'order_id' => self::renderPattern(
                self::getPattern('order_id_pattern', $overrides['order_id_pattern'] ?? null),
                ['brand' => $brand, 'date' => $sampleDate, 'seq' => 42, 'alnum4' => 'A7K9', 'rand4' => '4821']
            ),
            'customer_id' => self::renderPattern(
                self::getPattern('customer_id_pattern', $overrides['customer_id_pattern'] ?? null),
                ['brand' => $brand, 'date' => $sampleDate, 'seq' => 18, 'alnum4' => 'C9M2', 'rand4' => '1084']
            ),
            'batch_no_base' => self::renderPattern(
                self::getPattern('batch_id_pattern', $overrides['batch_id_pattern'] ?? null),
                ['brand' => $brand, 'date' => $batchDate, 'prod' => 'BT', 'prod_full' => 'BEETROOT', 'var' => '', 'rand3' => '002', 'seq' => 2, 'alnum3' => 'B4K']
            ),
            'batch_no_variant' => self::renderPattern(
                self::getPattern('batch_id_pattern', $overrides['batch_id_pattern'] ?? null),
                ['brand' => $brand, 'date' => $batchDate, 'prod' => 'BT', 'prod_full' => 'BEETROOT', 'var' => '100G', 'weight' => '100', 'rand3' => '007', 'seq' => 7, 'alnum3' => 'V9P']
            ),
            'invoice_no' => self::renderPattern(
                self::getPattern('invoice_id_pattern', $overrides['invoice_id_pattern'] ?? null),
                [
                    'brand' => $brand,
                    'date' => $sampleDate,
                    'seq' => max(1, (int) ($overrides['invoice_next_seq'] ?? Setting::get('invoice_next_seq', 1))),
                    'inv_prefix' => $overrides['invoice_prefix'] ?? Setting::get('invoice_prefix', 'ORO-INV-'),
                    'fiscal' => $overrides['invoice_fiscal_suffix'] ?? Setting::get('invoice_fiscal_suffix', '/2026-27'),
                ]
            ),
            'product_code' => self::renderPattern(
                self::getPattern('product_code_pattern', $overrides['product_code_pattern'] ?? null),
                ['brand' => $brand, 'date' => $sampleDate, 'prod' => 'BT', 'prod_full' => 'BEETROOT', 'seq' => 12]
            ),
            'sku' => self::renderPattern(
                self::getPattern('sku_pattern', $overrides['sku_pattern'] ?? null),
                ['brand' => $brand, 'date' => $sampleDate, 'prod' => 'BT', 'prod_full' => 'BEETROOT', 'var' => '100G', 'weight' => '100', 'alnum4' => 'X4M8', 'seq' => 12]
            ),
            'shipment_id' => self::renderPattern(
                self::getPattern('shipment_id_pattern', $overrides['shipment_id_pattern'] ?? null),
                ['brand' => $brand, 'date' => $sampleDate, 'alnum4' => 'S9P2', 'seq' => 27]
            ),
            'inquiry_id' => self::renderPattern(
                self::getPattern('inquiry_id_pattern', $overrides['inquiry_id_pattern'] ?? null),
                ['brand' => $brand, 'date' => $sampleDate, 'seq' => 5, 'alnum4' => 'W3Q8']
            ),
        ];
    }

    private static function nextSequenceForTable(string $table, string $idColumn = 'id'): int
    {
        if (!Schema::hasTable($table)) {
            return 1;
        }
        $max = (int) DB::table($table)->max($idColumn);
        return $max + 1;
    }

    private static function nextSequenceFromColumn(string $table, string $codeColumn, string $idColumn): int
    {
        if (!Schema::hasTable($table) || !Schema::hasColumn($table, $codeColumn)) {
            return 1;
        }
        $count = (int) DB::table($table)->whereNotNull($codeColumn)->count();
        $maxId = (int) DB::table($table)->max($idColumn);
        return max($count, $maxId) + 1;
    }
}
