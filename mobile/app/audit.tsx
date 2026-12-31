// app/audit.tsx
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { api } from '../src/lib/api';
import { formatDateTime } from '../src/lib/format';
import { Card, EmptyState, LoadingView, SearchBar, SheetModal } from '../src/components/UI';
import { Colors, Fonts, Radii } from '../src/theme';
import { AuditLogItem } from '../src/types';

function normalizePayload(raw: unknown): unknown {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }
  return raw;
}

function formatKeyLabel(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatFieldValue(val: unknown): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'object') {
    try {
      return JSON.stringify(val, null, 2);
    } catch {
      return String(val);
    }
  }
  return String(val);
}

function PayloadCard({ raw }: { raw: unknown }) {
  const parsed = normalizePayload(raw);
  if (parsed === null || parsed === undefined) {
    return (
      <View style={styles.payloadCard}>
        <Text style={styles.payloadEmpty}>No payload recorded</Text>
      </View>
    );
  }

  if (typeof parsed === 'object' && !Array.isArray(parsed)) {
    const entries = Object.entries(parsed as Record<string, unknown>);
    if (entries.length === 0) {
      return (
        <View style={styles.payloadCard}>
          <Text style={styles.payloadEmpty}>Empty payload</Text>
        </View>
      );
    }
    return (
      <View style={styles.payloadCard}>
        {entries.map(([k, v], idx) => (
          <View key={k} style={[styles.payloadRow, idx < entries.length - 1 && styles.payloadDivider]}>
            <Text style={styles.payloadKey}>{formatKeyLabel(k)}</Text>
            <Text style={styles.payloadVal}>{formatFieldValue(v)}</Text>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.codeBox}>
      <Text style={styles.codeText}>
        {typeof parsed === 'string' ? parsed : JSON.stringify(parsed, null, 2)}
      </Text>
    </View>
  );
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
      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadLogs(true)} tintColor={Colors.primary} />
        }
        ListHeaderComponent={
          <View style={styles.searchWrap}>
            <SearchBar
              value={search}
              onChangeText={setSearch}
              placeholder="Filter action, user, or table..."
              style={{ flex: undefined }}
            />
          </View>
        }
        ListEmptyComponent={<EmptyState icon="shield" title="No audit logs found" />}
        renderItem={({ item }) => (
          <TouchableOpacity activeOpacity={0.76} onPress={() => setSelected(item)}>
            <Card style={styles.card}>
              <View style={styles.rowInner}>
                <View style={styles.iconTile}>
                  <MaterialIcons name="history" size={18} color={Colors.primary} />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.actionText} numberOfLines={1}>
                    {item.action}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    <Text style={styles.actorName}>{item.staff_name || 'System'}</Text> · {item.table_affected} #
                    {item.record_id}
                  </Text>
                  <View style={styles.bottomRow}>
                    <Text style={styles.date}>{formatDateTime(item.timestamp)}</Text>
                    {item.ip_address ? <Text style={styles.ip}>{item.ip_address}</Text> : null}
                  </View>
                </View>

                <MaterialIcons name="chevron-right" size={19} color={Colors.textLight} />
              </View>
            </Card>
          </TouchableOpacity>
        )}
      />

      <SheetModal visible={!!selected} title={selected?.action || 'Audit Entry'} onClose={() => setSelected(null)}>
        {selected && (
          <View style={{ gap: 14 }}>
            <View style={styles.detailHeader}>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Actor</Text>
                <Text style={styles.detailVal}>{selected.staff_name || 'System'}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Target</Text>
                <Text style={styles.detailVal}>
                  {selected.table_affected} #{selected.record_id}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Timestamp</Text>
                <Text style={styles.detailVal}>{formatDateTime(selected.timestamp)}</Text>
              </View>
              {selected.ip_address ? (
                <View style={styles.detailRow}>
                  <Text style={styles.detailKey}>IP Address</Text>
                  <Text style={[styles.detailVal, { fontFamily: Fonts.mono }]}>{selected.ip_address}</Text>
                </View>
              ) : null}
            </View>

            {selected.old_data ? (
              <View>
                <Text style={styles.jsonLabel}>Previous Data</Text>
                <PayloadCard raw={selected.old_data} />
              </View>
            ) : null}

            <View>
              <Text style={styles.jsonLabel}>Recorded Payload</Text>
              <PayloadCard raw={selected.new_data} />
            </View>
          </View>
        )}
      </SheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgMain },
  listContent: { padding: 20, gap: 12, paddingBottom: 36 },
  searchWrap: { marginBottom: 4 },
  card: { padding: 18, borderRadius: Radii.lg },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  iconTile: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { fontFamily: Fonts.semi, fontSize: 14.5, color: Colors.textMain },
  meta: { fontFamily: Fonts.regular, fontSize: 12.5, color: Colors.textSecondary, marginTop: 3 },
  actorName: { fontFamily: Fonts.semi, color: Colors.textMain },
  bottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  date: { fontFamily: Fonts.regular, fontSize: 11.5, color: Colors.textLight },
  ip: { fontFamily: Fonts.mono, fontSize: 11, color: Colors.textLight },
  detailHeader: {
    backgroundColor: Colors.bgMain,
    padding: 16,
    borderRadius: Radii.lg,
    gap: 8,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  detailKey: { fontFamily: Fonts.medium, fontSize: 12.5, color: Colors.textMuted },
  detailVal: { fontFamily: Fonts.semi, fontSize: 13, color: Colors.textMain },
  jsonLabel: {
    fontFamily: Fonts.semi,
    fontSize: 12.5,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  payloadCard: {
    backgroundColor: Colors.bgMain,
    borderRadius: Radii.lg,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  payloadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 10,
    gap: 14,
  },
  payloadDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  payloadKey: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: Colors.textMuted,
    flexShrink: 0,
  },
  payloadVal: {
    fontFamily: Fonts.semi,
    fontSize: 13.5,
    color: Colors.textMain,
    textAlign: 'right',
    flex: 1,
    fontVariant: ['tabular-nums'],
  },
  payloadEmpty: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textMuted,
    paddingVertical: 12,
    textAlign: 'center',
  },
  codeBox: { backgroundColor: Colors.bgDark, padding: 14, borderRadius: Radii.md },
  codeText: { color: '#E2E8F0', fontSize: 12, lineHeight: 18, fontFamily: Fonts.mono },
});
