import { createFileRoute, Link } from "@tanstack/react-router";
import { motion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import {
  Leaf,
  ShieldCheck,
  Sparkles,
  Sun,
  Award,
  Clock,
  ArrowRight,
  Star,
  Plus,
  Heart,
  Eye,
} from "lucide-react";

import { useLoading } from "@/contexts/LoadingContext";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Reveal, Stagger, StaggerItem } from "@/components/site/Reveal";
import { useQuery } from "@tanstack/react-query";
import { settingsApi } from "@/api/settings";
import { publicApi } from "@/api/public";
import { resolveBrandIdentity } from "@/lib/idFormatters";

import heroImg from "@/assets/hero-ingredients.jpg";
import powdersImg from "@/assets/collection-powders.jpg";
import flakesImg from "@/assets/collection-flakes.jpg";
import herbsImg from "@/assets/collection-herbs.jpg";
import kitchenImg from "@/assets/lifestyle-kitchen.jpg";
import farmImg from "@/assets/story-farm.jpg";

import { JsonLd } from "@/components/site/JsonLd";
import { buildSeoHead, getCanonicalUrl } from "@/lib/seo";
import { resolveProductImage } from "@/lib/media";

export const Route = createFileRoute("/")({
  component: Home,
  head: () =>
    buildSeoHead({
      title: "OROVA — Pure, Premium Dehydrated Foods for Modern Kitchens",
      description:
        "Discover OROVA — premium dehydrated vegetables, fruit powders, herbs and seasonings crafted to preserve nature's nutrition, flavor and freshness.",
      path: "/",
    }),
});

