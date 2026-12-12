import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { publicApi } from "@/api/public";
import { useState, useEffect, useRef } from "react";
import powdersImg from "@/assets/collection-powders.jpg";
import flakesImg from "@/assets/collection-flakes.jpg";
import herbsImg from "@/assets/collection-herbs.jpg";
import { Reveal, Stagger } from "@/components/site/Reveal";
import { 
  Minus, Plus, ShoppingCart, Heart, Share2, 
  ChevronRight, Star, Truck, ShieldCheck, Leaf, 
  MapPin, Check, ThumbsUp, MessageSquare, X, 
  Camera, CornerDownRight, Sparkles, Send, Filter,
  Copy, ExternalLink
} from "lucide-react";
import { useCart } from "@/hooks/use-cart";
import { useWishlist } from "@/hooks/use-wishlist";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { WaitlistModal } from "@/components/site/WaitlistModal";
import { CustomSelect } from "@/components/CustomSelect";
import { normalizeMediaUrl, resolveProductImage, getFallbackProductImage } from "@/lib/media";
import { JsonLd } from "@/components/site/JsonLd";
import { buildSeoHead, getCanonicalUrl } from "@/lib/seo";

export const Route = createFileRoute("/products/$id")({
  loader: async ({ params }) => {
    try {
      return await publicApi.getProductBySlug(params.id);
    } catch {
      return null;
    }
  },
  head: ({ loaderData, params }) => {
    const prod: any = loaderData;
    const title = prod?.name ? `${prod.name} — OROVA` : "Product — OROVA";
    const description =
      prod?.short_description ||
      prod?.description?.slice(0, 155) ||
      "100% natural dehydrated vegetables, herbs, and pantry essentials from OROVA.";
    const img = normalizeMediaUrl(prod?.primary_image) || normalizeMediaUrl(prod?.image) || "/logo.png";
    return buildSeoHead({
      title,
      description,
      path: `/products/${prod?.slug || params.id}`,
      image: img,
      type: "product",
    });
  },
  component: ProductPage,
});

