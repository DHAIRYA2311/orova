import { createFileRoute } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Reveal, Stagger, StaggerItem } from "@/components/site/Reveal";
import { Star } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { settingsApi } from "@/api/settings";
import { publicApi } from "@/api/public";
import powders from "@/assets/collection-powders.jpg";
import flakes from "@/assets/collection-flakes.jpg";
import herbs from "@/assets/collection-herbs.jpg";
import kitchen from "@/assets/lifestyle-kitchen.jpg";
import { useState } from "react";

import { JsonLd } from "@/components/site/JsonLd";
import { NewsletterForm } from "@/components/site/NewsletterForm";
import { SkeletonCard } from "@/components/ui/SkeletonLoaders";
import { useQueryClient } from "@tanstack/react-query";
import { getFallbackProductImage, resolveProductImage } from "@/lib/media";
import { buildSeoHead, getCanonicalUrl } from "@/lib/seo";

export const Route = createFileRoute("/shop")({
  component: ShopPage,
  head: () =>
    buildSeoHead({
      title: "Shop Pure Dehydrated Foods — Powders, Flakes & Herbs | OROVA",
      description:
        "Browse the OROVA collection of 100% natural dehydrated vegetable powders, crisp flakes, herbs, and pantry essentials.",
      path: "/shop",
    }),
});

const CATEGORIES = ["All", "Powders", "Flakes", "Herbs & Seasonings", "Essentials", "Best Sellers"];

