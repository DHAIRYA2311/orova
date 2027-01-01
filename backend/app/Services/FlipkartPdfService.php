<?php

namespace App\Services;

use App\Models\Order;
use App\Models\OrderDocument;
use App\Models\ProductVariant;
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Smalot\PdfParser\Parser;
use Throwable;

class FlipkartPdfService
{
    private const INDIAN_STATES = [
        'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
        'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
        'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
        'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
        'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
        'Delhi', 'New Delhi', 'Chandigarh', 'Puducherry', 'Jammu and Kashmir', 'Ladakh',
    ];

    /**
     * Extract text and parse Flipkart Shipping Label + Tax Invoice fields from raw PDF bytes.
     */
    public function parsePdf(string $rawBytes): array
    {
        $parser = new Parser();
        $pdf = $parser->parseContent($rawBytes);
        $pages = $pdf->getPages();
        $rawText = '';
        foreach ($pages as $idx => $page) {
            $rawText .= "\n--- PAGE " . ($idx + 1) . " ---\n" . $page->getText();
        }

        $cleanText = preg_replace("/\r\n?/", "\n", $rawText);
        $lines = array_values(array_filter(array_map('trim', explode("\n", $cleanText)), fn ($l) => $l !== ''));

        // 1. Tracking / AWB & Courier
        $trackingNumber = '';
        if (preg_match('/\b(FMP[A-Z]\d{7,14}|EKRT\d{6,14}|FMPC\d{7,14})\b/i', $cleanText, $m)) {
            $trackingNumber = strtoupper($m[1]);
        } elseif (preg_match('/(?:AWB|Tracking\s*(?:No|Number|ID)?)\s*[:#\-]?\s*([A-Z0-9]{8,22})/i', $cleanText, $m)) {
            $trackingNumber = strtoupper($m[1]);
        }

        $courierPartner = 'Ekart Logistics';
        if (preg_match('/\b(Delhivery|Xpressbees|Shadowfax|BlueDart|Blue Dart|Ecom Express)\b/i', $cleanText, $m)) {
            $courierPartner = ucwords(strtolower($m[1]));
        } elseif (stripos($cleanText, 'Ekart') !== false || str_starts_with($trackingNumber, 'FMP')) {
            $courierPartner = 'Ekart Logistics';
        }

        // 2. Flipkart Order ID (OD...) & Order Item ID
        $externalOrderId = '';
        if (preg_match('/\b(OD\d{14,24})\b/i', $cleanText, $m)) {
            $externalOrderId = strtoupper($m[1]);
        } elseif (preg_match('/Order\s*(?:Id|ID|No\.?|Number)\s*[:#\-]?\s*([A-Z0-9\-]{8,30})/i', $cleanText, $m)) {
            $externalOrderId = strtoupper(trim($m[1]));
        }

        $externalOrderItemId = null;
        if (preg_match('/Order\s*Item\s*ID\s*[:#\-]?\s*([A-Z0-9\-]{8,30})/i', $cleanText, $m)) {
            $externalOrderItemId = trim($m[1]);
        }

        // 3. Invoice Number & Dates
        $invoiceNumber = null;
        if (preg_match('/Invoice\s*(?:No\.?|Number|#)\s*[:\-]?\s*([A-Z0-9\/\-]{4,40})/i', $cleanText, $m)) {
            $cand = trim($m[1]);
            if (!in_array(strtolower($cand), ['date', 'value', 'amount', 'tax'], true)) {
                $invoiceNumber = $cand;
            }
        }

        $invoiceDate = null;
        if (preg_match('/Invoice\s*Date\s*[:\-]?\s*([0-9]{1,2}[\/\-\s][A-Za-z0-9]{2,9}[\/\-\s][0-9]{2,4}(?:\s*,?\s*[0-9:]{4,8}\s*(?:AM|PM)?)?)/i', $cleanText, $m)) {
            $invoiceDate = $this->safeParseDate($m[1]);
        }

        $orderDate = null;
        if (preg_match('/Order\s*Date\s*[:\-]?\s*([0-9]{1,2}[\/\-\s][A-Za-z0-9]{2,9}[\/\-\s][0-9]{2,4}(?:\s*,?\s*[0-9:]{4,8}\s*(?:AM|PM)?)?)/i', $cleanText, $m)) {
            $orderDate = $this->safeParseDate($m[1]);
        }
        if (!$orderDate && $invoiceDate) {
            $orderDate = $invoiceDate;
        }
        if (!$invoiceDate && $orderDate) {
            $invoiceDate = $orderDate;
        }

        // 4. Payment Mode (COD vs Prepaid)
        $isCod = (bool) preg_match('/\bCOD\b|Cash\s*on\s*Delivery|Collectable\s*Amount/i', $cleanText);
        if (!$isCod && preg_match('/\bPrepaid\b/i', $cleanText)) {
            $paymentMethod = 'marketplace_prepaid';
        } else {
            $paymentMethod = $isCod ? 'cod' : 'marketplace_prepaid';
        }

        // 5. Amounts (Total, Tax, Shipping)
        $totalAmount = 0.00;
        $amountPatterns = [
            '/(?:Grand\s*Total|Total\s*(?:Price|Value|Amount)|TOTAL\s*PRICE|Amount\s*Collectable)\s*[:₹Rs.\s]*([\d,]+\.?\d*)/i',
            '/\bTOTAL\b\s*(?:₹|Rs\.?)?\s*([\d,]+\.\d{2})/i',
        ];
        foreach ($amountPatterns as $pat) {
            if (preg_match_all($pat, $cleanText, $matches) && !empty($matches[1])) {
                $val = floatval(str_replace(',', '', end($matches[1])));
                if ($val > 0) {
                    $totalAmount = round($val, 2);
                    break;
                }
            }
        }

        $taxAmount = 0.00;
        if (preg_match('/(?:Total\s*Tax|IGST|CGST\s*\+?\s*SGST)\s*[:₹Rs.\s]*([\d,]+\.\d{2})/i', $cleanText, $m)) {
            $taxAmount = round(floatval(str_replace(',', '', $m[1])), 2);
        }

        $shippingCharge = 0.00;
        if (preg_match('/Shipping(?:\s*(?:and|&)?\s*Handling)?\s*(?:Charges?|Fee)\s*[:₹Rs.\s]*([\d,]+\.?\d*)/i', $cleanText, $m)) {
            $shippingCharge = round(floatval(str_replace(',', '', $m[1])), 2);
        }

        // 6. Buyer Name, Phone, Shipping Address, City, State, PIN
        $addressBlock = $this->extractBuyerAddress($lines, $cleanText);

        // 7. Auto-match SKU / Product Variants
        $matchedItems = $this->extractAndMatchItems($cleanText, $lines, $totalAmount);

        // Sum item subtotals if total wasn't cleanly matched
        if ($totalAmount <= 0 && !empty($matchedItems)) {
            $totalAmount = round(array_reduce($matchedItems, fn ($sum, $it) => $sum + ($it['unit_price'] * $it['quantity']), 0.0), 2);
        }

        // 8. Check if an order with this external_order_id or tracking_number already exists
        $existingOrder = null;
        if ($externalOrderId !== '' || $trackingNumber !== '') {
            $existingQuery = Order::query();
            $existingQuery->where(function ($q) use ($externalOrderId, $trackingNumber) {
                if ($externalOrderId !== '') {
                    $q->where('external_order_id', $externalOrderId);
                }
                if ($trackingNumber !== '') {
                    if ($externalOrderId !== '') {
                        $q->orWhere('tracking_number', $trackingNumber);
                    } else {
                        $q->where('tracking_number', $trackingNumber);
                    }
                }
            });
            $existing = $existingQuery->orderBy('id', 'desc')->first();
            if ($existing) {
                $existingOrder = [
                    'id' => $existing->id,
                    'order_number' => $existing->order_number,
                    'status' => $existing->status,
                    'external_order_id' => $existing->external_order_id,
                    'tracking_number' => $existing->tracking_number,
                    'has_flipkart_label' => (bool) $existing->has_flipkart_label,
                    'has_flipkart_invoice' => (bool) $existing->has_flipkart_invoice,
                ];
            }
        }

        return [
            'page_count' => count($pages),
            'external_order_id' => $externalOrderId,
            'external_order_item_id' => $externalOrderItemId,
            'flipkart_invoice_number' => $invoiceNumber,
            'flipkart_invoice_date' => $invoiceDate?->toIso8601String(),
            'order_date' => $orderDate?->toIso8601String(),
            'tracking_number' => $trackingNumber,
            'courier_partner' => $courierPartner,
            'payment_method' => $paymentMethod,
            'total_amount' => $totalAmount,
            'tax_amount' => $taxAmount,
            'shipping_charge' => $shippingCharge,
            'customer_name' => $addressBlock['customer_name'],
            'customer_phone' => $addressBlock['customer_phone'],
            'shipping_address' => $addressBlock['shipping_address'],
            'shipping_city' => $addressBlock['shipping_city'],
            'shipping_state' => $addressBlock['shipping_state'],
            'shipping_pincode' => $addressBlock['shipping_pincode'],
            'matched_items' => $matchedItems,
            'existing_order' => $existingOrder,
            'raw_text_preview' => mb_substr($cleanText, 0, 2600),
        ];
    }

