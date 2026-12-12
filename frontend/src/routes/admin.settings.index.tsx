import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "@/lib/axios";
import { 
  Building2, 
  ShieldCheck, 
  Receipt, 
  FileText, 
  Store, 
  Save, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Printer, 
  QrCode, 
  Landmark, 
  ExternalLink,
  Info,
  Clock,
  Sparkles,
  Truck,
  Upload,
  Trash2,
  Image as ImageIcon,
  Loader2,
  Hash,
  Mail,
  Send,
  Eye,
  EyeOff
} from "lucide-react";
import { settingsApi } from "@/api/settings";
import { toast } from "sonner";
import { CustomSelect } from "@/components/CustomSelect";
import { renderIdPattern, ID_DEFAULTS } from "@/lib/idFormatters";

export const Route = createFileRoute("/admin/settings/")({
  component: AdminSettingsPage,
});

type SettingsTab = "brand" | "fssai" | "tax" | "invoice" | "numbering" | "email" | "storefront";

function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<SettingsTab>("brand");
  const [formState, setFormState] = useState<Record<string, any>>({});
  const [hasChanges, setHasChanges] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingStaticQr, setIsUploadingStaticQr] = useState(false);
  const staticQrInputRef = useRef<HTMLInputElement>(null);
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState("");
  const [testEmailStatus, setTestEmailStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const testEmailMutation = useMutation({
    mutationFn: async (toEmail: string) => {
      const res = await axios.post("/api/admin/settings/test-email", {
        to_email: toEmail,
        overrides: {
          mail_mailer: formState.mail_mailer,
          mail_host: formState.mail_host,
          mail_port: formState.mail_port,
          mail_encryption: formState.mail_encryption,
          mail_username: formState.mail_username,
          mail_password: formState.mail_password,
          mail_from_address: formState.mail_from_address,
          mail_from_name: formState.mail_from_name,
        },
      });
      return res.data;
    },
    onSuccess: (res: any) => {
      const msg = res?.message || "Test email dispatched!";
      setTestEmailStatus({ ok: true, msg });
      toast.success(msg);
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || "Failed to send test email. Check SMTP credentials.";
      setTestEmailStatus({ ok: false, msg });
      toast.error(msg);
    },
  });

  const handleLogoFileChange = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file (PNG, JPG, WebP, or SVG).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Logo image must be under 5 MB.");
      return;
    }

    setIsUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append("logo", file);
      const res = await axios.post("/api/admin/settings/logo", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const uploadedUrl = res.data?.url;
      if (uploadedUrl) {
        setFormState((prev) => ({ ...prev, logo_url: uploadedUrl }));
        queryClient.invalidateQueries({ queryKey: ["admin-settings"] });
        queryClient.invalidateQueries({ queryKey: ["settings"] });
        toast.success("Brand logo uploaded and saved!");
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to upload brand logo.");
    } finally {
      setIsUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  };

  const handleStaticQrFileChange = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file (PNG, JPG, WebP, or SVG).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Static QR image must be under 5 MB.");
      return;
    }

    setIsUploadingStaticQr(true);
    try {
      const formData = new FormData();
      formData.append("qr_image", file);
      const res = await axios.post("/api/admin/settings/static-qr", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const uploadedUrl = res.data?.url;
      if (uploadedUrl) {
        setFormState((prev) => ({ ...prev, static_qr_url: uploadedUrl }));
        queryClient.invalidateQueries({ queryKey: ["admin-settings"] });
        queryClient.invalidateQueries({ queryKey: ["settings"] });
        toast.success("Static payment QR uploaded and saved!");
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to upload QR code.");
    } finally {
      setIsUploadingStaticQr(false);
      if (staticQrInputRef.current) staticQrInputRef.current.value = "";
    }
  };

  // Fetch Admin Settings
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: settingsApi.getAdminSettings,
  });

  // Sync to local state when fetched
  useEffect(() => {
    if (data?.settings) {
      setFormState(data.settings);
      setHasChanges(false);
    }
  }, [data]);

  const updateMutation = useMutation({
    mutationFn: (payload: Record<string, any>) => settingsApi.updateAdminSettings(payload),
    onSuccess: (res) => {
      queryClient.setQueryData(["admin-settings"], res);
      queryClient.invalidateQueries({ queryKey: ["settings"] }); // Invalidate storefront query
      setFormState(res.settings);
      setHasChanges(false);
      toast.success("Settings saved successfully!");
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to save settings.");
    },
  });

  const handleChange = (key: string, value: any) => {
    setFormState((prev) => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const handleSave = () => {
    updateMutation.mutate(formState);
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center h-full">
        <div className="flex flex-col items-center gap-3 text-gray-400">
          <RefreshCw className="w-8 h-8 animate-spin text-[#EA580C]" />
          <p className="text-sm font-medium">Loading brand &amp; legal settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-stone-50/40 p-4 md:p-8 space-y-6">
      {/* 1. Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-gray-200/80 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-orange-100 text-[#EA580C]">
              Phase 11 • System Config
            </span>
            <span className="text-xs text-gray-400">|</span>
            <span className="text-xs text-gray-500 font-medium">FSSAI &amp; GST Registered Facility</span>
          </div>
          <h1 className="text-2xl font-black text-gray-900 mt-1 tracking-tight">
            Brand Settings &amp; Legal Configurations
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Centralized profile for tax invoices, thermal slips, FSSAI regulatory compliance, and storefront operations.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => refetch()}
            className="px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors flex items-center gap-1.5"
            title="Reload from server"
          >
            <RefreshCw className="w-3.5 h-3.5 text-gray-400" />
            <span>Reset</span>
          </button>

          <button
            onClick={handleSave}
            disabled={updateMutation.isPending || !hasChanges}
            className={`px-5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-sm ${
              hasChanges
                ? "bg-[#EA580C] text-white hover:bg-[#c2410c] shadow-orange-500/20 animate-pulse"
                : "bg-black text-white hover:bg-gray-800 disabled:opacity-50"
            }`}
          >
            <Save className="w-4 h-4" />
            <span>{updateMutation.isPending ? "Saving..." : hasChanges ? "Save Changes *" : "Saved"}</span>
          </button>
        </div>
      </div>

      {/* 2. Compliance KPI Quick Status Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white p-3.5 rounded-2xl border border-gray-200/70 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center text-[#EA580C]">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-bold text-gray-400 block truncate">Legal Entity</span>
            <span className="text-xs font-bold text-gray-900 truncate block">{formState.legal_name || formState.brand_name || formState.support_email || "Not configured"}</span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-gray-200/70 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-bold text-gray-400 block">FSSAI Status</span>
            <span className="text-xs font-bold text-emerald-700 truncate block">
              {formState.fssai_license_number ? `Lic: ${formState.fssai_license_number}` : "Not configured"}
            </span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-gray-200/70 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
            <Receipt className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-bold text-gray-400 block">GSTIN (5% HSN)</span>
            <span className="text-xs font-bold text-blue-700 font-mono truncate block">
              {formState.gstin || "Not configured"}
            </span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-gray-200/70 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center text-purple-600">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-bold text-gray-400 block">Invoice Template</span>
            <span className="text-xs font-bold text-purple-700 capitalize truncate block">
              {formState.invoice_template === "standard_b2b" ? "Commercial B2B" : formState.invoice_template === "thermal" ? "Thermal 80mm" : "Modern Artisanal"}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Navigation Tabs */}
      <div className="flex border-b border-gray-200 overflow-x-auto gap-2 bg-white px-4 py-2 rounded-2xl shadow-2xs">
        <button
          onClick={() => setActiveTab("brand")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
            activeTab === "brand"
              ? "bg-[#EA580C] text-white shadow-xs"
              : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Brand &amp; Warehouse</span>
        </button>

        <button
          onClick={() => setActiveTab("fssai")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
            activeTab === "fssai"
              ? "bg-[#EA580C] text-white shadow-xs"
              : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>FSSAI &amp; Food Safety</span>
        </button>

        <button
          onClick={() => setActiveTab("tax")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
            activeTab === "tax"
              ? "bg-[#EA580C] text-white shadow-xs"
              : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>GSTIN &amp; Taxes</span>
        </button>

        <button
          onClick={() => setActiveTab("invoice")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
            activeTab === "invoice"
              ? "bg-[#EA580C] text-white shadow-xs"
              : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Invoice &amp; Templates</span>
        </button>

        <button
          onClick={() => setActiveTab("numbering")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
            activeTab === "numbering"
              ? "bg-[#541B2B] text-white shadow-xs"
              : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
          }`}
        >
          <Hash className="w-4 h-4" />
          <span>ID &amp; Numbering Formats</span>
        </button>

        <button
          onClick={() => setActiveTab("email")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
            activeTab === "email"
              ? "bg-[#541B2B] text-white shadow-xs"
              : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
          }`}
        >
          <Mail className="w-4 h-4" />
          <span>Email &amp; Notifications</span>
        </button>

        <button
          onClick={() => setActiveTab("storefront")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
            activeTab === "storefront"
              ? "bg-[#EA580C] text-white shadow-xs"
              : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
          }`}
        >
          <Store className="w-4 h-4" />
          <span>Storefront &amp; Operations</span>
        </button>
      </div>

      {/* 4. Tab Contents */}

      {/* ============================================================== */}
      {/* TAB 1: BRAND PROFILE & WAREHOUSE DISPATCH                      */}
      {/* ============================================================== */}
      {activeTab === "brand" && (
        <div className="bg-white rounded-3xl border border-gray-200/80 p-6 md:p-8 space-y-6 shadow-2xs">
          <div>
            <h3 className="text-base font-bold text-gray-900">Brand Identity &amp; Company Profile</h3>
            <p className="text-xs text-gray-500">
              These details appear on official tax invoices, dispatch packing slips, customer confirmation emails, and the storefront footer.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            {/* Brand Display Name */}
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Brand Display Name *</label>
              <input
                type="text"
                value={formState.brand_name || ""}
                onChange={(e) => handleChange("brand_name", e.target.value)}
                placeholder="e.g. OROVA"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#EA580C]"
              />
              <span className="text-[11px] text-gray-400">Short commercial brand name shown across storefront.</span>
            </div>

            {/* Legal Entity Registered Name */}
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Legal Entity Registered Name *</label>
              <input
                type="text"
                value={formState.legal_name || ""}
                onChange={(e) => handleChange("legal_name", e.target.value)}
                placeholder="e.g. Legal entity name or support email"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#EA580C]"
              />
              <span className="text-[11px] text-gray-400">Statutory company name printed on Tax Invoices (falls back to Brand Name or Support Email if empty).</span>
            </div>

            {/* Brand Tagline */}
            <div className="md:col-span-2 space-y-1.5">
              <label className="font-bold text-gray-700">Brand Slogan / Tagline</label>
              <input
                type="text"
                value={formState.brand_tagline || ""}
                onChange={(e) => handleChange("brand_tagline", e.target.value)}
                placeholder="e.g. Pure Farm-Fresh Dehydrated Foods & Gourmet Powders"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#EA580C]"
              />
            </div>

            {/* Brand Logo File Upload */}
            <div className="md:col-span-2 space-y-2">
              <label className="font-bold text-gray-700 block">Brand Logo</label>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl border border-dashed border-gray-300 bg-stone-50/70">
                <div className="w-24 h-20 rounded-xl border border-gray-200 bg-white flex items-center justify-center p-2 overflow-hidden shrink-0">
                  {formState.logo_url ? (
                    <img
                      src={formState.logo_url}
                      alt="Brand Logo Preview"
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <img
                      src="/logo.png"
                      alt="Default OROVA Logo"
                      className="max-h-full max-w-full object-contain opacity-80"
                    />
                  )}
                </div>

                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={(e) => handleLogoFileChange(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      disabled={isUploadingLogo}
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-gray-800 disabled:opacity-50 transition-colors"
                    >
                      {isUploadingLogo ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{isUploadingLogo ? "Uploading..." : "Upload Logo Image"}</span>
                    </button>

                    {formState.logo_url && formState.logo_url !== "/logo.png" && (
                      <button
                        type="button"
                        onClick={() => handleChange("logo_url", "/logo.png")}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-600 hover:text-rose-600 hover:border-rose-200 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Reset to Default</span>
                      </button>
                    )}
                  </div>

                  <p className="text-[11px] text-gray-500 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                    <span>
                      Upload PNG, JPG, WebP, or SVG (max 5 MB). Printed on Tax Invoices, Shipping Slips, Reports &amp; Storefront header.
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* Support Email */}
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Customer Support Email *</label>
              <input
                type="email"
                value={formState.support_email || ""}
                onChange={(e) => handleChange("support_email", e.target.value)}
                placeholder="care@orovafoods.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#EA580C]"
              />
            </div>

            {/* Accounts / Billing Email */}
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Accounts &amp; Billing Email</label>
              <input
                type="email"
                value={formState.accounts_email || ""}
                onChange={(e) => handleChange("accounts_email", e.target.value)}
                placeholder="accounts@orovafoods.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#EA580C]"
              />
            </div>

            {/* Phone & WhatsApp */}
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Helpline / Phone Number</label>
              <input
                type="text"
                value={formState.support_phone || ""}
                onChange={(e) => handleChange("support_phone", e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#EA580C]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Customer Support WhatsApp Number</label>
              <input
                type="text"
                value={formState.whatsapp_number || ""}
                onChange={(e) => handleChange("whatsapp_number", e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#EA580C]"
              />
              <span className="text-[11px] text-gray-400">Used for direct WhatsApp customer chat in CRM &amp; invoices.</span>
            </div>
          </div>

          {/* Facility & Warehouse Address */}
          <div className="pt-6 border-t border-gray-100 space-y-4">
            <div>
              <h4 className="text-sm font-bold text-gray-900">Dehydration Facility &amp; Dispatch Warehouse</h4>
              <p className="text-xs text-gray-500">Origin dispatch address printed on shipping slips and courier labels.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="md:col-span-3 space-y-1.5">
                <label className="font-bold text-gray-700">Facility / Industrial Plot Address *</label>
                <input
                  type="text"
                  value={formState.facility_address || ""}
                  onChange={(e) => handleChange("facility_address", e.target.value)}
                  placeholder="Plot 42, Agro-Processing Industrial Zone, Dindori"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-gray-700">City *</label>
                <input
                  type="text"
                  value={formState.city || ""}
                  onChange={(e) => handleChange("city", e.target.value)}
                  placeholder="Nashik"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-gray-700">State *</label>
                <input
                  type="text"
                  value={formState.state || ""}
                  onChange={(e) => handleChange("state", e.target.value)}
                  placeholder="Maharashtra"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-gray-700">Pincode *</label>
                <input
                  type="text"
                  value={formState.pincode || ""}
                  onChange={(e) => handleChange("pincode", e.target.value)}
                  placeholder="422202"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono focus:outline-none focus:border-[#EA580C]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: FSSAI & FOOD SAFETY COMPLIANCE                          */}
      {/* ============================================================== */}
      {activeTab === "fssai" && (
        <div className="bg-white rounded-3xl border border-gray-200/80 p-6 md:p-8 space-y-6 shadow-2xs">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <h3 className="text-base font-bold text-gray-900">FSSAI &amp; Food Regulatory Compliance</h3>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Mandatory statutory disclosures required by the Food Safety and Standards Authority of India (FSSAI) for processed &amp; dehydrated goods.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            {/* FSSAI License Number */}
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">14-Digit FSSAI License Number *</label>
              <input
                type="text"
                value={formState.fssai_license_number || ""}
                onChange={(e) => handleChange("fssai_license_number", e.target.value)}
                placeholder="11524000000000"
                maxLength={14}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono text-sm tracking-wider focus:outline-none focus:border-emerald-600"
              />
              <span className="text-[11px] text-gray-400">Printed alongside the FSSAI logo on all pouches and invoice slips.</span>
            </div>

            {/* Expiry Date */}
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">FSSAI License Renewal / Expiry Date</label>
              <input
                type="date"
                value={formState.fssai_expiry_date || ""}
                onChange={(e) => handleChange("fssai_expiry_date", e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-emerald-600"
              />
              <span className="text-[11px] text-emerald-600 font-medium">Valid license active. Renewal reminders enabled.</span>
            </div>

            {/* Food Category */}
            <div className="md:col-span-2 space-y-1.5">
              <label className="font-bold text-gray-700">FSSAI Proprietary Food Category</label>
              <input
                type="text"
                value={formState.fssai_category || ""}
                onChange={(e) => handleChange("fssai_category", e.target.value)}
                placeholder="Proprietary Food - Dehydrated Vegetables & Fruits"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-emerald-600"
              />
            </div>

            {/* Mandatory Packaging Declaration */}
            <div className="md:col-span-2 space-y-1.5">
              <label className="font-bold text-gray-700">Mandatory Packaging Quality Declaration</label>
              <textarea
                rows={2}
                value={formState.fssai_declaration || ""}
                onChange={(e) => handleChange("fssai_declaration", e.target.value)}
                placeholder="100% Pure & Natural • No Added Preservatives or Chemicals • Best Before 12 Months from Packaging"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-emerald-600"
              />
            </div>

            {/* Storage Instructions */}
            <div className="md:col-span-2 space-y-1.5">
              <label className="font-bold text-gray-700">Recommended Storage &amp; Handling Advice</label>
              <textarea
                rows={2}
                value={formState.storage_instructions || ""}
                onChange={(e) => handleChange("storage_instructions", e.target.value)}
                placeholder="Store in a cool, dry place. Keep pouch sealed or transfer to an airtight container to avoid moisture absorption."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-emerald-600"
              />
            </div>

            {/* Batch Traceability Toggle */}
            <div className="md:col-span-2 p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 flex items-center justify-between">
              <div>
                <span className="font-bold text-gray-900 block">Print Batch Traceability on Invoices</span>
                <span className="text-gray-500 text-[11px]">
                  Automatically prints the dehydration batch number and packaging expiry date on each order line.
                </span>
              </div>
              <input
                type="checkbox"
                checked={Boolean(formState.show_batch_on_invoice)}
                onChange={(e) => handleChange("show_batch_on_invoice", e.target.checked)}
                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
              />
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: GSTIN & TAX COMPLIANCE                                 */}
      {/* ============================================================== */}
      {activeTab === "tax" && (
        <div className="bg-white rounded-3xl border border-gray-200/80 p-6 md:p-8 space-y-6 shadow-2xs">
          <div>
            <div className="flex items-center gap-2">
              <Receipt className="w-5 h-5 text-blue-600" />
              <h3 className="text-base font-bold text-gray-900">GSTIN &amp; Indian Sales Tax Configuration</h3>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Set statutory GST parameters, HSN codes for dehydrated products, and automated CGST/SGST/IGST tax splits.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            {/* Primary GSTIN */}
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Primary GSTIN (Goods &amp; Services Tax ID) *</label>
              <input
                type="text"
                value={formState.gstin || ""}
                onChange={(e) => handleChange("gstin", e.target.value.toUpperCase())}
                placeholder="27AAFCO8912K1Z5"
                maxLength={15}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono text-sm tracking-wider uppercase focus:outline-none focus:border-blue-600"
              />
              <span className="text-[11px] text-gray-400">15-digit alphanumeric Indian GST identifier.</span>
            </div>

            {/* Permanent Account Number (PAN) */}
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Permanent Account Number (PAN)</label>
              <input
                type="text"
                value={formState.pan_number || ""}
                onChange={(e) => handleChange("pan_number", e.target.value.toUpperCase())}
                placeholder="AAFCO8912K"
                maxLength={10}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono uppercase focus:outline-none focus:border-blue-600"
              />
            </div>

            {/* Default HSN */}
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Default HSN Classification Code *</label>
              <input
                type="text"
                value={formState.default_hsn || "07129090"}
                onChange={(e) => handleChange("default_hsn", e.target.value)}
                placeholder="07129090"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono focus:outline-none focus:border-blue-600"
              />
              <span className="text-[11px] text-gray-400">
                HSN <strong>07129090</strong>: Dehydrated vegetables, flakes, and powders taxed at 5% GST.
              </span>
            </div>

            {/* Default GST Rate % */}
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Applicable GST Tax Rate (%) *</label>
              <input
                type="number"
                step="0.01"
                value={formState.default_gst_rate ?? 5.0}
                onChange={(e) => handleChange("default_gst_rate", parseFloat(e.target.value) || 0)}
                placeholder="5.0"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono focus:outline-none focus:border-blue-600"
              />
              <span className="text-[11px] text-gray-400">Dehydrated food commodities qualify under 5.0% bracket.</span>
            </div>

            {/* Tax Split Demonstration Box */}
            <div className="md:col-span-2 p-4 rounded-2xl bg-blue-50/60 border border-blue-200/80 space-y-2">
              <span className="font-bold text-blue-900 block text-xs">Automated Tax Calculation Breakdown:</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] text-blue-800">
                <div className="p-2.5 bg-white rounded-xl border border-blue-100">
                  <strong className="block text-gray-900 mb-0.5">Intra-State (Within Maharashtra):</strong>
                  <span>CGST 2.5% + SGST 2.5% = Total 5.0% GST</span>
                </div>
                <div className="p-2.5 bg-white rounded-xl border border-blue-100">
                  <strong className="block text-gray-900 mb-0.5">Inter-State (Rest of India):</strong>
                  <span>IGST 5.0% = Total 5.0% GST</span>
                </div>
              </div>
            </div>

            {/* Inclusive Pricing Toggle */}
            <div className="md:col-span-2 p-4 rounded-2xl bg-gray-50 border border-gray-200 flex items-center justify-between">
              <div>
                <span className="font-bold text-gray-900 block">Tax-Inclusive Retail Pricing</span>
                <span className="text-gray-500 text-[11px]">
                  When enabled, retail selling prices shown to customers already include the 5% GST.
                </span>
              </div>
              <input
                type="checkbox"
                checked={Boolean(formState.tax_inclusive_pricing)}
                onChange={(e) => handleChange("tax_inclusive_pricing", e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 4: INVOICE SETTINGS & 3 PRE-MADE TEMPLATES                 */}
      {/* ============================================================== */}
      {activeTab === "invoice" && (
        <div className="bg-white rounded-3xl border border-gray-200/80 p-6 md:p-8 space-y-8 shadow-2xs">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-purple-600" />
              <h3 className="text-base font-bold text-gray-900">Invoice Engine &amp; Pre-Made Templates</h3>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Select your preferred document layout, configure numbering sequences, custom footer notes, and B2B bank details.
            </p>
          </div>

          {/* 3 Pre-Made Templates Selector Cards */}
          <div className="space-y-3">
            <label className="font-bold text-gray-800 text-xs block">Select Default Invoice Template *</label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Template 1: Modern Artisanal */}
              <div
                onClick={() => handleChange("invoice_template", "artisanal")}
                className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                  formState.invoice_template === "artisanal" || !formState.invoice_template
                    ? "border-[#EA580C] bg-orange-50/30 shadow-xs"
                    : "border-gray-200 hover:border-gray-300 bg-white"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-xs text-gray-900">Modern Artisanal</span>
                  {(formState.invoice_template === "artisanal" || !formState.invoice_template) && (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#EA580C] text-white">ACTIVE</span>
                  )}
                </div>
                <p className="text-[11px] text-gray-500 mb-3">
                  Clean boutique layout with warm orange accents, QR verification badge, and modern typographic hierarchy.
                </p>
                <div className="p-2.5 rounded-xl bg-white border border-gray-100 text-[9px] font-mono text-gray-400 space-y-1">
                  <div className="flex justify-between font-bold text-gray-700 border-b pb-1">
                    <span>{(formState.brand_name || formState.support_email || "OROVA").toUpperCase()}</span>
                    <span className="text-[#EA580C]">INV-1042</span>
                  </div>
                  <div className="flex justify-between">
                    <span>2x Red Onion Flakes 100g</span>
                    <span>₹238.00</span>
                  </div>
                  <div className="flex justify-between font-bold text-gray-900 pt-1 border-t">
                    <span>Total: ₹238.00</span>
                    <span className="text-[8px] bg-stone-100 px-1 rounded">QR VERIFIED</span>
                  </div>
                </div>
              </div>

              {/* Template 2: Commercial B2B Tax Invoice */}
              <div
                onClick={() => handleChange("invoice_template", "standard_b2b")}
                className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                  formState.invoice_template === "standard_b2b"
                    ? "border-blue-600 bg-blue-50/30 shadow-xs"
                    : "border-gray-200 hover:border-gray-300 bg-white"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-xs text-gray-900">Commercial B2B Tax Invoice</span>
                  {formState.invoice_template === "standard_b2b" && (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-blue-600 text-white">ACTIVE</span>
                  )}
                </div>
                <p className="text-[11px] text-gray-500 mb-3">
                  Formal Indian tax invoice: Two-column Billed/Shipped layout, HSN breakdown matrix, CGST/SGST/IGST columns, and bank details.
                </p>
                <div className="p-2.5 rounded-xl bg-white border border-gray-100 text-[9px] font-mono text-gray-400 space-y-1">
                  <div className="flex justify-between font-bold text-gray-700 border-b pb-1">
                    <span>TAX INVOICE (GST)</span>
                    <span>{formState.gstin ? `GSTIN: ${formState.gstin}` : "GSTIN"}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 text-[8px] text-gray-500">
                    <span>HSN 0712</span>
                    <span>Qty: 10</span>
                    <span>5% GST</span>
                    <span>₹2,380</span>
                  </div>
                  <div className="flex justify-between font-bold text-gray-900 pt-1 border-t">
                    <span>NEFT: HDFC0001234</span>
                    <span>Auth Signatory</span>
                  </div>
                </div>
              </div>

              {/* Template 3: 80mm Compact Thermal Slip */}
              <div
                onClick={() => handleChange("invoice_template", "thermal")}
                className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                  formState.invoice_template === "thermal"
                    ? "border-emerald-600 bg-emerald-50/30 shadow-xs"
                    : "border-gray-200 hover:border-gray-300 bg-white"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-xs text-gray-900">80mm Thermal Dispatch Slip</span>
                  {formState.invoice_template === "thermal" && (
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-600 text-white">ACTIVE</span>
                  )}
                </div>
                <p className="text-[11px] text-gray-500 mb-3">
                  Optimized for fast warehouse roll printers. Fast pick-list, courier address, barcode/QR, and nitrogen-flushed seal notice.
                </p>
                <div className="p-2.5 rounded-xl bg-white border border-gray-100 text-[9px] font-mono text-gray-400 space-y-1">
                  <div className="text-center font-bold text-gray-700 border-b pb-1">
                    <span>** OROVA WAREHOUSE **</span>
                  </div>
                  <div className="text-[8px]">
                    <p>SHIP TO: Aarav Patel</p>
                    <p>PARCEL: 2x 100g Onion Flakes</p>
                  </div>
                  <div className="text-center text-[8px] pt-1 border-t">
                    <span>|||||||||||||||||||||||</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Numbering & Sequences */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-4 border-t border-gray-100">
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Invoice Number Prefix *</label>
              <input
                type="text"
                value={formState.invoice_prefix || "ORO-INV-"}
                onChange={(e) => handleChange("invoice_prefix", e.target.value)}
                placeholder="ORO-INV-"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono focus:outline-none focus:border-purple-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Financial Year Suffix</label>
              <input
                type="text"
                value={formState.invoice_fiscal_suffix || "/2026-27"}
                onChange={(e) => handleChange("invoice_fiscal_suffix", e.target.value)}
                placeholder="/2026-27"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono focus:outline-none focus:border-purple-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Next Sequence Number</label>
              <input
                type="number"
                value={formState.invoice_next_seq || 1001}
                onChange={(e) => handleChange("invoice_next_seq", parseInt(e.target.value) || 1001)}
                placeholder="1001"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono focus:outline-none focus:border-purple-600"
              />
            </div>
          </div>

          {/* Custom Notes & Terms */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs pt-4 border-t border-gray-100">
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Customer Appreciation Note (Footer)</label>
              <textarea
                rows={3}
                value={formState.invoice_footer_note || ""}
                onChange={(e) => handleChange("invoice_footer_note", e.target.value)}
                placeholder="Thank you for choosing farm-fresh dehydrated superfoods!"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-purple-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Terms &amp; Conditions / Return Policy</label>
              <textarea
                rows={3}
                value={formState.invoice_terms || ""}
                onChange={(e) => handleChange("invoice_terms", e.target.value)}
                placeholder="1. Goods once sold cannot be returned. 2. Subject to Nashik jurisdiction."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-purple-600"
              />
            </div>
          </div>

          {/* Authorized Signatory */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-4 border-t border-gray-100">
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Authorized Signatory Label</label>
              <input
                type="text"
                value={formState.authorized_signatory || ""}
                onChange={(e) => handleChange("authorized_signatory", e.target.value)}
                placeholder={`For ${formState.legal_name || formState.brand_name || formState.support_email || "OROVA"}`}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-purple-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Signatory Title</label>
              <input
                type="text"
                value={formState.authorized_signatory_title || ""}
                onChange={(e) => handleChange("authorized_signatory_title", e.target.value)}
                placeholder="Authorized Signatory"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-purple-600"
              />
            </div>
          </div>

          {/* Bank Payment Details (For B2B Wire Transfers) */}
          <div className="pt-4 border-t border-gray-100 space-y-4">
            <div className="flex items-center gap-2">
              <Landmark className="w-4 h-4 text-gray-700" />
              <h4 className="text-sm font-bold text-gray-900">Bank Wire &amp; Direct NEFT Details (Printed on Invoices)</h4>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-bold text-gray-700">Bank Name</label>
                <input
                  type="text"
                  value={formState.bank_name || ""}
                  onChange={(e) => handleChange("bank_name", e.target.value)}
                  placeholder="HDFC Bank"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-purple-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-gray-700">Account Holder Name</label>
                <input
                  type="text"
                  value={formState.bank_account_name || ""}
                  onChange={(e) => handleChange("bank_account_name", e.target.value)}
                  placeholder={formState.legal_name || formState.brand_name || formState.support_email || "Account Holder"}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-purple-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-gray-700">Bank Account Number</label>
                <input
                  type="text"
                  value={formState.bank_account_number || ""}
                  onChange={(e) => handleChange("bank_account_number", e.target.value)}
                  placeholder="50200084920194"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono focus:outline-none focus:border-purple-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-gray-700">IFSC Code</label>
                <input
                  type="text"
                  value={formState.bank_ifsc || ""}
                  onChange={(e) => handleChange("bank_ifsc", e.target.value.toUpperCase())}
                  placeholder="HDFC0001234"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono uppercase focus:outline-none focus:border-purple-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-gray-700">Branch Name</label>
                <input
                  type="text"
                  value={formState.bank_branch || ""}
                  onChange={(e) => handleChange("bank_branch", e.target.value)}
                  placeholder="Nashik City Branch"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-purple-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-gray-700">Official UPI ID / VPA</label>
                <input
                  type="text"
                  value={formState.bank_upi_id || ""}
                  onChange={(e) => handleChange("bank_upi_id", e.target.value)}
                  placeholder="orova@hdfcbank"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono focus:outline-none focus:border-purple-600"
                />
              </div>

              <div className="space-y-2 md:col-span-3 pt-2 border-t border-gray-200/70">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="font-bold text-gray-700 block">Static Payment QR Image (Optional)</label>
                    <p className="text-[11px] text-gray-500">
                      Upload your bank/UPI printed QR image if you prefer displaying a static QR alongside or instead of a dynamic UPI QR.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={staticQrInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleStaticQrFileChange(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      disabled={isUploadingStaticQr}
                      onClick={() => staticQrInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-gray-200 hover:border-purple-400 text-xs font-semibold text-gray-800 cursor-pointer"
                    >
                      {isUploadingStaticQr ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                      <span>{formState.static_qr_url ? "Replace QR Image" : "Upload Static QR"}</span>
                    </button>
                    {formState.static_qr_url && (
                      <button
                        type="button"
                        onClick={() => handleChange("static_qr_url", "")}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>
                {formState.static_qr_url && (
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-white border border-gray-200 w-fit">
                    <img
                      src={formState.static_qr_url}
                      alt="Static Payment QR"
                      className="w-20 h-20 object-contain rounded-lg border border-gray-100"
                    />
                    <div className="text-[11px] text-gray-500">
                      <span className="font-semibold text-gray-800 block">Uploaded Static QR Active</span>
                      <span className="font-mono">{formState.static_qr_url}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 5: UNIQUE ID & NUMBERING FORMATS (ALL MODULES)             */}
      {/* ============================================================== */}
      {activeTab === "numbering" && (
        <div className="bg-white rounded-3xl border border-gray-200/80 p-6 md:p-8 space-y-6 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Hash className="w-5 h-5 text-[#541B2B]" />
                <h3 className="text-base font-bold text-gray-900">Unique ID &amp; Series Formatting</h3>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Configure dynamic auto-generation templates across Orders, Customers, Dehydration Batches, SKUs, Invoices, Shipments &amp; B2B Inquiries.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                Object.entries(ID_DEFAULTS).forEach(([k, v]) => handleChange(k, v));
                toast.success("Loaded recommended OROVA ID patterns. Click Save to persist.");
              }}
              className="px-3.5 py-2 rounded-xl border border-gray-200 hover:border-gray-300 bg-stone-50 text-xs font-bold text-gray-700 inline-flex items-center gap-1.5 self-start"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
          </div>

          {/* Global Brand Short Code */}
          <div className="p-4 rounded-2xl border border-[#541B2B]/15 bg-[#F5EFE5]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <label className="text-xs font-bold text-[#541B2B] block">Global Brand Code Token ({`{BRAND}`})</label>
              <p className="text-[11px] text-gray-600 mt-0.5">
                Short uppercase prefix used wherever <code className="font-mono bg-white px-1 py-0.5 rounded">{`{BRAND}`}</code> appears in any module template.
              </p>
            </div>
            <input
              type="text"
              maxLength={6}
              value={formState.id_brand_code ?? ID_DEFAULTS.id_brand_code}
              onChange={(e) => handleChange("id_brand_code", e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase())}
              placeholder="ORO"
              className="w-full sm:w-36 px-3.5 py-2 rounded-xl border border-[#541B2B]/25 bg-white font-mono text-sm font-black tracking-widest text-center uppercase text-[#541B2B] focus:outline-none focus:border-[#541B2B]"
            />
          </div>

          {/* Module Format Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            {[
              {
                key: "order_id_pattern",
                title: "Order ID",
                desc: "Storefront checkouts & manual admin orders (e.g. ORD20261212A7K9)",
                presets: ["ORD{YYYY}{DD}{MM}{ALNUM4}", "{BRAND}-ORD-{YYYYMM}-{SEQ4}"],
                preview: renderIdPattern(formState.order_id_pattern || ID_DEFAULTS.order_id_pattern, {
                  brand: formState.id_brand_code,
                  seq: 42,
                  alnum4: "A7K9",
                }),
              },
              {
                key: "customer_id_pattern",
                title: "Customer ID",
                desc: "Assigned to every registered buyer & CRM customer profile",
                presets: ["ORO-CUS-{YYYY}{MM}-{SEQ4}", "CUS{YYYY}{DD}{MM}{ALNUM4}"],
                preview: renderIdPattern(formState.customer_id_pattern || ID_DEFAULTS.customer_id_pattern, {
                  brand: formState.id_brand_code,
                  seq: 18,
                  alnum4: "C9M2",
                }),
              },
              {
                key: "batch_id_pattern",
                title: "Production Batch No",
                desc: "Uses product code ({PROD}), optional variant ({VAR}), MFG date ({DDMMYYYY}) & series ({RAND3})",
                presets: ["{BRAND}-{PROD}-{VAR}-{DDMMYYYY}-{RAND3}", "{BRAND}-{PROD}-{DDMMYYYY}-{SEQ3}"],
                preview: renderIdPattern(formState.batch_id_pattern || ID_DEFAULTS.batch_id_pattern, {
                  brand: formState.id_brand_code,
                  date: "2026-10-20",
                  prod: "BT",
                  variant: "",
                  rand3: "002",
                  seq: 2,
                }),
                secondaryLabel: "With 100g Variant",
                secondaryPreview: renderIdPattern(formState.batch_id_pattern || ID_DEFAULTS.batch_id_pattern, {
                  brand: formState.id_brand_code,
                  date: "2026-10-20",
                  prod: "BT",
                  variant: "100G",
                  rand3: "007",
                  seq: 7,
                }),
              },
              {
                key: "invoice_id_pattern",
                title: "GST Tax Invoice Number",
                desc: "Official PDF / A4 tax invoice number format",
                presets: ["{INV_PREFIX}{SEQ4}{FISCAL}", "{BRAND}-INV-{YYYY}-{SEQ4}"],
                preview: renderIdPattern(formState.invoice_id_pattern || ID_DEFAULTS.invoice_id_pattern, {
                  brand: formState.id_brand_code,
                  invPrefix: formState.invoice_prefix,
                  fiscal: formState.invoice_fiscal_suffix,
                  seq: Number(formState.invoice_next_seq || 1001),
                }),
              },
              {
                key: "product_code_pattern",
                title: "Catalog Product Code",
                desc: "Auto-assigned when adding a new product without a custom code",
                presets: ["{BRAND}-{PROD}", "{BRAND}-{PROD}-{SEQ3}"],
                preview: renderIdPattern(formState.product_code_pattern || ID_DEFAULTS.product_code_pattern, {
                  brand: formState.id_brand_code,
                  prod: "BT",
                  seq: 12,
                }),
              },
              {
                key: "sku_pattern",
                title: "Product Variant SKU",
                desc: "Auto-generated SKU per pouch weight & variant",
                presets: ["{BRAND}-{PROD}-{WEIGHT}G-{ALNUM4}", "{BRAND}-{PROD}-{VAR}-{SEQ3}"],
                preview: renderIdPattern(formState.sku_pattern || ID_DEFAULTS.sku_pattern, {
                  brand: formState.id_brand_code,
                  prod: "BT",
                  variant: "100G",
                  weight: 100,
                  alnum4: "X4M8",
                  seq: 12,
                }),
              },
              {
                key: "shipment_id_pattern",
                title: "Shipment / Dispatch ID",
                desc: "Fallback AWB / Dispatch ID when courier tracking is left blank",
                presets: ["SHP-{YYYY}{MM}{DD}-{ALNUM4}", "{BRAND}-SHP-{YY}{MM}-{SEQ4}"],
                preview: renderIdPattern(formState.shipment_id_pattern || ID_DEFAULTS.shipment_id_pattern, {
                  brand: formState.id_brand_code,
                  seq: 27,
                  alnum4: "S9P2",
                }),
              },
              {
                key: "inquiry_id_pattern",
                title: "B2B Wholesale Inquiry ID",
                desc: "Assigned to bulk & B2B quote requests",
                presets: ["{BRAND}-B2B-{YYYY}{MM}-{SEQ4}", "B2B{YYYY}{MM}{DD}{ALNUM3}"],
                preview: renderIdPattern(formState.inquiry_id_pattern || ID_DEFAULTS.inquiry_id_pattern, {
                  brand: formState.id_brand_code,
                  seq: 5,
                  alnum3: "W3Q",
                }),
              },
            ].map((item) => (
              <div key={item.key} className="p-4 rounded-2xl border border-gray-200/90 bg-gray-50/40 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-gray-900">{item.title}</h4>
                    <p className="text-[11px] text-gray-500 mt-0.5">{item.desc}</p>
                  </div>
                </div>

                <input
                  type="text"
                  value={formState[item.key] ?? (ID_DEFAULTS as Record<string, string>)[item.key]}
                  onChange={(e) => handleChange(item.key, e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white font-mono text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#541B2B]"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.presets.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleChange(item.key, preset)}
                        className="px-2 py-0.5 rounded-md border border-gray-200 bg-white hover:bg-stone-100 text-[10px] font-mono text-gray-600 transition-colors"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#541B2B] text-white font-mono font-bold text-[11px] tracking-wide">
                      <span className="text-[9px] uppercase text-white/70 font-sans">Preview:</span>
                      {item.preview}
                    </span>
                    {item.secondaryPreview && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-200/80 text-stone-800 font-mono text-[10px]">
                        <span className="font-sans text-stone-500">{item.secondaryLabel}:</span>
                        {item.secondaryPreview}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Token Legend */}
          <div className="p-4 rounded-2xl border border-gray-200 bg-stone-50 space-y-2.5">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-[#541B2B]" />
              <h4 className="text-xs font-bold text-gray-900">Supported Dynamic Format Tokens</h4>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {[
                { t: "{BRAND}", d: "Brand Code (ORO)" },
                { t: "{PROD}", d: "Product Code (BT = Beetroot)" },
                { t: "{VAR}", d: "Variant Code (100G, omitted if blank)" },
                { t: "{WEIGHT}", d: "Weight in grams" },
                { t: "{YYYY}", d: "4-digit Year" },
                { t: "{DDMMYYYY}", d: "MFG / Doc Date (20102026)" },
                { t: "{YYYYDDMM}", d: "Year+Day+Month (20261212)" },
                { t: "{MM} / {DD}", d: "2-digit Month / Day" },
                { t: "{ALNUM4}", d: "4 Random Alphanumeric" },
                { t: "{RAND3}", d: "3 Random Digits (002)" },
                { t: "{SEQ4}", d: "4-digit Sequence (0001)" },
                { t: "{INV_PREFIX}", d: "Invoice Prefix" },
                { t: "{FISCAL}", d: "Fiscal Suffix (/2026-27)" },
              ].map((tok) => (
                <span key={tok.t} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-gray-200">
                  <code className="font-mono font-bold text-[#541B2B]">{tok.t}</code>
                  <span className="text-gray-500">{tok.d}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 6: EMAIL SMTP CONFIG & CUSTOMER NOTIFICATIONS + TEST EMAIL */}
      {/* ============================================================== */}
      {activeTab === "email" && (
        <div className="bg-white rounded-3xl border border-gray-200/80 p-6 md:p-8 space-y-8 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Mail className="w-5 h-5 text-[#541B2B]" />
                <h3 className="text-base font-bold text-gray-900">Email Configuration &amp; Customer Notifications</h3>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Configure outbound SMTP credentials and automated branded emails sent to customers on signup, checkout, confirmation, and delivery.
              </p>
            </div>

            <label className="inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl border border-[#541B2B]/20 bg-[#F5EFE5]/60 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={formState.mail_enabled !== false && formState.mail_enabled !== "0"}
                onChange={(e) => handleChange("mail_enabled", e.target.checked)}
                className="w-4 h-4 rounded text-[#541B2B] focus:ring-[#541B2B]"
              />
              <span className="text-xs font-bold text-[#541B2B]">Enable Customer Emails</span>
            </label>
          </div>

          {/* Quick SMTP Presets */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-gray-500 font-semibold mr-1">Quick Presets:</span>
            <button
              type="button"
              onClick={() => {
                handleChange("mail_mailer", "smtp");
                handleChange("mail_host", "smtp.gmail.com");
                handleChange("mail_port", "587");
                handleChange("mail_encryption", "tls");
                toast.success("Loaded Gmail SMTP preset (enter your Gmail & App Password).");
              }}
              className="px-3 py-1.5 rounded-xl border border-gray-200 bg-stone-50 hover:bg-stone-100 font-semibold text-gray-700"
            >
              Gmail SMTP (587 / TLS)
            </button>
            <button
              type="button"
              onClick={() => {
                handleChange("mail_mailer", "smtp");
                handleChange("mail_port", "465");
                handleChange("mail_encryption", "ssl");
                toast.success("Loaded SSL SMTP port 465 preset.");
              }}
              className="px-3 py-1.5 rounded-xl border border-gray-200 bg-stone-50 hover:bg-stone-100 font-semibold text-gray-700"
            >
              Custom SMTP (465 / SSL)
            </button>
            <button
              type="button"
              onClick={() => {
                handleChange("mail_mailer", "log");
                toast.success("Switched to Local Log Driver (renders HTML emails into laravel.log).");
              }}
              className="px-3 py-1.5 rounded-xl border border-gray-200 bg-stone-50 hover:bg-stone-100 font-semibold text-gray-700"
            >
              Local Log Driver (Dev Test)
            </button>
          </div>

          {/* SMTP Server Fields */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Mail Driver</label>
              <CustomSelect
                value={formState.mail_mailer || "log"}
                onChange={(e) => handleChange("mail_mailer", e.target.value)}
                className="w-full"
              >
                <option value="smtp">SMTP Server (Production)</option>
                <option value="log">Log Driver (Local Testing)</option>
                <option value="sendmail">System Sendmail</option>
              </CustomSelect>
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">SMTP Host</label>
              <input
                type="text"
                value={formState.mail_host || ""}
                onChange={(e) => handleChange("mail_host", e.target.value)}
                placeholder="smtp.gmail.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono focus:outline-none focus:border-[#541B2B]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="font-bold text-gray-700">SMTP Port</label>
                <input
                  type="text"
                  value={formState.mail_port ?? "587"}
                  onChange={(e) => handleChange("mail_port", e.target.value)}
                  placeholder="587"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono focus:outline-none focus:border-[#541B2B]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-gray-700">Encryption</label>
                <CustomSelect
                  value={formState.mail_encryption || "tls"}
                  onChange={(e) => handleChange("mail_encryption", e.target.value)}
                  className="w-full"
                >
                  <option value="tls">TLS (STARTTLS)</option>
                  <option value="ssl">SSL / SMTPS</option>
                  <option value="none">None</option>
                </CustomSelect>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">SMTP Username / Email</label>
              <input
                type="text"
                value={formState.mail_username || ""}
                onChange={(e) => handleChange("mail_username", e.target.value)}
                placeholder="orders@orovafoods.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 font-mono focus:outline-none focus:border-[#541B2B]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">SMTP Password / App Password</label>
              <div className="relative">
                <input
                  type={showSmtpPass ? "text" : "password"}
                  value={formState.mail_password || ""}
                  onChange={(e) => handleChange("mail_password", e.target.value)}
                  placeholder="16-char app password"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-gray-200 font-mono focus:outline-none focus:border-[#541B2B]"
                />
                <button
                  type="button"
                  onClick={() => setShowSmtpPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                >
                  {showSmtpPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-gray-700">Sender &quot;From&quot; Email *</label>
              <input
                type="email"
                value={formState.mail_from_address || ""}
                onChange={(e) => handleChange("mail_from_address", e.target.value)}
                placeholder="care@orovafoods.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#541B2B]"
              />
            </div>

            <div className="md:col-span-3 space-y-1.5">
              <label className="font-bold text-gray-700">Sender Display Name *</label>
              <input
                type="text"
                value={formState.mail_from_name || ""}
                onChange={(e) => handleChange("mail_from_name", e.target.value)}
                placeholder={formState.legal_name || formState.brand_name || formState.mail_from_address || formState.support_email || "OROVA"}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#541B2B]"
              />
            </div>
          </div>

          {/* Customer Email Event Toggles */}
          <div className="pt-6 border-t border-gray-100 space-y-3">
            <div>
              <h4 className="text-sm font-bold text-gray-900">Automated Customer Notification Triggers</h4>
              <p className="text-xs text-gray-500">Choose which customer lifecycle events automatically dispatch a branded OROVA email.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {[
                {
                  key: "notify_customer_welcome",
                  title: "Customer Welcome Email (Registration)",
                  desc: "Sent immediately after signup or Google login with their Customer ID & storefront link.",
                },
                {
                  key: "notify_order_placed",
                  title: "Order Placed Receipt Email",
                  desc: "Sent on checkout with Order ID, item table, shipping address, and UPI/COD summary.",
                },
                {
                  key: "notify_order_confirmed",
                  title: "Order Confirmed Email",
                  desc: "Sent as soon as admin verifies payment & confirms the order for packing.",
                },
                {
                  key: "notify_order_delivered",
                  title: "Order Delivered & Review Invite Email",
                  desc: "Sent upon delivery with direct CTA link to /review/{order_number} to record product ratings.",
                },
              ].map((ev) => (
                <label
                  key={ev.key}
                  className="p-4 rounded-2xl border border-gray-200/90 bg-stone-50/60 flex items-start justify-between gap-3 cursor-pointer hover:border-[#541B2B]/30 transition-colors"
                >
                  <div>
                    <span className="font-bold text-gray-900 block">{ev.title}</span>
                    <span className="text-[11px] text-gray-500 mt-0.5 block">{ev.desc}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={formState[ev.key] !== false && formState[ev.key] !== "0"}
                    onChange={(e) => handleChange(ev.key, e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded text-[#541B2B] focus:ring-[#541B2B] shrink-0"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Send Test Email Box */}
          <div className="p-5 rounded-2xl border border-[#541B2B]/20 bg-[#F5EFE5]/60 space-y-3">
            <div>
              <h4 className="text-sm font-bold text-[#541B2B]">Send Test Email</h4>
              <p className="text-xs text-gray-600 mt-0.5">
                Verify your SMTP server configuration right away using the settings entered above (even before saving).
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="email"
                value={testEmailTo}
                onChange={(e) => setTestEmailTo(e.target.value)}
                placeholder="Enter recipient email (e.g. yourname@gmail.com)"
                className="flex-1 px-4 py-2.5 rounded-xl border border-[#541B2B]/25 bg-white text-xs font-medium text-gray-900 focus:outline-none focus:border-[#541B2B]"
              />
              <button
                type="button"
                disabled={testEmailMutation.isPending}
                onClick={() => {
                  const target = testEmailTo.trim();
                  if (!target) {
                    toast.error("Please enter a recipient email address to send the test email.");
                    return;
                  }
                  setTestEmailStatus(null);
                  testEmailMutation.mutate(target);
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#541B2B] hover:bg-[#3f1320] text-white text-xs font-bold transition-colors disabled:opacity-50 shrink-0"
              >
                {testEmailMutation.isPending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Sending Test...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Test Email</span>
                  </>
                )}
              </button>
            </div>

            {testEmailStatus && (
              <div
                className={`p-3 rounded-xl text-xs flex items-start gap-2 border ${
                  testEmailStatus.ok
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-rose-50 border-rose-200 text-rose-800"
                }`}
              >
                {testEmailStatus.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                )}
                <span>{testEmailStatus.msg}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 7: STOREFRONT OPERATIONS & NOTIFICATIONS                   */}
      {/* ============================================================== */}
      {activeTab === "storefront" && (
        <div className="bg-white rounded-3xl border border-gray-200/80 p-6 md:p-8 space-y-8 shadow-2xs">
          <div>
            <div className="flex items-center gap-2">
              <Store className="w-5 h-5 text-amber-600" />
              <h3 className="text-base font-bold text-gray-900">Storefront Operations, Alerts &amp; Checkout Rules</h3>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Control top announcement banners, maintenance modes, minimum order value thresholds, and payment options.
            </p>
          </div>

          {/* 1. Top Announcement Bar */}
          <div className="p-5 rounded-2xl bg-stone-50 border border-gray-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-bold text-sm text-gray-900 block">Top Storefront Announcement Bar</span>
                <span className="text-xs text-gray-500">
                  Marquee alert displayed at the very top of all storefront pages above the navigation bar.
                </span>
              </div>
              <input
                type="checkbox"
                checked={Boolean(formState.is_announcement_enabled)}
                onChange={(e) => handleChange("is_announcement_enabled", e.target.checked)}
                className="w-5 h-5 rounded text-[#EA580C] focus:ring-[#EA580C]"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="md:col-span-2 space-y-1">
                <label className="font-semibold text-gray-700">Announcement Banner Text</label>
                <input
                  type="text"
                  value={formState.announcement_text || ""}
                  onChange={(e) => handleChange("announcement_text", e.target.value)}
                  placeholder="🎉 Free Express Delivery Across India on Orders Above ₹499"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Background Color Style</label>
                <CustomSelect
                  value={formState.announcement_bg_color || "bg-forest"}
                  onChange={(e) => handleChange("announcement_bg_color", e.target.value)}
                  className="w-full"
                >
                  <option value="bg-forest">Forest Green (Artisanal Classic)</option>
                  <option value="bg-[#EA580C]">OROVA Orange (Vibrant)</option>
                  <option value="bg-amber-900">Amber Earth (Warm Gourmet)</option>
                  <option value="bg-black">Midnight Black (Premium)</option>
                </CustomSelect>
              </div>
            </div>

            {/* Live Ticker Preview */}
            {Boolean(formState.is_announcement_enabled) && formState.announcement_text && (
              <div className="pt-2">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Live Storefront Preview:</span>
                <div className={`p-2.5 rounded-xl text-center text-xs font-semibold text-white truncate shadow-inner ${formState.announcement_bg_color || 'bg-forest'}`}>
                  {formState.announcement_text}
                </div>
              </div>
            )}
          </div>

          {/* 2. Maintenance Mode / Coming Soon */}
          <div className="p-5 rounded-2xl bg-stone-50 border border-gray-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-bold text-sm text-gray-900 block">Facility Maintenance / Vacation Mode</span>
                <span className="text-xs text-gray-500">
                  Temporarily puts the storefront into maintenance mode while admin portal remains fully operational.
                </span>
              </div>
              <input
                type="checkbox"
                checked={Boolean(formState.maintenance_mode)}
                onChange={(e) => handleChange("maintenance_mode", e.target.checked)}
                className="w-5 h-5 rounded text-rose-600 focus:ring-rose-500"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Maintenance Title</label>
                <input
                  type="text"
                  value={formState.maintenance_title || ""}
                  onChange={(e) => handleChange("maintenance_title", e.target.value)}
                  placeholder="Dehydration Facility Maintenance"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-rose-600"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-gray-700">Notice Message to Visitors</label>
                <input
                  type="text"
                  value={formState.maintenance_message || ""}
                  onChange={(e) => handleChange("maintenance_message", e.target.value)}
                  placeholder="Our store is briefly offline for scheduled system upgrades. Please check back shortly!"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-rose-600"
                />
              </div>
            </div>
          </div>

          {/* 3. Checkout Mode: WhatsApp Order Notice (Pause Online Payments / Booking) */}
          <div className="p-5 rounded-2xl bg-[#F5EFE5]/60 border border-[#541B2B]/20 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="font-bold text-sm text-[#541B2B] block">
                  WhatsApp-Only Checkout Mode (Pause Online Payments &amp; Direct Booking)
                </span>
                <span className="text-xs text-gray-600">
                  When enabled, Checkout hides online booking and instructs shoppers to WhatsApp your configured WhatsApp number ({formState.whatsapp_number || formState.support_phone || "set in Brand Details"}) with their cart details.
                </span>
              </div>
              <input
                type="checkbox"
                checked={Boolean(formState.checkout_booking_paused)}
                onChange={(e) => handleChange("checkout_booking_paused", e.target.checked)}
                className="w-5 h-5 rounded accent-[#541B2B] shrink-0"
              />
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-semibold text-gray-700">Notice Shown to Customers on Checkout</label>
              <textarea
                rows={2}
                value={formState.checkout_paused_message || ""}
                onChange={(e) => handleChange("checkout_paused_message", e.target.value)}
                placeholder="Currently we are not accepting payments online or booking directly here. Kindly WhatsApp us to confirm and book your parcel order."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white focus:outline-none focus:border-[#541B2B]"
              />
            </div>
          </div>

          {/* 4. Minimum Order Value & Payment Options */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {/* Minimum Order Value */}
            <div className="p-4 rounded-2xl border border-gray-200 bg-stone-50 space-y-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#EA580C]" />
                <span className="font-bold text-gray-900">Minimum Order Value (MOV)</span>
              </div>
              <p className="text-[11px] text-gray-500">Minimum cart subtotal required to proceed to checkout.</p>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-gray-700">₹</span>
                <input
                  type="number"
                  value={formState.min_order_value ?? 199}
                  onChange={(e) => handleChange("min_order_value", parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono font-bold focus:outline-none focus:border-[#EA580C]"
                />
              </div>
            </div>

            {/* Free Shipping Threshold */}
            <div className="p-4 rounded-2xl border border-gray-200 bg-stone-50 space-y-2">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-emerald-600" />
                <span className="font-bold text-gray-900">Free Shipping Threshold</span>
              </div>
              <p className="text-[11px] text-gray-500">Orders exceeding this amount automatically qualify for free delivery.</p>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-gray-700">₹</span>
                <input
                  type="number"
                  value={formState.free_shipping_threshold ?? 499}
                  onChange={(e) => handleChange("free_shipping_threshold", parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono font-bold focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            {/* COD Toggle & Surcharge */}
            <div className="p-4 rounded-2xl border border-gray-200 bg-stone-50 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-gray-900">Cash on Delivery (COD)</span>
                <input
                  type="checkbox"
                  checked={Boolean(formState.enable_cod)}
                  onChange={(e) => handleChange("enable_cod", e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                />
              </div>
              <p className="text-[11px] text-gray-500">Enable or disable COD payments globally across India.</p>
              <div className="flex items-center gap-2 pt-1">
                <span className="text-[11px] text-gray-600">COD Fee: ₹</span>
                <input
                  type="number"
                  value={formState.cod_fee ?? 49}
                  onChange={(e) => handleChange("cod_fee", parseFloat(e.target.value) || 0)}
                  className="w-24 px-2 py-1.5 rounded-lg border border-gray-200 font-mono font-bold focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
