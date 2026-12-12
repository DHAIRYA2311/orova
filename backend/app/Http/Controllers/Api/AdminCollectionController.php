<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Collection;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class AdminCollectionController extends Controller
{
    public function index()
    {
        return response()->json(Collection::withCount('products')->get());
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'slug' => 'nullable|string|unique:collections,slug',
            'description' => 'nullable|string',
            'banner_image' => 'nullable|string',
            'is_featured' => 'boolean',
            'is_active' => 'boolean',
            'product_ids' => 'nullable|array',
            'product_ids.*' => 'exists:products,id',
        ]);

        if (empty($validated['slug'])) {
            $validated['slug'] = Str::slug($validated['name']);
        }

        $collection = Collection::create($validated);

        if (!empty($validated['product_ids'])) {
            $collection->products()->sync($validated['product_ids']);
        }

        return response()->json($collection->load('products'), 201);
    }

    public function show($id)
    {
        return response()->json(Collection::with('products')->findOrFail($id));
    }

    public function update(Request $request, $id)
    {
        $collection = Collection::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'slug' => "sometimes|required|string|unique:collections,slug,{$id}",
            'description' => 'nullable|string',
            'banner_image' => 'nullable|string',
            'is_featured' => 'boolean',
            'is_active' => 'boolean',
            'product_ids' => 'nullable|array',
            'product_ids.*' => 'exists:products,id',
        ]);

        $collection->update($validated);

        if (isset($validated['product_ids'])) {
            $collection->products()->sync($validated['product_ids']);
        }

        return response()->json($collection->load('products'));
    }

    public function destroy($id)
    {
        $collection = Collection::findOrFail($id);
        $collection->delete();
        return response()->json(['message' => 'Collection deleted']);
    }
}
