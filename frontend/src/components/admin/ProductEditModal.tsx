import React, { useState, useEffect } from 'react';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { X, Check, AlertCircle, Info, Sparkles, Image as ImageIcon } from 'lucide-react';
import { ProductImageUploader } from './ProductImageUploader';
import { CustomSelect } from '@/components/CustomSelect';

interface ProductEditModalProps {
  product: any;
  isOpen: boolean;
  onClose: () => void;
  onUpdated?: (updatedProduct: any) => void;
}

export function ProductEditModal({
  product,
  isOpen,
  onClose,
  onUpdated,
}: ProductEditModalProps) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'basic' | 'specs' | 'images'>('basic');
  const [formError, setFormError] = useState('');

  // Form States
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [productCode, setProductCode] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('active');

  // Specs
  const [productForm, setProductForm] = useState('Slices');
  const [processingMethod, setProcessingMethod] = useState('Dehydration');
  const [origin, setOrigin] = useState('India');
  const [ingredients, setIngredients] = useState('');
  const [storageInstructions, setStorageInstructions] = useState('');
  const [shelfLife, setShelfLife] = useState('');
  const [allergenInfo, setAllergenInfo] = useState('');
  const [fssaiDetails, setFssaiDetails] = useState('');
  const [energy, setEnergy] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');

  // Images
  const [primaryImage, setPrimaryImage] = useState('');
  const [galleryImages, setGalleryImages] = useState<string[]>([]);

  // Fetch Categories
  const { data: categoriesData } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/categories');
      return res.data;
    },
  });
  const categories = categoriesData?.categories || [];

  // Populate data when product changes
  useEffect(() => {
    if (product) {
      setName(product.name || '');
      setDisplayName(product.display_name || product.name || '');
      setProductCode(product.product_code || '');
      setCategoryId(product.category_id ? String(product.category_id) : '');
      setSubcategory(product.subcategory || '');
      setDescription(product.description || '');
      setStatus(product.status === 'published' || product.status === 'active' ? 'active' : (product.status === 'archived' ? 'inactive' : 'draft'));

      setProductForm(product.product_form || 'Slices');
      setProcessingMethod(product.processing_method || 'Dehydration');
      setOrigin(product.origin || 'India');
      setIngredients(Array.isArray(product.ingredients) ? product.ingredients.join(', ') : (product.ingredients || ''));
      setStorageInstructions(product.storage_instructions || '');
      setShelfLife(product.shelf_life || '');
      setAllergenInfo(product.allergen_info || '');
      setFssaiDetails(product.fssai_details || '');

      const nutrition = product.nutritional_facts || {};
      setEnergy(nutrition.energy || '');
      setProtein(nutrition.protein || '');
      setCarbs(nutrition.carbs || '');

      setPrimaryImage(product.primary_image || '');
      setGalleryImages(Array.isArray(product.gallery_images) ? product.gallery_images : []);
      setFormError('');
      setActiveTab('basic');
    }
  }, [product, isOpen]);

  // Update Mutation
  const updateMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.put(`/api/admin/products/${product.id}`, payload);
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-product-detail', String(product.id)] });
      if (onUpdated) onUpdated(updated);
      onClose();
    },
    onError: (err: any) => {
      setFormError(err.response?.data?.message || 'Failed to update product details.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!name.trim()) {
      setFormError('Product name is required.');
      setActiveTab('basic');
      return;
    }

    const payload: any = {
      name,
      display_name: displayName || name,
      product_code: productCode,
      category_id: categoryId ? parseInt(categoryId) : null,
      subcategory,
      description,
      status,
      product_form: productForm,
      processing_method: processingMethod,
      origin,
      storage_instructions: storageInstructions,
      shelf_life: shelfLife,
      allergen_info: allergenInfo,
      fssai_details: fssaiDetails,
      ingredients: ingredients ? ingredients.split(',').map((s: string) => s.trim()).filter(Boolean) : null,
      nutritional_facts: (energy || protein || carbs) ? { energy, protein, carbs } : null,
      primary_image: primaryImage || null,
      gallery_images: galleryImages,
    };

    updateMutation.mutate(payload);
  };

  if (!isOpen || !product) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-lg font-bold text-gray-900">
              Edit Product Details
            </h3>
            <p className="text-xs text-gray-400">
              Editing <span className="font-semibold text-gray-700">{product.display_name || product.name}</span> ({product.product_code || `ORO-${product.id}`})
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg transition-colors"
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
            1. Basic Information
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
            2. Specifications
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('images')}
            className={`py-3 px-4 text-xs font-semibold border-b-2 transition-all ${
              activeTab === 'images'
                ? 'border-black text-black'
                : 'border-transparent text-gray-400 hover:text-gray-600'
            }`}
          >
            3. Product Images ({primaryImage ? 1 + galleryImages.length : 0})
          </button>
        </div>

        {formError && (
          <div className="mx-6 mt-4 p-3 bg-red-50 text-red-700 text-xs rounded-xl flex items-center gap-2 border border-red-200">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Modal Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {/* TAB 1: BASIC INFORMATION */}
          {activeTab === 'basic' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    Product Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Beetroot"
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">
                    Display Name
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
                    placeholder="ORO-BT"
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
                  placeholder="Naturally dehydrated farm-fresh slices crafted without artificial preservatives..."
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

              <div className="flex justify-end pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setActiveTab('specs')}
                  className="px-5 py-2 bg-black text-white text-xs font-semibold rounded-xl hover:bg-gray-800 transition-colors"
                >
                  Next: Specifications &rarr;
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: SPECIFICATIONS */}
          {activeTab === 'specs' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Product Form</label>
                  <select
                    value={productForm}
                    onChange={(e) => setProductForm(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs"
                  >
                    <option value="Slices">Slices</option>
                    <option value="Flakes">Flakes</option>
                    <option value="Powder">Powder</option>
                    <option value="Granules">Granules</option>
                    <option value="Whole">Whole</option>
                  </select>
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
                    placeholder="Lic. No. 10020021005541"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
              </div>

              {/* Nutritional Info */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">
                  Nutritional Facts (Per 100g)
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

              <div className="flex justify-between pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setActiveTab('basic')}
                  className="px-4 py-2 border border-gray-200 text-xs font-semibold rounded-xl text-gray-600 hover:bg-gray-50"
                >
                  &larr; Back
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('images')}
                  className="px-5 py-2 bg-black text-white text-xs font-semibold rounded-xl hover:bg-gray-800"
                >
                  Next: Product Images &rarr;
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: PRODUCT IMAGES (DRAG & DROP + MANUAL UPLOAD) */}
          {activeTab === 'images' && (
            <div className="space-y-4">
              <div className="p-3 bg-orange-50 rounded-xl border border-orange-200/80 text-xs text-orange-800 flex items-start gap-2">
                <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-[#EA580C]" />
                <span>
                  Upload multiple product images via drag &amp; drop or browse. The first or starred image serves as the primary catalog thumbnail.
                </span>
              </div>

              {/* Compact Drag & Drop + Manual Uploader */}
              <ProductImageUploader
                primaryImage={primaryImage}
                galleryImages={galleryImages}
                onChange={(primary, gallery) => {
                  setPrimaryImage(primary);
                  setGalleryImages(gallery);
                }}
              />

              <div className="flex justify-between pt-6 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setActiveTab('specs')}
                  className="px-4 py-2 border border-gray-200 text-xs font-semibold rounded-xl text-gray-600 hover:bg-gray-50"
                >
                  &larr; Back
                </button>
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="px-6 py-2.5 bg-black text-white text-xs font-semibold rounded-xl hover:bg-gray-800 disabled:opacity-50 transition-colors shadow-sm"
                >
                  {updateMutation.isPending ? 'Saving Changes...' : 'Save Product Details'}
                </button>
              </div>
            </div>
          )}

        </form>
      </div>
    </div>
  );
}

export default ProductEditModal;