function Home() {
  const { data: brandSettings } = useQuery({
    queryKey: ["settings"],
    queryFn: settingsApi.getSettings,
    staleTime: 60000,
  });
  const brand = resolveBrandIdentity(brandSettings);
  const siteUrl = getCanonicalUrl("/");
  const logoAbs = brand.logoUrl
    ? (brand.logoUrl.startsWith("http") ? brand.logoUrl : getCanonicalUrl(brand.logoUrl))
    : getCanonicalUrl("/logo.png");

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: brand.brandName || "OROVA",
      legalName: brand.legalName || brand.brandName || "OROVA",
      url: siteUrl,
      logo: logoAbs,
      description:
        brand.brandTagline ||
        "Premium dehydrated vegetables, fruit powders, herbs and seasonings crafted to preserve nature's nutrition, flavor and freshness.",
      ...(brand.supportEmail ? { email: brand.supportEmail } : {}),
      ...(brand.supportPhone ? { telephone: brand.supportPhone } : {}),
      ...(brand.fullAddress
        ? {
            address: {
              "@type": "PostalAddress",
              streetAddress: brand.facilityAddress || brand.fullAddress,
              addressLocality: brand.city,
              addressRegion: brand.state,
              postalCode: brand.pincode,
              addressCountry: brand.country || "IN",
            },
          }
        : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: brand.brandName || "OROVA",
      url: siteUrl,
      potentialAction: {
        "@type": "SearchAction",
        target: `${getCanonicalUrl("/shop")}?search={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
  ];

  return (
    <div className="bg-background">
      <JsonLd data={structuredData} />
      <Navbar />
      <main>
        <Hero />
        <Marquee />
        <Collections />
        <WhyOrova />
        <BestSellers />
        <Story />
        <Process />
        <Lifestyle />
        <Journal />
        <ContactBrief />
      </main>
      <Footer />
    </div>
  );
}

/* -------------------- HERO -------------------- */

function Hero() {
  useLoading();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, 120]);
  const opacity = useTransform(scrollYProgress, [0, 1], [1, 0]);

  const title = "Healthy Living Starts with Pure Ingredients".split(" ");

  return (
    <section
      ref={ref}
      className="relative flex min-h-[100svh] items-center overflow-hidden pt-16 md:pt-20"
    >
      {/* Bg image */}
      <motion.div style={{ y }} className="absolute inset-0 z-0">
        <img
          src={heroImg}
          alt="Premium dehydrated ingredients artfully arranged"
          className="h-full w-full object-cover animate-slow-zoom"
          width={1920}
          height={1280}
          fetchPriority="high"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-background/85 via-background/40 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-background/70 via-transparent to-background/20" />
      </motion.div>

      <div className="container-x relative z-10 mx-auto grid w-full grid-cols-1 gap-8 py-12 md:py-16 lg:grid-cols-12">
        <motion.div style={{ opacity }} className="lg:col-span-8">
          <div className="mb-8 inline-flex items-center gap-3 rounded-full border border-border bg-background/70 px-4 py-1.5 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-forest" />
            <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-foreground/80">
              New Season · Premium Harvest
            </span>
          </div>

          <h1 className="font-display text-[clamp(2.75rem,7vw,6.5rem)] leading-[0.98] tracking-[-0.02em] text-foreground text-balance">
            {title.map((word, i) => (
              <span key={i} className="inline-block pr-[0.22em]">
                {word === "Pure" ? (
                  <span className="italic text-forest">{word}</span>
                ) : (
                  word
                )}
              </span>
            ))}
          </h1>

          <p className="mt-8 max-w-xl text-lg leading-relaxed text-muted-foreground">
            Discover premium dehydrated foods crafted to preserve nature's
            nutrition, flavor, and freshness — thoughtfully made for every
            modern kitchen.
          </p>

          <div className="mt-10 flex flex-wrap items-center gap-4">
            <Link
              to="/shop"
              className="group inline-flex items-center gap-2 rounded-full bg-foreground px-7 py-4 text-sm font-medium tracking-wide text-primary-foreground btn-lift"
            >
              Shop Collection
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              to="/our-story"
              className="group inline-flex items-center gap-2 rounded-full border border-border bg-background/70 px-7 py-4 text-sm font-medium tracking-wide text-foreground backdrop-blur btn-lift"
            >
              Learn Our Story
            </Link>
          </div>
        </motion.div>

        {/* Floating stat card */}
        <div className="hidden lg:col-span-4 lg:flex lg:items-end lg:justify-end">
          <div className="animate-float rounded-3xl border border-border bg-background/85 p-6 shadow-lift backdrop-blur-md">
            <p className="font-display text-5xl text-forest">100%</p>
            <p className="mt-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Natural · Nothing Added
            </p>
            <div className="mt-4 h-px w-full bg-border" />
            <p className="mt-4 max-w-[220px] text-sm text-muted-foreground">
              Gently dehydrated at low temperatures to lock in nutrients and true taste.
            </p>
          </div>
        </div>
      </div>

      {/* Scroll indicator */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2">
        <div className="flex flex-col items-center gap-3">
          <span className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
            Scroll
          </span>
          <div className="relative h-10 w-px overflow-hidden bg-border">
            <motion.div
              animate={{ y: ["-100%", "100%"] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
              className="absolute inset-x-0 top-0 h-6 bg-forest"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

/* -------------------- MARQUEE -------------------- */

function Marquee() {
  useLoading();
  const items = [
    "100% Natural",
    "No Preservatives",
    "Nutrient Preserved",
    "Small Batch",
    "Sustainably Sourced",
    "Modern Kitchen Ready",
  ];
  const doubled = [...items, ...items];
  return (
    <section className="border-y border-border bg-background py-6 overflow-hidden">
      <div className="flex animate-marquee whitespace-nowrap">
        {doubled.map((t, i) => (
          <div key={i} className="flex items-center gap-10 pr-10">
            <span className="font-display text-2xl italic text-foreground/80">{t}</span>
            <span className="h-1 w-1 rounded-full bg-gold" />
          </div>
        ))}
      </div>
    </section>
  );
}

/* -------------------- COLLECTIONS -------------------- */

const collections = [
  {
    name: "Vegetable Powders",
    tagline: "Concentrated nutrition, effortless flavor.",
    img: powdersImg,
    span: "md:col-span-8",
    tone: "text-forest",
  },
  {
    name: "Vegetable Flakes",
    tagline: "Real ingredients, ready in minutes.",
    img: flakesImg,
    span: "md:col-span-4",
    tone: "text-foreground",
  },
  {
    name: "Herbs & Seasonings",
    tagline: "Slow-dried aromatics for elevated cooking.",
    img: herbsImg,
    span: "md:col-span-5",
    tone: "text-foreground",
  },
  {
    name: "Best Sellers",
    tagline: "Loved by modern kitchens worldwide.",
    img: kitchenImg,
    span: "md:col-span-7",
    tone: "text-forest",
  },
];

function Collections() {
  return (
    <section className="bg-background py-28 md:py-36">
      <div className="container-x mx-auto">
        <div className="mb-16 flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <div>
            <Reveal>
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">
                — The Collections
              </p>
            </Reveal>
            <Reveal delay={0.1}>
              <h2 className="mt-5 max-w-2xl font-display text-5xl leading-[1.05] text-foreground md:text-6xl text-balance">
                Curated categories, crafted for daily rituals.
              </h2>
            </Reveal>
          </div>
          <Reveal delay={0.2}>
            <Link
              to="/shop"
              className="link-gold text-sm font-medium tracking-wide text-foreground"
            >
              View all collections →
            </Link>
          </Reveal>
        </div>

        <Stagger className="grid grid-cols-1 gap-6 md:grid-cols-12">
          {collections.map((c) => (
            <StaggerItem key={c.name} className={`${c.span} col-span-1`}>
              <Link
                to="/shop"
                className="group relative block img-mask h-[420px] md:h-[520px]"
              >
                <img
                  src={c.img}
                  alt={c.name}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={364}
                  height={455}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-foreground/70 via-foreground/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-8">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.24em] text-primary-foreground/80">
                      Collection
                    </p>
                    <h3 className="mt-2 font-display text-3xl text-primary-foreground md:text-4xl">
                      {c.name}
                    </h3>
                    <p className="mt-1 max-w-xs text-sm text-primary-foreground/80">
                      {c.tagline}
                    </p>
                  </div>
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-background text-foreground transition-transform duration-500 group-hover:rotate-45 group-hover:bg-gold">
                    <Plus className="h-5 w-5" strokeWidth={1.5} />
                  </div>
                </div>
                <div className="pointer-events-none absolute inset-3 rounded-2xl border border-primary-foreground/0 transition-colors duration-500 group-hover:border-gold/60" />
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

/* -------------------- WHY OROVA -------------------- */

const features = [
  { icon: Leaf, title: "100% Natural Ingredients", desc: "Sourced from farms we trust — nothing artificial, ever." },
  { icon: ShieldCheck, title: "No Artificial Preservatives", desc: "Dehydration is our only preservative. Pure and simple." },
  { icon: Sparkles, title: "Hygienically Processed", desc: "Small-batch facilities held to international standards." },
  { icon: Sun, title: "Rich in Natural Nutrition", desc: "Gentle low-heat drying preserves color, taste and nutrients." },
  { icon: Award, title: "Premium Quality", desc: "Every batch tasted, tested, and approved before release." },
  { icon: Clock, title: "Long Shelf Life", desc: "Airtight packaging keeps freshness intact for months." },
];

function WhyOrova() {
  return (
    <section className="bg-cream py-28 md:py-36">
      <div className="container-x mx-auto">
        <div className="mb-16 max-w-2xl">
          <Reveal>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">
              — Why OROVA
            </p>
          </Reveal>
          <Reveal delay={0.1}>
            <h2 className="mt-5 font-display text-5xl leading-[1.05] text-foreground md:text-6xl text-balance">
              A quieter, purer way to eat well.
            </h2>
          </Reveal>
          <Reveal delay={0.2}>
            <p className="mt-6 text-lg text-muted-foreground">
              Every jar reflects a commitment to purity, craft and healthy
              living — free from shortcuts and clutter.
            </p>
          </Reveal>
        </div>

        <Stagger gap={0.06} className="grid grid-cols-1 gap-px overflow-hidden rounded-3xl border border-border bg-border md:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <StaggerItem key={f.title} className="group relative bg-background p-8 transition-colors duration-500 hover:bg-cream md:p-10">
              <div className="mb-8 grid h-12 w-12 place-items-center rounded-full bg-cream text-forest transition-all duration-500 group-hover:bg-forest group-hover:text-primary-foreground">
                <f.icon className="h-5 w-5" strokeWidth={1.5} />
              </div>
              <h3 className="font-display text-2xl text-foreground">{f.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {f.desc}
              </p>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px scale-x-0 bg-gold transition-transform duration-700 group-hover:scale-x-100" />
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

/* -------------------- BEST SELLERS -------------------- */

const products = [
  { name: "Beetroot Powder", price: "₹180", rating: 4.9, img: powdersImg, tag: "Bestseller" },
  { name: "Sun-Dried Tomato Flakes", price: "₹140", rating: 4.8, img: flakesImg, tag: "New" },
  { name: "Wild Rosemary Blend", price: "₹120", rating: 4.9, img: herbsImg, tag: "Small Batch" },
  { name: "Spinach Superfood Powder", price: "₹220", rating: 5.0, img: powdersImg, tag: "Editor's Pick" },
];

function BestSellers() {
  const { data: settings, isPending: isSettingsPending } = useQuery({
    queryKey: ['settings'],
    queryFn: settingsApi.getSettings,
  });

  const { data: productsData, isPending: isProductsPending } = useQuery({
    queryKey: ['public-products'],
    queryFn: publicApi.getProducts,
  });

  const isLoading = isSettingsPending || isProductsPending;

  const isComingSoon = String(settings?.is_coming_soon) === 'true' || (!isLoading && productsData && productsData.length === 0);

  if (isComingSoon) {
    return (
      <section className="bg-cream py-28 md:py-36">
        <div className="container-x mx-auto text-center max-w-3xl">
          <Reveal>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">
              — Shop
            </p>
          </Reveal>
          <Reveal delay={0.1}>
            <h2 className="mt-5 font-display text-5xl leading-[1.05] text-foreground md:text-6xl text-balance">
              Coming Soon
            </h2>
          </Reveal>
          <Reveal delay={0.2}>
            <p className="mt-6 text-lg text-muted-foreground whitespace-pre-wrap">
              {settings?.coming_soon_note || "We are preparing our new collection. Check back soon!"}
            </p>
          </Reveal>
        </div>
      </section>
    );
  }

  // Use up to 4 products for best sellers
  const productList = Array.isArray(productsData) ? productsData : ((productsData as any)?.data || []);
  const displayProducts = isLoading ? Array(4).fill(null) : (productList.length > 0 ? productList.slice(0, 4) : products);

  const productSchemas = displayProducts
    .filter((p: any) => p !== null)
    .map((p: any) => ({
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.name,
      image: resolveProductImage(p),
      description: p.short_description || `Premium ${p.name}`,
      offers: {
        "@type": "Offer",
        price: typeof p.price === 'string' ? p.price.replace('₹', '').replace('$', '') : (p.selling_price || p.base_price || p.variants?.[0]?.selling_price || p.price || "0.00"),
        priceCurrency: "INR",
        availability: p.stock_quantity !== undefined && p.stock_quantity <= 0 ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
      }
    }));

  return (
    <section className="bg-background py-28 md:py-36">
      <JsonLd data={productSchemas} />
      <div className="container-x mx-auto">
        <div className="mb-16 flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <div>
            <Reveal>
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">
                — Best Sellers
              </p>
            </Reveal>
            <Reveal delay={0.1}>
              <h2 className="mt-5 max-w-xl font-display text-5xl leading-[1.05] text-foreground md:text-6xl text-balance">
                Loved by modern kitchens.
              </h2>
            </Reveal>
          </div>
          <Reveal delay={0.2}>
            <Link to="/shop" className="link-gold text-sm font-medium text-foreground">
              Browse the shop →
            </Link>
          </Reveal>
        </div>

        <Stagger className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {displayProducts.map((p: any, idx: number) => {
            if (!p) {
              return (
                <StaggerItem key={idx} className="group">
                  <div className="relative aspect-[4/5] bg-border animate-pulse rounded-2xl overflow-hidden" />
                  <div className="mt-5 flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="h-5 bg-border animate-pulse rounded-md w-3/4 mb-2" />
                      <div className="h-4 bg-border animate-pulse rounded-md w-1/2" />
                    </div>
                    <div className="h-6 bg-border animate-pulse rounded-md w-1/4" />
                  </div>
                </StaggerItem>
              );
            }
            const itemImage = p.primary_image || p.thumbnail_image || p.image || (idx % 2 === 0 ? powdersImg : flakesImg);
            const rawPrice = p.selling_price || p.base_price || p.variants?.[0]?.selling_price || p.price || 99;
            const cleanPrice = typeof rawPrice === 'string' ? rawPrice.replace('₹', '').replace('$', '') : rawPrice;
            const targetLink = p.slug ? `/products/${p.slug}` : `/shop`;

            return (
              <StaggerItem key={p.id || p.name || idx} className="group">
                <Link to={targetLink} className="block">
                  <div className="relative img-mask aspect-[4/5] bg-cream">
                    <img src={itemImage} alt={p.name} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" width={364} height={455} />
                    <span className="absolute left-4 top-4 rounded-full bg-background/90 px-3 py-1 text-[10px] font-medium uppercase tracking-widest text-foreground backdrop-blur">
                      {p.tag || "Bestseller"}
                    </span>
                    {/* Floating actions */}
                    <div className="absolute right-4 top-4 flex flex-col gap-2 opacity-0 transition-all duration-500 translate-x-2 group-hover:opacity-100 group-hover:translate-x-0">
                      {[Heart, Eye].map((Icon, i) => (
                        <div
                          key={i}
                          className="grid h-10 w-10 place-items-center rounded-full bg-background text-foreground shadow-soft transition hover:bg-gold"
                          aria-label="action"
                        >
                          <Icon className="h-4 w-4" strokeWidth={1.5} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-5 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-xl text-foreground group-hover:text-gold transition-colors">{p.name}</h3>
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Star className="h-3.5 w-3.5 fill-gold text-gold" />
                        <span>{p.rating || 4.9}</span>
                        <span>· 128 reviews</span>
                      </div>
                    </div>
                    <p className="shrink-0 font-display text-xl text-foreground">₹{cleanPrice}</p>
                  </div>
                </Link>
              </StaggerItem>
            );
          })}
        </Stagger>
      </div>
    </section>
  );
}

/* -------------------- STORY -------------------- */

function Story() {
  return (
    <section className="relative bg-cream py-28 md:py-36">
      <div className="container-x mx-auto grid grid-cols-1 gap-16 lg:grid-cols-12 lg:gap-20">
        <div className="lg:col-span-5">
          <Reveal className="img-mask relative aspect-[4/5] w-full">
            <img
              src={farmImg}
              alt="Sunlit organic farm"
              className="h-full w-full object-cover"
              loading="lazy"
              width={1400}
              height={1600}
            />
          </Reveal>
        </div>
        <div className="lg:col-span-7 lg:pt-16">
          <Reveal>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">
              — Our Story
            </p>
          </Reveal>
          <Reveal delay={0.1}>
            <h2 className="mt-5 font-display text-5xl leading-[1.02] text-foreground md:text-6xl lg:text-7xl text-balance">
              Inspired by <span className="italic text-forest">nature.</span>
              <br />
              Crafted for modern living.
            </h2>
          </Reveal>
          <Reveal delay={0.2}>
            <p className="mt-8 max-w-xl text-lg leading-relaxed text-muted-foreground">
              At OROVA, we believe healthy living begins with better ingredients.
              We carefully transform nature's finest vegetables, fruits and herbs
              into premium dehydrated products that preserve their authentic flavor,
              essential nutrition and natural freshness.
            </p>
          </Reveal>
          <Reveal delay={0.3}>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
              Every product is thoughtfully crafted to make healthy cooking simpler,
              smarter, and more enjoyable for modern families.
            </p>
          </Reveal>
          <Reveal delay={0.4}>
            <div className="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-border pt-10">
              {[
                { k: "12+", v: "Years of craft" },
                { k: "40+", v: "Farm partners" },
                { k: "0", v: "Preservatives" },
              ].map((s) => (
                <div key={s.v}>
                  <p className="font-display text-4xl text-forest">{s.k}</p>
                  <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
                    {s.v}
                  </p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* -------------------- PROCESS -------------------- */

const steps = [
  { title: "Carefully Sourced", desc: "Partner farms selected for soil, season and craft." },
  { title: "Cleaned & Prepared", desc: "Hand-inspected, washed, and portioned with precision." },
  { title: "Gentle Dehydration", desc: "Low-heat drying preserves aroma, color and nutrients." },
  { title: "Quality Tested", desc: "Every batch reviewed for purity, taste and consistency." },
  { title: "Hygienically Packed", desc: "Sealed in airtight, light-safe packaging." },
  { title: "Delivered Fresh", desc: "Straight from our facility to your kitchen." },
];

function Process() {
  return (
    <section className="bg-background py-28 md:py-36">
      <div className="container-x mx-auto">
        <div className="mb-20 grid grid-cols-1 gap-10 md:grid-cols-2 md:items-end">
          <div>
            <Reveal>
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">
                — The Process
              </p>
            </Reveal>
            <Reveal delay={0.1}>
              <h2 className="mt-5 font-display text-5xl leading-[1.05] text-foreground md:text-6xl text-balance">
                From nature <span className="italic text-forest">to your kitchen.</span>
              </h2>
            </Reveal>
          </div>
          <Reveal delay={0.2}>
            <p className="max-w-md text-lg text-muted-foreground">
              Six deliberate steps that turn seasonal harvests into premium,
              shelf-stable pantry essentials — without shortcuts.
            </p>
          </Reveal>
        </div>

        <div className="relative mx-auto max-w-4xl">
          <div className="absolute left-6 top-2 bottom-2 w-px bg-border md:left-1/2 md:-translate-x-1/2" />
          <Stagger gap={0.1} className="space-y-14">
            {steps.map((s, i) => {
              const left = i % 2 === 0;
              return (
                <StaggerItem key={s.title} className="relative">
                  <div className={`grid grid-cols-[auto_1fr] items-start gap-6 md:grid-cols-2 md:gap-12 ${left ? "" : "md:[&>div:first-child]:order-2"}`}>
                    <div className={`${left ? "md:text-right md:pr-16" : "md:pl-16"} min-w-0`}>
                      <p className="font-display text-6xl text-gold/40">
                        {String(i + 1).padStart(2, "0")}
                      </p>
                      <h3 className="mt-2 font-display text-3xl text-foreground">
                        {s.title}
                      </h3>
                      <p className="mt-3 text-muted-foreground">{s.desc}</p>
                    </div>
                    <div className={`${left ? "md:pl-16" : "md:pr-16 md:text-right"} hidden md:block`} />
                  </div>
                  <div className="absolute left-6 top-3 h-3 w-3 -translate-x-1/2 rounded-full bg-forest ring-4 ring-background md:left-1/2" />
                </StaggerItem>
              );
            })}
          </Stagger>
        </div>
      </div>
    </section>
  );
}

/* -------------------- LIFESTYLE -------------------- */

function Lifestyle() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["-8%", "8%"]);
  return (
    <section ref={ref} className="relative h-[85vh] min-h-[600px] w-full overflow-hidden">
      <motion.div style={{ y }} className="absolute inset-0 -z-10">
        <img
          src={kitchenImg}
          alt="Modern minimal kitchen with OROVA ingredients"
          className="h-full w-full object-cover"
          loading="lazy"
          width={1920}
          height={1280}
        />
        <div className="absolute inset-0 bg-foreground/35" />
      </motion.div>
      <div className="container-x mx-auto flex h-full items-center">
        <Reveal className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-gold">
            — Everyday Ritual
          </p>
          <h2 className="mt-6 font-display text-6xl leading-[1] text-primary-foreground md:text-7xl lg:text-8xl">
            Good food.
            <br />
            <span className="italic text-gold">Healthy living.</span>
            <br />
            Every day.
          </h2>
          <Link
            to="/journal"
            className="mt-10 inline-flex items-center gap-2 rounded-full border border-primary-foreground/40 bg-primary-foreground/10 px-7 py-4 text-sm font-medium text-primary-foreground backdrop-blur transition hover:bg-primary-foreground hover:text-foreground"
          >
            Explore Recipes
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

/* -------------------- JOURNAL -------------------- */

const posts = [
  {
    cat: "Recipes",
    title: "Five-minute miso vegetable broth with dehydrated greens.",
    img: kitchenImg,
    read: "4 min",
  },
  {
    cat: "Ingredient Guides",
    title: "Why dehydration preserves more nutrition than freezing.",
    img: powdersImg,
    read: "6 min",
  },
  {
    cat: "Wellness",
    title: "Building a minimalist pantry that supports healthy habits.",
    img: herbsImg,
    read: "5 min",
  },
];

function Journal() {
  return (
    <section className="bg-cream py-28 md:py-36">
      <div className="container-x mx-auto">
        <div className="mb-16 flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <div>
            <Reveal>
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">
                — The Journal
              </p>
            </Reveal>
            <Reveal delay={0.1}>
              <h2 className="mt-5 font-display text-5xl leading-[1.05] text-foreground md:text-6xl text-balance">
                Notes on healthy living.
              </h2>
            </Reveal>
          </div>
          <Reveal delay={0.2}>
            <Link to="/journal" className="link-gold text-sm font-medium text-foreground">
              Read the journal →
            </Link>
          </Reveal>
        </div>

        <Stagger className="grid grid-cols-1 gap-10 md:grid-cols-3">
          {posts.map((p) => (
            <StaggerItem key={p.title} className="group">
              <Link to="/journal" className="block">
                <div className="img-mask aspect-[5/6] bg-background">
                  <img src={p.img} alt={p.title} className="h-full w-full object-cover" loading="lazy" width={364} height={455} />
                </div>
                <div className="mt-6">
                  <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                    <span className="text-forest">{p.cat}</span>
                    <span className="h-px w-6 bg-border" />
                    <span>{p.read} read</span>
                  </div>
                  <h3 className="mt-4 font-display text-2xl leading-snug text-foreground transition-colors group-hover:text-forest md:text-3xl">
                    {p.title}
                  </h3>
                </div>
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

/* -------------------- NEWSLETTER -------------------- */

function Newsletter() {
  return (
    <section className="bg-background py-28 md:py-36">
      <div className="container-x mx-auto">
        <div className="relative overflow-hidden rounded-4xl border border-border bg-cream p-10 md:p-20">
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gold/20 blur-3xl" />
          <div className="absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-forest/10 blur-3xl" />
          <div className="relative mx-auto max-w-2xl text-center">
            <Reveal>
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">
                — The Community
              </p>
            </Reveal>
            <Reveal delay={0.1}>
              <h2 className="mt-5 font-display text-5xl leading-[1.05] text-foreground md:text-6xl text-balance">
                Stay inspired. <span className="italic text-forest">Stay healthy.</span>
              </h2>
            </Reveal>
            <Reveal delay={0.2}>
              <p className="mt-6 text-lg text-muted-foreground">
                Join the OROVA community for healthy recipes, wellness tips,
                exclusive launches and quiet moments of inspiration.
              </p>
            </Reveal>
            <Reveal delay={0.3}>
              <form
                onSubmit={(e) => e.preventDefault()}
                className="mx-auto mt-10 flex max-w-xl flex-col gap-3 rounded-full border border-border bg-background p-2 sm:flex-row"
              >
                <input
                  type="email"
                  required
                  placeholder="your@email.com"
                  className="flex-1 rounded-full bg-transparent px-5 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-full bg-foreground px-7 py-3 text-xs font-medium uppercase tracking-widest text-primary-foreground btn-lift"
                >
                  Subscribe
                </button>
              </form>
            </Reveal>
            <Reveal delay={0.4}>
              <p className="mt-4 text-xs text-muted-foreground">
                No noise. Just seasonal notes, once a month.
              </p>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}

/* -------------------- CONTACT BRIEF -------------------- */

function ContactBrief() {
  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: settingsApi.getSettings,
    staleTime: 60000,
  });
  const brand = resolveBrandIdentity(settings);

  const cards = [
    brand.supportEmail
      ? { title: "Write to us", body: brand.supportEmail, note: "Customer & Wholesale Support", href: `mailto:${brand.supportEmail}` }
      : null,
    brand.fullAddress
      ? { title: "Visit our home", body: brand.fullAddress, note: "Facility & Dispatch Center" }
      : null,
    brand.supportPhone
      ? { title: "Call the studio", body: brand.supportPhone, note: "Support & Order Desk", href: `tel:${brand.supportPhone}` }
      : null,
  ].filter(Boolean) as Array<{ title: string; body: string; note: string; href?: string }>;

  if (cards.length === 0) return null;

  return (
    <section className="bg-cream py-24">
      <div className="container-x mx-auto grid grid-cols-1 gap-10 md:grid-cols-3">
        {cards.map((c) => (
          <Reveal key={c.title} className="rounded-3xl border border-border bg-background p-8">
            <p className="text-[11px] uppercase tracking-[0.28em] text-forest">{c.title}</p>
            {c.href ? (
              <a href={c.href} className="mt-4 block font-display text-2xl text-foreground hover:text-gold break-all">
                {c.body}
              </a>
            ) : (
              <p className="mt-4 font-display text-2xl text-foreground">{c.body}</p>
            )}
            <p className="mt-2 text-sm text-muted-foreground">{c.note}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
