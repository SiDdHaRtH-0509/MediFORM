import React from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { COLORS, RADIUS } from '../../constants/theme';

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'medium',
  disabled = false,
  icon = null,
  style = {},
  textStyle = {},
}) {
  const palette = {
    primary: { bg: COLORS.primary, border: COLORS.primary, text: '#FFFFFF' },
    secondary: { bg: '#FFFFFF', border: COLORS.borderStrong, text: COLORS.textPrimary },
    success: { bg: COLORS.success, border: COLORS.success, text: '#FFFFFF' },
    critical: { bg: COLORS.critical, border: COLORS.critical, text: '#FFFFFF' },
    danger: { bg: COLORS.critical, border: COLORS.critical, text: '#FFFFFF' },
    outline: { bg: '#FFFFFF', border: COLORS.borderStrong, text: COLORS.textPrimary },
    outlinePrimary: { bg: COLORS.primarySoft, border: COLORS.primaryBorder, text: COLORS.primary },
    ghost: { bg: 'transparent', border: 'transparent', text: COLORS.textSecondary },
  };

  const theme = palette[variant] || palette.primary;

  const sizeStyles = {
    small: { paddingVertical: 6, paddingHorizontal: 11, borderRadius: RADIUS.sm, fontSize: 12 },
    medium: { paddingVertical: 9, paddingHorizontal: 15, borderRadius: RADIUS.md, fontSize: 13 },
    large: { paddingVertical: 11, paddingHorizontal: 20, borderRadius: RADIUS.md, fontSize: 14 },
  };
  const sz = sizeStyles[size] || sizeStyles.medium;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.button,
        {
          backgroundColor: theme.bg,
          borderColor: theme.border,
          borderWidth: variant === 'ghost' ? 0 : 1,
          paddingVertical: sz.paddingVertical,
          paddingHorizontal: sz.paddingHorizontal,
          borderRadius: sz.borderRadius,
        },
        disabled && styles.disabled,
        Platform.OS === 'web' && !disabled && { cursor: 'pointer' },
        style,
      ]}
      activeOpacity={0.75}
    >
      <View style={styles.buttonContent}>
        {icon && <View style={{ marginRight: title ? 6 : 0 }}>{icon}</View>}
        {title ? (
          <Text style={[styles.buttonText, { color: theme.text, fontSize: sz.fontSize }, textStyle]}>
            {title}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

export function Card({ children, title, subtitle, style, headerRight, noPadding = false, headerStyle = {} }) {
  return (
    <View style={[styles.card, style]}>
      {(title || subtitle || headerRight) && (
        <View style={[styles.cardHeader, noPadding && { paddingHorizontal: 16, paddingTop: 14 }, headerStyle]}>
          <View style={{ flex: 1, marginRight: 8 }}>
            {title ? <Text style={styles.cardTitle}>{title}</Text> : null}
            {subtitle ? <Text style={styles.cardSubtitle}>{subtitle}</Text> : null}
          </View>
          {headerRight}
        </View>
      )}
      <View style={noPadding ? null : styles.cardBody}>{children}</View>
    </View>
  );
}

export function Input({
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
  numberOfLines,
  maxLength,
  counterText,
  error,
  required,
  keyboardType,
  secureTextEntry,
  onSubmitEditing,
  style,
  inputStyle,
  editable = true,
  hint,
}) {
  return (
    <View style={[styles.inputContainer, style]}>
      {(label || counterText) && (
        <View style={styles.labelRow}>
          {label ? (
            <Text style={styles.label}>
              {label}
              {required && <Text style={{ color: COLORS.critical }}> *</Text>}
            </Text>
          ) : (
            <View />
          )}
          {counterText ? (
            <Text style={[styles.counterText, error && { color: COLORS.critical, fontWeight: '600' }]}>
              {counterText}
            </Text>
          ) : null}
        </View>
      )}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        multiline={multiline}
        numberOfLines={numberOfLines}
        maxLength={maxLength}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        onSubmitEditing={onSubmitEditing}
        editable={editable}
        style={[
          styles.input,
          multiline && {
            minHeight: numberOfLines ? numberOfLines * 22 + 16 : 74,
            textAlignVertical: 'top',
            paddingTop: 9,
          },
          !editable && { backgroundColor: COLORS.surfaceMuted, color: COLORS.textSecondary },
          error && { borderColor: COLORS.critical, backgroundColor: '#FFFBFB' },
          inputStyle,
        ]}
        placeholderTextColor={COLORS.placeholder}
      />
      {hint && !error ? <Text style={styles.hintText}>{hint}</Text> : null}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

export function Badge({ label, text, variant = 'neutral', style, dot = false }) {
  const display = label !== undefined ? label : text;
  const stylesMap = {
    critical: { bg: COLORS.criticalBg, color: COLORS.critical, border: COLORS.criticalBorder },
    danger: { bg: COLORS.criticalBg, color: COLORS.critical, border: COLORS.criticalBorder },
    warning: { bg: COLORS.warningBg, color: COLORS.warning, border: COLORS.warningBorder },
    success: { bg: COLORS.successBg, color: COLORS.success, border: COLORS.successBorder },
    info: { bg: COLORS.primarySoft, color: COLORS.primary, border: COLORS.primaryBorder },
    primary: { bg: COLORS.primarySoft, color: COLORS.primary, border: COLORS.primaryBorder },
    neutral: { bg: COLORS.surfaceMuted, color: COLORS.textSecondary, border: COLORS.border },
    secondary: { bg: COLORS.surfaceMuted, color: COLORS.textSecondary, border: COLORS.border },
    outline: { bg: '#FFFFFF', color: COLORS.textSecondary, border: COLORS.borderStrong },
  };

  const current = stylesMap[variant] || stylesMap.neutral;

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: current.bg, borderColor: current.border },
        style,
      ]}
    >
      {dot && <View style={[styles.badgeDot, { backgroundColor: current.color }]} />}
      <Text style={[styles.badgeText, { color: current.color }]} numberOfLines={1}>
        {display}
      </Text>
    </View>
  );
}

