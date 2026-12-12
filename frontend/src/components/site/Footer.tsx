import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { settingsApi } from "@/api/settings";
import { resolveBrandIdentity } from "@/lib/idFormatters";
import { Instagram, Twitter, Facebook, Youtube } from "lucide-react";

const cols = [
  {
    title: "Shop",
    links: [
      { label: "Vegetable Powders", href: "/shop" },
      { label: "Vegetable Flakes", href: "/shop" },
      { label: "Herbs & Seasonings", href: "/shop" },
      { label: "Best Sellers", href: "/shop" },
      { label: "Healthy Essentials", href: "/shop" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "Our Story", href: "/our-story" },
      { label: "Our Process", href: "/process" },
      { label: "Sustainability", href: "/journal" },
      { label: "Careers", href: "/contact" },
    ],
  },
  {
    title: "Help",
    links: [
      { label: "Contact", href: "/contact" },
      { label: "Shipping", href: "/terms-and-conditions" },
      { label: "Returns & Cancellation", href: "/terms-and-conditions" },
      { label: "Privacy Policy", href: "/privacy-policy" },
    ],
  },
  {
    title: "Journal",
    links: [
      { label: "Healthy Living", href: "/journal" },
      { label: "Recipes", href: "/journal" },
      { label: "Ingredient Guides", href: "/journal" },
      { label: "Wellness", href: "/journal" },
    ],
  },
];

import { NewsletterForm } from "@/components/site/NewsletterForm";

export function Footer() {
  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: settingsApi.getSettings,
    staleTime: 60000,
  });
  const brand = resolveBrandIdentity(settings);

  return (
    <>
      <NewsletterForm />
      <footer className="border-t border-border bg-cream">
        <div className="container-x mx-auto py-20">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-6">
          <div className="col-span-2 max-w-sm">
            <img src={brand.logoUrl} alt={brand.brandName} className="h-12 w-auto md:h-14 object-contain" />
            <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
              {brand.brandTagline ||
                "Nature preserved. Nutrition intact. Premium dehydrated foods for a healthier, more thoughtful kitchen."}
            </p>
            {(brand.supportEmail || brand.supportPhone) && (
              <div className="mt-4 space-y-1 text-xs text-muted-foreground">
                {brand.supportEmail && (
                  <a href={`mailto:${brand.supportEmail}`} className="block hover:text-forest">
                    {brand.supportEmail}
                  </a>
                )}
                {brand.supportPhone && (
                  <a href={`tel:${brand.supportPhone}`} className="block hover:text-forest">
                    {brand.supportPhone}
                  </a>
                )}
              </div>
            )}
            <div className="mt-8 flex gap-3">
              {[Instagram, Twitter, Facebook, Youtube].map((Icon, i) => (
                <a
                  key={i}
                  href="#"
                  aria-label="social"
                  className="grid h-10 w-10 place-items-center rounded-full border border-border bg-background text-foreground/70 transition hover:border-gold hover:text-gold"
                >
                  <Icon className="h-4 w-4" strokeWidth={1.5} />
                </a>
              ))}
            </div>
          </div>

          {cols.map((c) => (
            <div key={c.title}>
              <h4 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-foreground">
                {c.title}
              </h4>
              <ul className="mt-5 space-y-3">
                {c.links.map((l) => (
                  <li key={l.label}>
                    <Link
                      to={l.href}
                      className="text-sm text-muted-foreground transition-colors hover:text-forest"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-16 flex flex-col items-start justify-between gap-4 border-t border-border pt-8 md:flex-row md:items-center">
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} {brand.legalName}. Crafted with care for healthy living.
          </p>
          <div className="flex gap-6 text-xs text-muted-foreground">
            <Link to="/privacy-policy" className="link-gold">Privacy Policy</Link>
            <Link to="/terms-and-conditions" className="link-gold">Terms &amp; Conditions</Link>
          </div>
        </div>
      </div>
    </footer>
    </>
  );
}
