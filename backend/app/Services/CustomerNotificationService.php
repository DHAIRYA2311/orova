<?php

namespace App\Services;

use App\Models\Order;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class CustomerNotificationService
{
    /**
     * Apply SMTP / Mailer runtime settings from System Settings (and optional unsaved overrides).
     */
    public static function applyRuntimeMailConfig(array $overrides = []): array
    {
        $all = array_merge(Setting::getAllKeyValue(), $overrides);

        $mailer = strtolower(trim((string) ($all['mail_mailer'] ?? config('mail.default', 'log'))));
        if (!in_array($mailer, ['smtp', 'log', 'sendmail'], true)) {
            $mailer = 'log';
        }

        $host = trim((string) ($all['mail_host'] ?? ''));
        $port = (int) ($all['mail_port'] ?? 587);
        $encryption = strtolower(trim((string) ($all['mail_encryption'] ?? 'tls')));
        $username = trim((string) ($all['mail_username'] ?? ''));
        $password = (string) ($all['mail_password'] ?? '');
        $fromAddress = trim((string) ($all['mail_from_address'] ?? ''));
        $fromName = trim((string) ($all['mail_from_name'] ?? ''));

        if ($fromAddress === '') {
            $fromAddress = trim((string) ($all['support_email'] ?? ''));
            if ($fromAddress === '') {
                $fromAddress = (string) config('mail.from.address', 'hello@example.com');
            }
        }
        if ($fromName === '') {
            $fromName = trim((string) ($all['legal_name'] ?? ''))
                ?: trim((string) ($all['brand_name'] ?? ''))
                ?: $fromAddress;
        }

        // Fallback safely to log driver if SMTP is selected without a host
        $effectiveMailer = ($mailer === 'smtp' && $host === '') ? 'log' : $mailer;

        Config::set('mail.default', $effectiveMailer);
        Config::set('mail.from.address', $fromAddress);
        Config::set('mail.from.name', $fromName);

        if ($mailer === 'smtp') {
            $scheme = match ($encryption) {
                'ssl', 'smtps' => 'smtps',
                default => null,
            };

            Config::set('mail.mailers.smtp.host', $host);
            Config::set('mail.mailers.smtp.port', $port ?: 587);
            Config::set('mail.mailers.smtp.username', $username !== '' ? $username : null);
            Config::set('mail.mailers.smtp.password', $password !== '' ? $password : null);
            Config::set('mail.mailers.smtp.scheme', $scheme);
            Config::set('mail.mailers.smtp.timeout', 15);
        }

        // Purge cached Symfony transports so runtime changes apply immediately
        try {
            Mail::purge($effectiveMailer);
            Mail::purge('smtp');
        } catch (Throwable $e) {
            // Ignore purge issues if mailer hasn't been resolved yet
        }

        return [
            'configured_mailer' => $mailer,
            'effective_mailer' => $effectiveMailer,
            'host' => $host,
            'port' => $port ?: 587,
            'from_address' => $fromAddress,
            'from_name' => $fromName,
            'settings' => $all,
        ];
    }

    /**
     * Send a test email from System Settings and return detailed diagnostics.
     */
    public static function sendTestEmail(string $toEmail, array $overrides = []): array
    {
        $cfg = self::applyRuntimeMailConfig($overrides);
        $settings = $cfg['settings'];
        $brandName = $settings['brand_name'] ?? 'OROVA';
        $frontendUrl = rtrim((string) config('app.frontend_url', env('FRONTEND_URL', 'http://localhost:5173')), '/');

        if ($cfg['configured_mailer'] === 'smtp' && $cfg['host'] === '') {
            return [
                'success' => false,
                'message' => 'SMTP Host is empty. Enter your SMTP host (e.g. smtp.gmail.com) or switch Mailer to "Log Driver" for local testing.',
            ];
        }

        $bodyHtml = '
            <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#292929;">
              Hello from <strong>' . e($brandName) . '</strong>,
            </p>
            <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4a4a4a;">
              This is a live configuration verification email from your OROVA System Settings panel. Your outbound customer notification transport is working properly!
            </p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5EFE5;border:1px solid #e6dac8;border-radius:10px;margin:18px 0;">
              <tr>
                <td style="padding:14px 16px;font-size:12px;color:#292929;line-height:1.7;">
                  <div><strong>Active Mailer:</strong> ' . e(strtoupper($cfg['effective_mailer'])) . '</div>
                  ' . ($cfg['effective_mailer'] === 'smtp' ? '<div><strong>SMTP Server:</strong> ' . e($cfg['host']) . ':' . e((string) $cfg['port']) . '</div>' : '<div><strong>Note:</strong> Mail is currently writing to <code>storage/logs/laravel.log</code> (Log Driver mode).</div>') . '
                  <div><strong>From Address:</strong> ' . e($cfg['from_name']) . ' &lt;' . e($cfg['from_address']) . '&gt;</div>
                  <div><strong>Recipient:</strong> ' . e($toEmail) . '</div>
                  <div><strong>Timestamp:</strong> ' . now()->format('d M Y, h:i A') . '</div>
                </td>
              </tr>
            </table>
        ';

        $html = self::renderBrandedHtml(
            subjectTitle: 'SMTP & Customer Notification Test',
            badgeText: 'SYSTEM TEST',
            headline: 'Email Delivery Verified',
            bodyHtml: $bodyHtml,
            ctaLabel: 'Open Admin Settings',
            ctaUrl: $frontendUrl . '/admin/settings',
            settings: $settings
        );

        Mail::html($html, function ($message) use ($toEmail, $cfg, $brandName) {
            $message->to($toEmail)
                ->from($cfg['from_address'], $cfg['from_name'])
                ->subject("[{$brandName}] Test Email Notification Configuration");
        });

        $isLogMode = $cfg['effective_mailer'] === 'log';
        return [
            'success' => true,
            'mode' => $cfg['effective_mailer'],
            'message' => $isLogMode
                ? "Test email rendered and logged to backend/storage/logs/laravel.log (Log Driver mode). Switch Mailer to SMTP when ready to send real emails."
                : "Test email sent successfully to {$toEmail} via {$cfg['host']}:{$cfg['port']}!",
        ];
    }

    /**
     * 1. Customer Registered Welcome Email
     */
    public static function sendWelcomeEmail(User $user): void
    {
        if (empty($user->email)) {
            return;
        }

        try {
            $cfg = self::applyRuntimeMailConfig();
            $settings = $cfg['settings'];

            if (!self::isEventEnabled($settings, 'notify_customer_welcome')) {
                return;
            }

            $brandName = $settings['brand_name'] ?? 'OROVA';
            $frontendUrl = rtrim((string) config('app.frontend_url', env('FRONTEND_URL', 'http://localhost:5173')), '/');
            $customerCode = $user->customer_code ?: 'ORO-MEMBER';

            $bodyHtml = '
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#292929;">
                  Welcome to <strong>' . e($brandName) . '</strong>, ' . e($user->name) . '!
                </p>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4a4a4a;">
                  Thank you for creating your account. You can now track orders, save delivery addresses, explore farm-fresh dehydrated superfoods, and share verified reviews.
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5EFE5;border:1px solid #e6dac8;border-radius:10px;margin:18px 0;">
                  <tr>
                    <td style="padding:14px 16px;font-size:13px;color:#292929;line-height:1.7;">
                      <div><strong>Customer ID:</strong> <span style="font-family:monospace;color:#541B2B;font-weight:bold;">' . e($customerCode) . '</span></div>
                      <div><strong>Registered Email:</strong> ' . e($user->email) . '</div>
                    </td>
                  </tr>
                </table>
            ';

            $html = self::renderBrandedHtml(
                subjectTitle: "Welcome to {$brandName}",
                badgeText: 'ACCOUNT CREATED',
                headline: 'Your Account Is Ready',
                bodyHtml: $bodyHtml,
                ctaLabel: 'Explore Farm-Fresh Shop',
                ctaUrl: $frontendUrl . '/shop',
                settings: $settings
            );

            Mail::html($html, function ($message) use ($user, $cfg, $brandName) {
                $message->to($user->email, $user->name)
                    ->from($cfg['from_address'], $cfg['from_name'])
                    ->subject("Welcome to {$brandName}, {$user->name}!");
            });
        } catch (Throwable $e) {
            Log::error('Failed sending customer welcome email: ' . $e->getMessage(), [
                'user_id' => $user->id,
                'email' => $user->email,
            ]);
        }
    }

    /**
     * 2. Customer Placed Order Email
     */
    public static function sendOrderPlacedEmail(Order $order): void
    {
        if (empty($order->customer_email) || !filter_var($order->customer_email, FILTER_VALIDATE_EMAIL)) {
            return;
        }

        try {
            $cfg = self::applyRuntimeMailConfig();
            $settings = $cfg['settings'];

            if (!self::isEventEnabled($settings, 'notify_order_placed')) {
                return;
            }

            $order->loadMissing('items');
            $brandName = $settings['brand_name'] ?? 'OROVA';
            $frontendUrl = rtrim((string) config('app.frontend_url', env('FRONTEND_URL', 'http://localhost:5173')), '/');

            $itemsTable = self::renderOrderItemsTable($order);
            $paymentLabel = match (strtolower((string) $order->payment_method)) {
                'cod' => 'Cash on Delivery (COD)',
                'upi_qr', 'upi' => 'UPI / QR Transfer',
                default => strtoupper((string) $order->payment_method),
            };

            $bodyHtml = '
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#292929;">
                  Hi <strong>' . e($order->customer_name) . '</strong>, thank you for placing an order with ' . e($brandName) . '!
                </p>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4a4a4a;">
                  We have received your order <strong style="color:#541B2B;">' . e($order->order_number) . '</strong>. Our operations team will quickly verify your order &amp; payment details and send you a confirmation email before packing.
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5EFE5;border:1px solid #e6dac8;border-radius:10px;margin:16px 0;">
                  <tr>
                    <td style="padding:12px 16px;font-size:12px;color:#292929;line-height:1.7;">
                      <div><strong>Order ID:</strong> <span style="font-family:monospace;font-weight:bold;color:#541B2B;">' . e($order->order_number) . '</span></div>
                      <div><strong>Payment Mode:</strong> ' . e($paymentLabel) . '</div>
                      <div><strong>Shipping To:</strong> ' . e(trim("{$order->shipping_address}, {$order->shipping_city}, {$order->shipping_state} - {$order->shipping_pincode}")) . '</div>
                    </td>
                  </tr>
                </table>
                ' . $itemsTable;

            $html = self::renderBrandedHtml(
                subjectTitle: "Order Received - {$order->order_number}",
                badgeText: 'ORDER PLACED',
                headline: "We've Received Your Order!",
                bodyHtml: $bodyHtml,
                ctaLabel: 'View Order Status',
                ctaUrl: $frontendUrl . '/account/orders',
                settings: $settings
            );

            Mail::html($html, function ($message) use ($order, $cfg, $brandName) {
                $message->to($order->customer_email, $order->customer_name)
                    ->from($cfg['from_address'], $cfg['from_name'])
                    ->subject("[{$brandName}] Order Placed: {$order->order_number}");
            });
        } catch (Throwable $e) {
            Log::error('Failed sending order placed email: ' . $e->getMessage(), [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
            ]);
        }
    }

    /**
     * 3. Order Confirmed Email (Triggered when Admin verifies & confirms order)
     */
    public static function sendOrderConfirmedEmail(Order $order): void
    {
        if (empty($order->customer_email) || !filter_var($order->customer_email, FILTER_VALIDATE_EMAIL)) {
            return;
        }

        try {
            $cfg = self::applyRuntimeMailConfig();
            $settings = $cfg['settings'];

            if (!self::isEventEnabled($settings, 'notify_order_confirmed')) {
                return;
            }

            $order->loadMissing('items');
            $brandName = $settings['brand_name'] ?? 'OROVA';
            $frontendUrl = rtrim((string) config('app.frontend_url', env('FRONTEND_URL', 'http://localhost:5173')), '/');

            $itemsTable = self::renderOrderItemsTable($order);

            $bodyHtml = '
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#292929;">
                  Great news, <strong>' . e($order->customer_name) . '</strong>!
                </p>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4a4a4a;">
                  Your order <strong style="color:#541B2B;">' . e($order->order_number) . '</strong> has been <strong>confirmed</strong> and our packaging team is preparing your pouches fresh from our facility.
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5EFE5;border:1px solid #e6dac8;border-radius:10px;margin:16px 0;">
                  <tr>
                    <td style="padding:12px 16px;font-size:12px;color:#292929;line-height:1.7;">
                      <div><strong>Order ID:</strong> <span style="font-family:monospace;font-weight:bold;color:#541B2B;">' . e($order->order_number) . '</span></div>
                      <div><strong>Order Status:</strong> Confirmed &amp; Reserved for Dispatch</div>
                      <div><strong>Total Amount:</strong> &#8377;' . number_format((float) $order->total_amount, 2) . '</div>
                    </td>
                  </tr>
                </table>
                ' . $itemsTable;

            $html = self::renderBrandedHtml(
                subjectTitle: "Order Confirmed - {$order->order_number}",
                badgeText: 'ORDER CONFIRMED',
                headline: 'Your Order Is Confirmed!',
                bodyHtml: $bodyHtml,
                ctaLabel: 'Track Your Order',
                ctaUrl: $frontendUrl . '/account/orders',
                settings: $settings
            );

            Mail::html($html, function ($message) use ($order, $cfg, $brandName) {
                $message->to($order->customer_email, $order->customer_name)
                    ->from($cfg['from_address'], $cfg['from_name'])
                    ->subject("[{$brandName}] Order Confirmed: {$order->order_number}");
            });
        } catch (Throwable $e) {
            Log::error('Failed sending order confirmed email: ' . $e->getMessage(), [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
            ]);
        }
    }

    /**
     * 4. Order Delivered & Review Invitation Email
     */
    public static function sendOrderDeliveredReviewEmail(Order $order): void
    {
        if (empty($order->customer_email) || !filter_var($order->customer_email, FILTER_VALIDATE_EMAIL)) {
            return;
        }

        try {
            $cfg = self::applyRuntimeMailConfig();
            $settings = $cfg['settings'];

            if (!self::isEventEnabled($settings, 'notify_order_delivered')) {
                return;
            }

            $order->loadMissing('items');
            $brandName = $settings['brand_name'] ?? 'OROVA';
            $frontendUrl = rtrim((string) config('app.frontend_url', env('FRONTEND_URL', 'http://localhost:5173')), '/');
            $reviewUrl = $frontendUrl . '/review/' . urlencode($order->order_number);

            $productBullets = '';
            foreach ($order->items as $item) {
                $productBullets .= '<li style="margin:4px 0;"><strong>' . e($item->product_name) . '</strong> (' . e($item->variant_name) . ') &times; ' . (int) $item->quantity . '</li>';
            }

            $bodyHtml = '
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#292929;">
                  Hi <strong>' . e($order->customer_name) . '</strong>, your ' . e($brandName) . ' parcel has been <strong>delivered</strong>!
                </p>
                <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#4a4a4a;">
                  We hope you love the aroma, taste, and farm-fresh purity of order <strong style="color:#541B2B;">' . e($order->order_number) . '</strong>. Would you spare 30 seconds to leave a verified review for the items you received?
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5EFE5;border:1px solid #e6dac8;border-radius:10px;margin:16px 0;">
                  <tr>
                    <td style="padding:14px 16px;font-size:13px;color:#292929;">
                      <div style="font-weight:bold;color:#541B2B;margin-bottom:6px;">Items Delivered in ' . e($order->order_number) . ':</div>
                      <ul style="margin:0;padding-left:18px;color:#4a4a4a;">' . $productBullets . '</ul>
                    </td>
                  </tr>
                </table>
                <p style="margin:0;font-size:13px;line-height:1.6;color:#666;">
                  Click below to rate each product directly from your order — no login required!
                </p>
            ';

            $html = self::renderBrandedHtml(
                subjectTitle: "Order Delivered - Share Your Review ({$order->order_number})",
                badgeText: 'DELIVERED • REVIEW INVITE',
                headline: 'Delivered! How Did We Do?',
                bodyHtml: $bodyHtml,
                ctaLabel: 'Rate & Review Your Order ★',
                ctaUrl: $reviewUrl,
                settings: $settings
            );

            Mail::html($html, function ($message) use ($order, $cfg, $brandName) {
                $message->to($order->customer_email, $order->customer_name)
                    ->from($cfg['from_address'], $cfg['from_name'])
                    ->subject("[{$brandName}] Your Order {$order->order_number} Was Delivered — Leave a Review!");
            });
        } catch (Throwable $e) {
            Log::error('Failed sending delivered/review email: ' . $e->getMessage(), [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
            ]);
        }
    }

    /**
     * 5. Admin-Invited User Password Setup Email (Admin never sets or sees the password)
     */
    public static function sendUserInvitePasswordSetupEmail(User $user, string $plainToken, bool $isResend = false): array
    {
        try {
            $cfg = self::applyRuntimeMailConfig();
            $settings = $cfg['settings'];

            $brandName = trim((string) ($settings['brand_name'] ?? ''))
                ?: trim((string) ($settings['support_email'] ?? ''))
                ?: 'OROVA';
            $frontendUrl = rtrim((string) config('app.frontend_url', env('FRONTEND_URL', 'http://localhost:5173')), '/');
            $setupUrl = $frontendUrl . '/set-password?token=' . urlencode($plainToken) . '&email=' . urlencode($user->email);
            $roleLabel = ucfirst((string) ($user->role ?: 'customer'));

            $bodyHtml = '
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#292929;">
                  Hi <strong>' . e($user->name) . '</strong>,
                </p>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4a4a4a;">
                  ' . ($isResend ? 'A fresh password setup link has been generated for your ' : 'An administrator has created your ') . '<strong>' . e($brandName) . '</strong> account with the <strong>' . e($roleLabel) . '</strong> role. For your privacy and security, passwords are never set or viewed by administrators — click below to choose your own password.
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5EFE5;border:1px solid #e6dac8;border-radius:10px;margin:18px 0;">
                  <tr>
                    <td style="padding:14px 16px;font-size:12px;color:#292929;line-height:1.7;">
                      <div><strong>Email:</strong> ' . e($user->email) . '</div>
                      <div><strong>Assigned Role:</strong> ' . e($roleLabel) . '</div>
                      <div><strong>Link Validity:</strong> 48 hours (single use)</div>
                    </td>
                  </tr>
                </table>
                <p style="margin:0;font-size:12px;color:#737373;line-height:1.5;">
                  If you did not expect this invitation, you can safely ignore this email.
                </p>
            ';

            $html = self::renderBrandedHtml(
                subjectTitle: "Set Your Password — {$brandName}",
                badgeText: $isResend ? 'PASSWORD SETUP LINK' : 'ACCOUNT INVITATION',
                headline: 'Create Your Personal Password',
                bodyHtml: $bodyHtml,
                ctaLabel: 'Set My Password',
                ctaUrl: $setupUrl,
                settings: $settings
            );

            Mail::html($html, function ($message) use ($user, $cfg, $brandName) {
                $message->to($user->email, $user->name)
                    ->from($cfg['from_address'], $cfg['from_name'])
                    ->subject("[{$brandName}] Set Your Account Password");
            });

            return [
                'sent' => true,
                'mode' => $cfg['effective_mailer'],
            ];
        } catch (Throwable $e) {
            Log::error('Failed sending user password setup email: ' . $e->getMessage(), [
                'user_id' => $user->id,
                'email' => $user->email,
            ]);

            return [
                'sent' => false,
                'mode' => 'error',
                'error' => $e->getMessage(),
            ];
        }
    }

    /**
     * Notify an Admin user by email when a sign-in occurs from a previously unseen IP.
     */
    public static function sendAdminNewIpAlert(User $user, string $ipAddress, string $deviceLabel): void
    {
        if (empty($user->email)) {
            return;
        }

        try {
            $config = self::applyRuntimeMailConfig();
            $settings = $config['settings'];
            $master = filter_var($settings['mail_enabled'] ?? true, FILTER_VALIDATE_BOOLEAN);
            if (!$master) {
                return;
            }

            $brandName = trim((string) ($settings['brand_name'] ?? '')) ?: 'Admin Portal';
            $frontendUrl = rtrim((string) env('FRONTEND_URL', 'http://localhost:5173'), '/');
            $subject = "[{$brandName} Security Alert] New Admin Login from IP {$ipAddress}";

            $bodyHtml = '
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">Hello <strong>' . e($user->name) . '</strong>,</p>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#444;">
                    Your administrator account (<strong>' . e($user->email) . '</strong>) just signed in from a new IP address.
                </p>
                <div style="background:#faf7f2;border:1px solid #e6dac8;border-radius:10px;padding:14px 16px;margin:16px 0;font-size:13px;line-height:1.7;">
                    <div><strong>IP Address:</strong> ' . e($ipAddress) . '</div>
                    <div><strong>Device / Client:</strong> ' . e($deviceLabel) . '</div>
                    <div><strong>Time:</strong> ' . e(now()->format('d M Y, h:i A')) . '</div>
                </div>
                <p style="margin:0;font-size:13px;color:#666;line-height:1.6;">
                    If this was not you, open the Security Panel immediately to revoke active sessions, block the IP, and change your password.
                </p>
            ';

            $html = self::renderBrandedHtml(
                $subject,
                'SECURITY ALERT',
                'New Admin IP Sign-In Detected',
                $bodyHtml,
                'Open Security Panel',
                "{$frontendUrl}/admin/security",
                $settings
            );

            Mail::html($html, function ($message) use ($user, $subject) {
                $message->to($user->email, $user->name)->subject($subject);
            });
        } catch (Throwable $e) {
            Log::warning('Failed sending admin new-IP alert: ' . $e->getMessage());
        }
    }

    /**
     * Send secure single-use password reset email (expires in 60 minutes).
     */
    public static function sendPasswordResetEmail(User $user, string $plainToken, ?string $requestIp = null): array
    {
        if (empty($user->email)) {
            return ['sent' => false, 'reason' => 'No user email'];
        }

        try {
            $config = self::applyRuntimeMailConfig();
            $settings = $config['settings'];

            $brandName = trim((string) ($settings['brand_name'] ?? '')) ?: 'OROVA';
            $frontendUrl = rtrim((string) env('FRONTEND_URL', 'http://localhost:5173'), '/');
            $resetUrl = $frontendUrl . '/reset-password?token=' . urlencode($plainToken) . '&email=' . urlencode($user->email);
            $subject = "Reset Your {$brandName} Password";

            $ipNote = $requestIp ? '<div style="margin-top:8px;font-size:12px;color:#666;">Requested from IP: <code style="background:#f5f5f5;padding:2px 6px;border-radius:4px;">' . e($requestIp) . '</code></div>' : '';

            $bodyHtml = '
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">Hello <strong>' . e($user->name ?: 'there') . '</strong>,</p>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#444;">
                    We received a request to reset the password for your <strong>' . e($brandName) . '</strong> account (<strong>' . e($user->email) . '</strong>).
                </p>
                <div style="background:#faf7f2;border:1px solid #e6dac8;border-radius:10px;padding:14px 16px;margin:16px 0;font-size:13px;line-height:1.6;color:#444;">
                    <div><strong>Security Note:</strong> This single-use reset link expires in <strong>60 minutes</strong>.</div>
                    ' . $ipNote . '
                </div>
                <p style="margin:0;font-size:13px;color:#666;line-height:1.6;">
                    If you did not request a password reset, no changes have been made and you can safely ignore this email.
                </p>
            ';

            $html = self::renderBrandedHtml(
                $subject,
                'SECURITY • PASSWORD RESET',
                'Reset Your Account Password',
                $bodyHtml,
                'Reset My Password',
                $resetUrl,
                $settings
            );

            Mail::html($html, function ($message) use ($user, $subject) {
                $message->to($user->email, $user->name)->subject($subject);
            });

            return [
                'sent' => true,
                'mode' => $config['effective_mailer'] ?? 'log',
            ];
        } catch (Throwable $e) {
            Log::error('Failed sending password reset email: ' . $e->getMessage(), [
                'user_id' => $user->id,
                'email' => $user->email,
            ]);

            return [
                'sent' => false,
                'mode' => 'error',
                'error' => $e->getMessage(),
            ];
        }
    }

    private static function isEventEnabled(array $settings, string $eventKey): bool
    {
        $master = filter_var($settings['mail_enabled'] ?? true, FILTER_VALIDATE_BOOLEAN);
        if (!$master) {
            return false;
        }
        return filter_var($settings[$eventKey] ?? true, FILTER_VALIDATE_BOOLEAN);
    }

    private static function renderOrderItemsTable(Order $order): string
    {
        $rows = '';
        foreach ($order->items as $item) {
            $rows .= '
                <tr>
                  <td style="padding:8px 10px;border-bottom:1px solid #eee;font-size:12px;color:#292929;">
                    <strong>' . e($item->product_name) . '</strong><br/>
                    <span style="color:#777;font-size:11px;">' . e($item->variant_name) . '</span>
                  </td>
                  <td align="center" style="padding:8px 10px;border-bottom:1px solid #eee;font-size:12px;color:#292929;">' . (int) $item->quantity . '</td>
                  <td align="right" style="padding:8px 10px;border-bottom:1px solid #eee;font-size:12px;font-family:monospace;color:#292929;">&#8377;' . number_format((float) $item->total_price, 2) . '</td>
                </tr>
            ';
        }

        return '
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e5e5;border-radius:10px;overflow:hidden;margin:16px 0;">
              <thead>
                <tr style="background:#541B2B;color:#ffffff;font-size:11px;text-transform:uppercase;">
                  <th align="left" style="padding:8px 10px;">Item</th>
                  <th align="center" style="padding:8px 10px;">Qty</th>
                  <th align="right" style="padding:8px 10px;">Amount</th>
                </tr>
              </thead>
              <tbody>
                ' . $rows . '
                <tr>
                  <td colspan="2" align="right" style="padding:8px 10px;font-size:12px;color:#666;">Shipping</td>
                  <td align="right" style="padding:8px 10px;font-size:12px;font-family:monospace;color:#292929;">&#8377;' . number_format((float) $order->shipping_charge, 2) . '</td>
                </tr>
                ' . ((float) $order->discount_amount > 0 ? '
                <tr>
                  <td colspan="2" align="right" style="padding:8px 10px;font-size:12px;color:#15803d;">Discount</td>
                  <td align="right" style="padding:8px 10px;font-size:12px;font-family:monospace;color:#15803d;">-&#8377;' . number_format((float) $order->discount_amount, 2) . '</td>
                </tr>' : '') . '
                <tr style="background:#F5EFE5;">
                  <td colspan="2" align="right" style="padding:10px;font-size:13px;font-weight:bold;color:#541B2B;">Grand Total</td>
                  <td align="right" style="padding:10px;font-size:14px;font-weight:bold;font-family:monospace;color:#541B2B;">&#8377;' . number_format((float) $order->total_amount, 2) . '</td>
                </tr>
              </tbody>
            </table>
        ';
    }

    private static function renderBrandedHtml(
        string $subjectTitle,
        string $badgeText,
        string $headline,
        string $bodyHtml,
        ?string $ctaLabel,
        ?string $ctaUrl,
        array $settings
    ): string {
        $brandName = trim((string) ($settings['brand_name'] ?? ''))
            ?: trim((string) ($settings['support_email'] ?? ''))
            ?: 'OROVA';
        $legalName = trim((string) ($settings['legal_name'] ?? ''))
            ?: $brandName;
        $supportEmail = trim((string) ($settings['support_email'] ?? ''));
        $supportPhone = trim((string) ($settings['support_phone'] ?? ''));
        $fssai = trim((string) ($settings['fssai_license_number'] ?? ''));

        $contactParts = [];
        if ($supportEmail !== '') {
            $contactParts[] = '<a href="mailto:' . e($supportEmail) . '" style="color:#541B2B;text-decoration:none;">' . e($supportEmail) . '</a>';
        }
        if ($supportPhone !== '') {
            $contactParts[] = e($supportPhone);
        }
        $contactLine = !empty($contactParts) ? '<div>Need help? ' . implode(' &bull; ', $contactParts) . '</div>' : '';

        $ctaBlock = '';
        if ($ctaLabel && $ctaUrl) {
            $ctaBlock = '
                <div style="margin:24px 0 8px;text-align:center;">
                  <a href="' . e($ctaUrl) . '" target="_blank" style="display:inline-block;background:#541B2B;color:#ffffff;text-decoration:none;font-size:13px;font-weight:bold;padding:12px 26px;border-radius:999px;letter-spacing:0.3px;">
                    ' . e($ctaLabel) . '
                  </a>
                </div>
            ';
        }

        return '<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>' . e($subjectTitle) . '</title>
</head>
<body style="margin:0;padding:0;background-color:#F5EFE5;font-family:Arial,Helvetica,sans-serif;color:#292929;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F5EFE5;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e6dac8;">
          <tr>
            <td style="background-color:#541B2B;padding:24px 28px;text-align:left;">
              <div style="font-size:10px;letter-spacing:1.6px;font-weight:bold;color:#F5EFE5;opacity:0.85;text-transform:uppercase;margin-bottom:6px;">
                ' . e($badgeText) . '
              </div>
              <div style="font-size:22px;font-weight:bold;color:#ffffff;letter-spacing:0.4px;">
                ' . e($brandName) . '
              </div>
              <div style="font-size:13px;color:#F5EFE5;margin-top:4px;">
                ' . e($headline) . '
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              ' . $bodyHtml . '
              ' . $ctaBlock . '
            </td>
          </tr>
          <tr>
            <td style="background-color:#faf7f2;border-top:1px solid #ece3d5;padding:18px 28px;font-size:11px;color:#737373;line-height:1.6;text-align:center;">
              <div style="font-weight:bold;color:#541B2B;">' . e($legalName) . '</div>
              ' . $contactLine . '
              ' . ($fssai !== '' ? '<div>FSSAI Lic. No: ' . e($fssai) . '</div>' : '') . '
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>';
    }
}
