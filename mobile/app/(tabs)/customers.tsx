// app/(tabs)/customers.tsx
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../../src/context/AppContext';
import { api } from '../../src/lib/api';
import {
  AppButton,
  Card,
  EmptyState,
  InputField,
  LoadingView,
  SearchBar,
  SegmentedControl,
  SheetModal,
} from '../../src/components/UI';
import { Colors, Fonts } from '../../src/theme';
import { CustomerItem } from '../../src/types';

export default function CustomersScreen() {
  const { showToast } = useApp();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'keeper' | 'individual' | 'group'>('all');

  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [type, setType] = useState<'individual' | 'group' | 'keeper'>('individual');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadCustomers = useCallback(
    async (isRefresh = false) => {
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
    },
    [showToast]
  );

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
    if (!name.trim() || !phone.trim()) return showToast('Name and phone number are required', 'error');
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
        showToast('Customer added', 'success');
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
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search name, phone, ID..." />
        <AppButton title="Add" icon="person-add" compact onPress={openCreate} style={{ height: 44 }} />
      </View>

      <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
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
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadCustomers(true)} tintColor={Colors.primary} />
        }
        ListEmptyComponent={<EmptyState icon="people-outline" title="No customers found" />}
        renderItem={({ item }) => {
          const isKeeper = item.type === 'keeper';
          const initial = (item.name || 'C').charAt(0).toUpperCase();
          return (
            <TouchableOpacity
              activeOpacity={0.76}
              onPress={() => router.push({ pathname: '/customer/[id]', params: { id: String(item.id) } })}
            >
              <Card style={styles.rowCard}>
                <View style={styles.rowInner}>
                  <View
                    style={[
                      styles.avatar,
                      { backgroundColor: isKeeper ? Colors.goldSoft : Colors.primarySoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.avatarText,
                        { color: isKeeper ? Colors.goldBright : Colors.primary },
                      ]}
                    >
                      {initial}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={styles.meta} numberOfLines={1}>
                      {item.phone || 'No phone'} ·{' '}
                      <Text style={{ color: isKeeper ? Colors.goldBright : Colors.textMuted, fontFamily: Fonts.semi }}>
                        {isKeeper ? 'Keeper' : item.type === 'group' ? 'Group' : 'Individual'}
                      </Text>
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={(e) => {
                      e.stopPropagation();
                      openEdit(item);
                    }}
                    style={styles.editBtn}
                    hitSlop={8}
                  >
                    <MaterialIcons name="edit" size={17} color={Colors.textMuted} />
                  </TouchableOpacity>
                  <MaterialIcons name="chevron-right" size={20} color={Colors.textLight} />
                </View>
              </Card>
            </TouchableOpacity>
          );
        }}
      />

      <SheetModal
        visible={modalVisible}
        title={editingId ? 'Edit Customer' : 'Register Customer'}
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
          <View style={{ marginBottom: 16 }}>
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
        <InputField label="Business / Syndicate" placeholder="Optional" value={businessName} onChangeText={setBusinessName} />
        <InputField label="Email" keyboardType="email-address" autoCapitalize="none" placeholder="Optional" value={email} onChangeText={setEmail} />
        <InputField label="Address" placeholder="Optional" value={address} onChangeText={setAddress} />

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
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 12 },
  listContent: { paddingHorizontal: 20, paddingTop: 2, gap: 12, paddingBottom: 32 },
  rowCard: { padding: 18, borderRadius: 22 },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: Fonts.displayBold, fontSize: 17 },
  name: { fontFamily: Fonts.semi, fontSize: 15.5, color: Colors.textMain },
  meta: { fontFamily: Fonts.regular, fontSize: 13, color: Colors.textMuted, marginTop: 3 },
  editBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.bgSubtle, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: Fonts.semi, fontSize: 13, color: Colors.textSecondary, marginBottom: 8 },
});
