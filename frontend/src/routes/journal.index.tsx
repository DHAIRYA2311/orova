import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "@/lib/axios";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Reveal, Stagger, StaggerItem } from "@/components/site/Reveal";
import kitchen from "@/assets/lifestyle-kitchen.jpg";
import powders from "@/assets/collection-powders.jpg";
import herbs from "@/assets/collection-herbs.jpg";
import flakes from "@/assets/collection-flakes.jpg";
import farm from "@/assets/story-farm.jpg";
import { buildSeoHead } from "@/lib/seo";

export const Route = createFileRoute("/journal/")({
  component: JournalPage,
  head: () =>
    buildSeoHead({
      title: "Journal — Healthy Living & Recipe Guides | OROVA",
      description:
        "Recipes, wellness notes, dehydrated ingredient guides, and sustainability stories from the OROVA kitchen.",
      path: "/journal",
    }),
});

const posts = [
  { cat: "Healthy Living", title: "Small pantry, better habits: designing a mindful kitchen.", img: kitchen, size: "lg" },
  { cat: "Recipes", title: "Warm miso broth with dehydrated greens.", img: herbs, size: "md" },
  { cat: "Ingredient Guides", title: "The nutrition science behind gentle dehydration.", img: powders, size: "md" },
  { cat: "Wellness", title: "Morning rituals for a calmer, healthier week.", img: flakes, size: "md" },
  { cat: "Sustainability", title: "How we work with farms to reduce food waste.", img: farm, size: "md" },
  { cat: "Kitchen Tips", title: "Five ways to use vegetable powders every day.", img: powders, size: "md" },
];

function JournalPage() {
  const [activeCategory, setActiveCategory] = useState("All");

  const { data: categories } = useQuery({
    queryKey: ['public-journal-categories'],
    queryFn: async () => {
      const res = await axios.get('/api/public/journal/categories');
      return res.data;
    }
  });

  const { data: journalData, isLoading } = useQuery({
    queryKey: ['public-journals', activeCategory],
    queryFn: async () => {
      const res = await axios.get('/api/public/journal', {
        params: { category: activeCategory }
      });
      return res.data.data;
    }
  });

  const displayCategories = ["All", ...(categories?.map((c: any) => c.name) || [])];
  
  // Use mock posts if no journals are added yet or loading, for visual structure
  const displayPosts = journalData && journalData.length > 0 
    ? journalData.map((j: any) => ({
        cat: j.category?.name || "Uncategorized",
        title: j.title,
        img: j.featured_image || powders,
        slug: j.slug,
      }))
    : posts;

  return (
    <div className="bg-background">
      <Navbar />
      <main className="pt-32 md:pt-40">
        <section className="container-x mx-auto pb-16">
          <Reveal>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">— The Journal</p>
          </Reveal>
          <Reveal delay={0.1}>
            <h1 className="mt-5 max-w-3xl font-display text-6xl leading-[1] text-foreground md:text-8xl text-balance">
              Notes on <span className="italic text-forest">healthy living.</span>
            </h1>
          </Reveal>
        </section>

        <section className="container-x mx-auto flex flex-wrap gap-2 pb-12">
          {displayCategories.map((t, i) => (
            <button 
              key={t}
              onClick={() => setActiveCategory(t)}
              className={`rounded-full px-5 py-2 text-xs font-medium uppercase tracking-widest transition ${activeCategory === t ? "bg-foreground text-primary-foreground" : "border border-border text-foreground hover:border-gold"}`}
            >
              {t}
            </button>
          ))}
        </section>

        <section className="container-x mx-auto pb-28 min-h-[40vh]">
          {isLoading ? (
             <div className="flex justify-center items-center py-24">
                <img src="/logo-icon.png" alt="Loading..." className="w-16 h-16 animate-spin opacity-80 object-contain" />
             </div>
          ) : (
            <Stagger className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-3">
              {displayPosts.map((p: any, i: number) => (
                <StaggerItem key={p.title} className={`group ${i === 0 ? "md:col-span-2 md:row-span-2" : ""}`}>
                  <Link to={p.slug ? `/journal/${p.slug}` : "#"} className="block h-full">
                    <div className={`img-mask ${i === 0 ? "aspect-[16/11]" : "aspect-[5/6]"} bg-cream overflow-hidden`}>
                      <img src={p.img} alt={p.title} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" loading="lazy" />
                    </div>
                    <div className="mt-6">
                      <p className="text-[11px] uppercase tracking-[0.2em] text-forest">{p.cat}</p>
                      <h3 className={`mt-3 font-display leading-snug text-foreground transition-colors group-hover:text-forest ${i===0 ? "text-4xl md:text-5xl" : "text-2xl"}`}>
                        {p.title}
                      </h3>
                    </div>
                  </Link>
                </StaggerItem>
              ))}
            </Stagger>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
