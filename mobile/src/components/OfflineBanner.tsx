// src/components/OfflineBanner.tsx
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { Colors, Fonts } from '../theme';

export function OfflineBanner() {
  const { user, isOffline, isSyncing, pendingCount, failedCount } = useApp();
  const router = useRouter();
  const segments = useSegments();
  const insets = useSafeAreaInsets();

  const onSyncScreen = segments[0] === 'sync';
  const shouldShow =
    Boolean(user) &&
    !onSyncScreen &&
    (isOffline || isSyncing || pendingCount > 0 || failedCount > 0);

  if (!shouldShow) return null;

  const totalQueued = pendingCount + failedCount;

  let bg = '#1E293B';
  let text = 'Offline Mode · Saving records locally';
  let icon: keyof typeof MaterialIcons.glyphMap = 'cloud-off';

  if (isSyncing) {
    bg = Colors.cobalt;
    text = `Syncing ${pendingCount} offline ${pendingCount === 1 ? 'record' : 'records'}...`;
    icon = 'cloud-upload';
  } else if (isOffline) {
    bg = '#1F242D';
    text =
      totalQueued > 0
        ? `Offline · ${totalQueued} ${totalQueued === 1 ? 'record' : 'records'} waiting to sync`
        : 'Offline Mode · Using cached data';
    icon = 'cloud-off';
  } else if (failedCount > 0) {
    bg = '#9F1239';
    text = `${failedCount} offline ${failedCount === 1 ? 'record needs' : 'records need'} review`;
    icon = 'error-outline';
  } else if (pendingCount > 0) {
    bg = Colors.cobalt;
    text = `${pendingCount} offline ${pendingCount === 1 ? 'record' : 'records'} ready to sync`;
    icon = 'cloud-upload';
  }

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={() => router.push('/sync')}
      style={[
        styles.bar,
        {
          backgroundColor: bg,
          paddingTop: Math.max(insets.top + 6, 12),
        },
      ]}
    >
      <View style={styles.left}>
        {isSyncing ? (
          <ActivityIndicator size="small" color={Colors.white} />
        ) : (
          <MaterialIcons name={icon} size={16} color={Colors.white} />
        )}
        <Text style={styles.text} numberOfLines={1}>
          {text}
        </Text>
      </View>
      <View style={styles.right}>
        <Text style={styles.actionText}>Sync</Text>
        <MaterialIcons name="chevron-right" size={16} color="rgba(255,255,255,0.85)" />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingBottom: 10,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  text: {
    fontFamily: Fonts.semi,
    fontSize: 12.5,
    color: Colors.white,
    flex: 1,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  actionText: {
    fontFamily: Fonts.bold,
    fontSize: 12.5,
    color: Colors.white,
  },
});
