// app/audit.tsx
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { api } from '../src/lib/api';
import { formatDateTime } from '../src/lib/format';
import { Badge, Card, EmptyState, LoadingView, SheetModal } from '../src/components/UI';
import { Colors, Radii } from '../src/theme';
import { AuditLogItem } from '../src/types';

function prettyJson(raw?: string | null): string {
  if (!raw) return '—';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return String(raw);
  }
}

export default function AuditTrailScreen() {
  const { showToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<AuditLogItem | null>(null);

  const loadLogs = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.get<{ logs: AuditLogItem[] }>('/logs/view.php?limit=120');
      setLogs(Array.isArray(res?.logs) ? res.logs : []);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load audit trail', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      loadLogs();
    }, [loadLogs])
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        (l.action || '').toLowerCase().includes(q) ||
        (l.staff_name || '').toLowerCase().includes(q) ||
        (l.table_affected || '').toLowerCase().includes(q)
    );
  }, [logs, search]);

  if (loading) return <LoadingView label="Loading global audit trail..." />;

  return (
    <View style={styles.container}>
      <View style={styles.searchWrap}>
        <View style={styles.searchBox}>
          <MaterialIcons name="search" size={18} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Filter action, user, table..."
            placeholderTextColor={Colors.textLight}
            value={search}
            onChangeText={setSearch}
          />
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadLogs(true)} tintColor={Colors.primary} />}
        ListEmptyComponent={<EmptyState icon="shield" title="No audit logs found" />}
        renderItem={({ item }) => (
          <TouchableOpacity activeOpacity={0.78} onPress={() => setSelected(item)}>
            <Card style={styles.card}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Badge label={item.action} color={Colors.primary} bg={Colors.primarySoft} />
                <Text style={styles.date}>{formatDateTime(item.timestamp)}</Text>
              </View>
              <Text style={styles.meta}>
                <Text style={{ fontWeight: '800', color: Colors.textMain }}>{item.staff_name || 'System'}</Text>
                {' · '}
                {item.table_affected} #{item.record_id}
              </Text>
              {item.ip_address ? <Text style={styles.ip}>IP: {item.ip_address}</Text> : null}
            </Card>
          </TouchableOpacity>
        )}
      />

      <SheetModal visible={!!selected} title={selected?.action || 'Audit Entry'} onClose={() => setSelected(null)}>
        {selected && (
          <View style={{ gap: 12 }}>
            <View style={styles.detailHeader}>
              <Text style={styles.meta}>
                Actor: <Text style={{ fontWeight: '800' }}>{selected.staff_name || 'System'}</Text>
              </Text>
              <Text style={styles.meta}>
                Target: <Text style={{ fontWeight: '800' }}>{selected.table_affected} #{selected.record_id}</Text>
              </Text>
              <Text style={styles.meta}>Time: {formatDateTime(selected.timestamp)}</Text>
              {selected.ip_address ? <Text style={styles.meta}>IP: {selected.ip_address}</Text> : null}
            </View>

            {selected.old_data ? (
              <View>
                <Text style={styles.jsonLabel}>Previous Data</Text>
                <View style={styles.codeBox}>
                  <Text style={styles.codeText}>{prettyJson(selected.old_data)}</Text>
                </View>
              </View>
            ) : null}

            <View>
              <Text style={styles.jsonLabel}>New / Recorded Payload</Text>
              <View style={styles.codeBox}>
                <Text style={styles.codeText}>{prettyJson(selected.new_data)}</Text>
              </View>
            </View>
          </View>
        )}
      </SheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  searchWrap: { padding: 14, paddingBottom: 8 },
  searchBox: {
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
  card: { padding: 14 },
  date: { fontSize: 11.5, color: Colors.textLight },
  meta: { fontSize: 13, color: Colors.textSecondary, marginTop: 6 },
  ip: { fontSize: 11, color: Colors.textLight, marginTop: 3, fontFamily: 'monospace' },
  detailHeader: { backgroundColor: Colors.bgMain, padding: 12, borderRadius: Radii.md, gap: 3 },
  jsonLabel: { fontSize: 11.5, fontWeight: '800', color: Colors.textMuted, textTransform: 'uppercase', marginBottom: 6 },
  codeBox: { backgroundColor: '#0F172A', padding: 12, borderRadius: Radii.md },
  codeText: { color: '#E2E8F0', fontSize: 12, fontFamily: 'monospace' },
});
