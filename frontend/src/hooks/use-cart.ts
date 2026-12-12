import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export interface CartItem {
  id: string; // product id or variant id
  product_id?: number | string;
  slug?: string;
  name: string;
  price: number;
  quantity: number;
  image?: string;
  variant?: string; // Optional variant string (e.g. "100g")
}

interface CartStore {
  cartItems: CartItem[];
  addToCart: (product: Omit<CartItem, 'quantity'>, quantity?: number) => void;
  removeFromCart: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  isLoaded: boolean;
  setLoaded: () => void;
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      cartItems: [],
      isLoaded: false,
      setLoaded: () => set({ isLoaded: true }),
      addToCart: (product, quantity = 1) => {
        set((state) => {
          const existingItemIndex = state.cartItems.findIndex((item) => item.id === product.id);
          
          if (existingItemIndex !== -1) {
            // Update quantity of existing item and refresh image/slug if newly provided
            const newCartItems = [...state.cartItems];
            newCartItems[existingItemIndex] = {
              ...newCartItems[existingItemIndex],
              quantity: newCartItems[existingItemIndex].quantity + quantity,
              image: product.image || newCartItems[existingItemIndex].image,
              product_id: product.product_id ?? newCartItems[existingItemIndex].product_id,
              slug: product.slug || newCartItems[existingItemIndex].slug,
            };
            return { cartItems: newCartItems };
          }
          
          // Add new item
          return { cartItems: [...state.cartItems, { ...product, quantity }] };
        });
      },
      removeFromCart: (id) => {
        set((state) => ({
          cartItems: state.cartItems.filter((item) => item.id !== id),
        }));
      },
      updateQuantity: (id, quantity) => {
        if (quantity <= 0) {
          get().removeFromCart(id);
          return;
        }
        set((state) => ({
          cartItems: state.cartItems.map((item) => 
            item.id === id ? { ...item, quantity } : item
          ),
        }));
      },
      clearCart: () => {
        set({ cartItems: [] });
      }
    }),
    {
      name: 'orova_cart',
      storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.setLoaded();
        }
      }
    }
  )
);

// Backward compatibility hook for existing code using `const { cartItems, addToCart } = useCart();`
export function useCart() {
  const store = useCartStore();
  
  const cartTotal = store.cartItems.reduce((total, item) => total + (item.price * item.quantity), 0);
  const cartCount = store.cartItems.reduce((count, item) => count + item.quantity, 0);

  return {
    ...store,
    cartTotal,
    cartCount
  };
}
