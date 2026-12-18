import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getApiBaseUrl } from '../lib/api';
import {
  Badge,
  BarcodeScannerModal,
  Btn,
  Card,
  EmptyState,
  Field,
  SelectPickerField,
} from '../components/Ui';
import { buildBatchReportHtml, printOrSharePdf } from '../lib/pdfTemplates';
import {
  COLORS,
  QUALITY_GRADES,
  extractApiError,
  formatCurrency,
  formatDateOnly,
  formatDateTime,
  normalizeBatchItems,
  parseDateTimeInputToIso,
  toDateTimeInput,
} from '../theme';

interface StartStreamDraft {
  key: string;
  raw_material_id: string;
  product_id: string;
  raw_input_weight_kg: string;
  batch_code: string;
  manual: boolean;
}

const makeStreamDraft = (): StartStreamDraft => ({
  key: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  raw_material_id: '',
  product_id: '',
  raw_input_weight_kg: '',
  batch_code: '',
  manual: false,
});

function buildClientStreamCode(
  pattern: string,
  brandCode: string,
  sourceName: string,
  mfd: string,
  seq: number
): string {
  const clean = sourceName.replace(/[^A-Za-z]/g, '').toUpperCase();
  const prodToken = clean.slice(0, 2) || 'RM';
  const d = mfd ? new Date(mfd) : new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = String(d.getFullYear());
  const rand3 = String(((seq + 2) % 998) + 1).padStart(3, '0');

  return pattern
    .replace(/\{BRAND\}/g, brandCode || 'ORO')
    .replace(/\{PROD\}/g, prodToken)
    .replace(/\{PROD_FULL\}/g, clean || 'PRODUCT')
    .replace(/\{VAR\}/g, '')
    .replace(/\{WEIGHT\}/g, '')
    .replace(/\{DDMMYYYY\}/g, `${dd}${mm}${yyyy}`)
    .replace(/\{YYYYDDMM\}/g, `${yyyy}${dd}${mm}`)
    .replace(/\{YYYYMM\}/g, `${yyyy}${mm}`)
    .replace(/\{RAND3\}/g, rand3)
    .replace(/\{SEQ3\}/g, String(seq).padStart(3, '0'))
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toUpperCase();
}

