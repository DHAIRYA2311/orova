import React, { useMemo, useState } from 'react';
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
import { api } from '../lib/api';
import {
  Badge,
  Btn,
  Card,
  EmptyState,
  Field,
  MetricBox,
  SelectPickerField,
} from '../components/Ui';
import { COLORS, extractApiError, formatCurrency, formatDateOnly } from '../theme';

export function RawMaterialsScreen() {
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<'stock' | 'purchases' | 'suppliers'>('stock');
  const [search, setSearch] = useState('');

  // Record Purchase Modal
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [pRawId, setPRawId] = useState('');
  const [pSupId, setPSupId] = useState('');
  const [pDate, setPDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [pQtyKg, setPQtyKg] = useState('');
  const [pRateKg, setPRateKg] = useState('');
  const [pChallan, setPChallan] = useState('');
  const [pNotes, setPNotes] = useState('');

  // Add Raw Material Modal
  const [newMatOpen, setNewMatOpen] = useState(false);
  const [mName, setMName] = useState('');
  const [mCat, setMCat] = useState('Vegetable');
  const [mReorder, setMReorder] = useState('50');
  const [mInitKg, setMInitKg] = useState('0');
  const [mInitRate, setMInitRate] = useState('0');

  // Add Supplier Modal
  const [newSupOpen, setNewSupOpen] = useState(false);
  const [sName, setSName] = useState('');
  const [sPerson, setSPerson] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sLocation, setSLocation] = useState('');

  const { data: rawData, isLoading: loadingRaw, refetch: refetchRaw, isRefetching: refetchingRaw } = useQuery({
    queryKey: ['mobile-raw-materials'],
    queryFn: async () => {
      const res = await api.get('/api/admin/raw-materials');
      return res.data;
    },
  });

  const { data: purchasesData, isLoading: loadingPurchases, refetch: refetchPurchases } = useQuery({
    queryKey: ['mobile-purchases'],
    queryFn: async () => {
      const res = await api.get('/api/admin/purchases?per_page=30');
      return res.data;
    },
  });

  const { data: suppliersData, refetch: refetchSuppliers } = useQuery({
    queryKey: ['mobile-suppliers'],
    queryFn: async () => {
      const res = await api.get('/api/admin/suppliers');
      return res.data;
    },
  });

  const rawMaterials: any[] = rawData?.raw_materials || [];
  const totalValuation = rawData?.total_stock_value || 0;
  const purchases: any[] = purchasesData?.purchases?.data || [];
  const suppliers: any[] = suppliersData?.suppliers || [];

  const filteredMaterials = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rawMaterials;
    return rawMaterials.filter(
      (m) => m.name?.toLowerCase().includes(q) || m.category?.toLowerCase().includes(q)
    );
  }, [rawMaterials, search]);

  const lowStockCount = rawMaterials.filter((m) => m.is_low_stock).length;

  const purchaseMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await api.post('/api/admin/purchases', payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mobile-raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-purchases'] });
      setPurchaseOpen(false);
      Alert.alert('Recorded', 'Mandi purchase recorded and weighted avg cost updated.');
    },
    onError: (err: any) => Alert.alert('Error', extractApiError(err, 'Failed to record purchase.')),
  });

  const createMatMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await api.post('/api/admin/raw-materials', payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mobile-raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-purchases'] });
      setNewMatOpen(false);
      Alert.alert('Saved', 'Raw material created.');
    },
    onError: (err: any) => Alert.alert('Error', extractApiError(err, 'Could not create raw material.')),
  });

  const createSupMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await api.post('/api/admin/suppliers', payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mobile-suppliers'] });
      setNewSupOpen(false);
      Alert.alert('Saved', 'Supplier added.');
    },
    onError: (err: any) => Alert.alert('Error', extractApiError(err, 'Could not add supplier.')),
  });

  return (
    <View style={{ flex: 1 }}>
      {/* Metrics */}
      <View style={styles.metricsRow}>
        <MetricBox label="Commodities" value={rawMaterials.length} sublabel={`${lowStockCount} low stock`} />
        <MetricBox label="Total Stock" value={`${rawMaterials.reduce((s, m) => s + (m.current_stock_kg || 0), 0).toFixed(0)} kg`} />
        <MetricBox label="Valuation" value={formatCurrency(totalValuation)} accent={COLORS.burgundy} />
      </View>

      {/* Action Buttons */}
      <View style={styles.actionBar}>
        <Btn
          title="Record Purchase"
          icon="cart-outline"
          variant="primary"
          compact
          onPress={() => {
            setPRawId(rawMaterials[0] ? String(rawMaterials[0].id) : '');
            setPSupId(suppliers[0] ? String(suppliers[0].id) : '');
            setPQtyKg('');
            setPRateKg('');
            setPChallan('');
            setPNotes('');
            setPurchaseOpen(true);
          }}
          style={{ flex: 1 }}
        />
        <Btn
          title="+ Material"
          variant="outline"
          compact
          onPress={() => {
            setMName('');
            setMCat('Vegetable');
            setMReorder('50');
            setMInitKg('0');
            setMInitRate('0');
            setNewMatOpen(true);
          }}
        />
        <Btn
          title="+ Supplier"
          variant="outline"
          compact
          onPress={() => {
            setSName('');
            setSPerson('');
            setSPhone('');
            setSLocation('');
            setNewSupOpen(true);
          }}
        />
      </View>

      {/* Sub-Tabs */}
      <View style={styles.subTabRow}>
        {[
          { id: 'stock', label: `Stock (${rawMaterials.length})` },
          { id: 'purchases', label: `Purchases (${purchases.length})` },
          { id: 'suppliers', label: `Suppliers (${suppliers.length})` },
        ].map((t) => {
          const active = subTab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setSubTab(t.id as any)}
              style={[styles.subTabBtn, active && styles.subTabBtnActive]}
            >
              <Text style={[styles.subTabText, active && { color: COLORS.white }]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {subTab === 'stock' && (
        <>
          <View style={styles.searchWrap}>
            <Ionicons name="search" size={16} color={COLORS.subtle} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search raw material..."
              placeholderTextColor={COLORS.subtle}
              style={{ flex: 1, fontSize: 13, color: COLORS.charcoal, padding: 0 }}
            />
          </View>
          <FlatList
            data={filteredMaterials}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
            refreshControl={
              <RefreshControl refreshing={refetchingRaw} onRefresh={() => { refetchRaw(); }} tintColor={COLORS.burgundy} />
            }
            renderItem={({ item: m }) => (
              <Card>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: COLORS.charcoal, flex: 1 }}>
                    {m.name}
                  </Text>
                  <Badge
                    label={m.is_low_stock ? 'LOW STOCK' : String(m.category || 'RAW').toUpperCase()}
                    tone={m.is_low_stock ? 'rose' : 'burgundy'}
                  />
                </View>

                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
                  <View>
                    <Text style={{ fontSize: 10, color: COLORS.muted }}>AVAILABLE STOCK</Text>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: m.is_low_stock ? COLORS.rose : COLORS.emerald }}>
                      {Number(m.current_stock_kg).toFixed(2)} {m.unit || 'kg'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 10, color: COLORS.muted }}>AVG COST / KG</Text>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: COLORS.charcoal }}>
                      {formatCurrency(m.average_cost_per_kg)}
                    </Text>
                  </View>
                </View>

                <View style={styles.footerRow}>
                  <Text style={{ fontSize: 11, color: COLORS.muted }}>
                    Reorder at {m.reorder_threshold_kg} kg {m.latest_supplier ? `• ${m.latest_supplier}` : ''}
                  </Text>
                  <Pressable
                    onPress={() => {
                      setPRawId(String(m.id));
                      setPSupId(suppliers[0] ? String(suppliers[0].id) : '');
                      setPQtyKg('');
                      setPRateKg(String(m.average_cost_per_kg || ''));
                      setPurchaseOpen(true);
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '800', color: COLORS.burgundy }}>+ Buy Stock</Text>
                  </Pressable>
                </View>
              </Card>
            )}
            ListEmptyComponent={
              loadingRaw ? (
                <ActivityIndicator size="large" color={COLORS.burgundy} style={{ marginTop: 40 }} />
              ) : (
                <EmptyState icon="leaf-outline" title="No raw materials yet" />
              )
            }
          />
        </>
      )}

      {subTab === 'purchases' && (
        <FlatList
          data={purchases}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl refreshing={loadingPurchases} onRefresh={() => { refetchPurchases(); }} tintColor={COLORS.burgundy} />
          }
          renderItem={({ item: p }) => (
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontWeight: '800', fontSize: 14, color: COLORS.charcoal }}>
                  {p.raw_material?.name || 'Raw Material'}
                </Text>
                <Text style={{ fontWeight: '800', fontSize: 14, color: COLORS.burgundy }}>
                  {formatCurrency(p.total_cost)}
                </Text>
              </View>
              <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 3 }}>
                +{p.quantity_kg} kg @ {formatCurrency(p.rate_per_kg)}/kg • {p.supplier?.name || 'Direct Mandi'}
              </Text>
              <Text style={{ fontSize: 10, color: COLORS.subtle, marginTop: 4 }}>
                {formatDateOnly(p.purchase_date)} {p.invoice_challan_no ? `• Challan: ${p.invoice_challan_no}` : ''}
              </Text>
            </Card>
          )}
          ListEmptyComponent={<EmptyState icon="cart-outline" title="No purchases recorded" />}
        />
      )}

      {subTab === 'suppliers' && (
        <FlatList
          data={suppliers}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl refreshing={false} onRefresh={() => { refetchSuppliers(); }} tintColor={COLORS.burgundy} />
          }
          renderItem={({ item: s }) => (
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontWeight: '800', fontSize: 14, color: COLORS.charcoal }}>{s.name}</Text>
                <Badge label={`${s.purchases_count || 0} lots`} tone="cream" />
              </View>
              <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 3 }}>
                {[s.contact_person, s.phone, s.location].filter(Boolean).join(' • ') || 'No contact details'}
              </Text>
            </Card>
          )}
          ListEmptyComponent={<EmptyState icon="people-outline" title="No suppliers added yet" />}
        />
      )}

      {/* Record Purchase Modal */}
      <Modal visible={purchaseOpen} animationType="slide" onRequestClose={() => setPurchaseOpen(false)}>
        <View style={styles.modalScreen}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Record Mandi / Farm Purchase</Text>
            <Pressable onPress={() => setPurchaseOpen(false)}>
              <Ionicons name="close" size={24} color={COLORS.charcoal} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            <SelectPickerField
              label="Raw Material"
              required
              value={pRawId}
              options={rawMaterials.map((m) => ({
                value: String(m.id),
                label: m.name,
                subtitle: `Current: ${m.current_stock_kg} kg @ ${formatCurrency(m.average_cost_per_kg)}/kg`,
              }))}
              onSelect={setPRawId}
            />
            <SelectPickerField
              label="Supplier / Mandi"
              value={pSupId}
              options={suppliers.map((s) => ({
                value: String(s.id),
                label: s.name,
                subtitle: s.location,
              }))}
              onSelect={setPSupId}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="Quantity (kg)" required value={pQtyKg} onChangeText={setPQtyKg} keyboardType="numeric" placeholder="e.g. 500" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Rate per kg (₹)" required value={pRateKg} onChangeText={setPRateKg} keyboardType="numeric" placeholder="e.g. 25" />
              </View>
            </View>
            <Field label="Purchase Date" required value={pDate} onChangeText={setPDate} placeholder="YYYY-MM-DD" />
            <Field label="Challan / Bill No" value={pChallan} onChangeText={setPChallan} />
            <Field label="Notes" value={pNotes} onChangeText={setPNotes} multiline />
            <Btn
              title="Record Purchase & Update Stock"
              icon="checkmark-circle-outline"
              loading={purchaseMutation.isPending}
              onPress={() => {
                if (!pRawId || !(Number(pQtyKg) > 0)) {
                  Alert.alert('Required', 'Choose raw material and enter valid kg.');
                  return;
                }
                purchaseMutation.mutate({
                  raw_material_id: Number(pRawId),
                  supplier_id: pSupId ? Number(pSupId) : null,
                  purchase_date: pDate,
                  quantity_kg: Number(pQtyKg),
                  rate_per_kg: Number(pRateKg || 0),
                  invoice_challan_no: pChallan.trim() || undefined,
                  notes: pNotes.trim() || undefined,
                });
              }}
            />
          </ScrollView>
        </View>
      </Modal>

      {/* Add Raw Material Modal */}
      <Modal visible={newMatOpen} animationType="slide" onRequestClose={() => setNewMatOpen(false)}>
        <View style={styles.modalScreen}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Add Raw Material Commodity</Text>
            <Pressable onPress={() => setNewMatOpen(false)}>
              <Ionicons name="close" size={24} color={COLORS.charcoal} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
            <Field label="Material Name" required value={mName} onChangeText={setMName} placeholder="e.g. Fresh Beetroot" />
            <SelectPickerField
              label="Category"
              value={mCat}
              options={['Vegetable', 'Fruit', 'Herb', 'Spice'].map((c) => ({ value: c, label: c }))}
              onSelect={setMCat}
            />
            <Field label="Reorder Alert Threshold (kg)" value={mReorder} onChangeText={setMReorder} keyboardType="numeric" />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="Opening Stock (kg)" value={mInitKg} onChangeText={setMInitKg} keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Cost / kg (₹)" value={mInitRate} onChangeText={setMInitRate} keyboardType="numeric" />
              </View>
            </View>
            <Btn
              title="Save Raw Material"
              icon="checkmark"
              loading={createMatMutation.isPending}
              onPress={() => {
                if (!mName.trim()) {
                  Alert.alert('Required', 'Material name is required.');
                  return;
                }
                createMatMutation.mutate({
                  name: mName.trim(),
                  category: mCat,
                  reorder_threshold_kg: Number(mReorder || 50),
                  initial_stock_kg: Number(mInitKg || 0),
                  average_cost_per_kg: Number(mInitRate || 0),
                });
              }}
            />
          </ScrollView>
        </View>
      </Modal>

      {/* Add Supplier Modal */}
      <Modal visible={newSupOpen} animationType="slide" onRequestClose={() => setNewSupOpen(false)}>
        <View style={styles.modalScreen}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Add Farm / Mandi Supplier</Text>
            <Pressable onPress={() => setNewSupOpen(false)}>
              <Ionicons name="close" size={24} color={COLORS.charcoal} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
            <Field label="Supplier / Mandi Name" required value={sName} onChangeText={setSName} />
            <Field label="Contact Person" value={sPerson} onChangeText={setSPerson} />
            <Field label="Phone" value={sPhone} onChangeText={setSPhone} keyboardType="phone-pad" />
            <Field label="Location / City" value={sLocation} onChangeText={setSLocation} />
            <Btn
              title="Save Supplier"
              icon="checkmark"
              loading={createSupMutation.isPending}
              onPress={() => {
                if (!sName.trim()) {
                  Alert.alert('Required', 'Supplier name is required.');
                  return;
                }
                createSupMutation.mutate({
                  name: sName.trim(),
                  contact_person: sPerson.trim() || undefined,
                  phone: sPhone.trim() || undefined,
                  location: sLocation.trim() || undefined,
                });
              }}
            />
          </ScrollView>
        </View>
      </Modal>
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
  actionBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  subTabRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 6,
  },
  subTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  subTabBtnActive: {
    backgroundColor: COLORS.charcoal,
    borderColor: COLORS.charcoal,
  },
  subTabText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.muted,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    marginHorizontal: 14,
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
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
});
