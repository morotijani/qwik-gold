// app/profile.tsx
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { api } from '../src/lib/api';
import { roleDisplay } from '../src/lib/format';
import { AppButton, Badge, Card, InputField } from '../src/components/UI';
import { Colors, Fonts } from '../src/theme';
import { AuthUser } from '../src/types';

export default function ProfileScreen() {
  const {
    user,
    updateLocalUser,
    showToast,
    biometricAvailable,
    biometricLabel,
    biometricEnabled,
    setBiometricEnabled,
  } = useApp();
  const roleMeta = roleDisplay(user?.role);

  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get<{ user: AuthUser }>('/auth/me.php');
        if (res?.user) {
          setName(res.user.name || '');
          setUsername(res.user.username || '');
          await updateLocalUser(res.user);
        }
      } catch {}
    })();
  }, []);

  const handleSaveProfile = async () => {
    if (!name.trim() || !username.trim()) return showToast('Name and username are required', 'error');
    setSavingProfile(true);
    try {
      const res = await api.post<{ user: AuthUser }>('/auth/update_profile.php', {
        name: name.trim(),
        username: username.trim(),
      });
      if (res?.user) await updateLocalUser(res.user);
      showToast('Profile updated!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword) return showToast('Enter current and new password', 'error');
    if (newPassword.length < 6) return showToast('New password must be at least 6 characters', 'error');
    if (newPassword !== confirmPassword) return showToast('New passwords do not match', 'error');

    setSavingPwd(true);
    try {
      await api.post('/auth/change_password.php', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      showToast('Password updated successfully!', 'success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      showToast(err?.message || 'Password change failed', 'error');
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <Card style={styles.heroCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(name || user?.name || 'U').charAt(0).toUpperCase()}</Text>
        </View>
        <Text style={styles.name}>{name || user?.name}</Text>
        <Text style={styles.username}>@{username || user?.username || 'user'}</Text>
        <View style={{ marginTop: 10 }}>
          <Badge label={roleMeta.label} icon={roleMeta.icon} color={roleMeta.color} bg={roleMeta.bg} />
        </View>
      </Card>

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Account Details</Text>
        <Text style={styles.cardSub}>Update your display name and login handle.</Text>
        <InputField
          label="Full Name"
          required
          value={name}
          onChangeText={setName}
          containerStyle={{ marginTop: 16 }}
        />
        <InputField label="Username" required autoCapitalize="none" value={username} onChangeText={setUsername} />
        <AppButton title="Save Profile" icon="save" loading={savingProfile} onPress={handleSaveProfile} />
      </Card>

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>App Lock</Text>
        <Text style={styles.cardSub}>
          Protect cash balances and vault records automatically when returning to the app.
        </Text>
        <View style={styles.biometricRow}>
          <View style={styles.biometricIcon}>
            <MaterialIcons
              name={biometricLabel.toLowerCase().includes('face') ? 'face' : 'fingerprint'}
              size={22}
              color={Colors.cobalt}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.biometricTitle}>{biometricLabel}</Text>
            <Text style={styles.biometricSub}>
              {biometricAvailable
                ? biometricEnabled
                  ? 'Active on app open & resume'
                  : 'Off · Tap switch to enable'
                : 'Not set up on this device'}
            </Text>
          </View>
          <Switch
            value={biometricEnabled}
            onValueChange={(val) => {
              setBiometricEnabled(val);
            }}
            trackColor={{ false: '#DCE2EA', true: Colors.cobalt }}
            thumbColor={Colors.white}
          />
        </View>
      </Card>

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Security</Text>
        <Text style={styles.cardSub}>Use a strong password of at least 6 characters.</Text>
        <InputField
          label="Current Password"
          required
          secureTextEntry
          value={currentPassword}
          onChangeText={setCurrentPassword}
          containerStyle={{ marginTop: 16 }}
        />
        <InputField label="New Password" required secureTextEntry value={newPassword} onChangeText={setNewPassword} />
        <InputField
          label="Confirm New Password"
          required
          secureTextEntry
          value={confirmPassword}
          onChangeText={setConfirmPassword}
        />
        <AppButton
          title="Update Password"
          icon="lock"
          variant="outline"
          loading={savingPwd}
          onPress={handleChangePassword}
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  content: { padding: 20, paddingBottom: 40, gap: 16 },
  heroCard: { padding: 24, alignItems: 'center' },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.cobalt,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  avatarText: { fontFamily: Fonts.displayBold, fontSize: 26, color: Colors.white },
  name: { fontFamily: Fonts.displayBold, fontSize: 20, color: Colors.textMain, letterSpacing: -0.3 },
  username: { fontFamily: Fonts.regular, fontSize: 13.5, color: Colors.textMuted, marginTop: 2 },
  card: { padding: 20 },
  cardTitle: { fontFamily: Fonts.displaySemi, fontSize: 17, color: Colors.textMain, letterSpacing: -0.3 },
  cardSub: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted, marginTop: 3 },
  biometricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  biometricIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  biometricTitle: { fontFamily: Fonts.semi, fontSize: 15, color: Colors.textMain },
  biometricSub: { fontFamily: Fonts.regular, fontSize: 12.5, color: Colors.textMuted, marginTop: 2 },
});
