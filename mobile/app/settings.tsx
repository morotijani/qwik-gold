// app/settings.tsx
import React, { useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { api, DEFAULT_API_URL, getDetectedLocalApiUrl } from '../src/lib/api';
import { calculateRefinedGold } from '../src/lib/goldMath';
import { formatGHS } from '../src/lib/format';
import { AppButton, Badge, Card, InputField, SegmentedControl } from '../src/components/UI';
import { Colors, Fonts, Radii } from '../src/theme';
import { CalculationFormula, SystemSettings } from '../src/types';

export default function SettingsScreen() {
  const { settings, apiUrl, isAdmin, applySettings, updateApiUrl, showToast } = useApp();

  const [tab, setTab] = useState<'company' | 'valuation' | 'server'>('valuation');
  const [saving, setSaving] = useState(false);

  // Company profile form
  const [companyName, setCompanyName] = useState(settings.company_name || 'Qwik Gold');
  const [tagline, setTagline] = useState(settings.company_tagline || '');
  const [phone, setPhone] = useState(settings.company_phone || '');
  const [email, setEmail] = useState(settings.company_email || '');
  const [address, setAddress] = useState(settings.company_address || '');
  const [website, setWebsite] = useState(settings.company_website || '');
  const [currency, setCurrency] = useState(settings.company_currency || 'GHS');
  const [footer, setFooter] = useState(settings.company_receipt_footer || '');
  const [logoPath, setLogoPath] = useState(settings.company_logo || 'assets/img/logo.png');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Valuation settings + sandbox
  const [formula, setFormula] = useState<CalculationFormula>(settings.calculation_formula || 'mayrocy');
  const [discount, setDiscount] = useState(String(settings.purity_discount_percent ?? 0.7));
  const [sbGrams, setSbGrams] = useState('32.59');
  const [sbVol, setSbVol] = useState('1.77');
  const [sbPrice, setSbPrice] = useState('11517');

  // Server URL
  const [serverInput, setServerInput] = useState(apiUrl);
  const [testingServer, setTestingServer] = useState(false);
  const detectedLocalUrl = getDetectedLocalApiUrl();

  const sandbox = useMemo(
    () =>
      calculateRefinedGold({
        grams: sbGrams,
        volume: sbVol,
        pricePerPound: sbPrice,
        discountPercent: parseFloat(discount) || 0,
        formula,
      }),
    [sbGrams, sbVol, sbPrice, discount, formula]
  );

  const handlePickLogo = async () => {
    if (!isAdmin) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return showToast('Gallery permission is required to upload logo', 'error');

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.85,
      base64: true,
    });
    if (picked.canceled || !picked.assets?.[0]) return;
    const asset = picked.assets[0];
    if (!asset.base64) return showToast('Could not read image data', 'error');

    setUploadingLogo(true);
    try {
      const mime = asset.mimeType || 'image/png';
      const dataUrl = `data:${mime};base64,${asset.base64}`;
      const res = await api.post<{ logo_url: string; settings: SystemSettings }>('/settings/upload_logo.php', {
        logo_base64: dataUrl,
      });
      setLogoPath(res.logo_url);
      await applySettings(res.settings || { company_logo: res.logo_url });
      showToast('Company logo updated!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Logo upload failed', 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveCompany = async () => {
    if (!companyName.trim()) return showToast('Company Name is required', 'error');
    setSaving(true);
    try {
      const updated = await api.post<SystemSettings>('/settings/update.php', {
        company_name: companyName.trim(),
        company_tagline: tagline.trim(),
        company_phone: phone.trim(),
        company_email: email.trim(),
        company_address: address.trim(),
        company_website: website.trim(),
        company_currency: currency.trim() || 'GHS',
        company_receipt_footer: footer.trim(),
        company_logo: logoPath,
      });
      await applySettings(updated);
      showToast('Company profile saved!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveValuation = async () => {
    const disc = parseFloat(discount);
    if (isNaN(disc) || disc < 0 || disc > 50) return showToast('Discount must be between 0% and 50%', 'error');
    setSaving(true);
    try {
      const updated = await api.post<SystemSettings>('/settings/update.php', {
        purity_discount_percent: disc,
        calculation_formula: formula,
      });
      await applySettings(updated);
      showToast(`Valuation saved (${formula === 'mayrocy' ? 'Mayrocy' : 'NWDGC'} · ${disc.toFixed(2)}%)`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveServer = async () => {
    if (!serverInput.trim()) return;
    setSaving(true);
    try {
      await updateApiUrl(serverInput.trim());
      showToast('API server URL saved & synced', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not save server URL', 'error');
    } finally {
      setSaving(false);
    }
  };

  const logoUri = api.resolveAssetUrl(logoPath);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { label: 'Valuation', value: 'valuation' },
          { label: 'Company', value: 'company' },
          { label: 'Server', value: 'server' },
        ]}
      />

      {tab === 'valuation' && (
        <>
          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Refined Gold Purity Discount</Text>
            <Text style={styles.cardSub}>Select the calculation standard and buyer purity deduction.</Text>

            <TouchableOpacity
              activeOpacity={0.8}
              disabled={!isAdmin}
              onPress={() => setFormula('mayrocy')}
              style={[styles.formulaCard, formula === 'mayrocy' && styles.formulaCardActive]}
            >
              <View style={styles.formulaTop}>
                <View style={styles.formulaTitleRow}>
                  <MaterialIcons
                    name={formula === 'mayrocy' ? 'radio-button-checked' : 'radio-button-unchecked'}
                    size={20}
                    color={formula === 'mayrocy' ? Colors.primary : Colors.textLight}
                  />
                  <Text style={styles.formulaName}>Mayrocy Standard</Text>
                </View>
                <Badge label="Default" color={Colors.success} bg={Colors.successSoft} />
              </View>
              <Text style={styles.formulaDesc}>
                Subtracts discount directly from Purity % (rawPurity − 0.7%), rounds display density to 2dp, and
                computes Karat & GH₵/lb from adjusted purity.
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              disabled={!isAdmin}
              onPress={() => setFormula('nwdgc')}
              style={[styles.formulaCard, formula === 'nwdgc' && styles.formulaCardActive]}
            >
              <View style={styles.formulaTop}>
                <View style={styles.formulaTitleRow}>
                  <MaterialIcons
                    name={formula === 'nwdgc' ? 'radio-button-checked' : 'radio-button-unchecked'}
                    size={20}
                    color={formula === 'nwdgc' ? Colors.primary : Colors.textLight}
                  />
                  <Text style={styles.formulaName}>NWDGC Legacy</Text>
                </View>
                <Badge label="Legacy" color={Colors.textMuted} bg={Colors.bgSubtle} />
              </View>
              <Text style={styles.formulaDesc}>
                Truncates density to 2dp and applies multiplicative discount on raw karat (rawKarat × (1 − 0.7%)).
              </Text>
            </TouchableOpacity>

            <InputField
              label="Purity Discount Rate"
              keyboardType="decimal-pad"
              value={discount}
              onChangeText={setDiscount}
              editable={isAdmin}
              suffix="%"
              containerStyle={{ marginTop: 18 }}
            />

            {isAdmin && (
              <>
                <View style={styles.presetRow}>
                  {[0, 0.5, 0.7, 1.0].map((v) => {
                    const isDefault = v === 0.7;
                    return (
                      <TouchableOpacity
                        key={v}
                        activeOpacity={0.78}
                        onPress={() => setDiscount(v.toFixed(2))}
                        style={[styles.presetBtn, isDefault && styles.presetBtnHighlight]}
                      >
                        <Text style={[styles.presetText, isDefault && { color: Colors.success }]}>
                          {isDefault ? '★ 0.70%' : `${v.toFixed(2)}%`}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <AppButton
                  title="Save Valuation Setting"
                  icon="save"
                  loading={saving}
                  onPress={handleSaveValuation}
                  style={{ marginTop: 18 }}
                />
              </>
            )}
          </Card>

          {/* Live Sandbox */}
          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Live Calculation Sandbox</Text>
            <Text style={styles.cardSub}>Preview payouts before saving valuation changes.</Text>

            <View style={styles.sbInputsRow}>
              <InputField
                label="Weight (g)"
                keyboardType="decimal-pad"
                value={sbGrams}
                onChangeText={setSbGrams}
                containerStyle={{ flex: 1 }}
              />
              <InputField
                label="Water"
                keyboardType="decimal-pad"
                value={sbVol}
                onChangeText={setSbVol}
                containerStyle={{ flex: 1 }}
              />
              <InputField
                label="23kt Price"
                keyboardType="decimal-pad"
                value={sbPrice}
                onChangeText={setSbPrice}
                containerStyle={{ flex: 1.25 }}
              />
            </View>

            <View style={styles.sandboxOut}>
              <Text style={styles.sbLabel}>
                Payable Amount · {formula === 'mayrocy' ? 'Mayrocy Standard' : 'NWDGC Legacy'}
              </Text>
              <Text style={styles.sbPayout}>{formatGHS(sandbox.totalPayout)}</Text>
              <Text style={styles.sbMeta}>
                Price/lb {formatGHS(sandbox.adjustedPricePerPound)} · Without disc {formatGHS(sandbox.grossPayout)} (−
                {formatGHS(sandbox.discountSaved)})
              </Text>

              <View style={styles.sbGrid}>
                <View style={styles.sbStat}>
                  <Text style={styles.sbStatKey}>Pounds</Text>
                  <Text style={styles.sbStatVal}>{sandbox.pounds.toFixed(2)}</Text>
                </View>
                <View style={styles.sbStat}>
                  <Text style={styles.sbStatKey}>Density</Text>
                  <Text style={styles.sbStatVal}>{sandbox.density.toFixed(2)}</Text>
                </View>
                <View style={styles.sbStat}>
                  <Text style={styles.sbStatKey}>Karat</Text>
                  <Text style={styles.sbStatVal}>{sandbox.payableKarat.toFixed(2)}</Text>
                </View>
                <View style={styles.sbStat}>
                  <Text style={styles.sbStatKey}>Purity</Text>
                  <Text style={styles.sbStatVal}>{sandbox.purityPercent.toFixed(2)}%</Text>
                </View>
              </View>
            </View>
          </Card>
        </>
      )}

      {tab === 'company' && (
        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Company Branding & Logo</Text>
          <View style={styles.logoRow}>
            <View style={styles.logoBox}>
              {logoUri ? (
                <Image source={{ uri: logoUri }} style={{ width: 70, height: 70 }} resizeMode="contain" />
              ) : (
                <MaterialIcons name="diamond" size={32} color={Colors.primary} />
              )}
            </View>
            <View style={{ flex: 1, gap: 10 }}>
              <Text style={styles.cardSub}>Appears on the Login screen and printable PDF purchase receipts.</Text>
              {isAdmin && (
                <AppButton
                  title="Upload Logo"
                  icon="photo-library"
                  compact
                  loading={uploadingLogo}
                  onPress={handlePickLogo}
                />
              )}
            </View>
          </View>

          <InputField label="Company Name" required value={companyName} onChangeText={setCompanyName} editable={isAdmin} />
          <InputField label="Tagline" value={tagline} onChangeText={setTagline} editable={isAdmin} />
          <InputField label="Phone Number" value={phone} onChangeText={setPhone} editable={isAdmin} />
          <InputField
            label="Email"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
            editable={isAdmin}
          />
          <InputField
            label="Physical Address"
            multiline
            value={address}
            onChangeText={setAddress}
            editable={isAdmin}
          />
          <InputField
            label="Website URL"
            autoCapitalize="none"
            value={website}
            onChangeText={setWebsite}
            editable={isAdmin}
          />
          <InputField label="Base Currency" value={currency} onChangeText={setCurrency} editable={isAdmin} />
          <InputField label="Receipt Footer Note" value={footer} onChangeText={setFooter} editable={isAdmin} />

          {isAdmin && (
            <AppButton title="Save Company Profile" icon="save" loading={saving} onPress={handleSaveCompany} />
          )}
        </Card>
      )}

      {tab === 'server' && (
        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Backend API Server</Text>
          <Text style={styles.cardSub}>
            Switch between the live production PHP server and a local XAMPP LAN instance.
          </Text>

          <InputField
            label="API Base URL"
            autoCapitalize="none"
            autoCorrect={false}
            value={serverInput}
            onChangeText={setServerInput}
            containerStyle={{ marginTop: 16 }}
          />

          <View style={styles.presetRow}>
            <TouchableOpacity
              activeOpacity={0.78}
              style={styles.presetBtn}
              onPress={() => setServerInput(DEFAULT_API_URL)}
            >
              <Text style={styles.presetText}>Live Production</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.78}
              style={styles.presetBtn}
              onPress={() => setServerInput(detectedLocalUrl || 'http://192.168.1.100/qwik-gold/api')}
            >
              <Text style={styles.presetText}>
                {detectedLocalUrl ? 'Auto-Detect Local PC' : 'Local XAMPP LAN'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.serverBtnRow}>
            <AppButton
              title="Test"
              icon="wifi"
              variant="outline"
              loading={testingServer}
              onPress={async () => {
                setTestingServer(true);
                const ok = await api.testConnection(serverInput);
                setTestingServer(false);
                showToast(
                  ok
                    ? 'Connected! Server is reachable.'
                    : 'Cannot reach server. Check IP, Apache, & Firewall (port 80).',
                  ok ? 'success' : 'error'
                );
              }}
              style={{ flex: 1 }}
            />
            <AppButton
              title="Save & Sync"
              icon="dns"
              loading={saving}
              onPress={handleSaveServer}
              style={{ flex: 1.5 }}
            />
          </View>
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  content: { padding: 20, paddingBottom: 40, gap: 16 },
  card: { padding: 20 },
  cardTitle: {
    fontFamily: Fonts.displaySemi,
    fontSize: 17,
    color: Colors.textMain,
    letterSpacing: -0.3,
  },
  cardSub: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 4,
    lineHeight: 19,
  },
  formulaCard: {
    marginTop: 14,
    padding: 16,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.bgMain,
  },
  formulaCardActive: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  formulaTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  formulaTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  formulaName: { fontFamily: Fonts.semi, fontSize: 14.5, color: Colors.textMain },
  formulaDesc: {
    fontFamily: Fonts.regular,
    fontSize: 12.5,
    color: Colors.textSecondary,
    lineHeight: 18,
    paddingLeft: 28,
  },
  presetRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  presetBtn: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  presetBtnHighlight: {
    backgroundColor: Colors.successSoft,
    borderColor: '#A7F3D0',
  },
  presetText: { fontFamily: Fonts.semi, fontSize: 12.5, color: Colors.textMain },
  sbInputsRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  sandboxOut: {
    backgroundColor: Colors.bgMain,
    borderRadius: Radii.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  sbLabel: { fontFamily: Fonts.semi, fontSize: 12.5, color: Colors.textMuted },
  sbPayout: {
    fontFamily: Fonts.displayBold,
    fontSize: 28,
    color: Colors.textMain,
    letterSpacing: -0.6,
    marginVertical: 5,
    fontVariant: ['tabular-nums'],
  },
  sbMeta: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginBottom: 14,
    fontVariant: ['tabular-nums'],
  },
  sbGrid: { flexDirection: 'row', gap: 8 },
  sbStat: {
    flex: 1,
    backgroundColor: Colors.white,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: Radii.sm,
    alignItems: 'center',
  },
  sbStatKey: { fontFamily: Fonts.regular, fontSize: 11, color: Colors.textMuted },
  sbStatVal: {
    fontFamily: Fonts.displaySemi,
    fontSize: 13.5,
    color: Colors.textMain,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginVertical: 16 },
  logoBox: {
    width: 84,
    height: 84,
    borderRadius: 18,
    backgroundColor: Colors.bgMain,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serverBtnRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
});
