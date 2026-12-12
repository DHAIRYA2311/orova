import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Star, Search, ArrowRight, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/review/")({
  component: OrderReviewLookupPage,
  head: () => ({
    meta: [
      { title: "Review Your Order — OROVA" },
      { name: "description", content: "Share verified feedback for your delivered OROVA dehydrated food order." },
    ],
  }),
});

function OrderReviewLookupPage() {
  const navigate = useNavigate();
  const [orderInput, setOrderInput] = useState("");
  const [error, setError] = useState("");

  const handleFindOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = orderInput.trim().toUpperCase();
    if (!clean) {
      setError("Please enter your Order ID from your confirmation or delivery email.");
      return;
    }
    setError("");
    navigate({ to: "/review/$orderNumber", params: { orderNumber: clean } });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5EFE5] text-[#292929]">
      <Navbar />

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-14 md:py-20">
        <div className="bg-white rounded-3xl border border-[#e6dac8] shadow-sm p-7 md:p-10 space-y-6">
          <div className="space-y-2 text-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5EFE5] text-[#541B2B] text-[11px] font-bold tracking-wider uppercase border border-[#e6dac8]">
              <Star className="w-3.5 h-3.5 fill-[#541B2B]" />
              <span>Verified Customer Review</span>
            </span>
            <h1 className="font-serif text-3xl md:text-4xl text-[#541B2B] pt-1">
              Share Your Experience
            </h1>
            <p className="text-sm text-neutral-600 max-w-md mx-auto">
              Enter your OROVA Order ID from your delivery email to rate and review the pouches in your order.
            </p>
          </div>

          <form onSubmit={handleFindOrder} className="space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={orderInput}
                onChange={(e) => setOrderInput(e.target.value)}
                placeholder="e.g. ORD20261212DTL8"
                className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-[#e6dac8] bg-[#FAF7F2] font-mono text-sm font-semibold uppercase tracking-wide text-[#292929] placeholder:normal-case placeholder:font-sans placeholder:text-neutral-400 focus:outline-none focus:border-[#541B2B]"
              />
            </div>

            {error && (
              <p className="text-xs text-rose-600 font-medium text-center">{error}</p>
            )}

            <button
              type="submit"
              className="w-full py-3.5 px-6 rounded-2xl bg-[#541B2B] hover:bg-[#3f1320] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <span>Load My Order Items</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-4 border-t border-[#f0e6d8] flex items-center justify-between text-xs text-neutral-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>Verified Purchase Badge Included</span>
            </span>
            <Link to="/shop" className="text-[#541B2B] font-semibold hover:underline">
              Back to Shop &rarr;
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
