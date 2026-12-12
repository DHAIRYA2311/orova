import { createFileRoute, Link } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Reveal } from "@/components/site/Reveal";
import { ArrowRight, Mail, AlertCircle, CheckCircle } from "lucide-react";
import { useState } from "react";
import axios from "@/lib/axios";
import { buildSeoHead } from "@/lib/seo";

export const Route = createFileRoute("/forgot-password")({
  component: ForgotPasswordPage,
  head: () =>
    buildSeoHead({
      title: "Forgot Password — OROVA",
      description: "Request a secure password reset link for your OROVA account.",
      path: "/forgot-password",
      noindex: true,
    }),
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await axios.post('/api/forgot-password', { email });
      setMessage(response.data.message || "If an account with that email exists, we have sent a password reset link.");
    } catch (err: any) {
      setError(err.response?.data?.message || "An error occurred while attempting to send a reset link.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-background min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 pt-32 md:pt-40 pb-24 px-6 flex items-center justify-center">
        <section className="container-x w-full">
          <Reveal className="mx-auto w-full max-w-md rounded-3xl border border-border bg-cream p-8 md:p-12 shadow-sm">
            <div className="text-center mb-10">
              <h1 className="font-display text-4xl text-foreground mb-4">Reset Password</h1>
              <p className="text-muted-foreground text-sm tracking-wide">
                Enter your email address and we'll send you a link to reset your password.
              </p>
            </div>

            {message && (
              <div className="bg-green-50 text-green-700 p-4 mb-6 text-sm space-y-2 rounded-xl border border-green-100">
                <div className="flex items-start gap-3">
                  <CheckCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <p>{message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMessage("")}
                  className="text-xs font-semibold text-green-800 underline ml-8 cursor-pointer"
                >
                  Send to a different email or resend
                </button>
              </div>
            )}

            {error && (
              <div className="bg-red-50 text-red-600 p-4 mb-6 text-sm flex items-start gap-3 rounded-xl border border-red-100">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <p>{error}</p>
              </div>
            )}

            {!message && (
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-2">
                  <label htmlFor="email" className="text-[11px] font-semibold tracking-[0.2em] uppercase text-muted-foreground">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <input 
                      type="email" 
                      id="email" 
                      value={email}
                      onChange={(e: any) => setEmail(e.target.value)}
                      className="w-full rounded-full border border-border bg-background py-3 pl-12 pr-4 text-foreground focus:border-gold focus:outline-none transition-all"
                      placeholder="hello@example.com"
                      required
                    />
                  </div>
                </div>

                <button 
                  type="submit" 
                  disabled={loading}
                  className="group w-full rounded-full bg-foreground py-4 mt-8 text-xs font-medium uppercase tracking-widest text-primary-foreground btn-lift flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? "Sending..." : "Send Reset Link"}
                  {!loading && <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />}
                </button>
              </form>
            )}

            <div className="mt-8 pt-8 border-t border-border text-center">
              <p className="text-sm text-muted-foreground">
                Remember your password? <Link to="/login" className="font-semibold text-foreground hover:text-gold transition-colors">Sign in</Link>
              </p>
            </div>
          </Reveal>
        </section>
      </main>
      <Footer />
    </div>
  );
}