function ShopPage() {
  const [activeCategory, setActiveCategory] = useState("All");
  const queryClient = useQueryClient();

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: settingsApi.getSettings,
  });

  const { data: productsData, isLoading } = useQuery({
    queryKey: ['public-products'],
    queryFn: publicApi.getProducts,
  });

  const isComingSoon = String(settings?.is_coming_soon) === 'true';

  if (isComingSoon) {
    return (
      <div className="bg-background min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center pt-32 md:pt-40 pb-20">
          <div className="container-x mx-auto text-center max-w-3xl">
            <Reveal>
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">— The Shop</p>
            </Reveal>
            <Reveal delay={0.1}>
              <h1 className="mt-5 font-display text-6xl leading-[1.02] text-foreground md:text-7xl text-balance">
                Coming Soon
              </h1>
            </Reveal>
            <Reveal delay={0.2}>
              <p className="mt-6 text-lg text-muted-foreground whitespace-pre-wrap">
                {settings?.coming_soon_note || "We are currently preparing our collection. Check back soon for premium dehydrated foods."}
              </p>
            </Reveal>
            <Reveal delay={0.3}>
              <NewsletterForm variant="minimal" className="mt-8" />
            </Reveal>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const allProducts: any[] = Array.isArray(productsData)
    ? productsData
    : (productsData as any)?.data || [];
  
  const displayProducts = Array.isArray(allProducts)
    ? (activeCategory === "All" 
        ? allProducts 
        : allProducts.filter((p: any) => {
            const catName = p.category?.name || p.category || "";
            return typeof catName === "string" && (
              catName.toLowerCase().includes(activeCategory.toLowerCase()) || 
              activeCategory.toLowerCase().includes(catName.toLowerCase())
            );
          }))
    : [];

  const productSchemas = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "OROVA Shop Collection",
      url: getCanonicalUrl("/shop"),
      description: "Browse the OROVA collection of 100% natural dehydrated foods.",
    },
    ...displayProducts.map((p: any) => ({
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.name,
      url: getCanonicalUrl(`/products/${p.slug || p.id}`),
      image: resolveProductImage(p),
      description: p.short_description || `Premium ${p.name}`,
      offers: {
        "@type": "Offer",
        price: p.selling_price || p.base_price || p.variants?.[0]?.selling_price || p.price || "0.00",
        priceCurrency: "INR",
        availability: p.stock_quantity !== undefined && p.stock_quantity <= 0 ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
      },
    })),
  ];

  return (
    <div className="bg-background">
      <JsonLd data={productSchemas} />
      <Navbar />
      <main className="pt-32 md:pt-40">
        <section className="container-x mx-auto pb-16">
          <Reveal>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">— The Shop</p>
          </Reveal>
          <Reveal delay={0.1}>
            <h1 className="mt-5 max-w-3xl font-display text-6xl leading-[1.02] text-foreground md:text-7xl text-balance">
              Pantry essentials, <span className="italic text-forest">reimagined.</span>
            </h1>
          </Reveal>
          <Reveal delay={0.2}>
            <p className="mt-6 max-w-xl text-lg text-muted-foreground">
              A curated collection of premium dehydrated foods for the modern kitchen.
            </p>
          </Reveal>
        </section>

        <section className="border-y border-border bg-cream">
          <div className="container-x mx-auto flex flex-wrap items-center gap-2 py-6">
            {CATEGORIES.map((category) => (
              <button
                key={category}
                onClick={() => setActiveCategory(category)}
                className={`rounded-full px-5 py-2 text-xs font-medium uppercase tracking-widest transition ${
                  activeCategory === category ? "bg-foreground text-primary-foreground" : "border border-border bg-background text-foreground hover:border-gold"
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </section>

        <section className="container-x mx-auto py-20">
          {isLoading ? (
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : displayProducts.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-xl font-display text-muted-foreground">No products found in this category.</p>
              <button 
                onClick={() => setActiveCategory("All")}
                className="mt-6 inline-flex rounded-full bg-foreground px-6 py-3 text-xs font-medium uppercase tracking-widest text-primary-foreground btn-lift"
              >
                View All Products
              </button>
            </div>
          ) : (
            <Stagger key={activeCategory} className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {displayProducts.map((p: any, idx: number) => (
                <StaggerItem
                  key={p.id || p.name || idx}
                  className="group cursor-pointer"
                >
                  <Link
                    to={p.slug ? `/products/${p.slug}` : `/shop`}
                    onMouseEnter={() => {
                      if (p.slug) {
                        queryClient.prefetchQuery({
                          queryKey: ['product', p.slug],
                          queryFn: () => publicApi.getProductBySlug(p.slug),
                          staleTime: 60000,
                        });
                      }
                    }}
                    className="block"
                  >
                    <div className="img-mask aspect-[4/5] bg-cream">
                      <img
                        src={resolveProductImage(p)}
                        alt={p.name}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        loading={idx < 4 ? "eager" : "lazy"}
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.src = getFallbackProductImage(
                            p.name,
                            p.category?.name || p.category
                          );
                        }}
                      />
                    </div>
                    <div className="mt-5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{p.category?.name || p.category || p.cat || "Product"}</p>
                        <h3 className="mt-1 truncate font-display text-xl text-foreground group-hover:text-gold transition-colors">{p.name}</h3>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Star className="h-3.5 w-3.5 fill-gold text-gold" /> 4.9
                        </div>
                      </div>
                      <p className="shrink-0 font-display text-xl text-foreground">₹{p.selling_price || p.base_price || p.variants?.[0]?.selling_price || p.price || "99.00"}</p>
                    </div>
                  </Link>
                </StaggerItem>
              ))}
            </Stagger>
          )}
        </section>

        <section className="relative h-[60vh] w-full overflow-hidden">
          <img src={kitchen} alt="" className="h-full w-full object-cover" loading="lazy" />
          <div className="absolute inset-0 bg-foreground/40" />
          <div className="container-x absolute inset-0 mx-auto flex items-center">
            <div className="max-w-xl">
              <h2 className="font-display text-5xl text-primary-foreground md:text-6xl">
                Free shipping over <span className="italic text-gold">₹500</span>
              </h2>
              <p className="mt-4 text-primary-foreground/80">Ships in recyclable, light-safe packaging.</p>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
