import { createFileRoute, Link } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Reveal } from "@/components/site/Reveal";
import kitchen from "@/assets/lifestyle-kitchen.jpg";
import farm from "@/assets/story-farm.jpg";
import { buildSeoHead } from "@/lib/seo";

export const Route = createFileRoute("/our-story")({
  component: StoryPage,
  head: () =>
    buildSeoHead({
      title: "Our Story — From Farm to Kitchen | OROVA",
      description:
        "OROVA transforms nature's finest farm-fresh ingredients into pure, preservative-free dehydrated foods preserving authentic flavor and nutrition.",
      path: "/our-story",
    }),
});

function StoryPage() {
  return (
    <div className="bg-background">
      <Navbar />
      <main className="pt-32 md:pt-40">
        <section className="container-x mx-auto pb-24">
          <Reveal>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">— Our Story</p>
          </Reveal>
          <Reveal delay={0.1}>
            <h1 className="mt-5 max-w-4xl font-display text-6xl leading-[1] text-foreground md:text-8xl text-balance">
              Inspired by <span className="italic text-forest">nature.</span>
              Crafted for modern living.
            </h1>
          </Reveal>
        </section>

        <section className="img-mask container-x mx-auto aspect-[16/9] w-full max-w-none overflow-hidden">
          <img src={farm} alt="" className="h-full w-full object-cover" loading="lazy" />
        </section>

        <section className="container-x mx-auto grid grid-cols-1 gap-16 py-28 md:grid-cols-2 md:py-36">
          <Reveal>
            <h2 className="font-display text-4xl leading-tight text-foreground md:text-5xl">
              A belief that better ingredients make better lives.
            </h2>
          </Reveal>
          <div className="space-y-6 text-lg leading-relaxed text-muted-foreground">
            <Reveal delay={0.1}>
              <p>
                OROVA began with a simple question: why should everyday cooking
                compromise on nutrition or taste? We searched for pantry
                essentials that felt honest — and when we couldn't find them,
                we made our own.
              </p>
            </Reveal>
            <Reveal delay={0.2}>
              <p>
                Today, we partner with farms we know by name, work in small
                batches, and treat every ingredient with the patience it
                deserves. Nothing artificial. Nothing rushed.
              </p>
            </Reveal>
            <Reveal delay={0.3}>
              <p>
                Just quiet, considered food — for people who care what goes
                into their kitchen.
              </p>
            </Reveal>
          </div>
        </section>

        <section className="bg-cream py-28">
          <div className="container-x mx-auto grid grid-cols-1 items-center gap-16 lg:grid-cols-2">
            <Reveal className="img-mask aspect-[4/5]">
              <img src={kitchen} alt="" className="h-full w-full object-cover" loading="lazy" />
            </Reveal>
            <div>
              <Reveal><p className="text-[11px] uppercase tracking-[0.28em] text-forest">— Our Values</p></Reveal>
              <Reveal delay={0.1}>
                <h2 className="mt-5 font-display text-5xl leading-[1.05] text-foreground md:text-6xl">
                  Purity. Craft. Longevity.
                </h2>
              </Reveal>
              <div className="mt-10 space-y-6">
                {[
                  { k: "Purity", v: "Nothing added, nothing hidden. Whole ingredients, honestly labeled." },
                  { k: "Craft", v: "Small batches, hand-inspected, gently dried. Time is our secret ingredient." },
                  { k: "Longevity", v: "Products that last on your shelf and leave less behind on the planet." },
                ].map((v) => (
                  <Reveal key={v.k} className="border-t border-border pt-6">
                    <p className="font-display text-2xl text-foreground">{v.k}</p>
                    <p className="mt-2 text-muted-foreground">{v.v}</p>
                  </Reveal>
                ))}
              </div>
              <Reveal delay={0.4}>
                <Link to="/process" className="mt-10 inline-flex rounded-full bg-foreground px-7 py-4 text-sm text-primary-foreground btn-lift">
                  See our process
                </Link>
              </Reveal>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
