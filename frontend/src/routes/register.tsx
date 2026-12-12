import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Reveal } from "@/components/site/Reveal";
import { ArrowRight, Mail, Lock, User, AlertCircle } from "lucide-react";
import { useState } from "react";
import axios from "@/lib/axios";
import { useAuth } from "@/contexts/AuthContext";
import { SocialAuthButton } from "@/components/ui/SocialAuthButton";
import { useEffect } from "react";

export const Route = createFileRoute("/register")({
  component: RegisterPage,
  head: () => ({
    meta: [
      { title: "Register — OROVA" },
      { name: "description", content: "Create your OROVA account." },
    ],
  }),
});

function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { user, setUser } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      navigate({ to: "/", replace: true });
    }
  }, [user, navigate]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    if (password !== passwordConfirmation) {
      setError("Passwords do not match.");
      setLoading(false);
      return;
    }

    try {
      await axios.get('/sanctum/csrf-cookie');
      
      const response = await axios.post('/api/register', {
        name,
        email,
        password,
        password_confirmation: passwordConfirmation,
      });
      
      setUser(response.data.user);
      navigate({ to: "/" });
    } catch (err: any) {
      console.error('Registration failed:', err);
      if (err.response?.data?.errors) {
        const errors = err.response.data.errors;
        const firstError = Object.values(errors)[0] as string[];
        setError(firstError[0] || "Registration failed.");
      } else if (err.message === 'Network Error') {
        setError("Cannot connect to server. Please ensure the backend is running.");
      } else {
        setError("An error occurred during registration. Please try again.");
      }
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
              <h1 className="font-display text-4xl text-foreground mb-4">Create Account</h1>
              <p className="text-muted-foreground text-sm tracking-wide">
                Join OROVA to manage your orders, wishlist, and preferences.
              </p>
            </div>

            {error && (
              <div className="bg-red-50 text-red-600 p-4 mb-6 text-sm flex items-start gap-3 rounded-xl border border-red-100">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <p>{error}</p>
              </div>
            )}

            <form onSubmit={handleRegister} className="space-y-5">
              <div className="space-y-2">
                <label htmlFor="name" className="text-[11px] font-semibold tracking-[0.2em] uppercase text-muted-foreground">Full Name</label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input 
                    type="text" 
                    id="name" 
                    value={name}
                    onChange={(e: any) => setName(e.target.value)}
                    className="w-full rounded-full border border-border bg-background py-3 pl-12 pr-4 text-foreground focus:border-gold focus:outline-none transition-all"
                    placeholder="John Doe"
                    required
                  />
                </div>
              </div>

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
                <label htmlFor="password" className="text-[11px] font-semibold tracking-[0.2em] uppercase text-muted-foreground">Password</label>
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

              <div className="space-y-2">
                <label htmlFor="password_confirmation" className="text-[11px] font-semibold tracking-[0.2em] uppercase text-muted-foreground">Confirm Password</label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <input 
                    type="password" 
                    id="password_confirmation" 
                    value={passwordConfirmation}
                    onChange={(e: any) => setPasswordConfirmation(e.target.value)}
                    className="w-full rounded-full border border-border bg-background py-3 pl-12 pr-4 text-foreground focus:border-gold focus:outline-none transition-all"
                    placeholder="••••••••"
                    required
                  />
                </div>
              </div>

              <button 
                type="submit" 
                disabled={loading}
                className="group w-full rounded-full bg-foreground py-4 mt-8 text-xs font-medium uppercase tracking-widest text-primary-foreground btn-lift flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "Creating Account..." : "Create Account"}
                {!loading && <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />}
              </button>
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
                Already have an account? <a href="/login" className="font-semibold text-foreground hover:text-gold transition-colors">Sign In</a>
              </p>
            </div>
          </Reveal>
        </section>
      </main>
      <Footer />
    </div>
  );
}
