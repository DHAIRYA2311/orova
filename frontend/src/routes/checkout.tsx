import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { useCart } from "@/hooks/use-cart";
import { useAuth } from "@/contexts/AuthContext";
import { useState, useEffect } from "react";
import { AuthModal } from "@/components/site/AuthModal";
import { useMutation, useQuery } from "@tanstack/react-query";
import { publicApi } from "@/api/public";
import { settingsApi } from "@/api/settings";
import axios from "@/lib/axios";
import { toast } from "sonner";
import { Truck, AlertCircle, CheckCircle2, ChevronRight, Loader2, MapPin, User, Ticket, Tag, X, MessageCircle, QrCode, ShieldAlert } from "lucide-react";
import { WaitlistModal } from "@/components/site/WaitlistModal";
import { CustomSelect } from "@/components/CustomSelect";
import { getFallbackProductImage, normalizeMediaUrl, resolveProductImage } from "@/lib/media";
import { resolveBrandIdentity } from "@/lib/idFormatters";
import { buildSeoHead } from "@/lib/seo";

export const Route = createFileRoute("/checkout")({
  component: CheckoutPage,
  head: () =>
    buildSeoHead({
      title: "Checkout — OROVA",
      description: "Complete your OROVA parcel order.",
      path: "/checkout",
      noindex: true,
    }),
});

