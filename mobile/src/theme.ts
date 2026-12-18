export const COLORS = {
  burgundy: '#541B2B',
  burgundyDark: '#3F1320',
  cream: '#F5EFE5',
  creamBorder: '#E6DDD0',
  charcoal: '#292929',
  muted: '#6B7280',
  subtle: '#9CA3AF',
  white: '#FFFFFF',
  bg: '#FAF8F4',
  border: '#E5E7EB',
  orange: '#EA580C',
  orangeBg: '#FFF7ED',
  emerald: '#059669',
  emeraldBg: '#ECFDF5',
  amber: '#D97706',
  amberBg: '#FFFBEB',
  rose: '#DC2626',
  roseBg: '#FEF2F2',
  indigo: '#4338CA',
  indigoBg: '#EEF2FF',
} as const;

export const QUALITY_GRADES = [
  'Grade A (Export)',
  'Grade A',
  'Grade B',
  'Standard',
  'Hold / Rework',
] as const;

export function formatCurrency(value: number | string | null | undefined): string {
  const num = Number(value || 0);
  if (Number.isNaN(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDateOnly(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function toDateTimeInput(value?: string | Date | null): string {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function parseDateTimeInputToIso(value?: string | null): string | undefined {
  if (!value || !value.trim()) return undefined;
  const normalized = value.trim().replace(' ', 'T');
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

export function resolveMediaUrl(url: string | null | undefined, backendBase: string): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed || trimmed.includes('orova.com/logo.png') || trimmed === '/placeholder.svg') return undefined;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }
  const cleanBase = backendBase.replace(/\/+$/, '');
  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return cleanBase ? `${cleanBase}${cleanPath}` : cleanPath;
}

export function resolveBrandIdentity(brand: Record<string, any> | undefined, backendBase: string) {
  const b = brand || {};
  const supportEmail = String(b.support_email || '').trim();
  const supportPhone = String(b.support_phone || '').trim();
  const whatsappNumber = String(b.whatsapp_number || '').trim();
  const brandName = String(b.brand_name || '').trim() || supportEmail || 'OROVA';
  const legalName = String(b.legal_name || '').trim() || brandName;
  const facilityAddress = String(b.facility_address || '').trim();
  const city = String(b.city || '').trim();
  const state = String(b.state || '').trim();
  const pincode = String(b.pincode || '').trim();
  const country = String(b.country || '').trim();
  const fullAddress =
    String(b.full_address || '').trim() ||
    [facilityAddress, city, [state, pincode].filter(Boolean).join(' - '), country].filter(Boolean).join(', ');

  return {
    brandName,
    legalName,
    logoUrl: resolveMediaUrl(b.logo_url, backendBase),
    supportEmail,
    supportPhone,
    whatsappNumber,
    fullAddress,
    gstin: String(b.gstin || '').trim(),
    fssaiNumber: String(b.fssai_license_number || '').trim(),
    panNumber: String(b.pan_number || '').trim(),
    invoiceTerms: String(b.invoice_terms || '').trim(),
    invoicePrefix: String(b.invoice_prefix || 'ORO-INV-').trim(),
    idBrandCode: String(b.id_brand_code || 'ORO').trim().toUpperCase(),
    batchPattern: String(b.batch_id_pattern || '{BRAND}-{PROD}-{VAR}-{DDMMYYYY}-{RAND3}').trim(),
  };
}

export interface NormalizedBatchItem {
  id: number;
  batch_code: string;
  product_id: number;
  raw_material_id: number;
  product: any;
  raw_material: any;
  raw_input_weight_kg: number;
  raw_material_cost: number;
  allocated_overheads_cost: number;
  dehydrated_yield_kg: number;
  yield_percentage: number;
  shrinkage_percentage: number;
  cost_per_dried_kg: number;
  quality_grade: string;
  quality_notes: string;
  packaging_items: any[];
}

export function normalizeBatchItems(batch: any): NormalizedBatchItem[] {
  if (!batch) return [];
  if (Array.isArray(batch.items) && batch.items.length > 0) {
    return batch.items.map((item: any) => {
      const linkedPack =
        Array.isArray(item.packaging_items) && item.packaging_items.length > 0
          ? item.packaging_items
          : (batch.packaging_items || []).filter(
              (pi: any) =>
                (pi.production_batch_item_id && Number(pi.production_batch_item_id) === Number(item.id)) ||
                Number(pi.product_variant?.product_id) === Number(item.product_id)
            );
      return {
        id: Number(item.id),
        batch_code: item.batch_code || batch.batch_code || '',
        product_id: Number(item.product_id),
        raw_material_id: Number(item.raw_material_id),
        product: item.product || (Number(item.product_id) === Number(batch.product_id) ? batch.product : null),
        raw_material:
          item.raw_material || (Number(item.raw_material_id) === Number(batch.raw_material_id) ? batch.raw_material : null),
        raw_input_weight_kg: parseFloat(item.raw_input_weight_kg || '0') || 0,
        raw_material_cost: parseFloat(item.raw_material_cost || '0') || 0,
        allocated_overheads_cost: parseFloat(item.allocated_overheads_cost || '0') || 0,
        dehydrated_yield_kg: parseFloat(item.dehydrated_yield_kg || '0') || 0,
        yield_percentage: parseFloat(item.yield_percentage || '0') || 0,
        shrinkage_percentage: parseFloat(item.shrinkage_percentage || '0') || 0,
        cost_per_dried_kg: parseFloat(item.cost_per_dried_kg || '0') || 0,
        quality_grade: item.quality_grade || '',
        quality_notes: item.quality_notes || '',
        packaging_items: linkedPack,
      };
    });
  }

  return [
    {
      id: 0,
      batch_code: batch.batch_code || '',
      product_id: Number(batch.product_id),
      raw_material_id: Number(batch.raw_material_id),
      product: batch.product,
      raw_material: batch.raw_material,
      raw_input_weight_kg: parseFloat(batch.raw_input_weight_kg || '0') || 0,
      raw_material_cost: parseFloat(batch.raw_material_cost || '0') || 0,
      allocated_overheads_cost: parseFloat(batch.other_overheads_cost || '0') || 0,
      dehydrated_yield_kg: parseFloat(batch.dehydrated_yield_kg || '0') || 0,
      yield_percentage: parseFloat(batch.yield_percentage || '0') || 0,
      shrinkage_percentage: parseFloat(batch.shrinkage_percentage || '0') || 0,
      cost_per_dried_kg: parseFloat(batch.cost_per_dried_kg || '0') || 0,
      quality_grade: '',
      quality_notes: '',
      packaging_items: batch.packaging_items || [],
    },
  ];
}

export function extractApiError(err: any, fallback = 'Something went wrong.'): string {
  const data = err?.response?.data;
  if (data?.errors && typeof data.errors === 'object') {
    const first = Object.values(data.errors).flat()[0];
    if (typeof first === 'string' && first.trim()) return first;
  }
  if (typeof data?.message === 'string' && data.message.trim()) return data.message;
  if (typeof err?.message === 'string' && err.message.trim()) return err.message;
  return fallback;
}
