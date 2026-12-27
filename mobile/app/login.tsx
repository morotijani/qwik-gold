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
import { AppButton, Card, InputField } from '../src/components/UI';
import { Colors, Radii } from '../src/theme';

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
      showToast('Signed in successfully', 'success');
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
      if (ok) {
        showToast('Connected! Server is reachable.', 'success');
      } else {
        showToast('Cannot reach server. Check IP, XAMPP Apache, & Windows Firewall (port 80).', 'error');
      }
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
      showToast('API server URL updated', 'success');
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
          <Card style={styles.card}>
            <View style={styles.brandWrap}>
              {logoUri && !logoError ? (
                <Image
                  source={{ uri: logoUri }}
                  style={styles.logoImg}
                  resizeMode="contain"
                  onError={() => setLogoError(true)}
                />
              ) : (
                <View style={styles.defaultEmblem}>
                  <MaterialIcons name="diamond" size={28} color={Colors.white} />
                </View>
              )}
              <Text style={styles.companyName}>{settings.company_name || 'Qwik Gold'}</Text>
              <Text style={styles.companyTagline}>
                {settings.company_tagline || 'Enterprise Ledger & Valuation'}
              </Text>
            </View>

            <InputField
              label="Username"
              placeholder="Enter username"
              autoCapitalize="none"
              autoCorrect={false}
              value={username}
              onChangeText={setUsername}
            />

            <View style={{ position: 'relative' }}>
              <InputField
                label="Password"
                placeholder="Enter password"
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
                  color={Colors.textMuted}
                />
              </TouchableOpacity>
            </View>

            <AppButton
              title="Sign In"
              icon="arrow-forward"
              onPress={handleSignIn}
              loading={loading}
              style={{ marginTop: 6 }}
            />

            <TouchableOpacity
              onPress={() => {
                setCustomUrl(apiUrl);
                setShowServerConfig((v) => !v);
              }}
              style={styles.serverToggle}
            >
              <MaterialIcons name="dns" size={15} color={Colors.textMuted} />
              <Text style={styles.serverToggleText}>
                Server: {apiUrl === DEFAULT_API_URL ? 'Live Production' : 'Custom Local/Dev'}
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
                    <Text style={styles.presetChipText}>Use Live Server</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.presetChip}
                    onPress={() => setCustomUrl(detectedLocalUrl || 'http://192.168.1.100/qwik-gold/api')}
                  >
                    <Text style={styles.presetChipText}>
                      {detectedLocalUrl ? 'Auto-Detect Local PC' : 'Local LAN Template'}
                    </Text>
                  </TouchableOpacity>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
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
                    icon="save"
                    compact
                    loading={savingUrl}
                    onPress={handleSaveServerUrl}
                    style={{ flex: 1.5 }}
                  />
                </View>
              </View>
            )}
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bgMain,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    padding: 24,
    borderRadius: 22,
  },
  brandWrap: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoImg: {
    height: 58,
    width: 160,
    marginBottom: 12,
  },
  defaultEmblem: {
    width: 54,
    height: 54,
    borderRadius: 15,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  companyName: {
    fontSize: 23,
    fontWeight: '800',
    color: Colors.textMain,
    letterSpacing: -0.3,
  },
  companyTagline: {
    fontSize: 13,
    color: Colors.textMuted,
    fontWeight: '500',
    marginTop: 4,
    textAlign: 'center',
  },
  eyeBtn: {
    position: 'absolute',
    right: 12,
    top: 34,
    padding: 4,
  },
  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18,
    paddingVertical: 8,
  },
  serverToggleText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  serverBox: {
    marginTop: 10,
    padding: 14,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgMain,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  presetChip: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  presetChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.primary,
  },
});
