import { createFileRoute, Link } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { useCart } from "@/hooks/use-cart";
import { Minus, Plus, Trash2, ArrowRight, Truck, AlertCircle, CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { publicApi } from "@/api/public";
import { settingsApi } from "@/api/settings";
import { useAuth } from "@/contexts/AuthContext";
import { AuthModal } from "@/components/site/AuthModal";
import { useNavigate } from "@tanstack/react-router";
import { WaitlistModal } from "@/components/site/WaitlistModal";
import { getFallbackProductImage, resolveProductImage } from "@/lib/media";
import { buildSeoHead } from "@/lib/seo";

export const Route = createFileRoute("/cart")({
  component: CartPage,
  head: () =>
    buildSeoHead({
      title: "Shopping Cart — OROVA",
      description: "Review your OROVA shopping cart.",
      path: "/cart",
      noindex: true,
    }),
});

function CartPage() {
  const { cartItems, updateQuantity, removeFromCart, cartTotal, isLoaded } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [pincode, setPincode] = useState("");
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

  const minOrderValue = Number(settings?.min_order_value || 0);
  const isBelowMinOrder = minOrderValue > 0 && cartTotal < minOrderValue;
  const diffToMinOrder = minOrderValue - cartTotal;

  const shippingMutation = useMutation({
    mutationFn: () => publicApi.calculateShipping(pincode, cartTotal),
  });

  const handleCheckShipping = () => {
    if (pincode.length >= 5) {
      shippingMutation.mutate();
    }
  };

  const handleCheckoutClick = () => {
    if (!user) {
      setIsAuthModalOpen(true);
    } else {
      navigate({ to: "/checkout" });
    }
  };

  if (!isLoaded) return null;

  const finalTotal = cartTotal + Number(shippingMutation.data?.shipping_charge || 0);

  return (
    <div className="bg-background min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 pt-32 md:pt-40 pb-24 px-6">
        <div className="container-x mx-auto max-w-5xl">
          <h1 className="font-display text-4xl text-foreground mb-10 text-center md:text-left">Shopping Cart</h1>
          
          {cartItems.length === 0 ? (
            <div className="text-center py-20 bg-cream rounded-3xl border border-border">
              <p className="text-muted-foreground mb-6">Your cart is currently empty.</p>
              <Link 
                to="/shop" 
                className="inline-flex items-center justify-center rounded-full bg-foreground px-8 py-3 text-sm font-medium tracking-wide text-primary-foreground btn-lift"
              >
                Continue Shopping
              </Link>
            </div>
          ) : (
            <div className="grid md:grid-cols-[1fr_380px] gap-10 items-start">
              <div className="space-y-6">
                {cartItems.map((item) => {
                  const itemImage = resolveProductImage(item, liveProducts);
                  const productSlug = item.slug || (liveProducts.find((p: any) => String(p.id) === String(item.product_id ?? String(item.id).split("-")[0]))?.slug);
                  return (
                  <div key={item.id} className="flex gap-4 p-4 md:p-6 bg-cream rounded-2xl border border-border items-center">
                    <div className="h-24 w-24 bg-white rounded-xl overflow-hidden shrink-0 border border-border-soft flex items-center justify-center">
                      <img
                        src={itemImage}
                        alt={item.name}
                        onError={(e) => {
                          e.currentTarget.src = getFallbackProductImage(item.name);
                        }}
                        className="object-cover h-full w-full"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <Link
                        to={productSlug ? "/products/$id" : "/shop"}
                        params={productSlug ? { id: String(productSlug) } : undefined as any}
                        className="font-medium text-foreground hover:text-gold transition-colors block truncate"
                      >
                        {item.name}
                      </Link>
                      {item.variant && (
                        <div className="text-xs text-muted-foreground mt-0.5">{item.variant}</div>
                      )}
                      <div className="text-sm text-muted-foreground mt-1">₹{Number(item.price).toFixed(2)}</div>
                      
                      <div className="flex items-center gap-4 mt-4">
                        <div className="flex items-center border border-border rounded-full bg-background">
                          <button 
                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                            className="w-8 h-8 flex items-center justify-center text-foreground hover:text-gold transition-colors"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                          <button 
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            className="w-8 h-8 flex items-center justify-center text-foreground hover:text-gold transition-colors"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <button 
                          onClick={() => removeFromCart(item.id)}
                          className="text-muted-foreground hover:text-red-500 transition-colors p-2"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="font-semibold text-foreground text-right hidden sm:block">
                      ₹{(item.price * item.quantity).toFixed(2)}
                    </div>
                  </div>
                  );
                })}
              </div>

              <div className="bg-cream p-8 rounded-3xl border border-border sticky top-24">
                <h2 className="font-display text-2xl mb-6">Order Summary</h2>
                
                <div className="mb-6 bg-white/50 p-4 rounded-2xl border border-border">
                  <label htmlFor="pincode" className="block text-sm font-medium mb-2 flex items-center gap-2">
                    <Truck className="w-4 h-4 text-forest" />
                    Delivery Availability
                  </label>
                  <div className="flex gap-2">
                    <input 
                      id="pincode"
                      type="text" 
                      placeholder="Enter Pincode" 
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      className="flex-1 bg-white border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-gold"
                    />
                    <button 
                      onClick={handleCheckShipping}
                      disabled={shippingMutation.isPending || pincode.length < 5}
                      className="bg-forest text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-forest/90 disabled:opacity-50 transition-colors"
                    >
                      {shippingMutation.isPending ? 'Checking...' : 'Check'}
                    </button>
                  </div>
                  
                  {shippingMutation.data && (
                    <div className="mt-4 text-sm">
                      {!shippingMutation.data.available ? (
                        <div className="text-red-500 flex flex-col gap-3 bg-red-50/50 p-3 rounded-lg border border-red-100">
                          <div className="flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <p>{shippingMutation.data.message}</p>
                          </div>
                          <button
                            onClick={() => setIsWaitlistModalOpen(true)}
                            className="self-start text-xs font-semibold uppercase tracking-wider text-forest bg-forest/10 px-3 py-1.5 rounded hover:bg-forest hover:text-white transition-colors"
                          >
                            Join Waitlist
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="text-forest flex items-start gap-2 bg-forest/5 p-3 rounded-lg border border-forest/10">
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                            <div>
                              <p className="font-medium">Delivery Available</p>
                              <p className="text-muted-foreground mt-0.5">
                                ETA: {shippingMutation.data.estimated_delivery_time || '2-5 business days'}
                              </p>
                              {shippingMutation.data.is_cod_available && (
                                <p className="text-muted-foreground mt-0.5">Cash on Delivery available</p>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {shippingMutation.isError && (
                    <div className="mt-4 text-sm text-red-500 flex items-start gap-2 bg-red-50/50 p-3 rounded-lg border border-red-100">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <p>Error checking delivery. Please try again.</p>
                    </div>
                  )}
                </div>

                <div className="space-y-4 mb-6">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span>₹{cartTotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Shipping</span>
                    <span>
                      {!shippingMutation.data ? (
                        "Calculated at checkout"
                      ) : !shippingMutation.data.available ? (
                        <span className="text-red-500">Unavailable</span>
                      ) : shippingMutation.data.is_free_shipping || shippingMutation.data.shipping_charge === 0 ? (
                        <span className="text-forest font-medium">Free</span>
                      ) : (
                        `₹${Number(shippingMutation.data.shipping_charge).toFixed(2)}`
                      )}
                    </span>
                  </div>
                </div>
                <div className="border-t border-border pt-4 mb-8 flex justify-between font-medium text-lg">
                  <span>Total</span>
                  <span>₹{finalTotal.toFixed(2)}</span>
                </div>
                
                {isBelowMinOrder && (
                  <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                    <div>
                      <span className="font-bold block">Minimum Order Value: ₹{minOrderValue.toFixed(2)}</span>
                      <span>Add ₹{diffToMinOrder.toFixed(2)} more to proceed to checkout!</span>
                    </div>
                  </div>
                )}

                <button 
                  onClick={handleCheckoutClick}
                  disabled={isBelowMinOrder}
                  className={`w-full rounded-full py-4 text-xs font-medium uppercase tracking-widest flex items-center justify-center gap-3 transition-all ${
                    isBelowMinOrder 
                      ? 'bg-gray-200 text-gray-400 cursor-not-allowed' 
                      : 'bg-foreground text-primary-foreground btn-lift'
                  }`}
                >
                  Proceed to Checkout
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
      <AuthModal 
        isOpen={isAuthModalOpen} 
        onClose={() => setIsAuthModalOpen(false)} 
        onSuccess={() => navigate({ to: "/checkout" })} 
      />
      <WaitlistModal 
        isOpen={isWaitlistModalOpen} 
        onClose={() => setIsWaitlistModalOpen(false)} 
        pincode={pincode} 
      />
    </div>
  );
}
