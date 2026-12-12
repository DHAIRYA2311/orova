import { createFileRoute } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Reveal, Stagger, StaggerItem } from "@/components/site/Reveal";
import { buildSeoHead } from "@/lib/seo";

export const Route = createFileRoute("/process")({
  component: ProcessPage,
  head: () =>
    buildSeoHead({
      title: "Our Dehydration Process — Zero Preservatives | OROVA",
      description:
        "Six deliberate steps turn seasonal harvests into pure, nutrient-preserved OROVA dehydrated pantry essentials.",
      path: "/process",
    }),
});

const steps = [
  { title: "Carefully Sourced", desc: "We work with a small circle of farms selected for soil, season and shared values." },
  { title: "Cleaned & Prepared", desc: "Ingredients are hand-inspected, washed and portioned with precision." },
  { title: "Gentle Dehydration", desc: "Low-heat drying preserves color, aroma and delicate nutrients." },
  { title: "Quality Tested", desc: "Every batch tasted, tested and approved before it earns our label." },
  { title: "Hygienically Packed", desc: "Sealed in airtight, light-safe packaging designed for pantry longevity." },
  { title: "Delivered Fresh", desc: "Shipped directly from our facility — never sitting on distant shelves." },
];

function ProcessPage() {
  return (
    <div className="bg-background">
      <Navbar />
      <main className="pt-32 md:pt-40">
        <section className="container-x mx-auto pb-24">
          <Reveal>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">— The Process</p>
          </Reveal>
          <Reveal delay={0.1}>
            <h1 className="mt-5 max-w-3xl font-display text-6xl leading-[1] text-foreground md:text-8xl text-balance">
              From nature <span className="italic text-forest">to your kitchen.</span>
            </h1>
          </Reveal>
        </section>

        <section className="container-x mx-auto pb-28">
          <Stagger className="grid grid-cols-1 gap-px overflow-hidden rounded-3xl border border-border bg-border md:grid-cols-2 lg:grid-cols-3">
            {steps.map((s, i) => (
              <StaggerItem key={s.title} className="bg-background p-10">
                <p className="font-display text-6xl text-gold/40">{String(i + 1).padStart(2, "0")}</p>
                <h3 className="mt-4 font-display text-3xl text-foreground">{s.title}</h3>
                <p className="mt-3 text-muted-foreground">{s.desc}</p>
              </StaggerItem>
            ))}
          </Stagger>
        </section>
      </main>
      <Footer />
    </div>
  );
}
