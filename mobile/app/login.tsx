// app/login.tsx
import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { api, DEFAULT_API_URL, getDetectedLocalApiUrl } from '../src/lib/api';
import { AppButton, InputField, SheetModal } from '../src/components/UI';
import { Colors, Fonts, Radii, Shadows } from '../src/theme';

const WHITE_EMBLEM = require('../assets/images/splash-emblem-white.png');

export default function LoginScreen() {
  const { settings, apiUrl, login, updateApiUrl, showToast } = useApp();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const [serverModal, setServerModal] = useState(false);
  const [customUrl, setCustomUrl] = useState(apiUrl);
  const [savingUrl, setSavingUrl] = useState(false);
  const [testingUrl, setTestingUrl] = useState(false);
  const detectedLocalUrl = getDetectedLocalApiUrl();

  const isCustomLogo =
    Boolean(settings.company_logo) &&
    settings.company_logo !== 'assets/img/logo.png' &&
    settings.company_logo !== 'assets/img/icon-512x512.png';
  const logoUri = isCustomLogo ? api.resolveAssetUrl(settings.company_logo) : null;
  const isProd = apiUrl === DEFAULT_API_URL;

  const handleBackToCalculator = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/welcome');
    }
  };

  const handleSignIn = async () => {
    if (!username.trim() || !password) {
      showToast('Please enter your username and password', 'error');
      return;
    }
    setLoading(true);
    try {
      await login(username, password);
      showToast('Welcome back!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Sign in failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleTestServerUrl = async () => {
    if (!customUrl.trim()) return;
    setTestingUrl(true);
    try {
      const ok = await api.testConnection(customUrl.trim());
      showToast(
        ok
          ? 'Connected! Server is reachable.'
          : 'Cannot reach server. Check IP, XAMPP Apache, & Firewall.',
        ok ? 'success' : 'error'
      );
    } finally {
      setTestingUrl(false);
    }
  };

  const handleSaveServerUrl = async () => {
    if (!customUrl.trim()) return;
    setSavingUrl(true);
    try {
      await updateApiUrl(customUrl.trim());
      setLogoError(false);
      showToast('Server URL saved', 'success');
      setServerModal(false);
    } catch (err: any) {
      showToast(err?.message || 'Could not update server URL', 'error');
    } finally {
      setSavingUrl(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Ultra-clean top bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={handleBackToCalculator}
          style={styles.backCircle}
          hitSlop={8}
        >
          <MaterialIcons name="arrow-back" size={20} color={Colors.textMain} />
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => {
            setCustomUrl(apiUrl);
            setServerModal(true);
          }}
          style={styles.serverChip}
        >
          <View
            style={[
              styles.statusDot,
              { backgroundColor: isProd ? Colors.success : Colors.goldBright },
            ]}
          />
          <Text style={styles.serverChipText}>{isProd ? 'Production' : 'Local Server'}</Text>
          <MaterialIcons name="tune" size={15} color={Colors.textMuted} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Minimalist PayPal-style Brand Header */}
          <View style={styles.brandBlock}>
            {logoUri && !logoError ? (
              <View style={styles.customLogoFrame}>
                <Image
                  source={{ uri: logoUri }}
                  style={styles.customLogoImg}
                  resizeMode="contain"
                  onError={() => setLogoError(true)}
                />
              </View>
            ) : (
              <View style={styles.cobaltEmblem}>
                <Image source={WHITE_EMBLEM} style={styles.emblemImg} resizeMode="contain" />
              </View>
            )}

            <Text style={styles.heading}>Log in</Text>
            <Text style={styles.subheading}>
              {settings.company_name || 'Qwik Gold'}
              {settings.company_tagline ? ` · ${settings.company_tagline}` : ''}
            </Text>
          </View>

          {/* Direct-on-Canvas Spacious Form (PayPal clean white aesthetic) */}
          <View style={styles.formBlock}>
            <InputField
              label="Username"
              placeholder="Enter your username"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              value={username}
              onChangeText={setUsername}
            />

            <InputField
              label="Password"
              placeholder="Enter your password"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              returnKeyType="done"
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={handleSignIn}
              rightElement={
                <TouchableOpacity
                  onPress={() => setShowPassword((v) => !v)}
                  hitSlop={10}
                  style={styles.showToggle}
                >
                  <Text style={styles.showToggleText}>{showPassword ? 'Hide' : 'Show'}</Text>
                </TouchableOpacity>
              }
            />

            <View style={styles.actionsBlock}>
              <AppButton
                title="Log In"
                variant="primary"
                onPress={handleSignIn}
                loading={loading}
              />

              <AppButton
                title="Back to Gold Calculator"
                variant="ghost"
                onPress={handleBackToCalculator}
              />
            </View>
          </View>

          {/* Subtle Footer */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>Powered by Mukhlisfarhan Farhan Trading</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Clean Server Switcher Sheet */}
      <SheetModal
        visible={serverModal}
        title="API Server Connection"
        onClose={() => setServerModal(false)}
      >
        <Text style={styles.modalHint}>
          Connect to the live production server or your local XAMPP development server over Wi-Fi.
        </Text>

        <InputField
          label="API Base URL"
          placeholder="https://gold.mukhlisfarhantrading.com/api"
          autoCapitalize="none"
          autoCorrect={false}
          value={customUrl}
          onChangeText={setCustomUrl}
        />

        <View style={styles.presetRow}>
          <TouchableOpacity
            activeOpacity={0.78}
            style={[styles.presetChip, customUrl === DEFAULT_API_URL && styles.presetChipActive]}
            onPress={() => setCustomUrl(DEFAULT_API_URL)}
          >
            <Text
              style={[
                styles.presetChipText,
                customUrl === DEFAULT_API_URL && styles.presetChipTextActive,
              ]}
            >
              Live Production
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.78}
            style={styles.presetChip}
            onPress={() => setCustomUrl(detectedLocalUrl || 'http://192.168.1.100/qwik-gold/api')}
          >
            <Text style={styles.presetChipText}>
              {detectedLocalUrl ? 'Auto-Detect Local PC' : 'Local XAMPP LAN'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.modalBtnRow}>
          <AppButton
            title="Test"
            icon="wifi"
            variant="ghost"
            loading={testingUrl}
            onPress={handleTestServerUrl}
            style={{ flex: 1 }}
          />
          <AppButton
            title="Save Server"
            icon="check"
            variant="primary"
            loading={savingUrl}
            onPress={handleSaveServerUrl}
            style={{ flex: 1.4 }}
          />
        </View>
      </SheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 8,
  },
  backCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serverChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: Colors.bgSubtle,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radii.pill,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  serverChipText: {
    fontFamily: Fonts.semi,
    fontSize: 12.5,
    color: Colors.textSecondary,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 26,
    paddingTop: 22,
    paddingBottom: 32,
    justifyContent: 'space-between',
  },
  brandBlock: {
    alignItems: 'flex-start',
    marginBottom: 32,
  },
  cobaltEmblem: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: Colors.cobalt,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
    ...Shadows.floating,
  },
  emblemImg: {
    width: 38,
    height: 38,
  },
  customLogoFrame: {
    height: 58,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: Colors.bgMain,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  customLogoImg: {
    height: 40,
    width: 130,
  },
  heading: {
    fontFamily: Fonts.displayBold,
    fontSize: 32,
    color: Colors.textMain,
    letterSpacing: -0.9,
  },
  subheading: {
    fontFamily: Fonts.regular,
    fontSize: 15,
    color: Colors.textMuted,
    marginTop: 6,
    lineHeight: 22,
  },
  formBlock: {
    flex: 1,
  },
  showToggle: {
    paddingLeft: 10,
    paddingVertical: 6,
  },
  showToggleText: {
    fontFamily: Fonts.bold,
    fontSize: 14,
    color: Colors.primary,
  },
  actionsBlock: {
    gap: 12,
    marginTop: 14,
  },
  footer: {
    alignItems: 'center',
    paddingTop: 36,
  },
  footerText: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: Colors.textLight,
  },
  modalHint: {
    fontFamily: Fonts.regular,
    fontSize: 13.5,
    color: Colors.textMuted,
    lineHeight: 20,
    marginBottom: 18,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
    marginBottom: 20,
  },
  presetChip: {
    backgroundColor: Colors.bgSubtle,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radii.pill,
  },
  presetChipActive: {
    backgroundColor: Colors.primarySoft,
  },
  presetChipText: {
    fontFamily: Fonts.semi,
    fontSize: 13,
    color: Colors.textMain,
  },
  presetChipTextActive: {
    color: Colors.cobalt,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
