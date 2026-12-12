import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import axios from "@/lib/axios";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Lock, CheckCircle2, AlertCircle, Loader2, Eye, EyeOff, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/set-password")({
  component: SetPasswordPage,
  head: () => ({
    meta: [{ title: "Set Your Password — OROVA" }],
  }),
});

function SetPasswordPage() {
  const search: any = useSearch({ from: "/set-password" });
  const email = String(search?.email || "");
  const token = String(search?.token || "");

  const [checking, setChecking] = useState(true);
  const [inviteInfo, setInviteInfo] = useState<{ name?: string; role?: string } | null>(null);
  const [tokenError, setTokenError] = useState("");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (!email || !token) {
      setChecking(false);
      setTokenError("Missing email or setup token in this link. Please open the full link from your invitation email.");
      return;
    }

    axios
      .get("/api/public/auth/verify-setup-token", { params: { email, token } })
      .then((res) => {
        if (res.data?.valid) {
          setInviteInfo({ name: res.data.name, role: res.data.role });
        } else {
          setTokenError(res.data?.message || "Invalid or expired password setup link.");
        }
      })
      .catch((err) => {
        setTokenError(err?.response?.data?.message || "This password setup link is invalid or expired.");
      })
      .finally(() => setChecking(false));
  }, [email, token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");

    if (password.length < 8) {
      setSubmitError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await axios.post("/api/public/auth/set-password", {
        email,
        token,
        password,
        password_confirmation: confirmPassword,
      });
      setCompleted(true);
    } catch (err: any) {
      setSubmitError(err?.response?.data?.message || "Could not save password. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5EFE5] text-[#292929]">
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-4 py-14">
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#e6dac8] shadow-sm p-7 md:p-9 space-y-6">
          {checking ? (
            <div className="py-10 text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-[#541B2B] mx-auto" />
              <p className="text-sm font-medium text-neutral-600">Verifying your invitation link...</p>
            </div>
          ) : tokenError ? (
            <div className="py-6 text-center space-y-4">
              <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
              <div className="space-y-1">
                <h1 className="font-serif text-2xl text-[#541B2B]">Link Invalid or Expired</h1>
                <p className="text-xs text-neutral-600 leading-relaxed">{tokenError}</p>
              </div>
              <Link
                to="/login"
                className="inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[#541B2B] text-white text-xs font-semibold"
              >
                Go to Sign In
              </Link>
            </div>
          ) : completed ? (
            <div className="py-6 text-center space-y-4">
              <CheckCircle2 className="w-11 h-11 text-emerald-600 mx-auto" />
              <div className="space-y-1">
                <h1 className="font-serif text-2xl text-[#541B2B]">Password Ready</h1>
                <p className="text-xs text-neutral-600">
                  Your private password has been set for <strong>{email}</strong>. Administrators cannot view your password.
                </p>
              </div>
              <Link
                to="/login"
                className="inline-flex items-center justify-center w-full py-3 rounded-full bg-[#541B2B] hover:bg-[#3f1320] text-white text-sm font-semibold transition-colors"
              >
                Sign In to Your Account &rarr;
              </Link>
            </div>
          ) : (
            <>
              <div className="space-y-2 text-center">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5EFE5] text-[#541B2B] text-[11px] font-bold uppercase tracking-wider border border-[#e6dac8]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Private Password Setup</span>
                </span>
                <h1 className="font-serif text-3xl text-[#541B2B]">
                  Welcome{inviteInfo?.name ? `, ${inviteInfo.name}` : ""}
                </h1>
                <p className="text-xs text-neutral-600">
                  Account: <strong className="font-mono">{email}</strong>
                  {inviteInfo?.role && (
                    <>
                      {" "}• Role: <strong className="uppercase">{inviteInfo.role}</strong>
                    </>
                  )}
                </p>
              </div>

              {submitError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                <div className="space-y-1.5">
                  <label className="font-bold text-neutral-700 block">New Password *</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPass ? "text" : "password"}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="w-full pl-10 pr-10 py-3 rounded-xl border border-[#e6dac8] bg-[#FAF7F2] text-sm focus:outline-none focus:border-[#541B2B]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-neutral-700 block">Confirm Password *</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPass ? "text" : "password"}
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#e6dac8] bg-[#FAF7F2] text-sm focus:outline-none focus:border-[#541B2B]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-full bg-[#541B2B] hover:bg-[#3f1320] text-white text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  {submitting ? "Saving Password..." : "Save Password & Activate Access"}
                </button>
              </form>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
