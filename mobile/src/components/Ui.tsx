import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { COLORS } from '../theme';

export function Card({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
}) {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.92 }, style]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Badge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'burgundy' | 'cream' | 'emerald' | 'amber' | 'rose' | 'orange' | 'indigo' | 'neutral';
}) {
  const palette: Record<string, { bg: string; text: string; border?: string }> = {
    burgundy: { bg: '#F5EFE5', text: COLORS.burgundy, border: COLORS.creamBorder },
    cream: { bg: COLORS.cream, text: COLORS.charcoal, border: COLORS.creamBorder },
    emerald: { bg: COLORS.emeraldBg, text: COLORS.emerald, border: '#A7F3D0' },
    amber: { bg: COLORS.amberBg, text: COLORS.amber, border: '#FDE68A' },
    rose: { bg: COLORS.roseBg, text: COLORS.rose, border: '#FECACA' },
    orange: { bg: COLORS.orangeBg, text: COLORS.orange, border: '#FED7AA' },
    indigo: { bg: COLORS.indigoBg, text: COLORS.indigo, border: '#C7D2FE' },
    neutral: { bg: '#F3F4F6', text: '#4B5563', border: '#E5E7EB' },
  };
  const c = palette[tone] || palette.neutral;
  return (
    <View style={[styles.badge, { backgroundColor: c.bg, borderColor: c.border || c.bg }]}>
      <Text style={[styles.badgeText, { color: c.text }]}>{label}</Text>
    </View>
  );
}

