<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ShippingPincode;
use App\Models\ShippingRule;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class AdminShippingController extends Controller
{
    /**
     * Get all shipping rules.
     */
    public function rules(): JsonResponse
    {
        $rules = ShippingRule::withCount('pincodes')
            ->orderBy('is_default', 'desc')
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $rules,
        ]);
    }

    /**
     * Store new shipping rule.
     */
    public function storeRule(Request $request): JsonResponse
    {
        $request->validate([
            'name' => 'required|string|max:150',
            'code' => 'nullable|string|max:50|unique:shipping_rules,code',
            'rule_type' => 'required|in:flat_rate,weight_tiered,order_value_tiered',
            'base_charge' => 'required|numeric|min:0',
            'free_shipping_threshold' => 'nullable|numeric|min:0',
            'min_order_value' => 'nullable|numeric|min:0',
            'base_weight_grams' => 'nullable|integer|min:100',
            'weight_rate_per_kg' => 'nullable|numeric|min:0',
            'estimated_days_min' => 'required|integer|min:1|max:30',
            'estimated_days_max' => 'required|integer|min:1|max:30',
            'is_cod_allowed' => 'nullable|boolean',
            'cod_charge' => 'nullable|numeric|min:0',
            'is_active' => 'nullable|boolean',
            'is_default' => 'nullable|boolean',
        ]);

        $code = $request->code ? Str::slug($request->code, '_') : Str::slug($request->name, '_');

        // If marked as default, unset other defaults
        if ($request->is_default) {
            ShippingRule::where('is_default', true)->update(['is_default' => false]);
        }

        $rule = ShippingRule::create([
            'name' => trim($request->name),
            'code' => strtoupper($code),
            'rule_type' => $request->rule_type,
            'base_charge' => floatval($request->base_charge),
            'free_shipping_threshold' => $request->filled('free_shipping_threshold') ? floatval($request->free_shipping_threshold) : null,
            'min_order_value' => floatval($request->min_order_value ?? 0.00),
            'base_weight_grams' => intval($request->base_weight_grams ?? 1000),
            'weight_rate_per_kg' => $request->filled('weight_rate_per_kg') ? floatval($request->weight_rate_per_kg) : null,
            'estimated_days_min' => intval($request->estimated_days_min),
            'estimated_days_max' => intval($request->estimated_days_max),
            'is_cod_allowed' => (bool) ($request->is_cod_allowed ?? true),
            'cod_charge' => floatval($request->cod_charge ?? 0.00),
            'is_active' => (bool) ($request->is_active ?? true),
            'is_default' => (bool) ($request->is_default ?? false),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Shipping delivery rule created successfully.',
            'data' => $rule,
        ], 201);
    }

    /**
     * Update existing shipping rule.
     */
    public function updateRule($id, Request $request): JsonResponse
    {
        $rule = ShippingRule::findOrFail($id);

        $request->validate([
            'name' => 'required|string|max:150',
            'code' => "required|string|max:50|unique:shipping_rules,code,{$id}",
            'rule_type' => 'required|in:flat_rate,weight_tiered,order_value_tiered',
            'base_charge' => 'required|numeric|min:0',
            'free_shipping_threshold' => 'nullable|numeric|min:0',
            'min_order_value' => 'nullable|numeric|min:0',
            'base_weight_grams' => 'nullable|integer|min:100',
            'weight_rate_per_kg' => 'nullable|numeric|min:0',
            'estimated_days_min' => 'required|integer|min:1|max:30',
            'estimated_days_max' => 'required|integer|min:1|max:30',
            'is_cod_allowed' => 'nullable|boolean',
            'cod_charge' => 'nullable|numeric|min:0',
            'is_active' => 'nullable|boolean',
            'is_default' => 'nullable|boolean',
        ]);

        if ($request->is_default && !$rule->is_default) {
            ShippingRule::where('id', '!=', $id)->update(['is_default' => false]);
        }

        $rule->update([
            'name' => trim($request->name),
            'code' => strtoupper($request->code),
            'rule_type' => $request->rule_type,
            'base_charge' => floatval($request->base_charge),
            'free_shipping_threshold' => $request->filled('free_shipping_threshold') ? floatval($request->free_shipping_threshold) : null,
            'min_order_value' => floatval($request->min_order_value ?? 0.00),
            'base_weight_grams' => intval($request->base_weight_grams ?? 1000),
            'weight_rate_per_kg' => $request->filled('weight_rate_per_kg') ? floatval($request->weight_rate_per_kg) : null,
            'estimated_days_min' => intval($request->estimated_days_min),
            'estimated_days_max' => intval($request->estimated_days_max),
            'is_cod_allowed' => (bool) ($request->is_cod_allowed ?? true),
            'cod_charge' => floatval($request->cod_charge ?? 0.00),
            'is_active' => (bool) ($request->is_active ?? true),
            'is_default' => (bool) ($request->is_default ?? false),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Shipping delivery rule updated successfully.',
            'data' => $rule,
        ]);
    }

    /**
     * Delete shipping rule.
     */
    public function destroyRule($id): JsonResponse
    {
        $rule = ShippingRule::findOrFail($id);
        if ($rule->is_default) {
            return response()->json([
                'success' => false,
                'message' => 'Cannot delete the default shipping rule. Set another rule as default first.',
            ], 422);
        }

        $rule->delete();

        return response()->json([
            'success' => true,
            'message' => 'Shipping rule deleted successfully.',
        ]);
    }

    /**
     * Toggle active status of rule.
     */
    public function toggleRule($id): JsonResponse
    {
        $rule = ShippingRule::findOrFail($id);
        $rule->update(['is_active' => !$rule->is_active]);

        return response()->json([
            'success' => true,
            'message' => $rule->is_active ? 'Rule activated.' : 'Rule deactivated.',
            'is_active' => $rule->is_active,
        ]);
    }

    /**
     * Get paginated pincodes directory with metrics & filters.
     */
    public function pincodes(Request $request): JsonResponse
    {
        $query = ShippingPincode::with('shippingRule:id,name,code,base_charge,free_shipping_threshold');

        // Search Query
        if ($request->filled('search')) {
            $s = trim($request->search);
            $query->where(function ($q) use ($s) {
                $q->where('pincode', 'like', "%{$s}%")
                  ->orWhere('city_district', 'like', "%{$s}%")
                  ->orWhere('state', 'like', "%{$s}%")
                  ->orWhere('courier_partner', 'like', "%{$s}%");
            });
        }

        // Serviceability Filter
        if ($request->has('serviceable') && $request->serviceable !== 'all') {
            $query->where('is_serviceable', filter_var($request->serviceable, FILTER_VALIDATE_BOOLEAN));
        }

        // COD Availability Filter
        if ($request->has('cod') && $request->cod !== 'all') {
            $query->where('is_cod_available', filter_var($request->cod, FILTER_VALIDATE_BOOLEAN));
        }

        // Zone Tier Filter
        if ($request->filled('zone_tier') && $request->zone_tier !== 'all') {
            $query->where('zone_tier', $request->zone_tier);
        }

        // State Filter
        if ($request->filled('state') && $request->state !== 'all') {
            $query->where('state', $request->state);
        }

        // Metrics Calculation
        $totalPincodes = ShippingPincode::count();
        $serviceableCount = ShippingPincode::where('is_serviceable', true)->count();
        $codCount = ShippingPincode::where('is_cod_available', true)->count();
        $statesCount = ShippingPincode::distinct('state')->count('state');
        $activeRulesCount = ShippingRule::where('is_active', true)->count();

        // Get free shipping threshold from default or lowest active rule
        $defaultRule = ShippingRule::where('is_default', true)->first() 
            ?: ShippingRule::where('is_active', true)->first();
        $freeShippingThreshold = $defaultRule ? floatval($defaultRule->free_shipping_threshold ?? 499.00) : 499.00;

        $pincodes = $query->orderBy('state')
            ->orderBy('city_district')
            ->orderBy('pincode')
            ->paginate($request->get('per_page', 25));

        // Get distinct list of states for filter dropdown
        $availableStates = ShippingPincode::distinct()->orderBy('state')->pluck('state');

        return response()->json([
            'success' => true,
            'metrics' => [
                'total_pincodes' => $totalPincodes,
                'serviceable_count' => $serviceableCount,
                'unserviceable_count' => $totalPincodes - $serviceableCount,
                'cod_count' => $codCount,
                'states_count' => $statesCount,
                'active_rules_count' => $activeRulesCount,
                'free_shipping_threshold' => $freeShippingThreshold,
            ],
            'states' => $availableStates,
            'data' => $pincodes->items(),
            'current_page' => $pincodes->currentPage(),
            'last_page' => $pincodes->lastPage(),
            'per_page' => $pincodes->perPage(),
            'total' => $pincodes->total(),
        ]);
    }

    /**
     * Store new single pincode.
     */
    public function storePincode(Request $request): JsonResponse
    {
        $request->validate([
            'pincode' => 'required|string|size:6|regex:/^[1-9][0-9]{5}$/|unique:shipping_pincodes,pincode',
            'city_district' => 'required|string|max:100',
            'state' => 'required|string|max:100',
            'zone_tier' => 'required|in:Metro,Tier-1,Tier-2,Remote / North-East',
            'courier_partner' => 'nullable|string|max:100',
            'estimated_delivery_days' => 'nullable|string|max:50',
            'shipping_rule_id' => 'nullable|exists:shipping_rules,id',
            'is_serviceable' => 'nullable|boolean',
            'is_cod_available' => 'nullable|boolean',
        ]);

        $pincode = ShippingPincode::create([
            'pincode' => trim($request->pincode),
            'city_district' => trim($request->city_district),
            'state' => trim($request->state),
            'zone_tier' => $request->zone_tier,
            'courier_partner' => $request->courier_partner ? trim($request->courier_partner) : 'Delhivery',
            'estimated_delivery_days' => $request->estimated_delivery_days ? trim($request->estimated_delivery_days) : '3-5 Days',
            'shipping_rule_id' => $request->shipping_rule_id ?: null,
            'is_serviceable' => (bool) ($request->is_serviceable ?? true),
            'is_cod_available' => (bool) ($request->is_cod_available ?? true),
        ]);

        return response()->json([
            'success' => true,
            'message' => "PIN code {$pincode->pincode} added successfully.",
            'data' => $pincode->load('shippingRule'),
        ], 201);
    }

    /**
     * Update existing pincode.
     */
    public function updatePincode($id, Request $request): JsonResponse
    {
        $pincode = ShippingPincode::findOrFail($id);

        $request->validate([
            'pincode' => "required|string|size:6|regex:/^[1-9][0-9]{5}$/|unique:shipping_pincodes,pincode,{$id}",
            'city_district' => 'required|string|max:100',
            'state' => 'required|string|max:100',
            'zone_tier' => 'required|in:Metro,Tier-1,Tier-2,Remote / North-East',
            'courier_partner' => 'nullable|string|max:100',
            'estimated_delivery_days' => 'nullable|string|max:50',
            'shipping_rule_id' => 'nullable|exists:shipping_rules,id',
            'is_serviceable' => 'nullable|boolean',
            'is_cod_available' => 'nullable|boolean',
        ]);

        $pincode->update([
            'pincode' => trim($request->pincode),
            'city_district' => trim($request->city_district),
            'state' => trim($request->state),
            'zone_tier' => $request->zone_tier,
            'courier_partner' => $request->courier_partner ? trim($request->courier_partner) : $pincode->courier_partner,
            'estimated_delivery_days' => $request->estimated_delivery_days ? trim($request->estimated_delivery_days) : $pincode->estimated_delivery_days,
            'shipping_rule_id' => $request->shipping_rule_id ?: null,
            'is_serviceable' => (bool) ($request->is_serviceable ?? true),
            'is_cod_available' => (bool) ($request->is_cod_available ?? true),
        ]);

        return response()->json([
            'success' => true,
            'message' => "PIN code {$pincode->pincode} updated successfully.",
            'data' => $pincode->load('shippingRule'),
        ]);
    }

    /**
     * Delete pincode.
     */
    public function destroyPincode($id): JsonResponse
    {
        $pincode = ShippingPincode::findOrFail($id);
        $pincode->delete();

        return response()->json([
            'success' => true,
            'message' => 'PIN code removed from directory.',
        ]);
    }

    /**
     * Toggle serviceability for a pincode.
     */
    public function toggleServiceable($id): JsonResponse
    {
        $pincode = ShippingPincode::findOrFail($id);
        $pincode->update(['is_serviceable' => !$pincode->is_serviceable]);

        return response()->json([
            'success' => true,
            'message' => $pincode->is_serviceable ? "PIN code {$pincode->pincode} marked serviceable." : "PIN code {$pincode->pincode} marked unserviceable.",
            'is_serviceable' => $pincode->is_serviceable,
        ]);
    }

    /**
     * Toggle COD availability for a pincode.
     */
    public function toggleCod($id): JsonResponse
    {
        $pincode = ShippingPincode::findOrFail($id);
        $pincode->update(['is_cod_available' => !$pincode->is_cod_available]);

        return response()->json([
            'success' => true,
            'message' => $pincode->is_cod_available ? "COD enabled for {$pincode->pincode}." : "COD disabled for {$pincode->pincode}.",
            'is_cod_available' => $pincode->is_cod_available,
        ]);
    }

    /**
     * Bulk import pincodes.
     */
    public function bulkImport(Request $request): JsonResponse
    {
        $request->validate([
            'pincodes' => 'required|array',
            'pincodes.*.pincode' => 'required|string|size:6',
            'pincodes.*.city_district' => 'required|string',
            'pincodes.*.state' => 'required|string',
            'pincodes.*.zone_tier' => 'nullable|string',
            'pincodes.*.courier_partner' => 'nullable|string',
            'pincodes.*.estimated_delivery_days' => 'nullable|string',
            'pincodes.*.is_serviceable' => 'nullable|boolean',
            'pincodes.*.is_cod_available' => 'nullable|boolean',
        ]);

        $imported = 0;
        foreach ($request->pincodes as $item) {
            ShippingPincode::updateOrCreate(
                ['pincode' => trim($item['pincode'])],
                [
                    'city_district' => trim($item['city_district']),
                    'state' => trim($item['state']),
                    'zone_tier' => $item['zone_tier'] ?? 'Tier-1',
                    'courier_partner' => $item['courier_partner'] ?? 'Delhivery',
                    'estimated_delivery_days' => $item['estimated_delivery_days'] ?? '3-5 Days',
                    'is_serviceable' => (bool) ($item['is_serviceable'] ?? true),
                    'is_cod_available' => (bool) ($item['is_cod_available'] ?? true),
                ]
            );
            $imported++;
        }

        return response()->json([
            'success' => true,
            'message' => "Successfully imported and updated {$imported} PIN codes.",
            'count' => $imported,
        ]);
    }

    /**
     * Update global free shipping threshold.
     */
    public function updateGlobalThreshold(Request $request): JsonResponse
    {
        $request->validate([
            'free_shipping_threshold' => 'required|numeric|min:0',
        ]);

        $val = floatval($request->free_shipping_threshold);
        ShippingRule::query()->update(['free_shipping_threshold' => $val]);

        return response()->json([
            'success' => true,
            'message' => "Free shipping threshold updated to ₹" . number_format($val, 2) . " across all rules.",
            'free_shipping_threshold' => $val,
        ]);
    }
}
