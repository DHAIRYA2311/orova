import axios from "@/lib/axios";

export interface PublicStoreSettings {
  brand_name: string;
  legal_name: string;
  brand_tagline: string;
  logo_url: string;
  support_email: string;
  support_phone: string;
  whatsapp_number: string;
  fssai_license_number: string;
  gstin: string;
  default_hsn: string;
  default_gst_rate: number;
  is_announcement_enabled: boolean;
  announcement_text: string;
  announcement_bg_color: string;
  announcement_text_color: string;
  announcement_link: string;
  is_coming_soon: boolean;
  coming_soon_note: string;
  maintenance_mode: boolean;
  maintenance_title: string;
  maintenance_message: string;
  min_order_value: number;
  enable_cod: boolean;
  cod_fee: number;
  free_shipping_threshold: number;
  facility_address: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  [key: string]: any;
}

export interface AdminSettingsResponse {
  settings: Record<string, any>;
  grouped: Record<string, Record<string, any>>;
}

export const settingsApi = {
  // Public Storefront Settings
  getSettings: async (): Promise<PublicStoreSettings> => {
    const { data } = await axios.get("/api/settings");
    return data;
  },

  // Admin Full Settings
  getAdminSettings: async (): Promise<AdminSettingsResponse> => {
    const { data } = await axios.get("/api/admin/settings");
    return data;
  },

  updateAdminSettings: async (payload: Record<string, any>): Promise<AdminSettingsResponse> => {
    const { data } = await axios.post("/api/admin/settings", payload);
    return data;
  },

  // Legacy compatibility
  updateSettings: async (settings: Partial<PublicStoreSettings>): Promise<any> => {
    const { data } = await axios.post("/api/admin/settings", settings);
    return data;
  },
};
