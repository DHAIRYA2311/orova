import { createFileRoute } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { NewsletterForm } from "@/components/site/NewsletterForm";
import { buildSeoHead } from "@/lib/seo";

export const Route = createFileRoute("/collections/$id")({
  head: ({ params }) =>
    buildSeoHead({
      title: `${params.id.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())} Collection — OROVA`,
      description: `Explore the curated ${params.id.replace(/-/g, " ")} collection of pure dehydrated foods by OROVA.`,
      path: `/collections/${params.id}`,
    }),
  component: CollectionPage,
});

function CollectionPage() {
  const { id } = Route.useParams();

  return (
    <div className="bg-background min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center pt-32 md:pt-40 pb-20">
        <div className="container-x mx-auto text-center max-w-3xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">— Collection View</p>
          <h1 className="mt-5 font-display text-4xl leading-[1.02] text-foreground md:text-5xl text-balance">
            Collection: {id}
          </h1>
          <p className="mt-6 text-lg text-muted-foreground whitespace-pre-wrap">
            This collection is coming soon. Subscribe to be notified!
          </p>
          <NewsletterForm variant="minimal" className="mt-8" />
        </div>
      </main>
      <Footer />
    </div>
  );
}
