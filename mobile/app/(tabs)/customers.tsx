// app/(tabs)/customers.tsx
import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../../src/context/AppContext';
import { api } from '../../src/lib/api';
import {
  AppButton,
  Badge,
  Card,
  EmptyState,
  InputField,
  LoadingView,
  SegmentedControl,
  SheetModal,
} from '../../src/components/UI';
import { Colors, Radii } from '../../src/theme';
import { CustomerItem } from '../../src/types';

export default function CustomersScreen() {
  const { showToast } = useApp();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'keeper' | 'individual' | 'group'>('all');

  // Create / Edit Modal
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [type, setType] = useState<'individual' | 'group' | 'keeper'>('individual');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadCustomers = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await api.get<CustomerItem[]>('/customers/list.php');
      setCustomers(Array.isArray(data) ? data : []);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load customers', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      loadCustomers();
    }, [loadCustomers])
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (filter !== 'all' && c.type !== filter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.customer_uid || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.business_name || '').toLowerCase().includes(q)
      );
    });
  }, [customers, search, filter]);

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setBusinessName('');
    setType('individual');
    setPhone('');
    setEmail('');
    setAddress('');
    setModalVisible(true);
  };

  const openEdit = (c: CustomerItem) => {
    setEditingId(c.id);
    setName(c.name || '');
    setBusinessName(c.business_name || '');
    setType(c.type || 'individual');
    setPhone(c.phone || '');
    setEmail(c.email || '');
    setAddress(c.address || '');
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!name.trim() || !phone.trim()) {
      showToast('Name and phone number are required', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (editingId) {
        await api.post('/customers/update.php', {
          id: editingId,
          name: name.trim(),
          business_name: businessName.trim() || null,
          phone: phone.trim(),
          email: email.trim() || null,
          address: address.trim() || null,
          entity_type: type === 'group' ? 'group' : 'individual',
        });
        showToast('Customer updated', 'success');
      } else {
        await api.post('/customers/create.php', {
          name: name.trim(),
          business_name: businessName.trim() || null,
          type,
          entity_type: type === 'group' ? 'group' : 'individual',
          phone: phone.trim(),
          email: email.trim() || null,
          address: address.trim() || null,
        });
        showToast('Customer created successfully', 'success');
      }
      setModalVisible(false);
      loadCustomers(true);
    } catch (err: any) {
      showToast(err?.message || 'Save failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingView label="Loading customers..." />;

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <View style={styles.searchBox}>
          <MaterialIcons name="search" size={19} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search name, phone, ID..."
            placeholderTextColor={Colors.textLight}
            value={search}
            onChangeText={setSearch}
          />
        </View>
        <AppButton title="Add" icon="person-add" compact onPress={openCreate} />
      </View>

      <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
        <SegmentedControl
          value={filter}
          onChange={setFilter}
          options={[
            { label: 'All', value: 'all' },
            { label: 'Keepers', value: 'keeper' },
            { label: 'Indiv.', value: 'individual' },
            { label: 'Groups', value: 'group' },
          ]}
        />
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadCustomers(true)} tintColor={Colors.primary} />}
        ListEmptyComponent={<EmptyState icon="group" title="No customers found" />}
        renderItem={({ item }) => {
          const isKeeper = item.type === 'keeper';
          const initial = (item.name || 'C').charAt(0).toUpperCase();
          return (
            <TouchableOpacity
              activeOpacity={0.78}
              onPress={() => router.push({ pathname: '/customer/[id]', params: { id: String(item.id) } })}
            >
              <Card style={styles.rowCard}>
                <View style={styles.rowInner}>
                  <View style={[styles.avatar, { backgroundColor: isKeeper ? Colors.warningSoft : Colors.primarySoft }]}>
                    <Text style={[styles.avatarText, { color: isKeeper ? Colors.gold : Colors.primary }]}>
                      {initial}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={styles.name} numberOfLines={1}>
                        {item.name}
                      </Text>
                    </View>
                    <Text style={styles.meta} numberOfLines={1}>
                      {item.phone || 'No phone'}
                      {item.customer_uid ? ` · ${item.customer_uid}` : ''}
                    </Text>
                    <View style={{ marginTop: 6 }}>
                      <Badge
                        label={item.type.toUpperCase()}
                        color={isKeeper ? Colors.gold : item.type === 'group' ? '#7C3AED' : Colors.primary}
                        bg={isKeeper ? Colors.warningSoft : item.type === 'group' ? '#EDE9FE' : Colors.primarySoft}
                      />
                    </View>
                  </View>
                  <TouchableOpacity
                    onPress={(e) => {
                      e.stopPropagation();
                      openEdit(item);
                    }}
                    style={styles.editBtn}
                    hitSlop={8}
                  >
                    <MaterialIcons name="edit" size={18} color={Colors.textMuted} />
                  </TouchableOpacity>
                  <MaterialIcons name="chevron-right" size={22} color={Colors.textLight} />
                </View>
              </Card>
            </TouchableOpacity>
          );
        }}
      />

      <SheetModal
        visible={modalVisible}
        title={editingId ? 'Edit Customer' : 'Register New Customer'}
        onClose={() => setModalVisible(false)}
      >
        <InputField label="Full Name" required placeholder="e.g. Kwame Mensah" value={name} onChangeText={setName} />
        <InputField
          label="Phone Number"
          required
          keyboardType="phone-pad"
          placeholder="e.g. 024 123 4567"
          value={phone}
          onChangeText={setPhone}
        />
        {!editingId && (
          <View style={{ marginBottom: 14 }}>
            <Text style={styles.label}>Account Type</Text>
            <SegmentedControl
              value={type}
              onChange={setType}
              options={[
                { label: 'Individual', value: 'individual' },
                { label: 'Group', value: 'group' },
                { label: 'Keeper', value: 'keeper' },
              ]}
            />
          </View>
        )}
        <InputField
          label="Business / Syndicate Name"
          placeholder="Optional"
          value={businessName}
          onChangeText={setBusinessName}
        />
        <InputField
          label="Email Address"
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder="Optional"
          value={email}
          onChangeText={setEmail}
        />
        <InputField label="Address / Location" placeholder="Optional" value={address} onChangeText={setAddress} />

        <AppButton
          title={editingId ? 'Save Changes' : 'Create Customer'}
          icon="check"
          loading={submitting}
          onPress={handleSave}
        />
      </SheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, paddingBottom: 10 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 9, fontSize: 14, color: Colors.textMain },
  listContent: { padding: 14, paddingTop: 4, gap: 10, paddingBottom: 30 },
  rowCard: { padding: 14 },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: '800' },
  name: { fontSize: 15, fontWeight: '800', color: Colors.textMain, flexShrink: 1 },
  meta: { fontSize: 12.5, color: Colors.textMuted, marginTop: 2 },
  editBtn: { padding: 6, borderRadius: 8, backgroundColor: Colors.bgSubtle },
  label: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', marginBottom: 6 },
});
