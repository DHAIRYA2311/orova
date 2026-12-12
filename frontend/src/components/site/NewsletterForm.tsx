import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { publicApi } from "@/api/public";
import { toast } from "sonner";
import { Loader2, Mail, CheckCircle } from "lucide-react";
import { Reveal } from "@/components/site/Reveal";
import { motion, AnimatePresence } from "motion/react";

interface NewsletterProps {
  className?: string;
  variant?: "default" | "minimal";
}

export function NewsletterForm({ className = "", variant = "default" }: NewsletterProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);

  const subscribeMutation = useMutation({
    mutationFn: publicApi.subscribe,
    onSuccess: () => {
      toast.success("Thank you for subscribing! We'll be in touch soon.");
      setName("");
      setEmail("");
      setIsSuccess(true);
    },
    onError: (error: any) => {
      const msg = error?.response?.data?.message || "Failed to subscribe. Please try again.";
      toast.error(msg);
    }
  });

  useEffect(() => {
    let timeout: NodeJS.Timeout;
    if (isSuccess) {
      timeout = setTimeout(() => {
        setIsSuccess(false);
        subscribeMutation.reset();
      }, 5000);
    }
    return () => clearTimeout(timeout);
  }, [isSuccess]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      toast.error("Please enter your email address.");
      return;
    }
    subscribeMutation.mutate({ name, email });
  };

  if (variant === "minimal") {
    return (
      <div className={`mx-auto w-full max-w-sm ${className}`}>
        <AnimatePresence mode="wait">
          {isSuccess ? (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex h-[104px] flex-col items-center justify-center gap-2 rounded-xl bg-forest/5 p-4 text-forest"
            >
              <CheckCircle className="h-6 w-6" />
              <p className="text-sm font-medium">You're on the list!</p>
            </motion.div>
          ) : (
            <motion.form
              key="form"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onSubmit={handleSubmit}
              className="flex w-full flex-col gap-3"
            >
              <input
                type="text"
                placeholder="Name (optional)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-12 rounded-none border border-border bg-background px-4 text-sm outline-none transition focus:border-gold disabled:opacity-50"
                disabled={subscribeMutation.isPending}
              />
              <div className="flex w-full gap-2">
                <input
                  type="email"
                  placeholder="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-12 flex-1 rounded-none border border-border bg-background px-4 text-sm outline-none transition focus:border-gold disabled:opacity-50"
                  disabled={subscribeMutation.isPending}
                  required
                />
                <button
                  type="submit"
                  disabled={subscribeMutation.isPending}
                  className="flex h-12 items-center justify-center bg-foreground px-6 text-xs font-semibold uppercase tracking-widest text-primary-foreground transition hover:bg-forest disabled:opacity-50"
                >
                  {subscribeMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Join"}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <section className={`border-y border-border bg-cream py-24 ${className}`}>
      <div className="container-x mx-auto max-w-3xl text-center">
        <Reveal>
          <Mail className="mx-auto h-8 w-8 text-gold" strokeWidth={1.5} />
        </Reveal>
        <Reveal delay={0.1}>
          <h2 className="mt-6 font-display text-4xl text-foreground md:text-5xl">Join the inner circle</h2>
        </Reveal>
        <Reveal delay={0.2}>
          <p className="mt-4 text-lg text-muted-foreground">
            Sign up for updates on our launch, exclusive offers, and early access to premium dehydrated foods.
          </p>
        </Reveal>
        
        <Reveal delay={0.3}>
          <div className="mx-auto mt-10 w-full max-w-md h-[104px]">
            <AnimatePresence mode="wait">
              {isSuccess ? (
                <motion.div
                  key="success"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex h-full flex-col items-center justify-center gap-3 rounded-2xl bg-forest/5 text-forest"
                >
                  <CheckCircle className="h-8 w-8" strokeWidth={1.5} />
                  <p className="font-display text-xl">You're on the list!</p>
                </motion.div>
              ) : (
                <motion.form
                  key="form"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, y: -10 }}
                  onSubmit={handleSubmit}
                  className="flex w-full flex-col gap-3 sm:flex-row sm:gap-2 h-full"
                >
                  <div className="flex flex-1 flex-col gap-2">
                    <input
                      type="text"
                      placeholder="First Name (optional)"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="h-[48px] w-full rounded-none border border-border bg-background px-4 text-sm outline-none transition focus:border-gold disabled:opacity-50"
                      disabled={subscribeMutation.isPending}
                    />
                    <input
                      type="email"
                      placeholder="Email address"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-[48px] w-full rounded-none border border-border bg-background px-4 text-sm outline-none transition focus:border-gold disabled:opacity-50"
                      disabled={subscribeMutation.isPending}
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={subscribeMutation.isPending}
                    className="flex h-[104px] items-center justify-center bg-foreground px-8 text-xs font-semibold uppercase tracking-widest text-primary-foreground transition hover:bg-forest disabled:opacity-50"
                  >
                    {subscribeMutation.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : "Subscribe"}
                  </button>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