    /**
     * Split a 1-page half-label / half-invoice (or 2-page) Flipkart PDF into lossless vector halves.
     */
    public function splitCombinedPdf(string $rawPdfBytes): array
    {
        $tmpDir = sys_get_temp_dir();
        $uid = Str::random(10);
        $inPath = $tmpDir . DIRECTORY_SEPARATOR . "fk_in_{$uid}.pdf";
        $labelPath = $tmpDir . DIRECTORY_SEPARATOR . "fk_lbl_{$uid}.pdf";
        $invoicePath = $tmpDir . DIRECTORY_SEPARATOR . "fk_inv_{$uid}.pdf";

        file_put_contents($inPath, $rawPdfBytes);

        $scriptPath = base_path('scripts/split_flipkart_pdf.py');
        $labelBytes = null;
        $invoiceBytes = null;
        $meta = ['ok' => false, 'mode' => 'combined_only'];

        try {
            if (is_file($scriptPath)) {
                $pythonBins = DIRECTORY_SEPARATOR === '\\' ? ['python', 'py'] : ['python3', 'python'];
                foreach ($pythonBins as $bin) {
                    $cmd = sprintf(
                        '%s %s %s %s %s 2>&1',
                        escapeshellcmd($bin),
                        escapeshellarg($scriptPath),
                        escapeshellarg($inPath),
                        escapeshellarg($labelPath),
                        escapeshellarg($invoicePath)
                    );
                    $output = [];
                    $exitCode = 1;
                    @exec($cmd, $output, $exitCode);
                    $joined = trim(implode("\n", $output));
                    if ($exitCode === 0 && is_file($labelPath) && is_file($invoicePath)) {
                        $labelBytes = file_get_contents($labelPath) ?: null;
                        $invoiceBytes = file_get_contents($invoicePath) ?: null;
                        $decoded = json_decode($joined, true);
                        if (is_array($decoded)) {
                            $meta = $decoded;
                        } else {
                            $meta = ['ok' => true, 'mode' => 'split'];
                        }
                        break;
                    }
                }
            }
        } catch (Throwable $e) {
            Log::warning('Flipkart PDF split fallback to combined: ' . $e->getMessage());
        } finally {
            @unlink($inPath);
            @unlink($labelPath);
            @unlink($invoicePath);
        }

        return [
            'combined_bytes' => $rawPdfBytes,
            'label_bytes' => $labelBytes,
            'invoice_bytes' => $invoiceBytes,
            'meta' => $meta,
        ];
    }

