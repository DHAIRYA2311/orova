import { createFileRoute, Link } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import axios from "@/lib/axios";
import { settingsApi } from "@/api/settings";
import { resolveBrandIdentity } from "@/lib/idFormatters";
import { normalizeMediaUrl } from "@/lib/media";
import QRCode from "qrcode";
import { 
  CheckCircle2, 
  PhoneCall, 
  QrCode, 
  Copy, 
  Check, 
  ArrowRight, 
  Printer, 
  Clock, 
  Package, 
  MapPin, 
  Sparkles,
  ShieldCheck,
  AlertCircle
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/checkout/success")({
  validateSearch: (search: Record<string, unknown>) => ({
    order_number: (search.order_number as string) || "",
  }),
  component: CheckoutSuccessPage,
});

function CheckoutSuccessPage() {
  const search: any = Route.useSearch();
  const orderNumber = search.order_number;
  const [utrInput, setUtrInput] = useState("");
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedOrder, setCopiedOrder] = useState(false);

  // Fetch Order Details
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public-order', orderNumber],
    queryFn: async () => {
      if (!orderNumber) return null;
      const res = await axios.get(`/api/public/orders/${orderNumber}`);
      return res.data;
    },
    enabled: !!orderNumber,
  });

  // Submit UTR Mutation
  const utrMutation = useMutation({
    mutationFn: async (utr: string) => {
      const res = await axios.post(`/api/public/orders/${orderNumber}/utr`, {
        payment_reference_id: utr,
      });
      return res.data;
    },
    onSuccess: () => {
      toast.success("UPI Transaction Reference submitted successfully!");
      refetch();
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to submit UTR reference.");
    },
  });

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: settingsApi.getSettings,
    staleTime: 60000,
  });

  const order = data?.order;
  const brand = resolveBrandIdentity(settingsData);
  const upiId = data?.upi_id || brand.bankUpiId || "";
  const upiUri = data?.upi_uri;
  const staticQrUrl = normalizeMediaUrl(data?.static_qr_url || settingsData?.static_qr_url);
  const [localQrDataUrl, setLocalQrDataUrl] = useState<string>("");

  useEffect(() => {
    if (!upiUri) return;
    QRCode.toDataURL(upiUri, { width: 260, margin: 1 })
      .then((url) => setLocalQrDataUrl(url))
      .catch(() => {});
  }, [upiUri]);

  const upiQrUrl = staticQrUrl || localQrDataUrl || data?.upi_qr_url;

  const handleCopy = (text: string, type: 'upi' | 'order') => {
    navigator.clipboard.writeText(text);
    if (type === 'upi') {
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
      toast.success("UPI ID copied to clipboard");
    } else {
      setCopiedOrder(true);
      setTimeout(() => setCopiedOrder(false), 2000);
      toast.success("Order Number copied");
    }
  };

  const handleSubmitUtr = (e: React.FormEvent) => {
    e.preventDefault();
    if (!utrInput.trim()) {
      toast.error("Please enter a valid 12-digit UPI UTR number");
      return;
    }
    utrMutation.mutate(utrInput.trim());
  };

  return (
    <div className="bg-[#FAF8F5] min-h-screen flex flex-col font-sans">
      <Navbar />

      <main className="flex-1 pt-28 pb-20 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto space-y-8">
          
          {/* 1. Top Confirmation Hero */}
          <div className="bg-white rounded-3xl p-6 sm:p-10 border border-stone-200 shadow-sm text-center space-y-4">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto shadow-sm">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-orange-100 text-[#EA580C] mb-2">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Reserved for Packaging</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-black text-gray-900 tracking-tight">
                Order Placed Successfully!
              </h1>
              <p className="text-sm text-gray-500 mt-2 max-w-lg mx-auto">
                Thank you for choosing OROVA. Your fresh produce order has been registered in our system and is queued for verification.
              </p>
            </div>

            {orderNumber && (
              <div className="inline-flex items-center gap-2 bg-stone-100 px-4 py-2 rounded-xl border border-stone-200">
                <span className="text-xs text-gray-500">Order ID:</span>
                <span className="font-mono font-bold text-gray-900 text-sm">{orderNumber}</span>
                <button
                  onClick={() => handleCopy(orderNumber, 'order')}
                  className="p-1 hover:text-gray-900 text-gray-400 transition-colors"
                  title="Copy Order ID"
                >
                  {copiedOrder ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}
          </div>

          {/* 2. Order Lifecycle Notice (Call & Payment Verification Flow) */}
          <div className="bg-amber-50/80 border border-amber-200 rounded-3xl p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-base">
              <PhoneCall className="w-5 h-5 text-[#EA580C]" />
              <span>Next Steps: Verification &amp; Dispatch Flow</span>
            </div>

            <div className="grid sm:grid-cols-3 gap-4 text-xs">
              <div className="bg-white p-4 rounded-2xl border border-amber-100 shadow-2xs space-y-1">
                <span className="w-6 h-6 rounded-full bg-orange-100 text-[#EA580C] font-bold flex items-center justify-center mb-2">1</span>
                <h4 className="font-bold text-gray-900">Scan QR &amp; Pay</h4>
                <p className="text-gray-500">Scan the UPI QR code below and transfer <strong>₹{order ? Number(order.total_amount).toFixed(2) : '...'}</strong> using any UPI app.</p>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-amber-100 shadow-2xs space-y-1">
                <span className="w-6 h-6 rounded-full bg-orange-100 text-[#EA580C] font-bold flex items-center justify-center mb-2">2</span>
                <h4 className="font-bold text-gray-900">Phone Confirmation Call</h4>
                <p className="text-gray-500">
                  {brand.city ? `Our ${brand.city} dispatch team` : `Our ${brand.brandName} team`} will call you at <strong>{order?.customer_phone || 'your phone'}</strong> to verify order details &amp; payment.
                </p>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-amber-100 shadow-2xs space-y-1">
                <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center mb-2">3</span>
                <h4 className="font-bold text-gray-900">Sealed &amp; Shipped</h4>
                <p className="text-gray-500">Upon verification, your pouches are nitrogen-flushed, heat-sealed, and dispatched via express courier.</p>
              </div>
            </div>
          </div>

          {/* 3. Interactive UPI Payment QR Code Section */}
          <div className="bg-white rounded-3xl p-6 sm:p-10 border border-stone-200 shadow-sm grid md:grid-cols-2 gap-8 items-center">
            
            {/* Left: Dynamic QR Code Box */}
            <div className="flex flex-col items-center text-center p-6 bg-stone-50 rounded-2xl border border-stone-200 space-y-3">
              <span className="text-xs uppercase tracking-wider font-bold text-gray-500">Scan with any UPI App</span>
              
              <div className="p-3 bg-white rounded-2xl shadow-md border border-stone-200">
                {upiQrUrl ? (
                  <img 
                    src={upiQrUrl} 
                    alt="OROVA UPI QR Code" 
                    className="w-52 h-52 sm:w-60 sm:h-60 object-contain mx-auto" 
                  />
                ) : (
                  <div className="w-52 h-52 flex items-center justify-center bg-gray-100 text-gray-400">
                    <QrCode className="w-16 h-16 animate-pulse" />
                  </div>
                )}
              </div>

              <div className="text-xs text-gray-400 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>BHIM • Google Pay • PhonePe • Paytm</span>
              </div>

              {upiUri && (
                <a
                  href={upiUri}
                  className="md:hidden w-full py-2.5 px-4 rounded-xl bg-[#EA580C] text-white text-xs font-bold text-center hover:bg-orange-700 transition-colors shadow-sm"
                >
                  Tap to Pay via UPI App
                </a>
              )}
            </div>

            {/* Right: Payment Instructions & UTR Reference Box */}
            <div className="space-y-6">
              <div>
                <h3 className="text-xl font-bold text-gray-900">Payable Amount</h3>
                <div className="text-3xl font-black text-[#EA580C] mt-1">
                  ₹{order ? Number(order.total_amount).toFixed(2) : '...'}
                </div>
                <p className="text-xs text-gray-400 mt-0.5">Includes GST and free express delivery.</p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-600">Merchant UPI VPA</label>
                <div className="flex items-center justify-between p-3 bg-stone-50 rounded-xl border border-stone-200">
                  <span className="font-mono text-sm font-bold text-gray-900">{upiId}</span>
                  <button
                    onClick={() => handleCopy(upiId, 'upi')}
                    className="inline-flex items-center gap-1 text-xs text-gray-600 hover:text-black font-semibold"
                  >
                    {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              {/* UTR / Transaction Reference Input */}
              <div className="pt-2 border-t border-stone-100">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-900 mb-1">
                  Already Transferred?
                </h4>
                <p className="text-xs text-gray-500 mb-3">
                  Enter your 12-digit UPI Reference / UTR number below so our verification team can confirm instantly.
                </p>

                {order?.payment_reference_id ? (
                  <div className="p-3.5 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between">
                    <div>
                      <span className="font-semibold block">UTR Reference Submitted:</span>
                      <span className="font-mono font-bold text-emerald-900">{order.payment_reference_id}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-200 text-emerald-900 text-[10px] font-bold">
                      Awaiting Call
                    </span>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitUtr} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="e.g. 432109876543"
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-stone-200 bg-white text-xs font-mono focus:outline-none focus:border-black"
                    />
                    <button
                      type="submit"
                      disabled={utrMutation.isPending}
                      className="px-4 py-2.5 rounded-xl bg-black text-white text-xs font-bold hover:bg-stone-800 transition-colors disabled:opacity-50 shrink-0"
                    >
                      {utrMutation.isPending ? "Submitting..." : "Submit UTR"}
                    </button>
                  </form>
                )}
              </div>

            </div>

          </div>

          {/* 4. Order Summary & Items Breakdown */}
          {order && (
            <div className="bg-white rounded-3xl p-6 sm:p-10 border border-stone-200 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-stone-100 pb-4">
                <div className="flex items-center gap-2">
                  <Package className="w-5 h-5 text-gray-400" />
                  <h3 className="font-bold text-lg text-gray-900">Ordered Items</h3>
                </div>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-black"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Receipt</span>
                </button>
              </div>

              {/* Items List */}
              <div className="divide-y divide-stone-100">
                {order.items?.map((item: any) => (
                  <div key={item.id} className="py-3.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-gray-900">{item.product_name}</p>
                      <p className="text-gray-400 text-[11px] mt-0.5">
                        {item.variant_name} • Qty: <strong>{item.quantity}</strong>
                      </p>
                    </div>
                    <div className="font-mono font-bold text-gray-900">
                      ₹{Number(item.total_price).toFixed(2)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Delivery Address & Financials */}
              <div className="grid md:grid-cols-2 gap-6 pt-4 border-t border-stone-100 text-xs">
                <div>
                  <h4 className="font-bold text-gray-900 flex items-center gap-1.5 mb-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#EA580C]" />
                    <span>Shipping Destination</span>
                  </h4>
                  <p className="text-gray-700 font-medium">{order.customer_name}</p>
                  <p className="text-gray-500 mt-0.5">{order.shipping_address}</p>
                  <p className="text-gray-500">{order.shipping_city}, {order.shipping_state} - {order.shipping_pincode}</p>
                  <p className="text-gray-500 mt-1">Phone: <strong>{order.customer_phone}</strong></p>
                </div>

                <div className="space-y-1.5 bg-stone-50 p-4 rounded-2xl border border-stone-200">
                  <div className="flex justify-between text-gray-500">
                    <span>Items Subtotal:</span>
                    <span className="font-mono">₹{Number(order.items_subtotal).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-gray-500">
                    <span>Express Delivery:</span>
                    <span className="font-mono">{Number(order.shipping_charge) === 0 ? 'FREE' : `₹${Number(order.shipping_charge).toFixed(2)}`}</span>
                  </div>
                  <div className="flex justify-between text-gray-500">
                    <span>GST (5% Included):</span>
                    <span className="font-mono">₹{Number(order.tax_amount).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm text-gray-900 pt-2 border-t border-stone-200">
                    <span>Total Amount:</span>
                    <span className="font-mono text-[#EA580C]">₹{Number(order.total_amount).toFixed(2)}</span>
                  </div>
                </div>
              </div>

            </div>
          )}

          {/* 5. Return to Store CTA */}
          <div className="text-center pt-4">
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-full bg-black text-white text-xs font-bold uppercase tracking-widest hover:bg-stone-800 transition-all shadow-md"
            >
              <span>Explore More Artisanal Produce</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

        </div>
      </main>

      <Footer />
    </div>
  );
}
