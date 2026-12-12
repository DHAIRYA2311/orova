import { createFileRoute, Link } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { HeartCrack, Trash2, ShoppingBag } from "lucide-react";
import { useCart } from "@/hooks/use-cart";
import { useWishlist, type WishlistItem } from "@/hooks/use-wishlist";
import { useQuery } from "@tanstack/react-query";
import { publicApi } from "@/api/public";
import { getFallbackProductImage, resolveProductImage } from "@/lib/media";
import { toast } from "sonner";
import { buildSeoHead } from "@/lib/seo";

export const Route = createFileRoute("/wishlist")({
  component: WishlistPage,
  head: () =>
    buildSeoHead({
      title: "Wishlist — OROVA",
      description: "View your saved OROVA products.",
      path: "/wishlist",
      noindex: true,
    }),
});

function WishlistPage() {
  const { wishlistItems, removeFromWishlist, isLoaded } = useWishlist();
  const { addToCart } = useCart();

  const { data: productsData } = useQuery({
    queryKey: ["public-products"],
    queryFn: publicApi.getProducts,
  });

  const liveProducts: any[] = Array.isArray(productsData)
    ? productsData
    : (productsData as any)?.data || [];

  const handleAddToCart = (item: WishlistItem) => {
    const resolvedImg = resolveProductImage(item, liveProducts);
    addToCart({
      id: item.variant_id ? `${item.product_id}-${item.variant_id}` : String(item.product_id),
      product_id: item.product_id,
      slug: item.slug,
      name: item.name,
      price: Number(item.price || 0),
      image: resolvedImg,
      variant: item.variant || "Standard Pack",
    });
    toast.success(`${item.name} added to cart!`);
  };

  const handleRemove = (item: WishlistItem) => {
    removeFromWishlist(item.product_id);
    toast.info(`Removed ${item.name} from wishlist`);
  };

  return (
    <div className="bg-background min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 pt-32 md:pt-40 pb-24 px-6">
        <div className="container-x mx-auto max-w-5xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10 text-center md:text-left">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">— Saved Favorites</p>
              <h1 className="font-display text-4xl md:text-5xl text-foreground mt-2">Your Wishlist</h1>
            </div>
            {wishlistItems.length > 0 && (
              <p className="text-sm text-muted-foreground">
                {wishlistItems.length} {wishlistItems.length === 1 ? "item" : "items"} saved
              </p>
            )}
          </div>

          {!isLoaded ? (
            <div className="text-center py-20 text-muted-foreground">Loading wishlist...</div>
          ) : wishlistItems.length === 0 ? (
            <div className="text-center py-20 bg-cream rounded-3xl border border-border">
              <HeartCrack className="w-12 h-12 mx-auto text-muted-foreground mb-4 opacity-50" strokeWidth={1} />
              <p className="text-muted-foreground mb-6">Your wishlist is currently empty.</p>
              <Link
                to="/shop"
                className="inline-flex items-center justify-center rounded-full bg-foreground px-8 py-3 text-sm font-medium tracking-wide text-primary-foreground btn-lift"
              >
                Discover Products
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {wishlistItems.map((item) => {
                const imgSrc = resolveProductImage(item, liveProducts);
                return (
                  <div key={item.id} className="bg-cream rounded-3xl border border-border overflow-hidden flex flex-col group">
                    <Link
                      to="/products/$id"
                      params={{ id: String(item.slug || item.product_id) }}
                      className="aspect-[4/3] bg-white relative block overflow-hidden"
                    >
                      <img
                        src={imgSrc}
                        alt={item.name}
                        onError={(e) => {
                          e.currentTarget.src = getFallbackProductImage(item.name);
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                      />
                    </Link>
                    <div className="p-6 flex flex-col flex-1">
                      <div className="flex justify-between items-start mb-2 gap-2">
                        <Link
                          to="/products/$id"
                          params={{ id: String(item.slug || item.product_id) }}
                          className="font-display text-xl text-foreground hover:text-gold transition-colors truncate"
                        >
                          {item.name}
                        </Link>
                        <span className="font-medium shrink-0">₹{Number(item.price || 0).toFixed(2)}</span>
                      </div>
                      {item.variant && (
                        <p className="text-xs text-muted-foreground mb-2">{item.variant}</p>
                      )}
                      <p className="text-sm text-muted-foreground line-clamp-2 mb-6 flex-1">
                        {item.short_description || "Naturally dehydrated, preservative-free pantry essential."}
                      </p>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => handleAddToCart(item)}
                          className="flex-1 rounded-full bg-foreground py-3 text-xs font-medium uppercase tracking-widest text-primary-foreground btn-lift flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <ShoppingBag className="w-4 h-4" />
                          Add to Cart
                        </button>
                        <button
                          onClick={() => handleRemove(item)}
                          className="w-12 h-12 rounded-full border border-border flex items-center justify-center text-muted-foreground hover:text-red-500 hover:border-red-200 hover:bg-red-50 transition-colors cursor-pointer"
                          aria-label="Remove from wishlist"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