    /**
     * Save combined + split Flipkart PDFs onto an Order in MySQL (order_documents table).
     */
    public function storeOrderPdfs(
        Order $order,
        string $rawPdfBytes,
        string $originalFilename = 'flipkart-label-invoice.pdf',
        ?int $actorUserId = null
    ): array {
        $split = $this->splitCombinedPdf($rawPdfBytes);
        $baseName = pathinfo($originalFilename, PATHINFO_FILENAME) ?: ($order->external_order_id ?: $order->order_number);
        $safeBase = preg_replace('/[^A-Za-z0-9_\-]+/', '_', $baseName) ?: 'flipkart_order';

        OrderDocument::updateOrCreate(
            ['order_id' => $order->id, 'doc_type' => 'flipkart_combined'],
            [
                'file_name' => "{$safeBase}_combined.pdf",
                'mime_type' => 'application/pdf',
                'file_size' => strlen($split['combined_bytes']),
                'file_data_b64' => base64_encode($split['combined_bytes']),
                'uploaded_by' => $actorUserId,
            ]
        );

        $hasLabel = false;
        if (!empty($split['label_bytes'])) {
            OrderDocument::updateOrCreate(
                ['order_id' => $order->id, 'doc_type' => 'flipkart_label'],
                [
                    'file_name' => "{$safeBase}_shipping_label.pdf",
                    'mime_type' => 'application/pdf',
                    'file_size' => strlen($split['label_bytes']),
                    'file_data_b64' => base64_encode($split['label_bytes']),
                    'uploaded_by' => $actorUserId,
                ]
            );
            $hasLabel = true;
        }

        $hasInvoice = false;
        if (!empty($split['invoice_bytes'])) {
            OrderDocument::updateOrCreate(
                ['order_id' => $order->id, 'doc_type' => 'flipkart_invoice'],
                [
                    'file_name' => "{$safeBase}_tax_invoice.pdf",
                    'mime_type' => 'application/pdf',
                    'file_size' => strlen($split['invoice_bytes']),
                    'file_data_b64' => base64_encode($split['invoice_bytes']),
                    'uploaded_by' => $actorUserId,
                ]
            );
            $hasInvoice = true;
        }

        $order->update([
            'has_flipkart_combined' => true,
            'has_flipkart_label' => $hasLabel,
            'has_flipkart_invoice' => $hasInvoice,
        ]);

        return [
            'has_flipkart_combined' => true,
            'has_flipkart_label' => $hasLabel,
            'has_flipkart_invoice' => $hasInvoice,
            'split_meta' => $split['meta'],
        ];
    }

