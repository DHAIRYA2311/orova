export const QUALITY_GRADE_OPTIONS = [
  'Grade A (Export)',
  'Grade A',
  'Grade B',
  'Standard',
  'Hold / Rework',
] as const;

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
          item.raw_material ||
          (Number(item.raw_material_id) === Number(batch.raw_material_id) ? batch.raw_material : null),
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

export function toLocalDateTimeInput(value?: string | Date | null): string {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function localInputToIsoString(value?: string | null): string | null {
  if (!value || !value.trim()) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function formatDateTimeDisplay(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDateDisplay(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDurationSummary(
  durationMinutes?: number | null,
  startedAt?: string | null,
  completedAt?: string | null
): string {
  let mins = typeof durationMinutes === 'number' && durationMinutes > 0 ? durationMinutes : 0;
  if (!mins && startedAt && completedAt) {
    const diffMs = new Date(completedAt).getTime() - new Date(startedAt).getTime();
    if (diffMs > 0) {
      mins = Math.max(1, Math.round(diffMs / 60000));
    }
  }
  if (!mins) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}
