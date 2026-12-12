import { normalizeMediaUrl } from './media';

export const ID_DEFAULTS = {
  id_brand_code: 'ORO',
  order_id_pattern: 'ORD{YYYY}{DD}{MM}{ALNUM4}',
  customer_id_pattern: 'ORO-CUS-{YYYY}{MM}-{SEQ4}',
  batch_id_pattern: '{BRAND}-{PROD}-{VAR}-{DDMMYYYY}-{RAND3}',
  invoice_id_pattern: '{INV_PREFIX}{SEQ4}{FISCAL}',
  product_code_pattern: '{BRAND}-{PROD}',
  sku_pattern: '{BRAND}-{PROD}-{WEIGHT}G-{ALNUM4}',
  shipment_id_pattern: 'SHP-{YYYY}{MM}{DD}-{ALNUM4}',
  inquiry_id_pattern: '{BRAND}-B2B-{YYYY}{MM}-{SEQ4}',
} as const;

export interface IdFormatContext {
  brand?: string;
  invPrefix?: string;
  fiscal?: string;
  date?: Date | string;
  prod?: string;
  prodFull?: string;
  variant?: string;
  weight?: string | number;
  seq?: number;
  alnum3?: string;
  alnum4?: string;
  rand3?: string;
  rand4?: string;
}

const PRODUCT_ABBR_MAP: Record<string, string> = {
  beetroot: 'BT',
  'beet root': 'BT',
  mango: 'MG',
  tomato: 'TM',
  spinach: 'SP',
  onion: 'ON',
  garlic: 'GR',
  turmeric: 'TR',
  ginger: 'GN',
  carrot: 'CR',
  potato: 'PT',
  banana: 'BN',
  strawberry: 'SB',
  apple: 'AP',
  moringa: 'MR',
  coriander: 'CO',
  mint: 'MN',
  chilli: 'CH',
  chili: 'CH',
};

export function deriveProductTokenFrontend(nameOrCode?: string): string {
  const raw = (nameOrCode || '').trim();
  if (!raw) return 'BT';
  const lower = raw.toLowerCase();
  if (PRODUCT_ABBR_MAP[lower]) return PRODUCT_ABBR_MAP[lower];
  for (const [key, abbr] of Object.entries(PRODUCT_ABBR_MAP)) {
    if (lower.includes(key)) return abbr;
  }
  const clean = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return clean.slice(0, 2) || 'BT';
}

export function renderIdPattern(pattern: string, ctx: IdFormatContext = {}): string {
  const rawPattern = (pattern || '').trim();
  if (!rawPattern) return '';

  const d = ctx.date ? new Date(ctx.date) : new Date();
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;

  const yyyy = String(safeDate.getFullYear());
  const yy = yyyy.slice(-2);
  const mm = String(safeDate.getMonth() + 1).padStart(2, '0');
  const dd = String(safeDate.getDate()).padStart(2, '0');

  const brand = (ctx.brand || ID_DEFAULTS.id_brand_code).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || 'ORO';
  const invPrefix = (ctx.invPrefix || 'ORO-INV-').trim().toUpperCase();
  const fiscal = (ctx.fiscal || '/2026-27').trim();
  const seq = Number(ctx.seq || 1);
  const seq3 = String(seq).padStart(3, '0');
  const seq4 = String(seq).padStart(4, '0');

  const map: Record<string, string> = {
    '{BRAND}': brand,
    '{PREFIX}': brand,
    '{INV_PREFIX}': invPrefix,
    '{FISCAL}': fiscal,
    '{YYYY}': yyyy,
    '{YY}': yy,
    '{MM}': mm,
    '{DD}': dd,
    '{DDMMYYYY}': `${dd}${mm}${yyyy}`,
    '{YYYYDDMM}': `${yyyy}${dd}${mm}`,
    '{YYYYMMDD}': `${yyyy}${mm}${dd}`,
    '{YYYYMM}': `${yyyy}${mm}`,
    '{PROD}': (ctx.prod || 'BT').toUpperCase(),
    '{PROD_FULL}': (ctx.prodFull || 'BEETROOT').replace(/[^A-Za-z0-9]/g, '').toUpperCase(),
    '{VAR}': (ctx.variant || '').toUpperCase(),
    '{WEIGHT}': String(ctx.weight ?? '100'),
    '{SEQ}': String(seq),
    '{SEQ3}': seq3,
    '{SEQ4}': seq4,
    '{RAND3}': ctx.rand3 || '002',
    '{RAND4}': ctx.rand4 || '4821',
    '{ALNUM3}': ctx.alnum3 || 'B4K',
    '{ALNUM4}': ctx.alnum4 || 'A7K9',
    '{ALNUM6}': 'A7K9M2',
  };

  let out = rawPattern;
  for (const [token, val] of Object.entries(map)) {
    out = out.split(token).join(val);
  }

  return out
    .replace(/-+/g, '-')
    .replace(/\/+/g, '/')
    .replace(/^[-/]+|[-/]+$/g, '')
    .toUpperCase();
}