    private function safeParseDate(string $raw): ?Carbon
    {
        $cleaned = trim(preg_replace('/\s+/', ' ', str_replace(',', ' ', $raw)));
        if ($cleaned === '') {
            return null;
        }
        try {
            return Carbon::parse($cleaned);
        } catch (Throwable $e) {
            return null;
        }
    }

    private function extractBuyerAddress(array $lines, string $cleanText): array
    {
        $name = '';
        $phone = '';
        $addressLines = [];
        $city = '';
        $state = '';
        $pincode = '';

        // Look for first 6-digit Indian PIN code near shipping address
        $capture = false;
        $capturedLines = [];
        foreach ($lines as $line) {
            $lower = strtolower($line);
            if (!$capture && preg_match('/(?:shipping|delivery|customer)\s*address|deliver\s*to|billing\s*address/i', $line)) {
                $capture = true;
                // Check if inline text after colon
                $after = trim((string) preg_replace('/^.*?address\s*[:\-]?\s*/i', '', $line));
                if ($after !== '' && strlen($after) > 2 && stripos($after, 'address') === false) {
                    $capturedLines[] = $after;
                }
                continue;
            }
            if ($capture) {
                if (preg_match('/^(?:tax\s*invoice|sold\s*by|gstin|order\s*id|sku|hsn|description|courier|awb)/i', $lower)) {
                    break;
                }
                $capturedLines[] = $line;
                if (preg_match('/\b([1-9]\d{5})\b/', $line, $pm)) {
                    $pincode = $pm[1];
                    break;
                }
                if (count($capturedLines) >= 7) {
                    break;
                }
            }
        }

        if (!empty($capturedLines)) {
            $name = preg_replace('/^(?:name|to)\s*[:\-]?\s*/i', '', $capturedLines[0]);
            $name = trim($name);
            $addressLines = array_slice($capturedLines, 1);
        }

        if ($pincode === '' && preg_match('/\b([1-9]\d{5})\b/', $cleanText, $m)) {
            $pincode = $m[1];
        }

        $joinedBlock = implode(', ', $capturedLines) ?: $cleanText;
        foreach (self::INDIAN_STATES as $st) {
            if (preg_match('/\b' . preg_quote($st, '/') . '\b/i', $joinedBlock)) {
                $state = $st;
                break;
            }
        }

        // Try extracting city from the PIN/State line
        if (!empty($capturedLines)) {
            $lastLine = end($capturedLines);
            $cityCand = preg_replace('/\b[1-9]\d{5}\b/', '', $lastLine);
            if ($state !== '') {
                $cityCand = preg_replace('/\b' . preg_quote($state, '/') . '\b/i', '', $cityCand);
            }
            $cityCand = trim(preg_replace('/[\s,\-]+/', ' ', $cityCand), " ,-\t\n\r");
            if ($cityCand !== '' && strlen($cityCand) <= 50) {
                $city = $cityCand;
            } elseif (count($capturedLines) >= 3) {
                $prev = $capturedLines[count($capturedLines) - 2];
                $parts = array_values(array_filter(array_map('trim', explode(',', $prev))));
                if (!empty($parts)) {
                    $city = end($parts);
                }
            }
        }

        // Optional phone number if not masked
        if (preg_match('/(?:\+91[\s\-]?)?([6-9]\d{9})\b/', implode(' ', $capturedLines), $m)) {
            $phone = $m[1];
        }

        return [
            'customer_name' => $name ?: 'Flipkart Buyer',
            'customer_phone' => $phone,
            'shipping_address' => implode(', ', array_filter($addressLines)) ?: 'Flipkart Buyer Address',
            'shipping_city' => $city,
            'shipping_state' => $state,
            'shipping_pincode' => $pincode,
        ];
    }

