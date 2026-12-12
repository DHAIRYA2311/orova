import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { settingsApi } from "@/api/settings";
import { resolveBrandIdentity } from "@/lib/idFormatters";
import { buildSeoHead } from "@/lib/seo";
import { ShieldCheck, Mail, Phone, MapPin, MessageCircle } from "lucide-react";

export const Route = createFileRoute("/privacy-policy")({
  component: PrivacyPolicyPage,
  head: () =>
    buildSeoHead({
      title: "Privacy Policy — OROVA",
      description:
        "Learn how OROVA collects, protects, and uses order details, WhatsApp/email communications, and storefront analytics.",
      path: "/privacy-policy",
    }),
});

function PrivacyPolicyPage() {
  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: settingsApi.getSettings,
    staleTime: 60000,
  });
  const brand = resolveBrandIdentity(settings);
  const entityName = brand.legalName || brand.brandName || "OROVA";

  return (
    <div className="bg-background min-h-screen flex flex-col">
      <Navbar />

      <main className="flex-1 pt-32 md:pt-40 pb-24">
        <div className="container-x mx-auto max-w-4xl">
          {/* Header */}
          <div className="pb-10 border-b border-border">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">
              <ShieldCheck className="w-4 h-4" />
              <span>Legal &amp; Privacy</span>
            </div>
            <h1 className="mt-4 font-display text-5xl md:text-6xl text-foreground leading-[1.05]">
              Privacy Policy
            </h1>
            <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
              Effective Date: December 12, 2026 &bull; Applies to all storefront visits, parcel bookings, customer accounts, and communications operated by <strong className="text-foreground">{entityName}</strong>.
            </p>
          </div>

          {/* Content Sections */}
          <div className="mt-10 space-y-10 text-sm md:text-[15px] leading-relaxed text-foreground/85">
            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">1. Overview &amp; Commitment</h2>
              <p>
                {entityName} (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;us&rdquo;) respects your privacy and handles personal information strictly for fulfilling dehydrated food parcel orders, providing customer support, and keeping our storefront reliable and secure. We never sell or rent your personal contact information to third-party advertisers or data brokers.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">2. Information We Collect</h2>
              <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
                <li>
                  <strong className="text-foreground">Order &amp; Parcel Delivery Details:</strong> Your full name, email address, phone/WhatsApp number, shipping address, city, state, and Indian PIN code required to calculate delivery serviceability and ship parcels.
                </li>
                <li>
                  <strong className="text-foreground">Account &amp; Authentication Information:</strong> If you register or sign in (including via Google Sign-In when chosen by you), we store your name, email, encrypted password hash, customer identifier, and active authentication tokens.
                </li>
                <li>
                  <strong className="text-foreground">Payment Verification Records:</strong> For prepaid UPI QR or WhatsApp-assisted parcel bookings, we record payment status and submitted UPI Transaction / UTR references. We do not store debit/credit card numbers, CVVs, or UPI PINs.
                </li>
                <li>
                  <strong className="text-foreground">WhatsApp, Email &amp; Contact Messages:</strong> Messages, wholesale inquiries, product reviews, and order notes you voluntarily send to us via contact forms, email, or WhatsApp.
                </li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">3. Storefront Storage, Cookies &amp; Visitor Telemetry</h2>
              <p>
                Our website uses browser storage and lightweight first-party diagnostics solely to power shopping functionality and site stability:
              </p>
              <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
                <li>
                  <strong className="text-foreground">Shopping Cart, Wishlist &amp; Session Storage:</strong> Keys such as <code className="text-xs bg-cream px-1.5 py-0.5 rounded border border-border">orova_cart</code>, <code className="text-xs bg-cream px-1.5 py-0.5 rounded border border-border">orova_wishlist</code>, and login session tokens preserve your selected items and signed-in state.
                </li>
                <li>
                  <strong className="text-foreground">Visitor Telemetry &amp; Error Diagnostics:</strong> When you browse public storefront pages, we record visited paths, session duration, device/browser category, IP address, and technical page errors (such as 404s or script crashes) so our team can fix broken links, prevent abuse, and improve page loading speed.
                </li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">4. How We Use Your Information</h2>
              <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
                <li>Process, verify, pack, invoice, and ship your parcel orders across serviceable Indian PIN codes.</li>
                <li>Coordinate order confirmation, cancellation requests, and delivery updates via WhatsApp, phone, or transactional emails (welcome notices, order placement receipts, order confirmations, and post-delivery review invitations).</li>
                <li>Protect the platform against brute-force login abuse, automated spam, and unauthorized access through our Security Panel firewall.</li>
                <li>Maintain GST tax invoices, FSSAI food batch traceability, and accounting records as required under Indian law.</li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">5. Data Sharing &amp; Service Providers</h2>
              <p>
                We share personal details only when strictly necessary to operate your order or comply with law:
              </p>
              <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
                <li>
                  <strong className="text-foreground">Parcel &amp; Courier Partners:</strong> Delivery name, address, PIN code, and phone number printed on shipping slips for dispatch.
                </li>
                <li>
                  <strong className="text-foreground">Communication &amp; Auth Infrastructure:</strong> Configured email SMTP providers for order notifications and Google OAuth only when you choose Google Sign-In.
                </li>
                <li>
                  <strong className="text-foreground">Legal Compliance:</strong> Regulatory or tax disclosures when required under applicable Indian statutes.
                </li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">6. Security, Retention &amp; Your Rights</h2>
              <p>
                Access to customer records and portal controls is protected via role-based access controls, hashed passwords, token idle timeouts, and audit logging. You may request access to, correction of, or deletion of your personal account details at any time by contacting us (subject to mandatory invoice/tax retention periods).
              </p>
            </section>

            {/* Dynamic Grievance / Contact Card strictly from Settings */}
            <section className="rounded-3xl border border-border bg-cream p-6 md:p-8 space-y-4">
              <h2 className="font-display text-2xl text-foreground">7. Privacy &amp; Grievance Contact</h2>
              <p className="text-xs md:text-sm text-muted-foreground">
                For any privacy questions, data removal requests, or concerns, please reach out directly to <strong className="text-foreground">{entityName}</strong>:
              </p>
              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                {brand.supportEmail && (
                  <div className="flex items-start gap-2.5">
                    <Mail className="w-4 h-4 text-forest shrink-0 mt-0.5" />
                    <div>
                      <span className="text-muted-foreground block">Support Email</span>
                      <a href={`mailto:${brand.supportEmail}`} className="font-semibold text-foreground hover:text-forest">
                        {brand.supportEmail}
                      </a>
                    </div>
                  </div>
                )}
                {brand.supportPhone && (
                  <div className="flex items-start gap-2.5">
                    <Phone className="w-4 h-4 text-forest shrink-0 mt-0.5" />
                    <div>
                      <span className="text-muted-foreground block">Phone</span>
                      <a href={`tel:${brand.supportPhone}`} className="font-semibold text-foreground hover:text-forest">
                        {brand.supportPhone}
                      </a>
                    </div>
                  </div>
                )}
                {brand.whatsappNumber && (
                  <div className="flex items-start gap-2.5">
                    <MessageCircle className="w-4 h-4 text-forest shrink-0 mt-0.5" />
                    <div>
                      <span className="text-muted-foreground block">WhatsApp</span>
                      <span className="font-semibold text-foreground">{brand.whatsappNumber}</span>
                    </div>
                  </div>
                )}
                {brand.fullAddress && (
                  <div className="flex items-start gap-2.5 sm:col-span-2">
                    <MapPin className="w-4 h-4 text-forest shrink-0 mt-0.5" />
                    <div>
                      <span className="text-muted-foreground block">Facility Address</span>
                      <span className="font-semibold text-foreground">{brand.fullAddress}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-border/70 flex flex-wrap gap-4 text-xs">
                <Link to="/terms-and-conditions" className="font-semibold text-forest hover:underline">
                  Read Terms &amp; Conditions →
                </Link>
                <Link to="/contact" className="font-semibold text-foreground hover:text-forest hover:underline">
                  Contact Us →
                </Link>
              </div>
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