/**
 * Resolve Canonical Brand, Contact, Facility & Statutory Identity cleanly
 * from System Settings without injecting dummy contact strings.
 */
export function resolveBrandIdentity(brand?: Record<string, any>) {
  const supportEmail = String(brand?.support_email || '').trim();
  const accountsEmail = String(brand?.accounts_email || '').trim();
  const supportPhone = String(brand?.support_phone || '').trim();
  const whatsappNumber = String(brand?.whatsapp_number || '').trim();

  const facilityAddress = String(brand?.facility_address || '').trim();
  const city = String(brand?.city || '').trim();
  const state = String(brand?.state || '').trim();
  const stateCode = String(brand?.state_code || '').trim();
  const pincode = String(brand?.pincode || '').trim();
  const country = String(brand?.country || '').trim();

  const stateWithPin = [state, pincode].filter(Boolean).join(' - ');
  const fullAddress =
    String(brand?.full_address || '').trim() ||
    [facilityAddress, city, stateWithPin, country].filter(Boolean).join(', ');

  const brandName = String(brand?.brand_name || '').trim() || supportEmail || 'OROVA';
  const legalName =
    String(brand?.legal_name || '').trim() ||
    String(brand?.brand_name || '').trim() ||
    supportEmail ||
    'OROVA';

  return {
    brandName,
    legalName,
    brandTagline: String(brand?.brand_tagline || '').trim(),
    logoUrl: normalizeMediaUrl(String(brand?.logo_url || '').trim()) || '/logo.png',
    supportEmail,
    accountsEmail,
    supportPhone,
    whatsappNumber,
    facilityAddress,
    city,
    state,
    stateCode,
    pincode,
    country,
    fullAddress,
    gstin: String(brand?.gstin || '').trim(),
    panNumber: String(brand?.pan_number || '').trim(),
    fssaiNumber: String(brand?.fssai_license_number || '').trim(),
    bankUpiId: String(brand?.bank_upi_id || '').trim(),
  };
}

/**
 * Resolve invoice number consistently using System Settings invoice_id_pattern & order metadata.
 */
export function resolveOrderInvoiceNumber(order: any, brand: Record<string, any>): string {
  if (order?.invoice_number) {
    return String(order.invoice_number);
  }
  const pattern = brand?.invoice_id_pattern || ID_DEFAULTS.invoice_id_pattern;
  return renderIdPattern(pattern, {
    brand: brand?.id_brand_code || ID_DEFAULTS.id_brand_code,
    invPrefix: brand?.invoice_prefix || 'ORO-INV-',
    fiscal: brand?.invoice_fiscal_suffix || '/2026-27',
    date: order?.created_at || new Date(),
    seq: Number(order?.id || 1),
  });
}

/**
 * Resolve shipment / AWB fallback using System Settings shipment_id_pattern.
 */
export function resolveOrderShipmentNumber(order: any, brand: Record<string, any>): string {
  if (order?.tracking_number) {
    return String(order.tracking_number);
  }
  const pattern = brand?.shipment_id_pattern || ID_DEFAULTS.shipment_id_pattern;
  return renderIdPattern(pattern, {
    brand: brand?.id_brand_code || ID_DEFAULTS.id_brand_code,
    date: order?.shipped_at || order?.created_at || new Date(),
    seq: Number(order?.id || 1),
    alnum4: String(order?.order_number || order?.id || '0001').slice(-4).toUpperCase(),
  });
}
