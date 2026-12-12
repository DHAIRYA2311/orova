import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Reveal } from "@/components/site/Reveal";
import { ArrowRight, Lock, AlertCircle, CheckCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import axios from "@/lib/axios";
import { buildSeoHead } from "@/lib/seo";

export const Route = createFileRoute("/reset-password")({
  component: ResetPasswordPage,
  head: () =>
    buildSeoHead({
      title: "Reset Password — OROVA",
      description: "Set a new password for your OROVA account.",
      path: "/reset-password",
      noindex: true,
    }),
});

function ResetPasswordPage() {
  const search: any = useSearch({ from: "/reset-password" });
  const email = search.email || "";
  const token = search.token || "";
  const navigate = useNavigate();

  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [verifying, setVerifying] = useState(Boolean(email && token));
  const [tokenValid, setTokenValid] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(!email || !token ? "Invalid or missing password reset link." : "");

  useEffect(() => {
    if (!email || !token) {
      setVerifying(false);
      setTokenValid(false);
      return;
    }

    let cancelled = false;
    setVerifying(true);
    axios
      .get("/api/public/auth/verify-reset-token", { params: { email, token } })
      .then((res) => {
        if (!cancelled) {
          setTokenValid(Boolean(res.data?.valid));
          if (!res.data?.valid) {
            setError(res.data?.message || "This password reset link is invalid or expired.");
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setTokenValid(false);
          setError(err.response?.data?.message || "This password reset link is invalid or expired.");
        }
      })
      .finally(() => {
        if (!cancelled) setVerifying(false);
      });

    return () => {
      cancelled = true;
    };
  }, [email, token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    if (password !== passwordConfirmation) {
      setError("Passwords do not match.");
      setLoading(false);
      return;
    }

    try {
      const response = await axios.post("/api/reset-password", {
        email,
        token,
        password,
        password_confirmation: passwordConfirmation,
      });
      setMessage(response.data.message || "Your password has been successfully reset.");
      setTimeout(() => navigate({ to: "/login" }), 2500);
    } catch (err: any) {
      const firstFieldError = err.response?.data?.errors
        ? (Object.values(err.response.data.errors).flat()[0] as string)
        : null;
      setError(firstFieldError || err.response?.data?.message || "An error occurred while resetting your password.");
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
              <h1 className="font-display text-4xl text-foreground mb-4">Set New Password</h1>
              <p className="text-muted-foreground text-sm tracking-wide">
                {email ? `Resetting password for ${email}` : "Enter your new password below to regain access to your account."}
              </p>
            </div>

            {verifying && (
              <div className="py-10 text-center text-sm text-muted-foreground flex flex-col items-center gap-3">
                <Loader2 className="w-6 h-6 animate-spin text-forest" />
                <span>Verifying secure reset token...</span>
              </div>
            )}

            {message && (
              <div className="bg-green-50 text-green-700 p-4 mb-6 text-sm flex items-start gap-3 rounded-xl border border-green-100">
                <CheckCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <p>{message}</p>
                  <p className="mt-1 font-semibold">Redirecting to login...</p>
                </div>
              </div>
            )}

            {error && !verifying && (
              <div className="bg-red-50 text-red-600 p-4 mb-6 text-sm flex items-start gap-3 rounded-xl border border-red-100">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <p>{error}</p>
              </div>
            )}

            {!verifying && !message && tokenValid && (
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-2">
                  <label htmlFor="password" className="text-[11px] font-semibold tracking-[0.2em] uppercase text-muted-foreground">
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <input
                      type={showPass ? "text" : "password"}
                      id="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-full border border-border bg-background py-3 pl-12 pr-12 text-foreground focus:border-gold focus:outline-none transition-all"
                      placeholder="••••••••"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="password_confirmation" className="text-[11px] font-semibold tracking-[0.2em] uppercase text-muted-foreground">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <input
                      type={showConfirm ? "text" : "password"}
                      id="password_confirmation"
                      value={passwordConfirmation}
                      onChange={(e) => setPasswordConfirmation(e.target.value)}
                      className="w-full rounded-full border border-border bg-background py-3 pl-12 pr-12 text-foreground focus:border-gold focus:outline-none transition-all"
                      placeholder="••••••••"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="group w-full rounded-full bg-foreground py-4 mt-8 text-xs font-medium uppercase tracking-widest text-primary-foreground btn-lift flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {loading ? "Resetting..." : "Reset Password"}
                  {!loading && <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />}
                </button>
              </form>
            )}

            {!verifying && !tokenValid && !message && (
              <div className="mt-4 text-center">
                <Link
                  to="/forgot-password"
                  className="inline-flex items-center gap-2 rounded-full bg-foreground px-6 py-3 text-xs font-semibold uppercase tracking-wider text-primary-foreground hover:opacity-90"
                >
                  Request a New Reset Link
                </Link>
              </div>
            )}
          </Reveal>
        </section>
      </main>
      <Footer />
    </div>
  );
}