export function Btn({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  compact = false,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'orange' | 'danger' | 'outline';
  icon?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  style?: ViewStyle;
}) {
  const bgMap: Record<string, string> = {
    primary: COLORS.burgundy,
    secondary: COLORS.charcoal,
    orange: COLORS.orange,
    danger: COLORS.rose,
    outline: COLORS.white,
  };
  const isOutline = variant === 'outline';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        compact && styles.btnCompact,
        {
          backgroundColor: bgMap[variant],
          borderColor: isOutline ? COLORS.border : bgMap[variant],
          borderWidth: 1,
          opacity: disabled || loading ? 0.55 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={isOutline ? COLORS.burgundy : COLORS.white} />
      ) : (
        <>
          {icon && (
            <Ionicons
              name={icon}
              size={compact ? 14 : 16}
              color={isOutline ? COLORS.charcoal : COLORS.white}
            />
          )}
          <Text
            style={[
              styles.btnText,
              compact && { fontSize: 12 },
              { color: isOutline ? COLORS.charcoal : COLORS.white },
            ]}
          >
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  required,
  hint,
  style,
  ...rest
}: TextInputProps & {
  label?: string;
  required?: boolean;
  hint?: string;
}) {
  return (
    <View style={{ marginBottom: 12 }}>
      {label && (
        <Text style={styles.fieldLabel}>
          {label} {required ? <Text style={{ color: COLORS.rose }}>*</Text> : null}
        </Text>
      )}
      <TextInput
        placeholderTextColor={COLORS.subtle}
        style={[styles.input, rest.multiline && { minHeight: 74, textAlignVertical: 'top' }, style]}
        {...rest}
      />
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

export function MetricBox({
  label,
  value,
  sublabel,
  accent = COLORS.charcoal,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  accent?: string;
}) {
  return (
    <View style={styles.metricBox}>
      <Text style={styles.metricLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.metricValue, { color: accent }]} numberOfLines={1}>
        {value}
      </Text>
      {sublabel ? (
        <Text style={styles.metricSub} numberOfLines={1}>
          {sublabel}
        </Text>
      ) : null}
    </View>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  subtitle?: string;
}

export function SelectPickerField({
  label,
  required,
  placeholder = 'Choose option...',
  value,
  options,
  onSelect,
  loading = false,
}: {
  label?: string;
  required?: boolean;
  placeholder?: string;
  value: string;
  options: SelectOption[];
  onSelect: (val: string) => void;
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');

  const selected = useMemo(
    () => options.find((o) => String(o.value) === String(value)),
    [options, value]
  );

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(term) ||
        (o.subtitle && o.subtitle.toLowerCase().includes(term))
    );
  }, [options, q]);

  return (
    <View style={{ marginBottom: 12 }}>
      {label && (
        <Text style={styles.fieldLabel}>
          {label} {required ? <Text style={{ color: COLORS.rose }}>*</Text> : null}
        </Text>
      )}
      <Pressable
        onPress={() => {
          setQ('');
          setOpen((prev) => !prev);
        }}
        style={[styles.selectTrigger, open && { borderColor: COLORS.burgundy }]}
      >
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text
            style={[styles.selectText, !selected && { color: COLORS.subtle }]}
            numberOfLines={1}
          >
            {selected ? selected.label : placeholder}
          </Text>
          {selected?.subtitle ? (
            <Text style={styles.selectSub} numberOfLines={1}>
              {selected.subtitle}
            </Text>
          ) : null}
        </View>
        {loading ? (
          <ActivityIndicator size="small" color={COLORS.burgundy} />
        ) : (
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.muted} />
        )}
      </Pressable>

      {open ? (
        <View style={styles.inlineDropdown}>
          {options.length > 5 ? (
            <View style={styles.inlineSearchBar}>
              <Ionicons name="search" size={15} color={COLORS.subtle} />
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder="Filter options..."
                placeholderTextColor={COLORS.subtle}
                style={styles.searchInput}
              />
            </View>
          ) : null}
          <ScrollView nestedScrollEnabled style={{ maxHeight: 220 }} keyboardShouldPersistTaps="handled">
            {filtered.length === 0 ? (
              <Text style={{ textAlign: 'center', color: COLORS.muted, paddingVertical: 18, fontSize: 12 }}>
                No matching items found.
              </Text>
            ) : (
              filtered.map((item) => {
                const isSelected = String(item.value) === String(value);
                return (
                  <Pressable
                    key={String(item.value)}
                    onPress={() => {
                      onSelect(item.value);
                      setOpen(false);
                    }}
                    style={[styles.optionRow, isSelected && { backgroundColor: COLORS.cream }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.optionLabel,
                          isSelected && { color: COLORS.burgundy, fontWeight: '700' },
                        ]}
                      >
                        {item.label}
                      </Text>
                      {item.subtitle ? <Text style={styles.optionSub}>{item.subtitle}</Text> : null}
                    </View>
                    {isSelected ? <Ionicons name="checkmark-circle" size={18} color={COLORS.burgundy} /> : null}
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

export function BarcodeScannerModal({
  visible,
  title = 'Scan Barcode or QR Code',
  onClose,
  onScanned,
}: {
  visible: boolean;
  title?: string;
  onClose: () => void;
  onScanned: (value: string) => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [locked, setLocked] = useState(false);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }} edges={['top', 'bottom']}>
        <View style={styles.scannerHeader}>
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>{title}</Text>
          <Pressable
            onPress={() => {
              setLocked(false);
              onClose();
            }}
            style={{ padding: 6 }}
          >
            <Ionicons name="close" size={26} color="#fff" />
          </Pressable>
        </View>

        {!permission ? (
          <View style={styles.scannerCenter}>
            <ActivityIndicator size="large" color={COLORS.orange} />
          </View>
        ) : !permission.granted ? (
          <View style={styles.scannerCenter}>
            <Ionicons name="camera-outline" size={44} color="#fff" />
            <Text style={{ color: '#fff', textAlign: 'center', marginVertical: 12, paddingHorizontal: 24 }}>
              Camera permission is needed to scan pouch SKU barcodes and batch/order QR codes.
            </Text>
            <Btn title="Grant Camera Access" onPress={requestPermission} variant="orange" />
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              onBarcodeScanned={({ data }) => {
                if (locked || !data) return;
                setLocked(true);
                onScanned(data);
                setTimeout(() => setLocked(false), 1500);
              }}
            />
            <View style={styles.scannerFrameOverlay}>
              <View style={styles.scannerReticle} />
              <Text style={styles.scannerHint}>Point camera at SKU barcode or OROVA QR code</Text>
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

/**
 * Shared SafeArea + KeyboardAvoiding full-screen sheet modal so every screen avoids notches & keyboard overlap.
 */
export function ScreenModal({
  visible,
  title,
  subtitle,
  onClose,
  headerRight,
  children,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <View style={styles.screenModalHeader}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.screenModalTitle} numberOfLines={1}>
                {title}
              </Text>
              {subtitle ? (
                <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 1 }} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {headerRight}
              <Pressable onPress={onClose} style={{ padding: 4 }}>
                <Ionicons name="close" size={24} color={COLORS.charcoal} />
              </Pressable>
            </View>
          </View>
          {children}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

export function EmptyState({
  icon,
  title,
  subtitle,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={styles.emptyWrap}>
      <Ionicons name={icon} size={36} color={COLORS.subtle} />
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySub}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 10,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  btnCompact: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  btnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.charcoal,
    marginBottom: 5,
  },
  fieldHint: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 4,
  },
  input: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.charcoal,
  },
  metricBox: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    padding: 10,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: COLORS.muted,
    letterSpacing: 0.4,
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 3,
  },
  metricSub: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 2,
  },
  selectTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  selectText: {
    fontSize: 13,
    color: COLORS.charcoal,
    fontWeight: '600',
  },
  selectSub: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 1,
  },
  inlineDropdown: {
    marginTop: 6,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.burgundy,
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  inlineSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheetBox: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '78%',
    paddingBottom: 24,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  sheetTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.charcoal,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: COLORS.charcoal,
    padding: 0,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  optionLabel: {
    fontSize: 14,
    color: COLORS.charcoal,
    fontWeight: '500',
  },
  optionSub: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 2,
  },
  scannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 14,
    paddingBottom: 14,
    paddingHorizontal: 18,
    backgroundColor: '#111',
  },
  screenModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  screenModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.charcoal,
  },
  scannerCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  scannerFrameOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scannerReticle: {
    width: 240,
    height: 160,
    borderWidth: 2,
    borderColor: COLORS.orange,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  scannerHint: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 14,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 44,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.charcoal,
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 4,
    textAlign: 'center',
  },
});
