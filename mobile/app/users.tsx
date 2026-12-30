// app/users.tsx
import React, { useCallback, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useApp } from '../src/context/AppContext';
import { api } from '../src/lib/api';
import { formatDate, roleDisplay } from '../src/lib/format';
import {
  AppButton,
  Badge,
  Card,
  EmptyState,
  InputField,
  LoadingView,
  SegmentedControl,
  SheetModal,
} from '../src/components/UI';
import { Colors, Fonts } from '../src/theme';
import { SystemUser, UserRole } from '../src/types';

export default function UsersScreen() {
  const { user: currentUser, showToast } = useApp();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [users, setUsers] = useState<SystemUser[]>([]);

  const [modalVisible, setModalVisible] = useState(false);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('staff');
  const [submitting, setSubmitting] = useState(false);

  const loadUsers = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const list = await api.get<SystemUser[]>('/users/list.php');
      setUsers(Array.isArray(list) ? list : []);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load users', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      loadUsers();
    }, [loadUsers])
  );

  const handleCreate = async () => {
    if (!name.trim() || !username.trim() || !password) return showToast('Fill all fields', 'error');
    setSubmitting(true);
    try {
      await api.post('/users/create.php', {
        name: name.trim(),
        username: username.trim(),
        password,
        role,
      });
      showToast('User account created!', 'success');
      setModalVisible(false);
      setName('');
      setUsername('');
      setPassword('');
      setRole('staff');
      loadUsers(true);
    } catch (err: any) {
      showToast(err?.message || 'Failed to create user', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = (u: SystemUser) => {
    const nextLabel = u.status === 'active' ? 'Suspend' : 'Activate';
    Alert.alert(`${nextLabel} ${u.name}?`, `This will ${nextLabel.toLowerCase()} login access for @${u.username}.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: nextLabel,
        style: u.status === 'active' ? 'destructive' : 'default',
        onPress: async () => {
          try {
            await api.post('/users/toggle_status.php', { user_id: u.id });
            showToast(`User ${nextLabel.toLowerCase()}d`, 'success');
            loadUsers(true);
          } catch (err: any) {
            showToast(err?.message || 'Failed to update status', 'error');
          }
        },
      },
    ]);
  };

  if (loading) return <LoadingView label="Loading system accounts..." />;

  return (
    <View style={styles.container}>
      <FlatList
        data={users}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadUsers(true)} tintColor={Colors.primary} />
        }
        ListHeaderComponent={
          <View style={styles.topBar}>
            <View>
              <Text style={styles.headerTitle}>Team Accounts</Text>
              <Text style={styles.countText}>
                {users.length} registered {users.length === 1 ? 'member' : 'members'}
              </Text>
            </View>
            <AppButton title="Add User" icon="person-add" compact onPress={() => setModalVisible(true)} />
          </View>
        }
        ListEmptyComponent={<EmptyState icon="admin-panel-settings" title="No users found" />}
        renderItem={({ item }) => {
          const rMeta = roleDisplay(item.role);
          const isSelf = currentUser?.id === item.id;
          const isActive = item.status === 'active';
          return (
            <Card style={styles.card}>
              <View style={styles.cardRow}>
                <View style={[styles.avatar, { backgroundColor: rMeta.bg }]}>
                  <Text style={[styles.avatarText, { color: rMeta.color }]}>
                    {(item.name || 'U').charAt(0).toUpperCase()}
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.name}
                    {isSelf ? ' (You)' : ''}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    @{item.username} · Joined {formatDate(item.created_at)}
                  </Text>
                  <View style={styles.tagsRow}>
                    <Badge label={rMeta.label} icon={rMeta.icon} color={rMeta.color} bg={rMeta.bg} />
                    <View style={styles.statusInline}>
                      <View
                        style={[
                          styles.statusDot,
                          { backgroundColor: isActive ? Colors.success : Colors.danger },
                        ]}
                      />
                      <Text
                        style={[
                          styles.statusLabel,
                          { color: isActive ? Colors.success : Colors.danger },
                        ]}
                      >
                        {isActive ? 'Active' : 'Suspended'}
                      </Text>
                    </View>
                  </View>
                </View>

                {!isSelf && (
                  <AppButton
                    title={isActive ? 'Suspend' : 'Activate'}
                    variant={isActive ? 'outline' : 'success'}
                    compact
                    onPress={() => handleToggleStatus(item)}
                  />
                )}
              </View>
            </Card>
          );
        }}
      />

      <SheetModal visible={modalVisible} title="Register New Account" onClose={() => setModalVisible(false)}>
        <InputField label="Full Name" required placeholder="e.g. Henry Asamoah" value={name} onChangeText={setName} />
        <InputField
          label="Username"
          required
          autoCapitalize="none"
          placeholder="e.g. henry"
          value={username}
          onChangeText={setUsername}
        />
        <InputField
          label="Password"
          required
          secureTextEntry
          placeholder="Minimum 6 characters"
          value={password}
          onChangeText={setPassword}
        />
        <Text style={styles.roleLabel}>Access Role</Text>
        <SegmentedControl
          value={role}
          onChange={setRole}
          options={[
            { label: 'Admin', value: 'admin' },
            { label: 'Staff', value: 'staff' },
            { label: 'Sales', value: 'salesperson' },
          ]}
          style={{ marginBottom: 20 }}
        />
        <AppButton title="Create Account" icon="check" loading={submitting} onPress={handleCreate} />
      </SheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  listContent: { padding: 20, gap: 12, paddingBottom: 36 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  headerTitle: {
    fontFamily: Fonts.displaySemi,
    fontSize: 18,
    color: Colors.textMain,
    letterSpacing: -0.3,
  },
  countText: {
    fontFamily: Fonts.regular,
    fontSize: 12.5,
    color: Colors.textMuted,
    marginTop: 2,
  },
  card: { padding: 18, borderRadius: 22 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: Fonts.displayBold, fontSize: 17 },
  name: { fontFamily: Fonts.semi, fontSize: 15, color: Colors.textMain },
  meta: { fontFamily: Fonts.regular, fontSize: 12.5, color: Colors.textMuted, marginTop: 2 },
  tagsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, flexWrap: 'wrap' },
  statusInline: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusLabel: { fontFamily: Fonts.semi, fontSize: 12 },
  roleLabel: {
    fontFamily: Fonts.semi,
    fontSize: 13,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
});
