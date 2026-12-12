import axios from "@/lib/axios";

export interface Product {
  id: number;
  name: string;
  slug: string;
  sku?: string;
  description: string;
  price: number;
  status: string;
  updated_at?: string;
  // simplified for UI
  image?: string;
  category?: string;
}

export interface Collection {
  id: number;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  status: string;
  updated_at?: string;
}

export interface ShippingCalculationResult {
  available: boolean;
  message?: string;
  shipping_charge?: number;
  is_free_shipping?: boolean;
  free_shipping_threshold?: number;
  estimated_delivery_time?: string;
  is_cod_available?: boolean;
}

export const publicApi = {
  getProducts: async (params?: any): Promise<Product[]> => {
    const res = await axios.get("/api/public/products", { params });
    const data = res.data;
    if (Array.isArray(data)) {
      return data;
    }
    if (data && Array.isArray(data.data)) {
      return data.data;
    }
    return [];
  },
  getProductBySlug: async (slug: string): Promise<Product> => {
    const res = await axios.get(`/api/public/products/${slug}`);
    return res.data;
  },
  getCollections: async (): Promise<Collection[]> => {
    const res = await axios.get("/api/public/collections");
    return res.data;
  },
  subscribe: async (data: { name?: string; email: string }) => {
    const res = await axios.post("/api/public/subscribe", data);
    return res.data;
  },
  calculateShipping: async (pincode: string, cartTotal: number): Promise<ShippingCalculationResult> => {
    const res = await axios.post("/api/public/shipping/calculate", { pincode, cart_total: cartTotal });
    return res.data;
  },
  
  checkout: async (data: any) => {
    const response = await axios.post('/api/public/checkout', data);
    return response.data;
  },

  applyCoupon: async (payload: { code: string; cart_total: number; shipping_charge?: number; customer_phone?: string; customer_email?: string }) => {
    const res = await axios.post("/api/public/coupons/apply", payload);
    return res.data;
  },

  getReviews: async (productId: string | number, params?: { sort?: string; page?: number; per_page?: number }) => {
    const res = await axios.get(`/api/public/products/${productId}/reviews`, { params });
    return res.data;
  },

  submitReview: async (productId: string | number, payload: { customer_name: string; customer_email?: string; rating: number; headline?: string; comment: string; photos?: string[] }) => {
    const res = await axios.post(`/api/public/products/${productId}/reviews`, payload);
    return res.data;
  },

  voteHelpful: async (reviewId: number) => {
    const res = await axios.post(`/api/public/reviews/${reviewId}/helpful`);
    return res.data;
  },

  getFeaturedReviews: async () => {
    const res = await axios.get('/api/public/reviews/featured');
    return res.data;
  }
};
