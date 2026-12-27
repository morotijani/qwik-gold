// app/profile.tsx
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../src/context/AppContext';
import { api } from '../src/lib/api';
import { roleDisplay } from '../src/lib/format';
import { AppButton, Badge, Card, InputField } from '../src/components/UI';
import { Colors } from '../src/theme';
import { AuthUser } from '../src/types';

export default function ProfileScreen() {
  const { user, updateLocalUser, showToast } = useApp();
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
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Card style={styles.heroCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(name || user?.name || 'U').charAt(0).toUpperCase()}</Text>
        </View>
        <Text style={styles.name}>{name || user?.name}</Text>
        <Text style={styles.username}>@{username || user?.username || 'user'}</Text>
        <View style={{ marginTop: 8 }}>
          <Badge label={roleMeta.label} icon={roleMeta.icon} color={roleMeta.color} bg={roleMeta.bg} />
        </View>
      </Card>

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Account Details</Text>
        <InputField label="Full Name" required value={name} onChangeText={setName} containerStyle={{ marginTop: 12 }} />
        <InputField label="Username" required autoCapitalize="none" value={username} onChangeText={setUsername} />
        <AppButton title="Save Profile" icon="save" loading={savingProfile} onPress={handleSaveProfile} />
      </Card>

      <Card style={styles.card}>
        <Text style={styles.cardTitle}>Change Password</Text>
        <InputField
          label="Current Password"
          required
          secureTextEntry
          value={currentPassword}
          onChangeText={setCurrentPassword}
          containerStyle={{ marginTop: 12 }}
        />
        <InputField label="New Password" required secureTextEntry value={newPassword} onChangeText={setNewPassword} />
        <InputField
          label="Confirm New Password"
          required
          secureTextEntry
          value={confirmPassword}
          onChangeText={setConfirmPassword}
        />
        <AppButton title="Update Password" icon="lock" variant="outline" loading={savingPwd} onPress={handleChangePassword} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  content: { padding: 16, paddingBottom: 36, gap: 14 },
  heroCard: { padding: 20, alignItems: 'center' },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  avatarText: { fontSize: 26, fontWeight: '800', color: Colors.white },
  name: { fontSize: 19, fontWeight: '800', color: Colors.textMain },
  username: { fontSize: 13, color: Colors.textMuted, marginTop: 2 },
  card: { padding: 18 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: Colors.textMain },
});
