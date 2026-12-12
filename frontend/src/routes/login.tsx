import { createFileRoute } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Reveal } from "@/components/site/Reveal";
import { ArrowRight, Mail, Lock, AlertCircle, ShieldCheck } from "lucide-react";
import { useState } from "react";
import axios from "@/lib/axios";

import { useAuth } from "@/contexts/AuthContext";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { CheckCircle } from "lucide-react";
import { SocialAuthButton } from "@/components/ui/SocialAuthButton";
import { useEffect } from "react";
import { buildSeoHead } from "@/lib/seo";

export const Route = createFileRoute("/login")({
  component: LoginPage,
  head: () =>
    buildSeoHead({
      title: "Login — OROVA",
      description: "Sign in to your OROVA account.",
      path: "/login",
      noindex: true,
    }),
});

function LoginPage() {
  const search: any = useSearch({ from: '/login' });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(search.error ? "Social Authentication Failed. Please try again or use email." : "");
  const [loading, setLoading] = useState(false);
  const { user, setUser, checkAuth } = useAuth();
  const navigate = useNavigate();
  const isVerified = search.verified === '1' || search.verified === 1;

  useEffect(() => {
    if (typeof window !== 'undefined' && search.token && typeof search.token === 'string') {
      localStorage.setItem('auth_token', search.token);
      checkAuth();
    }
  }, [search.token]);

  useEffect(() => {
    if (user) {
      if (user.role === 'admin' || user.role === 'manager' || user.role === 'staff') {
        navigate({ to: "/admin/dashboard", replace: true });
      } else {
        navigate({ to: "/", replace: true });
      }
    }
  }, [user, navigate]);

  const performLogin = async (loginEmail: string, loginPassword: string) => {
    setLoading(true);
    setError("");

    try {
      await axios.get('/sanctum/csrf-cookie').catch(() => {});
      
      const response = await axios.post('/api/login', {
        email: loginEmail,
        password: loginPassword
      });
      
      if (response.data.token) {
        localStorage.setItem('auth_token', response.data.token);
      }
      const loggedUser = response.data.user;
      localStorage.setItem('auth_user', JSON.stringify(loggedUser));
      setUser(loggedUser);
      if (loggedUser.role === 'admin' || loggedUser.role === 'manager' || loggedUser.role === 'staff') {
        navigate({ to: "/admin/dashboard" });
      } else {
        navigate({ to: "/" });
      }
    } catch (err: any) {
      console.error('Login failed:', err);
      const serverMsg = err.response?.data?.message;
      if (err.response?.status === 403 || err.response?.status === 422 || err.response?.status === 429) {
        setError(serverMsg || "Unable to sign in with this account.");
      } else if (err.response?.status === 401) {
        setError("Invalid email or password.");
      } else if (err.message === 'Network Error') {
        setError("Cannot connect to server. Please ensure the backend is running.");
      } else {
        setError(serverMsg || "An error occurred during login. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLogin(email, password);
  };

  const handleDemoLogin = async () => {
    const demoEmail = "admin@example.com";
    const demoPass = "password";
    setEmail(demoEmail);
    setPassword(demoPass);
    await performLogin(demoEmail, demoPass);
  };

  return (
    <div className="bg-background min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 pt-32 md:pt-40 pb-24 px-6 flex items-center justify-center">
        <section className="container-x w-full">
          <Reveal className="mx-auto w-full max-w-md rounded-3xl border border-border bg-cream p-8 md:p-12 shadow-sm">
            <div className="text-center mb-10">
              <h1 className="font-display text-4xl text-foreground mb-4">Welcome Back</h1>
              <p className="text-muted-foreground text-sm tracking-wide">
                Sign in to your OROVA account to manage your orders, wishlist, and preferences.
              </p>
            </div>

            {isVerified && (
              <div className="bg-green-50 text-green-600 p-4 mb-6 text-sm flex items-start gap-3 rounded-xl border border-green-100">
                <CheckCircle className="w-5 h-5 shrink-0" />
                <p>Your email has been successfully verified! You can now log in.</p>
              </div>
            )}

            {error && (
              <div className="bg-red-50 text-red-600 p-4 mb-6 text-sm flex items-start gap-3 rounded-xl border border-red-100">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <p>{error}</p>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-6">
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

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="text-[11px] font-semibold tracking-[0.2em] uppercase text-muted-foreground">Password</label>
                  <a href="/forgot-password" className="text-[11px] tracking-[0.2em] uppercase text-muted-foreground hover:text-gold transition-colors">
                    Forgot?
                  </a>
                </div>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input 
                    type="password" 
                    id="password" 
                    value={password}
                    onChange={(e: any) => setPassword(e.target.value)}
                    className="w-full rounded-full border border-border bg-background py-3 pl-12 pr-4 text-foreground focus:border-gold focus:outline-none transition-all"
                    placeholder="••••••••"
                    required
                  />
                </div>
              </div>

              <button 
                type="submit" 
                disabled={loading}
                className="group w-full rounded-full bg-foreground py-4 mt-8 text-xs font-medium uppercase tracking-widest text-primary-foreground btn-lift flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? "Signing in..." : "Sign In"}
                {!loading && <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />}
              </button>

              <div className="pt-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleDemoLogin}
                  className="w-full rounded-full border border-[#541B2B]/30 bg-white hover:bg-[#F5EFE5] py-3 px-4 text-xs font-semibold text-[#541B2B] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4 text-[#541B2B]" />
                  <span>Demo Admin Login (admin@example.com)</span>
                </button>
                <p className="mt-1.5 text-[11px] text-center text-muted-foreground font-mono">
                  Demo credentials: admin@example.com / password
                </p>
              </div>
            </form>
            
            <div className="relative mt-8 mb-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-border"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-cream text-muted-foreground text-[11px] font-semibold tracking-[0.2em] uppercase">Or continue with</span>
              </div>
            </div>

            <div className="space-y-3">
              <SocialAuthButton provider="google" label="Continue with Google" />
            </div>

            <div className="mt-8 pt-8 border-t border-border text-center">
              <p className="text-sm text-muted-foreground">
                Don't have an account? <a href="/register" className="font-semibold text-foreground hover:text-gold transition-colors">Create one</a>
              </p>
            </div>
          </Reveal>
        </section>
      </main>
      <Footer />
    </div>
  );
}
