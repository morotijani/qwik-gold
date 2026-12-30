// src/components/UI.tsx
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Colors, Fonts, Radii, Shadows } from '../theme';

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function Badge({
  label,
  color = Colors.primary,
  bg = Colors.primarySoft,
  icon,
}: {
  label: string;
  color?: string;
  bg?: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
}) {
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon ? <MaterialIcons name={icon} size={13} color={color} style={{ marginRight: 4 }} /> : null}
      <Text style={[styles.badgeText, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function AppButton({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  style,
  compact = false,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'blue' | 'outline' | 'danger' | 'success' | 'warning' | 'ghost' | 'dark';
  icon?: keyof typeof MaterialIcons.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  // PayPal signature pill buttons: solid jet-black primary, cobalt blue accent, soft frosted-gray secondary
  const palette = {
    primary: { bg: Colors.bgDark, fg: Colors.white, border: Colors.bgDark },
    dark: { bg: Colors.bgDark, fg: Colors.white, border: Colors.bgDark },
    blue: { bg: Colors.cobalt, fg: Colors.white, border: Colors.cobalt },
    success: { bg: Colors.success, fg: Colors.white, border: Colors.success },
    danger: { bg: Colors.danger, fg: Colors.white, border: Colors.danger },
    warning: { bg: Colors.goldBright, fg: Colors.white, border: Colors.goldBright },
    outline: { bg: Colors.white, fg: Colors.textMain, border: Colors.border },
    ghost: { bg: Colors.bgSubtle, fg: Colors.textMain, border: 'transparent' },
  }[variant];

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.button,
        compact && styles.buttonCompact,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          opacity: disabled || loading ? 0.45 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : (
        <>
          {icon ? <MaterialIcons name={icon} size={compact ? 16 : 18} color={palette.fg} /> : null}
          <Text style={[styles.buttonText, compact && styles.buttonTextCompact, { color: palette.fg }]}>
            {title}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
}

export function InputField({
  label,
  required,
  suffix,
  rightElement,
  style,
  containerStyle,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & {
  label: string;
  required?: boolean;
  suffix?: string;
  rightElement?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.inputGroup, containerStyle]}>
      <Text style={[styles.inputLabel, focused && styles.inputLabelFocused]}>
        {label}
        {required ? <Text style={{ color: Colors.danger }}> *</Text> : null}
      </Text>
      <View style={[styles.inputRow, focused && styles.inputRowFocused]}>
        <TextInput
          placeholderTextColor={Colors.textLight}
          style={[styles.input, props.multiline && { minHeight: 86, textAlignVertical: 'top' }, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...props}
        />
        {suffix ? <Text style={styles.inputSuffix}>{suffix}</Text> : null}
        {rightElement}
      </View>
    </View>
  );
}

export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search...',
  style,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.searchBox, style]}>
      <MaterialIcons name="search" size={20} color={Colors.textMuted} />
      <TextInput
        style={styles.searchInput}
        placeholder={placeholder}
        placeholderTextColor={Colors.textLight}
        value={value}
        onChangeText={onChangeText}
      />
      {value.length > 0 ? (
        <TouchableOpacity onPress={() => onChangeText('')} hitSlop={8}>
          <MaterialIcons name="cancel" size={18} color={Colors.textLight} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { label: string; value: T; icon?: keyof typeof MaterialIcons.glyphMap }[];
  value: T;
  onChange: (val: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.segmentedWrap, style]}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <TouchableOpacity
            key={opt.value}
            activeOpacity={0.84}
            onPress={() => onChange(opt.value)}
            style={[styles.segmentedItem, active && styles.segmentedItemActive]}
          >
            {opt.icon ? (
              <MaterialIcons
                name={opt.icon}
                size={15}
                color={active ? Colors.textMain : Colors.textMuted}
                style={{ marginRight: 6 }}
              />
            ) : null}
            <Text style={[styles.segmentedText, active && styles.segmentedTextActive]} numberOfLines={1}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function EmptyState({
  icon = 'inbox',
  title,
  subtitle,
}: {
  icon?: keyof typeof MaterialIcons.glyphMap;
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyIconWrap}>
        <MaterialIcons name={icon} size={28} color={Colors.textMuted} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function LoadingView({ label = 'Loading...' }: { label?: string }) {
  return (
    <View style={styles.loadingWrap}>
      <ActivityIndicator size="large" color={Colors.cobalt} />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

export function SheetModal({
  visible,
  title,
  onClose,
  dismissOnBackdrop = true,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  dismissOnBackdrop?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={dismissOnBackdrop ? onClose : () => {}}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalBackdrop}
      >
        {dismissOnBackdrop ? (
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        ) : null}
        <View style={styles.modalSheet}>
          <View style={styles.dragHandleWrap}>
            <View style={styles.dragHandle} />
          </View>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle} numberOfLines={1}>
              {title}
            </Text>
            <TouchableOpacity onPress={onClose} style={styles.modalCloseBtn} hitSlop={10}>
              <MaterialIcons name="close" size={20} color={Colors.textMain} />
            </TouchableOpacity>
          </View>
          <ScrollView
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.modalBody}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function ToastBanner({
  toast,
}: {
  toast: { message: string; type: 'success' | 'error' | 'info' } | null;
}) {
  if (!toast) return null;
  const palette = {
    success: { bg: '#0D0D0D', icon: 'check-circle' as const, iconColor: '#34D399' },
    error: { bg: '#9F1239', icon: 'error-outline' as const, iconColor: '#FFFFFF' },
    info: { bg: '#003087', icon: 'info-outline' as const, iconColor: '#FFFFFF' },
  }[toast.type];

  return (
    <View style={[styles.toast, { backgroundColor: palette.bg }]} pointerEvents="none">
      <MaterialIcons name={palette.icon} size={19} color={palette.iconColor} />
      <Text style={styles.toastText}>{toast.message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.bgPanel,
    borderRadius: Radii.lg,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.card,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 8,
    gap: 12,
  },
  sectionTitle: {
    fontFamily: Fonts.displaySemi,
    fontSize: 18,
    color: Colors.textMain,
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontFamily: Fonts.semi,
    fontSize: 12,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 22,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
  },
  buttonCompact: {
    minHeight: 40,
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: Radii.pill,
  },
  buttonText: {
    fontFamily: Fonts.bold,
    fontSize: 15,
  },
  buttonTextCompact: {
    fontSize: 13.5,
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontFamily: Fonts.semi,
    fontSize: 13.5,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  inputLabelFocused: {
    color: Colors.cobalt,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
    paddingHorizontal: 16,
    minHeight: 54,
  },
  inputRowFocused: {
    borderColor: Colors.primary,
    borderWidth: 2,
    paddingHorizontal: 15.5,
  },
  input: {
    flex: 1,
    fontFamily: Fonts.medium,
    paddingVertical: Platform.OS === 'ios' ? 14 : 11,
    fontSize: 16,
    color: Colors.textMain,
  },
  inputSuffix: {
    fontFamily: Fonts.semi,
    fontSize: 13.5,
    color: Colors.textMuted,
    marginLeft: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    paddingHorizontal: 16,
    minHeight: 48,
    gap: 10,
    ...Shadows.card,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.regular,
    paddingVertical: Platform.OS === 'ios' ? 12 : 9,
    fontSize: 15,
    color: Colors.textMain,
  },
  segmentedWrap: {
    flexDirection: 'row',
    backgroundColor: '#E8EDF3',
    padding: 4,
    borderRadius: Radii.pill,
    gap: 4,
  },
  segmentedItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: Radii.pill,
  },
  segmentedItemActive: {
    backgroundColor: Colors.white,
    ...Shadows.card,
  },
  segmentedText: {
    fontFamily: Fonts.semi,
    fontSize: 13.5,
    color: Colors.textMuted,
  },
  segmentedTextActive: {
    color: Colors.textMain,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
    paddingHorizontal: 28,
  },
  emptyIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontFamily: Fonts.displaySemi,
    fontSize: 16,
    color: Colors.textMain,
  },
  emptySubtitle: {
    fontFamily: Fonts.regular,
    fontSize: 13.5,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 56,
    gap: 14,
  },
  loadingText: {
    fontFamily: Fonts.medium,
    fontSize: 14,
    color: Colors.textMuted,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(13, 13, 13, 0.44)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    maxHeight: '90%',
    paddingBottom: Platform.OS === 'ios' ? 32 : 20,
  },
  dragHandleWrap: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 4,
  },
  dragHandle: {
    width: 42,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#D1D5DB',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  modalTitle: {
    fontFamily: Fonts.displaySemi,
    fontSize: 19,
    color: Colors.textMain,
    flex: 1,
    marginRight: 12,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    padding: 24,
  },
  toast: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 58 : 42,
    left: 20,
    right: 20,
    zIndex: 9999,
    borderRadius: Radii.pill,
    paddingVertical: 14,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    ...Shadows.elevated,
  },
  toastText: {
    fontFamily: Fonts.semi,
    color: Colors.white,
    fontSize: 14,
    flex: 1,
  },
});
