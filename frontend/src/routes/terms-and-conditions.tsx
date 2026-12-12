import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { settingsApi } from "@/api/settings";
import { resolveBrandIdentity } from "@/lib/idFormatters";
import { buildSeoHead } from "@/lib/seo";
import { FileText, Mail, Phone, MessageCircle, MapPin, AlertCircle } from "lucide-react";

export const Route = createFileRoute("/terms-and-conditions")({
  component: TermsAndConditionsPage,
  head: () =>
    buildSeoHead({
      title: "Terms & Conditions — OROVA",
      description:
        "Review OROVA's parcel ordering rules, prepaid payment terms, 24-hour cancellation window, strict no-return food policy, and Gujarat legal jurisdiction.",
      path: "/terms-and-conditions",
    }),
});

function TermsAndConditionsPage() {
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
              <FileText className="w-4 h-4" />
              <span>Terms of Service</span>
            </div>
            <h1 className="mt-4 font-display text-5xl md:text-6xl text-foreground leading-[1.05]">
              Terms &amp; Conditions
            </h1>
            <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
              Effective Date: December 12, 2026 &bull; Governing purchases, parcel bookings, and use of this website operated by <strong className="text-foreground">{entityName}</strong>.
            </p>
          </div>

          <div className="mt-10 space-y-10 text-sm md:text-[15px] leading-relaxed text-foreground/85">
            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">1. Acceptance &amp; Seller Identity</h2>
              <p>
                By accessing this website, placing an inquiry, or booking an order via WhatsApp or our storefront, you agree to be bound by these Terms &amp; Conditions. Products offered on this store are manufactured, packed, and sold by <strong className="text-foreground">{entityName}</strong>.
              </p>
              {(brand.gstin || brand.fssaiNumber) && (
                <div className="flex flex-wrap gap-3 text-xs pt-1">
                  {brand.fssaiNumber && (
                    <span className="px-3 py-1 rounded-full bg-cream border border-border font-mono">
                      FSSAI Lic: {brand.fssaiNumber}
                    </span>
                  )}
                  {brand.gstin && (
                    <span className="px-3 py-1 rounded-full bg-cream border border-border font-mono">
                      GSTIN: {brand.gstin}
                    </span>
                  )}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">2. Dehydrated Food Products &amp; Natural Variations</h2>
              <p>
                Our vegetables, fruit powders, flakes, and herbs are 100% natural with zero added preservatives, artificial colors, or synthetic fillers. Because we process real seasonal harvests, minor natural variations in color, aroma, or granulation may occur between batches. Customers are responsible for checking listed ingredients and allergen information and storing pouches sealed in a cool, dry place away from moisture.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">3. Orders, Payments &amp; No Cash on Delivery (COD)</h2>
              <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
                <li>
                  <strong className="text-foreground">Parcel-Only Dispatch (No COD):</strong> All orders are dispatched via parcel delivery services without Cash on Delivery (COD) collection. Cash on Delivery is not supported.
                </li>
                <li>
                  <strong className="text-foreground">WhatsApp &amp; Prepaid Booking:</strong> When direct online checkout is paused, orders are booked and confirmed directly via our official WhatsApp number ({brand.whatsappNumber || brand.supportPhone || "listed in Contact"}) or via prepaid UPI verification when online checkout is active. Orders are processed only after payment/booking confirmation.
                </li>
                <li>
                  <strong className="text-foreground">Pricing &amp; Taxes:</strong> All prices are listed in Indian Rupees (INR) with applicable GST shown on official invoices. We reserve the right to correct obvious typographical or pricing errors prior to dispatch.
                </li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">4. Order Cancellation Policy (24-Hour Window)</h2>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs md:text-sm text-emerald-950">
                <strong className="block mb-1">Free Cancellation Within 24 Hours</strong>
                You may request a free cancellation within <strong>24 hours of placing your order</strong> by contacting us on{" "}
                {brand.whatsappNumber ? `WhatsApp (${brand.whatsappNumber})` : "our official WhatsApp"} or{" "}
                {brand.supportEmail ? `email (${brand.supportEmail})` : "support email"} with your Order ID. Once the 24-hour window has elapsed or the parcel has been dispatched, cancellations cannot be accepted. Approved pre-dispatch cancellations on prepaid orders are refunded to the original payment source within 5–7 business days.
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">5. Strict No-Return &amp; No-Refund Policy</h2>
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 flex items-start gap-3 text-xs md:text-sm text-amber-950">
                <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <strong className="block mb-1">Food Safety &amp; Hygiene Policy</strong>
                  Because OROVA sells consumable dehydrated food products, we enforce a <strong>strict no-return and no-refund policy</strong> once an order is delivered or outside the 24-hour free cancellation window. Opened, used, or delivered food pouches cannot be returned or restocked under food safety standards.
                </div>
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">6. Shipping &amp; Delivery</h2>
              <p>
                Serviceability and shipping charges depend on your delivery PIN code and courier coverage. Estimated delivery timelines are indicative only; we are not liable for courier transit delays caused by weather, regional disruptions, strikes, or incomplete/incorrect shipping addresses provided by the customer.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">7. Acceptable Use &amp; Intellectual Property</h2>
              <p>
                All brand names, product photography, batch designs, text, and trademarks displayed on this site belong to {entityName}. Automated scraping, fake order placement, abuse of coupon codes, or attempts to bypass website security controls are strictly prohibited and may result in permanent IP blocking and legal action.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">8. Limitation of Liability</h2>
              <p>
                To the fullest extent permitted by law, {entityName} shall not be liable for any indirect, incidental, or consequential damages arising out of website use, courier delays, or improper product storage after delivery. Our maximum aggregate liability for any order shall not exceed the actual amount paid by you for that specific order.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-2xl md:text-3xl text-foreground">9. Governing Law &amp; Jurisdiction</h2>
              <p>
                These Terms &amp; Conditions are governed by and construed in accordance with the laws of <strong className="text-foreground">India</strong>. Any disputes arising out of or relating to this website or parcel orders shall be subject to the exclusive jurisdiction of the competent courts in <strong className="text-foreground">Ahmedabad / Surat, Gujarat, India</strong>.
              </p>
            </section>

            {/* Dynamic Contact Card strictly from Settings */}
            <section className="rounded-3xl border border-border bg-cream p-6 md:p-8 space-y-4">
              <h2 className="font-display text-2xl text-foreground">10. Customer Support &amp; Cancellations Contact</h2>
              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                {brand.supportEmail && (
                  <div className="flex items-start gap-2.5">
                    <Mail className="w-4 h-4 text-forest shrink-0 mt-0.5" />
                    <div>
                      <span className="text-muted-foreground block">Email</span>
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
                <Link to="/privacy-policy" className="font-semibold text-forest hover:underline">
                  Read Privacy Policy →
                </Link>
                <Link to="/shop" className="font-semibold text-foreground hover:text-forest hover:underline">
                  Back to Shop →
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
