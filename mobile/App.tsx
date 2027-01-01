import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import * as SplashScreen from 'expo-splash-screen';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import { LoginScreen } from './src/screens/LoginScreen';
import { BatchesScreen } from './src/screens/BatchesScreen';
import { InventoryScreen } from './src/screens/InventoryScreen';
import { RawMaterialsScreen } from './src/screens/RawMaterialsScreen';
import { OrdersScreen } from './src/screens/OrdersScreen';
import { ProductsScreen } from './src/screens/ProductsScreen';
import { Badge, Btn, Field } from './src/components/Ui';
import { AnimatedSplash } from './src/components/AnimatedSplash';
import { COLORS, resolveBrandIdentity } from './src/theme';
import { api, CachedBrandData, loadCachedBrand, saveCachedBrand } from './src/lib/api';

const BUNDLED_OROVA_LOGO = require('./assets/orova-logo.png');

SplashScreen.preventAutoHideAsync().catch(() => {});

type TabKey = 'batches' | 'inventory' | 'raw' | 'orders' | 'products';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 25_000,
    },
  },
});

const TABS: {
  key: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: 'batches', label: 'Batches', icon: 'flame-outline', activeIcon: 'flame' },
  { key: 'inventory', label: 'Inventory', icon: 'layers-outline', activeIcon: 'layers' },
  { key: 'raw', label: 'Materials', icon: 'leaf-outline', activeIcon: 'leaf' },
  { key: 'orders', label: 'Orders', icon: 'receipt-outline', activeIcon: 'receipt' },
  { key: 'products', label: 'Products', icon: 'cube-outline', activeIcon: 'cube' },
];

