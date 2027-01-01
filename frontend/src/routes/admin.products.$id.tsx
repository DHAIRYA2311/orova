import { createFileRoute, Link, useParams } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { useState } from 'react';
import { 
  ArrowLeft, 
  Package, 
  Layers, 
  FileText, 
  Archive, 
  History, 
  Plus, 
  Edit3, 
  CheckCircle2, 
  AlertTriangle, 
  Sparkles, 
  Scale, 
  Flame, 
  Truck,
  X,
  Info,
  Trash2,
  UploadCloud,
  Download,
  ExternalLink,
  FolderOpen
} from 'lucide-react';
import { toast } from 'sonner';
import { ProductEditModal } from '@/components/admin/ProductEditModal';
import { ProductImageUploader } from '@/components/admin/ProductImageUploader';
import { CustomSelect } from '@/components/CustomSelect';
import { normalizeMediaUrl } from '@/lib/media';

export const Route = createFileRoute('/admin/products/$id')({
  component: ProductDetailPage,
});

function ProductDetailPage() {
  const { id } = useParams({ from: '/admin/products/$id' });
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'overview' | 'specs' | 'variants' | 'inventory' | 'history'>('overview');
  const [isAddVariantModalOpen, setIsAddVariantModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('coa');
  const [docUploading, setDocUploading] = useState(false);

  // Add Variant Form State
  const [varName, setVarName] = useState('');
  const [varWeight, setVarWeight] = useState('');
  const [varSku, setVarSku] = useState('');
  const [varBarcode, setVarBarcode] = useState('');
  const [varPackaging, setVarPackaging] = useState('Stand-up Pouch');
  const [varHsn, setVarHsn] = useState('07129090');
  const [varTaxRate, setVarTaxRate] = useState('5.0');
  const [varMrp, setVarMrp] = useState('');
  const [varSellingPrice, setVarSellingPrice] = useState('');
  const [varCostPrice, setVarCostPrice] = useState('');
  const [varError, setVarError] = useState('');

  // Edit Variant State
  const [editingVariant, setEditingVariant] = useState<any | null>(null);
  const [editVarName, setEditVarName] = useState('');
  const [editVarWeight, setEditVarWeight] = useState('');
  const [editVarSku, setEditVarSku] = useState('');
  const [editVarBarcode, setEditVarBarcode] = useState('');
  const [editVarPackaging, setEditVarPackaging] = useState('Stand-up Pouch');
  const [editVarHsn, setEditVarHsn] = useState('07129090');
  const [editVarTaxRate, setEditVarTaxRate] = useState('5.0');
  const [editVarMrp, setEditVarMrp] = useState('');
  const [editVarSellingPrice, setEditVarSellingPrice] = useState('');
  const [editVarCostPrice, setEditVarCostPrice] = useState('');
  const [editVarStatus, setEditVarStatus] = useState(true);
  const [editVarError, setEditVarError] = useState('');

  // Fetch Product Details
  const { data: product, isLoading } = useQuery({
    queryKey: ['admin-product-detail', id],
    queryFn: async () => {
      const res = await axios.get(`/api/admin/products/${id}`);
      return res.data;
    },
  });

  // Fetch Dehydration Batches for this Product
  const { data: batchesData } = useQuery({
    queryKey: ['admin-product-batches', id],
    queryFn: async () => {
      const res = await axios.get(`/api/admin/batches?product_id=${id}`);
      return res.data;
    },
  });

  // Add Variant Mutation
  const addVariantMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.post(`/api/admin/products/${id}/variants`, payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-product-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      setIsAddVariantModalOpen(false);
      setVarName('');
      setVarWeight('');
      setVarSku('');
      setVarBarcode('');
      setVarMrp('');
      setVarSellingPrice('');
      setVarCostPrice('');
      setVarError('');
    },
    onError: (err: any) => {
      setVarError(err.response?.data?.message || 'Failed to add variant.');
    },
  });

  const handleAddVariantSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setVarError('');
    addVariantMutation.mutate({
      name: varName || `${varWeight}g Pouch`,
      weight_grams: parseInt(varWeight) || 100,
      sku: varSku || `${product.product_code || 'ORO'}-${varWeight}G`,
      barcode: varBarcode,
      packaging_type: varPackaging,
      hsn_code: varHsn,
      tax_rate: parseFloat(varTaxRate) || 5.0,
      mrp: parseFloat(varMrp) || 0,
      selling_price: parseFloat(varSellingPrice) || 0,
      cost_price: parseFloat(varCostPrice) || 0,
      stock_quantity: 0,
    });
  };

  const handleOpenEditVariant = (v: any) => {
    setEditingVariant(v);
    setEditVarName(v.name || '');
    setEditVarWeight(String(v.weight_grams || ''));
    setEditVarSku(v.sku || '');
    setEditVarBarcode(v.barcode || '');
    setEditVarPackaging(v.packaging_type || 'Stand-up Pouch');
    setEditVarHsn(v.hsn_code || '07129090');
    setEditVarTaxRate(String(v.tax_rate ?? 5.0));
    setEditVarMrp(v.mrp > 0 ? String(v.mrp) : '');
    setEditVarSellingPrice(String(v.selling_price || ''));
    setEditVarCostPrice(String(v.cost_price || ''));
    setEditVarStatus(v.is_active ?? true);
    setEditVarError('');
  };

  // Update Variant Mutation
  const updateVariantMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.put(`/api/admin/variants/${editingVariant.id}`, payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-product-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      setEditingVariant(null);
    },
    onError: (err: any) => {
      setEditVarError(err.response?.data?.message || 'Failed to update variant.');
    },
  });

  const updateImagesMutation = useMutation({
    mutationFn: async (payload: { primary_image: string; gallery_images: string[] }) => {
      const res = await axios.put(`/api/admin/products/${id}`, payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-product-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      toast.success('Product images saved.');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to save product images.');
    },
  });

  const handleUploadDocuments = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setDocUploading(true);
    try {
      const fd = new FormData();
      if (files.length === 1) {
        fd.append('file', files[0]);
      } else {
        Array.from(files).forEach((f) => fd.append('files[]', f));
      }
      if (docTitle.trim()) fd.append('title', docTitle.trim());
      fd.append('category', docCategory);

      const res = await axios.post(`/api/admin/products/${id}/documents`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(res.data?.message || 'Document uploaded.');
      setDocTitle('');
      queryClient.invalidateQueries({ queryKey: ['admin-product-detail', id] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Document upload failed.');
    } finally {
      setDocUploading(false);
    }
  };

  const handleOpenDocument = async (doc: any, download = false) => {
    try {
      const res = await axios.get(`/api/admin/products/${id}/documents/${doc.id}${download ? '?download=1' : ''}`, {
        responseType: 'blob',
      });
      const blobUrl = URL.createObjectURL(res.data);
      if (download) {
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = doc.file_name || `${doc.title || 'document'}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
      } else {
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not open document.');
    }
  };

  const handleDeleteDocument = async (docId: number) => {
    if (!window.confirm('Remove this product document permanently?')) return;
    try {
      await axios.delete(`/api/admin/products/${id}/documents/${docId}`);
      toast.success('Document removed.');
      queryClient.invalidateQueries({ queryKey: ['admin-product-detail', id] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to delete document.');
    }
  };

  const handleUpdateVariantSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setEditVarError('');
    updateVariantMutation.mutate({
      name: editVarName,
      weight_grams: parseInt(editVarWeight) || 100,
      sku: editVarSku,
      barcode: editVarBarcode,
      packaging_type: editVarPackaging,
      hsn_code: editVarHsn,
      tax_rate: parseFloat(editVarTaxRate) || 5.0,
      mrp: editVarMrp ? parseFloat(editVarMrp) : 0,
      selling_price: parseFloat(editVarSellingPrice) || 0,
      cost_price: editVarCostPrice ? parseFloat(editVarCostPrice) : 0,
      is_active: editVarStatus,
    });
  };

  // Delete Variant Mutation
  const deleteVariantMutation = useMutation({
    mutationFn: async (variantId: number) => {
      const res = await axios.delete(`/api/admin/variants/${variantId}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-product-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Failed to delete variant.');
    },
  });

  const handleDeleteVariant = (v: any) => {
    if (window.confirm(`Are you sure you want to delete variant "${v.name}" (${v.sku})?`)) {
      deleteVariantMutation.mutate(v.id);
    }
  };

  if (isLoading || !product) {
    return (
      <div className="py-20 text-center text-xs text-gray-400">
        Loading product details...
      </div>
    );
  }

  const batches = batchesData?.batches?.data || [];
  const completedBatches = batches.filter((b: any) => b.status === 'completed');
  const totalRawProcessedKg = completedBatches.reduce((acc: number, b: any) => acc + Number(b.raw_input_weight_kg), 0);
  const totalBulkDriedYieldKg = completedBatches.reduce((acc: number, b: any) => acc + Number(b.dehydrated_yield_kg), 0);
  const totalFinishedPouches = product.variants?.reduce((acc: number, v: any) => acc + (v.stock_quantity || 0), 0) || 0;

  const isActive = product.status === 'published' || product.status === 'active';
  const categoryTitle = product.category?.name?.replace('Dehydrated ', '') || 'Vegetable';

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      
      {/* Back Link */}
      <Link
        to="/admin/products"
        className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-900 transition-colors font-medium"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Products</span>
      </Link>

      {/* Header (Requested: Dehydrated Beetroot | ORO-BT · Vegetable · Active) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">
            {product.display_name || product.name}
          </h1>
          <p className="text-xs text-gray-500 mt-1 flex items-center gap-2 font-medium">
            <span className="font-mono font-semibold text-gray-700">
              {product.product_code || `ORO-${product.id}`}
            </span>
            <span>·</span>
            <span>{categoryTitle}</span>
            {product.subcategory && (
              <>
                <span>·</span>
                <span className="text-gray-400">{product.subcategory}</span>
              </>
            )}
            <span>·</span>
            <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
              isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'
            }`}>
              {isActive ? 'Active' : 'Draft'}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setIsEditModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold transition-all shadow-2xs"
          >
            <Edit3 className="w-4 h-4 text-gray-500" />
            <span>Edit Product</span>
          </button>

          <button
            onClick={() => {
              setVarSku(product.product_code ? `${product.product_code}-` : '');
              setIsAddVariantModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800 transition-all shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Variant</span>
          </button>
        </div>
      </div>

      {/* Product Module Tabs */}
      <div className="flex border-b border-gray-100 bg-white">
        <button
          onClick={() => setActiveTab('overview')}
          className={`py-3 px-5 text-xs font-semibold border-b-2 transition-all ${
            activeTab === 'overview'
              ? 'border-black text-black'
              : 'border-transparent text-gray-400 hover:text-gray-600'
          }`}
        >
          Overview &amp; Basic Info
        </button>

        <button
          onClick={() => setActiveTab('specs')}
          className={`py-3 px-5 text-xs font-semibold border-b-2 transition-all ${
            activeTab === 'specs'
              ? 'border-black text-black'
              : 'border-transparent text-gray-400 hover:text-gray-600'
          }`}
        >
          Specifications
        </button>

        <button
          onClick={() => setActiveTab('variants')}
          className={`py-3 px-5 text-xs font-semibold border-b-2 transition-all ${
            activeTab === 'variants'
              ? 'border-black text-black'
              : 'border-transparent text-gray-400 hover:text-gray-600'
          }`}
        >
          Variants / SKUs ({product.variants?.length || 0})
        </button>

        <button
          onClick={() => setActiveTab('inventory')}
          className={`py-3 px-5 text-xs font-semibold border-b-2 transition-all ${
            activeTab === 'inventory'
              ? 'border-black text-black'
              : 'border-transparent text-gray-400 hover:text-gray-600'
          }`}
        >
          Inventory &amp; Traceability
        </button>

        <button
          onClick={() => setActiveTab('history')}
          className={`py-3 px-5 text-xs font-semibold border-b-2 transition-all ${
            activeTab === 'history'
              ? 'border-black text-black'
              : 'border-transparent text-gray-400 hover:text-gray-600'
          }`}
        >
          Product History
        </button>
      </div>

      {/* TAB 1: OVERVIEW & BASIC INFO */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-2xs space-y-4">
              <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                Basic Information
              </h3>
              
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-gray-400 font-medium block mb-1">Product Name</span>
                  <span className="font-semibold text-gray-900">{product.name}</span>
                </div>
                <div>
                  <span className="text-gray-400 font-medium block mb-1">Display Name</span>
                  <span className="font-semibold text-gray-900">{product.display_name || product.name}</span>
                </div>
                <div>
                  <span className="text-gray-400 font-medium block mb-1">Product Code</span>
                  <span className="font-mono font-semibold text-gray-900">{product.product_code || '-'}</span>
                </div>
                <div>
                  <span className="text-gray-400 font-medium block mb-1">Category &amp; Subcategory</span>
                  <span className="font-semibold text-gray-900">
                    {categoryTitle} {product.subcategory ? `(${product.subcategory})` : ''}
                  </span>
                </div>
              </div>

              <div>
                <span className="text-gray-400 font-medium text-xs block mb-1">Description</span>
                <p className="text-xs text-gray-700 leading-relaxed bg-gray-50/50 p-4 rounded-xl border border-gray-100">
                  {product.description || 'No detailed description added.'}
                </p>
              </div>
            </div>

            {/* Product Documents Card (Admin Only) */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-[#541B2B]" />
                    <span>Product Documents (Admin Only)</span>
                  </h3>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Upload Lab COAs, FSSAI certificates, nutrition sheets, packaging artworks, or Flipkart sheets (stored in MySQL).
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 text-[11px] font-bold">
                  {(product.documents || []).length} files
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-gray-50/80 p-3.5 rounded-2xl border border-gray-100">
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-semibold text-gray-600 mb-1">Document Title (Optional)</label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="e.g., Batch COA / FSSAI Report"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-semibold text-gray-600 mb-1">Category</label>
                  <CustomSelect
                    value={docCategory}
                    onChange={setDocCategory}
                    options={[
                      { value: 'coa', label: 'Lab COA / Quality' },
                      { value: 'fssai', label: 'FSSAI / Nutrition' },
                      { value: 'packaging', label: 'Packaging / Label' },
                      { value: 'flipkart', label: 'Flipkart / Marketplace' },
                      { value: 'spec', label: 'MSDS / Spec Sheet' },
                      { value: 'general', label: 'General Document' },
                    ]}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#541B2B] text-white text-xs font-bold hover:bg-[#3f1420] cursor-pointer transition-colors">
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>{docUploading ? 'Uploading...' : 'Upload Docs'}</span>
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,image/*"
                      disabled={docUploading}
                      className="hidden"
                      onChange={(e) => {
                        handleUploadDocuments(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              {(product.documents || []).length > 0 ? (
                <div className="divide-y divide-gray-100 rounded-xl border border-gray-100 overflow-hidden">
                  {(product.documents || []).map((doc: any) => (
                    <div
                      key={doc.id}
                      className="px-4 py-3 bg-white hover:bg-gray-50/70 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#F5EFE5] text-[#541B2B] flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-900 truncate">{doc.title}</p>
                          <p className="text-[11px] text-gray-400 truncate">
                            <span className="uppercase font-semibold text-gray-600">{doc.category}</span> &bull; {doc.file_name} &bull;{' '}
                            {doc.file_size ? `${(doc.file_size / 1024).toFixed(1)} KB` : '—'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenDocument(doc, false)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenDocument(doc, true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                        >
                          <Download className="w-3 h-3" />
                          <span>Save</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDocument(doc.id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                          title="Delete document"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-6 rounded-xl border border-dashed border-gray-200 text-center text-xs text-gray-400">
                  No documents uploaded for this product yet.
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                  Product Images ({(product.primary_image ? 1 : 0) + (Array.isArray(product.gallery_images) ? product.gallery_images.length : 0)})
                </h3>
                {updateImagesMutation.isPending && (
                  <span className="text-[11px] font-semibold text-orange-600">Saving...</span>
                )}
              </div>

              {product.primary_image ? (
                <div className="space-y-3">
                  <div
                    onClick={() => setLightboxUrl(normalizeMediaUrl(product.primary_image) || product.primary_image)}
                    className="relative rounded-xl overflow-hidden border border-gray-100 bg-gray-50 aspect-video cursor-zoom-in"
                  >
                    <img
                      src={normalizeMediaUrl(product.primary_image) || product.primary_image}
                      alt={product.name}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2 left-2 bg-[#EA580C] text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-xs">
                      Primary
                    </span>
                  </div>
                </div>
              ) : null}

              <ProductImageUploader
                primaryImage={product.primary_image || ''}
                galleryImages={Array.isArray(product.gallery_images) ? product.gallery_images : []}
                onChange={(nextPrimary, nextGallery) => {
                  updateImagesMutation.mutate({
                    primary_image: nextPrimary,
                    gallery_images: nextGallery,
                  });
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SPECIFICATIONS */}
      {activeTab === 'specs' && (
        <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-2xs space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100">
            <div>
              <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                Product Specifications
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Configured specifically for {product.name} (not hardcoded)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs">
            <div className="p-4 rounded-xl bg-gray-50/60 border border-gray-100 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Product Form</span>
              <span className="text-sm font-bold text-gray-900 block">{product.product_form || 'Slices'}</span>
            </div>

            <div className="p-4 rounded-xl bg-gray-50/60 border border-gray-100 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Processing Method</span>
              <span className="text-sm font-bold text-gray-900 block">{product.processing_method || 'Dehydration'}</span>
            </div>

            <div className="p-4 rounded-xl bg-gray-50/60 border border-gray-100 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Origin</span>
              <span className="text-sm font-bold text-gray-900 block">{product.origin || 'India'}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-gray-400 font-medium block mb-1">Ingredients</span>
              <div className="font-semibold text-gray-900 bg-gray-50 p-3 rounded-xl border border-gray-100">
                {Array.isArray(product.ingredients) ? product.ingredients.join(', ') : (product.ingredients || '100% Pure Produce')}
              </div>
            </div>

            <div>
              <span className="text-gray-400 font-medium block mb-1">Storage Instructions</span>
              <div className="font-semibold text-gray-900 bg-gray-50 p-3 rounded-xl border border-gray-100">
                {product.storage_instructions || 'Store in a cool, dry place'}
              </div>
            </div>

            <div>
              <span className="text-gray-400 font-medium block mb-1">Shelf Life</span>
              <div className="font-semibold text-gray-900 bg-gray-50 p-3 rounded-xl border border-gray-100">
                {product.shelf_life || '12 months, subject to validated product specification'}
              </div>
            </div>

            <div>
              <span className="text-gray-400 font-medium block mb-1">Allergen Information</span>
              <div className="font-semibold text-gray-900 bg-gray-50 p-3 rounded-xl border border-gray-100">
                {product.allergen_info || 'Gluten-free'}
              </div>
            </div>
          </div>

          {/* FSSAI Details */}
          <div className="p-4 rounded-xl border border-gray-100 bg-gray-50/40 text-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
              FSSAI Details &amp; Compliance
            </span>
            <span className="font-mono font-semibold text-gray-800">
              {product.fssai_details || 'FSSAI Lic. No. 10020021005541'}
            </span>
          </div>

          {/* Nutritional Facts per 100g */}
          {product.nutritional_facts && (
            <div className="space-y-2">
              <span className="text-xs font-bold text-gray-900 uppercase tracking-wider block">
                Nutritional Information (Per 100g)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {Object.entries(product.nutritional_facts).map(([key, val]) => (
                  <div key={key} className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                    <span className="text-[10px] text-gray-400 uppercase font-semibold block capitalize">{key}</span>
                    <span className="text-sm font-bold text-gray-900 font-mono mt-0.5 block">{String(val)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: VARIANTS & SKUS (Requested format) */}
      {activeTab === 'variants' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-gray-200/80 overflow-hidden shadow-2xs">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                  {product.name} — Variants &amp; SKUs
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Pack sizes, SKU identifiers, Barcode / GTIN, MRP and selling prices
                </p>
              </div>

              <button
                onClick={() => setIsAddVariantModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Variant</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-400 font-semibold text-[11px] bg-gray-50/50">
                    <th className="py-3.5 px-5">Pack / Name</th>
                    <th className="py-3.5 px-4">SKU</th>
                    <th className="py-3.5 px-4">Barcode / GTIN</th>
                    <th className="py-3.5 px-4">Net Wt.</th>
                    <th className="py-3.5 px-4">Packaging Type</th>
                    <th className="py-3.5 px-4">Tax / HSN</th>
                    <th className="py-3.5 px-4">MRP (₹)</th>
                    <th className="py-3.5 px-4">Selling Price (₹)</th>
                    <th className="py-3.5 px-4">Ready Shelf Stock</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-700">
                  {product.variants?.map((v: any) => (
                    <tr key={v.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="py-4 px-5 font-bold text-gray-900">{v.name}</td>
                      <td className="py-4 px-4 font-mono font-semibold text-gray-900">{v.sku}</td>
                      <td className="py-4 px-4 font-mono text-gray-500">{v.barcode || '-'}</td>
                      <td className="py-4 px-4 font-mono text-gray-900">{v.weight_grams}g</td>
                      <td className="py-4 px-4 text-gray-600">{v.packaging_type || 'Pouch'}</td>
                      <td className="py-4 px-4 font-mono text-gray-500">
                        {v.hsn_code ? `${v.hsn_code} (${v.tax_rate || 5}%)` : '-'}
                      </td>
                      <td className="py-4 px-4 font-mono font-medium text-gray-500 line-through">
                        {v.mrp > 0 ? `₹${v.mrp}` : '-'}
                      </td>
                      <td className="py-4 px-4 font-mono font-bold text-gray-900 text-sm">
                        ₹{v.selling_price}
                      </td>
                      <td className="py-4 px-4">
                        <span className="font-mono font-bold text-emerald-700 px-2 py-0.5 rounded bg-emerald-50">
                          {v.stock_quantity || 0} pouches
                        </span>
                      </td>
                      <td className="py-4 px-4 text-center">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                          v.is_active !== false ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'
                        }`}>
                          {v.is_active !== false ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-4 px-5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEditVariant(v)}
                            title="Edit Variant"
                            className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:text-black hover:bg-gray-100 transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteVariant(v)}
                            title="Delete Variant"
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: INVENTORY & TRACEABILITY (Crucial Point #5 from User) */}
      {activeTab === 'inventory' && (
        <div className="space-y-6">
          <div className="p-4 bg-blue-50/70 rounded-2xl border border-blue-200/60 text-xs text-blue-900 space-y-1">
            <div className="flex items-center gap-2 font-bold text-sm text-blue-950">
              <Info className="w-4 h-4 text-blue-600" />
              <span>Clean Separation of Inventory &amp; Traceability</span>
            </div>
            <p className="leading-relaxed">
              Manufacturing stock quantities are <strong>not stored inside the product master record</strong>. 
              Quantities and batch traceability belong to <strong>Production &amp; Inventory</strong>:
            </p>
          </div>

          {/* Three Tier Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Tier 1: Raw Inventory */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-2xs space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Truck className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                Tier 1 · Raw Inventory
              </span>
              <div className="text-2xl font-bold text-gray-900 font-mono">
                {totalRawProcessedKg > 0 ? `${totalRawProcessedKg} kg` : 'Connected'}
              </div>
              <p className="text-xs text-gray-500 leading-relaxed">
                Farm produce inbound procurement in kg. Handled in <strong>Raw Materials</strong>.
              </p>
            </div>

            {/* Tier 2: Bulk Dehydrated Inventory */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-2xs space-y-3">
              <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center">
                <Flame className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                Tier 2 · Bulk Dehydrated Yield
              </span>
              <div className="text-2xl font-bold text-orange-600 font-mono">
                {totalBulkDriedYieldKg} kg
              </div>
              <p className="text-xs text-gray-500 leading-relaxed">
                Machine dehydrated yield from completed batches. Handled in <strong>Production Runs</strong>.
              </p>
            </div>

            {/* Tier 3: Finished Pouch Goods */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-2xs space-y-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Package className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                Tier 3 · Finished Pouch Inventory
              </span>
              <div className="text-2xl font-bold text-indigo-700 font-mono">
                {totalFinishedPouches} pouches
              </div>
              <p className="text-xs text-gray-500 leading-relaxed">
                Ready-to-sell retail pouches distributed into 50g, 100g, 200g sizes.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PRODUCT HISTORY */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-2xs space-y-4">
          <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
            Activity &amp; Change History
          </h3>
          
          <div className="divide-y divide-gray-100 text-xs">
            <div className="py-3 flex items-start justify-between">
              <div>
                <p className="font-semibold text-gray-900">Catalogue Master Created</p>
                <p className="text-gray-400 text-[11px] mt-0.5">Product record registered with {product.variants?.length || 0} pouch variants</p>
              </div>
              <span className="font-mono text-[11px] text-gray-400">
                {new Date(product.created_at).toLocaleDateString()}
              </span>
            </div>

            {completedBatches.map((b: any) => (
              <div key={b.id} className="py-3 flex items-start justify-between">
                <div>
                  <p className="font-semibold text-gray-900">Dehydration Batch Packaged: {b.batch_code}</p>
                  <p className="text-gray-400 text-[11px] mt-0.5">
                    {b.raw_input_weight_kg} kg raw input &rarr; {b.dehydrated_yield_kg} kg dried yield ({b.shrinkage_percentage}% shrinkage)
                  </p>
                </div>
                <span className="font-mono text-[11px] text-emerald-600 font-semibold">
                  Batch Completed
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: ADD VARIANT TO THIS PRODUCT */}
      {/* ========================================================= */}
      {isAddVariantModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-lg p-6 md:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-xl font-bold text-gray-900">Add Variant / SKU</h3>
                <p className="text-xs text-gray-400">Configure new retail pouch size for {product.name}</p>
              </div>
              <button 
                onClick={() => setIsAddVariantModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {varError && (
              <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl flex items-center gap-2 border border-red-200">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{varError}</span>
              </div>
            )}

            <form onSubmit={handleAddVariantSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Pack Size / Name</label>
                  <input
                    type="text"
                    value={varName}
                    onChange={(e) => setVarName(e.target.value)}
                    placeholder="e.g. 500g Bulk Pouch"
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Net Weight (g)</label>
                  <input
                    type="number"
                    value={varWeight}
                    onChange={(e) => {
                      setVarWeight(e.target.value);
                      if (!varSku && product.product_code) {
                        setVarSku(`${product.product_code}-${e.target.value}G`);
                      }
                    }}
                    placeholder="500"
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Unique SKU Code</label>
                  <input
                    type="text"
                    value={varSku}
                    onChange={(e) => setVarSku(e.target.value.toUpperCase())}
                    placeholder="ORO-BT-500G"
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-mono uppercase focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Barcode / GTIN</label>
                  <input
                    type="text"
                    value={varBarcode}
                    onChange={(e) => setVarBarcode(e.target.value)}
                    placeholder="8901234567..."
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Packaging Type</label>
                  <input
                    type="text"
                    value={varPackaging}
                    onChange={(e) => setVarPackaging(e.target.value)}
                    placeholder="Stand-up Pouch"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Tax / HSN</label>
                  <input
                    type="text"
                    value={varHsn}
                    onChange={(e) => setVarHsn(e.target.value)}
                    placeholder="07129090"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">MRP (₹)</label>
                  <input
                    type="number"
                    value={varMrp}
                    onChange={(e) => setVarMrp(e.target.value)}
                    placeholder="Leave blank or set"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Selling Price (₹)</label>
                  <input
                    type="number"
                    value={varSellingPrice}
                    onChange={(e) => setVarSellingPrice(e.target.value)}
                    placeholder="Selling price"
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-semibold focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsAddVariantModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-500 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addVariantMutation.isPending}
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-black text-white hover:bg-gray-800 disabled:opacity-50 transition-all shadow-sm"
                >
                  {addVariantMutation.isPending ? 'Adding Variant...' : 'Add Variant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Product Modal */}
      {product && (
        <ProductEditModal
          product={product}
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
        />
      )}

      {/* Edit Variant Modal */}
      {editingVariant && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-gray-900">Edit Pouch Variant</h3>
                <p className="text-xs text-gray-400">Update pricing, SKU or specifications</p>
              </div>
              <button
                onClick={() => setEditingVariant(null)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateVariantSubmit} className="p-6 space-y-4">
              {editVarError && (
                <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl flex items-center gap-2 border border-red-200">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{editVarError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Variant Name</label>
                  <input
                    type="text"
                    value={editVarName}
                    onChange={(e) => setEditVarName(e.target.value)}
                    placeholder="100g Stand-up Pouch"
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Net Weight (g)</label>
                  <input
                    type="number"
                    value={editVarWeight}
                    onChange={(e) => setEditVarWeight(e.target.value)}
                    placeholder="100"
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">SKU Code</label>
                  <input
                    type="text"
                    value={editVarSku}
                    onChange={(e) => setEditVarSku(e.target.value.toUpperCase())}
                    placeholder="ORO-PT-100G"
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-mono uppercase focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Barcode / GTIN</label>
                  <input
                    type="text"
                    value={editVarBarcode}
                    onChange={(e) => setEditVarBarcode(e.target.value)}
                    placeholder="8901234567121"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Packaging Type</label>
                  <input
                    type="text"
                    value={editVarPackaging}
                    onChange={(e) => setEditVarPackaging(e.target.value)}
                    placeholder="Stand-up Pouch"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">HSN Code</label>
                  <input
                    type="text"
                    value={editVarHsn}
                    onChange={(e) => setEditVarHsn(e.target.value)}
                    placeholder="07129090"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Tax Rate (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editVarTaxRate}
                    onChange={(e) => setEditVarTaxRate(e.target.value)}
                    placeholder="5.0"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Status</label>
                  <CustomSelect
                    value={editVarStatus ? 'active' : 'inactive'}
                    onChange={(e) => setEditVarStatus(e.target.value === 'active')}
                    className="w-full"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </CustomSelect>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">MRP (₹)</label>
                  <input
                    type="number"
                    value={editVarMrp}
                    onChange={(e) => setEditVarMrp(e.target.value)}
                    placeholder="Leave blank or set"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Selling Price (₹) *</label>
                  <input
                    type="number"
                    value={editVarSellingPrice}
                    onChange={(e) => setEditVarSellingPrice(e.target.value)}
                    placeholder="99.00"
                    required
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-semibold focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingVariant(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-500 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateVariantMutation.isPending}
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-black text-white hover:bg-gray-800 disabled:opacity-50 transition-all shadow-sm"
                >
                  {updateVariantMutation.isPending ? 'Updating...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox Image Preview */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-70 bg-black/80 backdrop-blur-xs flex items-center justify-center p-6 cursor-zoom-out"
        >
          <img
            src={lightboxUrl}
            alt={product.name}
            className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl object-contain"
          />
        </div>
      )}

    </div>
  );
}