function ProductPage() {
  const { id: slug } = Route.useParams();
  
  const { data: product, isLoading, isError } = useQuery({
    queryKey: ['product', slug],
    queryFn: () => publicApi.getProductBySlug(slug),
  });

  const { addToCart } = useCart();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const navigate = useNavigate();

  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const shareMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(e.target as Node)) {
        setShareMenuOpen(false);
      }
    };
    if (shareMenuOpen) {
      document.addEventListener("mousedown", onDocClick);
    }
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [shareMenuOpen]);
  
  const [quantity, setQuantity] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState<any>(null);
  const [activeImage, setActiveImage] = useState<string | null>(null);

  // Reset gallery, selected variant, and quantity cleanly when navigating between products
  useEffect(() => {
    setActiveImage(null);
    setSelectedVariant(null);
    setQuantity(1);
    setShareMenuOpen(false);
  }, [slug]);

  useEffect(() => {
    if (product && (product as any).variants?.length && !selectedVariant) {
      setSelectedVariant((product as any).variants[0]);
    }
  }, [product, selectedVariant]);

  const { data: allProductsData } = useQuery({
    queryKey: ['public-products'],
    queryFn: publicApi.getProducts,
  });
  
  const [pincode, setPincode] = useState("");
  const [shippingResult, setShippingResult] = useState<any>(null);
  const [isCalculatingShipping, setIsCalculatingShipping] = useState(false);
  
  // Accordion state
  const [openSection, setOpenSection] = useState<string | null>("description");
  const [isWaitlistModalOpen, setIsWaitlistModalOpen] = useState(false);

  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Reviews State
  const [reviewSort, setReviewSort] = useState<'latest' | 'highest' | 'lowest' | 'photos'>('latest');
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [helpfulVoted, setHelpfulVoted] = useState<Record<number, boolean>>({});
  const [previewReviewPhoto, setPreviewReviewPhoto] = useState<string | null>(null);

  // Review Form
  const [reviewForm, setReviewForm] = useState({
    rating: 5,
    customer_name: user?.name || '',
    customer_email: user?.email || '',
    headline: '',
    comment: '',
    photo_url: '',
  });

  // Query: Reviews
  const { data: reviewsResponse, refetch: refetchReviews } = useQuery({
    queryKey: ['product-reviews', product?.id, reviewSort],
    queryFn: () => publicApi.getReviews(product?.id || slug, { sort: reviewSort }),
    enabled: !!product,
  });

  const reviewSummary = reviewsResponse?.summary || {
    total_reviews: 0,
    average_rating: 5.0,
    distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
  };
  const reviewsList = reviewsResponse?.data || [];

  // Submit Review Mutation
  const submitReviewMutation = useMutation({
    mutationFn: (payload: any) => publicApi.submitReview(product?.id || slug, payload),
    onSuccess: (data: any) => {
      toast.success(data.message || 'Review submitted successfully!');
      setIsReviewModalOpen(false);
      setReviewForm({
        rating: 5,
        customer_name: user?.name || '',
        customer_email: user?.email || '',
        headline: '',
        comment: '',
        photo_url: '',
      });
      refetchReviews();
      queryClient.invalidateQueries({ queryKey: ['product-reviews'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to submit review');
    },
  });

  // Helpful Upvote Mutation
  const helpfulMutation = useMutation({
    mutationFn: (id: number) => publicApi.voteHelpful(id),
    onSuccess: (_, reviewId) => {
      setHelpfulVoted(prev => ({ ...prev, [reviewId]: true }));
      toast.success('Marked as helpful');
      refetchReviews();
    },
  });

  if (isLoading) {
    return (
      <div className="bg-background min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center pt-32">
          <div className="w-10 h-10 border-4 border-gold border-t-transparent rounded-full animate-spin"></div>
        </main>
        <Footer />
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="bg-background min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 flex flex-col items-center justify-center pt-32 pb-20">
          <h1 className="font-display text-4xl mb-4">Product Not Found</h1>
          <Link to="/shop" className="text-gold hover:underline">Return to Shop</Link>
        </main>
        <Footer />
      </div>
    );
  }

  // Fallbacks for images
  const p: any = product;
  const getDefaultFallbackImage = (prod: any) => {
    const cat = `${prod.category?.name || ''} ${prod.category || ''} ${prod.name || ''}`.toLowerCase();
    if (cat.includes('herb') || cat.includes('methi')) return herbsImg;
    if (cat.includes('powder')) return powdersImg;
    return flakesImg;
  };
  const defaultArtisanalImage = getDefaultFallbackImage(p);

  const rawGallery = p.gallery_images;
  const galleryArray = Array.isArray(rawGallery) 
    ? rawGallery 
    : (rawGallery && typeof rawGallery === 'object') ? Object.values(rawGallery) : [];

  const allImages = [
    normalizeMediaUrl(p.primary_image),
    normalizeMediaUrl(p.thumbnail_image),
    ...galleryArray.map((g: any) => normalizeMediaUrl(typeof g === "string" ? g : g?.url)),
    normalizeMediaUrl(p.image),
    normalizeMediaUrl(p.img),
    defaultArtisanalImage
  ].filter((val, idx, arr): val is string => Boolean(val) && arr.indexOf(val) === idx);

  const mainImage = activeImage || allImages[0] || defaultArtisanalImage;

  const currentVariant = selectedVariant || p.variants?.[0] || null;
  const price = currentVariant?.selling_price || currentVariant?.price || p.base_price || p.selling_price || p.price || 0;
  const mrp = currentVariant?.mrp || currentVariant?.compare_at_price || p.mrp;
  const discount = mrp && Number(mrp) > Number(price) ? Math.round(((Number(mrp) - Number(price)) / Number(mrp)) * 100) : 0;
  const wishlisted = isWishlisted(p.id);

  const handleAddToCart = (silent = false) => {
    const chosenVariant = selectedVariant || p.variants?.[0] || null;
    addToCart({
      id: chosenVariant?.id ? `${p.id}-${chosenVariant.id}` : String(p.id),
      product_id: p.id,
      slug: p.slug || slug,
      name: p.name,
      price: Number(price),
      image: mainImage,
      variant: chosenVariant?.name || chosenVariant?.attribute_value || 'Standard Pack'
    }, quantity);
    if (!silent) {
      toast.success(`${quantity}x ${p.name} added to cart!`);
    }
  };

  const handleBuyNow = () => {
    handleAddToCart(true);
    navigate({ to: "/checkout" });
  };

  const handleToggleWishlist = () => {
    const chosenVariant = selectedVariant || p.variants?.[0] || null;
    const added = toggleWishlist({
      product_id: p.id,
      slug: p.slug || slug,
      name: p.name,
      short_description: p.short_description,
      price: Number(price),
      mrp: mrp ? Number(mrp) : undefined,
      image: mainImage,
      variant: chosenVariant?.name || chosenVariant?.attribute_value || 'Standard Pack',
      variant_id: chosenVariant?.id,
    });
    if (added) {
      toast.success(`${p.name} added to your wishlist!`);
    } else {
      toast.info(`${p.name} removed from wishlist.`);
    }
  };

  const getProductShareUrl = () => {
    if (typeof window !== "undefined") {
      return window.location.href;
    }
    return `/products/${p.slug || slug}`;
  };

  const handleCopyLink = async () => {
    const url = getProductShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      toast.success("Product link copied to clipboard!");
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      const el = document.createElement("textarea");
      el.value = url;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setLinkCopied(true);
      toast.success("Product link copied!");
      setTimeout(() => setLinkCopied(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    const url = getProductShareUrl();
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `${p.name} — OROVA`,
          text: p.short_description || `Check out ${p.name} on OROVA`,
          url,
        });
        setShareMenuOpen(false);
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") return;
      }
    }
    await handleCopyLink();
    setShareMenuOpen(false);
  };

  const checkShipping = async () => {
    if (!pincode || pincode.length < 5) {
      toast.error("Please enter a valid pincode");
      return;
    }
    setIsCalculatingShipping(true);
    try {
      const res = await publicApi.calculateShipping(pincode, Number(price) * quantity);
      setShippingResult(res);
    } catch (e) {
      toast.error("Failed to calculate delivery time");
    } finally {
      setIsCalculatingShipping(false);
    }
  };
  
  // Parse JSON data if needed (some backends return stringified json depending on cast)
  const parseJson = (val: any) => {
    if (typeof val === 'string') {
      try { return JSON.parse(val); } catch(e) { return null; }
    }
    return val;
  };
  
  const nutrition = parseJson(p.nutrition_facts);
  const details = parseJson(p.details);
  const usage = parseJson(p.usage);

  const toggleSection = (section: string) => {
    setOpenSection(openSection === section ? null : section);
  };

  const productJsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.name,
      description: p.short_description || p.description || `Pure dehydrated ${p.name}`,
      image: allImages.filter((u) => !u.startsWith("data:")),
      sku: currentVariant?.sku || p.product_code || String(p.id),
      brand: {
        "@type": "Brand",
        name: "OROVA",
      },
      url: getCanonicalUrl(`/products/${p.slug || slug}`),
      offers: {
        "@type": "Offer",
        url: getCanonicalUrl(`/products/${p.slug || slug}`),
        priceCurrency: "INR",
        price: Number(price || 0).toFixed(2),
        availability:
          currentVariant && Number(currentVariant.stock_quantity ?? 1) <= 0
            ? "https://schema.org/OutOfStock"
            : "https://schema.org/InStock",
      },
      ...(reviewSummary.total_reviews > 0
        ? {
            aggregateRating: {
              "@type": "AggregateRating",
              ratingValue: Number(reviewSummary.average_rating || 5).toFixed(1),
              reviewCount: Number(reviewSummary.total_reviews),
            },
          }
        : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: getCanonicalUrl("/") },
        { "@type": "ListItem", position: 2, name: "Shop", item: getCanonicalUrl("/shop") },
        { "@type": "ListItem", position: 3, name: p.name, item: getCanonicalUrl(`/products/${p.slug || slug}`) },
      ],
    },
  ];

  return (
    <div className="bg-background min-h-screen flex flex-col">
      <JsonLd data={productJsonLd} />
      <Navbar />
      
      {/* Breadcrumbs */}
      <div className="container-x mx-auto pt-24 md:pt-32 pb-4">
        <div className="flex items-center text-xs text-muted-foreground gap-2">
          <Link to="/" className="hover:text-foreground transition-colors">Home</Link>
          <ChevronRight className="h-3 w-3" />
          <Link to="/shop" className="hover:text-foreground transition-colors">Shop</Link>
          <ChevronRight className="h-3 w-3" />
          <span className="text-foreground">{p.name}</span>
        </div>
      </div>

      <main className="flex-1 pb-20">
        <div className="container-x mx-auto">
          <div className="flex flex-col lg:flex-row gap-12 lg:gap-20">
            
            {/* Left: Image Gallery */}
            <div className="w-full lg:w-1/2 flex flex-col-reverse md:flex-row gap-4 lg:sticky lg:top-32 h-fit">
              <div className="flex md:flex-col gap-4 overflow-x-auto md:overflow-visible no-scrollbar pb-2 md:pb-0">
                {allImages.slice(0, 5).map((img, i) => (
                  <button 
                    key={i} 
                    onClick={() => setActiveImage(img)}
                    className={`shrink-0 w-20 h-24 relative overflow-hidden rounded-md border-2 transition-all ${mainImage === img ? 'border-gold' : 'border-transparent hover:border-gold/50'}`}
                  >
                    <img src={img} className="w-full h-full object-cover" alt={`${p.name} view ${i+1}`} />
                  </button>
                ))}
              </div>
              <div className="w-full aspect-[4/5] bg-cream rounded-xl overflow-hidden relative group cursor-zoom-in">
                <img src={mainImage} alt={p.name} fetchPriority="high" decoding="async" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                {discount > 0 && (
                  <div className="absolute top-4 left-4 bg-red-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                    {discount}% OFF
                  </div>
                )}
              </div>
            </div>

            {/* Right: Product Details */}
            <div className="w-full lg:w-1/2 flex flex-col">
              <Reveal>
                <div className="flex items-center gap-2 mb-2">
                  <div className="flex text-amber-500">
                    {[1,2,3,4,5].map(s => (
                      <Star 
                        key={s} 
                        className={`w-4 h-4 ${s <= Math.round(reviewSummary.average_rating) ? 'fill-amber-400 text-amber-400' : 'text-gray-300'}`} 
                      />
                    ))}
                  </div>
                  <span className="text-xs font-bold text-foreground font-mono">{reviewSummary.average_rating}</span>
                  <a href="#reviews-section" className="text-sm text-muted-foreground hover:text-foreground underline cursor-pointer">
                    ({reviewSummary.total_reviews} {reviewSummary.total_reviews === 1 ? 'Review' : 'Reviews'})
                  </a>
                </div>
                
                <h1 className="font-display text-4xl md:text-5xl text-foreground mt-2">{p.name}</h1>
                {p.short_description && (
                  <p className="text-lg text-muted-foreground mt-3 leading-relaxed">{p.short_description}</p>
                )}
                
                <div className="mt-6 flex items-end gap-4">
                  <p className="text-3xl font-display text-foreground">₹{Number(price).toFixed(2)}</p>
                  {mrp && <p className="text-xl text-muted-foreground line-through mb-1">₹{Number(mrp).toFixed(2)}</p>}
                </div>
                
                {/* Highlights */}
                <div className="flex flex-wrap gap-3 mt-6">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-800 rounded-full text-xs font-medium"><Leaf className="w-3.5 h-3.5" /> 100% Natural</span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-orange-50 text-orange-800 rounded-full text-xs font-medium"><ShieldCheck className="w-3.5 h-3.5" /> Premium Quality</span>
                </div>
              </Reveal>

              <hr className="border-border my-8" />

              {/* Variants */}
              {p.variants && p.variants.length > 0 && (
                <Reveal delay={0.1} className="mb-8">
                  <h3 className="text-sm font-semibold uppercase tracking-wider mb-3">Size</h3>
                  <div className="flex flex-wrap gap-3">
                    {p.variants.map((v: any) => {
                      const isSelected = selectedVariant?.id === v.id || (!selectedVariant && v.id === p.variants[0]?.id);
                      return (
                        <button
                          key={v.id}
                          onClick={() => setSelectedVariant(v)}
                          className={`px-5 py-2.5 rounded-lg border text-sm font-medium transition-all ${
                            isSelected 
                            ? 'border-gold bg-gold/5 text-gold' 
                            : 'border-border text-foreground hover:border-foreground'
                          }`}
                        >
                          {v.attribute_value || v.name}
                        </button>
                      );
                    })}
                  </div>
                </Reveal>
              )}

              {/* Purchase Panel */}
              <Reveal delay={0.2} className="flex flex-col gap-4">
                <div className="flex gap-4">
                  <div className="flex items-center border border-border rounded-lg h-12 w-32">
                    <button onClick={() => setQuantity(Math.max(1, quantity - 1))} className="flex-1 flex justify-center items-center hover:text-gold transition-colors"><Minus className="w-4 h-4" /></button>
                    <span className="flex-1 text-center font-medium">{quantity}</span>
                    <button onClick={() => setQuantity(quantity + 1)} className="flex-1 flex justify-center items-center hover:text-gold transition-colors"><Plus className="w-4 h-4" /></button>
                  </div>
                  <button 
                    onClick={() => handleAddToCart(false)}
                    className="flex-1 bg-foreground text-background font-medium rounded-lg hover:bg-gold transition-colors flex items-center justify-center gap-2 h-12 cursor-pointer"
                  >
                    <ShoppingCart className="w-4 h-4" /> Add to Cart
                  </button>
                </div>
                
                <button
                  type="button"
                  onClick={handleBuyNow}
                  className="w-full bg-gold text-white font-medium rounded-lg hover:bg-gold/90 transition-colors h-12 cursor-pointer"
                >
                  Buy It Now
                </button>
                
                <div className="flex justify-between items-center mt-2">
                  <div className="flex items-center gap-2 text-sm text-green-700 font-medium">
                    <Check className="w-4 h-4" /> In Stock & Ready to Ship
                  </div>
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={handleToggleWishlist}
                      className={`transition-colors flex items-center gap-1.5 text-sm font-medium cursor-pointer ${
                        wishlisted ? "text-rose-600" : "text-muted-foreground hover:text-rose-600"
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${wishlisted ? "fill-rose-500 text-rose-500" : ""}`} />
                      {wishlisted ? "Wishlisted" : "Wishlist"}
                    </button>

                    <div className="relative" ref={shareMenuRef}>
                      <button
                        type="button"
                        onClick={() => setShareMenuOpen((prev) => !prev)}
                        className="text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5 text-sm font-medium cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" /> Share
                      </button>

                      {shareMenuOpen && (
                        <div className="absolute right-0 bottom-8 z-40 w-56 rounded-2xl border border-border bg-white p-2 shadow-xl animate-in fade-in slide-in-from-bottom-2 duration-150">
                          <button
                            type="button"
                            onClick={handleCopyLink}
                            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-cream transition-colors cursor-pointer"
                          >
                            {linkCopied ? (
                              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <Copy className="w-4 h-4 text-muted-foreground shrink-0" />
                            )}
                            <span>{linkCopied ? "Copied link!" : "Copy product link"}</span>
                          </button>

                          <a
                            href={`https://wa.me/?text=${encodeURIComponent(`Check out ${p.name} on OROVA: ${getProductShareUrl()}`)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setShareMenuOpen(false)}
                            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-cream transition-colors"
                          >
                            <ExternalLink className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>Share on WhatsApp</span>
                          </a>

                          {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
                            <button
                              type="button"
                              onClick={handleNativeShare}
                              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-cream transition-colors cursor-pointer"
                            >
                              <Share2 className="w-4 h-4 text-gold shrink-0" />
                              <span>More share apps...</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </Reveal>

              {/* Shipping Estimator */}
              <Reveal delay={0.3} className="bg-cream/50 p-5 rounded-xl border border-border/50 mt-8">
                <h4 className="text-sm font-semibold flex items-center gap-2 mb-3"><MapPin className="w-4 h-4 text-gold" /> Check Delivery Estimate</h4>
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    placeholder="Enter Pincode / Zipcode" 
                    className="flex-1 bg-background border border-border rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-gold"
                  />
                  <button 
                    onClick={checkShipping}
                    disabled={isCalculatingShipping}
                    className="px-4 py-2 bg-foreground text-background text-sm font-medium rounded-lg hover:bg-gold transition-colors"
                  >
                    {isCalculatingShipping ? '...' : 'Check'}
                  </button>
                </div>
                {shippingResult && (
                  <div className="mt-3 text-sm">
                    {shippingResult.available ? (
                      <div className="p-2.5 bg-green-50/70 border border-green-200/60 rounded-xl space-y-1">
                        <p className="text-green-800 font-semibold text-xs flex items-center gap-1.5">
                          <Truck className="w-4 h-4 text-green-700 shrink-0" />
                          <span>{shippingResult.message || `Delivery available in ${shippingResult.estimated_delivery_time || '3-5 days'}`}</span>
                        </p>
                        <p className="text-[11px] text-green-700/90 pl-5.5">
                          Timeline: <strong>{shippingResult.estimated_delivery_time || '3-5 days'}</strong>
                          {shippingResult.courier_partner && ` via ${shippingResult.courier_partner}`}
                          {shippingResult.shipping_charge === 0 ? ' • Free Delivery' : ` • Fee: ₹${shippingResult.shipping_charge}`}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <p className="text-red-500">{shippingResult.message || "Delivery not available for this pincode."}</p>
                        <button
                          onClick={() => setIsWaitlistModalOpen(true)}
                          className="text-xs font-semibold uppercase tracking-wider text-forest bg-forest/10 px-3 py-1.5 rounded hover:bg-forest hover:text-white transition-colors"
                        >
                          Join Waitlist
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </Reveal>

              {/* Accordions */}
              <div className="mt-10 border-t border-border">
                {/* Description */}
                <div className="border-b border-border">
                  <button onClick={() => toggleSection('description')} className="w-full flex items-center justify-between py-4 text-left font-display text-lg">
                    Description
                    <Plus className={`w-4 h-4 transition-transform ${openSection === 'description' ? 'rotate-45' : ''}`} />
                  </button>
                  <div className={`overflow-hidden transition-all duration-300 ${openSection === 'description' ? 'max-h-96 pb-4 opacity-100' : 'max-h-0 opacity-0'}`}>
                    <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-wrap">{p.full_description || p.short_description}</p>
                  </div>
                </div>
                
                {/* Ingredients & Usage */}
                <div className="border-b border-border">
                  <button onClick={() => toggleSection('usage')} className="w-full flex items-center justify-between py-4 text-left font-display text-lg">
                    Ingredients & Usage
                    <Plus className={`w-4 h-4 transition-transform ${openSection === 'usage' ? 'rotate-45' : ''}`} />
                  </button>
                  <div className={`overflow-hidden transition-all duration-300 ${openSection === 'usage' ? 'max-h-96 pb-4 opacity-100' : 'max-h-0 opacity-0'}`}>
                    <div className="text-muted-foreground text-sm leading-relaxed space-y-3">
                      {details?.ingredients && <p><strong>Ingredients:</strong> {details.ingredients}</p>}
                      {usage?.how_to_use && <p><strong>How to use:</strong> {usage.how_to_use}</p>}
                      {usage?.recipe_suggestions && <p><strong>Recipes:</strong> {usage.recipe_suggestions}</p>}
                      {(!details?.ingredients && !usage?.how_to_use) && <p>Add {p.name} to your favorite recipes to elevate flavor.</p>}
                    </div>
                  </div>
                </div>

                {/* Nutrition */}
                <div className="border-b border-border">
                  <button onClick={() => toggleSection('nutrition')} className="w-full flex items-center justify-between py-4 text-left font-display text-lg">
                    Nutritional Information
                    <Plus className={`w-4 h-4 transition-transform ${openSection === 'nutrition' ? 'rotate-45' : ''}`} />
                  </button>
                  <div className={`overflow-hidden transition-all duration-300 ${openSection === 'nutrition' ? 'max-h-96 pb-4 opacity-100' : 'max-h-0 opacity-0'}`}>
                    {nutrition ? (
                      <table className="w-full text-sm text-left">
                        <tbody>
                          {Object.entries(nutrition).filter(([_,v]) => v).map(([key, value]) => (
                            <tr key={key} className="border-b border-border/50 last:border-0">
                              <td className="py-2 capitalize font-medium text-foreground">{key.replace('_', ' ')}</td>
                              <td className="py-2 text-right text-muted-foreground">{String(value)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p className="text-muted-foreground text-sm">Nutritional information is not available for this product.</p>
                    )}
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>

        {/* Customer Reviews Dynamic Section */}
        <section id="reviews-section" className="bg-[#FAF7F2] border-t border-border mt-24 py-20">
          <div className="container-x mx-auto max-w-6xl">
            <div className="text-center mb-12">
              <span className="text-xs uppercase tracking-widest text-forest font-bold mb-2 block">Real Farm-to-Pouch Feedback</span>
              <h2 className="font-display text-3xl md:text-5xl text-foreground">Customer Reviews</h2>
            </div>

            {/* Overall Rating & Breakdown Card */}
            <div className="bg-white p-6 md:p-8 rounded-3xl border border-border shadow-sm mb-12 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
              {/* Score column */}
              <div className="md:col-span-4 text-center md:text-left md:border-r md:border-border/80 md:pr-8">
                <div className="flex items-baseline justify-center md:justify-start gap-3">
                  <span className="text-5xl md:text-6xl font-display font-bold text-foreground">
                    {reviewSummary.average_rating}
                  </span>
                  <span className="text-lg text-muted-foreground font-medium">/ 5.0</span>
                </div>
                <div className="flex justify-center md:justify-start gap-1 text-amber-500 my-3">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-5 h-5 ${
                        s <= Math.round(reviewSummary.average_rating) ? 'fill-amber-400 text-amber-400' : 'text-gray-200'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  Based on <strong>{reviewSummary.total_reviews}</strong> verified customer reviews
                </p>
              </div>

              {/* Progress bars breakdown column */}
              <div className="md:col-span-5 space-y-2">
                {[5, 4, 3, 2, 1].map((stars) => {
                  const count = reviewSummary.distribution?.[stars] || 0;
                  const pct = reviewSummary.total_reviews > 0 ? Math.round((count / reviewSummary.total_reviews) * 100) : 0;
                  return (
                    <div key={stars} className="flex items-center gap-3 text-xs">
                      <span className="w-12 text-muted-foreground font-medium flex items-center gap-1 shrink-0">
                        <span>{stars}</span>
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      </span>
                      <div className="flex-1 h-2.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-400 rounded-full transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-10 text-right text-muted-foreground font-mono text-[11px] shrink-0">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Action Column */}
              <div className="md:col-span-3 text-center md:text-right flex flex-col items-center md:items-end justify-center">
                <p className="text-xs text-muted-foreground mb-3">Tasted this product?</p>
                <button
                  type="button"
                  onClick={() => setIsReviewModalOpen(true)}
                  className="w-full md:w-auto px-6 py-3 bg-foreground text-primary-foreground text-xs font-semibold uppercase tracking-wider rounded-full hover:opacity-90 transition-all shadow-sm flex items-center justify-center gap-2"
                >
                  <Star className="w-3.5 h-3.5 fill-current" />
                  <span>Write a Review</span>
                </button>
              </div>
            </div>

            {/* Filter & Sort Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8 pb-4 border-b border-border">
              <span className="text-xs text-muted-foreground font-medium">
                Showing <strong>{reviewsList.length}</strong> of <strong>{reviewSummary.total_reviews}</strong> reviews
              </span>

              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Filter className="w-3 h-3" />
                  <span>Sort by:</span>
                </span>
                <CustomSelect
                  value={reviewSort}
                  onChange={(e) => setReviewSort(e.target.value as any)}
                  className="w-44"
                >
                  <option value="latest">Newest First</option>
                  <option value="highest">Highest Rating</option>
                  <option value="lowest">Lowest Rating</option>
                  <option value="photos">With Customer Photos</option>
                </CustomSelect>
              </div>
            </div>

            {/* Reviews Grid */}
            {reviewsList.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-3xl border border-border p-8 space-y-3">
                <Star className="w-10 h-10 text-muted-foreground mx-auto stroke-1" />
                <h3 className="font-display text-xl text-foreground">Be the first to review this product</h3>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Share your kitchen experiments, rehydration tips, and flavor impressions with our community.
                </p>
                <button
                  onClick={() => setIsReviewModalOpen(true)}
                  className="mt-2 px-6 py-2.5 bg-foreground text-primary-foreground text-xs font-semibold uppercase tracking-wider rounded-full hover:opacity-90"
                >
                  Write First Review
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {reviewsList.map((r: any) => (
                  <div
                    key={r.id}
                    className="bg-white p-6 rounded-3xl border border-border shadow-sm flex flex-col justify-between hover:border-foreground/30 transition-all space-y-4"
                  >
                    <div className="space-y-3">
                      {/* Top: Stars & Date */}
                      <div className="flex items-center justify-between">
                        <div className="flex text-amber-500 gap-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${
                                s <= r.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-200'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {new Date(r.created_at).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>

                      {/* Headline */}
                      {r.headline && (
                        <h4 className="font-semibold text-sm text-foreground line-clamp-1">
                          "{r.headline}"
                        </h4>
                      )}

                      {/* Comment */}
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {r.comment}
                      </p>

                      {/* Customer Photos */}
                      {r.photos && r.photos.length > 0 && (
                        <div className="flex items-center gap-2 pt-1">
                          {r.photos.map((photo: string, idx: number) => (
                            <button
                              key={idx}
                              onClick={() => setPreviewReviewPhoto(photo)}
                              className="w-12 h-12 rounded-xl overflow-hidden border border-border hover:border-foreground transition-all shrink-0"
                            >
                              <img src={photo} alt="Customer upload" className="w-full h-full object-cover" />
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Official Brand Response */}
                      {r.admin_reply && (
                        <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-border text-[11px] space-y-1">
                          <div className="flex items-center gap-1 text-forest font-bold">
                            <CornerDownRight className="w-3 h-3" />
                            <span>OROVA Team Response</span>
                          </div>
                          <p className="text-foreground/80 pl-4">{r.admin_reply}</p>
                        </div>
                      )}
                    </div>

                    {/* Bottom: Reviewer details & Helpful button */}
                    <div className="pt-3 border-t border-border flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-forest text-white flex items-center justify-center text-[10px] font-bold">
                          {r.customer_name
                            .split(' ')
                            .map((n: string) => n[0])
                            .slice(0, 2)
                            .join('')
                            .toUpperCase()}
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-foreground">{r.customer_name}</p>
                          {r.is_verified_purchase && (
                            <p className="text-[10px] text-emerald-600 flex items-center gap-0.5 font-medium">
                              <ShieldCheck className="w-3 h-3" />
                              <span>Verified Buyer</span>
                            </p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => helpfulMutation.mutate(r.id)}
                        disabled={helpfulVoted[r.id]}
                        className={`text-[11px] px-2.5 py-1 rounded-lg flex items-center gap-1 transition-all ${
                          helpfulVoted[r.id]
                            ? 'bg-emerald-50 text-emerald-700 font-bold'
                            : 'text-muted-foreground hover:bg-gray-100 hover:text-foreground'
                        }`}
                      >
                        <ThumbsUp className="w-3 h-3" />
                        <span>Helpful ({r.helpful_count + (helpfulVoted[r.id] ? 1 : 0)})</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* REVIEW SUBMISSION MODAL */}
        {isReviewModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-border shadow-2xl w-full max-w-lg p-6 md:p-8 space-y-5 animate-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <h3 className="font-display text-2xl text-foreground">Write a Review</h3>
                  <p className="text-xs text-muted-foreground">Share your experience with {p.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsReviewModalOpen(false)}
                  className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!reviewForm.customer_name.trim() || !reviewForm.comment.trim()) {
                    toast.error('Name and review comment are required');
                    return;
                  }
                  submitReviewMutation.mutate({
                    customer_name: reviewForm.customer_name.trim(),
                    customer_email: reviewForm.customer_email.trim() || undefined,
                    rating: reviewForm.rating,
                    headline: reviewForm.headline.trim() || undefined,
                    comment: reviewForm.comment.trim(),
                    photos: reviewForm.photo_url.trim() ? [reviewForm.photo_url.trim()] : [],
                  });
                }}
                className="space-y-4"
              >
                {/* 1-5 Star Rating */}
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">Your Overall Rating</label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setReviewForm({ ...reviewForm, rating: s })}
                        className="p-1 hover:scale-110 transition-transform"
                      >
                        <Star
                          className={`w-7 h-7 ${
                            s <= reviewForm.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-200'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs font-bold font-mono ml-2 text-foreground">
                      {reviewForm.rating} of 5 Stars
                    </span>
                  </div>
                </div>

                {/* Name & Email */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-foreground block mb-1">
                      Your Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={reviewForm.customer_name}
                      onChange={(e) => setReviewForm({ ...reviewForm, customer_name: e.target.value })}
                      placeholder="e.g. Ananya S."
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border text-xs focus:outline-none focus:border-foreground"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-foreground block mb-1">Email Address</label>
                    <input
                      type="email"
                      value={reviewForm.customer_email}
                      onChange={(e) => setReviewForm({ ...reviewForm, customer_email: e.target.value })}
                      placeholder="your.email@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border text-xs focus:outline-none focus:border-foreground"
                    />
                  </div>
                </div>

                {/* Headline */}
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">Review Headline</label>
                  <input
                    type="text"
                    value={reviewForm.headline}
                    onChange={(e) => setReviewForm({ ...reviewForm, headline: e.target.value })}
                    placeholder="e.g. Rich aroma and vibrant natural color!"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border text-xs focus:outline-none focus:border-foreground"
                  />
                </div>

                {/* Comment */}
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">
                    Your Review <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={4}
                    value={reviewForm.comment}
                    onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                    placeholder="Tell us what recipes you used it in, how it rehydrated, and what you loved..."
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border text-xs focus:outline-none focus:border-foreground resize-none"
                  />
                </div>

                {/* Photo URL */}
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">
                    Photo Link (Optional)
                  </label>
                  <input
                    type="url"
                    value={reviewForm.photo_url}
                    onChange={(e) => setReviewForm({ ...reviewForm, photo_url: e.target.value })}
                    placeholder="https://images.unsplash.com/..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border text-xs focus:outline-none focus:border-foreground"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setIsReviewModalOpen(false)}
                    className="px-5 py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground rounded-full"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitReviewMutation.isPending}
                    className="px-6 py-2.5 bg-foreground text-primary-foreground text-xs font-semibold uppercase tracking-wider rounded-full hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submitReviewMutation.isPending ? 'Submitting...' : 'Submit Review'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* PHOTO LIGHTBOX */}
        {previewReviewPhoto && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="relative max-w-2xl max-h-[85vh] bg-black rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setPreviewReviewPhoto(null)}
                className="absolute top-3 right-3 p-2 bg-black/60 text-white hover:bg-black rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
              <img src={previewReviewPhoto} alt="Review attachment" className="max-w-full max-h-[85vh] object-contain" />
            </div>
          </div>
        )}

        {/* MORE PRODUCTS TO EXPLORE */}
        {(() => {
          const rawList: any[] = Array.isArray(allProductsData)
            ? allProductsData
            : (allProductsData as any)?.data || [];
          const otherProducts = rawList
            .filter((item: any) => String(item.id) !== String(p.id))
            .sort((a: any, b: any) => {
              const aSameCat = a.category_id && p.category_id && a.category_id === p.category_id ? 0 : 1;
              const bSameCat = b.category_id && p.category_id && b.category_id === p.category_id ? 0 : 1;
              return aSameCat - bSameCat;
            })
            .slice(0, 8);

          if (otherProducts.length === 0) return null;

          return (
            <section className="border-t border-border bg-cream/40 py-20 mt-8">
              <div className="container-x mx-auto">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">
                      — Keep Exploring
                    </p>
                    <h2 className="font-display text-3xl md:text-4xl text-foreground mt-2">
                      More Products for Your Pantry
                    </h2>
                  </div>
                  <Link
                    to="/shop"
                    className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-foreground hover:text-gold transition-colors"
                  >
                    View Full Collection <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {otherProducts.map((item: any) => {
                    const itemVariant = item.variants?.[0];
                    const itemPrice = Number(itemVariant?.selling_price || item.base_price || item.selling_price || item.price || 0);
                    const itemMrp = Number(itemVariant?.mrp || item.mrp || 0);
                    const itemImage = resolveProductImage(item);
                    const itemSlug = String(item.slug || item.id);
                    const itemWishlisted = isWishlisted(item.id);

                    return (
                      <div
                        key={item.id}
                        className="group bg-white rounded-2xl border border-border overflow-hidden flex flex-col hover:shadow-md transition-all"
                      >
                        <div className="relative aspect-[4/5] bg-cream overflow-hidden">
                          <Link
                            to="/products/$id"
                            params={{ id: itemSlug }}
                            className="block w-full h-full"
                          >
                            <img
                              src={itemImage}
                              alt={item.name}
                              loading="lazy"
                              onError={(e) => {
                                e.currentTarget.src = getFallbackProductImage(
                                  item.name,
                                  typeof item.category === "string" ? item.category : item.category?.name
                                );
                              }}
                              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                            />
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              const added = toggleWishlist({
                                product_id: item.id,
                                slug: itemSlug,
                                name: item.name,
                                short_description: item.short_description,
                                price: itemPrice,
                                mrp: itemMrp > itemPrice ? itemMrp : undefined,
                                image: itemImage,
                                variant: itemVariant?.name || "Standard Pack",
                                variant_id: itemVariant?.id,
                              });
                              toast[added ? "success" : "info"](
                                added ? `${item.name} added to wishlist!` : `${item.name} removed from wishlist.`
                              );
                            }}
                            aria-label="Toggle wishlist"
                            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 backdrop-blur border border-border flex items-center justify-center shadow-xs hover:scale-105 transition-transform cursor-pointer"
                          >
                            <Heart className={`w-4 h-4 ${itemWishlisted ? "fill-rose-500 text-rose-500" : "text-gray-600"}`} />
                          </button>
                        </div>

                        <div className="p-4 flex flex-col flex-1">
                          {item.category?.name && (
                            <span className="text-[10px] font-semibold uppercase tracking-widest text-forest mb-1">
                              {item.category.name}
                            </span>
                          )}
                          <Link
                            to="/products/$id"
                            params={{ id: itemSlug }}
                            className="font-display text-xl text-foreground hover:text-gold transition-colors line-clamp-1"
                          >
                            {item.name}
                          </Link>
                          {item.short_description && (
                            <p className="text-xs text-muted-foreground line-clamp-2 mt-1 flex-1">
                              {item.short_description}
                            </p>
                          )}
                          <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-border/60">
                            <div className="flex items-baseline gap-2">
                              <span className="font-semibold text-sm text-foreground">
                                ₹{itemPrice.toFixed(2)}
                              </span>
                              {itemMrp > itemPrice && (
                                <span className="text-xs text-muted-foreground line-through">
                                  ₹{itemMrp.toFixed(2)}
                                </span>
                              )}
                            </div>
                            <Link
                              to="/products/$id"
                              params={{ id: itemSlug }}
                              className="text-xs font-semibold text-foreground hover:text-gold transition-colors"
                            >
                              Explore →
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })()}

      </main>
      <Footer />
      <WaitlistModal 
        isOpen={isWaitlistModalOpen} 
        onClose={() => setIsWaitlistModalOpen(false)} 
        pincode={pincode} 
      />
    </div>
  );
}