export function AlertCard({ type = 'critical', title, message, style }) {
  const isCrit = type === 'critical' || type === 'danger';
  const color = isCrit ? COLORS.critical : COLORS.warning;
  const bg = isCrit ? COLORS.criticalBg : COLORS.warningBg;
  const border = isCrit ? COLORS.criticalBorder : COLORS.warningBorder;
  return (
    <View
      style={[
        styles.alertCard,
        { backgroundColor: bg, borderColor: border, borderLeftColor: color },
        style,
      ]}
    >
      <Text style={[styles.alertTitle, { color }]}>
        {title || (isCrit ? 'Critical Alert' : 'Clinical Attention Required')}
      </Text>
      {message ? <Text style={styles.alertMessage}>{message}</Text> : null}
    </View>
  );
}

export function PageHeader({ title, subtitle, right }) {
  return (
    <View style={styles.pageHeader}>
      <View style={{ flex: 1, marginRight: 12 }}>
        <Text style={styles.pageHeaderTitle}>{title}</Text>
        {subtitle ? <Text style={styles.pageHeaderSub}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={styles.pageHeaderRight}>{right}</View> : null}
    </View>
  );
}

export function EmptyState({ title, subtitle, action, icon }) {
  return (
    <View style={styles.emptyState}>
      {icon ? <View style={{ marginBottom: 10 }}>{icon}</View> : null}
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySub}>{subtitle}</Text> : null}
      {action ? <View style={{ marginTop: 14 }}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  disabled: {
    opacity: 0.45,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  cardBody: {
    padding: 16,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
    letterSpacing: -0.1,
  },
  cardSubtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  inputContainer: {
    marginBottom: 10,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
    minHeight: 17,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  counterText: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  input: {
    backgroundColor: COLORS.inputBg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  hintText: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 3,
  },
  errorText: {
    color: COLORS.critical,
    fontSize: 11,
    fontWeight: '500',
    marginTop: 3,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  alertCard: {
    borderWidth: 1,
    borderLeftWidth: 3,
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 12,
  },
  alertTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 2,
  },
  alertMessage: {
    fontSize: 12,
    color: COLORS.textPrimary,
    lineHeight: 18,
  },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    flexWrap: 'wrap',
    gap: 8,
  },
  pageHeaderTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
  },
  pageHeaderSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  pageHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  emptySub: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 380,
    lineHeight: 18,
  },
});
