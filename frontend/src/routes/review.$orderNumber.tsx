import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "@/lib/axios";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Star, CheckCircle2, Package, Loader2, ArrowLeft, ShieldCheck, AlertCircle } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/review/$orderNumber")({
  component: OrderReviewPage,
  head: () => ({
    meta: [
      { title: "Review Your Order — OROVA" },
    ],
  }),
});

interface DraftReview {
  rating: number;
  headline: string;
  comment: string;
}

function OrderReviewPage() {
  const { orderNumber } = useParams({ from: "/review/$orderNumber" });
  const queryClient = useQueryClient();

  const [customerName, setCustomerName] = useState("");
  const [drafts, setDrafts] = useState<Record<number, DraftReview>>({});
  const [savedIds, setSavedIds] = useState<Record<number, boolean>>({});

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["order-review-context", orderNumber],
    queryFn: async () => {
      const res = await axios.get(`/api/public/orders/${encodeURIComponent(orderNumber)}/review-context`);
      return res.data;
    },
    retry: false,
  });

  const order = data?.order;
  const products: any[] = data?.products || [];

  useEffect(() => {
    if (order) {
      setCustomerName((prev) => prev || order.customer_name || "");
    }
    if (products.length > 0) {
      const initialDrafts: Record<number, DraftReview> = {};
      const initialSaved: Record<number, boolean> = {};
      products.forEach((p: any) => {
        if (p.existing_review) {
          initialDrafts[p.product_id] = {
            rating: Number(p.existing_review.rating || 5),
            headline: p.existing_review.headline || "",
            comment: p.existing_review.comment || "",
          };
          initialSaved[p.product_id] = true;
        } else {
          initialDrafts[p.product_id] = {
            rating: 5,
            headline: "",
            comment: "",
          };
        }
      });
      setDrafts(initialDrafts);
      setSavedIds(initialSaved);
    }
  }, [order, data]);

  const submitMutation = useMutation({
    mutationFn: async (itemsToSubmit: { product_id: number; rating: number; headline: string; comment: string }[]) => {
      const res = await axios.post(`/api/public/orders/${encodeURIComponent(orderNumber)}/reviews`, {
        customer_name: customerName.trim() || order?.customer_name,
        customer_email: order?.customer_email,
        reviews: itemsToSubmit,
      });
      return res.data;
    },
    onSuccess: (res: any, variables) => {
      toast.success(res.message || "Thank you! Your review has been published.");
      setSavedIds((prev) => {
        const next = { ...prev };
        variables.forEach((v) => {
          next[v.product_id] = true;
        });
        return next;
      });
      queryClient.invalidateQueries({ queryKey: ["order-review-context", orderNumber] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || "Please check your review comment (at least 4 characters) and try again.";
      toast.error(msg);
    },
  });

  const updateDraft = (productId: number, patch: Partial<DraftReview>) => {
    setDrafts((prev) => ({
      ...prev,
      [productId]: {
        ...(prev[productId] || { rating: 5, headline: "", comment: "" }),
        ...patch,
      },
    }));
  };

  const handleSubmitSingle = (productId: number) => {
    const draft = drafts[productId];
    if (!draft || draft.comment.trim().length < 4) {
      toast.error("Please write at least a short review comment before submitting.");
      return;
    }
    submitMutation.mutate([
      {
        product_id: productId,
        rating: draft.rating,
        headline: draft.headline,
        comment: draft.comment,
      },
    ]);
  };

  const handleSubmitAll = (e: React.FormEvent) => {
    e.preventDefault();
    const ready = products
      .map((p) => {
        const d = drafts[p.product_id];
        if (!d || d.comment.trim().length < 4) return null;
        return {
          product_id: p.product_id,
          rating: d.rating,
          headline: d.headline,
          comment: d.comment,
        };
      })
      .filter(Boolean) as { product_id: number; rating: number; headline: string; comment: string }[];

    if (ready.length === 0) {
      toast.error("Please write a review comment (min 4 characters) for at least one product.");
      return;
    }
    submitMutation.mutate(ready);
  };

  const allReviewed = products.length > 0 && products.every((p) => savedIds[p.product_id]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F5EFE5] text-[#292929]">
      <Navbar />

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-10 md:py-14 space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/review"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#541B2B] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Look Up Another Order</span>
          </Link>

          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Verified Order Review</span>
          </span>
        </div>

        {isLoading ? (
          <div className="bg-white rounded-3xl border border-[#e6dac8] p-14 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-[#541B2B] mx-auto" />
            <p className="text-sm font-medium text-neutral-600">Loading your order items for {orderNumber}...</p>
          </div>
        ) : isError ? (
          <div className="bg-white rounded-3xl border border-rose-200 p-10 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <div className="space-y-1">
              <h2 className="font-serif text-2xl text-[#541B2B]">Order Not Found</h2>
              <p className="text-sm text-neutral-600">
                {(error as any)?.response?.data?.message || `We couldn't locate order "${orderNumber}".`}
              </p>
            </div>
            <Link
              to="/review"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#541B2B] text-white text-xs font-semibold hover:bg-[#3f1320]"
            >
              Try Another Order ID
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmitAll} className="space-y-6">
            {/* Order Header Card */}
            <div className="bg-[#541B2B] text-white rounded-3xl p-6 md:p-8 shadow-sm space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="text-[11px] uppercase tracking-widest text-[#F5EFE5]/80 font-bold">
                    Order Review • Verified Buyer
                  </span>
                  <h1 className="font-serif text-2xl md:text-3xl mt-1">
                    How were your OROVA pouches?
                  </h1>
                </div>
                <div className="bg-white/10 border border-white/20 rounded-2xl px-4 py-2 text-right">
                  <span className="text-[10px] uppercase tracking-wider text-[#F5EFE5]/70 block">Order ID</span>
                  <span className="font-mono font-bold text-sm">{order.order_number}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/15 text-xs">
                <div>
                  <label className="text-[#F5EFE5]/80 block mb-1 font-semibold">Your Name on Review</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Customer Name"
                    className="w-full px-3.5 py-2 rounded-xl bg-white text-[#292929] font-medium focus:outline-none"
                  />
                </div>
                <div className="flex flex-col justify-end text-[#F5EFE5]/90">
                  <span>Order Date: <strong>{order.created_at}</strong></span>
                  {order.delivered_at && (
                    <span>Delivered On: <strong>{order.delivered_at}</strong></span>
                  )}
                </div>
              </div>
            </div>

            {allReviewed && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs text-emerald-900">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <strong className="block">All items reviewed! Thank you for supporting OROVA.</strong>
                    <span className="text-emerald-700">Your feedback is recorded in our reviews database and shown on our product pages.</span>
                  </div>
                </div>
                <Link
                  to="/shop"
                  className="px-3.5 py-2 rounded-xl bg-emerald-700 text-white font-semibold hover:bg-emerald-800 shrink-0"
                >
                  Continue Shopping
                </Link>
              </div>
            )}

            {/* Product Cards */}
            <div className="space-y-5">
              {products.map((prod: any) => {
                const draft = drafts[prod.product_id] || { rating: 5, headline: "", comment: "" };
                const isSaved = Boolean(savedIds[prod.product_id]);

                return (
                  <div
                    key={prod.product_id}
                    className="bg-white rounded-3xl border border-[#e6dac8] p-6 shadow-2xs space-y-5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#f0e6d8]">
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-2xl bg-[#FAF7F2] border border-[#e6dac8] overflow-hidden shrink-0 flex items-center justify-center">
                          {prod.primary_image ? (
                            <img
                              src={prod.primary_image}
                              alt={prod.product_name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Package className="w-6 h-6 text-[#541B2B]/40" />
                          )}
                        </div>
                        <div>
                          <h3 className="font-serif text-lg font-semibold text-[#292929]">
                            {prod.product_name}
                          </h3>
                          <p className="text-xs text-neutral-500 mt-0.5">
                            Purchased: {prod.variants?.join(", ")}
                          </p>
                        </div>
                      </div>

                      {isSaved && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold self-start sm:self-center">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Review Saved</span>
                        </span>
                      )}
                    </div>

                    {/* Star Picker */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold uppercase tracking-wider text-neutral-500 block">
                        Overall Rating
                      </label>
                      <div className="flex items-center gap-2">
                        {[1, 2, 3, 4, 5].map((star) => {
                          const filled = star <= draft.rating;
                          return (
                            <button
                              key={star}
                              type="button"
                              onClick={() => updateDraft(prod.product_id, { rating: star })}
                              className="p-1 rounded-lg hover:scale-110 transition-transform"
                              aria-label={`Rate ${star} stars`}
                            >
                              <Star
                                className={`w-7 h-7 transition-colors ${
                                  filled
                                    ? "text-amber-500 fill-amber-400"
                                    : "text-neutral-300"
                                }`}
                              />
                            </button>
                          );
                        })}
                        <span className="text-xs font-semibold text-[#541B2B] ml-2">
                          {draft.rating} / 5 Stars
                        </span>
                      </div>
                    </div>

                    {/* Headline */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-neutral-700 block">
                        Review Headline <span className="text-neutral-400 font-normal">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        value={draft.headline}
                        onChange={(e) => updateDraft(prod.product_id, { headline: e.target.value })}
                        placeholder="e.g. Vibrant natural color and zero preservatives!"
                        className="w-full px-4 py-2.5 rounded-xl border border-[#e6dac8] bg-[#FAF7F2] text-sm focus:outline-none focus:border-[#541B2B]"
                      />
                    </div>

                    {/* Comment */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-neutral-700 block">
                        Your Review <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        rows={3}
                        value={draft.comment}
                        onChange={(e) => updateDraft(prod.product_id, { comment: e.target.value })}
                        placeholder="Tell us about freshness, aroma, packaging, and how you used it..."
                        className="w-full px-4 py-2.5 rounded-xl border border-[#e6dac8] bg-[#FAF7F2] text-sm focus:outline-none focus:border-[#541B2B] resize-none"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      {prod.slug ? (
                        <Link
                          to="/products/$id"
                          params={{ id: prod.slug }}
                          className="text-xs text-[#541B2B] font-semibold hover:underline"
                        >
                          View Product Page &rarr;
                        </Link>
                      ) : (
                        <span />
                      )}

                      <button
                        type="button"
                        disabled={submitMutation.isPending}
                        onClick={() => handleSubmitSingle(prod.product_id)}
                        className="px-5 py-2.5 rounded-full bg-[#541B2B] hover:bg-[#3f1320] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        {submitMutation.isPending ? "Saving..." : isSaved ? "Update Review" : "Submit Review"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {products.length > 1 && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitMutation.isPending}
                  className="px-7 py-3 rounded-full bg-[#541B2B] hover:bg-[#3f1320] text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
                >
                  {submitMutation.isPending ? "Submitting All..." : "Submit All Product Reviews"}
                </button>
              </div>
            )}
          </form>
        )}
      </main>

      <Footer />
    </div>
  );
}
