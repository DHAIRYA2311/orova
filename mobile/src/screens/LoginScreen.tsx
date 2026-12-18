import React, { useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { api, saveCachedBrand } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { COLORS, extractApiError, resolveBrandIdentity } from '../theme';
import { Badge, Btn, Field } from '../components/Ui';

export function LoginScreen() {
  const { codeLogin, emailLogin, apiUrl, changeServerUrl } = useAuth();
  const [mode, setMode] = useState<'code' | 'email'>('code');
  const [accessCode, setAccessCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Server URL Switcher Modal
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [serverDraft, setServerDraft] = useState(apiUrl);

  const { data: settingsData } = useQuery({
    queryKey: ['mobile-public-settings', apiUrl],
    queryFn: async () => {
      const res = await api.get('/api/public/settings');
      const payload = res.data?.data ?? res.data ?? {};
      await saveCachedBrand(payload);
      return payload;
    },
    retry: 1,
  });

  const brand = resolveBrandIdentity(settingsData, apiUrl);

  const handleSubmit = async () => {
    setErrorMsg('');
    if (mode === 'code') {
      if (accessCode.trim().length < 4) {
        setErrorMsg('Please enter your Admin / Manager Access Code.');
        return;
      }
      setSubmitting(true);
      try {
        await codeLogin(accessCode.trim());
      } catch (err: any) {
        setErrorMsg(extractApiError(err, 'Invalid access code.'));
      } finally {
        setSubmitting(false);
      }
    } else {
      if (!email.trim() || !password) {
        setErrorMsg('Please enter email and password.');
        return;
      }
      setSubmitting(true);
      try {
        await emailLogin(email.trim(), password);
      } catch (err: any) {
        setErrorMsg(extractApiError(err, 'Invalid credentials.'));
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.root}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Top Brand Card */}
        <View style={styles.brandBanner}>
          {brand.logoUrl ? (
            <View style={styles.logoFrame}>
              <Image source={{ uri: brand.logoUrl }} style={styles.logoImg} resizeMode="contain" />
            </View>
          ) : (
            <View style={[styles.logoFrame, { backgroundColor: COLORS.burgundy }]}>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 22 }}>O.</Text>
            </View>
          )}
          <Text style={styles.brandTitle}>{brand.brandName} Admin App</Text>
          <Text style={styles.brandSub}>{brand.legalName}</Text>
          <View style={{ marginTop: 8 }}>
            <Badge label="ADMIN & MANAGER ACCESS ONLY" tone="burgundy" />
          </View>
        </View>

        {/* Login Form Card */}
        <View style={styles.authCard}>
          <Text style={styles.cardHeading}>
            {mode === 'code' ? 'Enter Personal Access Code' : 'Email & Password Sign In'}
          </Text>
          <Text style={styles.cardDesc}>
            {mode === 'code'
              ? 'Type your personal Admin or Manager code — no email or password required.'
              : 'Fallback sign-in using your OROVA Portal email and password.'}
          </Text>

          {errorMsg ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={16} color={COLORS.rose} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          {mode === 'code' ? (
            <View style={{ marginBottom: 14 }}>
              <Text style={styles.fieldLabel}>Personal Access Code</Text>
              <View style={styles.codeBox}>
                <Ionicons name="key-outline" size={18} color={COLORS.burgundy} />
                <TextInput
                  value={accessCode}
                  onChangeText={setAccessCode}
                  secureTextEntry={!showCode}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="Enter your 6+ char code"
                  placeholderTextColor={COLORS.subtle}
                  style={styles.codeInput}
                  onSubmitEditing={handleSubmit}
                  returnKeyType="go"
                />
                <Pressable onPress={() => setShowCode((v) => !v)} style={{ padding: 6 }}>
                  <Ionicons name={showCode ? 'eye-off-outline' : 'eye-outline'} size={18} color={COLORS.muted} />
                </Pressable>
              </View>
              <Text style={styles.codeTip}>
                Generate or update your code in Web Portal → Users &amp; Roles → Set App Code.
              </Text>
            </View>
          ) : (
            <>
              <Field
                label="Admin / Manager Email"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="admin@example.com"
              />
              <Field
                label="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="••••••••"
              />
            </>
          )}

          <Btn
            title={mode === 'code' ? 'Unlock Admin App' : 'Sign In'}
            icon={mode === 'code' ? 'lock-open-outline' : 'log-in-outline'}
            onPress={handleSubmit}
            loading={submitting}
          />

          <Pressable
            onPress={() => {
              setErrorMsg('');
              setMode((m) => (m === 'code' ? 'email' : 'code'));
            }}
            style={styles.switchLink}
          >
            <Text style={styles.switchLinkText}>
              {mode === 'code'
                ? 'First time setup? Sign in with Email & Password instead'
                : 'Back to Personal Access Code'}
            </Text>
          </Pressable>
        </View>

        {/* Server Endpoint Indicator */}
        <Pressable
          onPress={() => {
            setServerDraft(apiUrl);
            setServerModalOpen(true);
          }}
          style={styles.serverPill}
        >
          <Ionicons name="cloud-done-outline" size={14} color={COLORS.burgundy} />
          <Text style={styles.serverText} numberOfLines={1}>
            API: {apiUrl}
          </Text>
          <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.burgundy }}>Change</Text>
        </Pressable>
      </ScrollView>

      <Modal visible={serverModalOpen} transparent animationType="fade" onRequestClose={() => setServerModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.cardHeading}>Backend API URL</Text>
            <Text style={styles.cardDesc}>Default is your Render production backend. Use http://YOUR_PC_IP:8000 for local testing.</Text>
            <Field
              label="Server Base URL"
              value={serverDraft}
              onChangeText={setServerDraft}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="https://orova-lu3n.onrender.com"
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Btn title="Cancel" variant="outline" onPress={() => setServerModalOpen(false)} style={{ flex: 1 }} />
              <Btn
                title="Save URL"
                onPress={async () => {
                  const saved = await changeServerUrl(serverDraft);
                  setServerModalOpen(false);
                  Alert.alert('Server Updated', `Connected to ${saved}`);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  brandBanner: {
    alignItems: 'center',
    marginBottom: 22,
  },
  logoFrame: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    marginBottom: 12,
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.charcoal,
  },
  brandSub: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },
  authCard: {
    backgroundColor: COLORS.white,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  cardHeading: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.charcoal,
  },
  cardDesc: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 4,
    marginBottom: 16,
    lineHeight: 17,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.roseBg,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.rose,
    fontWeight: '600',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.charcoal,
    marginBottom: 6,
  },
  codeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.bg,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  codeInput: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 3,
    color: COLORS.charcoal,
    paddingVertical: 8,
  },
  codeTip: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 6,
  },
  switchLink: {
    marginTop: 14,
    alignItems: 'center',
    paddingVertical: 6,
  },
  switchLinkText: {
    fontSize: 12,
    color: COLORS.burgundy,
    fontWeight: '700',
  },
  serverPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  serverText: {
    fontSize: 11,
    color: COLORS.muted,
    maxWidth: 220,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 18,
  },
});
