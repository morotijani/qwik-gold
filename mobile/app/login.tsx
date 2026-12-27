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
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { api, DEFAULT_API_URL, getDetectedLocalApiUrl } from '../src/lib/api';
import { AppButton, InputField } from '../src/components/UI';
import { Colors, Fonts, Radii, Shadows } from '../src/theme';

export default function LoginScreen() {
  const { settings, apiUrl, login, updateApiUrl, showToast } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const [showServerConfig, setShowServerConfig] = useState(false);
  const [customUrl, setCustomUrl] = useState(apiUrl);
  const [savingUrl, setSavingUrl] = useState(false);
  const [testingUrl, setTestingUrl] = useState(false);
  const detectedLocalUrl = getDetectedLocalApiUrl();

  const logoUri = api.resolveAssetUrl(settings.company_logo);

  const handleSignIn = async () => {
    if (!username.trim() || !password) {
      showToast('Please enter username and password', 'error');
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
      setShowServerConfig(false);
    } catch (err: any) {
      showToast(err?.message || 'Could not update server URL', 'error');
    } finally {
      setSavingUrl(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.brandBlock}>
            {logoUri && !logoError ? (
              <View style={styles.logoFrame}>
                <Image
                  source={{ uri: logoUri }}
                  style={styles.logoImg}
                  resizeMode="contain"
                  onError={() => setLogoError(true)}
                />
              </View>
            ) : (
              <View style={styles.defaultEmblem}>
                <MaterialIcons name="diamond" size={30} color={Colors.white} />
              </View>
            )}
            <Text style={styles.companyName}>{settings.company_name || 'Qwik Gold'}</Text>
            <Text style={styles.companyTagline}>
              {settings.company_tagline || 'Precious Metals Ledger & Valuation'}
            </Text>
          </View>

          <View style={styles.formCard}>
            <Text style={styles.formTitle}>Sign in to continue</Text>

            <InputField
              label="Username"
              placeholder="Enter your username"
              autoCapitalize="none"
              autoCorrect={false}
              value={username}
              onChangeText={setUsername}
            />

            <View style={{ position: 'relative' }}>
              <InputField
                label="Password"
                placeholder="Enter your password"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={handleSignIn}
              />
              <TouchableOpacity
                onPress={() => setShowPassword((v) => !v)}
                style={styles.eyeBtn}
                hitSlop={10}
              >
                <MaterialIcons
                  name={showPassword ? 'visibility-off' : 'visibility'}
                  size={20}
                  color={Colors.textLight}
                />
              </TouchableOpacity>
            </View>

            <AppButton
              title="Sign In"
              icon="arrow-forward"
              onPress={handleSignIn}
              loading={loading}
              style={{ marginTop: 8 }}
            />
          </View>

          {/* Subtle Server Switcher */}
          <TouchableOpacity
            onPress={() => {
              setCustomUrl(apiUrl);
              setShowServerConfig((v) => !v);
            }}
            style={styles.serverPill}
            activeOpacity={0.75}
          >
            <View
              style={[
                styles.statusDot,
                { backgroundColor: apiUrl === DEFAULT_API_URL ? Colors.success : Colors.goldBright },
              ]}
            />
            <Text style={styles.serverPillText}>
              {apiUrl === DEFAULT_API_URL ? 'Live Production Server' : 'Custom Local / Dev Server'}
            </Text>
            <MaterialIcons
              name={showServerConfig ? 'expand-less' : 'expand-more'}
              size={18}
              color={Colors.textMuted}
            />
          </TouchableOpacity>

          {showServerConfig && (
            <View style={styles.serverBox}>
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
                  style={styles.presetChip}
                  onPress={() => setCustomUrl(DEFAULT_API_URL)}
                >
                  <Text style={styles.presetChipText}>Live Server</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.presetChip}
                  onPress={() => setCustomUrl(detectedLocalUrl || 'http://192.168.1.100/qwik-gold/api')}
                >
                  <Text style={styles.presetChipText}>
                    {detectedLocalUrl ? 'Auto-Detect PC' : 'Local LAN'}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <AppButton
                  title="Test"
                  icon="wifi"
                  variant="outline"
                  compact
                  loading={testingUrl}
                  onPress={handleTestServerUrl}
                  style={{ flex: 1 }}
                />
                <AppButton
                  title="Save URL"
                  icon="check"
                  compact
                  loading={savingUrl}
                  onPress={handleSaveServerUrl}
                  style={{ flex: 1.5 }}
                />
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bgMain },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  brandBlock: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoFrame: {
    height: 68,
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    ...Shadows.card,
  },
  logoImg: { height: 48, width: 150 },
  defaultEmblem: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: Colors.bgDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    ...Shadows.elevated,
  },
  companyName: {
    fontFamily: Fonts.displayBold,
    fontSize: 26,
    color: Colors.textMain,
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  companyTagline: {
    fontFamily: Fonts.regular,
    fontSize: 14,
    color: Colors.textMuted,
    marginTop: 6,
    textAlign: 'center',
  },
  formCard: {
    backgroundColor: Colors.white,
    borderRadius: Radii.xl,
    padding: 24,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.elevated,
  },
  formTitle: {
    fontFamily: Fonts.displaySemi,
    fontSize: 18,
    color: Colors.textMain,
    marginBottom: 20,
  },
  eyeBtn: {
    position: 'absolute',
    right: 14,
    top: 38,
    padding: 4,
  },
  serverPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 8,
    marginTop: 22,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  serverPillText: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: Colors.textSecondary,
  },
  serverBox: {
    marginTop: 14,
    padding: 18,
    borderRadius: Radii.lg,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.card,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
    flexWrap: 'wrap',
  },
  presetChip: {
    backgroundColor: Colors.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
  },
  presetChipText: {
    fontFamily: Fonts.semi,
    fontSize: 12,
    color: Colors.primary,
  },
});
