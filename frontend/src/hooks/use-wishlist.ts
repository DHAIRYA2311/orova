import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export interface WishlistItem {
  id: string;
  product_id: number | string;
  slug: string;
  name: string;
  short_description?: string;
  price: number;
  mrp?: number;
  image?: string;
  variant?: string;
  variant_id?: number | string;
}

interface WishlistStore {
  wishlistItems: WishlistItem[];
  isLoaded: boolean;
  setLoaded: () => void;
  addToWishlist: (item: Omit<WishlistItem, "id"> & { id?: string }) => void;
  removeFromWishlist: (productIdOrId: string | number) => void;
  toggleWishlist: (item: Omit<WishlistItem, "id"> & { id?: string }) => boolean;
  isWishlisted: (productIdOrId: string | number) => boolean;
  clearWishlist: () => void;
}

export const useWishlistStore = create<WishlistStore>()(
  persist(
    (set, get) => ({
      wishlistItems: [],
      isLoaded: false,
      setLoaded: () => set({ isLoaded: true }),
      addToWishlist: (item) => {
        const key = String(item.product_id);
        set((state) => {
          const exists = state.wishlistItems.some(
            (w) => String(w.product_id) === key || w.id === key
          );
          if (exists) return state;
          return {
            wishlistItems: [
              { ...item, id: item.id || key },
              ...state.wishlistItems,
            ],
          };
        });
      },
      removeFromWishlist: (productIdOrId) => {
        const key = String(productIdOrId);
        set((state) => ({
          wishlistItems: state.wishlistItems.filter(
            (w) => String(w.product_id) !== key && w.id !== key
          ),
        }));
      },
      toggleWishlist: (item) => {
        const key = String(item.product_id);
        const already = get().wishlistItems.some(
          (w) => String(w.product_id) === key || w.id === key
        );
        if (already) {
          get().removeFromWishlist(key);
          return false;
        }
        get().addToWishlist(item);
        return true;
      },
      isWishlisted: (productIdOrId) => {
        const key = String(productIdOrId);
        return get().wishlistItems.some(
          (w) => String(w.product_id) === key || w.id === key
        );
      },
      clearWishlist: () => set({ wishlistItems: [] }),
    }),
    {
      name: "orova_wishlist",
      storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => (state) => {
        if (state) state.setLoaded();
      },
    }
  )
);

export function useWishlist() {
  const store = useWishlistStore();
  return {
    ...store,
    wishlistCount: store.wishlistItems.length,
  };
}
