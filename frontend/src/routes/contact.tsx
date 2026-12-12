import { createFileRoute } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Reveal } from "@/components/site/Reveal";
import { Mail, Phone, MapPin, Instagram, Twitter, Facebook, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import axios from "@/lib/axios";
import { settingsApi } from "@/api/settings";
import { resolveBrandIdentity } from "@/lib/idFormatters";
import { toast } from "sonner";
import { buildSeoHead } from "@/lib/seo";

export const Route = createFileRoute("/contact")({
  component: ContactPage,
  head: () =>
    buildSeoHead({
      title: "Contact Us — Wholesale & Customer Care | OROVA",
      description:
        "Reach out to OROVA for customer support, order inquiries, or bulk & wholesale dehydrated ingredient partnerships.",
      path: "/contact",
    }),
});

interface ContactForm {
  first_name: string;
  last_name?: string;
  email: string;
  subject?: string;
  message: string;
}

function ContactPage() {
  const { register, handleSubmit, reset, formState: { errors } } = useForm<ContactForm>();

  const { data: settingsData } = useQuery({
    queryKey: ["settings"],
    queryFn: settingsApi.getSettings,
    staleTime: 60000,
  });
  const brand = resolveBrandIdentity(settingsData);

  const contactCards = [
    brand.supportEmail
      ? { Icon: Mail, label: "Email", value: brand.supportEmail, href: `mailto:${brand.supportEmail}` }
      : null,
    brand.supportPhone
      ? { Icon: Phone, label: "Phone", value: brand.supportPhone, href: `tel:${brand.supportPhone}` }
      : null,
    brand.fullAddress
      ? { Icon: MapPin, label: "Facility / Studio", value: brand.fullAddress }
      : null,
  ].filter(Boolean) as Array<{ Icon: any; label: string; value: string; href?: string }>;
  
  const submitMutation = useMutation({
    mutationFn: async (data: ContactForm) => {
      const response = await axios.post('/api/public/enquiries', data);
      return response.data;
    },
    onSuccess: () => {
      toast.success("Message sent successfully!");
      reset();
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || "Failed to send message. Please try again.");
    }
  });

  const onSubmit = (data: ContactForm) => {
    submitMutation.mutate(data);
  };

  return (
    <div className="bg-background">
      <Navbar />
      <main className="pt-32 md:pt-40">
        <section className="container-x mx-auto pb-16">
          <Reveal><p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-forest">— Contact</p></Reveal>
          <Reveal delay={0.1}>
            <h1 className="mt-5 max-w-3xl font-display text-6xl leading-[1] text-foreground md:text-8xl text-balance">
              Let's <span className="italic text-forest">talk.</span>
            </h1>
          </Reveal>
          <Reveal delay={0.2}>
            <p className="mt-6 max-w-xl text-lg text-muted-foreground">
              Whether it's a question, an idea, or a partnership — we'd love to hear from you.
            </p>
          </Reveal>
        </section>

        <section className="container-x mx-auto grid grid-cols-1 gap-10 pb-28 lg:grid-cols-5">
          <Reveal className="lg:col-span-3 rounded-3xl border border-border bg-cream p-8 md:p-12">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div>
                  <label className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">First name <span className="text-red-500">*</span></label>
                  <input {...register("first_name", { required: "First name is required" })} type="text" className="mt-2 w-full rounded-full border border-border bg-background px-5 py-3 text-foreground focus:border-gold focus:outline-none" />
                  {errors.first_name && <p className="text-red-500 text-xs mt-1">{errors.first_name.message}</p>}
                </div>
                <div>
                  <label className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Last name</label>
                  <input {...register("last_name")} type="text" className="mt-2 w-full rounded-full border border-border bg-background px-5 py-3 text-foreground focus:border-gold focus:outline-none" />
                </div>
              </div>
              
              <div>
                <label className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Email <span className="text-red-500">*</span></label>
                <input {...register("email", { required: "Email is required", pattern: { value: /^\S+@\S+$/i, message: "Invalid email" } })} type="email" className="mt-2 w-full rounded-full border border-border bg-background px-5 py-3 text-foreground focus:border-gold focus:outline-none" />
                {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email.message}</p>}
              </div>

              <div>
                <label className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Subject</label>
                <input {...register("subject")} type="text" className="mt-2 w-full rounded-full border border-border bg-background px-5 py-3 text-foreground focus:border-gold focus:outline-none" />
              </div>

              <div>
                <label className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Message <span className="text-red-500">*</span></label>
                <textarea {...register("message", { required: "Message is required" })} rows={5} className="mt-2 w-full resize-none rounded-2xl border border-border bg-background px-5 py-4 text-foreground focus:border-gold focus:outline-none" />
                {errors.message && <p className="text-red-500 text-xs mt-1">{errors.message.message}</p>}
              </div>

              <button 
                type="submit" 
                disabled={submitMutation.isPending}
                className="w-full rounded-full bg-foreground flex items-center justify-center py-4 text-xs font-medium uppercase tracking-widest text-primary-foreground btn-lift disabled:opacity-50"
              >
                {submitMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send Message"}
              </button>
            </form>
          </Reveal>

          <div className="space-y-4 lg:col-span-2">
            {contactCards.map((c) => (
              <Reveal key={c.label} className="flex items-start gap-5 rounded-3xl border border-border bg-background p-6">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-cream text-forest">
                  <c.Icon className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{c.label}</p>
                  {c.href ? (
                    <a href={c.href} className="mt-1 block font-display text-xl text-foreground hover:text-gold break-all">
                      {c.value}
                    </a>
                  ) : (
                    <p className="mt-1 font-display text-xl text-foreground">{c.value}</p>
                  )}
                </div>
              </Reveal>
            ))}

            <Reveal className="rounded-3xl border border-border bg-background p-6">
              <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Follow</p>
              <div className="mt-4 flex gap-3">
                {[Instagram, Twitter, Facebook].map((Icon, i) => (
                  <a key={i} href="#" className="grid h-11 w-11 place-items-center rounded-full border border-border text-foreground/70 transition hover:border-gold hover:text-gold">
                    <Icon className="h-4 w-4" strokeWidth={1.5} />
                  </a>
                ))}
              </div>
            </Reveal>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
