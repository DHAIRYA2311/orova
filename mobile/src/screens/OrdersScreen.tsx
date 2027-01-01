import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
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
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as DocumentPicker from 'expo-document-picker';
import { WebView } from 'react-native-webview';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getApiBaseUrl, getAuthToken } from '../lib/api';
import {
  Badge,
  BarcodeScannerModal,
  Btn,
  Card,
  EmptyState,
  Field,
  MetricBox,
  ScreenModal,
  SelectPickerField,
} from '../components/Ui';
import {
  buildOrderInvoiceHtml,
  buildPackingSlipHtml,
  downloadAndOpenAuthFile,
  printOrSharePdf,
} from '../lib/pdfTemplates';
import { COLORS, extractApiError, formatCurrency, formatDateTime } from '../theme';

function getOrderStatusTone(status: string): 'emerald' | 'amber' | 'orange' | 'indigo' | 'rose' | 'neutral' {
  switch (status) {
    case 'delivered':
      return 'emerald';
    case 'pending_verification':
      return 'amber';
    case 'confirmed':
      return 'indigo';
    case 'packed':
    case 'shipped':
    case 'returned':
      return 'orange';
    case 'cancelled':
      return 'rose';
    default:
      return 'neutral';
  }
}

function getFlipkartEkartTrackUrl(order: any): string | null {
  if (order?.source !== 'flipkart' || order?.status !== 'shipped') return null;
  const awb = String(order?.tracking_number || '').trim();
  if (!awb) return null;
  return `https://ekartlogistics.com/ekartlogistics-web/shipmenttrack/${encodeURIComponent(awb)}`;
}