    private function extractAndMatchItems(string $cleanText, array $lines, float $fallbackTotal): array
    {
        $variants = ProductVariant::with('product:id,name,product_code')
            ->where('is_active', true)
            ->get();

        $matched = [];
        $usedVariantIds = [];

        // 1. Direct SKU scan against active variants
        foreach ($variants as $v) {
            $sku = trim((string) $v->sku);
            if ($sku === '' || strlen($sku) < 3) {
                continue;
            }
            if (preg_match('/(?<![A-Z0-9])' . preg_quote($sku, '/') . '(?![A-Z0-9])/i', $cleanText)) {
                $qty = 1;
                // Check nearby quantity in text
                if (preg_match('/' . preg_quote($sku, '/') . '.{0,120}?\bQty\s*[:\-]?\s*(\d{1,3})\b/is', $cleanText, $qm)) {
                    $qty = max(1, intval($qm[1]));
                }
                $usedVariantIds[] = $v->id;
                $matched[] = [
                    'product_variant_id' => $v->id,
                    'sku' => $v->sku,
                    'label' => ($v->product?->name ?? 'Product') . ' — ' . $v->name,
                    'quantity' => $qty,
                    'unit_price' => floatval($v->selling_price),
                    'match_reason' => 'Exact SKU match',
                ];
            }
        }

        // 2. Fallback match by product_code or product name words if no SKU hit
        if (empty($matched)) {
            $lowerText = strtolower($cleanText);
            $bestVariant = null;
            $bestScore = 0;

            foreach ($variants as $v) {
                $score = 0;
                $pCode = strtolower(trim((string) ($v->product?->product_code ?? '')));
                $pName = strtolower(trim((string) ($v->product?->name ?? '')));
                if ($pCode !== '' && strlen($pCode) >= 3 && str_contains($lowerText, $pCode)) {
                    $score += 50;
                }
                if ($pName !== '') {
                    $words = array_filter(preg_split('/\s+/', $pName), fn ($w) => strlen($w) >= 4);
                    foreach ($words as $w) {
                        if (str_contains($lowerText, $w)) {
                            $score += 15;
                        }
                    }
                }
                if ($v->weight_grams && preg_match('/\b' . intval($v->weight_grams) . '\s*g\b/i', $cleanText)) {
                    $score += 12;
                }
                if ($score > $bestScore) {
                    $bestScore = $score;
                    $bestVariant = $v;
                }
            }

            if ($bestVariant && $bestScore >= 15) {
                $qty = 1;
                if (preg_match('/\bQty\s*[:\-]?\s*(\d{1,3})\b/i', $cleanText, $qm)) {
                    $qty = max(1, intval($qm[1]));
                }
                $unitPrice = $fallbackTotal > 0 ? round($fallbackTotal / $qty, 2) : floatval($bestVariant->selling_price);
                $matched[] = [
                    'product_variant_id' => $bestVariant->id,
                    'sku' => $bestVariant->sku,
                    'label' => ($bestVariant->product?->name ?? 'Product') . ' — ' . $bestVariant->name,
                    'quantity' => $qty,
                    'unit_price' => $unitPrice,
                    'match_reason' => 'Name / Weight match',
                ];
            }
        }

        // Adjust single-item price if Flipkart PDF total was detected and unit_price differs only slightly
        if (count($matched) === 1 && $fallbackTotal > 0 && $matched[0]['quantity'] > 0) {
            $matched[0]['unit_price'] = round($fallbackTotal / $matched[0]['quantity'], 2);
        }

        return $matched;
    }
}
