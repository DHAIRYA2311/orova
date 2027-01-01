import powdersImg from "@/assets/collection-powders.jpg";
import flakesImg from "@/assets/collection-flakes.jpg";
import herbsImg from "@/assets/collection-herbs.jpg";

export function getFallbackProductImage(name?: string | null, category?: string | null): string {
  const text = `${category || ""} ${name || ""}`.toLowerCase();
  if (text.includes("herb") || text.includes("methi") || text.includes("mint") || text.includes("basil")) {
    return herbsImg;
  }
  if (text.includes("powder")) {
    return powdersImg;
  }
  return flakesImg;
}

export function normalizeMediaUrl(url?: string | null): string | undefined {
  if (!url || typeof url !== "string") return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;

  // Reject known broken/placeholder external domain URLs
  if (trimmed.includes("orova.com/logo.png") || trimmed === "/placeholder.svg") {
    return undefined;
  }

  // Ensure relative storage or persisted API media paths resolve cleanly across Vercel <-> Render domains
  if (
    trimmed.startsWith("storage/") ||
    trimmed.startsWith("/storage/") ||
    trimmed.startsWith("api/media/") ||
    trimmed.startsWith("/api/media/")
  ) {
    const cleanPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
    const backendBase =
      typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_BACKEND_URL
        ? String((import.meta as any).env.VITE_BACKEND_URL).replace(/\/$/, "")
        : "";
    return backendBase ? `${backendBase}${cleanPath}` : cleanPath;
  }

  return trimmed;
}

export function resolveProductImage(
  item: { id?: string | number; product_id?: string | number; name?: string; image?: string | null; primary_image?: string | null; thumbnail_image?: string | null; gallery_images?: any; category?: any },
  liveProducts?: any[]
): string {
  // 1. Prefer live product photo from catalog when available (fixes stale/hash-changed cart images)
  if (Array.isArray(liveProducts) && liveProducts.length > 0) {
    const rawId = item.product_id ?? (typeof item.id === "string" ? item.id.split("-")[0] : item.id);
    const matched = liveProducts.find(
      (p: any) =>
        (rawId !== undefined && String(p.id) === String(rawId)) ||
        (item.name && p.name && p.name.toLowerCase() === item.name.toLowerCase())
    );
    if (matched) {
      const liveGallery = Array.isArray(matched.gallery_images)
        ? matched.gallery_images
        : matched.gallery_images && typeof matched.gallery_images === "object"
        ? Object.values(matched.gallery_images)
        : [];
      const liveUrl =
        normalizeMediaUrl(matched.primary_image) ||
        normalizeMediaUrl(matched.thumbnail_image) ||
        normalizeMediaUrl(liveGallery[0] as string) ||
        normalizeMediaUrl(matched.image);
      if (liveUrl) return liveUrl;
    }
  }

  // 2. Otherwise inspect item fields directly
  const itemGallery = Array.isArray(item.gallery_images)
    ? item.gallery_images
    : item.gallery_images && typeof item.gallery_images === "object"
    ? Object.values(item.gallery_images)
    : [];

  const candidate =
    normalizeMediaUrl(item.primary_image) ||
    normalizeMediaUrl(item.thumbnail_image) ||
    normalizeMediaUrl(itemGallery[0] as string) ||
    normalizeMediaUrl(item.image);

  if (candidate) return candidate;

  // 3. Always return a valid bundled OROVA fallback instead of broken/empty image
  const catName = typeof item.category === "string" ? item.category : item.category?.name;
  return getFallbackProductImage(item.name, catName);
}
