import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Switch, ActivityIndicator } from 'react-native';
import { Card, Button, Badge, PageHeader } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';
import { api } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { ShieldCheck, Bell, Building2, LogOut } from 'lucide-react-native';

const PREF_ITEMS = [
  {
    key: 'referralUpdates',
    label: 'Referral & handoff updates',
    desc: 'Receive alerts when referrals are assigned, acknowledged, or updated.',
  },
  {
    key: 'appointmentReminders',
    label: 'Appointment reminders',
    desc: 'Upcoming scheduled patient transfer and clinic intake notices.',
  },
  {
    key: 'followUpReminders',
    label: 'Follow-up & overdue alerts',
    desc: 'Notifications when scheduled patient follow-ups become due or missed.',
  },
  {
    key: 'generalCareUpdates',
    label: 'General care & system notices',
    desc: 'Non-critical platform and audit summary notifications.',
  },
];

export function AccountSettingsView({ onNavigate }) {
  const { user, logout } = useAuth();
  const [prefs, setPrefs] = useState({
    referralUpdates: true,
    appointmentReminders: true,
    followUpReminders: true,
    generalCareUpdates: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.getNotificationPreferences();
        if (active && res?.preferences) {
          setPrefs({
            referralUpdates: res.preferences.referralUpdates ?? true,
            appointmentReminders: res.preferences.appointmentReminders ?? true,
            followUpReminders: res.preferences.followUpReminders ?? true,
            generalCareUpdates: res.preferences.generalCareUpdates ?? true,
          });
        }
      } catch {
        // Keep safe defaults
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, []);

  const handleToggle = (key) => {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
    setFeedback(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.updateNotificationPreferences(prefs);
      setFeedback({ type: 'success', text: res?.message || 'Notification preferences saved.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Unable to save preferences.' });
    } finally {
      setSaving(false);
    }
  };

  const verificationStatus = user?.verificationStatus || 'UNVERIFIED';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <PageHeader
        title="Account settings"
        subtitle="Manage notification preferences, security posture, and institutional access"
      />

      {feedback ? (
        <View style={[styles.feedback, feedback.type === 'error' ? styles.feedbackErr : styles.feedbackOk]}>
          <Text style={[styles.feedbackText, { color: feedback.type === 'error' ? COLORS.critical : COLORS.success }]}>
            {feedback.text}
          </Text>
        </View>
      ) : null}

      {/* Account Identity */}
      <Card
        title="Clinician identity & organization"
        subtitle="Session credentials and verification standing"
        headerRight={
          <Badge
            label={verificationStatus === 'VERIFIED' ? 'Verified' : verificationStatus.replace(/_/g, ' ')}
            variant={
              verificationStatus === 'VERIFIED'
                ? 'success'
                : verificationStatus === 'REJECTED'
                ? 'critical'
                : verificationStatus === 'PENDING' || verificationStatus === 'RESUBMISSION_REQUIRED'
                ? 'warning'
                : 'neutral'
            }
            dot
          />
        }
      >
        <View style={styles.infoGrid}>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Clinician</Text>
            <Text style={styles.infoValue}>{user?.name || user?.username || '—'}</Text>
          </View>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Email / Login ID</Text>
            <Text style={styles.infoValue}>{user?.email || user?.username || '—'}</Text>
          </View>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Organization</Text>
            <Text style={styles.infoValue}>{user?.hospitalName || 'Not assigned'}</Text>
          </View>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Role</Text>
            <Text style={styles.infoValue}>
              {user?.isInstitutionalVerifier ? 'Physician · Institutional Verifier' : 'Attending Physician'}
            </Text>
          </View>
        </View>

        <View style={styles.quickLinks}>
          <Button
            title="Edit Profile & Credentials"
            onPress={() => onNavigate && onNavigate('profile')}
            variant="outline"
            size="small"
            icon={<ShieldCheck size={13} color={COLORS.textSecondary} />}
          />
          <Button
            title="Plans & License"
            onPress={() => onNavigate && onNavigate('plans')}
            variant="outline"
            size="small"
            icon={<Building2 size={13} color={COLORS.textSecondary} />}
          />
        </View>
      </Card>

      {/* Notification Preferences */}
      <Card
        title="Notification preferences"
        subtitle="Critical emergency transfers and security alerts are always delivered"
        headerRight={
          <Button
            title={saving ? 'Saving...' : 'Save preferences'}
            onPress={handleSave}
            disabled={saving || loading}
            variant="primary"
            size="small"
            icon={<Bell size={12} color="#FFFFFF" />}
          />
        }
      >
        {loading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.loadingText}>Loading preferences...</Text>
          </View>
        ) : (
          PREF_ITEMS.map((item, idx) => (
            <View
              key={item.key}
              style={[styles.prefRow, idx === PREF_ITEMS.length - 1 && { borderBottomWidth: 0, paddingBottom: 0 }]}
            >
              <View style={{ flex: 1, paddingRight: 16 }}>
                <Text style={styles.prefLabel}>{item.label}</Text>
                <Text style={styles.prefDesc}>{item.desc}</Text>
              </View>
              <Switch
                value={Boolean(prefs[item.key])}
                onValueChange={() => handleToggle(item.key)}
                trackColor={{ false: '#CBD5E1', true: COLORS.primary }}
                thumbColor="#FFFFFF"
              />
            </View>
          ))
        )}
      </Card>

      {/* Security & Session */}
      <Card title="Security & session" subtitle="Encrypted transfer safeguards and active session controls">
        <View style={styles.securityNote}>
          <Text style={styles.securityText}>
            All patient transfer folios use AES-256-GCM encryption, time-limited QR tokens with zero embedded PHI,
            and 6-digit clinician PIN verification. Audit logs record every creation, access, update, and acknowledgement.
          </Text>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
          <Text style={styles.colinNote}>MediFORM Clinical Platform · COLIN Tech</Text>
          <Button
            title="Sign out"
            onPress={logout}
            variant="outline"
            size="small"
            icon={<LogOut size={13} color={COLORS.critical} />}
            textStyle={{ color: COLORS.critical }}
          />
        </View>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    maxWidth: 820,
    alignSelf: 'center',
    width: '100%',
    paddingBottom: 40,
  },
  feedback: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 10,
    marginBottom: 12,
  },
  feedbackOk: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  feedbackErr: {
    backgroundColor: COLORS.criticalBg,
    borderColor: COLORS.criticalBorder,
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '600',
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  infoItem: {
    minWidth: 200,
    flex: 1,
  },
  infoLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  quickLinks: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  loadingText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  prefLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  prefDesc: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  securityNote: {
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  securityText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  colinNote: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
});
