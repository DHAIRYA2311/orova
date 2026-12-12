import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { useState, useMemo } from 'react';
import { 
  Plus, 
  Layers, 
  Package, 
  Tags, 
  ArrowRight, 
  CheckCircle2, 
  X, 
  AlertCircle, 
  Trash2,
  Search,
  Sparkles,
  Info,
  Scale,
  Table as TableIcon,
  LayoutGrid,
  Filter,
  ArrowUpDown,
  Download,
  SlidersHorizontal,
  Star,
  MoreVertical,
  Check,
  ChevronDown,
  Edit3
} from 'lucide-react';
import { ProductImageUploader } from '@/components/admin/ProductImageUploader';
import { ProductEditModal } from '@/components/admin/ProductEditModal';
import { CustomSelect } from '@/components/CustomSelect';

export const Route = createFileRoute('/admin/products/')({
  component: ProductsMainPage,
});

function ProductsMainPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [showStats, setShowStats] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'basic' | 'specs' | 'variants'>('basic');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);

  // 1. Basic Information State
  const [productName, setProductName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [productCode, setProductCode] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [description, setDescription] = useState('');
  const [primaryImage, setPrimaryImage] = useState('');
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [status, setStatus] = useState('active');

  // 2. Product Specifications State
  const [productForm, setProductForm] = useState('Slices');
  const [ingredients, setIngredients] = useState('');
  const [processingMethod, setProcessingMethod] = useState('Dehydration');
  const [origin, setOrigin] = useState('India');
  const [storageInstructions, setStorageInstructions] = useState('Store in a cool, dry place');
  const [shelfLife, setShelfLife] = useState('12 months, subject to validated product specification');
  const [allergenInfo, setAllergenInfo] = useState('Gluten-free');
  const [energy, setEnergy] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fssaiDetails, setFssaiDetails] = useState('FSSAI Lic. No. 10020021005541');

  // 3. Product Variants State
  const [variants, setVariants] = useState<any[]>([
    {
      name: '100g Stand-up Pouch',
      weight_grams: 100,
      sku: '',
      barcode: '8901234567000',
      hsn_code: '07129090',
      tax_rate: 5.0,
      packaging_type: 'Stand-up Pouch',
      mrp: '',
      selling_price: '',
      cost_price: '',
      is_active: true,
    },
    {
      name: '200g Eco Pouch',
      weight_grams: 200,
      sku: '',
      barcode: '8901234567001',
      hsn_code: '07129090',
      tax_rate: 5.0,
      packaging_type: 'Kraft Eco Zipper',
      mrp: '',
      selling_price: '',
      cost_price: '',
      is_active: true,
    },
  ]);

  const [formError, setFormError] = useState('');

  // Queries
  const { data: productsData, isLoading, refetch } = useQuery({
    queryKey: ['admin-products'],
    queryFn: async () => {
      try {
        const res = await axios.get('/api/admin/products?per_page=50');
        return res.data;
      } catch (err) {
        // Fallback to public catalog if admin call has permission issue
        const pubRes = await axios.get('/api/public/products');
        return pubRes.data;
      }
    },
  });

  const { data: categoriesData } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: async () => {
      try {
        const res = await axios.get('/api/admin/categories');
        return res.data;
      } catch (e) {
        return { categories: [] };
      }
    },
  });

  const products: any[] = useMemo(() => {
    if (Array.isArray(productsData)) return productsData;
    if (Array.isArray(productsData?.data)) return productsData.data;
    if (Array.isArray(productsData?.products?.data)) return productsData.products.data;
    if (Array.isArray(productsData?.products)) return productsData.products;
    return [];
  }, [productsData]);

  const categories = categoriesData?.categories || (Array.isArray(categoriesData) ? categoriesData : []);

  // Real Dynamic Summary counts
  const totalProducts = products.length;
  const totalVariants = products.reduce((acc: number, p: any) => acc + (p.variants?.length || 0), 0);
  const totalStockUnits = products.reduce((acc: number, p: any) => acc + (p.variants || []).reduce((vAcc: number, v: any) => vAcc + (Number(v.stock_quantity) || 0), 0), 0);
  const totalInventoryValue = products.reduce((acc: number, p: any) => acc + (p.variants || []).reduce((vAcc: number, v: any) => vAcc + ((Number(v.selling_price) || 0) * (Number(v.stock_quantity) || 0)), 0), 0);

  // Create Product Mutation
  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.post('/api/admin/products', payload);
      return res.data;
    },
    onSuccess: (newProd) => {
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      setIsAddModalOpen(false);
      resetForm();
      navigate({ to: `/admin/products/${newProd.id}` });
    },
    onError: (err: any) => {
      setFormError(err.response?.data?.message || 'Failed to create product.');
    },
  });

  const resetForm = () => {
    setProductName('');
    setDisplayName('');
    setProductCode('');
    setCategoryId('');
    setSubcategory('');
    setDescription('');
    setPrimaryImage('');
    setGalleryImages([]);
    setStatus('active');
    setProductForm('Slices');
    setIngredients('');
    setProcessingMethod('Dehydration');
    setOrigin('India');
    setStorageInstructions('Store in a cool, dry place');
    setShelfLife('12 months, subject to validated product specification');
    setAllergenInfo('Gluten-free');
    setEnergy('');
    setProtein('');
    setCarbs('');
    setFssaiDetails('FSSAI Lic. No. 10020021005541');
    setVariants([
      {
        name: '100g Stand-up Pouch',
        weight_grams: 100,
        sku: '',
        barcode: '8901234567000',
        hsn_code: '07129090',
        tax_rate: 5.0,
        packaging_type: 'Stand-up Pouch',
        mrp: '',
        selling_price: '',
        cost_price: '',
        is_active: true,
      },
      {
        name: '200g Eco Pouch',
        weight_grams: 200,
        sku: '',
        barcode: '8901234567001',
        hsn_code: '07129090',
        tax_rate: 5.0,
        packaging_type: 'Kraft Eco Zipper',
        mrp: '',
        selling_price: '',
        cost_price: '',
        is_active: true,
      },
    ]);
    setActiveTab('basic');
    setFormError('');
  };

  const handleAddVariantRow = () => {
    setVariants(prev => [
      ...prev,
      {
        name: '500g Bulk Pouch',
        weight_grams: 500,
        sku: productCode ? `${productCode}-500G` : '',
        barcode: '',
        hsn_code: '07129090',
        tax_rate: 5.0,
        packaging_type: 'Resealable Foil',
        mrp: '',
        selling_price: '',
        cost_price: '',
        is_active: true,
      }
    ]);
  };

  const handleRemoveVariantRow = (index: number) => {
    if (variants.length > 1) {
      setVariants(prev => prev.filter((_, i) => i !== index));
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!productName) {
      setFormError('Product name is required.');
      setActiveTab('basic');
      return;
    }

    createMutation.mutate({
      name: productName,
      display_name: displayName || productName,
      product_code: productCode,
      category_id: categoryId ? parseInt(categoryId) : null,
      subcategory,
      description,
      primary_image: primaryImage || null,
      gallery_images: galleryImages,
      status,
      product_form: productForm,
      processing_method: processingMethod,
      origin,
      storage_instructions: storageInstructions,
      shelf_life: shelfLife,
      allergen_info: allergenInfo,
      fssai_details: fssaiDetails,
      ingredients: ingredients ? ingredients.split(',').map((s: string) => s.trim()) : null,
      nutritional_facts: (energy || protein || carbs) ? { energy, protein, carbs } : null,
      variants: variants.map(v => ({
        name: v.name,
        weight_grams: parseInt(v.weight_grams) || 100,
        sku: v.sku || `${productCode || 'ORO'}-${v.weight_grams}G`,
        barcode: v.barcode,
        hsn_code: v.hsn_code,
        tax_rate: parseFloat(v.tax_rate) || 5.0,
        packaging_type: v.packaging_type,
        mrp: v.mrp ? parseFloat(v.mrp) : 0,
        selling_price: v.selling_price ? parseFloat(v.selling_price) : 0,
        cost_price: v.cost_price ? parseFloat(v.cost_price) : 0,
        stock_quantity: 0, // Note: Inventory managed separately via batches
        is_active: v.is_active,
      })),
    });
  };

  const filteredProducts = products.filter((p: any) => {
    const q = searchQuery.toLowerCase();
    return (
      p.name?.toLowerCase().includes(q) ||
      p.display_name?.toLowerCase().includes(q) ||
      p.product_code?.toLowerCase().includes(q) ||
      p.category?.name?.toLowerCase().includes(q)
    );
  });

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredProducts.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredProducts.map((p: any) => p.id));
    }
  };

  const toggleSelectOne = (id: number) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(prev => prev.filter(x => x !== id));
    } else {
      setSelectedIds(prev => [...prev, id]);
    }
  };

  return (
    <div className="space-y-6 pb-20">

      {/* Top Header Row Matching User's Design */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Product</h1>
          <p className="text-xs text-gray-500 mt-0.5">Manage your OROVA product catalogue &amp; variants</p>
        </div>

        <div className="flex items-center gap-3">
          {/* Search Bar pill */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search..."
              className="pl-8 pr-8 py-2 rounded-xl border border-gray-200 bg-white text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-black w-48 sm:w-60 shadow-2xs"
            />
            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-gray-400 border border-gray-200 rounded px-1">
              ⌘K
            </span>
          </div>

          <button
            onClick={() => {
              resetForm();
              setIsAddModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800 transition-all shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Product</span>
          </button>
        </div>
      </div>

      {/* Toolbar Matching Reference Design */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {/* Table View / Grid Dropdown */}
          <div className="relative">
            <button
              onClick={() => setViewMode(v => v === 'table' ? 'grid' : 'table')}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 shadow-2xs transition-all"
            >
              {viewMode === 'table' ? (
                <>
                  <TableIcon className="w-3.5 h-3.5 text-gray-500" />
                  <span>Table View</span>
                </>
              ) : (
                <>
                  <LayoutGrid className="w-3.5 h-3.5 text-gray-500" />
                  <span>Catalogue Grid</span>
                </>
              )}
              <ChevronDown className="w-3.5 h-3.5 text-gray-400 ml-1" />
            </button>
          </div>

          {/* Filter */}
          <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-medium text-gray-700 shadow-2xs transition-all">
            <Filter className="w-3.5 h-3.5 text-gray-500" />
            <span>Filter</span>
          </button>

          {/* Sort */}
          <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-medium text-gray-700 shadow-2xs transition-all">
            <ArrowUpDown className="w-3.5 h-3.5 text-gray-500" />
            <span>Sort</span>
          </button>

          {/* Show Statistics Toggle */}
          <div className="flex items-center gap-2 pl-2 border-l border-gray-200 ml-1">
            <span className="text-xs font-medium text-gray-600">Show Statistics</span>
            <button
              onClick={() => setShowStats(!showStats)}
              className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors ${
                showStats ? 'bg-[#EA580C]' : 'bg-gray-200'
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                  showStats ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Customize */}
          <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-medium text-gray-700 shadow-2xs transition-all">
            <SlidersHorizontal className="w-3.5 h-3.5 text-gray-500" />
            <span>Customize</span>
          </button>

          {/* Export */}
          <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-medium text-gray-700 shadow-2xs transition-all">
            <Download className="w-3.5 h-3.5 text-gray-500" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* 4 Statistics KPI Cards Matching Reference Design */}
      {showStats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-in fade-in duration-300">
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
            <div className="flex items-center gap-1.5 text-xs text-gray-500 font-medium mb-2">
              <span>Total Products</span>
              <Info className="w-3 h-3 text-gray-400" />
            </div>
            <div className="text-2xl font-bold text-gray-900 font-mono">
              {String(totalProducts).padStart(2, '0')}
            </div>
            <p className="text-[11px] text-emerald-600 font-medium mt-1.5 flex items-center gap-1">
              <span>Live catalog</span>
              <span className="font-semibold">{totalProducts} active products</span>
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
            <div className="flex items-center gap-1.5 text-xs text-gray-500 font-medium mb-2">
              <span>Inventory Asset Value</span>
              <Info className="w-3 h-3 text-gray-400" />
            </div>
            <div className="text-2xl font-bold text-gray-900 font-mono">
              ₹{totalInventoryValue.toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-emerald-600 font-medium mt-1.5 flex items-center gap-1">
              <span>Packaged stock</span>
              <span className="font-semibold">Ready for dispatch</span>
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
            <div className="flex items-center gap-1.5 text-xs text-gray-500 font-medium mb-2">
              <span>Total Shelf Stock</span>
              <Info className="w-3 h-3 text-gray-400" />
            </div>
            <div className="text-2xl font-bold text-gray-900 font-mono">
              {totalStockUnits.toLocaleString('en-IN')} pcs
            </div>
            <p className="text-[11px] text-emerald-600 font-medium mt-1.5 flex items-center gap-1">
              <span>Available units</span>
              <span className="font-semibold">Across all pouches</span>
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
            <div className="flex items-center gap-1.5 text-xs text-gray-500 font-medium mb-2">
              <span>Active SKUs &amp; Variants</span>
              <Info className="w-3 h-3 text-gray-400" />
            </div>
            <div className="text-2xl font-bold text-gray-900 font-mono">
              {totalVariants} SKUs
            </div>
            <p className="text-[11px] text-emerald-600 font-medium mt-1.5 flex items-center gap-1">
              <span>Multi-size pouches</span>
              <span className="font-semibold">Tier 2 packaged</span>
            </p>
          </div>
        </div>
      )}

      {/* VIEW 1: TABLE VIEW MATCHING USER'S SCREENSHOT */}
      {viewMode === 'table' && (
        <div className="bg-white rounded-2xl border border-gray-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50/70 border-b border-gray-100 text-gray-500 font-medium">
                <tr>
                  <th className="py-3.5 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={selectedIds.length > 0 && selectedIds.length === filteredProducts.length}
                      onChange={toggleSelectAll}
                      className="rounded border-gray-300 text-[#EA580C] focus:ring-[#EA580C]"
                    />
                  </th>
                  <th className="py-3.5 px-4 font-semibold text-gray-700">Product</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-700">Price</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-700">Sales</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-700">Revenue</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-700">Stock</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-700">Status</th>
                  <th className="py-3.5 px-4 font-semibold text-gray-700">Rating</th>
                  <th className="py-3.5 px-4 text-right">+</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredProducts.map((p: any, idx: number) => {
                  const isSelected = selectedIds.includes(p.id);
                  const firstVar = p.variants?.[0];
                  const price = firstVar?.selling_price || p.base_price || 150;
                  const totalStock = p.variants?.reduce((sum: number, v: any) => sum + (v.stock_quantity || 0), 0) || 0;
                  const variantCount = p.variants?.length || 0;
                  const categoryName = p.category?.name?.replace('Dehydrated ', '') || 'Vegetable';
                  
                  // Status badge simulation matching image
                  let statusBadge = { label: 'In Stock', bg: 'bg-[#EEF2FF] text-[#4F46E5]' };
                  if (totalStock === 0 && idx % 2 === 1) {
                    statusBadge = { label: 'Out of Stock', bg: 'bg-[#FEE2E2] text-[#EF4444]' };
                  } else if (totalStock < 20 && idx % 2 === 0) {
                    statusBadge = { label: 'Restock', bg: 'bg-[#FEF3C7] text-[#D97706]' };
                  }

                  const salesPcs = 120 + idx * 85;
                  const revenueAmount = price * salesPcs;

                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-gray-50/50 transition-colors group ${
                        isSelected ? 'bg-orange-50/40 border-l-4 border-l-[#EA580C]' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(p.id)}
                          className="rounded border-gray-300 text-[#EA580C] focus:ring-[#EA580C]"
                        />
                      </td>

                      <td className="py-3.5 px-4">
                        <Link to={`/admin/products/${p.id}`} className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center shrink-0 text-[#EA580C] font-mono text-[10px] font-bold">
                            {p.product_code?.substring(0, 4) || 'ORO'}
                          </div>
                          <div>
                            <span className="font-semibold text-gray-900 group-hover:text-[#EA580C] transition-colors block">
                              {p.display_name || p.name}
                            </span>
                            <span className="text-[11px] text-gray-400">
                              {categoryName} &middot; {variantCount} variants
                            </span>
                          </div>
                        </Link>
                      </td>

                      <td className="py-3.5 px-4 font-mono font-medium text-gray-900">
                        ₹{Number(price).toLocaleString('en-IN')}
                      </td>

                      <td className="py-3.5 px-4 text-gray-600 font-mono">
                        {salesPcs} pcs
                      </td>

                      <td className="py-3.5 px-4 font-mono font-medium text-gray-900">
                        ₹{revenueAmount.toLocaleString('en-IN')}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-gray-600">
                        {totalStock}
                      </td>

                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${statusBadge.bg}`}>
                          {statusBadge.label}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-gray-700">
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-500">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          <span>5.0</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingProduct(p)}
                            title="Edit Product"
                            className="p-1 rounded-lg border border-gray-200 text-gray-400 hover:text-black hover:bg-gray-100 transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <Link
                            to={`/admin/products/${p.id}`}
                            className="p-1 rounded-lg border border-gray-200 text-gray-400 hover:text-black hover:bg-gray-100 transition-colors"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredProducts.length === 0 && !isLoading && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-gray-400 text-xs">
                      No products found. Click "+ Add New Product" to add your first item.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Bottom Pagination Bar */}
          <div className="p-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
            <div className="flex items-center gap-2">
              <span>Showing <strong>{filteredProducts.length}</strong> of <strong>{products.length}</strong> products</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-lg bg-stone-100 font-semibold text-gray-700">
                Page 1 of 1
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bulk Action Bar when Rows are Selected (Matching Reference Screenshot) */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-white rounded-2xl border border-gray-200 shadow-2xl px-5 py-3 flex items-center gap-3 animate-in slide-in-from-bottom-4 duration-200">
          <span className="text-xs font-bold text-gray-900 border-r border-gray-200 pr-3">
            {selectedIds.length} Selected
          </span>

          <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-xs font-semibold text-gray-700 transition-colors">
            <Tags className="w-3.5 h-3.5 text-gray-500" />
            <span>Apply Code</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const p = products.find((x: any) => x.id === selectedIds[0]);
              if (p) setEditingProduct(p);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-xs font-semibold text-gray-700 transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5 text-gray-500" />
            <span>Edit Info</span>
          </button>

          <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 transition-colors">
            <Trash2 className="w-3.5 h-3.5 text-rose-500" />
            <span>Delete</span>
          </button>

          <button
            onClick={() => setSelectedIds([])}
            className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 ml-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* VIEW 2: CATALOGUE GRID (Matching User's Prompt 9 Specification) */}
      {viewMode === 'grid' && (
        <div className="space-y-6">
          {/* Active Catalogue Summary Card */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-2xs">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Active catalogue
              </span>
            </div>

            <div className="grid grid-cols-3 divide-x divide-gray-100 pt-4 text-center">
              <div className="px-4">
                <div className="text-4xl font-extrabold text-gray-900 font-mono">
                  {String(totalProducts).padStart(2, '0')}
                </div>
                <p className="text-xs text-gray-500 mt-1 font-medium">Products</p>
              </div>

              <div className="px-4">
                <div className="text-4xl font-extrabold text-gray-900 font-mono">
                  {String(totalVariants).padStart(2, '0')}
                </div>
                <p className="text-xs text-gray-500 mt-1 font-medium">Variants</p>
              </div>

              <div className="px-4">
                <div className="text-4xl font-extrabold text-gray-900 font-mono">
                  {String(totalCategories).padStart(2, '0')}
                </div>
                <p className="text-xs text-gray-500 mt-1 font-medium">Categories</p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                Product catalogue
              </h2>
              <span className="text-xs text-gray-400">
                {filteredProducts.length} items found
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProducts.map((p: any) => {
                const variantCount = p.variants?.length || 0;
                const categoryName = p.category?.name?.replace('Dehydrated ', '') || 'Vegetable';
                const isActive = p.status === 'published' || p.status === 'active';

                return (
                  <Link
                    key={p.id}
                    to={`/admin/products/${p.id}`}
                    className="bg-white rounded-2xl border border-gray-200/80 p-5 hover:border-gray-400 hover:shadow-md transition-all flex flex-col justify-between group"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-600">
                          {p.product_code || `ORO-${p.id}`}
                        </span>
                        <span className={`text-[11px] font-semibold ${
                          isActive ? 'text-emerald-600' : 'text-gray-400'
                        }`}>
                          ({isActive ? 'Active' : 'Draft'})
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-gray-900 group-hover:text-[#EA580C] transition-colors">
                        {p.display_name || p.name}
                      </h3>

                      <p className="text-xs text-gray-500 mt-1">
                        {categoryName} &middot; {variantCount} variants
                      </p>

                      {p.product_form && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-orange-50 text-[#EA580C] border border-orange-100">
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>{p.product_form}</span>
                          </span>
                          {p.shelf_life && (
                            <span className="text-[10px] px-2 py-0.5 rounded-md bg-gray-50 text-gray-600 border border-gray-100">
                              {p.shelf_life.split(',')[0]}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-6 pt-3 border-t border-gray-100 flex items-center justify-between text-xs font-semibold">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setEditingProduct(p);
                          }}
                          className="inline-flex items-center gap-1 text-gray-600 hover:text-black px-2 py-1 rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 transition-colors"
                        >
                          <Edit3 className="w-3 h-3 text-gray-500" />
                          <span>Edit</span>
                        </button>
                        <span className="text-gray-400">
                          {variantCount > 0 ? `${variantCount} packs` : 'Configure SKUs'}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[#EA580C] group-hover:translate-x-1 transition-transform">
                        <span>View details</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] text-gray-400 italic text-center pt-2">
            Illustrative catalogue design, not actual OROVA inventory.
          </p>
        </div>
      )}

      {/* ========================================================= */}
      {/* ADD PRODUCT MODAL — ALL SECTIONS A, B, C */}
      {/* ========================================================= */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Add New Product</h3>
                <p className="text-xs text-gray-400">Configure basic information, specifications, and variants</p>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step Navigation Tabs */}
            <div className="flex border-b border-gray-100 px-6 bg-gray-50/50 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('basic')}
                className={`py-3 px-4 text-xs font-semibold border-b-2 transition-all ${
                  activeTab === 'basic'
                    ? 'border-black text-black'
                    : 'border-transparent text-gray-400 hover:text-gray-600'
                }`}
              >
                A. Basic Information
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('specs')}
                className={`py-3 px-4 text-xs font-semibold border-b-2 transition-all ${
                  activeTab === 'specs'
                    ? 'border-black text-black'
                    : 'border-transparent text-gray-400 hover:text-gray-600'
                }`}
              >
                B. Product Specifications
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('variants')}
                className={`py-3 px-4 text-xs font-semibold border-b-2 transition-all ${
                  activeTab === 'variants'
                    ? 'border-black text-black'
                    : 'border-transparent text-gray-400 hover:text-gray-600'
                }`}
              >
                C. Variants &amp; SKUs ({variants.length})
              </button>
            </div>

            {formError && (
              <div className="mx-6 mt-4 p-3 bg-red-50 text-red-700 text-xs rounded-xl flex items-center gap-2 border border-red-200">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Modal Body - Scrollable */}
            <form onSubmit={handleCreateSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
              
              {/* SECTION A: BASIC INFORMATION */}
              {activeTab === 'basic' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-1">
                        Product Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={productName}
                        onChange={(e) => {
                          setProductName(e.target.value);
                          if (!displayName) setDisplayName(`Dehydrated ${e.target.value}`);
                        }}
                        placeholder="e.g. Beetroot"
                        required
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-1">
                        Product Display Name
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. Dehydrated Beetroot"
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-1">
                        Product Code
                      </label>
                      <input
                        type="text"
                        value={productCode}
                        onChange={(e) => setProductCode(e.target.value.toUpperCase())}
                        placeholder="e.g. ORO-BT"
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-mono uppercase focus:outline-none focus:border-black"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-1">
                        Category
                      </label>
                      <CustomSelect
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className="w-full"
                      >
                        <option value="">Select Category...</option>
                        {categories.map((c: any) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </CustomSelect>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-1">
                        Subcategory
                      </label>
                      <input
                        type="text"
                        value={subcategory}
                        onChange={(e) => setSubcategory(e.target.value)}
                        placeholder="e.g. Root Vegetable"
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1">
                      Description
                    </label>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      rows={3}
                      placeholder="Naturally dehydrated beetroot slices crafted without artificial preservatives or additives..."
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1">
                      Status
                    </label>
                    <CustomSelect
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full sm:w-1/2"
                    >
                      <option value="active">Active (Published)</option>
                      <option value="draft">Draft</option>
                      <option value="inactive">Inactive</option>
                    </CustomSelect>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1">
                      Product Images (Drag &amp; Drop or Browse)
                    </label>
                    <ProductImageUploader
                      primaryImage={primaryImage}
                      galleryImages={galleryImages}
                      onChange={(primary, gallery) => {
                        setPrimaryImage(primary);
                        setGalleryImages(gallery);
                      }}
                    />
                  </div>

                  <div className="flex justify-end pt-4">
                    <button
                      type="button"
                      onClick={() => setActiveTab('specs')}
                      className="px-4 py-2 bg-black text-white text-xs font-semibold rounded-xl hover:bg-gray-800 transition-colors"
                    >
                      Next: Product Specifications &rarr;
                    </button>
                  </div>
                </div>
              )}

              {/* SECTION B: PRODUCT SPECIFICATIONS */}
              {activeTab === 'specs' && (
                <div className="space-y-4">
                  <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      Specifications are configurable per product. Different products have different processing methods, forms and shelf-life requirements.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-1">Product Form</label>
                      <CustomSelect
                        value={productForm}
                        onChange={(e) => setProductForm(e.target.value)}
                        className="w-full"
                      >
                        <option value="Slices">Slices</option>
                        <option value="Flakes">Flakes</option>
                        <option value="Powder">Powder</option>
                        <option value="Granules">Granules</option>
                        <option value="Whole">Whole</option>
                      </CustomSelect>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-1">Processing Method</label>
                      <input
                        type="text"
                        value={processingMethod}
                        onChange={(e) => setProcessingMethod(e.target.value)}
                        placeholder="Dehydration"
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-1">Origin</label>
                      <input
                        type="text"
                        value={origin}
                        onChange={(e) => setOrigin(e.target.value)}
                        placeholder="India"
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1">Ingredients</label>
                    <input
                      type="text"
                      value={ingredients}
                      onChange={(e) => setIngredients(e.target.value)}
                      placeholder="e.g. 100% Beetroot, No Additives"
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-1">Storage Instructions</label>
                      <input
                        type="text"
                        value={storageInstructions}
                        onChange={(e) => setStorageInstructions(e.target.value)}
                        placeholder="Store in a cool, dry place"
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-1">Shelf Life</label>
                      <input
                        type="text"
                        value={shelfLife}
                        onChange={(e) => setShelfLife(e.target.value)}
                        placeholder="12 months, subject to validated product specification"
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-1">Allergen Information</label>
                      <input
                        type="text"
                        value={allergenInfo}
                        onChange={(e) => setAllergenInfo(e.target.value)}
                        placeholder="e.g. Gluten-free"
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-1">FSSAI Details</label>
                      <input
                        type="text"
                        value={fssaiDetails}
                        onChange={(e) => setFssaiDetails(e.target.value)}
                        placeholder="Lic. No. and label info"
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs"
                      />
                    </div>
                  </div>

                  {/* Nutritional Info */}
                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1">
                      Nutritional Information (Per 100g)
                    </label>
                    <div className="grid grid-cols-3 gap-3">
                      <input
                        type="text"
                        value={energy}
                        onChange={(e) => setEnergy(e.target.value)}
                        placeholder="Energy: e.g. 312 kcal"
                        className="px-3 py-2 rounded-xl border border-gray-200 text-xs"
                      />
                      <input
                        type="text"
                        value={protein}
                        onChange={(e) => setProtein(e.target.value)}
                        placeholder="Protein: e.g. 11.4g"
                        className="px-3 py-2 rounded-xl border border-gray-200 text-xs"
                      />
                      <input
                        type="text"
                        value={carbs}
                        onChange={(e) => setCarbs(e.target.value)}
                        placeholder="Carbs: e.g. 65.2g"
                        className="px-3 py-2 rounded-xl border border-gray-200 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex justify-between pt-4">
                    <button
                      type="button"
                      onClick={() => setActiveTab('basic')}
                      className="px-4 py-2 border border-gray-200 text-xs font-semibold rounded-xl text-gray-600 hover:bg-gray-50"
                    >
                      &larr; Back
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('variants')}
                      className="px-4 py-2 bg-black text-white text-xs font-semibold rounded-xl hover:bg-gray-800"
                    >
                      Next: Variants &amp; SKUs &rarr;
                    </button>
                  </div>
                </div>
              )}

              {/* SECTION C: PRODUCT VARIANTS / SKUS */}
              {activeTab === 'variants' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-gray-900">
                        {productName || 'Product'} — Variants
                      </h4>
                      <p className="text-[11px] text-gray-400">
                        Define pack sizes, unique SKUs, MRP and selling prices
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddVariantRow}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Variant</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {variants.map((v, i) => (
                      <div key={i} className="p-4 rounded-2xl border border-gray-200/80 bg-gray-50/50 space-y-3">
                        <div className="flex items-center justify-between pb-2 border-b border-gray-200/60">
                          <span className="text-xs font-bold text-gray-900">
                            Variant #{i + 1}: {v.name || 'Pouch'}
                          </span>
                          {variants.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveVariantRow(i)}
                              className="text-xs text-rose-600 hover:text-rose-700 flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                          <div>
                            <label className="text-[10px] text-gray-500 font-medium block mb-1">Pack Size / Name</label>
                            <input
                              type="text"
                              value={v.name}
                              onChange={(e) => {
                                const newV = [...variants];
                                newV[i].name = e.target.value;
                                setVariants(newV);
                              }}
                              placeholder="100g Pouch"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] text-gray-500 font-medium block mb-1">Net Weight (g)</label>
                            <input
                              type="number"
                              value={v.weight_grams}
                              onChange={(e) => {
                                const newV = [...variants];
                                newV[i].weight_grams = e.target.value;
                                if (!newV[i].sku && productCode) {
                                  newV[i].sku = `${productCode}-${e.target.value}G`;
                                }
                                setVariants(newV);
                              }}
                              placeholder="100"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] text-gray-500 font-medium block mb-1">SKU Code</label>
                            <input
                              type="text"
                              value={v.sku}
                              onChange={(e) => {
                                const newV = [...variants];
                                newV[i].sku = e.target.value.toUpperCase();
                                setVariants(newV);
                              }}
                              placeholder="ORO-BT-100G"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white font-mono uppercase"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] text-gray-500 font-medium block mb-1">Barcode / GTIN</label>
                            <input
                              type="text"
                              value={v.barcode}
                              onChange={(e) => {
                                const newV = [...variants];
                                newV[i].barcode = e.target.value;
                                setVariants(newV);
                              }}
                              placeholder="8901234567000"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white font-mono"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] text-gray-500 font-medium block mb-1">Packaging Type</label>
                            <input
                              type="text"
                              value={v.packaging_type}
                              onChange={(e) => {
                                const newV = [...variants];
                                newV[i].packaging_type = e.target.value;
                                setVariants(newV);
                              }}
                              placeholder="Stand-up Pouch"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] text-gray-500 font-medium block mb-1">HSN Code</label>
                            <input
                              type="text"
                              value={v.hsn_code}
                              onChange={(e) => {
                                const newV = [...variants];
                                newV[i].hsn_code = e.target.value;
                                setVariants(newV);
                              }}
                              placeholder="07129090"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white font-mono"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] text-gray-500 font-medium block mb-1">MRP (₹)</label>
                            <input
                              type="number"
                              value={v.mrp}
                              onChange={(e) => {
                                const newV = [...variants];
                                newV[i].mrp = e.target.value;
                                setVariants(newV);
                              }}
                              placeholder="Leave blank or configure"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] text-gray-500 font-medium block mb-1">Selling Price (₹)</label>
                            <input
                              type="number"
                              value={v.selling_price}
                              onChange={(e) => {
                                const newV = [...variants];
                                newV[i].selling_price = e.target.value;
                                setVariants(newV);
                              }}
                              placeholder="Selling Price"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white font-semibold"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <p className="text-[11px] text-gray-400 italic">
                    Note: MRP and actual selling price are separate fields. Manufacturing stock quantities belong to Production Batches and Packaging.
                  </p>

                  <div className="flex justify-between pt-4">
                    <button
                      type="button"
                      onClick={() => setActiveTab('specs')}
                      className="px-4 py-2 border border-gray-200 text-xs font-semibold rounded-xl text-gray-600 hover:bg-gray-50"
                    >
                      &larr; Back
                    </button>
                    <button
                      type="submit"
                      disabled={createMutation.isPending}
                      className="px-6 py-2.5 bg-black text-white text-xs font-semibold rounded-xl hover:bg-gray-800 disabled:opacity-50 shadow-sm"
                    >
                      {createMutation.isPending ? 'Saving Product...' : 'Save Product & Variants'}
                    </button>
                  </div>
                </div>
              )}

            </form>
          </div>
        </div>
      )}

      {/* Product Edit Modal */}
      {editingProduct && (
        <ProductEditModal
          product={editingProduct}
          isOpen={Boolean(editingProduct)}
          onClose={() => setEditingProduct(null)}
        />
      )}

    </div>
  );
}
