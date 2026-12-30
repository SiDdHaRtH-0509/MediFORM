import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Platform } from 'react-native';
import { useAuth } from '../../contexts/AuthContext';
import { usePreferences } from '../../contexts/PreferencesContext';
import { storage } from '../../utils/storage';
import { COLORS, RADIUS } from '../../constants/theme';
import { Button, Badge } from '../ui/Controls';
import { FilePlus2, History, UserCheck, Settings, ArrowRight } from 'lucide-react-native';

const DRAFT_STORAGE_KEY = 'mediform_transfer_draft_v2';

export function DoctorHomeView({ onNavigate }) {
  const { user } = useAuth();
  const { borderColor, fontScale } = usePreferences();

  const unfinishedDraftInfo = useMemo(() => {
    try {
      const raw = storage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const hasMeaningfulInput = Boolean(
        (parsed.nam && parsed.nam.trim()) ||
        (parsed.pid && parsed.pid.trim()) ||
        (parsed.th && parsed.th.trim()) ||
        (parsed.pd && parsed.pd.trim()) ||
        (Array.isArray(parsed.med) && parsed.med.length > 0)
      );
      if (!hasMeaningfulInput) return null;
      return {
        label: parsed.nam?.trim() ? `Unfinished draft: ${parsed.nam.trim()}` : 'Unfinished transfer draft saved',
      };
    } catch {
      return null;
    }
  }, []);

  const doctorName = user?.name || user?.username || 'Doctor';
  const greetingName = doctorName.startsWith('Dr') ? doctorName : `Dr. ${doctorName}`;
  const isVerified = user?.verificationStatus === 'VERIFIED';

  const secondaryCards = [
    {
      key: 'history',
      title: 'Old Transfers',
      description: 'View recent transfers from the last 48 hours and minimal historical summaries.',
      actionLabel: 'Open Old Transfers',
      Icon: History,
    },
    {
      key: 'profile',
      title: 'Profile',
      description: 'Review your medical registration, hospital affiliation, and verification status.',
      actionLabel: 'Open Profile',
      Icon: UserCheck,
      badge: isVerified ? { label: 'Verified', variant: 'success' } : null,
    },
    {
      key: 'settings',
      title: 'Settings',
      description: 'Manage language, date and time format, notifications, sidebar, and privacy.',
      actionLabel: 'Open Settings',
      Icon: Settings,
    },
  ];

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Calm Greeting Header */}
      <View style={styles.greetingBlock}>
        <Text style={[styles.greetingTitle, { fontSize: 22 * fontScale }]}>
          {greetingName}
        </Text>
        <Text style={[styles.greetingSub, { fontSize: 13 * fontScale }]}>
          {user?.hospitalName || 'MediFORM Clinical Network'}
        </Text>
      </View>

      {/* Primary Action Card: New Transfer */}
      <View
        style={[
          styles.primaryCard,
          { borderColor: COLORS.primaryBorder },
        ]}
      >
        <View style={styles.primaryCardMain}>
          <View style={styles.primaryIconBox}>
            <FilePlus2 size={22} color={COLORS.primary} />
          </View>
          <View style={{ flex: 1, minWidth: 220 }}>
            <View style={styles.primaryTitleRow}>
              <Text style={[styles.primaryTitle, { fontSize: 18 * fontScale }]}>New Transfer</Text>
              {unfinishedDraftInfo && (
                <Badge label={unfinishedDraftInfo.label} variant="warning" dot />
              )}
            </View>
            <Text style={[styles.primaryDesc, { fontSize: 13 * fontScale }]}>
              Create a new patient transfer and secure clinical handoff.
            </Text>
          </View>
          <Button
            title="New Transfer"
            onPress={() => onNavigate('new')}
            variant="primary"
            size="large"
            icon={<FilePlus2 size={15} color="#FFFFFF" />}
          />
        </View>
      </View>

      {/* Three Clean Secondary Destination Cards */}
      <View style={styles.grid}>
        {secondaryCards.map(({ key, title, description, actionLabel, Icon, badge }) => (
          <TouchableOpacity
            key={key}
            activeOpacity={0.8}
            onPress={() => onNavigate(key)}
            style={[styles.card, { borderColor }]}
          >
            <View style={styles.cardTop}>
              <View style={styles.iconCircle}>
                <Icon size={18} color={COLORS.textPrimary} strokeWidth={1.8} />
              </View>
              {badge ? <Badge label={badge.label} variant={badge.variant} dot /> : null}
            </View>
            <Text style={[styles.cardTitle, { fontSize: 16 * fontScale }]}>{title}</Text>
            <Text style={[styles.cardDesc, { fontSize: 13 * fontScale }]}>{description}</Text>
            <View style={styles.cardFooter}>
              <Text style={styles.cardLink}>{actionLabel}</Text>
              <ArrowRight size={14} color={COLORS.primary} />
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 48,
    maxWidth: 1020,
    width: '100%',
    alignSelf: 'center',
  },
  greetingBlock: {
    marginBottom: 24,
  },
  greetingTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.4,
  },
  greetingSub: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 3,
  },
  primaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primary,
    padding: 22,
    marginBottom: 16,
  },
  primaryCardMain: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 16,
  },
  primaryIconBox: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 3,
  },
  primaryTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.2,
  },
  primaryDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 19,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  card: {
    flex: 1,
    minWidth: 260,
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    justifyContent: 'space-between',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.2,
    marginBottom: 5,
  },
  cardDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 19,
    marginBottom: 16,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  cardLink: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
});