export function BatchesScreen() {
  const queryClient = useQueryClient();
  const apiBase = getApiBaseUrl();

  const [statusFilter, setStatusFilter] = useState<'all' | 'in_progress' | 'completed' | 'cancelled'>('all');
  const [search, setSearch] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  // Live 1s clock for running DEHYDRATOR-01 timer
  const [nowMs, setNowMs] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Modals
  const [startOpen, setStartOpen] = useState(false);
  const [completeBatch, setCompleteBatch] = useState<any | null>(null);
  const [editBatch, setEditBatch] = useState<any | null>(null);
  const [viewBatch, setViewBatch] = useState<any | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  // Start Form State
  const [streams, setStreams] = useState<StartStreamDraft[]>([makeStreamDraft()]);
  const [runCode, setRunCode] = useState('');
  const [startDt, setStartDt] = useState(() => toDateTimeInput(new Date()));
  const [startMfd, setStartMfd] = useState(() => new Date().toISOString().split('T')[0]);
  const [startOverheads, setStartOverheads] = useState('500');
  const [startNotes, setStartNotes] = useState('');

  // Complete Form State
  const [compMfd, setCompMfd] = useState('');
  const [compExpiry, setCompExpiry] = useState('');
  const [compStartDt, setCompStartDt] = useState('');
  const [compEndDt, setCompEndDt] = useState('');
  const [compOverheads, setCompOverheads] = useState('0');
  const [compNotes, setCompNotes] = useState('');
  const [compStreams, setCompStreams] = useState<
    Record<number, { yieldKg: string; qualityGrade: string; qualityNotes: string; packs: Record<number, string> }>
  >({});

  // Edit Form State
  const [editCode, setEditCode] = useState('');
  const [editStartDt, setEditStartDt] = useState('');
  const [editEndDt, setEditEndDt] = useState('');
  const [editMfd, setEditMfd] = useState('');
  const [editExpiry, setEditExpiry] = useState('');
  const [editOverheads, setEditOverheads] = useState('0');
  const [editNotes, setEditNotes] = useState('');
  const [editItemsMap, setEditItemsMap] = useState<
    Record<number, { batchCode: string; grade: string; notes: string }>
  >({});

  const { data: batchesData, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['mobile-batches'],
    queryFn: async () => {
      const res = await api.get('/api/admin/batches?per_page=100');
      return res.data;
    },
  });

  const { data: rawData } = useQuery({
    queryKey: ['mobile-raw-materials'],
    queryFn: async () => {
      const res = await api.get('/api/admin/raw-materials');
      return res.data;
    },
  });

  const { data: productsData } = useQuery({
    queryKey: ['mobile-products'],
    queryFn: async () => {
      const res = await api.get('/api/admin/products?per_page=100');
      return res.data;
    },
  });

  const { data: settingsData } = useQuery({
    queryKey: ['mobile-admin-settings'],
    queryFn: async () => {
      try {
        const res = await api.get('/api/admin/settings');
        return res.data?.settings || {};
      } catch {
        const pub = await api.get('/api/public/settings');
        return pub.data || {};
      }
    },
    staleTime: 60000,
  });

  const batches: any[] = batchesData?.batches?.data || [];
  const rawMaterials: any[] = rawData?.raw_materials || [];
  const products: any[] = productsData?.data || productsData?.products?.data || productsData?.products || [];
  const activeBatch = useMemo(() => batches.find((b) => b.status === 'in_progress'), [batches]);

  const activeTimerText = useMemo(() => {
    if (!activeBatch) return null;
    const startMs = new Date(activeBatch.started_at || activeBatch.created_at).getTime();
    const diff = Math.max(0, Math.floor((nowMs - startMs) / 1000));
    const h = Math.floor(diff / 3600);
    const m = Math.floor((diff % 3600) / 60);
    const s = diff % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, [activeBatch, nowMs]);

  const filteredBatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return batches.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      const items = normalizeBatchItems(b);
      return (
        b.batch_code?.toLowerCase().includes(q) ||
        items.some(
          (it) =>
            it.batch_code?.toLowerCase().includes(q) ||
            it.product?.name?.toLowerCase().includes(q) ||
            it.raw_material?.name?.toLowerCase().includes(q)
        )
      );
    });
  }, [batches, statusFilter, search]);

  const startMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await api.post('/api/admin/batches', payload);
      return res.data;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['mobile-batches'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-raw-materials'] });
      setStartOpen(false);
      Alert.alert('Run Started', res?.message || 'DEHYDRATOR-01 started.');
    },
    onError: (err: any) => Alert.alert('Error', extractApiError(err, 'Failed to start batch.')),
  });

  const completeMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: any }) => {
      const res = await api.post(`/api/admin/batches/${id}/complete`, payload);
      return res.data;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['mobile-batches'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-products'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-raw-materials'] });
      setCompleteBatch(null);
      Alert.alert('Batch Completed', res?.message || 'Separate product pouches stocked cleanly.');
    },
    onError: (err: any) => Alert.alert('Error', extractApiError(err, 'Failed to package batch.')),
  });

  const editMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: any }) => {
      const res = await api.put(`/api/admin/batches/${id}`, payload);
      return res.data;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['mobile-batches'] });
      setEditBatch(null);
      if (viewBatch && res?.batch && viewBatch.id === res.batch.id) {
        setViewBatch(res.batch);
      }
      Alert.alert('Saved', res?.message || 'Batch details updated.');
    },
    onError: (err: any) => Alert.alert('Error', extractApiError(err, 'Failed to save changes.')),
  });

  const openStartModal = () => {
    setStreams([makeStreamDraft()]);
    setRunCode('');
    setStartDt(toDateTimeInput(new Date()));
    setStartMfd(new Date().toISOString().split('T')[0]);
    setStartOverheads('500');
    setStartNotes('');
    setStartOpen(true);
  };

  const openCompleteModal = (b: any) => {
    setCompleteBatch(b);
    setCompMfd(b.mfd_date ? String(b.mfd_date).slice(0, 10) : new Date().toISOString().split('T')[0]);
    setCompExpiry(
      b.expiry_date
        ? String(b.expiry_date).slice(0, 10)
        : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
    );
    setCompStartDt(toDateTimeInput(b.started_at || b.created_at));
    setCompEndDt(toDateTimeInput(new Date()));
    setCompOverheads(String(b.other_overheads_cost ?? '0'));
    setCompNotes(b.processing_notes || '');

    const initStreams: typeof compStreams = {};
    normalizeBatchItems(b).forEach((it) => {
      initStreams[it.id] = {
        yieldKg: '',
        qualityGrade: it.quality_grade || 'Grade A',
        qualityNotes: it.quality_notes || '',
        packs: {},
      };
    });
    setCompStreams(initStreams);
  };

  const openEditModal = (b: any) => {
    setEditBatch(b);
    setEditCode(b.batch_code || '');
    setEditStartDt(toDateTimeInput(b.started_at || b.created_at));
    setEditEndDt(b.completed_at ? toDateTimeInput(b.completed_at) : '');
    setEditMfd(b.mfd_date ? String(b.mfd_date).slice(0, 10) : '');
    setEditExpiry(b.expiry_date ? String(b.expiry_date).slice(0, 10) : '');
    setEditOverheads(String(b.other_overheads_cost ?? '0'));
    setEditNotes(b.processing_notes || '');

    const map: typeof editItemsMap = {};
    normalizeBatchItems(b).forEach((it) => {
      map[it.id] = {
        batchCode: it.batch_code || '',
        grade: it.quality_grade || '',
        notes: it.quality_notes || '',
      };
    });
    setEditItemsMap(map);
  };

  const handleStartSubmit = () => {
    if (streams.some((s) => !s.raw_material_id || !s.product_id || !(parseFloat(s.raw_input_weight_kg) > 0))) {
      Alert.alert('Missing Fields', 'Select Raw Material, Target Product, and Fresh kg for every stream.');
      return;
    }

    const pattern = settingsData?.batch_id_pattern || '{BRAND}-{PROD}-{VAR}-{DDMMYYYY}-{RAND3}';
    const brandCode = settingsData?.id_brand_code || 'ORO';

    const codes = streams.map((s, idx) => {
      if (s.batch_code.trim()) return s.batch_code.trim().toUpperCase();
      const prod = products.find((p) => String(p.id) === s.product_id);
      const rm = rawMaterials.find((m) => String(m.id) === s.raw_material_id);
      return buildClientStreamCode(pattern, brandCode, prod?.name || rm?.name || 'RM', startMfd, batches.length + idx + 1);
    });

    if (new Set(codes).size !== codes.length) {
      Alert.alert('Duplicate Code', 'Every raw material stream must have a unique Batch Code.');
      return;
    }

    startMutation.mutate({
      batch_code: streams.length > 1 ? runCode.trim() || undefined : undefined,
      started_at: parseDateTimeInputToIso(startDt),
      mfd_date: startMfd,
      other_overheads_cost: parseFloat(startOverheads || '0'),
      dehydrator_machine_id: 'DEHYDRATOR-01',
      processing_notes: startNotes.trim() || undefined,
      items: streams.map((s, idx) => ({
        batch_code: codes[idx],
        raw_material_id: Number(s.raw_material_id),
        product_id: Number(s.product_id),
        raw_input_weight_kg: parseFloat(s.raw_input_weight_kg),
      })),
    });
  };

  const handleCompleteSubmit = () => {
    if (!completeBatch) return;
    const batchItems = normalizeBatchItems(completeBatch);
    const itemsPayload: any[] = [];

    for (const it of batchItems) {
      const st = compStreams[it.id];
      const dryKg = parseFloat(st?.yieldKg || '0');
      const prodName = it.product?.name || `Product #${it.product_id}`;

      if (!dryKg || dryKg <= 0 || dryKg > it.raw_input_weight_kg) {
        Alert.alert('Invalid Yield', `Enter dried yield between 0.01 and ${it.raw_input_weight_kg} kg for ${prodName}.`);
        return;
      }

      const packItems = Object.entries(st?.packs || {})
        .filter(([_, q]) => Number(q) > 0)
        .map(([variantId, q]) => ({
          product_variant_id: Number(variantId),
          quantity_pouches_packed: Number(q),
        }));

      if (packItems.length === 0) {
        Alert.alert('Missing Pouches', `Allocate at least one pouch size for ${prodName}.`);
        return;
      }

      itemsPayload.push({
        id: it.id,
        dehydrated_yield_kg: dryKg,
        quality_grade: st?.qualityGrade || null,
        quality_notes: st?.qualityNotes || null,
        packaging_items: packItems,
      });
    }

    completeMutation.mutate({
      id: completeBatch.id,
      payload: {
        mfd_date: compMfd,
        expiry_date: compExpiry,
        started_at: parseDateTimeInputToIso(compStartDt),
        completed_at: parseDateTimeInputToIso(compEndDt),
        other_overheads_cost: parseFloat(compOverheads || '0'),
        processing_notes: compNotes,
        items: itemsPayload,
      },
    });
  };

  const handleEditSubmit = () => {
    if (!editBatch || !editCode.trim()) {
      Alert.alert('Required', 'Batch Code is required.');
      return;
    }

    const batchItems = normalizeBatchItems(editBatch);
    editMutation.mutate({
      id: editBatch.id,
      payload: {
        batch_code: editCode.trim().toUpperCase(),
        started_at: parseDateTimeInputToIso(editStartDt) || null,
        completed_at: editEndDt.trim() ? parseDateTimeInputToIso(editEndDt) || null : null,
        mfd_date: editMfd || null,
        expiry_date: editExpiry || null,
        other_overheads_cost: parseFloat(editOverheads || '0'),
        processing_notes: editNotes,
        items: batchItems
          .filter((it) => it.id > 0)
          .map((it) => ({
            id: it.id,
            batch_code: editItemsMap[it.id]?.batchCode?.trim() || null,
            quality_grade: editItemsMap[it.id]?.grade || null,
            quality_notes: editItemsMap[it.id]?.notes || null,
          })),
      },
    });
  };

  const handleBatchPdf = async (batch: any, mode: 'print' | 'share') => {
    setPdfBusy(true);
    try {
      const html = buildBatchReportHtml(batch, settingsData, apiBase);
      await printOrSharePdf(html, mode, `OROVA-Batch-${batch.batch_code}.pdf`);
    } catch (err: any) {
      Alert.alert('PDF Error', extractApiError(err, 'Failed to generate Batch PDF.'));
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Live DEHYDRATOR-01 Chamber Banner (only when active) */}
      {activeBatch ? (
        <View style={styles.liveBanner}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={styles.liveDot} />
              <Text style={styles.liveTitle}>DEHYDRATOR-01 RUNNING</Text>
              <Text style={styles.liveTimer}>{activeTimerText}</Text>
            </View>
            <Text style={styles.liveSub} numberOfLines={1}>
              {activeBatch.batch_code} • {normalizeBatchItems(activeBatch).map((i) => i.product?.name).join(' + ')} ({activeBatch.raw_input_weight_kg} kg)
            </Text>
          </View>
          <Btn title="Stop & Pack" variant="orange" compact onPress={() => openCompleteModal(activeBatch)} />
        </View>
      ) : null}

      {/* Toolbar */}
      <View style={styles.toolbar}>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={16} color={COLORS.subtle} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search batch code, product..."
            placeholderTextColor={COLORS.subtle}
            style={{ flex: 1, fontSize: 13, color: COLORS.charcoal, padding: 0 }}
          />
        </View>
        <Btn title="" icon="qr-code-outline" variant="outline" compact onPress={() => setScannerOpen(true)} />
        <Btn title="Start Run" icon="flame-outline" variant="orange" compact onPress={openStartModal} />
      </View>

      {/* Filter Pills */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillRow} contentContainerStyle={{ gap: 6, paddingHorizontal: 14 }}>
        {[
          { id: 'all', label: 'All Batches' },
          { id: 'in_progress', label: 'In Machine' },
          { id: 'completed', label: 'Completed' },
          { id: 'cancelled', label: 'Cancelled' },
        ].map((st) => {
          const active = statusFilter === st.id;
          return (
            <Pressable
              key={st.id}
              onPress={() => setStatusFilter(st.id as any)}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillText, active && { color: '#fff' }]}>{st.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Batches List */}
      <FlatList
        data={filteredBatches}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => { refetch(); }} tintColor={COLORS.burgundy} />
        }
        renderItem={({ item: b }) => {
          const items = normalizeBatchItems(b);
          const tone =
            b.status === 'completed' ? 'emerald' : b.status === 'in_progress' ? 'amber' : 'neutral';

          return (
            <Card onPress={() => setViewBatch(b)}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontWeight: '800', fontSize: 13, color: COLORS.charcoal }}>{b.batch_code}</Text>
                <Badge label={String(b.status).replace(/_/g, ' ').toUpperCase()} tone={tone} />
              </View>

              {items.length > 1 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
                  {items.map((it, idx) => (
                    <Badge key={it.id || idx} label={it.batch_code} tone="burgundy" />
                  ))}
                </View>
              ) : null}

              <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.charcoal, marginTop: 6 }}>
                {items.map((it) => it.product?.name).filter(Boolean).join(' + ')}
              </Text>
              <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 2 }}>
                Input: {b.raw_input_weight_kg} kg • Yield: {b.status === 'completed' ? `${b.dehydrated_yield_kg} kg (${b.shrinkage_percentage}% loss)` : 'Drying...'}
              </Text>

              <View style={styles.cardActions}>
                {b.status === 'in_progress' ? (
                  <>
                    <Btn title="Stop & Pack" icon="square" variant="orange" compact onPress={() => openCompleteModal(b)} style={{ flex: 1 }} />
                    <Btn title="Edit" icon="create-outline" variant="outline" compact onPress={() => openEditModal(b)} />
                  </>
                ) : (
                  <>
                    <Btn title="Edit" icon="create-outline" variant="outline" compact onPress={() => openEditModal(b)} style={{ flex: 1 }} />
                    <Btn
                      title="PDF Report"
                      icon="document-text-outline"
                      variant="primary"
                      compact
                      loading={pdfBusy}
                      onPress={() => handleBatchPdf(b, 'share')}
                      style={{ flex: 1 }}
                    />
                  </>
                )}
              </View>
            </Card>
          );
        }}
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator size="large" color={COLORS.burgundy} style={{ marginTop: 40 }} />
          ) : (
            <EmptyState icon="flame-outline" title="No dehydration batches found" />
          )
        }
      />

      {/* Start Multi-Material Batch Modal */}
      <Modal visible={startOpen} animationType="slide" onRequestClose={() => setStartOpen(false)}>
        <View style={styles.modalScreen}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Start Multi-Material Run</Text>
            <Pressable onPress={() => setStartOpen(false)}>
              <Ionicons name="close" size={24} color={COLORS.charcoal} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={styles.sectionLbl}>Raw Material Tray Streams</Text>
              <Btn
                title="+ Add Material"
                compact
                variant="outline"
                onPress={() => setStreams((prev) => [...prev, makeStreamDraft()])}
              />
            </View>

            {streams.map((st, idx) => {
              const pattern = settingsData?.batch_id_pattern || '{BRAND}-{PROD}-{VAR}-{DDMMYYYY}-{RAND3}';
              const brandCode = settingsData?.id_brand_code || 'ORO';
              return (
                <Card key={st.key} style={{ backgroundColor: COLORS.cream, borderColor: COLORS.creamBorder }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <Text style={{ fontWeight: '800', fontSize: 12, color: COLORS.burgundy }}>
                      Stream #{idx + 1} (Unmixed Output)
                    </Text>
                    {streams.length > 1 ? (
                      <Pressable onPress={() => setStreams((prev) => prev.filter((x) => x.key !== st.key))}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.rose }}>Remove</Text>
                      </Pressable>
                    ) : null}
                  </View>

                  <SelectPickerField
                    label="Raw Material"
                    required
                    value={st.raw_material_id}
                    options={rawMaterials.map((m) => ({
                      value: String(m.id),
                      label: m.name,
                      subtitle: `Avail: ${m.current_stock_kg} kg @ ${formatCurrency(m.average_cost_per_kg)}/kg`,
                    }))}
                    onSelect={(val) => {
                      const rm = rawMaterials.find((m) => String(m.id) === val);
                      setStreams((prev) =>
                        prev.map((r, rIdx) => {
                          if (r.key !== st.key) return r;
                          const prod = products.find((p) => String(p.id) === r.product_id);
                          return {
                            ...r,
                            raw_material_id: val,
                            batch_code: r.manual
                              ? r.batch_code
                              : buildClientStreamCode(pattern, brandCode, prod?.name || rm?.name || 'RM', startMfd, batches.length + rIdx + 1),
                          };
                        })
                      );
                    }}
                  />

                  <SelectPickerField
                    label="Target Finished Product"
                    required
                    value={st.product_id}
                    options={products.map((p) => ({
                      value: String(p.id),
                      label: p.name,
                      subtitle: `${(p.variants || []).length} variants`,
                    }))}
                    onSelect={(val) => {
                      const prod = products.find((p) => String(p.id) === val);
                      setStreams((prev) =>
                        prev.map((r, rIdx) => {
                          if (r.key !== st.key) return r;
                          const rm = rawMaterials.find((m) => String(m.id) === r.raw_material_id);
                          return {
                            ...r,
                            product_id: val,
                            batch_code: r.manual
                              ? r.batch_code
                              : buildClientStreamCode(pattern, brandCode, prod?.name || rm?.name || 'RM', startMfd, batches.length + rIdx + 1),
                          };
                        })
                      );
                    }}
                  />

                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Field
                        label="Batch Code"
                        required
                        value={st.batch_code}
                        onChangeText={(txt) =>
                          setStreams((prev) =>
                            prev.map((r) =>
                              r.key === st.key ? { ...r, batch_code: txt.toUpperCase(), manual: txt.trim() !== '' } : r
                            )
                          )
                        }
                        placeholder="Auto / Custom"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Field
                        label="Fresh Input (kg)"
                        required
                        value={st.raw_input_weight_kg}
                        onChangeText={(txt) =>
                          setStreams((prev) =>
                            prev.map((r) => (r.key === st.key ? { ...r, raw_input_weight_kg: txt } : r))
                          )
                        }
                        keyboardType="numeric"
                        placeholder="e.g. 50"
                      />
                    </View>
                  </View>
                </Card>
              );
            })}

            {streams.length > 1 ? (
              <Field label="Chamber Run ID (Blank = Auto ORO-RUN-...)" value={runCode} onChangeText={(t) => setRunCode(t.toUpperCase())} />
            ) : null}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="Started (YYYY-MM-DD HH:mm)" value={startDt} onChangeText={setStartDt} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="MFD Date (YYYY-MM-DD)" value={startMfd} onChangeText={setStartMfd} />
              </View>
            </View>
            <Field label="Overheads (₹)" value={startOverheads} onChangeText={setStartOverheads} keyboardType="numeric" />
            <Field label="Notes" value={startNotes} onChangeText={setStartNotes} multiline />

            <Btn title="Start DEHYDRATOR-01 Run" icon="play" variant="secondary" loading={startMutation.isPending} onPress={handleStartSubmit} />
          </ScrollView>
        </View>
      </Modal>

      {/* Complete & Separate Pouch Packaging Modal */}
      <Modal visible={Boolean(completeBatch)} animationType="slide" onRequestClose={() => setCompleteBatch(null)}>
        <View style={styles.modalScreen}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalTitle}>Stop &amp; Pack — {completeBatch?.batch_code}</Text>
              <Text style={{ fontSize: 11, color: COLORS.muted }}>Pack each stream strictly into its own product pouches</Text>
            </View>
            <Pressable onPress={() => setCompleteBatch(null)}>
              <Ionicons name="close" size={24} color={COLORS.charcoal} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="MFD Date" value={compMfd} onChangeText={setCompMfd} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Expiry Date" value={compExpiry} onChangeText={setCompExpiry} />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="Started (YYYY-MM-DD HH:mm)" value={compStartDt} onChangeText={setCompStartDt} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Completed (YYYY-MM-DD HH:mm)" value={compEndDt} onChangeText={setCompEndDt} />
              </View>
            </View>

            {completeBatch &&
              normalizeBatchItems(completeBatch).map((it, idx) => {
                const st = compStreams[it.id] || { yieldKg: '', qualityGrade: 'Grade A', qualityNotes: '', packs: {} };
                const prod = products.find((p) => Number(p.id) === Number(it.product_id)) || it.product;
                const variants = prod?.variants || [];
                const yieldG = (parseFloat(st.yieldKg || '0') || 0) * 1000;
                const packedG = variants.reduce(
                  (s: number, v: any) => s + (parseInt(st.packs[v.id] || '0', 10) || 0) * (Number(v.weight_grams) || 0),
                  0
                );

                return (
                  <Card key={it.id || idx} style={{ borderColor: COLORS.creamBorder }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <Text style={{ fontWeight: '800', fontSize: 13, color: COLORS.burgundy, flex: 1 }}>
                        {it.raw_material?.name} ({it.raw_input_weight_kg} kg) → {it.product?.name}
                      </Text>
                      <Badge label={it.batch_code} tone="cream" />
                    </View>

                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <Field
                          label={`Dried Yield (max ${it.raw_input_weight_kg} kg)`}
                          required
                          value={st.yieldKg}
                          onChangeText={(txt) =>
                            setCompStreams((prev) => ({ ...prev, [it.id]: { ...st, yieldKg: txt } }))
                          }
                          keyboardType="numeric"
                          placeholder="e.g. 5.0"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <SelectPickerField
                          label="Quality Grade"
                          value={st.qualityGrade}
                          options={QUALITY_GRADES.map((g) => ({ value: g, label: g }))}
                          onSelect={(val) =>
                            setCompStreams((prev) => ({ ...prev, [it.id]: { ...st, qualityGrade: val } }))
                          }
                        />
                      </View>
                    </View>

                    <Field
                      label="Quality Notes"
                      value={st.qualityNotes}
                      onChangeText={(txt) =>
                        setCompStreams((prev) => ({ ...prev, [it.id]: { ...st, qualityNotes: txt } }))
                      }
                      placeholder="Moisture %, color, crunch..."
                    />

                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.charcoal }}>
                        Pouches for {it.product?.name}
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: packedG > yieldG ? COLORS.rose : COLORS.emerald }}>
                        {packedG}g / {yieldG}g
                      </Text>
                    </View>

                    {variants.map((v: any) => (
                      <View key={v.id} style={styles.packRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.charcoal }}>
                            {v.name} ({v.weight_grams}g)
                          </Text>
                          <Text style={{ fontSize: 10, color: COLORS.muted }}>{v.sku}</Text>
                        </View>
                        <TextInput
                          value={st.packs[v.id] || ''}
                          onChangeText={(txt) =>
                            setCompStreams((prev) => ({
                              ...prev,
                              [it.id]: { ...st, packs: { ...st.packs, [v.id]: txt } },
                            }))
                          }
                          keyboardType="numeric"
                          placeholder="0"
                          style={styles.packInput}
                        />
                      </View>
                    ))}
                  </Card>
                );
              })}

            <Field label="Final Overheads (₹)" value={compOverheads} onChangeText={setCompOverheads} keyboardType="numeric" />
            <Field label="Completion Notes" value={compNotes} onChangeText={setCompNotes} multiline />
            <Btn
              title="Complete & Stock Separate Pouches"
              icon="checkmark-done"
              variant="orange"
              loading={completeMutation.isPending}
              onPress={handleCompleteSubmit}
            />
          </ScrollView>
        </View>
      </Modal>

      {/* Edit Batch Details Modal (Works Post-Completion) */}
      <Modal visible={Boolean(editBatch)} animationType="slide" onRequestClose={() => setEditBatch(null)}>
        <View style={styles.modalScreen}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Edit Batch Details</Text>
            <Pressable onPress={() => setEditBatch(null)}>
              <Ionicons name="close" size={24} color={COLORS.charcoal} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            <Field label="Run / Batch Number" required value={editCode} onChangeText={(t) => setEditCode(t.toUpperCase())} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="Started (YYYY-MM-DD HH:mm)" value={editStartDt} onChangeText={setEditStartDt} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Completed (YYYY-MM-DD HH:mm)" value={editEndDt} onChangeText={setEditEndDt} />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="MFD Date" value={editMfd} onChangeText={setEditMfd} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Expiry Date" value={editExpiry} onChangeText={setEditExpiry} />
              </View>
            </View>
            <Field label="Overheads (₹)" value={editOverheads} onChangeText={setEditOverheads} keyboardType="numeric" />

            <Text style={[styles.sectionLbl, { marginTop: 6 }]}>Each Product Stream Code &amp; Quality</Text>
            {editBatch &&
              normalizeBatchItems(editBatch).map((it, idx) => {
                const ed = editItemsMap[it.id] || { batchCode: it.batch_code, grade: it.quality_grade, notes: it.quality_notes };
                return (
                  <Card key={it.id || idx} style={{ backgroundColor: COLORS.cream, borderColor: COLORS.creamBorder }}>
                    <Text style={{ fontWeight: '800', fontSize: 13, color: COLORS.charcoal, marginBottom: 8 }}>
                      {it.product?.name} (from {it.raw_material?.name})
                    </Text>
                    <Field
                      label="Stream Batch Code"
                      value={ed.batchCode}
                      onChangeText={(txt) =>
                        setEditItemsMap((prev) => ({ ...prev, [it.id]: { ...ed, batchCode: txt.toUpperCase() } }))
                      }
                    />
                    <SelectPickerField
                      label="Quality Grade"
                      value={ed.grade}
                      options={[
                        { value: '', label: '-- Not Graded --' },
                        ...QUALITY_GRADES.map((g) => ({ value: g, label: g })),
                      ]}
                      onSelect={(val) =>
                        setEditItemsMap((prev) => ({ ...prev, [it.id]: { ...ed, grade: val } }))
                      }
                    />
                    <Field
                      label="Quality Notes"
                      value={ed.notes}
                      onChangeText={(txt) =>
                        setEditItemsMap((prev) => ({ ...prev, [it.id]: { ...ed, notes: txt } }))
                      }
                    />
                  </Card>
                );
              })}

            <Field label="Processing Notes" value={editNotes} onChangeText={setEditNotes} multiline />
            <Btn title="Save Batch Changes" icon="checkmark" loading={editMutation.isPending} onPress={handleEditSubmit} />
          </ScrollView>
        </View>
      </Modal>

      {/* View Batch Traceability Modal */}
      <Modal visible={Boolean(viewBatch)} animationType="slide" onRequestClose={() => setViewBatch(null)}>
        <View style={styles.modalScreen}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{viewBatch?.batch_code}</Text>
            <Pressable onPress={() => setViewBatch(null)}>
              <Ionicons name="close" size={24} color={COLORS.charcoal} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
            {viewBatch ? (
              <>
                <Card>
                  <Badge
                    label={String(viewBatch.status).toUpperCase()}
                    tone={viewBatch.status === 'completed' ? 'emerald' : 'amber'}
                  />
                  <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 8 }}>
                    Started: {formatDateTime(viewBatch.started_at || viewBatch.created_at)}
                    {'\n'}Completed: {viewBatch.completed_at ? formatDateTime(viewBatch.completed_at) : 'Running'}
                    {'\n'}MFD: {formatDateOnly(viewBatch.mfd_date)} • Expiry: {formatDateOnly(viewBatch.expiry_date)}
                  </Text>
                </Card>

                {normalizeBatchItems(viewBatch).map((it, idx) => (
                  <Card key={it.id || idx}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontWeight: '800', fontSize: 13, color: COLORS.burgundy, flex: 1 }}>
                        {it.raw_material?.name} → {it.product?.name}
                      </Text>
                      <Badge label={it.batch_code} tone="cream" />
                    </View>
                    <Text style={{ fontSize: 12, color: COLORS.charcoal, marginTop: 6 }}>
                      Input: {it.raw_input_weight_kg} kg • Yield: {it.dehydrated_yield_kg} kg • Shrink: {it.shrinkage_percentage}%
                    </Text>
                    {it.quality_grade ? (
                      <Text style={{ fontSize: 12, color: COLORS.burgundy, fontWeight: '700', marginTop: 4 }}>
                        Quality: {it.quality_grade} {it.quality_notes ? `— ${it.quality_notes}` : ''}
                      </Text>
                    ) : null}
                    {(it.packaging_items || []).map((pi: any) => (
                      <Text key={pi.id} style={{ fontSize: 11, color: COLORS.muted, marginTop: 3 }}>
                        • {pi.product_variant?.name || `${pi.pouch_size_grams}g`}: {pi.quantity_pouches_packed} pouches ({formatCurrency(pi.unit_cost_allocated)}/pouch)
                      </Text>
                    ))}
                  </Card>
                ))}

                <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                  <Btn
                    title="Edit Details"
                    icon="create-outline"
                    variant="outline"
                    onPress={() => {
                      const b = viewBatch;
                      setViewBatch(null);
                      openEditModal(b);
                    }}
                    style={{ flex: 1 }}
                  />
                  <Btn
                    title="Share PDF Report"
                    icon="share-outline"
                    loading={pdfBusy}
                    onPress={() => handleBatchPdf(viewBatch, 'share')}
                    style={{ flex: 1 }}
                  />
                </View>
              </>
            ) : null}
          </ScrollView>
        </View>
      </Modal>

      <BarcodeScannerModal
        visible={scannerOpen}
        title="Scan Batch Report QR"
        onClose={() => setScannerOpen(false)}
        onScanned={(val) => {
          setScannerOpen(false);
          const parts = val.split('|');
          const code = parts[0] === 'OROVA-BATCH' && parts[1] ? parts[1] : val;
          setSearch(code.trim());
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  liveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#111827',
    marginHorizontal: 14,
    marginTop: 12,
    padding: 12,
    borderRadius: 16,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.orange,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#34D399',
  },
  liveTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#F3F4F6',
    letterSpacing: 0.6,
  },
  liveTimer: {
    fontSize: 13,
    fontWeight: '900',
    color: COLORS.orange,
    marginLeft: 4,
  },
  liveSub: {
    fontSize: 11,
    color: '#D1D5DB',
    marginTop: 3,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
  },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pillRow: {
    maxHeight: 38,
    marginBottom: 4,
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pillActive: {
    backgroundColor: COLORS.burgundy,
    borderColor: COLORS.burgundy,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.muted,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  modalScreen: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingTop: 44,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.charcoal,
  },
  sectionLbl: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    color: COLORS.burgundy,
    letterSpacing: 0.5,
  },
  packRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  packInput: {
    width: 74,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 8,
    textAlign: 'center',
    fontWeight: '800',
    color: COLORS.charcoal,
    backgroundColor: COLORS.white,
  },
});
