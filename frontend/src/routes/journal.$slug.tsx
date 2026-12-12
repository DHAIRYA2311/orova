import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import axios from "@/lib/axios";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Reveal } from "@/components/site/Reveal";
import { ArrowLeft, Clock } from "lucide-react";
import { buildSeoHead } from "@/lib/seo";

export const Route = createFileRoute("/journal/$slug")({
  head: ({ params }) =>
    buildSeoHead({
      title: `${params.slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())} — Journal | OROVA`,
      description: "Read stories, recipes, and wellness insights from the OROVA kitchen.",
      path: `/journal/${params.slug}`,
      type: "article",
    }),
  component: JournalArticlePage,
});

function JournalArticlePage() {
  const { slug } = Route.useParams();

  const { data: article, isLoading } = useQuery({
    queryKey: ['public-journal', slug],
    queryFn: async () => {
      const res = await axios.get(`/api/public/journal/${slug}`);
      return res.data;
    }
  });

  if (isLoading) {
    return (
      <div className="bg-background min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 flex justify-center items-center py-24">
          <img src="/logo-icon.png" alt="Loading..." className="w-16 h-16 animate-spin opacity-80 object-contain" />
        </main>
        <Footer />
      </div>
    );
  }

  if (!article) {
    return (
      <div className="bg-background min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 pt-40 container-x mx-auto text-center">
          <h1 className="text-4xl font-display mb-4">Article Not Found</h1>
          <Link to="/journal" className="text-forest hover:underline">
            ← Back to Journal
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  const publishDate = new Date(article.published_at).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });

  return (
    <div className="bg-background min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 pt-32 md:pt-40">
        <article className="container-x mx-auto pb-28 max-w-4xl">
          <Reveal>
            <div className="mb-8">
              <Link to="/journal" className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-forest transition-colors uppercase tracking-widest mb-6">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Journal
              </Link>
              
              <div className="flex items-center gap-4 text-xs font-semibold uppercase tracking-[0.2em] text-forest mb-4">
                <span>{article.category?.name || "Uncategorized"}</span>
                {article.reading_time > 0 && (
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Clock className="w-3 h-3" />
                    {article.reading_time} min read
                  </span>
                )}
              </div>
              
              <h1 className="font-display text-4xl md:text-6xl lg:text-7xl leading-tight text-foreground text-balance">
                {article.title}
              </h1>
              
              <div className="mt-6 flex items-center gap-4 text-sm text-muted-foreground">
                {article.author && <span>By <strong className="text-foreground">{article.author}</strong></span>}
                {article.author && <span>•</span>}
                <span>{publishDate}</span>
              </div>
            </div>
          </Reveal>

          {article.featured_image && (
            <Reveal delay={0.1}>
              <div className="w-full aspect-video md:aspect-[21/9] bg-cream overflow-hidden rounded-xl mb-12">
                <img 
                  src={article.featured_image} 
                  alt={article.title} 
                  className="w-full h-full object-cover" 
                />
              </div>
            </Reveal>
          )}

          <Reveal delay={0.2}>
            {/* 
              Render HTML from Quill.
              We use prose classes (Tailwind Typography) to style the rich text nicely. 
            */}
            <div 
              className="prose prose-lg max-w-none prose-headings:font-display prose-headings:font-normal prose-a:text-forest hover:prose-a:text-gold prose-img:rounded-xl"
              dangerouslySetInnerHTML={{ __html: article.content }} 
            />
            
            {article.tags && article.tags.length > 0 && (
              <div className="mt-16 pt-8 border-t border-border">
                <h4 className="text-xs uppercase tracking-widest text-muted-foreground mb-4">Tagged in</h4>
                <div className="flex flex-wrap gap-2">
                  {article.tags.map((tag: any) => (
                    <span key={tag.id} className="px-3 py-1 bg-cream rounded-full text-xs font-medium text-foreground">
                      {tag.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </Reveal>
        </article>
      </main>
      <Footer />
    </div>
  );
}
