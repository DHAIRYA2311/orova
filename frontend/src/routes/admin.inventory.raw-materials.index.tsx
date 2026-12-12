import { createFileRoute, Link, useRouterState } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { useState, useMemo, useEffect } from 'react';
import { CustomSelect } from '@/components/CustomSelect';
import { 
  Archive, 
  Plus, 
  Filter, 
  ArrowUpDown, 
  Download, 
  HelpCircle, 
  CheckCircle2, 
  AlertTriangle, 
  Truck, 
  X, 
  ChevronLeft, 
  ChevronRight, 
  Layers, 
  AlertCircle, 
  Edit3, 
  Trash2, 
  Calendar, 
  FileText, 
  UserCheck, 
  Building2, 
  Phone, 
  Mail, 
  MapPin, 
  Search,
  Calculator,
  ArrowRight,
  Check
} from 'lucide-react';

export const Route = createFileRoute('/admin/inventory/raw-materials/')({
  component: RawMaterialsPage,
});

function RawMaterialsPage() {
  const queryClient = useQueryClient();
  const routerSearchStr = useRouterState({ select: (s) => s.location.searchStr });
  const [activeTab, setActiveTab] = useState<'inventory' | 'purchases' | 'suppliers'>('inventory');
  const [showStats, setShowStats] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const q = new URLSearchParams(routerSearchStr || '').get('search');
    if (q !== null) setSearchQuery(q);
  }, [routerSearchStr]);

  // Modals
  const [isAddMaterialModalOpen, setIsAddMaterialModalOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<any | null>(null);
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<any | null>(null);

  // Quick Supplier Drawer State (inside Add Material or Record Purchase)
  const [showQuickAddSupplier, setShowQuickAddSupplier] = useState(false);
  const [quickSupplierName, setQuickSupplierName] = useState('');
  const [quickSupplierContact, setQuickSupplierContact] = useState('');
  const [quickSupplierPhone, setQuickSupplierPhone] = useState('');
  const [quickSupplierLocation, setQuickSupplierLocation] = useState('');

  // New Raw Material Form State
  const [materialName, setMaterialName] = useState('');
  const [category, setCategory] = useState('Vegetable');
  const [unit, setUnit] = useState('kg');
  const [reorderThreshold, setReorderThreshold] = useState('50');
  const [initialStock, setInitialStock] = useState('0');
  const [materialSupplierId, setMaterialSupplierId] = useState('');
  const [materialTotalPrice, setMaterialTotalPrice] = useState('');
  const [materialRatePerKg, setMaterialRatePerKg] = useState('');
  const [materialChallanNo, setMaterialChallanNo] = useState('');
  const [materialPurchaseDate, setMaterialPurchaseDate] = useState(new Date().toISOString().split('T')[0]);
  const [addMaterialError, setAddMaterialError] = useState('');

  // Inward Purchase Form State
  const [purchaseMaterialId, setPurchaseMaterialId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [quantityKg, setQuantityKg] = useState('');
  const [purchaseTotalPrice, setPurchaseTotalPrice] = useState('');
  const [ratePerKg, setRatePerKg] = useState('');
  const [challanNo, setChallanNo] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [purchaseError, setPurchaseError] = useState('');

  // Supplier Form State (Main Modal)
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supLocation, setSupLocation] = useState('');
  const [supGstin, setSupGstin] = useState('');
  const [supTerms, setSupTerms] = useState('Immediate / Net 7');
  const [supError, setSupError] = useState('');

  // 1. Fetch Raw Materials
  const { data: rawData, isLoading: isLoadingRaw } = useQuery({
    queryKey: ['admin-raw-materials'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/raw-materials');
      return res.data;
    },
  });

  // 2. Fetch Purchases History
  const { data: purchasesData, isLoading: isLoadingPurchases } = useQuery({
    queryKey: ['admin-purchases'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/purchases?per_page=50');
      return res.data;
    },
  });

  // 3. Fetch Suppliers
  const { data: suppliersData, isLoading: isLoadingSuppliers } = useQuery({
    queryKey: ['admin-suppliers'],
    queryFn: async () => {
      const res = await axios.get('/api/admin/suppliers');
      return res.data;
    },
  });

  // Add Raw Material Mutation
  const addMaterialMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.post('/api/admin/raw-materials', payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['admin-purchases'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-metrics'] });
      setIsAddMaterialModalOpen(false);
      // Reset form
      setMaterialName('');
      setCategory('Vegetable');
      setUnit('kg');
      setInitialStock('0');
      setReorderThreshold('50');
      setMaterialSupplierId('');
      setMaterialTotalPrice('');
      setMaterialRatePerKg('');
      setMaterialChallanNo('');
      setShowQuickAddSupplier(false);
      setAddMaterialError('');
    },
    onError: (err: any) => {
      setAddMaterialError(err.response?.data?.message || 'Failed to add raw material.');
    },
  });

  // Update Raw Material Mutation
  const updateMaterialMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: any }) => {
      const res = await axios.put(`/api/admin/raw-materials/${id}`, payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-raw-materials'] });
      setEditingMaterial(null);
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Failed to update raw material.');
    },
  });

  // Delete Raw Material Mutation
  const deleteMaterialMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.delete(`/api/admin/raw-materials/${id}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-metrics'] });
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Failed to delete raw material.');
    },
  });

  // Inward Purchase Mutation
  const purchaseMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await axios.post('/api/admin/purchases', payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['admin-purchases'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-metrics'] });
      setIsPurchaseModalOpen(false);
      setPurchaseMaterialId('');
      setSupplierId('');
      setQuantityKg('');
      setPurchaseTotalPrice('');
      setRatePerKg('');
      setChallanNo('');
      setNotes('');
      setShowQuickAddSupplier(false);
      setPurchaseError('');
    },
    onError: (err: any) => {
      setPurchaseError(err.response?.data?.message || 'Failed to record purchase.');
    },
  });

  // Add / Update Supplier Mutation
  const supplierMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (editingSupplier) {
        const res = await axios.put(`/api/admin/suppliers/${editingSupplier.id}`, payload);
        return res.data;
      } else {
        const res = await axios.post('/api/admin/suppliers', payload);
        return res.data;
      }
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['admin-suppliers'] });
      setIsSupplierModalOpen(false);
      setEditingSupplier(null);
      setSupName('');
      setSupContact('');
      setSupPhone('');
      setSupEmail('');
      setSupLocation('');
      setSupGstin('');
      setSupError('');

      // If quick supplier was added, auto-select it
      if (data?.supplier?.id) {
        if (isAddMaterialModalOpen) {
          setMaterialSupplierId(String(data.supplier.id));
        }
        if (isPurchaseModalOpen) {
          setSupplierId(String(data.supplier.id));
        }
      }
      setShowQuickAddSupplier(false);
      setQuickSupplierName('');
      setQuickSupplierContact('');
      setQuickSupplierPhone('');
      setQuickSupplierLocation('');
    },
    onError: (err: any) => {
      setSupError(err.response?.data?.message || 'Failed to save supplier.');
    },
  });

  // Quick Supplier Creator
  const handleQuickAddSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSupplierName.trim()) return;
    supplierMutation.mutate({
      name: quickSupplierName,
      contact_person: quickSupplierContact,
      phone: quickSupplierPhone,
      location: quickSupplierLocation,
      payment_terms: 'Immediate / Net 7',
    });
  };

  // Delete Supplier Mutation
  const deleteSupplierMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await axios.delete(`/api/admin/suppliers/${id}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-suppliers'] });
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Failed to delete supplier.');
    },
  });

  const rawMaterials = rawData?.raw_materials || [];
  const totalValuation = rawData?.total_stock_value || 0;
  const suppliers = suppliersData?.suppliers || [];
  const purchases = purchasesData?.purchases?.data || [];

  const totalRawStockKg = rawMaterials.reduce((acc: number, m: any) => acc + Number(m.current_stock_kg), 0);
  const lowStockCount = rawMaterials.filter((m: any) => m.is_low_stock).length;

  // -------------------------------------------------------------
  // TWO-WAY AUTO CALCULATION HANDLERS FOR "ADD RAW MATERIAL"
  // -------------------------------------------------------------
  const handleAddModalStockChange = (stockStr: string) => {
    setInitialStock(stockStr);
    const qty = parseFloat(stockStr) || 0;
    const total = parseFloat(materialTotalPrice) || 0;
    const rate = parseFloat(materialRatePerKg) || 0;

    if (qty > 0) {
      if (total > 0) {
        setMaterialRatePerKg((total / qty).toFixed(2));
      } else if (rate > 0) {
        setMaterialTotalPrice((qty * rate).toFixed(2));
      }
    }
  };

  const handleAddModalTotalPriceChange = (totalStr: string) => {
    setMaterialTotalPrice(totalStr);
    const total = parseFloat(totalStr) || 0;
    const qty = parseFloat(initialStock) || 0;
    if (qty > 0 && total >= 0) {
      setMaterialRatePerKg((total / qty).toFixed(2));
    }
  };

  const handleAddModalRateChange = (rateStr: string) => {
    setMaterialRatePerKg(rateStr);
    const rate = parseFloat(rateStr) || 0;
    const qty = parseFloat(initialStock) || 0;
    if (qty > 0 && rate >= 0) {
      setMaterialTotalPrice((qty * rate).toFixed(2));
    }
  };

  // -------------------------------------------------------------
  // TWO-WAY AUTO CALCULATION HANDLERS FOR "RECORD INWARD"
  // -------------------------------------------------------------
  const handlePurchaseQuantityChange = (qtyStr: string) => {
    setQuantityKg(qtyStr);
    const qty = parseFloat(qtyStr) || 0;
    const total = parseFloat(purchaseTotalPrice) || 0;
    const rate = parseFloat(ratePerKg) || 0;

    if (qty > 0) {
      if (total > 0) {
        setRatePerKg((total / qty).toFixed(2));
      } else if (rate > 0) {
        setPurchaseTotalPrice((qty * rate).toFixed(2));
      }
    }
  };

  const handlePurchaseTotalPriceChange = (totalStr: string) => {
    setPurchaseTotalPrice(totalStr);
    const total = parseFloat(totalStr) || 0;
    const qty = parseFloat(quantityKg) || 0;
    if (qty > 0 && total >= 0) {
      setRatePerKg((total / qty).toFixed(2));
    }
  };

  const handlePurchaseRateChange = (rateStr: string) => {
    setRatePerKg(rateStr);
    const rate = parseFloat(rateStr) || 0;
    const qty = parseFloat(quantityKg) || 0;
    if (qty > 0 && rate >= 0) {
      setPurchaseTotalPrice((qty * rate).toFixed(2));
    }
  };

  // Submit Handler: Add Raw Material
  const handleAddMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    setAddMaterialError('');
    const stockKg = parseFloat(initialStock) || 0;
    const rate = parseFloat(materialRatePerKg) || 0;
    const total = parseFloat(materialTotalPrice) || 0;

    addMaterialMutation.mutate({
      name: materialName,
      category,
      unit,
      initial_stock_kg: stockKg,
      reorder_threshold_kg: parseFloat(reorderThreshold) || 50,
      average_cost_per_kg: rate > 0 ? rate : (stockKg > 0 && total > 0 ? round(total / stockKg, 2) : 0),
      total_cost: total > 0 ? total : round(stockKg * rate, 2),
      supplier_id: materialSupplierId ? parseInt(materialSupplierId) : null,
      invoice_challan_no: materialChallanNo || undefined,
      purchase_date: materialPurchaseDate,
    });
  };

  function round(num: number, decimals: number) {
    return Number(Math.round(Number(num + 'e' + decimals)) + 'e-' + decimals);
  }

  // Submit Handler: Record Inward
  const handleRecordPurchase = (e: React.FormEvent) => {
    e.preventDefault();
    setPurchaseError('');
    if (!purchaseMaterialId) {
      setPurchaseError('Please select a raw commodity.');
      return;
    }
    const qty = parseFloat(quantityKg);
    const rate = parseFloat(ratePerKg) || 0;
    const total = parseFloat(purchaseTotalPrice) || 0;

    if (!qty || qty <= 0) {
      setPurchaseError('Please enter a valid purchase quantity in kg.');
      return;
    }

    if (rate <= 0 && total <= 0) {
      setPurchaseError('Please enter either Total Price or Rate per kg.');
      return;
    }

    purchaseMutation.mutate({
      raw_material_id: parseInt(purchaseMaterialId),
      supplier_id: supplierId ? parseInt(supplierId) : null,
      purchase_date: purchaseDate,
      invoice_challan_no: challanNo,
      quantity_kg: qty,
      rate_per_kg: rate > 0 ? rate : (total / qty),
      total_cost: total > 0 ? total : (qty * rate),
      notes,
    });
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    setSupError('');
    supplierMutation.mutate({
      name: supName,
      contact_person: supContact,
      phone: supPhone,
      email: supEmail,
      location: supLocation,
      gstin: supGstin,
      payment_terms: supTerms,
    });
  };

  const handleOpenEditSupplier = (s: any) => {
    setEditingSupplier(s);
    setSupName(s.name);
    setSupContact(s.contact_person || '');
    setSupPhone(s.phone || '');
    setSupEmail(s.email || '');
    setSupLocation(s.location || '');
    setSupGstin(s.gstin || '');
    setSupTerms(s.payment_terms || 'Immediate / Net 7');
    setSupError('');
    setIsSupplierModalOpen(true);
  };

  return (
    <div className="space-y-6 pb-20">

      {/* 1. Header & Navigation Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Raw Materials & Farm Procurement (Tier 1)</h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
              Fresh Inventory
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Procurement inward logs, supplier directory &amp; raw commodity stock tracking with auto-calculated rates
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/admin/inventory/batches"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs"
          >
            <Layers className="w-3.5 h-3.5 text-orange-500" />
            <span>Dehydration Batches</span>
          </Link>

          <button
            onClick={() => setActiveTab('suppliers')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors shadow-2xs ${
              activeTab === 'suppliers' 
                ? 'border-blue-500 bg-blue-50 text-blue-700' 
                : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-blue-600" />
            <span>Farm Suppliers ({suppliers.length})</span>
          </button>

          <button
            onClick={() => {
              setPurchaseMaterialId('');
              setSupplierId('');
              setQuantityKg('');
              setPurchaseTotalPrice('');
              setRatePerKg('');
              setChallanNo('');
              setShowQuickAddSupplier(false);
              setPurchaseError('');
              setIsPurchaseModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs"
          >
            <Truck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Record Inward</span>
          </button>

          <button
            onClick={() => {
              setMaterialName('');
              setCategory('Vegetable');
              setUnit('kg');
              setInitialStock('0');
              setReorderThreshold('50');
              setMaterialSupplierId('');
              setMaterialTotalPrice('');
              setMaterialRatePerKg('');
              setMaterialChallanNo('');
              setShowQuickAddSupplier(false);
              setAddMaterialError('');
              setIsAddMaterialModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800 transition-all shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Raw Material</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between border-b border-gray-200">
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab('inventory')}
            className={`pb-3 px-4 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'inventory'
                ? 'border-[#EA580C] text-black font-bold'
                : 'border-transparent text-gray-400 hover:text-gray-700'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Raw Materials Stock ({rawMaterials.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('purchases')}
            className={`pb-3 px-4 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'purchases'
                ? 'border-[#EA580C] text-black font-bold'
                : 'border-transparent text-gray-400 hover:text-gray-700'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Inward Procurement History ({purchases.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('suppliers')}
            className={`pb-3 px-4 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'suppliers'
                ? 'border-[#EA580C] text-black font-bold'
                : 'border-transparent text-gray-400 hover:text-gray-700'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Farm Suppliers Directory ({suppliers.length})</span>
          </button>
        </div>

        {/* Show Stats Toggle */}
        <div className="hidden sm:flex items-center gap-2 pb-2 text-xs text-gray-600 font-medium">
          <span>Show Statistics</span>
          <button
            onClick={() => setShowStats(!showStats)}
            className={`w-8 h-4.5 rounded-full transition-colors relative p-0.5 ${
              showStats ? 'bg-[#EA580C]' : 'bg-gray-200'
            }`}
          >
            <div className={`w-3.5 h-3.5 rounded-full bg-white transition-transform ${
              showStats ? 'translate-x-3.5' : 'translate-x-0'
            }`} />
          </button>
        </div>
      </div>

      {/* 2. Top Statistics Row */}
      {showStats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-in fade-in duration-300">
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
            <div className="flex items-center gap-1.5 text-xs text-gray-400 font-medium">
              <span>Total Raw Stock</span>
              <HelpCircle className="w-3.5 h-3.5" />
            </div>
            <div className="text-2xl font-bold text-gray-900 mt-2 font-mono">
              {totalRawStockKg.toLocaleString()} kg
            </div>
            <p className="text-[11px] text-emerald-600 font-medium mt-1">
              Tier 1 Fresh Stock on hand
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
            <div className="flex items-center gap-1.5 text-xs text-gray-400 font-medium">
              <span>Raw Inventory Value</span>
              <HelpCircle className="w-3.5 h-3.5" />
            </div>
            <div className="text-2xl font-bold text-gray-900 mt-2 font-mono">
              ₹{Number(totalValuation).toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-emerald-600 font-medium mt-1">
              Weighted procurement cost
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
            <div className="flex items-center gap-1.5 text-xs text-gray-400 font-medium">
              <span>Active Commodities</span>
              <HelpCircle className="w-3.5 h-3.5" />
            </div>
            <div className="text-2xl font-bold text-gray-900 mt-2 font-mono">
              {rawMaterials.length}
            </div>
            <p className="text-[11px] text-gray-400 font-medium mt-1">
              Vegetables, Fruits &amp; Herbs
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs">
            <div className="flex items-center gap-1.5 text-xs text-gray-400 font-medium">
              <span>Reorder Alerts</span>
              <HelpCircle className="w-3.5 h-3.5" />
            </div>
            <div className={`text-2xl font-bold mt-2 font-mono ${lowStockCount > 0 ? 'text-rose-600' : 'text-gray-900'}`}>
              {lowStockCount}
            </div>
            <p className="text-[11px] text-gray-400 font-medium mt-1">
              Items below safety threshold
            </p>
          </div>
        </div>
      )}

      {/* TAB 1: RAW MATERIALS INVENTORY */}
      {activeTab === 'inventory' && (
        <div className="bg-white rounded-2xl border border-gray-200/80 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400 font-semibold text-[11px] bg-gray-50/50">
                  <th className="py-4 px-5">Raw Commodity</th>
                  <th className="py-4 px-4">Category</th>
                  <th className="py-4 px-4">Primary Supplier</th>
                  <th className="py-4 px-4 font-mono">Current Stock</th>
                  <th className="py-4 px-4 font-mono">Safety Level</th>
                  <th className="py-4 px-4 font-mono">Avg. Cost / kg</th>
                  <th className="py-4 px-4 font-mono">Stock Valuation</th>
                  <th className="py-4 px-4 text-center">Status</th>
                  <th className="py-4 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-700">
                {rawMaterials.map((m: any) => (
                  <tr key={m.id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="py-4 px-5">
                      <div className="font-bold text-gray-900 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#EA580C]" />
                        <span>{m.name}</span>
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 text-[11px] font-medium">
                        {m.category}
                      </span>
                    </td>
                    <td className="py-4 px-4">
                      <span className="text-[11px] font-medium text-gray-700 flex items-center gap-1">
                        <Building2 className="w-3 h-3 text-gray-400" />
                        {m.latest_supplier || 'Direct Farm Procurement'}
                      </span>
                    </td>
                    <td className="py-4 px-4 font-mono font-bold text-gray-900 text-sm">
                      {parseFloat(m.current_stock_kg).toFixed(2)} {m.unit}
                    </td>
                    <td className="py-4 px-4 font-mono text-gray-500">
                      {m.reorder_threshold_kg} {m.unit}
                    </td>
                    <td className="py-4 px-4 font-mono font-bold text-gray-900">
                      ₹{parseFloat(m.average_cost_per_kg).toFixed(2)}
                    </td>
                    <td className="py-4 px-4 font-mono font-bold text-gray-900">
                      ₹{Number(m.total_valuation).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-4 px-4 text-center">
                      {m.is_low_stock ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700">
                          <AlertTriangle className="w-3 h-3" />
                          Reorder
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700">
                          <CheckCircle2 className="w-3 h-3" />
                          Healthy
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => {
                            setPurchaseMaterialId(String(m.id));
                            setSupplierId('');
                            setQuantityKg('');
                            setPurchaseTotalPrice('');
                            setRatePerKg(String(m.average_cost_per_kg || ''));
                            setChallanNo('');
                            setShowQuickAddSupplier(false);
                            setPurchaseError('');
                            setIsPurchaseModalOpen(true);
                          }}
                          className="px-2 py-1 rounded-lg border border-gray-200 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 hover:border-emerald-300 transition-colors"
                          title="Record Inward for this item"
                        >
                          + Inward
                        </button>
                        <button
                          onClick={() => {
                            setEditingMaterial(m);
                            setMaterialName(m.name);
                            setCategory(m.category);
                            setUnit(m.unit);
                            setReorderThreshold(String(m.reorder_threshold_kg));
                          }}
                          className="p-1.5 rounded-lg border border-gray-200 text-gray-400 hover:text-black hover:bg-gray-100 transition-colors"
                          title="Edit Commodity"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            if (window.confirm(`Delete raw material "${m.name}"?`)) {
                              deleteMaterialMutation.mutate(m.id);
                            }
                          }}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-400 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                          title="Delete Commodity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {rawMaterials.length === 0 && !isLoadingRaw && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-gray-400">
                      No raw materials found. Click "+ Add Raw Material" above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: INWARD PURCHASES HISTORY */}
      {activeTab === 'purchases' && (
        <div className="bg-white rounded-2xl border border-gray-200/80 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400 font-semibold text-[11px] bg-gray-50/50">
                  <th className="py-4 px-5">Challan / Invoice</th>
                  <th className="py-4 px-4">Raw Commodity</th>
                  <th className="py-4 px-4">Farm Supplier</th>
                  <th className="py-4 px-4 font-mono">Quantity</th>
                  <th className="py-4 px-4 font-mono">Rate / kg</th>
                  <th className="py-4 px-4 font-mono">Total Price Paid</th>
                  <th className="py-4 px-4">Purchase Date</th>
                  <th className="py-4 px-5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-700">
                {purchases.map((p: any) => (
                  <tr key={p.id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="py-4 px-5 font-mono font-bold text-gray-900">
                      {p.invoice_challan_no || 'DIRECT-LOG'}
                    </td>
                    <td className="py-4 px-4 font-semibold text-gray-900">
                      {p.raw_material?.name}
                    </td>
                    <td className="py-4 px-4">
                      {p.supplier ? (
                        <span className="font-medium text-gray-900 flex items-center gap-1.5">
                          <Building2 className="w-3 h-3 text-blue-500" />
                          {p.supplier.name}
                        </span>
                      ) : (
                        <span className="text-gray-400 italic">Direct Farmer Procurement</span>
                      )}
                    </td>
                    <td className="py-4 px-4 font-mono font-bold text-gray-900">
                      {parseFloat(p.quantity_kg).toFixed(2)} kg
                    </td>
                    <td className="py-4 px-4 font-mono text-gray-700">
                      ₹{parseFloat(p.rate_per_kg).toFixed(2)}
                    </td>
                    <td className="py-4 px-4 font-mono font-bold text-emerald-700">
                      ₹{Number(p.total_cost).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-4 px-4 text-gray-500">
                      {p.purchase_date}
                    </td>
                    <td className="py-4 px-5 text-gray-400 text-[11px]">
                      {p.notes || '-'}
                    </td>
                  </tr>
                ))}
                {purchases.length === 0 && !isLoadingPurchases && (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-gray-400">
                      No inward purchases recorded yet. Click "+ Record Inward" above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: FARM SUPPLIERS DIRECTORY */}
      {activeTab === 'suppliers' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-gray-900">Registered Farm Suppliers & Mandi Partners</h3>
              <p className="text-xs text-gray-500">Direct contact details, GSTIN, and credit terms for raw produce procurement</p>
            </div>
            <button
              onClick={() => {
                setEditingSupplier(null);
                setSupName('');
                setSupContact('');
                setSupPhone('');
                setSupEmail('');
                setSupLocation('');
                setSupGstin('');
                setSupError('');
                setIsSupplierModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-black text-white text-xs font-semibold hover:bg-gray-800 transition-all shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Farm Supplier</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {suppliers.map((s: any) => (
              <div key={s.id} className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs space-y-4 hover:border-gray-300 transition-colors">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-gray-900">{s.name}</h4>
                    {s.contact_person && (
                      <p className="text-xs text-gray-500 flex items-center gap-1.5 mt-0.5">
                        <UserCheck className="w-3 h-3 text-emerald-600" />
                        <span>{s.contact_person}</span>
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEditSupplier(s)}
                      className="p-1 text-gray-400 hover:text-black hover:bg-gray-100 rounded-lg transition-colors"
                      title="Edit Supplier"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`Delete supplier "${s.name}"?`)) {
                          deleteSupplierMutation.mutate(s.id);
                        }
                      }}
                      className="p-1 text-rose-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                      title="Delete Supplier"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-gray-600 border-t border-gray-100 pt-3">
                  {s.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3 h-3 text-gray-400" />
                      <span className="font-mono">{s.phone}</span>
                    </div>
                  )}
                  {s.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-3 h-3 text-gray-400" />
                      <span>{s.email}</span>
                    </div>
                  )}
                  {s.location && (
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3 h-3 text-gray-400" />
                      <span>{s.location}</span>
                    </div>
                  )}
                  {s.gstin && (
                    <div className="flex items-center gap-2 text-[11px] font-mono text-gray-500">
                      <span className="font-semibold text-gray-700">GSTIN:</span>
                      <span>{s.gstin}</span>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-[11px]">
                  <span className="text-gray-400">Payment Terms:</span>
                  <span className="font-semibold text-gray-700">{s.payment_terms || 'Net 7'}</span>
                </div>
              </div>
            ))}
          </div>

          {suppliers.length === 0 && (
            <div className="bg-white rounded-2xl border border-gray-200/80 p-12 text-center text-gray-400">
              No suppliers added yet. Click "+ Add Farm Supplier" above.
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 1: ADD RAW MATERIAL (WITH TWO-WAY AUTO-CALCULATED PRICING) */}
      {/* ============================================================== */}
      {isAddMaterialModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto p-6 md:p-8 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Add Raw Material Commodity</h3>
                <p className="text-xs text-gray-400">Register new farm commodity with initial procurement details &amp; auto-calculated rate</p>
              </div>
              <button 
                onClick={() => setIsAddMaterialModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {addMaterialError && (
              <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl flex items-center gap-2 border border-red-200">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{addMaterialError}</span>
              </div>
            )}

            <form onSubmit={handleAddMaterial} className="space-y-4">
              {/* Basic Commodity Info */}
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">
                  Raw Material Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={materialName}
                  onChange={(e) => setMaterialName(e.target.value)}
                  placeholder="e.g. Fresh Beetroot (Grade-A)"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Category</label>
                  <CustomSelect
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full"
                  >
                    <option value="Vegetable">Vegetable</option>
                    <option value="Root Vegetable">Root Vegetable</option>
                    <option value="Herb">Herb</option>
                    <option value="Fruit">Fruit</option>
                    <option value="Spice">Spice</option>
                  </CustomSelect>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Unit of Measure</label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="kg"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Safety Level ({unit})</label>
                  <input
                    type="number"
                    value={reorderThreshold}
                    onChange={(e) => setReorderThreshold(e.target.value)}
                    placeholder="50"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              {/* Initial Procurement & Pricing Section */}
              <div className="p-4 rounded-2xl bg-orange-50/50 border border-orange-100 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-[#EA580C]" />
                      <span>Initial Inward Procurement &amp; Supplier Details</span>
                    </h4>
                    <p className="text-[11px] text-gray-400">
                      Write down Total Price to auto-calculate Rate per kg, or vice versa
                    </p>
                  </div>
                </div>

                {/* Farm Supplier Selection with Quick-Add */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-gray-700">
                      Farm Supplier / Vendor
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowQuickAddSupplier(!showQuickAddSupplier)}
                      className="text-[11px] font-semibold text-[#EA580C] hover:underline flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{showQuickAddSupplier ? 'Hide Quick Add' : '+ Add New Supplier'}</span>
                    </button>
                  </div>

                  {showQuickAddSupplier ? (
                    <div className="p-3 bg-white rounded-xl border border-orange-200 space-y-2.5 mb-2">
                      <p className="text-[11px] font-bold text-gray-800">Quick Add Farm Supplier</p>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={quickSupplierName}
                          onChange={(e) => setQuickSupplierName(e.target.value)}
                          placeholder="Supplier / Farm Name *"
                          className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs"
                        />
                        <input
                          type="text"
                          value={quickSupplierContact}
                          onChange={(e) => setQuickSupplierContact(e.target.value)}
                          placeholder="Contact Person"
                          className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs"
                        />
                        <input
                          type="text"
                          value={quickSupplierPhone}
                          onChange={(e) => setQuickSupplierPhone(e.target.value)}
                          placeholder="Phone Number"
                          className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs"
                        />
                        <input
                          type="text"
                          value={quickSupplierLocation}
                          onChange={(e) => setQuickSupplierLocation(e.target.value)}
                          placeholder="Location / Mandi"
                          className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowQuickAddSupplier(false)}
                          className="px-2.5 py-1 text-xs text-gray-500"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleQuickAddSupplier}
                          disabled={!quickSupplierName.trim() || supplierMutation.isPending}
                          className="px-3 py-1 bg-black text-white rounded-lg text-xs font-semibold hover:bg-gray-800"
                        >
                          {supplierMutation.isPending ? 'Saving...' : 'Save & Select'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <CustomSelect
                      value={materialSupplierId}
                      onChange={(e) => setMaterialSupplierId(e.target.value)}
                      isLoading={isLoadingSuppliers}
                      searchable
                      placeholder="-- Choose Farm Supplier (or Direct Farmer) --"
                      className="w-full"
                    >
                      <option value="">-- Choose Farm Supplier (or Direct Farmer) --</option>
                      {suppliers.map((s: any) => (
                        <option key={s.id} value={s.id}>
                          {s.name} {s.contact_person ? `(${s.contact_person})` : ''} — {s.location || 'Local'}
                        </option>
                      ))}
                    </CustomSelect>
                  )}
                </div>

                {/* Initial Stock & Two-Way Price Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1">
                      Initial Quantity (kg)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={initialStock}
                      onChange={(e) => handleAddModalStockChange(e.target.value)}
                      placeholder="e.g. 500"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono font-bold text-gray-900 bg-white focus:outline-none focus:border-black"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1">
                      Total Price Paid (₹)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                        ₹
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={materialTotalPrice}
                        onChange={(e) => handleAddModalTotalPriceChange(e.target.value)}
                        placeholder="e.g. 12500"
                        className="w-full pl-6 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-mono font-bold text-gray-900 bg-white focus:outline-none focus:border-black"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-gray-700 block mb-1">
                      Rate per kg (₹/kg)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                        ₹
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={materialRatePerKg}
                        onChange={(e) => handleAddModalRateChange(e.target.value)}
                        placeholder="e.g. 25.00"
                        className="w-full pl-6 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-mono font-bold text-emerald-700 bg-white focus:outline-none focus:border-black"
                      />
                    </div>
                  </div>
                </div>

                {/* Auto-Calculation Result Pill */}
                {parseFloat(initialStock) > 0 && (parseFloat(materialTotalPrice) > 0 || parseFloat(materialRatePerKg) > 0) && (
                  <div className="p-2.5 rounded-xl bg-white border border-orange-200 flex items-center justify-between text-xs">
                    <span className="text-gray-500 flex items-center gap-1.5 font-medium">
                      <Calculator className="w-3.5 h-3.5 text-[#EA580C]" />
                      <span>Auto-calculated Formula:</span>
                    </span>
                    <span className="font-mono text-gray-800">
                      <strong>₹{parseFloat(materialTotalPrice || '0').toLocaleString()}</strong> Total ÷ <strong>{initialStock} kg</strong> = <strong className="text-emerald-700 font-bold">₹{materialRatePerKg}/kg</strong>
                    </span>
                  </div>
                )}

                {/* Optional Challan & Date */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="text-[11px] font-semibold text-gray-600 block mb-1">Challan / Bill # (Optional)</label>
                    <input
                      type="text"
                      value={materialChallanNo}
                      onChange={(e) => setMaterialChallanNo(e.target.value)}
                      placeholder="e.g. CH-2026-BT01"
                      className="w-full px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-gray-600 block mb-1">Purchase Date</label>
                    <input
                      type="date"
                      value={materialPurchaseDate}
                      onChange={(e) => setMaterialPurchaseDate(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-gray-200 text-xs bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsAddMaterialModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-500 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addMaterialMutation.isPending || !materialName.trim()}
                  className="px-6 py-2.5 rounded-xl text-xs font-semibold bg-black text-white hover:bg-gray-800 disabled:opacity-50 transition-all shadow-sm"
                >
                  {addMaterialMutation.isPending ? 'Registering...' : 'Save Raw Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 2: EDIT RAW MATERIAL */}
      {/* ============================================================== */}
      {editingMaterial && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-lg p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Edit Raw Material</h3>
                <p className="text-xs text-gray-400">Update commodity safety levels and specifications</p>
              </div>
              <button 
                onClick={() => setEditingMaterial(null)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateMaterialMutation.mutate({
                  id: editingMaterial.id,
                  payload: {
                    name: materialName,
                    category,
                    unit,
                    reorder_threshold_kg: parseFloat(reorderThreshold) || 50,
                  },
                });
              }}
              className="space-y-4"
            >
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">Raw Material Name *</label>
                <input
                  type="text"
                  value={materialName}
                  onChange={(e) => setMaterialName(e.target.value)}
                  required
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Category</label>
                  <CustomSelect
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full"
                  >
                    <option value="Vegetable">Vegetable</option>
                    <option value="Root Vegetable">Root Vegetable</option>
                    <option value="Herb">Herb</option>
                    <option value="Fruit">Fruit</option>
                    <option value="Spice">Spice</option>
                  </CustomSelect>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Reorder Safety Level ({unit})</label>
                  <input
                    type="number"
                    value={reorderThreshold}
                    onChange={(e) => setReorderThreshold(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingMaterial(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-500 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateMaterialMutation.isPending}
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-black text-white hover:bg-gray-800 disabled:opacity-50 transition-all shadow-sm"
                >
                  {updateMaterialMutation.isPending ? 'Updating...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3: RECORD INWARD PROCUREMENT (TWO-WAY AUTO-CALCULATED)  */}
      {/* ============================================================== */}
      {isPurchaseModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-lg p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Record Inward Procurement</h3>
                <p className="text-xs text-gray-400">Enter Total Price to auto-calculate Rate/kg, or enter Rate/kg directly</p>
              </div>
              <button 
                onClick={() => setIsPurchaseModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {purchaseError && (
              <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl flex items-center gap-2 border border-red-200">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{purchaseError}</span>
              </div>
            )}

            <form onSubmit={handleRecordPurchase} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">Raw Commodity *</label>
                <CustomSelect
                  value={purchaseMaterialId}
                  isLoading={isLoadingRaw}
                  searchable
                  placeholder="Select commodity..."
                  onChange={(e) => {
                    setPurchaseMaterialId(e.target.value);
                    const mat = rawMaterials.find((m: any) => String(m.id) === e.target.value);
                    if (mat && mat.average_cost_per_kg) {
                      setRatePerKg(String(mat.average_cost_per_kg));
                      if (quantityKg) {
                        setPurchaseTotalPrice((parseFloat(quantityKg) * parseFloat(mat.average_cost_per_kg)).toFixed(2));
                      }
                    }
                  }}
                  className="w-full"
                >
                  <option value="">Select commodity...</option>
                  {rawMaterials.map((m: any) => (
                    <option key={m.id} value={m.id}>
                      {m.name} (Current: {m.current_stock_kg} {m.unit} @ ₹{m.average_cost_per_kg}/kg)
                    </option>
                  ))}
                </CustomSelect>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-gray-700">Farm Supplier</label>
                  <button
                    type="button"
                    onClick={() => setShowQuickAddSupplier(!showQuickAddSupplier)}
                    className="text-[11px] font-semibold text-[#EA580C] hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{showQuickAddSupplier ? 'Hide Quick Add' : '+ Add New Supplier'}</span>
                  </button>
                </div>

                {showQuickAddSupplier ? (
                  <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2 mb-2">
                    <p className="text-[11px] font-bold text-gray-800">Quick Add Supplier</p>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={quickSupplierName}
                        onChange={(e) => setQuickSupplierName(e.target.value)}
                        placeholder="Supplier / Farm Name *"
                        className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs bg-white"
                      />
                      <input
                        type="text"
                        value={quickSupplierContact}
                        onChange={(e) => setQuickSupplierContact(e.target.value)}
                        placeholder="Contact Person"
                        className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs bg-white"
                      />
                      <input
                        type="text"
                        value={quickSupplierPhone}
                        onChange={(e) => setQuickSupplierPhone(e.target.value)}
                        placeholder="Phone Number"
                        className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs bg-white"
                      />
                      <input
                        type="text"
                        value={quickSupplierLocation}
                        onChange={(e) => setQuickSupplierLocation(e.target.value)}
                        placeholder="Location"
                        className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs bg-white"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowQuickAddSupplier(false)}
                        className="px-2.5 py-1 text-xs text-gray-500"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleQuickAddSupplier}
                        disabled={!quickSupplierName.trim() || supplierMutation.isPending}
                        className="px-3 py-1 bg-black text-white rounded-lg text-xs font-semibold hover:bg-gray-800"
                      >
                        {supplierMutation.isPending ? 'Saving...' : 'Save & Select'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <CustomSelect
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    isLoading={isLoadingSuppliers}
                    searchable
                    placeholder="Select supplier (or Direct Farmer)..."
                    className="w-full"
                  >
                    <option value="">Select supplier (or Direct Farmer)...</option>
                    {suppliers.map((s: any) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.contact_person ? `(${s.contact_person})` : ''} — {s.location || 'Local'}
                      </option>
                    ))}
                  </CustomSelect>
                )}
              </div>

              {/* Quantity, Total Price & Rate per kg */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Quantity (kg) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={quantityKg}
                    onChange={(e) => handlePurchaseQuantityChange(e.target.value)}
                    placeholder="e.g. 500"
                    required
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono font-bold focus:outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Total Price (₹)</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                      ₹
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={purchaseTotalPrice}
                      onChange={(e) => handlePurchaseTotalPriceChange(e.target.value)}
                      placeholder="e.g. 12500"
                      className="w-full pl-6 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-mono font-bold focus:outline-none focus:border-black"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Rate per kg (₹/kg)</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                      ₹
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={ratePerKg}
                      onChange={(e) => handlePurchaseRateChange(e.target.value)}
                      placeholder="e.g. 25.00"
                      className="w-full pl-6 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-mono font-bold text-emerald-700 focus:outline-none focus:border-black"
                    />
                  </div>
                </div>
              </div>

              {/* Total Calculation Preview */}
              {parseFloat(quantityKg) > 0 && (parseFloat(purchaseTotalPrice) > 0 || parseFloat(ratePerKg) > 0) && (
                <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-100 flex items-center justify-between text-xs">
                  <span className="font-semibold text-emerald-800 flex items-center gap-1.5">
                    <Calculator className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Auto-calculated:</span>
                  </span>
                  <span className="font-mono text-emerald-950 font-bold">
                    ₹{parseFloat(purchaseTotalPrice || '0').toLocaleString()} Total ÷ {quantityKg} kg = ₹{ratePerKg}/kg
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Challan / Invoice #</label>
                  <input
                    type="text"
                    value={challanNo}
                    onChange={(e) => setChallanNo(e.target.value)}
                    placeholder="CH-2026-001"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Purchase Date</label>
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">Notes / Quality Remarks</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Grade-A fresh harvest, moisture 78%"
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsPurchaseModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-500 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={purchaseMutation.isPending}
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-black text-white hover:bg-gray-800 disabled:opacity-50 transition-all shadow-sm flex items-center gap-1.5"
                >
                  <Truck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{purchaseMutation.isPending ? 'Recording...' : 'Record Inward'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 4: ADD / EDIT SUPPLIER (MAIN MODAL)                      */}
      {/* ============================================================== */}
      {isSupplierModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl w-full max-w-lg p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  {editingSupplier ? 'Edit Farm Supplier' : 'Add Farm Supplier'}
                </h3>
                <p className="text-xs text-gray-400">Manage agricultural vendor contact details &amp; payment terms</p>
              </div>
              <button 
                onClick={() => setIsSupplierModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {supError && (
              <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl flex items-center gap-2 border border-red-200">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{supError}</span>
              </div>
            )}

            <form onSubmit={handleSaveSupplier} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1">Supplier / Farm Name *</label>
                <input
                  type="text"
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="e.g. Sahyadri Agro Farmers FPO"
                  required
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={supContact}
                    onChange={(e) => setSupContact(e.target.value)}
                    placeholder="Ramesh Patel"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={supPhone}
                    onChange={(e) => setSupPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-mono focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Location / District</label>
                  <input
                    type="text"
                    value={supLocation}
                    onChange={(e) => setSupLocation(e.target.value)}
                    placeholder="Nashik, Maharashtra"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">GSTIN (Optional)</label>
                  <input
                    type="text"
                    value={supGstin}
                    onChange={(e) => setSupGstin(e.target.value.toUpperCase())}
                    placeholder="27AAAAA0000A1Z5"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-mono uppercase focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Email Address</label>
                  <input
                    type="email"
                    value={supEmail}
                    onChange={(e) => setSupEmail(e.target.value)}
                    placeholder="contact@sahyadriagro.in"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Payment Terms</label>
                  <input
                    type="text"
                    value={supTerms}
                    onChange={(e) => setSupTerms(e.target.value)}
                    placeholder="Immediate / Net 7"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsSupplierModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-500 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={supplierMutation.isPending}
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-black text-white hover:bg-gray-800 disabled:opacity-50 transition-all shadow-sm"
                >
                  {supplierMutation.isPending ? 'Saving...' : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

export default RawMaterialsPage;