function CheckoutPage() {
  const { cartItems, cartTotal, isLoaded, clearCart } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isWaitlistModalOpen, setIsWaitlistModalOpen] = useState(false);

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: settingsApi.getSettings,
  });

  const { data: productsData } = useQuery({
    queryKey: ['public-products'],
    queryFn: publicApi.getProducts,
  });

  const liveProducts: any[] = Array.isArray(productsData)
    ? productsData
    : (productsData as any)?.data || [];

  const brandIdentity = resolveBrandIdentity(settings);
  const whatsappDisplay = brandIdentity.whatsappNumber || brandIdentity.supportPhone || "";
  const whatsappDigits = (() => {
    const digits = whatsappDisplay.replace(/[^0-9]/g, "");
    if (!digits) return "";
    return digits.length === 10 ? `91${digits}` : digits;
  })();

  const isBookingPaused = Boolean(settings?.checkout_booking_paused);
  const bookingPausedMessage =
    settings?.checkout_paused_message?.trim() ||
    "Currently we are not accepting payments online or booking directly here.";
  const isGlobalCodEnabled = Boolean(settings?.enable_cod);
  const staticQrUrl = normalizeMediaUrl(settings?.static_qr_url);
  const hasUpiConfigured = Boolean(brandIdentity.bankUpiId || staticQrUrl);
  const minOrderValue = Number(settings?.min_order_value || 0);
  const isBelowMinOrder = minOrderValue > 0 && cartTotal < minOrderValue;
  const [paymentMethod, setPaymentMethod] = useState<"upi_qr" | "cod">("upi_qr");

  const [formData, setFormData] = useState({
    first_name: "",
    last_name: "",
    email: user?.email || "",
    phone: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
  });

  const [isPlacingOrder, setIsPlacingOrder] = useState(false);

  // Coupon & Promo Code State
  const [couponCodeInput, setCouponCodeInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<any | null>(null);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCodeInput.trim()) {
      toast.error("Please enter a promo code");
      return;
    }
    setIsApplyingCoupon(true);
    try {
      const res = await publicApi.applyCoupon({
        code: couponCodeInput.trim(),
        cart_total: cartTotal,
        shipping_charge: Number(shippingMutation.data?.shipping_charge || 0),
        customer_phone: formData.phone,
        customer_email: formData.email,
      });
      if (res.valid) {
        setAppliedCoupon(res);
        toast.success(res.message);
        setCouponCodeInput("");
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Invalid coupon code");
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    toast.info("Coupon removed");
  };

  const [selectedAddressId, setSelectedAddressId] = useState<string>("");

  const { data: savedAddresses, isLoading: isLoadingAddresses } = useQuery({
    queryKey: ['user', 'addresses'],
    queryFn: async () => {
      const { data } = await axios.get('/api/user/addresses');
      return data;
    },
    enabled: !!user,
  });

  // Pre-fill form if user has a default address
  useEffect(() => {
    if (savedAddresses && savedAddresses.length > 0 && formData.address === '') {
      const defaultAddr = savedAddresses.find((a: any) => a.is_default) || savedAddresses[0];
      setSelectedAddressId(String(defaultAddr.id));
      const nameParts = defaultAddr.full_name.split(' ');
      setFormData(prev => ({
        ...prev,
        first_name: prev.first_name || nameParts[0] || '',
        last_name: prev.last_name || nameParts.slice(1).join(' ') || '',
        phone: prev.phone || defaultAddr.phone_number || '',
        address: defaultAddr.address_line_1 || '',
        city: defaultAddr.area || defaultAddr.district || '',
        state: defaultAddr.state || '',
        pincode: defaultAddr.pincode || '',
      }));
    }
  }, [savedAddresses]);

  const handleSelectAddress = (e: { target: { value: string } }) => {
    const addrId = e.target.value;
    setSelectedAddressId(addrId);
    if (addrId === 'new') {
      setFormData(prev => ({
        ...prev,
        address: "",
        city: "",
        state: "",
        pincode: "",
      }));
      return;
    }
    const addr = savedAddresses?.find((a: any) => a.id.toString() === addrId);
    if (addr) {
      const nameParts = addr.full_name.split(' ');
      setFormData(prev => ({
        ...prev,
        first_name: nameParts[0] || prev.first_name,
        last_name: nameParts.slice(1).join(' ') || prev.last_name,
        phone: addr.phone_number || prev.phone,
        address: addr.address_line_1 || '',
        city: addr.area || addr.district || '',
        state: addr.state || '',
        pincode: addr.pincode || '',
      }));
    }
  };

  useEffect(() => {
    if (isLoaded && cartItems.length === 0) {
      navigate({ to: "/shop" });
    }
  }, [isLoaded, cartItems, navigate]);

  const shippingMutation = useMutation({
    mutationFn: (pincode: string) => publicApi.calculateShipping(pincode, cartTotal),
  });

  useEffect(() => {
    if (formData.pincode.length >= 5) {
      const timer = setTimeout(() => {
        shippingMutation.mutate(formData.pincode);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [formData.pincode, cartTotal]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shippingMutation.data?.available) {
      toast.error("Please enter a valid pincode where delivery is available.");
      return;
    }

    setIsPlacingOrder(true);
    try {
      const orderData = {
        ...formData,
        payment_method: isGlobalCodEnabled ? paymentMethod : 'upi_qr',
        cart_items: cartItems,
        coupon_code: appliedCoupon?.code || undefined,
      };
      const response = await publicApi.checkout(orderData);
      
      if (response.success) {
        clearCart();
        navigate({ to: "/checkout/success", search: { order_number: response.order_number } as any });
      } else {
        toast.error(response.message || "Failed to place order");
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || "An error occurred while placing the order");
    } finally {
      setIsPlacingOrder(false);
    }
  };

  if (!isLoaded || cartItems.length === 0) return null;

  const shippingCharge = Number(shippingMutation.data?.shipping_charge || 0);
  const couponDiscount = Number(appliedCoupon?.discount_amount || 0);
  const isFreeShippingCoupon = appliedCoupon?.discount_type === 'free_shipping';
  const effectiveShipping = isFreeShippingCoupon ? 0 : shippingCharge;
  const finalTotal = Math.max(0, cartTotal + effectiveShipping - (isFreeShippingCoupon ? 0 : couponDiscount));

  const buildWhatsAppOrderHref = () => {
    if (!whatsappDigits) return "#";
    const lines = [
      `Hello ${brandIdentity.brandName || "Team"}, I would like to book a parcel order:`,
      "",
      ...cartItems.map(
        (item, idx) =>
          `${idx + 1}. ${item.name}${item.variant ? ` (${item.variant})` : ""} x ${item.quantity} — ₹${(Number(item.price) * Number(item.quantity)).toFixed(2)}`
      ),
      "",
      `Subtotal: ₹${cartTotal.toFixed(2)}`,
      ...(appliedCoupon ? [`Coupon (${appliedCoupon.code}): -₹${couponDiscount.toFixed(2)}`] : []),
      ...(shippingMutation.data?.available ? [`Shipping (${formData.pincode}): ₹${effectiveShipping.toFixed(2)}`] : []),
      `Estimated Total: ₹${finalTotal.toFixed(2)}`,
      ...(formData.first_name || formData.phone || formData.address
        ? [
            "",
            "Delivery Details:",
            ...(formData.first_name || formData.last_name ? [`Name: ${`${formData.first_name} ${formData.last_name}`.trim()}`] : []),
            ...(formData.phone ? [`Phone: ${formData.phone}`] : []),
            ...(formData.address ? [`Address: ${formData.address}, ${formData.city}, ${formData.state} - ${formData.pincode}`] : formData.pincode ? [`Pincode: ${formData.pincode}`] : []),
          ]
        : []),
    ];
    return `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(lines.join("\n"))}`;
  };

  return (
    <div className="bg-background min-h-screen flex flex-col">
      <Navbar />
      
      {/* Breadcrumbs */}
      <div className="container-x mx-auto pt-24 md:pt-32 pb-4">
        <div className="flex items-center text-xs text-muted-foreground gap-2">
          <Link to="/cart" className="hover:text-foreground transition-colors">Cart</Link>
          <ChevronRight className="h-3 w-3" />
          <span className="text-foreground">Checkout</span>
        </div>
      </div>

      <main className="flex-1 pb-24">
        <div className="container-x mx-auto max-w-6xl">
          <h1 className="font-display text-4xl text-foreground mb-10">Checkout</h1>
          
          {!user && (
            <div className="bg-forest/5 border border-forest/10 p-4 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between mb-8 gap-4">
              <div className="flex items-center gap-3">
                <User className="w-5 h-5 text-forest" />
                <p className="text-sm font-medium text-forest-deep">Already have an account? Login for a faster checkout experience.</p>
              </div>
              <button 
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                className="bg-forest text-white px-5 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider shrink-0 w-full md:w-auto"
              >
                Login
              </button>
            </div>
          )}

          <form onSubmit={handlePlaceOrder} className="grid lg:grid-cols-[1fr_400px] gap-10 items-start">
            
            {/* Left Column: Form */}
            <div className="space-y-8">
              {user && savedAddresses && savedAddresses.length > 0 && (
                <div className="bg-cream p-6 md:p-8 rounded-3xl border border-border">
                  <div className="flex items-center gap-2 mb-4">
                    <MapPin className="w-5 h-5 text-gold" />
                    <h2 className="font-display text-2xl">Saved Addresses</h2>
                  </div>
                  <CustomSelect
                    value={selectedAddressId}
                    isLoading={isLoadingAddresses}
                    onChange={handleSelectAddress}
                    className="w-full py-2.5 text-sm"
                  >
                    <option value="new">Use a new address</option>
                    {savedAddresses.map((addr: any) => (
                      <option key={addr.id} value={addr.id}>
                        {addr.full_name} - {addr.address_line_1}, {addr.area}, {addr.pincode}
                      </option>
                    ))}
                  </CustomSelect>
                </div>
              )}

              <div className="bg-cream p-6 md:p-8 rounded-3xl border border-border">
                <h2 className="font-display text-2xl mb-6">Contact Information</h2>
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">First Name</label>
                    <input type="text" name="first_name" required value={formData.first_name} onChange={handleChange} className="w-full bg-white border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-gold" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Last Name</label>
                    <input type="text" name="last_name" required value={formData.last_name} onChange={handleChange} className="w-full bg-white border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-gold" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Email Address</label>
                    <input type="email" name="email" required value={formData.email} onChange={handleChange} className="w-full bg-white border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-gold" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Phone Number</label>
                    <input type="tel" name="phone" required value={formData.phone} onChange={handleChange} className="w-full bg-white border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-gold" />
                  </div>
                </div>
              </div>

              <div className="bg-cream p-6 md:p-8 rounded-3xl border border-border">
                <h2 className="font-display text-2xl mb-6">Shipping Address</h2>
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2 md:col-span-2">
                    <label className="text-sm font-medium">Address</label>
                    <input type="text" name="address" required value={formData.address} onChange={handleChange} className="w-full bg-white border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-gold" placeholder="House/Flat No., Street Name" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">City</label>
                    <input type="text" name="city" required value={formData.city} onChange={handleChange} className="w-full bg-white border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-gold" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">State</label>
                    <input type="text" name="state" required value={formData.state} onChange={handleChange} className="w-full bg-white border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-gold" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Pincode</label>
                    <input type="text" name="pincode" required value={formData.pincode} onChange={handleChange} className="w-full bg-white border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-gold" />
                  </div>
                </div>
                
                {formData.pincode.length >= 5 && (
                  <div className="mt-4">
                    {shippingMutation.isPending ? (
                      <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Verifying delivery availability...</p>
                    ) : shippingMutation.data ? (
                      !shippingMutation.data.available ? (
                        <div className="text-red-500 text-sm flex flex-col gap-3 bg-red-50/50 p-3 rounded-lg border border-red-100">
                          <div className="flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <p>{shippingMutation.data.message}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsWaitlistModalOpen(true)}
                            className="self-start text-xs font-semibold uppercase tracking-wider text-forest bg-forest/10 px-3 py-1.5 rounded hover:bg-forest hover:text-white transition-colors"
                          >
                            Join Waitlist
                          </button>
                        </div>
                      ) : (
                        <div className="text-forest text-sm flex items-start gap-2 bg-forest/5 p-3 rounded-lg border border-forest/10">
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                          <div className="text-xs">
                            <p className="font-semibold">{shippingMutation.data.message || 'Delivery Available'}</p>
                            <p className="text-muted-foreground mt-0.5">
                              Estimated timeline: <strong>{shippingMutation.data.estimated_delivery_time || '3-5 business days'}</strong>
                              {shippingMutation.data.courier_partner && ` via ${shippingMutation.data.courier_partner}`}
                            </p>
                          </div>
                        </div>
                      )
                    ) : null}
                  </div>
                )}
              </div>
              
              <div className="bg-cream p-6 md:p-8 rounded-3xl border border-border">
                <h2 className="font-display text-2xl mb-4">Payment &amp; Parcel Booking</h2>

                {isBookingPaused ? (
                  <div className="space-y-4">
                    <div className="border-2 border-[#541B2B]/25 bg-[#F5EFE5] rounded-2xl p-5 space-y-3">
                      <div className="flex items-start gap-3">
                        <ShieldAlert className="w-5 h-5 text-[#541B2B] shrink-0 mt-0.5" />
                        <div className="space-y-1.5">
                          <p className="font-semibold text-sm text-[#541B2B]">
                            Online Payments &amp; Direct Booking Currently Paused
                          </p>
                          <p className="text-sm text-foreground/85 leading-relaxed">
                            {bookingPausedMessage}
                          </p>
                          {whatsappDisplay && (
                            <p className="text-sm font-semibold text-foreground pt-1">
                              WhatsApp us on:{" "}
                              <span className="font-mono text-[#541B2B] bg-white px-2.5 py-1 rounded-lg border border-[#541B2B]/20 inline-block">
                                {whatsappDisplay}
                              </span>
                            </p>
                          )}
                        </div>
                      </div>

                      {!isGlobalCodEnabled && (
                        <div className="pt-2 border-t border-[#541B2B]/10 text-xs text-muted-foreground flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                          <span>Note: Cash on Delivery (COD) is not available as all orders are sent via prepaid parcel delivery.</span>
                        </div>
                      )}
                    </div>

                    {whatsappDigits && (
                      <a
                        href={buildWhatsAppOrderHref()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 px-5 text-xs font-bold uppercase tracking-wider shadow-xs transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Send Order on WhatsApp ({whatsappDisplay})</span>
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* UPI QR Prepaid Parcel Option */}
                    <label
                      onClick={() => setPaymentMethod("upi_qr")}
                      className={`border rounded-xl p-4 flex items-start gap-3 cursor-pointer transition-colors ${
                        paymentMethod === "upi_qr"
                          ? "border-gold bg-gold/5"
                          : "border-border bg-white/60 hover:border-foreground/30"
                      }`}
                    >
                      <input
                        type="radio"
                        name="payment_method_choice"
                        checked={paymentMethod === "upi_qr"}
                        onChange={() => setPaymentMethod("upi_qr")}
                        className="mt-1 accent-[#541B2B]"
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium flex items-center gap-2">
                            <QrCode className="w-4 h-4 text-[#541B2B]" />
                            Pay via UPI QR (Prepaid Parcel)
                          </span>
                          <span className="text-[10px] uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                            {hasUpiConfigured ? "0% Fee" : "QR"}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          Scan QR on the next step via GPay, PhonePe, Paytm, or BHIM and submit your 12-digit UTR reference.
                        </p>
                      </div>
                    </label>

                    {/* Cash on Delivery */}
                    {!isGlobalCodEnabled ? (
                      <div className="border border-amber-200 bg-amber-50 rounded-xl p-4 flex items-center gap-3">
                        <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                        <span className="text-xs text-amber-800 font-medium">
                          Cash on Delivery (COD) is not accepted for parcel deliveries. Prepaid UPI QR orders only.
                        </span>
                      </div>
                    ) : (!shippingMutation.data || shippingMutation.data.is_cod_available) ? (
                      <label
                        onClick={() => setPaymentMethod("cod")}
                        className={`border rounded-xl p-4 flex items-center gap-3 cursor-pointer transition-colors ${
                          paymentMethod === "cod"
                            ? "border-gold bg-gold/5"
                            : "border-border bg-white/60 hover:border-foreground/30"
                        }`}
                      >
                        <input
                          type="radio"
                          name="payment_method_choice"
                          checked={paymentMethod === "cod"}
                          onChange={() => setPaymentMethod("cod")}
                          className="accent-[#541B2B]"
                        />
                        <div>
                          <span className="font-medium">Cash on Delivery (COD)</span>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Pay with cash upon delivery.{Number(settings?.cod_fee || 0) > 0 ? ` (₹${settings?.cod_fee} handling fee)` : ''}
                          </p>
                        </div>
                      </label>
                    ) : (
                      <div className="border border-red-100 bg-red-50 rounded-xl p-4 flex items-center gap-3">
                        <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
                        <span className="text-sm text-red-700 font-medium">Cash on Delivery is not available for this location.</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Order Summary */}
            <div className="bg-cream p-6 md:p-8 rounded-3xl border border-border lg:sticky lg:top-24">
              <h2 className="font-display text-2xl mb-6">Order Summary</h2>
              
              <div className="space-y-4 mb-6">
                {cartItems.map((item) => {
                  const itemImage = resolveProductImage(item, liveProducts);
                  return (
                  <div key={item.id} className="flex gap-4 items-center">
                    <div className="h-16 w-16 bg-white rounded-lg overflow-hidden shrink-0 border border-border relative">
                      <img
                        src={itemImage}
                        alt={item.name}
                        onError={(e) => {
                          e.currentTarget.src = getFallbackProductImage(item.name);
                        }}
                        className="object-cover h-full w-full"
                      />
                      <span className="absolute -top-1 -right-1 bg-forest text-white w-5 h-5 flex items-center justify-center rounded-full text-[10px] font-bold">
                        {item.quantity}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.variant}</p>
                    </div>
                    <div className="font-medium text-sm text-right">
                      ₹{(item.price * item.quantity).toFixed(2)}
                    </div>
                  </div>
                  );
                })}
              </div>

              {/* Coupon / Promo Code Box */}
              <div className="mb-6 pt-6 border-t border-border">
                {appliedCoupon ? (
                  <div className="flex items-center justify-between p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center shrink-0">
                        <Tag className="w-4 h-4 text-emerald-700" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-emerald-900 tracking-wider">
                            {appliedCoupon.code}
                          </span>
                          <span className="text-[10px] bg-emerald-200/70 text-emerald-800 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">
                            Applied
                          </span>
                        </div>
                        <p className="text-[11px] text-emerald-700 font-medium">
                          {isFreeShippingCoupon
                            ? 'Free Delivery Applied'
                            : `Discount: -₹${couponDiscount.toFixed(2)} savings`}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className="p-1.5 text-emerald-700 hover:text-red-500 hover:bg-emerald-100/50 rounded-lg transition-colors"
                      title="Remove coupon"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                      <Ticket className="w-3.5 h-3.5 text-forest" />
                      <span>Have a Promo Code?</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={couponCodeInput}
                        onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                        placeholder="e.g. WELCOME10"
                        className="flex-1 px-3.5 py-2.5 text-xs font-mono font-bold uppercase rounded-xl border border-border bg-white focus:outline-none focus:border-foreground"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        disabled={isApplyingCoupon || !couponCodeInput.trim()}
                        className="px-4 py-2.5 bg-foreground text-primary-foreground text-xs font-semibold rounded-xl hover:opacity-90 disabled:opacity-50 transition-all flex items-center gap-1.5"
                      >
                        {isApplyingCoupon ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          "Apply"
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-3 mb-6 pt-4 border-t border-border">
                <div className="flex justify-between text-muted-foreground text-sm">
                  <span>Subtotal</span>
                  <span>₹{cartTotal.toFixed(2)}</span>
                </div>
                {appliedCoupon && !isFreeShippingCoupon && couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 text-sm font-semibold">
                    <span className="flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5" />
                      Coupon ({appliedCoupon.code})
                    </span>
                    <span>-₹{couponDiscount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-muted-foreground text-sm">
                  <span>Shipping</span>
                  <span>
                    {isFreeShippingCoupon ? (
                      <span className="text-emerald-600 font-medium flex items-center gap-1.5">
                        Free <span className="line-through text-xs text-muted-foreground">₹{shippingCharge.toFixed(2)}</span>
                      </span>
                    ) : !shippingMutation.data ? (
                      "Calculated from pincode"
                    ) : !shippingMutation.data.available ? (
                      <span className="text-red-500">Unavailable</span>
                    ) : effectiveShipping === 0 ? (
                      <span className="text-forest font-medium">Free</span>
                    ) : (
                      `₹${effectiveShipping.toFixed(2)}`
                    )}
                  </span>
                </div>
              </div>
              
              <div className="border-t border-border pt-4 mb-8 flex justify-between font-medium text-xl">
                <span>Total</span>
                <span>₹{finalTotal.toFixed(2)}</span>
              </div>
              
              {isBelowMinOrder && (
                <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                  <div>
                    <span className="font-bold block">Minimum Order Value: ₹{minOrderValue.toFixed(2)}</span>
                    <span>Your cart total is below the minimum required amount. Please add more items to checkout.</span>
                  </div>
                </div>
              )}

              {isBookingPaused ? (
                <div className="space-y-3">
                  {whatsappDigits ? (
                    <a
                      href={buildWhatsAppOrderHref()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700 py-4 px-5 text-xs font-bold uppercase tracking-widest text-white flex items-center justify-center gap-2.5 transition-colors shadow-xs"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>WhatsApp Us ({whatsappDisplay})</span>
                    </a>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 text-center font-medium">
                      Online booking is currently paused. Please contact our store support.
                    </div>
                  )}
                  <p className="text-[11px] text-center text-muted-foreground">
                    Online payments &amp; direct booking are paused. Click above to send your cart items directly on WhatsApp.
                  </p>
                </div>
              ) : (
                <button 
                  type="submit"
                  disabled={isPlacingOrder || isBelowMinOrder || !shippingMutation.data?.available || (paymentMethod === "cod" && (!isGlobalCodEnabled || !shippingMutation.data?.is_cod_available))}
                  className="w-full rounded-full bg-foreground py-4 text-xs font-medium uppercase tracking-widest text-primary-foreground btn-lift flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isPlacingOrder ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Processing...</>
                  ) : (
                    'Place Order'
                  )}
                </button>
              )}
            </div>
            
          </form>
        </div>
      </main>
      <Footer />
      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
      <WaitlistModal 
        isOpen={isWaitlistModalOpen} 
        onClose={() => setIsWaitlistModalOpen(false)} 
        pincode={formData.pincode} 
      />
    </div>
  );
}