export function OrdersScreen() {
  const queryClient = useQueryClient();
  const apiBase = getApiBaseUrl();

  const [statusFilter, setStatusFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  // Continuous Rapid Dispatch Scanner Modal
  const [dispatchScannerOpen, setDispatchScannerOpen] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [scannerArmed, setScannerArmed] = useState(false);
  const scanLockRef = useRef(false);
  const [capturedScan, setCapturedScan] = useState<{ code: string; format: string } | null>(null);
  const [scanManualCode, setScanManualCode] = useState('');
  const [scanCourier, setScanCourier] = useState('Delhivery');
  const [scanBanner, setScanBanner] = useState<{ tone: 'emerald' | 'amber' | 'rose'; text: string } | null>(null);
  const [scanMatchCode, setScanMatchCode] = useState<string | null>(null);
  const [scanCandidates, setScanCandidates] = useState<any[]>([]);
  const [scanMatchSearch, setScanMatchSearch] = useState('');
  const [scanDispatchedCount, setScanDispatchedCount] = useState(0);

  // Order Detail Modal & Ekart Live Tracking WebView
  const [activeOrder, setActiveOrder] = useState<any | null>(null);
  const [listTrackOrder, setListTrackOrder] = useState<{ orderNumber: string; url: string } | null>(null);
  const [detailTrackUrl, setDetailTrackUrl] = useState<string | null>(null);
  const [webViewKey, setWebViewKey] = useState(1);
  const [webLoading, setWebLoading] = useState(true);
  const [inlineLabelCam, setInlineLabelCam] = useState(false);
  const [utrRef, setUtrRef] = useState('');
  const [courierPartner, setCourierPartner] = useState('Delhivery');
  const [trackingNo, setTrackingNo] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);

  // Return Inspection Sub-View State
  const [returnMode, setReturnMode] = useState(false);
  const [returnType, setReturnType] = useState<'customer_return' | 'courier_rto' | 'flipkart_return'>('customer_return');
  const [returnReason, setReturnReason] = useState('');
  const [refundStatus, setRefundStatus] = useState<'none' | 'pending' | 'refunded' | 'partial_refund'>('pending');
  const [refundAmount, setRefundAmount] = useState('0');
  const [returnShippingLoss, setReturnShippingLoss] = useState('0');
  const [returnNotes, setReturnNotes] = useState('');
  const [returnSplits, setReturnSplits] = useState<Record<number, { restock_qty: number; damaged_qty: number }>>({});

  // Create Manual / Flipkart Order Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [orderSource, setOrderSource] = useState<'b2b_manual' | 'flipkart'>('b2b_manual');
  const [extOrderId, setExtOrderId] = useState('');
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [shipAddr, setShipAddr] = useState('');
  const [shipCity, setShipCity] = useState('');
  const [shipState, setShipState] = useState('');
  const [shipPin, setShipPin] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemUnitPrice, setItemUnitPrice] = useState('');
  const [shippingFee, setShippingFee] = useState('0');
  const [autoConfirm, setAutoConfirm] = useState(true);

  const { data: ordersData, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['mobile-orders', statusFilter, sourceFilter, search],
    queryFn: async () => {
      const res = await api.get('/api/admin/orders', {
        params: {
          status: statusFilter,
          source: sourceFilter === 'all' ? '' : sourceFilter,
          search: search.trim(),
          per_page: 50,
        },
      });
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

  const { data: productsData } = useQuery({
    queryKey: ['mobile-products'],
    queryFn: async () => {
      const res = await api.get('/api/admin/products?per_page=100');
      return res.data;
    },
  });

  const orders: any[] = ordersData?.orders?.data || [];
  const metrics = ordersData?.metrics || {};
  const variantOptions = useMemo(() => {
    const prods = productsData?.data || productsData?.products?.data || productsData?.products || [];
    const list: Array<{ value: string; label: string; subtitle: string; price: number }> = [];
    prods.forEach((p: any) => {
      (p.variants || []).forEach((v: any) => {
        list.push({
          value: String(v.id),
          label: `${p.name} — ${v.name}`,
          subtitle: `${v.sku} • ${formatCurrency(v.selling_price)} • Stock: ${v.stock_quantity}`,
          price: Number(v.selling_price || 0),
        });
      });
    });
    return list;
  }, [productsData]);

  const verifyPaymentMutation = useMutation({
    mutationFn: async ({ id, paymentRef }: { id: number; paymentRef: string }) => {
      const res = await api.post(`/api/admin/orders/${id}/verify-call-payment`, {
        call_verified: true,
        payment_verified: true,
        payment_reference_id: paymentRef || undefined,
      });
      return res.data;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['mobile-orders'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-inventory'] });
      if (res?.order) setActiveOrder(res.order);
      Alert.alert('Confirmed', res?.message || 'Order verified & confirmed!');
    },
    onError: (err: any) => Alert.alert('Error', extractApiError(err, 'Verification failed.')),
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status, courier, tracking }: any) => {
      const res = await api.patch(`/api/admin/orders/${id}/status`, {
        status,
        courier_partner: courier || undefined,
        tracking_number: tracking || undefined,
      });
      return res.data;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['mobile-orders'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-inventory-movements'] });
      if (res?.order) setActiveOrder(res.order);
      Alert.alert('Updated', res?.message || 'Order status updated.');
    },
    onError: (err: any) => Alert.alert('Error', extractApiError(err, 'Could not update status.')),
  });

  const scanDispatchMutation = useMutation({
    mutationFn: async (payload: { code: string; order_id?: number; courier_partner?: string }) => {
      const res = await api.post('/api/admin/orders/scan-dispatch', payload);
      return res.data;
    },
    onSuccess: (res: any) => {
      if (res?.status === 'dispatched') {
        setScanDispatchedCount((c) => c + 1);
        setScanBanner({ tone: 'emerald', text: res.message || 'Dispatched!' });
        setScanMatchCode(null);
        setScanCandidates([]);
        setScanMatchSearch('');
        setScanManualCode('');
        setCapturedScan(null);
        setScannerArmed(false);
        scanLockRef.current = false;
        queryClient.invalidateQueries({ queryKey: ['mobile-orders'] });
      } else if (res?.status === 'already_processed') {
        setScanBanner({ tone: 'amber', text: res.message || 'Already dispatched.' });
        setScanManualCode('');
        setCapturedScan(null);
        setScannerArmed(false);
        scanLockRef.current = false;
      } else if (res?.status === 'needs_order_match') {
        setScanMatchCode(res.scanned_code);
        setScanCandidates(res.candidates || []);
        setScanMatchSearch('');
        setCapturedScan(null);
        setScannerArmed(false);
        scanLockRef.current = false;
        setScanBanner({ tone: 'amber', text: `New Tracking ${res.scanned_code} — pick order below.` });
      }
    },
    onError: (err: any) => {
      setScanBanner({ tone: 'rose', text: extractApiError(err, 'Scan dispatch failed.') });
      setCapturedScan(null);
      setScannerArmed(false);
      scanLockRef.current = false;
    },
  });

  const syncEkartMutation = useMutation({
    mutationFn: async (orderId?: number) => {
      const res = await api.post('/api/admin/orders/sync-ekart', orderId ? { order_id: orderId } : {});
      return res.data;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['mobile-orders'] });
      if (res?.order) setActiveOrder(res.order);
      Alert.alert('Ekart Sync', res?.message || 'Ekart shipment statuses synced.');
    },
    onError: (err: any) => Alert.alert('Sync Failed', extractApiError(err, 'Could not sync Ekart status.')),
  });

  const processReturnMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: any }) => {
      const res = await api.post(`/api/admin/orders/${id}/return`, payload);
      return res.data;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['mobile-orders'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-inventory-movements'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-products'] });
      if (res?.order) setActiveOrder(res.order);
      setReturnMode(false);
      Alert.alert('Return Processed', res?.message || 'Order returned & inventory updated.');
    },
    onError: (err: any) => Alert.alert('Return Failed', extractApiError(err, 'Could not process order return.')),
  });

  const openReturnEditor = (order: any) => {
    const init: Record<number, { restock_qty: number; damaged_qty: number }> = {};
    (order.items || []).forEach((it: any) => {
      init[it.id] = {
        restock_qty: Number(it.quantity || 0),
        damaged_qty: 0,
      };
    });
    setReturnSplits(init);
    setReturnType(order.source === 'flipkart' ? 'flipkart_return' : 'customer_return');
    setReturnReason('');
    setReturnNotes('');
    setRefundStatus(order.payment_status === 'verified' ? 'pending' : 'none');
    setRefundAmount(order.payment_status === 'verified' ? String(Number(order.total_amount || 0)) : '0');
    setReturnShippingLoss('0');
    setReturnMode(true);
  };

  const createOrderMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await api.post('/api/admin/orders', payload);
      return res.data;
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['mobile-orders'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-inventory'] });
      setCreateOpen(false);
      Alert.alert('Order Created', res?.message || 'Order added cleanly.');
    },
    onError: (err: any) => Alert.alert('Error', extractApiError(err, 'Failed to create order.')),
  });

  const openOrder = async (order: any) => {
    setReturnMode(false);
    setInlineLabelCam(false);
    setDetailTrackUrl(null);
    setActiveOrder(order);
    setUtrRef(order.payment_reference_id || '');
    setCourierPartner(order.courier_partner || 'Delhivery');
    setTrackingNo(order.tracking_number || '');
    try {
      const res = await api.get(`/api/admin/orders/${order.id}`);
      if (res.data?.order) setActiveOrder(res.data.order);
    } catch {}
  };

  const handlePrintPdf = async (kind: 'invoice' | 'slip', mode: 'print' | 'share') => {
    if (!activeOrder) return;
    setPdfBusy(true);
    try {
      if (activeOrder.has_flipkart_combined) {
        const type = kind === 'invoice' ? 'invoice' : 'label';
        const url = `${apiBase.replace(/\/+$/, '')}/api/admin/orders/${activeOrder.id}/flipkart-pdf?type=${type}`;
        await downloadAndOpenAuthFile(
          url,
          getAuthToken(),
          `flipkart-${type}-${activeOrder.order_number}.pdf`,
          'application/pdf',
          mode
        );
        return;
      }
      const html =
        kind === 'invoice'
          ? buildOrderInvoiceHtml(activeOrder, settingsData, apiBase)
          : buildPackingSlipHtml(activeOrder, settingsData);
      await printOrSharePdf(html, mode, `${activeOrder.order_number}-${kind}.pdf`);
    } catch (err: any) {
      Alert.alert('PDF Error', extractApiError(err, 'Failed to render PDF.'));
    } finally {
      setPdfBusy(false);
    }
  };

  const handleOpenFlipkartCombined = async (mode: 'print' | 'share') => {
    if (!activeOrder) return;
    setPdfBusy(true);
    try {
      const url = `${apiBase.replace(/\/+$/, '')}/api/admin/orders/${activeOrder.id}/flipkart-pdf?type=combined`;
      await downloadAndOpenAuthFile(
        url,
        getAuthToken(),
        `flipkart-combined-${activeOrder.order_number}.pdf`,
        'application/pdf',
        mode
      );
    } catch (err: any) {
      Alert.alert('PDF Error', extractApiError(err, 'Could not open Flipkart PDF.'));
    } finally {
      setPdfBusy(false);
    }
  };

  const handlePrintOrovaFallback = async (kind: 'invoice' | 'slip', mode: 'print' | 'share') => {
    if (!activeOrder) return;
    setPdfBusy(true);
    try {
      const html =
        kind === 'invoice'
          ? buildOrderInvoiceHtml(activeOrder, settingsData, apiBase)
          : buildPackingSlipHtml(activeOrder, settingsData);
      await printOrSharePdf(html, mode, `${activeOrder.order_number}-${kind}.pdf`);
    } catch (err: any) {
      Alert.alert('PDF Error', extractApiError(err, 'Failed to render PDF.'));
    } finally {
      setPdfBusy(false);
    }
  };

  // Flipkart 1-Page PDF Import Modal State
  const [fkPdfModalOpen, setFkPdfModalOpen] = useState(false);
  const [fkPdfFile, setFkPdfFile] = useState<{ uri: string; name: string; mimeType: string } | null>(null);
  const [fkPdfParsing, setFkPdfParsing] = useState(false);
  const [fkPdfSaving, setFkPdfSaving] = useState(false);
  const [fkExistingOrder, setFkExistingOrder] = useState<any | null>(null);
  const [fkExtOrderId, setFkExtOrderId] = useState('');
  const [fkTracking, setFkTracking] = useState('');
  const [fkCourier, setFkCourier] = useState('Ekart Logistics');
  const [fkInvoiceNo, setFkInvoiceNo] = useState('');
  const [fkOrderDate, setFkOrderDate] = useState('');
  const [fkPaymentMethod, setFkPaymentMethod] = useState<'marketplace_prepaid' | 'cod'>('marketplace_prepaid');
  const [fkOrderStatus, setFkOrderStatus] = useState<'packed' | 'shipped' | 'confirmed' | 'delivered'>('packed');
  const [fkTotalAmount, setFkTotalAmount] = useState('');
  const [fkMarketplaceFee, setFkMarketplaceFee] = useState('0');
  const [fkCustName, setFkCustName] = useState('');
  const [fkCustPhone, setFkCustPhone] = useState('');
  const [fkAddress, setFkAddress] = useState('');
  const [fkCity, setFkCity] = useState('');
  const [fkState, setFkState] = useState('');
  const [fkPincode, setFkPincode] = useState('');
  const [fkItems, setFkItems] = useState<Array<{ product_variant_id: string; quantity: string; unit_price: string }>>([]);
  const [fkRawText, setFkRawText] = useState('');
  const [fkShowRawText, setFkShowRawText] = useState(false);
  const [fkReplaceItems, setFkReplaceItems] = useState(true);
  const [fkAttaching, setFkAttaching] = useState(false);

  const pickAndParseFlipkartPdf = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        multiple: false,
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]?.uri) return;
      const asset = picked.assets[0];
      const fileObj = {
        uri: asset.uri,
        name: asset.name || `flipkart-${Date.now()}.pdf`,
        mimeType: asset.mimeType || 'application/pdf',
      };
      setFkPdfFile(fileObj);
      setFkPdfParsing(true);

      const fd = new FormData();
      fd.append('pdf', fileObj as any);
      const token = getAuthToken();
      const resp = await fetch(`${apiBase.replace(/\/+$/, '')}/api/admin/orders/flipkart-pdf/parse`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: fd,
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(json?.message || 'Could not parse Flipkart PDF.');

      const p = json?.parsed || {};
      setFkExistingOrder(p.existing_order || null);
      setFkExtOrderId(p.external_order_id || '');
      setFkTracking(p.tracking_number || '');
      setFkCourier(p.courier_partner || 'Ekart Logistics');
      setFkInvoiceNo(p.flipkart_invoice_number || '');
      setFkOrderDate(p.order_date ? String(p.order_date).slice(0, 10) : '');
      setFkPaymentMethod(p.payment_method === 'cod' ? 'cod' : 'marketplace_prepaid');
      setFkOrderStatus(p.tracking_number ? 'packed' : 'confirmed');
      setFkTotalAmount(p.total_amount ? String(p.total_amount) : '');
      setFkMarketplaceFee('0');
      setFkRawText(p.raw_text_preview || '');
      setFkShowRawText(false);
      setFkCustName(p.customer_name || '');
      setFkCustPhone(p.customer_phone || '');
      setFkAddress(p.shipping_address || '');
      setFkCity(p.shipping_city || '');
      setFkState(p.shipping_state || '');
      setFkPincode(p.shipping_pincode || '');

      const matched = Array.isArray(p.matched_items) ? p.matched_items : [];
      if (matched.length > 0) {
        setFkItems(
          matched.map((m: any) => ({
            product_variant_id: String(m.product_variant_id),
            quantity: String(m.quantity || 1),
            unit_price: String(m.unit_price || ''),
          }))
        );
      } else if (variantOptions[0]) {
        setFkItems([
          {
            product_variant_id: variantOptions[0].value,
            quantity: '1',
            unit_price: p.total_amount ? String(p.total_amount) : String(variantOptions[0].price),
          },
        ]);
      } else {
        setFkItems([{ product_variant_id: '', quantity: '1', unit_price: '' }]);
      }
    } catch (err: any) {
      Alert.alert('PDF Parse Failed', extractApiError(err, err?.message || 'Could not extract Flipkart PDF.'));
    } finally {
      setFkPdfParsing(false);
    }
  };

  const handleCommitFlipkartPdf = async () => {
    if (!fkPdfFile) {
      Alert.alert('PDF Required', 'Tap Pick Flipkart PDF first.');
      return;
    }
    const validItems = fkItems
      .filter((it) => Boolean(it.product_variant_id))
      .map((it) => ({
        product_variant_id: Number(it.product_variant_id),
        quantity: Math.max(1, Number(it.quantity || 1)),
        unit_price: it.unit_price ? Number(it.unit_price) : undefined,
      }));
    if (!fkExistingOrder && validItems.length === 0) {
      Alert.alert('SKU Required', 'Select at least one Product Variant / SKU.');
      return;
    }
    setFkPdfSaving(true);
    try {
      const fd = new FormData();
      fd.append('pdf', fkPdfFile as any);
      if (fkExistingOrder?.id) fd.append('overwrite_order_id', String(fkExistingOrder.id));
      if (fkExtOrderId.trim()) fd.append('external_order_id', fkExtOrderId.trim());
      if (fkTracking.trim()) fd.append('tracking_number', fkTracking.trim());
      fd.append('courier_partner', fkCourier.trim() || 'Ekart Logistics');
      if (fkInvoiceNo.trim()) fd.append('flipkart_invoice_number', fkInvoiceNo.trim());
      if (fkOrderDate.trim()) {
        fd.append('order_date', fkOrderDate.trim());
        fd.append('flipkart_invoice_date', fkOrderDate.trim());
      }
      fd.append('payment_method', fkPaymentMethod);
      fd.append('status', fkOrderStatus);
      if (fkTotalAmount.trim()) fd.append('total_amount', fkTotalAmount.trim());
      fd.append('marketplace_fee', fkMarketplaceFee.trim() || '0');
      fd.append('customer_name', fkCustName.trim());
      fd.append('customer_phone', fkCustPhone.trim());
      fd.append('shipping_address', fkAddress.trim());
      fd.append('shipping_city', fkCity.trim());
      fd.append('shipping_state', fkState.trim());
      fd.append('shipping_pincode', fkPincode.trim());
      fd.append('replace_items', fkReplaceItems ? '1' : '0');
      if (validItems.length > 0) {
        fd.append('items', JSON.stringify(validItems));
      }

      const token = getAuthToken();
      const resp = await fetch(`${apiBase.replace(/\/+$/, '')}/api/admin/orders/flipkart-pdf/commit`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: fd,
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(json?.message || 'Could not save Flipkart order.');

      queryClient.invalidateQueries({ queryKey: ['mobile-orders'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-inventory'] });
      setFkPdfModalOpen(false);
      Alert.alert('Saved', json?.message || 'Flipkart order & PDFs saved!');
    } catch (err: any) {
      Alert.alert('Save Failed', extractApiError(err, err?.message || 'Could not save Flipkart PDF order.'));
    } finally {
      setFkPdfSaving(false);
    }
  };

  const handleAttachFlipkartPdfToActive = async () => {
    if (!activeOrder) return;
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        multiple: false,
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]?.uri) return;
      const asset = picked.assets[0];
      setFkAttaching(true);

      const fd = new FormData();
      fd.append('pdf', {
        uri: asset.uri,
        name: asset.name || `flipkart-${activeOrder.id}.pdf`,
        type: asset.mimeType || 'application/pdf',
      } as any);

      const token = getAuthToken();
      const resp = await fetch(`${apiBase.replace(/\/+$/, '')}/api/admin/orders/${activeOrder.id}/flipkart-pdf`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: fd,
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(json?.message || 'Failed to upload Flipkart PDF.');
      if (json?.order) setActiveOrder(json.order);
      queryClient.invalidateQueries({ queryKey: ['mobile-orders'] });
      Alert.alert('Attached', json?.message || 'Flipkart PDF saved on order!');
    } catch (err: any) {
      Alert.alert('Error', extractApiError(err, err?.message || 'Could not attach Flipkart PDF.'));
    } finally {
      setFkAttaching(false);
    }
  };

  const handleQrScanned = (raw: string) => {
    setScannerOpen(false);
    const parts = raw.split('|').map((s) => s.trim());
    const ord = parts.find((p) => p.startsWith('ORD') || p.includes('-ORD-')) || raw.trim();
    setSearch(ord);
    const matched = orders.find((o) => o.order_number === ord || o.external_order_id === ord);
    if (matched) openOrder(matched);
  };

  const handleCreateOrder = () => {
    if (!selectedVariantId || !(Number(itemQty) > 0)) {
      Alert.alert('Required', 'Choose a product variant and quantity.');
      return;
    }
    if (orderSource === 'flipkart' && !extOrderId.trim()) {
      Alert.alert('Required', 'Enter the Flipkart Order ID.');
      return;
    }
    if (orderSource !== 'flipkart' && (!custName.trim() || !custPhone.trim() || !shipAddr.trim())) {
      Alert.alert('Required', 'Customer name, phone, and address are required.');
      return;
    }

    createOrderMutation.mutate({
      source: orderSource,
      external_order_id: extOrderId.trim() || undefined,
      customer_name: custName.trim() || undefined,
      customer_phone: custPhone.trim() || undefined,
      shipping_address: shipAddr.trim() || undefined,
      shipping_city: shipCity.trim() || undefined,
      shipping_state: shipState.trim() || undefined,
      shipping_pincode: shipPin.trim() || undefined,
      shipping_charge: Number(shippingFee || 0),
      auto_confirm: autoConfirm,
      items: [
        {
          product_variant_id: Number(selectedVariantId),
          quantity: Number(itemQty),
          unit_price: itemUnitPrice ? Number(itemUnitPrice) : undefined,
        },
      ],
    });
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Metrics Strip */}
      <View style={styles.metricsRow}>
        <MetricBox label="Pending" value={metrics.pending_verification || 0} accent={COLORS.amber} />
        <MetricBox label="To Pack" value={(metrics.confirmed || 0) + (metrics.packed || 0)} accent={COLORS.orange} />
        <MetricBox label="Today Sales" value={formatCurrency(metrics.today_sales_value)} accent={COLORS.burgundy} />
      </View>

      {/* Search Row */}
      <View style={styles.toolbar}>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={16} color={COLORS.subtle} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search Order #, Flipkart OD#, Phone, AWB..."
            placeholderTextColor={COLORS.subtle}
            style={styles.searchInput}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={16} color={COLORS.subtle} />
            </Pressable>
          ) : null}
        </View>
        <Btn title="" icon="qr-code-outline" variant="outline" compact onPress={() => setScannerOpen(true)} />
      </View>

      {/* Prominent Quick Action Row */}
      <View style={styles.quickActionRow}>
        <Btn
          title="Dispatch"
          icon="barcode-outline"
          variant="orange"
          compact
          style={{ flex: 1 }}
          onPress={() => {
            scanLockRef.current = false;
            setScannerArmed(false);
            setCapturedScan(null);
            setScanBanner(null);
            setScanMatchCode(null);
            setScanCandidates([]);
            setScanManualCode('');
            setDispatchScannerOpen(true);
            if (!cameraPermission?.granted) {
              requestCameraPermission();
            }
          }}
        />
        <Btn
          title="FK PDF"
          icon="document-text-outline"
          variant="secondary"
          compact
          style={{ flex: 1 }}
          onPress={() => {
            setFkPdfFile(null);
            setFkExistingOrder(null);
            setFkRawText('');
            setFkPdfModalOpen(true);
          }}
        />
        <Btn
          title={syncEkartMutation.isPending ? 'Syncing...' : 'Sync Ekart'}
          icon="refresh-outline"
          variant="outline"
          compact
          style={{ flex: 1 }}
          loading={syncEkartMutation.isPending}
          onPress={() => {
            if (!syncEkartMutation.isPending) syncEkartMutation.mutate(undefined);
          }}
        />
        <Btn
          title="Add"
          icon="add"
          compact
          onPress={() => {
            setOrderSource('b2b_manual');
            setExtOrderId('');
            setCustName('');
            setCustPhone('');
            setShipAddr('');
            setShipCity('');
            setShipState('');
            setShipPin('');
            setSelectedVariantId(variantOptions[0]?.value || '');
            setItemQty('1');
            setItemUnitPrice(variantOptions[0] ? String(variantOptions[0].price) : '');
            setCreateOpen(true);
          }}
        />
      </View>

      {/* Status + Channel Filters */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillRow} contentContainerStyle={{ gap: 6, paddingHorizontal: 14 }}>
        {[
          { id: 'all', label: 'All' },
          { id: 'pending_verification', label: 'Pending' },
          { id: 'confirmed', label: 'Confirmed' },
          { id: 'packed', label: 'Packed' },
          { id: 'shipped', label: 'Shipped' },
          { id: 'delivered', label: 'Delivered' },
          { id: 'returned', label: 'Returned' },
          { id: 'cancelled', label: 'Cancelled' },
        ].map((st) => {
          const active = statusFilter === st.id;
          return (
            <Pressable
              key={st.id}
              onPress={() => setStatusFilter(st.id)}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillText, active && { color: '#fff' }]}>{st.label}</Text>
            </Pressable>
          );
        })}
        {[
          { id: 'flipkart', label: 'Flipkart Only' },
          { id: 'web_store', label: 'Direct Web' },
        ].map((src) => {
          const active = sourceFilter === src.id;
          return (
            <Pressable
              key={src.id}
              onPress={() => setSourceFilter(active ? 'all' : src.id)}
              style={[styles.pill, active && { backgroundColor: COLORS.indigo, borderColor: COLORS.indigo }]}
            >
              <Text style={[styles.pillText, active && { color: '#fff' }]}>{src.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Orders List */}
      <FlatList
        data={orders}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => { refetch(); }} tintColor={COLORS.burgundy} />
        }
        renderItem={({ item: o }) => (
          <Card onPress={() => openOrder(o)}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={styles.ordCode}>{o.order_number}</Text>
                {o.source === 'flipkart' ? <Badge label="FLIPKART" tone="indigo" /> : null}
              </View>
              <Badge label={String(o.status || '').replace(/_/g, ' ').toUpperCase()} tone={getOrderStatusTone(o.status)} />
            </View>

            <Text style={styles.custName}>{o.customer_name || 'Buyer'}</Text>
            <Text style={styles.ordSub}>
              {o.customer_phone || 'No Phone'} • {[o.shipping_city, o.shipping_pincode].filter(Boolean).join(' - ')}
            </Text>

            <View style={styles.ordBottom}>
              <Text style={styles.ordAmount}>{formatCurrency(o.total_amount)}</Text>
              <Text style={{ fontSize: 11, color: COLORS.muted }}>
                {(o.items || []).length} items • {formatDateTime(o.created_at)}
              </Text>
            </View>
            {o.source === 'flipkart' && o.ekart_last_status ? (
              <Text style={{ fontSize: 11, color: COLORS.indigo, fontWeight: '700', marginTop: 4 }} numberOfLines={1}>
                Ekart: {o.ekart_last_status}{o.ekart_last_city ? ` • ${o.ekart_last_city}` : ''}
              </Text>
            ) : null}
            {(() => {
              const ekartUrl = getFlipkartEkartTrackUrl(o);
              if (!ekartUrl) return null;
              return (
                <View style={{ marginTop: 8 }}>
                  <Btn
                    title={`Track Ekart (${o.tracking_number})`}
                    icon="navigate-outline"
                    variant="secondary"
                    compact
                    onPress={() => {
                      setWebLoading(true);
                      setWebViewKey((k) => k + 1);
                      setListTrackOrder({ orderNumber: o.order_number, url: ekartUrl });
                    }}
                  />
                </View>
              );
            })()}
          </Card>
        )}
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator size="large" color={COLORS.burgundy} style={{ marginTop: 40 }} />
          ) : (
            <EmptyState icon="receipt-outline" title="No orders found" subtitle="Orders matching your filters will appear here." />
          )
        }
      />

      {/* Order Detail Modal */}
      <Modal
        visible={Boolean(activeOrder)}
        animationType="slide"
        onRequestClose={() => {
          if (detailTrackUrl) {
            setDetailTrackUrl(null);
          } else {
            setActiveOrder(null);
          }
        }}
      >
        <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          {detailTrackUrl ? (
            <View style={{ flex: 1 }}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>Live Ekart Tracking</Text>
                  <Text style={{ fontSize: 11, color: COLORS.muted }} numberOfLines={1}>
                    {activeOrder?.order_number} • {activeOrder?.tracking_number}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Pressable
                    onPress={() => {
                      setWebLoading(true);
                      setWebViewKey((k) => k + 1);
                    }}
                    style={{ padding: 4 }}
                  >
                    <Ionicons name="refresh" size={20} color={COLORS.burgundy} />
                  </Pressable>
                  <Pressable onPress={() => Linking.openURL(detailTrackUrl)} style={{ padding: 4 }}>
                    <Ionicons name="open-outline" size={20} color={COLORS.burgundy} />
                  </Pressable>
                  <Pressable onPress={() => setDetailTrackUrl(null)} style={{ padding: 4 }}>
                    <Ionicons name="close" size={24} color={COLORS.charcoal} />
                  </Pressable>
                </View>
              </View>
              <View style={{ flex: 1, backgroundColor: '#fff' }}>
                {webLoading ? (
                  <View style={styles.webLoadingStrip}>
                    <ActivityIndicator size="small" color={COLORS.burgundy} />
                    <Text style={{ fontSize: 11, color: COLORS.burgundy, fontWeight: '700' }}>
                      Loading Ekart Live Tracking...
                    </Text>
                  </View>
                ) : null}
                <WebView
                  key={webViewKey}
                  source={{ uri: detailTrackUrl }}
                  onLoadStart={() => setWebLoading(true)}
                  onLoadEnd={() => setWebLoading(false)}
                  startInLoadingState
                  javaScriptEnabled
                  domStorageEnabled
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : (
          <>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalTitle}>{activeOrder?.order_number}</Text>
              <Text style={{ fontSize: 11, color: COLORS.muted }}>
                {activeOrder?.source?.toUpperCase()} • {formatDateTime(activeOrder?.created_at)}
              </Text>
            </View>
            <Pressable onPress={() => setActiveOrder(null)}>
              <Ionicons name="close" size={24} color={COLORS.charcoal} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
            {activeOrder ? (
              <>
                <Card>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <Badge
                      label={String(activeOrder.status || '').replace(/_/g, ' ').toUpperCase()}
                      tone={getOrderStatusTone(activeOrder.status)}
                    />
                    <Text style={{ fontSize: 16, fontWeight: '800', color: COLORS.burgundy }}>
                      {formatCurrency(activeOrder.total_amount)}
                    </Text>
                  </View>

                  <Text style={{ fontWeight: '800', fontSize: 15, color: COLORS.charcoal }}>
                    {activeOrder.customer_name}
                  </Text>
                  <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 3 }}>
                    {activeOrder.shipping_address}
                    {'\n'}
                    {[activeOrder.shipping_city, activeOrder.shipping_state, activeOrder.shipping_pincode]
                      .filter(Boolean)
                      .join(', ')}
                  </Text>

                  {activeOrder.customer_phone ? (
                    <Btn
                      title={`Call ${activeOrder.customer_phone}`}
                      icon="call-outline"
                      variant="outline"
                      compact
                      onPress={() => Linking.openURL(`tel:${activeOrder.customer_phone}`)}
                      style={{ marginTop: 10 }}
                    />
                  ) : null}
                </Card>

                {/* Line Items */}
                <Card>
                  <Text style={styles.sectionLbl}>Order Items</Text>
                  {(activeOrder.items || []).map((it: any) => (
                    <View key={it.id} style={styles.lineItem}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontWeight: '700', fontSize: 13, color: COLORS.charcoal }}>
                          {it.product_name}
                        </Text>
                        <Text style={{ fontSize: 11, color: COLORS.muted }}>
                          {it.variant_name} • {it.sku}
                        </Text>
                      </View>
                      <Text style={{ fontWeight: '700', fontSize: 13, color: COLORS.charcoal }}>
                        {it.quantity} × {formatCurrency(it.unit_price)}
                      </Text>
                    </View>
                  ))}
                </Card>

                {/* PDF Print / Share Actions */}
                <Card>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <Text style={[styles.sectionLbl, { marginBottom: 0 }]}>
                      {activeOrder.has_flipkart_combined
                        ? 'Flipkart Original Label & Invoice PDF'
                        : 'Documents (Invoice & Packing Slip)'}
                    </Text>
                    {activeOrder.has_flipkart_combined ? (
                      <Badge label="FLIPKART PDF" tone="indigo" />
                    ) : null}
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                    <Btn
                      title={activeOrder.has_flipkart_combined ? 'Share FK Invoice' : 'Share Invoice PDF'}
                      icon="share-outline"
                      compact
                      loading={pdfBusy}
                      onPress={() => handlePrintPdf('invoice', 'share')}
                      style={{ flex: 1 }}
                    />
                    <Btn
                      title={activeOrder.has_flipkart_combined ? 'Print FK Invoice' : 'Print Invoice'}
                      icon="print-outline"
                      variant="outline"
                      compact
                      loading={pdfBusy}
                      onPress={() => handlePrintPdf('invoice', 'print')}
                      style={{ flex: 1 }}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Btn
                      title={activeOrder.has_flipkart_combined ? 'Share FK Label' : 'Share Slip PDF'}
                      icon="document-text-outline"
                      variant="secondary"
                      compact
                      loading={pdfBusy}
                      onPress={() => handlePrintPdf('slip', 'share')}
                      style={{ flex: 1 }}
                    />
                    <Btn
                      title={activeOrder.has_flipkart_combined ? 'Print FK Label' : 'Print Slip'}
                      icon="print-outline"
                      variant="outline"
                      compact
                      loading={pdfBusy}
                      onPress={() => handlePrintPdf('slip', 'print')}
                      style={{ flex: 1 }}
                    />
                  </View>

                  {activeOrder.has_flipkart_combined ? (
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                      <Btn
                        title="Share 1-Page Both"
                        icon="documents-outline"
                        variant="outline"
                        compact
                        loading={pdfBusy}
                        onPress={() => handleOpenFlipkartCombined('share')}
                        style={{ flex: 1 }}
                      />
                      <Btn
                        title="Print 1-Page Both"
                        icon="print-outline"
                        variant="outline"
                        compact
                        loading={pdfBusy}
                        onPress={() => handleOpenFlipkartCombined('print')}
                        style={{ flex: 1 }}
                      />
                    </View>
                  ) : null}

                  {(activeOrder.source === 'flipkart' || activeOrder.has_flipkart_combined) ? (
                    <Btn
                      title={activeOrder.has_flipkart_combined ? 'Replace Flipkart PDF' : 'Attach Flipkart Label/Invoice PDF'}
                      icon="cloud-upload-outline"
                      variant="secondary"
                      compact
                      loading={fkAttaching}
                      onPress={handleAttachFlipkartPdfToActive}
                      style={{ marginTop: 10 }}
                    />
                  ) : null}

                  {activeOrder.has_flipkart_combined ? (
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
                      <Pressable onPress={() => handlePrintOrovaFallback('slip', 'print')}>
                        <Text style={{ fontSize: 11, color: COLORS.muted, textDecorationLine: 'underline' }}>
                          Use OROVA Slip instead
                        </Text>
                      </Pressable>
                      <Pressable onPress={() => handlePrintOrovaFallback('invoice', 'print')}>
                        <Text style={{ fontSize: 11, color: COLORS.muted, textDecorationLine: 'underline' }}>
                          Use OROVA Invoice instead
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </Card>

                {/* Workflow Transitions */}
                {activeOrder.status === 'pending_verification' && (
                  <Card>
                    <Text style={styles.sectionLbl}>Verify Call &amp; Payment</Text>
                    <Field
                      label="Payment UTR / Reference (Optional)"
                      value={utrRef}
                      onChangeText={setUtrRef}
                      placeholder="UTR / Transaction Ref"
                    />
                    <Btn
                      title="Verify Call, Payment & Confirm Stock"
                      icon="checkmark-done-outline"
                      variant="primary"
                      loading={verifyPaymentMutation.isPending}
                      onPress={() => verifyPaymentMutation.mutate({ id: activeOrder.id, paymentRef: utrRef })}
                    />
                  </Card>
                )}

                {activeOrder.status === 'confirmed' && (
                  <Card>
                    <Text style={styles.sectionLbl}>Next Step: Pack Parcel (RTD)</Text>
                    <Field label="Courier Partner" value={courierPartner} onChangeText={setCourierPartner} />
                    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Field
                          label="Label AWB / Tracking (Optional)"
                          value={trackingNo}
                          onChangeText={setTrackingNo}
                          placeholder="Scan sticker while packing..."
                        />
                      </View>
                      <Btn
                        title={inlineLabelCam ? 'Hide' : 'Scan'}
                        icon="barcode-outline"
                        variant="secondary"
                        compact
                        onPress={async () => {
                          if (!cameraPermission?.granted) await requestCameraPermission();
                          setInlineLabelCam((v) => !v);
                        }}
                        style={{ marginBottom: 12 }}
                      />
                    </View>
                    {inlineLabelCam && cameraPermission?.granted ? (
                      <View style={styles.inlineCamBox}>
                        <CameraView
                          style={{ flex: 1 }}
                          facing="back"
                          onBarcodeScanned={({ data }) => {
                            if (data) {
                              setTrackingNo(String(data).trim());
                              setInlineLabelCam(false);
                            }
                          }}
                        />
                      </View>
                    ) : null}
                    <Btn
                      title="Mark Order as Packed"
                      icon="cube-outline"
                      variant="orange"
                      loading={statusMutation.isPending}
                      onPress={() =>
                        statusMutation.mutate({
                          id: activeOrder.id,
                          status: 'packed',
                          courier: courierPartner,
                          tracking: trackingNo.trim() || undefined,
                        })
                      }
                    />
                  </Card>
                )}

                {activeOrder.status === 'packed' && (
                  <Card>
                    <Text style={styles.sectionLbl}>Next Step: Dispatch Shipment</Text>
                    <Field label="Courier Partner" value={courierPartner} onChangeText={setCourierPartner} />
                    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Field
                          label="AWB / Tracking No (Blank = Auto)"
                          value={trackingNo}
                          onChangeText={setTrackingNo}
                          placeholder="Scan or enter AWB..."
                        />
                      </View>
                      <Btn
                        title={inlineLabelCam ? 'Hide' : 'Scan'}
                        icon="barcode-outline"
                        variant="secondary"
                        compact
                        onPress={async () => {
                          if (!cameraPermission?.granted) await requestCameraPermission();
                          setInlineLabelCam((v) => !v);
                        }}
                        style={{ marginBottom: 12 }}
                      />
                    </View>
                    {inlineLabelCam && cameraPermission?.granted ? (
                      <View style={styles.inlineCamBox}>
                        <CameraView
                          style={{ flex: 1 }}
                          facing="back"
                          onBarcodeScanned={({ data }) => {
                            if (data) {
                              setTrackingNo(String(data).trim());
                              setInlineLabelCam(false);
                            }
                          }}
                        />
                      </View>
                    ) : null}
                    <Btn
                      title="Mark as Shipped"
                      icon="send-outline"
                      variant="primary"
                      loading={statusMutation.isPending}
                      onPress={() =>
                        statusMutation.mutate({
                          id: activeOrder.id,
                          status: 'shipped',
                          courier: courierPartner,
                          tracking: trackingNo,
                        })
                      }
                    />
                  </Card>
                )}

                {activeOrder.status === 'returned' && (
                  <Card style={{ backgroundColor: COLORS.orangeBg, borderColor: '#FED7AA' }}>
                    <Text style={[styles.sectionLbl, { color: COLORS.orange }]}>Return Summary</Text>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.charcoal }}>
                      {String(activeOrder.return_type || 'customer_return').replace(/_/g, ' ').toUpperCase()}
                    </Text>
                    <Text style={{ fontSize: 12, color: COLORS.charcoal, marginTop: 3 }}>
                      Reason: {activeOrder.return_reason || '—'}
                    </Text>
                    <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 3 }}>
                      Refund: {String(activeOrder.refund_status || 'none').toUpperCase()} ({formatCurrency(activeOrder.refund_amount || 0)})
                      {Number(activeOrder.return_shipping_loss || 0) > 0
                        ? ` • Return Loss: ${formatCurrency(activeOrder.return_shipping_loss)}`
                        : ''}
                    </Text>
                  </Card>
                )}

                {activeOrder.status === 'shipped' && !returnMode && (
                  <Card>
                    <Text style={styles.sectionLbl}>In Transit &amp; Delivery</Text>
                    {activeOrder.source === 'flipkart' && activeOrder.ekart_last_status ? (
                      <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.indigo, marginBottom: 8 }}>
                        Ekart: {activeOrder.ekart_last_status}
                        {activeOrder.ekart_last_city ? ` • ${activeOrder.ekart_last_city}` : ''}
                      </Text>
                    ) : null}
                    {(() => {
                      const ekartUrl = getFlipkartEkartTrackUrl(activeOrder);
                      if (!ekartUrl) return null;
                      return (
                        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                          <Btn
                            title="Check Ekart"
                            icon="refresh-outline"
                            variant="outline"
                            compact
                            loading={syncEkartMutation.isPending}
                            onPress={() => syncEkartMutation.mutate(activeOrder.id)}
                            style={{ flex: 1 }}
                          />
                          <Btn
                            title="Live Ekart Page"
                            icon="navigate-outline"
                            variant="secondary"
                            compact
                            onPress={() => {
                              setWebLoading(true);
                              setWebViewKey((k) => k + 1);
                              setDetailTrackUrl(ekartUrl);
                            }}
                            style={{ flex: 1 }}
                          />
                        </View>
                      );
                    })()}
                    <Btn
                      title="Mark as Delivered"
                      icon="checkmark-circle-outline"
                      variant="primary"
                      loading={statusMutation.isPending}
                      onPress={() => statusMutation.mutate({ id: activeOrder.id, status: 'delivered' })}
                    />
                  </Card>
                )}

                {activeOrder.status === 'delivered' && !returnMode && (
                  <Card style={{ backgroundColor: COLORS.emeraldBg, borderColor: '#A7F3D0' }}>
                    <Text style={[styles.sectionLbl, { color: COLORS.emerald }]}>Package Delivered</Text>
                    <Text style={{ fontSize: 11, color: COLORS.charcoal, marginBottom: 10 }}>
                      Marked delivered by mistake? Revert back to In Transit (Shipped) or Packed below.
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Btn
                        title="Revert to Shipped"
                        icon="arrow-undo-outline"
                        variant="secondary"
                        compact
                        loading={statusMutation.isPending}
                        onPress={() =>
                          Alert.alert(
                            'Revert to In Transit?',
                            `Move ${activeOrder.order_number} back from Delivered to Shipped?`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Revert to Shipped',
                                onPress: () => statusMutation.mutate({ id: activeOrder.id, status: 'shipped' }),
                              },
                            ]
                          )
                        }
                        style={{ flex: 1 }}
                      />
                      <Btn
                        title="Revert to Packed"
                        variant="outline"
                        compact
                        loading={statusMutation.isPending}
                        onPress={() =>
                          Alert.alert(
                            'Revert to Packed?',
                            `Move ${activeOrder.order_number} back from Delivered to Packed?`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Revert to Packed',
                                onPress: () => statusMutation.mutate({ id: activeOrder.id, status: 'packed' }),
                              },
                            ]
                          )
                        }
                        style={{ flex: 1 }}
                      />
                    </View>
                  </Card>
                )}

                {(activeOrder.status === 'shipped' || activeOrder.status === 'delivered') && !returnMode && (
                  <Card>
                    <Text style={styles.sectionLbl}>Order Return &amp; Inventory Split</Text>
                    <Text style={{ fontSize: 11, color: COLORS.muted, marginBottom: 10 }}>
                      Inspect returned pouches cleanly: sealed units return to Ready Shelf; damaged/opened units are quarantined as write-offs.
                    </Text>
                    <Btn
                      title="Process Return & Inspect Stock"
                      icon="return-down-back-outline"
                      variant="orange"
                      onPress={() => openReturnEditor(activeOrder)}
                    />
                  </Card>
                )}

                {returnMode && (
                  <Card style={{ borderColor: COLORS.orange, borderWidth: 1.5 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <Text style={[styles.sectionLbl, { marginBottom: 0 }]}>Return Inspection Split</Text>
                      <Pressable onPress={() => setReturnMode(false)}>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.muted }}>Close</Text>
                      </Pressable>
                    </View>

                    <SelectPickerField
                      label="Return Type"
                      required
                      value={returnType}
                      options={[
                        { value: 'customer_return', label: 'Customer Return' },
                        { value: 'courier_rto', label: 'Courier RTO (Undelivered)' },
                        { value: 'flipkart_return', label: 'Flipkart Return (SPF / RTO)' },
                      ]}
                      onSelect={(v) => setReturnType(v as any)}
                    />

                    <Field
                      label="Return Reason"
                      required
                      value={returnReason}
                      onChangeText={setReturnReason}
                      placeholder="e.g., Customer refused parcel / Damaged bag"
                    />

                    <SelectPickerField
                      label="Refund Status"
                      value={refundStatus}
                      options={[
                        { value: 'none', label: 'No Refund Required' },
                        { value: 'pending', label: 'Pending Refund' },
                        { value: 'refunded', label: 'Refunded' },
                        { value: 'partial_refund', label: 'Partial Refund' },
                      ]}
                      onSelect={(v) => setRefundStatus(v as any)}
                    />

                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <Field label="Refund (₹)" value={refundAmount} onChangeText={setRefundAmount} keyboardType="numeric" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Field label="Return Shipping Loss (₹)" value={returnShippingLoss} onChangeText={setReturnShippingLoss} keyboardType="numeric" />
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                      <Btn
                        title="All Sealed → Restock"
                        variant="secondary"
                        compact
                        onPress={() => {
                          const next: typeof returnSplits = {};
                          (activeOrder.items || []).forEach((it: any) => {
                            next[it.id] = { restock_qty: Number(it.quantity || 0), damaged_qty: 0 };
                          });
                          setReturnSplits(next);
                        }}
                        style={{ flex: 1 }}
                      />
                      <Btn
                        title="All Damaged"
                        variant="danger"
                        compact
                        onPress={() => {
                          const next: typeof returnSplits = {};
                          (activeOrder.items || []).forEach((it: any) => {
                            next[it.id] = { restock_qty: 0, damaged_qty: Number(it.quantity || 0) };
                          });
                          setReturnSplits(next);
                        }}
                        style={{ flex: 1 }}
                      />
                    </View>

                    {(activeOrder.items || []).map((it: any) => {
                      const split = returnSplits[it.id] || { restock_qty: 0, damaged_qty: 0 };
                      const orderedQty = Number(it.quantity || 0);
                      const overLimit = split.restock_qty + split.damaged_qty > orderedQty;
                      return (
                        <View
                          key={it.id}
                          style={{
                            padding: 10,
                            borderRadius: 12,
                            backgroundColor: overLimit ? COLORS.roseBg : COLORS.cream,
                            borderWidth: 1,
                            borderColor: overLimit ? COLORS.rose : COLORS.creamBorder,
                            marginBottom: 8,
                          }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.charcoal }}>
                            {it.product_name} — {it.variant_name}
                          </Text>
                          <Text style={{ fontSize: 10, color: COLORS.muted, marginBottom: 6 }}>
                            Ordered: {orderedQty} pouches {overLimit ? '• Exceeds ordered qty!' : ''}
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 10 }}>
                            <View style={{ flex: 1 }}>
                              <Field
                                label="Sealed (+Shelf)"
                                value={String(split.restock_qty)}
                                onChangeText={(txt) => {
                                  const v = Math.max(0, parseInt(txt.replace(/[^\d]/g, ''), 10) || 0);
                                  setReturnSplits((prev) => ({
                                    ...prev,
                                    [it.id]: { ...split, restock_qty: v },
                                  }));
                                }}
                                keyboardType="numeric"
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Field
                                label="Damaged (Write-off)"
                                value={String(split.damaged_qty)}
                                onChangeText={(txt) => {
                                  const v = Math.max(0, parseInt(txt.replace(/[^\d]/g, ''), 10) || 0);
                                  setReturnSplits((prev) => ({
                                    ...prev,
                                    [it.id]: { ...split, damaged_qty: v },
                                  }));
                                }}
                                keyboardType="numeric"
                              />
                            </View>
                          </View>
                        </View>
                      );
                    })}

                    <Field
                      label="Inspection Notes (Optional)"
                      value={returnNotes}
                      onChangeText={setReturnNotes}
                      multiline
                      placeholder="Parcel seal / courier condition..."
                    />

                    <Btn
                      title="Confirm Return & Update Inventory"
                      icon="checkmark-done-outline"
                      variant="primary"
                      loading={processReturnMutation.isPending}
                      onPress={() => {
                        if (!returnReason.trim()) {
                          Alert.alert('Required', 'Please enter a return reason.');
                          return;
                        }
                        processReturnMutation.mutate({
                          id: activeOrder.id,
                          payload: {
                            return_type: returnType,
                            return_reason: returnReason.trim(),
                            return_notes: returnNotes.trim() || undefined,
                            refund_status: refundStatus,
                            refund_amount: Number(refundAmount || 0),
                            return_shipping_loss: Number(returnShippingLoss || 0),
                            items: (activeOrder.items || []).map((it: any) => {
                              const split = returnSplits[it.id] || { restock_qty: 0, damaged_qty: 0 };
                              return {
                                order_item_id: it.id,
                                restock_qty: Number(split.restock_qty || 0),
                                damaged_qty: Number(split.damaged_qty || 0),
                              };
                            }),
                          },
                        });
                      }}
                    />
                  </Card>
                )}

                {activeOrder.status !== 'cancelled' && activeOrder.status !== 'delivered' && activeOrder.status !== 'returned' && (
                  <Btn
                    title="Cancel Order"
                    icon="close-circle-outline"
                    variant="danger"
                    compact
                    onPress={() =>
                      Alert.alert('Cancel Order', `Cancel ${activeOrder.order_number}? Stock will be restored if deducted.`, [
                        { text: 'No', style: 'cancel' },
                        {
                          text: 'Yes, Cancel',
                          style: 'destructive',
                          onPress: () => statusMutation.mutate({ id: activeOrder.id, status: 'cancelled' }),
                        },
                      ])
                    }
                    style={{ marginTop: 6 }}
                  />
                )}
              </>
            ) : null}
          </ScrollView>
          </>
          )}
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* Quick Create Manual / Flipkart Order Modal */}
      <ScreenModal visible={createOpen} title="Create Manual / Flipkart Order" onClose={() => setCreateOpen(false)}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            <SelectPickerField
              label="Order Channel"
              value={orderSource}
              options={[
                { value: 'b2b_manual', label: 'Direct / Phone / WhatsApp / B2B' },
                { value: 'flipkart', label: 'Flipkart Marketplace Order' },
              ]}
              onSelect={(v) => setOrderSource(v as any)}
            />

            {orderSource === 'flipkart' ? (
              <Field label="Flipkart Order ID" required value={extOrderId} onChangeText={setExtOrderId} placeholder="OD..." />
            ) : null}

            <Field label="Customer Name" required={orderSource !== 'flipkart'} value={custName} onChangeText={setCustName} />
            <Field label="Phone" required={orderSource !== 'flipkart'} value={custPhone} onChangeText={setCustPhone} keyboardType="phone-pad" />
            <Field label="Shipping Address" required={orderSource !== 'flipkart'} value={shipAddr} onChangeText={setShipAddr} multiline />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="City" value={shipCity} onChangeText={setShipCity} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="State" value={shipState} onChangeText={setShipState} />
              </View>
            </View>
            <Field label="Pincode" value={shipPin} onChangeText={setShipPin} keyboardType="numeric" />

            <SelectPickerField
              label="Product Variant"
              required
              value={selectedVariantId}
              options={variantOptions}
              onSelect={(val) => {
                setSelectedVariantId(val);
                const found = variantOptions.find((v) => v.value === val);
                if (found) setItemUnitPrice(String(found.price));
              }}
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="Quantity" required value={itemQty} onChangeText={setItemQty} keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Unit Price (₹)" value={itemUnitPrice} onChangeText={setItemUnitPrice} keyboardType="numeric" />
              </View>
            </View>
            <Field label="Shipping Charge (₹)" value={shippingFee} onChangeText={setShippingFee} keyboardType="numeric" />

            <Pressable
              onPress={() => setAutoConfirm((v) => !v)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 }}
            >
              <Ionicons
                name={autoConfirm ? 'checkbox' : 'square-outline'}
                size={20}
                color={COLORS.burgundy}
              />
              <Text style={{ fontSize: 13, fontWeight: '600', color: COLORS.charcoal }}>
                Auto-confirm &amp; deduct shelf stock immediately
              </Text>
            </Pressable>

            <Btn
              title="Create Order"
              icon="checkmark-circle-outline"
              loading={createOrderMutation.isPending}
              onPress={handleCreateOrder}
            />
          </ScrollView>
      </ScreenModal>

      <BarcodeScannerModal
        visible={scannerOpen}
        title="Scan Packing Slip / Invoice QR"
        onClose={() => setScannerOpen(false)}
        onScanned={handleQrScanned}
      />

      {/* Quick In-App Ekart WebView Modal from Orders List */}
      <ScreenModal
        visible={Boolean(listTrackOrder)}
        title="Live Ekart Tracking"
        subtitle={listTrackOrder?.orderNumber}
        onClose={() => setListTrackOrder(null)}
        headerRight={
          <>
            <Pressable
              onPress={() => {
                setWebLoading(true);
                setWebViewKey((k) => k + 1);
              }}
              style={{ padding: 4 }}
            >
              <Ionicons name="refresh" size={20} color={COLORS.burgundy} />
            </Pressable>
            {listTrackOrder?.url ? (
              <Pressable onPress={() => Linking.openURL(listTrackOrder.url)} style={{ padding: 4 }}>
                <Ionicons name="open-outline" size={20} color={COLORS.burgundy} />
              </Pressable>
            ) : null}
          </>
        }
      >
        <View style={{ flex: 1, backgroundColor: '#fff' }}>
          {webLoading ? (
            <View style={styles.webLoadingStrip}>
              <ActivityIndicator size="small" color={COLORS.burgundy} />
              <Text style={{ fontSize: 11, color: COLORS.burgundy, fontWeight: '700' }}>
                Loading Ekart Live Tracking...
              </Text>
            </View>
          ) : null}
          {listTrackOrder?.url ? (
            <WebView
              key={webViewKey}
              source={{ uri: listTrackOrder.url }}
              onLoadStart={() => setWebLoading(true)}
              onLoadEnd={() => setWebLoading(false)}
              startInLoadingState
              javaScriptEnabled
              domStorageEnabled
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      </ScreenModal>

      {/* Continuous Rapid Scan-to-Dispatch Modal */}
      <Modal
        visible={dispatchScannerOpen}
        animationType="slide"
        onRequestClose={() => setDispatchScannerOpen(false)}
      >
        <SafeAreaView style={styles.dispatchCamRoot} edges={['top', 'bottom']}>
          <View style={styles.dispatchCamHeader}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>
                Scan to Dispatch ({scanDispatchedCount} sent)
              </Text>
              <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 11 }}>
                Scan parcel AWB / Flipkart ID / Packing Slip QR continuously
              </Text>
            </View>
            <Pressable onPress={() => setDispatchScannerOpen(false)} style={{ padding: 6 }}>
              <Ionicons name="close" size={26} color="#fff" />
            </Pressable>
          </View>

          {!scanMatchCode ? (
            <View style={{ flex: 1 }}>
              <View style={styles.dispatchCameraWrap}>
                {cameraPermission?.granted ? (
                  <CameraView
                    style={{ flex: 1 }}
                    facing="back"
                    barcodeScannerSettings={{
                      barcodeTypes: ['code128', 'code39', 'code93', 'itf14', 'codabar', 'ean13', 'qr'],
                    }}
                    onBarcodeScanned={({ data, type }) => {
                      if (!scannerArmed || scanLockRef.current || !data || scanDispatchMutation.isPending) return;
                      const val = String(data).trim();
                      if (!val) return;
                      scanLockRef.current = true;
                      setScannerArmed(false);
                      setCapturedScan({ code: val, format: String(type || '').toUpperCase() });
                    }}
                  />
                ) : (
                  <View style={styles.dispatchNoCam}>
                    <Ionicons name="camera-outline" size={38} color={COLORS.orange} />
                    <Text style={{ color: '#fff', fontSize: 13, fontWeight: '700', marginTop: 8 }}>
                      Enable Camera to Scan Labels
                    </Text>
                    <Btn title="Grant Camera Access" compact onPress={requestCameraPermission} style={{ marginTop: 12 }} />
                  </View>
                )}

                <View pointerEvents="none" style={styles.dispatchReticleWrap}>
                  <View
                    style={[
                      styles.dispatchReticle,
                      scannerArmed && { borderColor: COLORS.emerald, backgroundColor: 'rgba(16,185,129,0.10)' },
                    ]}
                  />
                  <Text style={styles.reticleStatusText}>
                    {capturedScan
                      ? `Captured: ${capturedScan.code}`
                      : scannerArmed
                      ? 'SCANNING — Aim squarely at Tracking Barcode'
                      : 'PAUSED — Aim at barcode, then tap Scan below'}
                  </Text>
                </View>

                {scanBanner ? (
                  <View
                    style={[
                      styles.scanBannerPill,
                      {
                        backgroundColor:
                          scanBanner.tone === 'emerald'
                            ? COLORS.emerald
                            : scanBanner.tone === 'rose'
                            ? COLORS.rose
                            : COLORS.amber,
                      },
                    ]}
                  >
                    <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800', textAlign: 'center' }}>
                      {scanBanner.text}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.dispatchBottomPanel}>
                {capturedScan ? (
                  <View style={styles.previewConfirmBox}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.burgundy }}>
                        SCANNED BARCODE PREVIEW ({capturedScan.format || 'BARCODE'})
                      </Text>
                      <Pressable
                        onPress={() => {
                          setCapturedScan(null);
                          scanLockRef.current = false;
                          setScannerArmed(true);
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.orange }}>Rescan</Text>
                      </Pressable>
                    </View>
                    <Text style={{ fontSize: 17, fontWeight: '900', color: COLORS.charcoal, marginBottom: 10 }}>
                      {capturedScan.code}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Btn
                        title="Wrong Code / Retry"
                        variant="outline"
                        compact
                        onPress={() => {
                          setCapturedScan(null);
                          scanLockRef.current = false;
                          setScannerArmed(true);
                        }}
                        style={{ flex: 1 }}
                      />
                      <Btn
                        title="Confirm & Dispatch"
                        icon="send-outline"
                        variant="primary"
                        loading={scanDispatchMutation.isPending}
                        onPress={() => {
                          scanDispatchMutation.mutate({
                            code: capturedScan.code,
                            courier_partner: scanCourier,
                          });
                        }}
                        style={{ flex: 1 }}
                      />
                    </View>
                  </View>
                ) : (
                  <>
                    <View style={{ marginBottom: 12 }}>
                      <Btn
                        title={scannerArmed ? 'Stop Aiming (Cancel)' : 'Tap to Scan Aimed Barcode'}
                        icon={scannerArmed ? 'stop-circle-outline' : 'scan-outline'}
                        variant={scannerArmed ? 'danger' : 'orange'}
                        onPress={() => {
                          setScanBanner(null);
                          if (scannerArmed) {
                            setScannerArmed(false);
                            scanLockRef.current = false;
                          } else {
                            scanLockRef.current = false;
                            setCapturedScan(null);
                            setScannerArmed(true);
                          }
                        }}
                      />
                    </View>

                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Field
                          label="Courier"
                          value={scanCourier}
                          onChangeText={setScanCourier}
                          placeholder="Delhivery"
                        />
                      </View>
                      <View style={{ flex: 2 }}>
                        <Field
                          label="Or Enter Tracking / Order # Manually"
                          value={scanManualCode}
                          onChangeText={setScanManualCode}
                          placeholder="AWB or ORD..."
                        />
                      </View>
                    </View>
                    <Btn
                      title="Dispatch Entered Code"
                      icon="send-outline"
                      loading={scanDispatchMutation.isPending}
                      onPress={() => {
                        if (!scanManualCode.trim()) return;
                        scanDispatchMutation.mutate({
                          code: scanManualCode.trim(),
                          courier_partner: scanCourier,
                        });
                      }}
                    />
                  </>
                )}
              </View>
            </View>
          ) : (
            <ScrollView style={{ flex: 1, backgroundColor: COLORS.bg }} contentContainerStyle={{ padding: 16 }}>
              <Card style={{ backgroundColor: COLORS.orangeBg, borderColor: '#FED7AA' }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: COLORS.burgundy }}>
                  New Tracking Sticker: {scanMatchCode}
                </Text>
                <Text style={{ fontSize: 11, color: COLORS.charcoal, marginTop: 4 }}>
                  This tracking ID is not saved on any order yet. Tap the awaiting Packed/Confirmed order below to link it &amp; mark Shipped:
                </Text>
                <Btn
                  title="Cancel & Resume Camera"
                  variant="outline"
                  compact
                  onPress={() => {
                    setScanMatchCode(null);
                    setScanCandidates([]);
                    setCapturedScan(null);
                    scanLockRef.current = false;
                    setScannerArmed(false);
                  }}
                  style={{ marginTop: 10 }}
                />
              </Card>

              <Field
                label="Filter Awaiting Orders"
                value={scanMatchSearch}
                onChangeText={setScanMatchSearch}
                placeholder="Customer name, phone, city, ORD#..."
              />

              {scanCandidates
                .filter((c) => {
                  const q = scanMatchSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    c.order_number?.toLowerCase().includes(q) ||
                    c.customer_name?.toLowerCase().includes(q) ||
                    c.customer_phone?.toLowerCase().includes(q) ||
                    c.shipping_city?.toLowerCase().includes(q) ||
                    c.external_order_id?.toLowerCase().includes(q)
                  );
                })
                .map((c) => (
                  <Card
                    key={c.id}
                    onPress={() =>
                      scanDispatchMutation.mutate({
                        code: scanMatchCode,
                        order_id: c.id,
                        courier_partner: scanCourier,
                      })
                    }
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: COLORS.charcoal }}>{c.order_number}</Text>
                      <Badge label={String(c.status || '').toUpperCase()} tone={c.status === 'packed' ? 'orange' : 'indigo'} />
                    </View>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.burgundy, marginTop: 4 }}>
                      {c.customer_name} • {c.shipping_city} ({c.shipping_pincode})
                    </Text>
                    <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 2 }}>
                      {(c.items || []).map((i: any) => `${i.product_name} × ${i.quantity}`).join(', ')}
                    </Text>
                  </Card>
                ))}
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>

      {/* Import Flipkart Label & Invoice PDF Modal (Multi-SKU + SafeArea) */}
      <ScreenModal
        visible={fkPdfModalOpen}
        title="Import Flipkart Label & Invoice PDF"
        subtitle="Auto-parses 1-page Flipkart PDF & saves original Label + Invoice"
        onClose={() => setFkPdfModalOpen(false)}
      >
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
          <Btn
            title={fkPdfFile ? `Picked: ${fkPdfFile.name}` : 'Pick Flipkart PDF from Phone'}
            icon="document-attach-outline"
            variant="secondary"
            loading={fkPdfParsing}
            onPress={pickAndParseFlipkartPdf}
            style={{ marginBottom: 14 }}
          />

          {fkPdfFile && !fkPdfParsing ? (
            <>
              {fkExistingOrder ? (
                <Card style={{ backgroundColor: COLORS.amberBg, borderColor: '#FDE68A' }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: COLORS.amber }}>
                    OVERWRITE MATCH: {fkExistingOrder.order_number}
                  </Text>
                  <Text style={{ fontSize: 11, color: COLORS.charcoal, marginTop: 3 }}>
                    Saving will update this existing order and attach Flipkart’s Label &amp; Invoice PDFs cleanly.
                  </Text>
                  <Pressable
                    onPress={() => setFkReplaceItems((v) => !v)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}
                  >
                    <Ionicons
                      name={fkReplaceItems ? 'checkbox' : 'square-outline'}
                      size={18}
                      color={COLORS.burgundy}
                    />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.charcoal }}>
                      Overwrite SKU items too
                    </Text>
                  </Pressable>
                </Card>
              ) : null}

              <Card>
                <Field label="Flipkart Order ID (OD...)" value={fkExtOrderId} onChangeText={setFkExtOrderId} />
                <Field label="AWB / Tracking ID (FMPP...)" value={fkTracking} onChangeText={setFkTracking} />
                <Field label="Courier Partner" value={fkCourier} onChangeText={setFkCourier} />
                <Field label="Flipkart Invoice No" value={fkInvoiceNo} onChangeText={setFkInvoiceNo} />
                <Field label="Order Date (YYYY-MM-DD)" value={fkOrderDate} onChangeText={setFkOrderDate} placeholder="2026-12-29" />

                <SelectPickerField
                  label="Order Status"
                  value={fkOrderStatus}
                  options={[
                    { value: 'packed', label: 'Packed (RTD)' },
                    { value: 'shipped', label: 'Shipped (In Transit)' },
                    { value: 'delivered', label: 'Delivered (Past Order)' },
                    { value: 'confirmed', label: 'Confirmed' },
                  ]}
                  onSelect={(v) => setFkOrderStatus(v as any)}
                />
                <SelectPickerField
                  label="Payment Mode"
                  value={fkPaymentMethod}
                  options={[
                    { value: 'marketplace_prepaid', label: 'Flipkart Prepaid' },
                    { value: 'cod', label: 'Cash on Delivery (COD)' },
                  ]}
                  onSelect={(v) => setFkPaymentMethod(v as any)}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Field label="Grand Total (₹)" value={fkTotalAmount} onChangeText={setFkTotalAmount} keyboardType="numeric" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="FK Fee / Comm. (₹)" value={fkMarketplaceFee} onChangeText={setFkMarketplaceFee} keyboardType="numeric" />
                  </View>
                </View>
              </Card>

              <Card>
                <Text style={styles.sectionLbl}>Buyer &amp; Shipping Address</Text>
                <Field label="Customer Name" value={fkCustName} onChangeText={setFkCustName} />
                <Field label="Phone (If unmasked)" value={fkCustPhone} onChangeText={setFkCustPhone} keyboardType="phone-pad" />
                <Field label="Address" value={fkAddress} onChangeText={setFkAddress} />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Field label="City" value={fkCity} onChangeText={setFkCity} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="PIN Code" value={fkPincode} onChangeText={setFkPincode} keyboardType="numeric" />
                  </View>
                </View>
              </Card>

              <Card>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <Text style={[styles.sectionLbl, { marginBottom: 0 }]}>Product Variants / SKUs ({fkItems.length})</Text>
                  <Btn
                    title="+ SKU"
                    compact
                    variant="outline"
                    onPress={() =>
                      setFkItems((prev) => [
                        ...prev,
                        {
                          product_variant_id: variantOptions[0]?.value || '',
                          quantity: '1',
                          unit_price: variantOptions[0] ? String(variantOptions[0].price) : '',
                        },
                      ])
                    }
                  />
                </View>

                {fkItems.map((row, idx) => (
                  <View
                    key={idx}
                    style={{
                      paddingTop: idx > 0 ? 10 : 0,
                      marginTop: idx > 0 ? 8 : 0,
                      borderTopWidth: idx > 0 ? 1 : 0,
                      borderTopColor: '#F3F4F6',
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.muted }}>Item #{idx + 1}</Text>
                      {fkItems.length > 1 ? (
                        <Pressable onPress={() => setFkItems((prev) => prev.filter((_, i) => i !== idx))}>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.rose }}>Remove</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <SelectPickerField
                      label="Variant / SKU"
                      value={row.product_variant_id}
                      options={variantOptions}
                      onSelect={(v) => {
                        const m = variantOptions.find((o) => o.value === v);
                        setFkItems((prev) =>
                          prev.map((it, i) =>
                            i === idx
                              ? { ...it, product_variant_id: v, unit_price: m && !it.unit_price ? String(m.price) : it.unit_price }
                              : it
                          )
                        );
                      }}
                    />
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Field
                          label="Qty"
                          value={row.quantity}
                          onChangeText={(t) =>
                            setFkItems((prev) => prev.map((it, i) => (i === idx ? { ...it, quantity: t } : it)))
                          }
                          keyboardType="numeric"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Field
                          label="Unit Price (₹)"
                          value={row.unit_price}
                          onChangeText={(t) =>
                            setFkItems((prev) => prev.map((it, i) => (i === idx ? { ...it, unit_price: t } : it)))
                          }
                          keyboardType="numeric"
                        />
                      </View>
                    </View>
                  </View>
                ))}
              </Card>

              {fkRawText ? (
                <Card>
                  <Pressable onPress={() => setFkShowRawText((v) => !v)}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.burgundy }}>
                      {fkShowRawText ? 'Hide Extracted PDF Text ▲' : 'Inspect Raw Extracted PDF Text ▼'}
                    </Text>
                  </Pressable>
                  {fkShowRawText ? (
                    <Text style={{ fontSize: 10, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', color: COLORS.muted, marginTop: 8 }}>
                      {fkRawText}
                    </Text>
                  ) : null}
                </Card>
              ) : null}

              <Btn
                title={fkExistingOrder ? 'Overwrite Order & Save Flipkart PDFs' : 'Create Order & Save Flipkart PDFs'}
                icon="checkmark-circle-outline"
                variant="primary"
                loading={fkPdfSaving}
                onPress={handleCommitFlipkartPdf}
              />
            </>
          ) : null}
        </ScrollView>
      </ScreenModal>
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
    paddingBottom: 6,
  },
  quickActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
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
  ordCode: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.charcoal,
  },
  custName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.charcoal,
    marginTop: 5,
  },
  ordSub: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 2,
  },
  ordBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  ordAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.burgundy,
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
    marginBottom: 8,
    letterSpacing: 0.4,
  },
  lineItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  inlineCamBox: {
    height: 180,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#000',
    marginBottom: 12,
  },
  dispatchCamRoot: {
    flex: 1,
    backgroundColor: '#000',
  },
  dispatchCamHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 14,
    paddingBottom: 14,
    paddingHorizontal: 16,
    backgroundColor: '#111',
  },
  dispatchCameraWrap: {
    flex: 1,
    position: 'relative',
  },
  dispatchNoCam: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  dispatchReticleWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dispatchReticle: {
    width: 260,
    height: 150,
    borderWidth: 2,
    borderColor: COLORS.orange,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  scanBannerPill: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  dispatchBottomPanel: {
    backgroundColor: COLORS.white,
    padding: 16,
    paddingBottom: 24,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  webLoadingStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: COLORS.cream,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.creamBorder,
  },
  reticleStatusText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
    backgroundColor: 'rgba(0,0,0,0.72)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 12,
  },
  previewConfirmBox: {
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    borderRadius: 14,
    padding: 12,
  },
});
