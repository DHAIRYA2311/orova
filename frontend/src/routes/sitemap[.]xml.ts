import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { publicApi } from "@/api/public";

interface SitemapEntry {
  path: string;
  changefreq?: "daily" | "weekly" | "monthly" | "yearly";
  priority?: string;
  lastmod?: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const BASE_URL = `${url.protocol}//${url.host}`;

          const entries: SitemapEntry[] = [
            { path: "/", changefreq: "daily", priority: "1.0" },
            { path: "/shop", changefreq: "daily", priority: "0.9" },
            { path: "/our-story", changefreq: "monthly", priority: "0.7" },
            { path: "/process", changefreq: "monthly", priority: "0.7" },
            { path: "/journal", changefreq: "weekly", priority: "0.8" },
            { path: "/contact", changefreq: "monthly", priority: "0.6" },
            { path: "/privacy-policy", changefreq: "yearly", priority: "0.4" },
            { path: "/terms-and-conditions", changefreq: "yearly", priority: "0.4" },
          ];

          // Fetch published products (use slug first, never variant SKU)
          try {
            const rawProducts: any = await publicApi.getProducts({ per_page: 200 });
            const products = Array.isArray(rawProducts)
              ? rawProducts
              : rawProducts?.data || [];

            products.forEach((product: any) => {
              const identifier = product.slug || String(product.id);
              if (!identifier) return;
              entries.push({
                path: `/products/${identifier}`,
                changefreq: "weekly",
                priority: "0.85",
                lastmod: product.updated_at
                  ? new Date(product.updated_at).toISOString()
                  : undefined,
              });
            });
          } catch {
            // Keep static routes even if catalog API is temporarily unavailable
          }

          // Fetch active collections
          try {
            const rawCollections: any = await publicApi.getCollections();
            const collections = Array.isArray(rawCollections)
              ? rawCollections
              : rawCollections?.data || [];

            collections.forEach((collection: any) => {
              if (!collection.slug) return;
              entries.push({
                path: `/collections/${collection.slug}`,
                changefreq: "weekly",
                priority: "0.8",
                lastmod: collection.updated_at
                  ? new Date(collection.updated_at).toISOString()
                  : undefined,
              });
            });
          } catch {
            // Optional
          }

          const urls = entries.map((e) => {
            const lastmodTag = e.lastmod ? `\n    <lastmod>${escapeXml(e.lastmod)}</lastmod>` : "";
            return `  <url>\n    <loc>${escapeXml(`${BASE_URL}${e.path}`)}</loc>\n    <changefreq>${e.changefreq || "weekly"}</changefreq>\n    <priority>${e.priority || "0.7"}</priority>${lastmodTag}\n  </url>`;
          });

          const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`;

          return new Response(xml, {
            headers: {
              "Content-Type": "application/xml; charset=utf-8",
              "Cache-Control": "public, max-age=1800",
            },
          });
        } catch (error) {
          console.error("Failed to generate sitemap:", error);
          return new Response("Internal Server Error", { status: 500 });
        }
      },
    },
  },
});
