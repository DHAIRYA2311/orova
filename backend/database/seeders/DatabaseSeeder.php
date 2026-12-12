<?php

namespace Database\Seeders;

use App\Models\User;
use App\Models\Category;
use App\Models\Collection;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Supplier;
use App\Models\RawMaterial;
use App\Models\RawMaterialPurchase;
use App\Models\ProductionBatch;
use App\Models\BatchPackagingItem;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // -------------------------------------------------------------
        // Phase 1: Core Role Accounts
        // -------------------------------------------------------------
        $admin = User::updateOrCreate(
            ['email' => 'admin@example.com'],
            [
                'name' => 'OROVA Admin',
                'password' => bcrypt('password'),
                'role' => User::ROLE_ADMIN,
                'status' => 'active',
                'phone' => '+91 9876543210',
            ]
        );

        $manager = User::updateOrCreate(
            ['email' => 'manager@example.com'],
            [
                'name' => 'Operations Manager',
                'password' => bcrypt('password'),
                'role' => User::ROLE_MANAGER,
                'status' => 'active',
                'phone' => '+91 9876543211',
            ]
        );

        $staff = User::updateOrCreate(
            ['email' => 'staff@example.com'],
            [
                'name' => 'Packaging Staff',
                'password' => bcrypt('password'),
                'role' => User::ROLE_STAFF,
                'status' => 'active',
                'phone' => '+91 9876543212',
            ]
        );

        User::updateOrCreate(
            ['email' => 'customer@example.com'],
            [
                'name' => 'Sample Customer',
                'password' => bcrypt('password'),
                'role' => User::ROLE_CUSTOMER,
                'status' => 'active',
                'phone' => '+91 9876543213',
            ]
        );

        // -------------------------------------------------------------
        // Phase 3: Categories
        // -------------------------------------------------------------
        $catVeg = Category::create([
            'name' => 'Dehydrated Vegetables',
            'slug' => 'dehydrated-vegetables',
            'description' => 'Crispy, pure sun & machine dehydrated farm-fresh vegetables.',
            'is_active' => true,
            'sort_order' => 1,
        ]);

        $catHerbs = Category::create([
            'name' => 'Herbs & Seasonings',
            'slug' => 'herbs-and-seasonings',
            'description' => 'Aromatic dehydrated culinary herbs preserving natural essential oils.',
            'is_active' => true,
            'sort_order' => 2,
        ]);

        $catFruits = Category::create([
            'name' => 'Fruit Powders',
            'slug' => 'fruit-powders',
            'description' => '100% natural dehydrated fruit powders with zero added sugar.',
            'is_active' => true,
            'sort_order' => 3,
        ]);

        // Collections
        $colBestsellers = Collection::create([
            'name' => 'Bestsellers',
            'slug' => 'bestsellers',
            'description' => 'Most loved dehydrated essentials by top kitchens.',
            'is_featured' => true,
            'is_active' => true,
        ]);

        $colPantry = Collection::create([
            'name' => "Chef's Pantry Essentials",
            'slug' => 'chefs-pantry',
            'description' => 'Instant flavor and nutrition without chopping or peeling.',
            'is_featured' => true,
            'is_active' => true,
        ]);

        // Product 1: Red Onion Flakes
        $p1 = Product::create([
            'name' => 'Crispy Red Onion Flakes',
            'slug' => 'crispy-red-onion-flakes',
            'category_id' => $catVeg->id,
            'short_description' => '100% natural dehydrated red onion flakes. 100kg fresh yields 8kg crispy goodness.',
            'description' => 'Made from carefully selected farm-fresh red onions, washed, sliced and slowly dehydrated to preserve sweetness and pungency. Instant rehydration in 5 minutes.',
            'ingredients' => ['100% Pure Fresh Red Onions', 'Zero Preservatives', 'No Added Salt'],
            'nutritional_facts' => [
                'energy' => '342 kcal',
                'protein' => '9.2g',
                'carbs' => '73.5g',
                'fat' => '0.8g',
                'fiber' => '14.0g',
            ],
            'rehydration_guide' => 'Add 1 cup of warm water to 1/3 cup of flakes. Let sit for 5-8 minutes or add directly into curries, soups, and biryanis.',
            'storage_instructions' => 'Store in a cool, dry place. Reseal the zip lock pouch immediately after use.',
            'status' => 'published',
            'is_featured' => true,
            'base_price' => 119.00,
        ]);
        $p1->collections()->sync([$colBestsellers->id, $colPantry->id]);

        $v1_100 = $p1->variants()->create([
            'name' => '100g Stand-up Pouch',
            'weight_grams' => 100,
            'sku' => 'ORV-ROF-100G',
            'barcode' => '8901234567011',
            'mrp' => 149.00,
            'selling_price' => 119.00,
            'cost_price' => 37.50,
            'stock_quantity' => 150,
            'low_stock_threshold' => 20,
        ]);

        $v1_200 = $p1->variants()->create([
            'name' => '200g Eco Pouch',
            'weight_grams' => 200,
            'sku' => 'ORV-ROF-200G',
            'barcode' => '8901234567012',
            'mrp' => 279.00,
            'selling_price' => 219.00,
            'cost_price' => 75.00,
            'stock_quantity' => 80,
            'low_stock_threshold' => 15,
        ]);

        $v1_500 = $p1->variants()->create([
            'name' => '500g Kitchen Pack',
            'weight_grams' => 500,
            'sku' => 'ORV-ROF-500G',
            'barcode' => '8901234567013',
            'mrp' => 649.00,
            'selling_price' => 499.00,
            'cost_price' => 187.50,
            'stock_quantity' => 40,
            'low_stock_threshold' => 10,
        ]);
        $p1->syncBasePrice();

        // Product 2: Dehydrated Garlic Cloves
        $p2 = Product::create([
            'name' => 'Whole Dehydrated Garlic Cloves',
            'slug' => 'whole-dehydrated-garlic-cloves',
            'category_id' => $catVeg->id,
            'short_description' => 'Peeled and gently dehydrated garlic cloves packed with authentic allicin aroma.',
            'description' => 'Never peel garlic again! Our farm-fresh garlic cloves are dehydrated at low temperatures to keep natural enzymes intact. Great for tadka, roasts, and oils.',
            'ingredients' => ['100% Pure Garlic Cloves'],
            'nutritional_facts' => [
                'energy' => '332 kcal',
                'protein' => '16.8g',
                'carbs' => '64.0g',
                'fat' => '0.7g',
            ],
            'rehydration_guide' => 'Crush or soak in warm water for 10 minutes, or drop whole into hot oil/ghee for tadka.',
            'storage_instructions' => 'Keep away from moisture in airtight pouch.',
            'status' => 'published',
            'is_featured' => true,
            'base_price' => 149.00,
        ]);
        $p2->collections()->sync([$colBestsellers->id]);

        $p2->variants()->createMany([
            [
                'name' => '100g Resealable Pouch',
                'weight_grams' => 100,
                'sku' => 'ORV-DGC-100G',
                'barcode' => '8901234567021',
                'mrp' => 189.00,
                'selling_price' => 149.00,
                'cost_price' => 58.00,
                'stock_quantity' => 100,
                'low_stock_threshold' => 15,
            ],
            [
                'name' => '200g Resealable Pouch',
                'weight_grams' => 200,
                'sku' => 'ORV-DGC-200G',
                'barcode' => '8901234567022',
                'mrp' => 349.00,
                'selling_price' => 279.00,
                'cost_price' => 110.00,
                'stock_quantity' => 50,
                'low_stock_threshold' => 10,
            ],
        ]);
        $p2->syncBasePrice();

        // Product 3: Kasuri Methi
        $p3 = Product::create([
            'name' => 'Nagauri Kasuri Methi Leaves',
            'slug' => 'nagauri-kasuri-methi-leaves',
            'category_id' => $catHerbs->id,
            'short_description' => 'Handpicked shade-dehydrated fenugreek leaves from Nagaur, Rajasthan.',
            'description' => 'Renowned for unmatched aroma and green chlorophyll color. No stalks, only tender dehydrated leaves.',
            'ingredients' => ['100% Pure Fenugreek (Kasuri Methi) Leaves'],
            'nutritional_facts' => [
                'energy' => '323 kcal',
                'protein' => '23.0g',
                'carbs' => '58.0g',
                'fat' => '6.4g',
            ],
            'rehydration_guide' => 'Crush between palms and sprinkle directly over hot gravies, paneer dishes, or paratha dough.',
            'storage_instructions' => 'Reseal tightly after use to prevent aroma loss.',
            'status' => 'published',
            'is_featured' => true,
            'base_price' => 79.00,
        ]);
        $p3->collections()->sync([$colPantry->id]);

        $p3->variants()->createMany([
            [
                'name' => '50g Kraft Pouch',
                'weight_grams' => 50,
                'sku' => 'ORV-NKM-50G',
                'barcode' => '8901234567031',
                'mrp' => 99.00,
                'selling_price' => 79.00,
                'cost_price' => 24.00,
                'stock_quantity' => 200,
                'low_stock_threshold' => 25,
            ],
            [
                'name' => '100g Kraft Pouch',
                'weight_grams' => 100,
                'sku' => 'ORV-NKM-100G',
                'barcode' => '8901234567032',
                'mrp' => 179.00,
                'selling_price' => 139.00,
                'cost_price' => 45.00,
                'stock_quantity' => 120,
                'low_stock_threshold' => 20,
            ],
        ]);
        $p3->syncBasePrice();

        // -------------------------------------------------------------
        // Phase 4: Suppliers Master
        // -------------------------------------------------------------
        $supMahuva = Supplier::create([
            'name' => 'Mahuva Onion Producers Co-op',
            'contact_person' => 'Ramesh Patel',
            'phone' => '+91 9426123456',
            'email' => 'ramesh@mahuvacoop.example',
            'location' => 'Mahuva Mandi, Bhavnagar, Gujarat',
            'gstin' => '24AAACM1234C1Z1',
            'payment_terms' => 'Net 15 Days',
            'notes' => 'Primary high-solid white & red onion farm aggregator.',
        ]);

        $supNashik = Supplier::create([
            'name' => 'Nashik Agro Fresh Mandi',
            'contact_person' => 'Sanjay Deshmukh',
            'phone' => '+91 9822987654',
            'email' => 'sanjay@nashikmandi.example',
            'location' => 'Lasalgaon / Nashik, Maharashtra',
            'gstin' => '27AABCN5678D1Z8',
            'payment_terms' => 'Cash on Delivery / RTGS',
            'notes' => 'Grade-A Lasalgaon garlic and red onion bulbs.',
        ]);

        $supNagaur = Supplier::create([
            'name' => 'Nagaur Organic Herb Farmers',
            'contact_person' => 'Bhanwar Singh',
            'phone' => '+91 9784112233',
            'email' => 'bhanwar@nagaurherb.example',
            'location' => 'Nagaur, Rajasthan',
            'gstin' => '08AACPN9012E1Z4',
            'payment_terms' => 'Advance 50%, 50% on Delivery',
            'notes' => 'Exclusive geographical GI Kasuri Methi harvest.',
        ]);

        // -------------------------------------------------------------
        // Phase 4: Raw Materials Master (Inventory Tier 1)
        // -------------------------------------------------------------
        $rawOnion = RawMaterial::create([
            'name' => 'Fresh Red Onion (Nashik Grade-A)',
            'category' => 'Vegetable',
            'unit' => 'kg',
            'current_stock_kg' => 900.00, // 1000kg purchased - 100kg processed = 900kg remaining
            'reorder_threshold_kg' => 150.00,
            'average_cost_per_kg' => 25.00,
        ]);

        $rawGarlic = RawMaterial::create([
            'name' => 'Fresh Garlic Bulbs',
            'category' => 'Vegetable',
            'unit' => 'kg',
            'current_stock_kg' => 500.00,
            'reorder_threshold_kg' => 100.00,
            'average_cost_per_kg' => 60.00,
        ]);

        $rawMethi = RawMaterial::create([
            'name' => 'Fresh Nagauri Methi Leaves',
            'category' => 'Herb',
            'unit' => 'kg',
            'current_stock_kg' => 200.00,
            'reorder_threshold_kg' => 50.00,
            'average_cost_per_kg' => 40.00,
        ]);

        // -------------------------------------------------------------
        // Phase 4: Raw Material Purchases
        // -------------------------------------------------------------
        RawMaterialPurchase::create([
            'raw_material_id' => $rawOnion->id,
            'supplier_id' => $supMahuva->id,
            'purchase_date' => '2026-11-15',
            'invoice_challan_no' => 'INV-MH-2026-891',
            'quantity_kg' => 1000.00,
            'rate_per_kg' => 25.00,
            'total_cost' => 25000.00,
            'notes' => 'First harvest lot. Solid content ~14%, moisture ~86%.',
        ]);

        RawMaterialPurchase::create([
            'raw_material_id' => $rawGarlic->id,
            'supplier_id' => $supNashik->id,
            'purchase_date' => '2026-11-16',
            'invoice_challan_no' => 'INV-NSK-4412',
            'quantity_kg' => 500.00,
            'rate_per_kg' => 60.00,
            'total_cost' => 30000.00,
            'notes' => 'Grade-A garlic cloves for machine peeling & slicing.',
        ]);

        RawMaterialPurchase::create([
            'raw_material_id' => $rawMethi->id,
            'supplier_id' => $supNagaur->id,
            'purchase_date' => '2026-11-17',
            'invoice_challan_no' => 'CH-NGR-104',
            'quantity_kg' => 200.00,
            'rate_per_kg' => 40.00,
            'total_cost' => 8000.00,
            'notes' => 'Freshly cut tender leaves with zero weeds.',
        ]);

        // -------------------------------------------------------------
        // Phase 4: Core Dehydration Batch & Packaging Matrix Execution
        // 100kg Fresh Red Onion -> 8kg Dehydrated Yield (92% Shrinkage)
        // -> Distributed into 50x 100g pouches + 15x 200g pouches
        // -------------------------------------------------------------
        $batch = ProductionBatch::create([
            'batch_code' => 'BATCH-202611-ON01',
            'product_id' => $p1->id,
            'raw_material_id' => $rawOnion->id,
            'raw_input_weight_kg' => 100.00,
            'raw_material_cost' => 2500.00, // 100kg * ₹25
            'other_overheads_cost' => 500.00, // electricity + dehydrator running overhead
            'dehydrated_yield_kg' => 8.00, // 8kg out of 100kg
            'shrinkage_percentage' => 92.00,
            'yield_percentage' => 8.00,
            'cost_per_dried_kg' => 375.00, // Total cost ₹3000 / 8kg
            'dehydrator_machine_id' => 'DEHYDRATOR-01',
            'operator_id' => $admin->id,
            'status' => 'completed',
            'mfd_date' => '2026-11-18',
            'expiry_date' => '2027-11-18',
            'processing_notes' => 'Washed, peeled, sliced 3mm, dehydrated at 58C for 16 hours. Crisp crunch achieved.',
        ]);

        // Packaging Matrix (8kg = 8000 grams distributed):
        // 1) 50 pouches of 100g = 5000g (cost: ₹37.50 / pouch)
        BatchPackagingItem::create([
            'production_batch_id' => $batch->id,
            'product_variant_id' => $v1_100->id,
            'pouch_size_grams' => 100,
            'quantity_pouches_packed' => 50,
            'total_grams_allocated' => 5000.00,
            'unit_cost_allocated' => 37.50,
        ]);

        // 2) 15 pouches of 200g = 3000g (cost: ₹75.00 / pouch)
        BatchPackagingItem::create([
            'production_batch_id' => $batch->id,
            'product_variant_id' => $v1_200->id,
            'pouch_size_grams' => 200,
            'quantity_pouches_packed' => 15,
            'total_grams_allocated' => 3000.00,
            'unit_cost_allocated' => 75.00,
        ]);
    }
}
