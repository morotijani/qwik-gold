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
import { Colors, Radii } from '../src/theme';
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
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
            <Text style={styles.cardTitle}>Refined Gold Purity Discount & Formula</Text>
            <Text style={styles.cardSub}>Select market standard and buyer purity deduction.</Text>

            <TouchableOpacity
              activeOpacity={0.8}
              disabled={!isAdmin}
              onPress={() => setFormula('mayrocy')}
              style={[styles.formulaCard, formula === 'mayrocy' && styles.formulaCardActive]}
            >
              <View style={styles.formulaTop}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <MaterialIcons
                    name={formula === 'mayrocy' ? 'radio-button-checked' : 'radio-button-unchecked'}
                    size={20}
                    color={formula === 'mayrocy' ? Colors.primary : Colors.textLight}
                  />
                  <Text style={styles.formulaName}>Mayrocy Standard</Text>
                </View>
                <Badge label="DEFAULT" color={Colors.success} bg={Colors.successSoft} />
              </View>
              <Text style={styles.formulaDesc}>
                Subtracts discount directly from Purity % (rawPurity − 0.7%), rounds display density to 2dp, and computes Karat & GH₵/lb from adjusted purity.
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              disabled={!isAdmin}
              onPress={() => setFormula('nwdgc')}
              style={[styles.formulaCard, formula === 'nwdgc' && styles.formulaCardActive]}
            >
              <View style={styles.formulaTop}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <MaterialIcons
                    name={formula === 'nwdgc' ? 'radio-button-checked' : 'radio-button-unchecked'}
                    size={20}
                    color={formula === 'nwdgc' ? Colors.primary : Colors.textLight}
                  />
                  <Text style={styles.formulaName}>NWDGC Legacy</Text>
                </View>
                <Badge label="LEGACY" color={Colors.textMuted} bg={Colors.bgSubtle} />
              </View>
              <Text style={styles.formulaDesc}>
                Truncates density to 2dp and applies multiplicative discount on raw karat (rawKarat × (1 − 0.7%)).
              </Text>
            </TouchableOpacity>

            <InputField
              label="Purity Discount Rate (%)"
              keyboardType="decimal-pad"
              value={discount}
              onChangeText={setDiscount}
              editable={isAdmin}
              suffix="%"
              containerStyle={{ marginTop: 12 }}
            />

            {isAdmin && (
              <>
                <View style={styles.presetRow}>
                  {[0, 0.5, 0.7, 1.0].map((v) => (
                    <TouchableOpacity
                      key={v}
                      onPress={() => setDiscount(v.toFixed(2))}
                      style={[styles.presetBtn, v === 0.7 && { backgroundColor: Colors.successSoft, borderColor: Colors.success }]}
                    >
                      <Text style={[styles.presetText, v === 0.7 && { color: Colors.success }]}>
                        {v === 0.7 ? '★ 0.70%' : `${v.toFixed(2)}%`}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <AppButton
                  title="Save Valuation Setting"
                  icon="save"
                  loading={saving}
                  onPress={handleSaveValuation}
                  style={{ marginTop: 14 }}
                />
              </>
            )}
          </Card>

          {/* Live Sandbox */}
          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Live Calculation Sandbox</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <InputField label="Weight (g)" keyboardType="decimal-pad" value={sbGrams} onChangeText={setSbGrams} containerStyle={{ flex: 1 }} />
              <InputField label="Water" keyboardType="decimal-pad" value={sbVol} onChangeText={setSbVol} containerStyle={{ flex: 1 }} />
              <InputField label="23kt Price" keyboardType="decimal-pad" value={sbPrice} onChangeText={setSbPrice} containerStyle={{ flex: 1.2 }} />
            </View>
            <View style={styles.sandboxOut}>
              <Text style={styles.sbLabel}>Payable Amount ({formula === 'mayrocy' ? 'Mayrocy' : 'NWDGC'})</Text>
              <Text style={styles.sbPayout}>{formatGHS(sandbox.totalPayout)}</Text>
              <Text style={styles.sbMeta}>
                Price/lb: {formatGHS(sandbox.adjustedPricePerPound)} · Without disc: {formatGHS(sandbox.grossPayout)} (-{formatGHS(sandbox.discountSaved)})
              </Text>
              <View style={styles.sbGrid}>
                <Text style={styles.sbChip}>Lbs: {sandbox.pounds.toFixed(2)}</Text>
                <Text style={styles.sbChip}>Den: {sandbox.density.toFixed(2)}</Text>
                <Text style={styles.sbChip}>Karat: {sandbox.payableKarat.toFixed(2)}k</Text>
                <Text style={styles.sbChip}>Purity: {sandbox.purityPercent.toFixed(2)}%</Text>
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
                <Image source={{ uri: logoUri }} style={{ width: 76, height: 76 }} resizeMode="contain" />
              ) : (
                <MaterialIcons name="diamond" size={32} color={Colors.primary} />
              )}
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              <Text style={styles.cardSub}>Appears on Login screen and printable PDF purchase receipts.</Text>
              {isAdmin && (
                <AppButton title="Upload Logo" icon="photo-library" compact loading={uploadingLogo} onPress={handlePickLogo} />
              )}
            </View>
          </View>

          <InputField label="Company Name" required value={companyName} onChangeText={setCompanyName} editable={isAdmin} />
          <InputField label="Tagline" value={tagline} onChangeText={setTagline} editable={isAdmin} />
          <InputField label="Phone Number" value={phone} onChangeText={setPhone} editable={isAdmin} />
          <InputField label="Email" keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} editable={isAdmin} />
          <InputField label="Physical Address" multiline value={address} onChangeText={setAddress} editable={isAdmin} />
          <InputField label="Website URL" autoCapitalize="none" value={website} onChangeText={setWebsite} editable={isAdmin} />
          <InputField label="Base Currency" value={currency} onChangeText={setCurrency} editable={isAdmin} />
          <InputField label="Receipt Footer Note" value={footer} onChangeText={setFooter} editable={isAdmin} />

          {isAdmin && <AppButton title="Save Company Profile" icon="save" loading={saving} onPress={handleSaveCompany} />}
        </Card>
      )}

      {tab === 'server' && (
        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Backend API Server</Text>
          <Text style={styles.cardSub}>Switch between the live production PHP server and a local XAMPP LAN instance.</Text>
          <InputField
            label="API Base URL"
            autoCapitalize="none"
            autoCorrect={false}
            value={serverInput}
            onChangeText={setServerInput}
            containerStyle={{ marginTop: 12 }}
          />
          <View style={styles.presetRow}>
            <TouchableOpacity style={styles.presetBtn} onPress={() => setServerInput(DEFAULT_API_URL)}>
              <Text style={styles.presetText}>Live Production</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.presetBtn}
              onPress={() => setServerInput(detectedLocalUrl || 'http://192.168.1.100/qwik-gold/api')}
            >
              <Text style={styles.presetText}>
                {detectedLocalUrl ? 'Auto-Detect Local PC' : 'Local XAMPP LAN'}
              </Text>
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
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
  content: { padding: 16, paddingBottom: 36, gap: 14 },
  card: { padding: 18 },
  cardTitle: { fontSize: 16.5, fontWeight: '800', color: Colors.textMain },
  cardSub: { fontSize: 12.5, color: Colors.textMuted, marginTop: 3 },
  formulaCard: {
    marginTop: 12,
    padding: 13,
    borderRadius: Radii.md,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.bgMain,
  },
  formulaCardActive: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  formulaTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  formulaName: { fontSize: 14.5, fontWeight: '800', color: Colors.textMain },
  formulaDesc: { fontSize: 12, color: Colors.textMuted, lineHeight: 17, paddingLeft: 28 },
  presetRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  presetBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  presetText: { fontSize: 12, fontWeight: '700', color: Colors.textMain },
  sandboxOut: { backgroundColor: Colors.bgMain, borderRadius: Radii.md, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: Colors.border },
  sbLabel: { fontSize: 11.5, fontWeight: '800', color: Colors.textMuted, textTransform: 'uppercase' },
  sbPayout: { fontSize: 26, fontWeight: '900', color: Colors.danger, marginVertical: 4 },
  sbMeta: { fontSize: 11.5, color: Colors.textSecondary, textAlign: 'center', marginBottom: 10 },
  sbGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  sbChip: { backgroundColor: Colors.white, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radii.sm, fontSize: 12, fontWeight: '700', color: Colors.textMain },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginVertical: 14 },
  logoBox: { width: 88, height: 88, borderRadius: 16, backgroundColor: Colors.bgMain, borderWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
});
