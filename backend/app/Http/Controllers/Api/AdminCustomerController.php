<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Order;
use App\Models\Address;
use App\Models\CustomerNote;
use App\Models\WholesaleInquiry;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class AdminCustomerController extends Controller
{
    /**
     * Unified Customer Directory with Segmentation & Lifetime Metrics
     */
    public function index(Request $request)
    {
        $search = strtolower(trim($request->query('search', '')));
        $segmentFilter = $request->query('segment', 'all');

        // 1. Fetch Registered Customer Users
        $registeredUsers = User::where('role', User::ROLE_CUSTOMER)
            ->with(['orders' => function ($q) {
                $q->where('status', '!=', 'cancelled')->with('items');
            }])
            ->get();

        $customersList = collect();
        $processedPhones = [];
        $processedEmails = [];

        foreach ($registeredUsers as $u) {
            $orders = $u->orders;
            $orderCount = $orders->count();
            $totalSpend = floatval($orders->sum('total_amount'));
            $aov = $orderCount > 0 ? round($totalSpend / $orderCount, 2) : 0.00;
            $latestOrder = $orders->sortByDesc('created_at')->first();

            $phone = $u->phone ?: ($latestOrder ? $latestOrder->customer_phone : null);
            $email = $u->email;

            if ($phone) $processedPhones[$phone] = true;
            if ($email) $processedEmails[strtolower($email)] = true;

            $hasB2b = $orders->contains('source', 'b2b_manual');

            // Determine Segment
            $segment = 'prospect';
            if ($hasB2b) {
                $segment = 'wholesale';
            } elseif ($totalSpend >= 3000 || $orderCount >= 4) {
                $segment = 'vip';
            } elseif ($orderCount >= 2) {
                $segment = 'repeat';
            } elseif ($orderCount === 1) {
                $segment = 'first_time';
            }

            $customersList->push([
                'id' => $u->id,
                'identifier' => "user_{$u->id}",
                'customer_code' => $u->customer_code ?: \App\Services\DocumentNumberService::generateCustomerCode($u->created_at),
                'name' => $u->name,
                'email' => $u->email,
                'phone' => $phone ?: 'Not provided',
                'is_registered' => true,
                'avatar' => $u->avatar,
                'orders_count' => $orderCount,
                'total_spend' => $totalSpend,
                'aov' => $aov,
                'last_order_date' => $latestOrder ? $latestOrder->created_at->format('d M Y') : null,
                'city' => $latestOrder ? $latestOrder->shipping_city : 'N/A',
                'state' => $latestOrder ? $latestOrder->shipping_state : 'N/A',
                'segment' => $segment,
                'created_at' => $u->created_at->format('d M Y'),
            ]);
        }

        // 2. Aggregate Guest Customers from Orders
        $guestOrders = Order::whereNull('customer_id')
            ->where('status', '!=', 'cancelled')
            ->with('items')
            ->get();

        $groupedGuests = $guestOrders->groupBy(function ($o) {
            return $o->customer_phone ?: strtolower($o->customer_email);
        });

        foreach ($groupedGuests as $key => $orders) {
            $latest = $orders->sortByDesc('created_at')->first();
            $phone = $latest->customer_phone;
            $email = strtolower($latest->customer_email);

            // Skip if already represented by a registered user
            if (($phone && isset($processedPhones[$phone])) || ($email && isset($processedEmails[$email]))) {
                continue;
            }

            $orderCount = $orders->count();
            $totalSpend = floatval($orders->sum('total_amount'));
            $aov = $orderCount > 0 ? round($totalSpend / $orderCount, 2) : 0.00;
            $hasB2b = $orders->contains('source', 'b2b_manual');

            $segment = 'first_time';
            if ($hasB2b) {
                $segment = 'wholesale';
            } elseif ($totalSpend >= 3000 || $orderCount >= 4) {
                $segment = 'vip';
            } elseif ($orderCount >= 2) {
                $segment = 'repeat';
            }

            $customersList->push([
                'id' => $latest->id,
                'identifier' => "guest_" . preg_replace('/[^0-9]/', '', $phone ?: substr(md5($email), 0, 8)),
                'customer_code' => \App\Services\DocumentNumberService::generateGuestCustomerCode(
                    strtolower(trim((string) ($phone ?: $email ?: $latest->customer_name))),
                    $latest->created_at
                ),
                'name' => $latest->customer_name,
                'email' => $latest->customer_email,
                'phone' => $phone ?: 'N/A',
                'is_registered' => false,
                'avatar' => null,
                'orders_count' => $orderCount,
                'total_spend' => $totalSpend,
                'aov' => $aov,
                'last_order_date' => $latest->created_at->format('d M Y'),
                'city' => $latest->shipping_city ?: 'N/A',
                'state' => $latest->shipping_state ?: 'N/A',
                'segment' => $segment,
                'created_at' => $latest->created_at->format('d M Y'),
            ]);
        }

        // 3. Apply Search Filter
        if ($search !== '') {
            $customersList = $customersList->filter(function ($c) use ($search) {
                return str_contains(strtolower($c['name']), $search) ||
                       str_contains(strtolower($c['customer_code'] ?? ''), $search) ||
                       str_contains(strtolower($c['phone']), $search) ||
                       str_contains(strtolower($c['email']), $search) ||
                       str_contains(strtolower($c['city']), $search) ||
                       str_contains(strtolower($c['state']), $search);
            });
        }

        // Metrics Summary across all customers
        $all = $customersList->values();
        $totalCustomers = $all->count();
        $vipCount = $all->where('segment', 'vip')->count();
        $repeatCount = $all->where('segment', 'repeat')->count();
        $firstTimeCount = $all->where('segment', 'first_time')->count();
        $prospectCount = $all->where('segment', 'prospect')->count();
        $wholesaleCount = $all->where('segment', 'wholesale')->count();
        $totalLtv = $all->sum('total_spend');
        $overallAov = $totalCustomers > 0 ? round($totalLtv / max(1, $all->sum('orders_count')), 2) : 0.00;

        // Apply Tab Filter
        if ($segmentFilter !== 'all') {
            $filtered = $all->where('segment', $segmentFilter)->values();
        } else {
            $filtered = $all;
        }

        return response()->json([
            'customers' => $filtered,
            'metrics' => [
                'total_customers' => $totalCustomers,
                'vip_count' => $vipCount,
                'repeat_count' => $repeatCount,
                'first_time_count' => $firstTimeCount,
                'prospect_count' => $prospectCount,
                'wholesale_count' => $wholesaleCount,
                'total_ltv' => $totalLtv,
                'average_aov' => $overallAov,
            ],
        ]);
    }

    /**
     * Customer 360° Profile View (Orders, Delivery Addresses, CRM Staff Notes)
     */
    public function show($identifier)
    {
        $user = null;
        $phone = null;
        $email = null;

        if (str_starts_with($identifier, 'user_')) {
            $userId = intval(str_replace('user_', '', $identifier));
            $user = User::with('addresses')->find($userId);
            if ($user) {
                $phone = $user->phone;
                $email = $user->email;
            }
        } elseif (is_numeric($identifier)) {
            $user = User::with('addresses')->find($identifier);
            if ($user) {
                $phone = $user->phone;
                $email = $user->email;
            } else {
                $order = Order::find($identifier);
                if ($order) {
                    $phone = $order->customer_phone;
                    $email = $order->customer_email;
                }
            }
        } else {
            $phone = str_replace('guest_', '', $identifier);
        }

        // Fetch Orders for this customer (matched by user_id or phone or email)
        $ordersQuery = Order::with(['items.product', 'items.variant'])
            ->orderBy('id', 'desc');

        if ($user) {
            $ordersQuery->where(function ($q) use ($user, $phone, $email) {
                $q->where('customer_id', $user->id);
                if ($phone) $q->orWhere('customer_phone', 'LIKE', "%{$phone}%");
                if ($email) $q->orWhere('customer_email', $email);
            });
        } elseif ($phone) {
            $ordersQuery->where(function ($q) use ($phone, $email) {
                $q->where('customer_phone', 'LIKE', "%{$phone}%");
                if ($email) $q->orWhere('customer_email', $email);
            });
        }

        $orders = $ordersQuery->get();

        // Customer Delivery Addresses
        $addresses = [];
        if ($user) {
            $addresses = $user->addresses;
        }

        // Fallback: extract distinct addresses from past orders if none saved
        if (count($addresses) === 0 && $orders->count() > 0) {
            $uniqueAddresses = $orders->unique('shipping_address');
            foreach ($uniqueAddresses as $uo) {
                $addresses[] = [
                    'id' => $uo->id,
                    'full_name' => $uo->customer_name,
                    'phone_number' => $uo->customer_phone,
                    'address_line_1' => $uo->shipping_address,
                    'city' => $uo->shipping_city,
                    'state' => $uo->shipping_state,
                    'pincode' => $uo->shipping_pincode,
                    'is_default' => false,
                ];
            }
        }

        // CRM Staff Notes
        $notesQuery = CustomerNote::with('creator:id,name')->orderBy('id', 'desc');
        if ($user) {
            $notesQuery->where(function ($q) use ($user, $phone, $email) {
                $q->where('user_id', $user->id);
                if ($phone) $q->orWhere('customer_phone', 'LIKE', "%{$phone}%");
                if ($email) $q->orWhere('customer_email', $email);
            });
        } elseif ($phone) {
            $notesQuery->where('customer_phone', 'LIKE', "%{$phone}%");
        }
        $notes = $notesQuery->get();

        // Aggregate 360 Stats
        $validOrders = $orders->where('status', '!=', 'cancelled');
        $totalSpend = floatval($validOrders->sum('total_amount'));
        $ordersCount = $validOrders->count();
        $aov = $ordersCount > 0 ? round($totalSpend / $ordersCount, 2) : 0.00;

        $totalPouches = 0;
        foreach ($validOrders as $vo) {
            $totalPouches += $vo->items->sum('quantity');
        }

        $customerCode = $user
            ? ($user->customer_code ?: \App\Services\DocumentNumberService::generateCustomerCode($user->created_at))
            : \App\Services\DocumentNumberService::generateGuestCustomerCode(
                strtolower(trim((string) ($phone ?: $email ?: $identifier))),
                $orders->last()?->created_at
            );

        $customerDetails = [
            'identifier' => $identifier,
            'customer_code' => $customerCode,
            'name' => $user ? $user->name : ($orders->first() ? $orders->first()->customer_name : 'Customer'),
            'email' => $email ?: ($orders->first() ? $orders->first()->customer_email : 'N/A'),
            'phone' => $phone ?: ($orders->first() ? $orders->first()->customer_phone : 'N/A'),
            'is_registered' => $user ? true : false,
            'avatar' => $user ? $user->avatar : null,
            'joined_at' => $user ? $user->created_at->format('d M Y') : ($orders->last() ? $orders->last()->created_at->format('d M Y') : 'N/A'),
            'metrics' => [
                'total_spend' => $totalSpend,
                'orders_count' => $ordersCount,
                'total_pouches_bought' => $totalPouches,
                'aov' => $aov,
            ],
            'orders' => $orders,
            'addresses' => $addresses,
            'notes' => $notes,
        ];

        return response()->json([
            'customer' => $customerDetails,
        ]);
    }

    /**
     * Add Internal Staff CRM Note
     */
    public function storeNote(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'note' => 'required|string|max:1000',
            'user_id' => 'nullable|exists:users,id',
            'customer_phone' => 'nullable|string|max:50',
            'customer_email' => 'nullable|email|max:150',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Please provide a valid note.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $note = CustomerNote::create([
            'user_id' => $request->user_id,
            'customer_phone' => $request->customer_phone,
            'customer_email' => $request->customer_email,
            'note' => $request->note,
            'created_by' => auth()->id(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'CRM Note recorded successfully.',
            'note' => $note->load('creator:id,name'),
        ], 201);
    }

    /**
     * List Wholesale & Commercial B2B Inquiries
     */
    public function wholesaleInquiries(Request $request)
    {
        $status = $request->query('status', 'all');
        $search = strtolower(trim($request->query('search', '')));

        $query = WholesaleInquiry::with('assignee:id,name')->orderBy('id', 'desc');

        if ($status && $status !== 'all') {
            $query->where('status', $status);
        }

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('inquiry_code', 'LIKE', "%{$search}%")
                  ->orWhere('company_name', 'LIKE', "%{$search}%")
                  ->orWhere('contact_name', 'LIKE', "%{$search}%")
                  ->orWhere('phone', 'LIKE', "%{$search}%")
                  ->orWhere('email', 'LIKE', "%{$search}%")
                  ->orWhere('city', 'LIKE', "%{$search}%");
            });
        }

        $inquiries = $query->paginate(30);

        $metrics = [
            'total_inquiries' => WholesaleInquiry::count(),
            'new' => WholesaleInquiry::where('status', 'new')->count(),
            'contacted' => WholesaleInquiry::where('status', 'contacted')->count(),
            'sampling' => WholesaleInquiry::where('status', 'sampling')->count(),
            'converted' => WholesaleInquiry::where('status', 'converted')->count(),
            'closed' => WholesaleInquiry::where('status', 'closed')->count(),
        ];

        return response()->json([
            'inquiries' => $inquiries,
            'metrics' => $metrics,
        ]);
    }

    /**
     * Create Wholesale Inquiry (Supports both Public Storefront & Admin Manual Entry)
     */
    public function storeInquiry(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'company_name' => 'nullable|string|max:150',
            'business_type' => 'nullable|string|max:100',
            'contact_name' => 'required|string|max:100',
            'email' => 'required|email|max:150',
            'phone' => 'required|string|max:20',
            'city' => 'nullable|string|max:100',
            'state' => 'nullable|string|max:100',
            'estimated_monthly_volume' => 'nullable|string|max:100',
            'interested_products' => 'nullable|array',
            'message' => 'nullable|string|max:1000',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Please provide valid inquiry details.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $code = WholesaleInquiry::generateInquiryCode();

        $inquiry = WholesaleInquiry::create([
            'inquiry_code' => $code,
            'company_name' => $request->company_name,
            'business_type' => $request->business_type ?: 'Commercial Food Service',
            'contact_name' => $request->contact_name,
            'email' => $request->email,
            'phone' => $request->phone,
            'city' => $request->city,
            'state' => $request->state,
            'estimated_monthly_volume' => $request->estimated_monthly_volume,
            'interested_products' => $request->interested_products,
            'message' => $request->message,
            'status' => 'new',
        ]);

        return response()->json([
            'success' => true,
            'inquiry_code' => $code,
            'message' => 'Thank you for your bulk inquiry! Our B2B commercial sales desk will get in touch within 24 hours.',
            'inquiry' => $inquiry,
        ], 201);
    }

    /**
     * Update Wholesale Inquiry Status & Staff Assignment
     */
    public function updateInquiry(Request $request, $id)
    {
        $validator = Validator::make($request->all(), [
            'status' => 'required|string|in:new,contacted,sampling,converted,closed',
            'assigned_to' => 'nullable|exists:users,id',
            'internal_notes' => 'nullable|string|max:1000',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid parameters.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $inquiry = WholesaleInquiry::findOrFail($id);
        $newStatus = $request->status;

        $inquiry->status = $newStatus;
        if ($request->filled('assigned_to')) {
            $inquiry->assigned_to = $request->assigned_to;
        }
        if ($request->filled('internal_notes')) {
            $inquiry->internal_notes = $request->internal_notes;
        }
        if ($newStatus === 'contacted' && !$inquiry->contacted_at) {
            $inquiry->contacted_at = now();
        }
        if ($newStatus === 'converted' && !$inquiry->converted_at) {
            $inquiry->converted_at = now();
        }

        $inquiry->save();

        return response()->json([
            'success' => true,
            'message' => "Inquiry {$inquiry->inquiry_code} updated to {$newStatus}.",
            'inquiry' => $inquiry->fresh('assignee:id,name'),
        ]);
    }

    /**
     * Get Authenticated User Saved Addresses (for storefront checkout)
     */
    public function userAddresses()
    {
        $user = auth()->user();
        if (!$user) {
            return response()->json([]);
        }
        return response()->json($user->addresses);
    }
}