function formatShortElapsed(seconds: number) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function AdminPortalShell() {
  const { user, apiUrl, changeServerUrl, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>('batches');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [draftServerUrl, setDraftServerUrl] = useState(apiUrl);
  const [savingUrl, setSavingUrl] = useState(false);
  const [tickNow, setTickNow] = useState(Date.now());

  useEffect(() => {
    setDraftServerUrl(apiUrl);
  }, [apiUrl]);

  const settingsQuery = useQuery({
    queryKey: ['admin-settings', apiUrl],
    queryFn: async () => {
      const res = await api.get('/api/admin/settings');
      const data = res.data?.data ?? res.data ?? {};
      await saveCachedBrand(data);
      return data;
    },
    staleTime: 120_000,
  });

  const activeBatchQuery = useQuery({
    queryKey: ['batches', 'running', apiUrl],
    queryFn: async () => {
      const res = await api.get('/api/admin/batches', { params: { status: 'Running' } });
      return res.data?.data ?? res.data ?? [];
    },
    refetchInterval: 20_000,
  });

  const activeBatches = Array.isArray(activeBatchQuery.data) ? activeBatchQuery.data : [];
  const runningBatch = activeBatches.find((b: any) => b?.status === 'Running') || null;

  useEffect(() => {
    if (!runningBatch) return;
    const timer = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [runningBatch?.id]);

  const runningSeconds = runningBatch?.started_at
    ? Math.max(0, Math.floor((tickNow - new Date(runningBatch.started_at).getTime()) / 1000))
    : 0;

  const brand = resolveBrandIdentity(settingsQuery.data, apiUrl);

  const handleSaveServerUrl = async () => {
    if (!draftServerUrl.trim()) return;
    setSavingUrl(true);
    try {
      await changeServerUrl(draftServerUrl.trim());
      queryClient.invalidateQueries();
      setProfileModalOpen(false);
    } finally {
      setSavingUrl(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" />

      {/* Top Branded Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <Image
            source={brand.logoUrl ? { uri: brand.logoUrl } : BUNDLED_OROVA_LOGO}
            style={styles.brandLogo}
          />
          <View style={styles.brandCopy}>
            <Text style={styles.brandTitle} numberOfLines={1}>
              {brand.brandName}
            </Text>
            <Text style={styles.brandSubtitle} numberOfLines={1}>
              OROVA Foods • Operations
            </Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            onPress={() => setProfileModalOpen(true)}
            style={styles.avatarBtn}
            activeOpacity={0.8}
          >
            <Text style={styles.avatarText}>
              {(user?.name || 'AD')
                .split(' ')
                .map((p) => p[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Slim Live Dehydrator Strip (shown cleanly only while machine is running) */}
      {runningBatch ? (
        <TouchableOpacity
          onPress={() => setActiveTab('batches')}
          style={styles.liveDehydratorStrip}
          activeOpacity={0.85}
        >
          <View style={styles.liveDot} />
          <Text style={styles.dehydratorText} numberOfLines={1}>
            DEHYDRATOR-01 ACTIVE • {runningBatch.batch_code} • {formatShortElapsed(runningSeconds)}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={COLORS.rose} />
        </TouchableOpacity>
      ) : null}

      {/* Active Screen Body */}
      <View style={styles.body}>
        {activeTab === 'batches' ? <BatchesScreen /> : null}
        {activeTab === 'inventory' ? <InventoryScreen /> : null}
        {activeTab === 'raw' ? <RawMaterialsScreen /> : null}
        {activeTab === 'orders' ? <OrdersScreen /> : null}
        {activeTab === 'products' ? <ProductsScreen /> : null}
      </View>

      {/* Bottom Tab Navigation */}
      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={styles.tabItem}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.75}
            >
              <View style={[styles.tabIconWrap, active && styles.tabIconWrapActive]}>
                <Ionicons
                  name={active ? tab.activeIcon : tab.icon}
                  size={20}
                  color={active ? COLORS.white : COLORS.muted}
                />
              </View>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]} numberOfLines={1}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Profile / Server / Logout Modal */}
      <Modal
        visible={profileModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setProfileModalOpen(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Account & Server</Text>
              <TouchableOpacity onPress={() => setProfileModalOpen(false)}>
                <Ionicons name="close" size={22} color={COLORS.muted} />
              </TouchableOpacity>
            </View>

            <View style={styles.profileSummary}>
              <Text style={styles.profileName}>{user?.name}</Text>
              <Text style={styles.profileEmail}>{user?.email}</Text>
              <View style={styles.profileRoleRow}>
                <Badge label={(user?.role || 'admin').toUpperCase()} tone="burgundy" />
                <Badge label="Expo Admin Session" tone="emerald" />
              </View>
            </View>

            <Field
              label="Backend API URL"
              value={draftServerUrl}
              onChangeText={setDraftServerUrl}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              placeholder="https://orova-lu3n.onrender.com"
            />

            <View style={styles.modalActions}>
              <Btn
                title="Save URL"
                variant="secondary"
                onPress={handleSaveServerUrl}
                loading={savingUrl}
                style={styles.actionFlex}
              />
              <Btn
                title="Sign Out"
                variant="danger"
                icon="log-out-outline"
                onPress={async () => {
                  setProfileModalOpen(false);
                  await logout();
                  queryClient.clear();
                }}
                style={styles.actionFlex}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function RootRouter() {
  const { isLoading, token, user, apiUrl } = useAuth();
  const [splashDone, setSplashDone] = useState(false);
  const [brandCache, setBrandCache] = useState<CachedBrandData | null>(null);
  const [brandFetched, setBrandFetched] = useState(false);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;

    loadCachedBrand().then((cached) => {
      if (active && cached) setBrandCache(cached);
    });

    const softCap = setTimeout(() => {
      if (active) setBrandFetched(true);
    }, 2200);

    if (!isLoading) {
      api
        .get('/api/public/settings', { timeout: 6000 })
        .then((res) => {
          const payload = res.data?.data ?? res.data ?? {};
          if (active && payload && typeof payload === 'object') {
            setBrandCache(payload);
            saveCachedBrand(payload);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setBrandFetched(true);
        });
    }

    return () => {
      active = false;
      clearTimeout(softCap);
    };
  }, [isLoading, apiUrl]);

  const splashBrand = resolveBrandIdentity(brandCache || undefined, apiUrl);

  return (
    <View style={styles.rootWrap}>
      {!isLoading ? (token && user ? <AdminPortalShell /> : <LoginScreen />) : null}

      {!splashDone ? (
        <AnimatedSplash
          logoUrl={splashBrand.logoUrl}
          brandName={splashBrand.brandName}
          tagline={brandCache?.brand_tagline}
          readyToExit={!isLoading && brandFetched}
          onFinish={() => setSplashDone(true)}
        />
      ) : null}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RootRouter />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  rootWrap: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  splashContainer: {
    flex: 1,
    backgroundColor: COLORS.cream,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  splashText: {
    color: COLORS.burgundy,
    fontSize: 13,
    fontWeight: '700',
  },
  header: {
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  brandLogo: {
    width: 36,
    height: 36,
    borderRadius: 10,
    resizeMode: 'cover',
    backgroundColor: COLORS.cream,
  },
  brandBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBadgeText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '800',
  },
  brandCopy: {
    flex: 1,
  },
  brandTitle: {
    color: COLORS.charcoal,
    fontSize: 15,
    fontWeight: '800',
  },
  brandSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dehydratorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
  },
  liveDehydratorStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.roseBg,
    borderBottomWidth: 1,
    borderBottomColor: '#FECACA',
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.rose,
  },
  dehydratorText: {
    flex: 1,
    color: COLORS.rose,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  avatarBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: COLORS.burgundy,
    fontSize: 12,
    fontWeight: '800',
  },
  body: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 6,
    paddingBottom: 6,
    paddingHorizontal: 4,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabIconWrap: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
  },
  tabIconWrapActive: {
    backgroundColor: COLORS.burgundy,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
  },
  tabLabelActive: {
    color: COLORS.burgundy,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.charcoal,
  },
  profileSummary: {
    backgroundColor: COLORS.cream,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  profileName: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.charcoal,
  },
  profileEmail: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },
  profileRoleRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  actionFlex: {
    flex: 1,
  },
});
