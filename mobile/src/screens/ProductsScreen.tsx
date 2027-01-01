import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getApiBaseUrl, getAuthToken } from '../lib/api';
import { downloadAndOpenAuthFile } from '../lib/pdfTemplates';
import {
  Badge,
  Btn,
  Card,
  EmptyState,
  Field,
  SelectPickerField,
} from '../components/Ui';
import { COLORS, extractApiError, formatCurrency, resolveMediaUrl } from '../theme';

export function ProductsScreen() {
  const queryClient = useQueryClient();
  const apiBase = getApiBaseUrl();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived'>('all');

  // Product Form Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [name, setName] = useState('');
  const [productCode, setProductCode] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState('published');
  const [productFormType, setProductFormType] = useState('Powder');
  const [shortDesc, setShortDesc] = useState('');
  const [primaryImage, setPrimaryImage] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState('');

  // Initial variant fields when creating a new product
  const [initVariantName, setInitVariantName] = useState('100g Pouch');
  const [initWeightGrams, setInitWeightGrams] = useState('100');
  const [initMrp, setInitMrp] = useState('149');
  const [initSelling, setInitSelling] = useState('119');
  const [initStock, setInitStock] = useState('0');

  // Variants Modal
  const [variantsProduct, setVariantsProduct] = useState<any | null>(null);
  const [newVarName, setNewVarName] = useState('');
  const [newVarWeight, setNewVarWeight] = useState('100');
  const [newVarMrp, setNewVarMrp] = useState('');
  const [newVarSelling, setNewVarSelling] = useState('');
  const [newVarStock, setNewVarStock] = useState('0');

  // Product View Detail Modal (Multi-Image & Documents)
  const [viewProduct, setViewProduct] = useState<any | null>(null);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewImgUploading, setViewImgUploading] = useState(false);
  const [docUploading, setDocUploading] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('coa');
  const [lightboxUri, setLightboxUri] = useState<string | null>(null);

  const openProductView = async (prod: any) => {
    setViewProduct(prod);
    setViewLoading(true);
    try {
      const res = await api.get(`/api/admin/products/${prod.id}`);
      if (res.data?.id) setViewProduct(res.data);
    } catch {
      // keep preview item
    } finally {
      setViewLoading(false);
    }
  };

  const handleUploadMultipleToView = async (source: 'camera' | 'gallery') => {
    if (!viewProduct) return;
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', `Please grant ${source} permission.`);
        return;
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsMultipleSelection: true,
              selectionLimit: 10,
              quality: 0.8,
            });

      if (result.canceled || !result.assets?.length) return;

      setViewImgUploading(true);
      const fd = new FormData();
      result.assets.forEach((asset, idx) => {
        fd.append('images[]', {
          uri: asset.uri,
          name: asset.fileName || `product-${Date.now()}-${idx}.jpg`,
          type: asset.mimeType || 'image/jpeg',
        } as any);
      });

      const token = getAuthToken();
      const resp = await fetch(`${getApiBaseUrl()}/api/admin/products/${viewProduct.id}/images`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: fd,
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(json?.message || 'Image upload failed.');
      if (json?.product) setViewProduct(json.product);
      queryClient.invalidateQueries({ queryKey: ['mobile-products'] });
      Alert.alert('Uploaded', json?.message || 'Images added to product.');
    } catch (err: any) {
      Alert.alert('Upload Failed', extractApiError(err, err?.message || 'Could not upload images.'));
    } finally {
      setViewImgUploading(false);
    }
  };

  const handleSetPrimaryOrRemoveImage = async (nextPrimary: string | null, nextGallery: string[]) => {
    if (!viewProduct) return;
    try {
      const res = await api.put(`/api/admin/products/${viewProduct.id}`, {
        primary_image: nextPrimary,
        gallery_images: nextGallery,
      });
      if (res.data?.id) setViewProduct(res.data);
      queryClient.invalidateQueries({ queryKey: ['mobile-products'] });
    } catch (err: any) {
      Alert.alert('Error', extractApiError(err, 'Could not update product photos.'));
    }
  };

  const handlePickAndUploadDocument = async () => {
    if (!viewProduct) return;
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.length) return;

      setDocUploading(true);
      const fd = new FormData();
      picked.assets.forEach((asset) => {
        fd.append('files[]', {
          uri: asset.uri,
          name: asset.name || `doc-${Date.now()}.pdf`,
          type: asset.mimeType || 'application/pdf',
        } as any);
      });
      if (docTitle.trim()) fd.append('title', docTitle.trim());
      fd.append('category', docCategory);

      const token = getAuthToken();
      const resp = await fetch(`${getApiBaseUrl()}/api/admin/products/${viewProduct.id}/documents`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: fd,
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(json?.message || 'Document upload failed.');

      setDocTitle('');
      if (json?.product) setViewProduct(json.product);
      Alert.alert('Saved', json?.message || 'Document attached to product.');
    } catch (err: any) {
      Alert.alert('Document Upload Failed', extractApiError(err, err?.message || 'Could not upload document.'));
    } finally {
      setDocUploading(false);
    }
  };

  const handleOpenProductDocument = async (doc: any) => {
    if (!viewProduct) return;
    try {
      const url = `${apiBase.replace(/\/+$/, '')}/api/admin/products/${viewProduct.id}/documents/${doc.id}`;
      await downloadAndOpenAuthFile(url, getAuthToken(), doc.file_name || `${doc.title}.pdf`, doc.mime_type || 'application/pdf', 'share');
    } catch (err: any) {
      Alert.alert('Open Failed', extractApiError(err, err?.message || 'Could not open document.'));
    }
  };

  const handleDeleteProductDocument = (doc: any) => {
    if (!viewProduct) return;
    Alert.alert('Delete Document', `Remove "${doc.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/api/admin/products/${viewProduct.id}/documents/${doc.id}`);
            const refreshed = await api.get(`/api/admin/products/${viewProduct.id}`);
            if (refreshed.data?.id) setViewProduct(refreshed.data);
          } catch (err: any) {
            Alert.alert('Error', extractApiError(err, 'Could not delete document.'));
          }
        },
      },
    ]);
  };

  const { data: productsData, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['mobile-products'],
    queryFn: async () => {
      const res = await api.get('/api/admin/products?per_page=100');
      return res.data;
    },
  });

  const { data: categoriesData, isLoading: loadingCats } = useQuery({
    queryKey: ['mobile-categories'],
    queryFn: async () => {
      const res = await api.get('/api/admin/categories');
      return res.data;
    },
  });

  const products: any[] = useMemo(
    () => productsData?.data || productsData?.products?.data || productsData?.products || [],
    [productsData]
  );

  const categories: any[] = useMemo(() => {
    if (Array.isArray(categoriesData)) return categoriesData;
    if (Array.isArray(categoriesData?.categories)) return categoriesData.categories;
    if (Array.isArray(categoriesData?.data)) return categoriesData.data;
    return [];
  }, [categoriesData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name?.toLowerCase().includes(q) ||
        p.product_code?.toLowerCase().includes(q) ||
        p.variants?.some((v: any) => v.sku?.toLowerCase().includes(q))
      );
    });
  }, [products, search, statusFilter]);

  const saveProductMutation = useMutation({
    mutationFn: async (payload: { id?: number; body: any }) => {
      if (payload.id) {
        const res = await api.put(`/api/admin/products/${payload.id}`, payload.body);
        return res.data;
      }
      const res = await api.post('/api/admin/products', payload.body);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mobile-products'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-inventory'] });
      setFormError('');
      setProductModalOpen(false);
      Alert.alert('Saved', editingProduct ? 'Product updated.' : 'Product created.');
    },
    onError: (err: any) => {
      const msg = extractApiError(err, 'Failed to save product.');
      setFormError(msg);
      Alert.alert('Error', msg);
    },
  });

  const addVariantMutation = useMutation({
    mutationFn: async ({ productId, body }: { productId: number; body: any }) => {
      const res = await api.post(`/api/admin/products/${productId}/variants`, body);
      return res.data;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['mobile-products'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-inventory'] });
      setNewVarName('');
      setNewVarMrp('');
      setNewVarSelling('');
      setNewVarStock('0');
      if (variantsProduct) {
        setVariantsProduct((prev: any) =>
          prev ? { ...prev, variants: [...(prev.variants || []), created] } : prev
        );
      }
    },
    onError: (err: any) => Alert.alert('Error', extractApiError(err, 'Failed to add variant.')),
  });

  const deleteVariantMutation = useMutation({
    mutationFn: async (variantId: number) => {
      await api.delete(`/api/admin/variants/${variantId}`);
      return variantId;
    },
    onSuccess: (deletedId) => {
      queryClient.invalidateQueries({ queryKey: ['mobile-products'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-inventory'] });
      setVariantsProduct((prev: any) =>
        prev ? { ...prev, variants: (prev.variants || []).filter((v: any) => v.id !== deletedId) } : prev
      );
    },
    onError: (err: any) => Alert.alert('Error', extractApiError(err, 'Could not delete variant.')),
  });

  const openCreateModal = () => {
    setFormError('');
    setEditingProduct(null);
    setName('');
    setProductCode('');
    setCategoryId(categories[0] ? String(categories[0].id) : '');
    setStatus('published');
    setProductFormType('Powder');
    setShortDesc('');
    setPrimaryImage('');
    setInitVariantName('100g Pouch');
    setInitWeightGrams('100');
    setInitMrp('149');
    setInitSelling('119');
    setInitStock('0');
    setProductModalOpen(true);
  };

  const openEditModal = (p: any) => {
    setFormError('');
    setEditingProduct(p);
    setName(p.name || '');
    setProductCode(p.product_code || '');
    setCategoryId(p.category_id ? String(p.category_id) : '');
    setStatus(p.status || 'published');
    setProductFormType(p.product_form || 'Powder');
    setShortDesc(p.short_description || '');
    setPrimaryImage(p.primary_image || '');
    setProductModalOpen(true);
  };

  const handlePickOrCaptureImage = async (source: 'camera' | 'gallery') => {
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm.granted) {
        Alert.alert('Permission Required', `Please grant ${source} permission to upload product images.`);
        return;
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              quality: 0.8,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              quality: 0.8,
            });

      if (result.canceled || !result.assets?.[0]?.uri) return;

      const asset = result.assets[0];
      setUploadingPhoto(true);
      setFormError('');
      const formData = new FormData();
      formData.append('image', {
        uri: asset.uri,
        name: asset.fileName || `product-${Date.now()}.jpg`,
        type: asset.mimeType || 'image/jpeg',
      } as any);

      const token = getAuthToken();
      const uploadResp = await fetch(`${getApiBaseUrl()}/api/admin/media/upload`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: formData,
      });

      const uploadJson = await uploadResp.json().catch(() => ({}));
      if (!uploadResp.ok) {
        throw new Error(uploadJson?.message || `Photo upload failed (${uploadResp.status})`);
      }

      if (uploadJson?.url) {
        setPrimaryImage(uploadJson.url);
      }
    } catch (err: any) {
      const msg = extractApiError(err, err?.message || 'Could not upload photo.');
      setFormError(msg);
      Alert.alert('Upload Failed', msg);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveProduct = () => {
    setFormError('');
    if (!name.trim()) {
      const msg = 'Product name is required.';
      setFormError(msg);
      Alert.alert('Required', msg);
      return;
    }

    const body: any = {
      name: name.trim(),
      product_code: productCode.trim() || undefined,
      category_id: categoryId ? Number(categoryId) : null,
      status,
      product_form: productFormType,
      short_description: shortDesc.trim() || null,
      primary_image: primaryImage.trim() || null,
    };

    if (!editingProduct) {
      const parsedWeight = parseInt(initWeightGrams.replace(/[^\d]/g, ''), 10);
      const parsedMrp = parseFloat(initMrp);
      const parsedSelling = parseFloat(initSelling);
      const parsedStock = parseInt(initStock.replace(/[^\d]/g, ''), 10);

      if (!parsedWeight || parsedWeight < 1) {
        const msg = 'Default Pouch Variant Weight (g) must be at least 1.';
        setFormError(msg);
        Alert.alert('Invalid Weight', msg);
        return;
      }
      if (Number.isNaN(parsedSelling) || parsedSelling < 0) {
        const msg = 'Please enter a valid Selling Price.';
        setFormError(msg);
        Alert.alert('Invalid Price', msg);
        return;
      }

      body.variants = [
        {
          name: initVariantName.trim() || `${parsedWeight}g Pouch`,
          weight_grams: parsedWeight,
          mrp: Number.isNaN(parsedMrp) || parsedMrp < 0 ? parsedSelling : parsedMrp,
          selling_price: parsedSelling,
          stock_quantity: Number.isNaN(parsedStock) || parsedStock < 0 ? 0 : parsedStock,
        },
      ];
    }

    saveProductMutation.mutate({ id: editingProduct?.id, body });
  };

  const previewImgUri = resolveMediaUrl(primaryImage, apiBase);

  return (
    <View style={{ flex: 1 }}>
      {/* Top Toolbar */}
      <View style={styles.toolbar}>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={16} color={COLORS.subtle} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search products or SKUs..."
            placeholderTextColor={COLORS.subtle}
            style={styles.searchInput}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={16} color={COLORS.subtle} />
            </Pressable>
          ) : null}
        </View>
        <Btn title="New" icon="add" onPress={openCreateModal} compact />
      </View>

      {/* Filter Pills */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillRow} contentContainerStyle={{ gap: 6, paddingHorizontal: 14 }}>
        {(['all', 'published', 'draft', 'archived'] as const).map((st) => {
          const active = statusFilter === st;
          return (
            <Pressable
              key={st}
              onPress={() => setStatusFilter(st)}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillText, active && { color: '#fff' }]}>
                {st.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Product List */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => { refetch(); }} tintColor={COLORS.burgundy} />
        }
        renderItem={({ item: p }) => {
          const img = resolveMediaUrl(p.primary_image, apiBase);
          const totalStock = (p.variants || []).reduce(
            (s: number, v: any) => s + (Number(v.stock_quantity) || 0),
            0
          );
          return (
            <Card onPress={() => openProductView(p)}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={styles.thumb}>
                  {img ? (
                    <Image source={{ uri: img }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                  ) : (
                    <Ionicons name="leaf-outline" size={24} color={COLORS.burgundy} />
                  )}
                </View>

                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.prodTitle} numberOfLines={1}>
                      {p.name}
                    </Text>
                    <Badge
                      label={String(p.status || 'published').toUpperCase()}
                      tone={p.status === 'published' ? 'emerald' : p.status === 'draft' ? 'amber' : 'neutral'}
                    />
                  </View>

                  <Text style={styles.prodSub}>
                    {p.product_code || 'NO CODE'} • {p.category?.name || 'Uncategorized'}
                  </Text>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
                    <Text style={styles.priceTag}>{formatCurrency(p.base_price)}</Text>
                    <Text style={styles.metaText}>
                      {(p.variants || []).length} variants • {totalStock} pouches
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.cardActions}>
                <Btn
                  title="View & Docs"
                  icon="eye-outline"
                  variant="secondary"
                  compact
                  onPress={() => openProductView(p)}
                  style={{ flex: 1 }}
                />
                <Btn
                  title="Edit"
                  icon="create-outline"
                  variant="outline"
                  compact
                  onPress={() => openEditModal(p)}
                  style={{ flex: 1 }}
                />
                <Btn
                  title={`SKU (${(p.variants || []).length})`}
                  icon="pricetags-outline"
                  variant="primary"
                  compact
                  onPress={() => setVariantsProduct(p)}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          );
        }}
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator size="large" color={COLORS.burgundy} style={{ marginTop: 40 }} />
          ) : (
            <EmptyState icon="cube-outline" title="No products found" subtitle="Tap + New to add a dehydrated product." />
          )
        }
      />

      {/* Add / Edit Product Modal */}
      <Modal visible={productModalOpen} animationType="slide" onRequestClose={() => setProductModalOpen(false)}>
        <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingProduct ? `Edit: ${editingProduct.name}` : 'Create New Product'}
              </Text>
              <Pressable onPress={() => setProductModalOpen(false)} style={{ padding: 4 }}>
                <Ionicons name="close" size={24} color={COLORS.charcoal} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
              {formError ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={16} color={COLORS.rose} />
                  <Text style={styles.errorBannerText}>{formError}</Text>
                </View>
              ) : null}
            {/* Photo Capture / Gallery Upload */}
            <Text style={styles.sectionLabel}>Product Photo</Text>
            <View style={styles.photoBox}>
              <View style={styles.photoPreview}>
                {uploadingPhoto ? (
                  <ActivityIndicator color={COLORS.burgundy} />
                ) : previewImgUri ? (
                  <Image source={{ uri: previewImgUri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                ) : (
                  <Ionicons name="image-outline" size={28} color={COLORS.subtle} />
                )}
              </View>
              <View style={{ flex: 1, gap: 8 }}>
                <Btn
                  title="Take Camera Photo"
                  icon="camera-outline"
                  compact
                  onPress={() => handlePickOrCaptureImage('camera')}
                  disabled={uploadingPhoto}
                />
                <Btn
                  title="Pick from Gallery"
                  icon="images-outline"
                  variant="outline"
                  compact
                  onPress={() => handlePickOrCaptureImage('gallery')}
                  disabled={uploadingPhoto}
                />
              </View>
            </View>

            <Field label="Product Name" required value={name} onChangeText={setName} placeholder="e.g. Beetroot Powder" />
            <Field label="Product Code" value={productCode} onChangeText={setProductCode} placeholder="Auto-generated if empty" />

            <SelectPickerField
              label="Category"
              value={categoryId}
              loading={loadingCats}
              options={categories.map((c: any) => ({ value: String(c.id), label: c.name }))}
              onSelect={setCategoryId}
            />

            <SelectPickerField
              label="Status"
              value={status}
              options={[
                { value: 'published', label: 'Published (Live on Store)' },
                { value: 'draft', label: 'Draft (Hidden)' },
                { value: 'archived', label: 'Archived' },
              ]}
              onSelect={setStatus}
            />

            <SelectPickerField
              label="Product Form"
              value={productFormType}
              options={['Powder', 'Flakes', 'Slices', 'Granules', 'Whole Leaves', 'Cubes'].map((f) => ({
                value: f,
                label: f,
              }))}
              onSelect={setProductFormType}
            />

            <Field
              label="Short Description"
              value={shortDesc}
              onChangeText={setShortDesc}
              multiline
              placeholder="100% pure dehydrated..."
            />

            {!editingProduct && (
              <View style={styles.initVarBox}>
                <Text style={styles.sectionLabel}>Default Pouch Variant</Text>
                <Field label="Variant Label" value={initVariantName} onChangeText={setInitVariantName} />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Field label="Weight (g)" value={initWeightGrams} onChangeText={setInitWeightGrams} keyboardType="numeric" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="Initial Stock" value={initStock} onChangeText={setInitStock} keyboardType="numeric" />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Field label="MRP (₹)" value={initMrp} onChangeText={setInitMrp} keyboardType="numeric" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="Selling Price (₹)" value={initSelling} onChangeText={setInitSelling} keyboardType="numeric" />
                  </View>
                </View>
              </View>
            )}

            <Btn
              title={editingProduct ? 'Save Changes' : 'Create Product'}
              icon="checkmark-circle-outline"
              onPress={handleSaveProduct}
              loading={saveProductMutation.isPending}
              style={{ marginTop: 8 }}
            />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* Variants Sheet Modal */}
      <Modal visible={Boolean(variantsProduct)} animationType="slide" onRequestClose={() => setVariantsProduct(null)}>
        <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle} numberOfLines={1}>
              Variants — {variantsProduct?.name}
            </Text>
            <Pressable onPress={() => setVariantsProduct(null)}>
              <Ionicons name="close" size={24} color={COLORS.charcoal} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            {(variantsProduct?.variants || []).map((v: any) => (
              <Card key={v.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', fontSize: 14, color: COLORS.charcoal }}>
                      {v.name} ({v.weight_grams}g)
                    </Text>
                    <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 2 }}>{v.sku}</Text>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.burgundy, marginTop: 4 }}>
                      Sell: {formatCurrency(v.selling_price)} • MRP: {formatCurrency(v.mrp)} • Stock: {v.stock_quantity}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() =>
                      Alert.alert('Delete Variant', `Remove ${v.name} (${v.sku})?`, [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Delete', style: 'destructive', onPress: () => deleteVariantMutation.mutate(v.id) },
                      ])
                    }
                    style={{ padding: 8 }}
                  >
                    <Ionicons name="trash-outline" size={18} color={COLORS.rose} />
                  </Pressable>
                </View>
              </Card>
            ))}

            <View style={[styles.initVarBox, { marginTop: 10 }]}>
              <Text style={styles.sectionLabel}>Add New Pouch Variant</Text>
              <Field label="Variant Name" required value={newVarName} onChangeText={setNewVarName} placeholder="e.g. 200g Eco Pouch" />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Weight (g)" required value={newVarWeight} onChangeText={setNewVarWeight} keyboardType="numeric" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Opening Stock" value={newVarStock} onChangeText={setNewVarStock} keyboardType="numeric" />
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Field label="MRP (₹)" required value={newVarMrp} onChangeText={setNewVarMrp} keyboardType="numeric" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Selling Price (₹)" required value={newVarSelling} onChangeText={setNewVarSelling} keyboardType="numeric" />
                </View>
              </View>
              <Btn
                title="Add Variant"
                icon="add-circle-outline"
                loading={addVariantMutation.isPending}
                onPress={() => {
                  if (!variantsProduct || !newVarName.trim() || !newVarWeight || !newVarSelling) {
                    Alert.alert('Missing Fields', 'Enter Variant Name, Weight (g), and Selling Price.');
                    return;
                  }
                  addVariantMutation.mutate({
                    productId: variantsProduct.id,
                    body: {
                      name: newVarName.trim(),
                      weight_grams: Number(newVarWeight),
                      mrp: Number(newVarMrp || newVarSelling),
                      selling_price: Number(newVarSelling),
                      stock_quantity: Number(newVarStock || 0),
                    },
                  });
                }}
              />
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Product Detail View Modal (Overview + Multi-Photo + Admin Documents) */}
      <Modal visible={Boolean(viewProduct)} animationType="slide" onRequestClose={() => setViewProduct(null)}>
        <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                {viewProduct?.name}
              </Text>
              <Text style={{ fontSize: 11, color: COLORS.muted }}>
                {viewProduct?.product_code || 'NO CODE'} • {viewProduct?.category?.name || 'Uncategorized'}
              </Text>
            </View>
            <Pressable onPress={() => setViewProduct(null)} style={{ padding: 4 }}>
              <Ionicons name="close" size={24} color={COLORS.charcoal} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
            {viewLoading ? (
              <ActivityIndicator color={COLORS.burgundy} style={{ marginVertical: 12 }} />
            ) : null}

            {/* Overview Card */}
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Badge
                  label={String(viewProduct?.status || 'published').toUpperCase()}
                  tone={viewProduct?.status === 'published' ? 'emerald' : 'amber'}
                />
                <Text style={styles.priceTag}>{formatCurrency(viewProduct?.base_price)}</Text>
              </View>
              <Text style={{ fontSize: 12, color: COLORS.muted }}>
                Form: {viewProduct?.product_form || 'Powder'} • Processing: {viewProduct?.processing_method || 'Solar / Vacuum'}
              </Text>
              {viewProduct?.short_description || viewProduct?.description ? (
                <Text style={{ fontSize: 12, color: COLORS.charcoal, marginTop: 8, lineHeight: 18 }}>
                  {viewProduct?.description || viewProduct?.short_description}
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <Btn
                  title="Edit Details"
                  icon="create-outline"
                  variant="outline"
                  compact
                  onPress={() => {
                    const p = viewProduct;
                    setViewProduct(null);
                    if (p) openEditModal(p);
                  }}
                  style={{ flex: 1 }}
                />
                <Btn
                  title={`Variants (${(viewProduct?.variants || []).length})`}
                  icon="pricetags-outline"
                  variant="secondary"
                  compact
                  onPress={() => {
                    const p = viewProduct;
                    setViewProduct(null);
                    if (p) setVariantsProduct(p);
                  }}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>

            {/* Multiple Product Images */}
            <Card>
              <Text style={styles.sectionLabel}>Product Photos (Multiple Upload)</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                <Btn
                  title="Take Photo"
                  icon="camera-outline"
                  compact
                  loading={viewImgUploading}
                  onPress={() => handleUploadMultipleToView('camera')}
                  style={{ flex: 1 }}
                />
                <Btn
                  title="Add Multi-Photos"
                  icon="images-outline"
                  variant="secondary"
                  compact
                  loading={viewImgUploading}
                  onPress={() => handleUploadMultipleToView('gallery')}
                  style={{ flex: 1 }}
                />
              </View>

              {(() => {
                const allImgs: string[] = [];
                if (viewProduct?.primary_image) allImgs.push(viewProduct.primary_image);
                if (Array.isArray(viewProduct?.gallery_images)) {
                  viewProduct.gallery_images.forEach((u: string) => {
                    if (u && !allImgs.includes(u)) allImgs.push(u);
                  });
                }
                if (allImgs.length === 0) {
                  return <Text style={{ fontSize: 12, color: COLORS.subtle }}>No photos uploaded yet.</Text>;
                }
                return (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                    {allImgs.map((rawUrl, i) => {
                      const uri = resolveMediaUrl(rawUrl, apiBase);
                      const isPrimary = rawUrl === viewProduct?.primary_image;
                      return (
                        <View key={rawUrl + i} style={{ width: 110, alignItems: 'center' }}>
                          <Pressable
                            onPress={() => uri && setLightboxUri(uri)}
                            style={[styles.photoPreview, { width: 110, height: 110, marginBottom: 6 }]}
                          >
                            {uri ? (
                              <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                            ) : (
                              <Ionicons name="image-outline" size={24} color={COLORS.subtle} />
                            )}
                          </Pressable>
                          <View style={{ flexDirection: 'row', gap: 6 }}>
                            {!isPrimary ? (
                              <Pressable
                                onPress={() => {
                                  const nextGal = allImgs.filter((u) => u !== rawUrl);
                                  handleSetPrimaryOrRemoveImage(rawUrl, nextGal);
                                }}
                                style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: COLORS.cream }}
                              >
                                <Text style={{ fontSize: 10, fontWeight: '700', color: COLORS.burgundy }}>Primary</Text>
                              </Pressable>
                            ) : (
                              <Badge label="PRIMARY" tone="orange" />
                            )}
                            <Pressable
                              onPress={() => {
                                const remaining = allImgs.filter((u) => u !== rawUrl);
                                const nextPrimary = isPrimary ? (remaining[0] || null) : (viewProduct?.primary_image || null);
                                const nextGal = remaining.filter((u) => u !== nextPrimary);
                                handleSetPrimaryOrRemoveImage(nextPrimary, nextGal);
                              }}
                              style={{ padding: 4 }}
                            >
                              <Ionicons name="trash-outline" size={14} color={COLORS.rose} />
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </ScrollView>
                );
              })()}
            </Card>

            {/* Admin Product Documents */}
            <Card>
              <Text style={styles.sectionLabel}>Admin Documents (COA, FSSAI, Artwork)</Text>
              <Field
                label="Document Title (Optional)"
                value={docTitle}
                onChangeText={setDocTitle}
                placeholder="e.g., Batch COA or Flipkart Sheet"
              />
              <SelectPickerField
                label="Document Category"
                value={docCategory}
                options={[
                  { value: 'coa', label: 'Lab COA / Quality' },
                  { value: 'fssai', label: 'FSSAI / Nutrition' },
                  { value: 'packaging', label: 'Packaging / Artwork' },
                  { value: 'flipkart', label: 'Flipkart Sheet' },
                  { value: 'spec', label: 'MSDS / Spec' },
                  { value: 'general', label: 'General' },
                ]}
                onSelect={setDocCategory}
              />
              <Btn
                title="Upload Document(s) from Phone"
                icon="document-attach-outline"
                variant="primary"
                loading={docUploading}
                onPress={handlePickAndUploadDocument}
                style={{ marginBottom: 12 }}
              />

              {(viewProduct?.documents || []).length === 0 ? (
                <Text style={{ fontSize: 12, color: COLORS.subtle }}>No documents attached to this product yet.</Text>
              ) : (
                (viewProduct?.documents || []).map((doc: any) => (
                  <View
                    key={doc.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 8,
                      borderTopWidth: 1,
                      borderTopColor: '#F3F4F6',
                      gap: 8,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.charcoal }} numberOfLines={1}>
                        {doc.title}
                      </Text>
                      <Text style={{ fontSize: 11, color: COLORS.muted }}>
                        {String(doc.category || 'general').toUpperCase()} • {doc.file_name}
                      </Text>
                    </View>
                    <Btn
                      title="Open"
                      icon="share-outline"
                      variant="outline"
                      compact
                      onPress={() => handleOpenProductDocument(doc)}
                    />
                    <Pressable onPress={() => handleDeleteProductDocument(doc)} style={{ padding: 6 }}>
                      <Ionicons name="trash-outline" size={16} color={COLORS.rose} />
                    </Pressable>
                  </View>
                ))
              )}
            </Card>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Full-Screen Product Photo Preview */}
      <Modal visible={Boolean(lightboxUri)} transparent animationType="fade" onRequestClose={() => setLightboxUri(null)}>
        <Pressable
          onPress={() => setLightboxUri(null)}
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.92)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 16,
          }}
        >
          <Pressable
            onPress={() => setLightboxUri(null)}
            style={{ position: 'absolute', top: 44, right: 18, padding: 8, zIndex: 10 }}
          >
            <Ionicons name="close-circle" size={32} color="#fff" />
          </Pressable>
          {lightboxUri ? (
            <Image source={{ uri: lightboxUri }} style={{ width: '100%', height: '78%' }} resizeMode="contain" />
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 12,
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
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prodTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.charcoal,
  },
  prodSub: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 2,
  },
  priceTag: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.burgundy,
  },
  metaText: {
    fontSize: 11,
    color: COLORS.muted,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  modalScreen: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.rose,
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
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.charcoal,
    paddingRight: 10,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    color: COLORS.burgundy,
    marginBottom: 10,
    letterSpacing: 0.5,
  },
  photoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: 16,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  photoPreview: {
    width: 82,
    height: 82,
    borderRadius: 14,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initVarBox: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    marginBottom: 14,
  },
});
