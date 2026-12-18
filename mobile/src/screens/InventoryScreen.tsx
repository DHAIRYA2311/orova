import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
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
  MetricBox,
} from '../components/Ui';
import { COLORS, extractApiError, formatCurrency, resolveMediaUrl } from '../theme';

export function InventoryScreen() {
  const queryClient = useQueryClient();
  const apiBase = getApiBaseUrl();

  const [search, setSearch] = useState('');
  const [healthFilter, setHealthFilter] = useState<'all' | 'low_stock' | 'out_of_stock'>('all');
  const [scannerOpen, setScannerOpen] = useState(false);

  // Stock Adjust Modal
  const [adjustTarget, setAdjustTarget] = useState<{ productName: string; variant: any } | null>(null);
  const [stockQty, setStockQty] = useState('');
  const [lowThreshold, setLowThreshold] = useState('');

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['mobile-inventory'],
    queryFn: async () => {
      const res = await api.get('/api/admin/inventory');
      return res.data;
    },
  });

  const summary = data?.summary || {};
  const products: any[] = data?.products || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (healthFilter === 'low_stock' && !p.has_low_stock_variant && p.stock_health !== 'low_stock') return false;
      if (healthFilter === 'out_of_stock' && p.stock_health !== 'out_of_stock') return false;
      if (!q) return true;
      return (
        p.name?.toLowerCase().includes(q) ||
        p.product_code?.toLowerCase().includes(q) ||
        (p.variants || []).some((v: any) => v.sku?.toLowerCase().includes(q) || v.barcode?.toLowerCase().includes(q))
      );
    });
  }, [products, search, healthFilter]);

  const adjustMutation = useMutation({
    mutationFn: async ({ variantId, stock_quantity, low_stock_threshold }: any) => {
      const res = await api.patch(`/api/admin/variants/${variantId}/stock`, {
        stock_quantity,
        low_stock_threshold,
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mobile-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-products'] });
      setAdjustTarget(null);
      Alert.alert('Updated', 'Shelf stock updated successfully.');
    },
    onError: (err: any) => Alert.alert('Error', extractApiError(err, 'Could not update stock.')),
  });

  const openAdjustModal = (productName: string, variant: any) => {
    setAdjustTarget({ productName, variant });
    setStockQty(String(variant.stock_quantity ?? 0));
    setLowThreshold(String(variant.low_stock_threshold ?? 10));
  };

  const handleBarcodeScanned = (rawValue: string) => {
    setScannerOpen(false);
    const needle = rawValue.trim().toLowerCase();
    for (const p of products) {
      for (const v of p.variants || []) {
        if (
          v.sku?.toLowerCase() === needle ||
          (v.barcode && v.barcode.toLowerCase() === needle) ||
          needle.includes(v.sku?.toLowerCase() || '__none__')
        ) {
          openAdjustModal(p.name, v);
          return;
        }
      }
    }
    setSearch(rawValue.trim());
    Alert.alert('No Exact SKU Match', `Filtered inventory by "${rawValue.trim()}".`);
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Summary Strip */}
      <View style={styles.metricsRow}>
        <MetricBox label="Total Pouches" value={summary.total_pouches || 0} sublabel={`${summary.total_skus || 0} SKUs`} />
        <MetricBox label="Shelf Value" value={formatCurrency(summary.total_shelf_value)} accent={COLORS.burgundy} />
        <MetricBox
          label="Alerts"
          value={(summary.low_stock_skus || 0) + (summary.out_of_stock_skus || 0)}
          sublabel={`${summary.out_of_stock_skus || 0} out`}
          accent={COLORS.orange}
        />
      </View>

      {/* Search + Camera Scanner */}
      <View style={styles.toolbar}>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={16} color={COLORS.subtle} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search product or SKU..."
            placeholderTextColor={COLORS.subtle}
            style={styles.searchInput}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={16} color={COLORS.subtle} />
            </Pressable>
          ) : null}
        </View>
        <Btn title="Scan" icon="barcode-outline" variant="secondary" compact onPress={() => setScannerOpen(true)} />
      </View>

      {/* Health Filter Pills */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillRow} contentContainerStyle={{ gap: 6, paddingHorizontal: 14 }}>
        {[
          { id: 'all', label: 'All Products' },
          { id: 'low_stock', label: 'Low Stock' },
          { id: 'out_of_stock', label: 'Out of Stock' },
        ].map((tab) => {
          const active = healthFilter === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setHealthFilter(tab.id as any)}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillText, active && { color: '#fff' }]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Inventory Product Cards */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => { refetch(); }} tintColor={COLORS.burgundy} />
        }
        renderItem={({ item: p }) => {
          const img = resolveMediaUrl(p.primary_image, apiBase);
          const tone =
            p.stock_health === 'out_of_stock'
              ? 'rose'
              : p.stock_health === 'low_stock'
              ? 'amber'
              : 'emerald';

          return (
            <Card>
              <View style={{ flexDirection: 'row', gap: 12, marginBottom: 10 }}>
                <View style={styles.thumb}>
                  {img ? (
                    <Image source={{ uri: img }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                  ) : (
                    <Ionicons name="cube-outline" size={22} color={COLORS.burgundy} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.prodName} numberOfLines={1}>
                      {p.name}
                    </Text>
                    <Badge label={p.stock_health.replace(/_/g, ' ').toUpperCase()} tone={tone} />
                  </View>
                  <Text style={styles.subText}>
                    {p.total_pouches} pouches ({p.total_weight_kg} kg) • Value {formatCurrency(p.shelf_value)}
                  </Text>
                  {p.latest_batch ? (
                    <Text style={{ fontSize: 10, color: p.latest_batch.is_expired ? COLORS.rose : COLORS.muted, marginTop: 2 }}>
                      Batch: {p.latest_batch.batch_code} • Exp: {p.latest_batch.expiry_date || 'N/A'}
                    </Text>
                  ) : null}
                </View>
              </View>

              {/* Variants Stock Breakdown */}
              <View style={styles.variantTable}>
                {(p.variants || []).map((v: any) => {
                  const vTone =
                    v.stock_status === 'out_of_stock'
                      ? COLORS.rose
                      : v.stock_status === 'low_stock'
                      ? COLORS.amber
                      : COLORS.emerald;
                  return (
                    <Pressable
                      key={v.id}
                      onPress={() => openAdjustModal(p.name, v)}
                      style={styles.variantRow}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.charcoal }}>
                          {v.name} ({v.weight_grams}g)
                        </Text>
                        <Text style={{ fontSize: 10, color: COLORS.muted }}>{v.sku}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={{ fontSize: 14, fontWeight: '800', color: vTone }}>
                          {v.stock_quantity} pcs
                        </Text>
                        <Ionicons name="create-outline" size={16} color={COLORS.burgundy} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          );
        }}
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator size="large" color={COLORS.burgundy} style={{ marginTop: 40 }} />
          ) : (
            <EmptyState icon="albums-outline" title="No inventory items matched" />
          )
        }
      />

      {/* Quick Stock Adjust Modal */}
      <Modal
        visible={Boolean(adjustTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setAdjustTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: COLORS.charcoal }}>
                  Adjust Shelf Stock
                </Text>
                <Text style={{ fontSize: 12, color: COLORS.muted }}>
                  {adjustTarget?.productName} — {adjustTarget?.variant?.name} ({adjustTarget?.variant?.sku})
                </Text>
              </View>
              <Pressable onPress={() => setAdjustTarget(null)}>
                <Ionicons name="close" size={22} color={COLORS.charcoal} />
              </Pressable>
            </View>

            <View style={styles.quickButtons}>
              {[-10, -1, 1, 10, 50].map((delta) => (
                <Pressable
                  key={delta}
                  onPress={() => {
                    const next = Math.max(0, (parseInt(stockQty, 10) || 0) + delta);
                    setStockQty(String(next));
                  }}
                  style={styles.quickStep}
                >
                  <Text style={styles.quickStepText}>{delta > 0 ? `+${delta}` : delta}</Text>
                </Pressable>
              ))}
            </View>

            <Field
              label="New Stock Quantity (Pouches)"
              required
              value={stockQty}
              onChangeText={setStockQty}
              keyboardType="numeric"
            />
            <Field
              label="Low Stock Alert Threshold"
              value={lowThreshold}
              onChangeText={setLowThreshold}
              keyboardType="numeric"
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Btn title="Cancel" variant="outline" onPress={() => setAdjustTarget(null)} style={{ flex: 1 }} />
              <Btn
                title="Save Stock"
                icon="checkmark"
                loading={adjustMutation.isPending}
                onPress={() => {
                  if (!adjustTarget) return;
                  adjustMutation.mutate({
                    variantId: adjustTarget.variant.id,
                    stock_quantity: Math.max(0, parseInt(stockQty, 10) || 0),
                    low_stock_threshold: Math.max(0, parseInt(lowThreshold, 10) || 10),
                  });
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      <BarcodeScannerModal
        visible={scannerOpen}
        title="Scan Pouch SKU Barcode"
        onClose={() => setScannerOpen(false)}
        onScanned={handleBarcodeScanned}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 12,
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
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: COLORS.charcoal,
    padding: 0,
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
  thumb: {
    width: 54,
    height: 54,
    borderRadius: 12,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prodName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.charcoal,
  },
  subText: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 2,
  },
  variantTable: {
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 6,
  },
  variantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F9FAFB',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  modalBox: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 18,
  },
  quickButtons: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  quickStep: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    alignItems: 'center',
  },
  quickStepText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.burgundy,
  },
});
