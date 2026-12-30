import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Switch, TouchableOpacity, ActivityIndicator, Platform } from 'react-native';
import { Card, Button, Badge, Input, PageHeader } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';
import { api } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { usePreferences } from '../../contexts/PreferencesContext';
import { ShieldCheck, Bell, LogOut, Lock, HelpCircle, FileText, Info, Check } from 'lucide-react-native';

const NOTIFICATION_PREFS = [
  {
    key: 'referralUpdates',
    label: 'Referral notifications',
    desc: 'Alerts when referrals are assigned, acknowledged, or updated.',
  },
  {
    key: 'appointmentReminders',
    label: 'Appointment reminders',
    desc: 'Upcoming scheduled transfer and clinic intake notices.',
  },
  {
    key: 'followUpReminders',
    label: 'Follow-up reminders',
    desc: 'Alerts when patient follow-up visits become due or overdue.',
  },
  {
    key: 'generalCareUpdates',
    label: 'General care notifications',
    desc: 'Non-critical platform and care coordination updates.',
  },
];

const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'Hindi' },
  { value: 'es', label: 'Spanish' },
];

const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'];
const TIME_FORMATS = [
  { value: '24h', label: '24-hour (14:30)' },
  { value: '12h', label: '12-hour (02:30 PM)' },
];

const THEMES = [
  { value: 'clinical', label: 'Light Clinical' },
  { value: 'neutral', label: 'Cool Neutral' },
];

function SegmentedPicker({ options, value, onChange }) {
  return (
    <View style={styles.segRow}>
      {options.map((opt) => {
        const optVal = typeof opt === 'string' ? opt : opt.value;
        const optLabel = typeof opt === 'string' ? opt : opt.label;
        const active = value === optVal;
        return (
          <TouchableOpacity
            key={optVal}
            onPress={() => onChange(optVal)}
            style={[styles.segBtn, active && styles.segBtnActive]}
          >
            <Text style={[styles.segText, active && styles.segTextActive]}>{optLabel}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function AccountSettingsView({ onNavigate }) {
  const { user, logout, forgotPassword, resetPassword } = useAuth();
  const {
    prefs,
    updatePref,
    resetPreferences,
    sidebarCollapsed,
    setSidebarCollapsed,
    formatDateTime,
  } = usePreferences();

  const [notifPrefs, setNotifPrefs] = useState({
    referralUpdates: true,
    appointmentReminders: true,
    followUpReminders: true,
    generalCareUpdates: true,
  });
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Real Password Reset Flow via existing OTP endpoints
  const [pwStep, setPwStep] = useState('IDLE'); // 'IDLE' | 'OTP'
  const [pwChallengeId, setPwChallengeId] = useState(null);
  const [pwOtp, setPwOtp] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwDevHint, setPwDevHint] = useState(null);
  const [pwBusy, setPwBusy] = useState(false);

  // Application Info Panel
  const [activeInfoTab, setActiveInfoTab] = useState(null); // 'help' | 'terms' | null

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoadingPrefs(true);
      try {
        const res = await api.getNotificationPreferences();
        if (mounted && res?.preferences) {
          setNotifPrefs({
            referralUpdates: res.preferences.referralUpdates ?? true,
            appointmentReminders: res.preferences.appointmentReminders ?? true,
            followUpReminders: res.preferences.followUpReminders ?? true,
            generalCareUpdates: res.preferences.generalCareUpdates ?? true,
          });
        }
      } catch {
        // Keep safe defaults
      } finally {
        if (mounted) setLoadingPrefs(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, []);

  const handleToggleNotif = (key) => {
    setNotifPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
    setFeedback(null);
  };

  const handleSaveNotifications = async () => {
    setSavingPrefs(true);
    setFeedback(null);
    try {
      const res = await api.updateNotificationPreferences(notifPrefs);
      setFeedback({ type: 'success', text: res?.message || 'Notification preferences saved.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save notification preferences.' });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleRequestPasswordReset = async () => {
    const email = user?.email || user?.username;
    if (!email) return;
    setPwBusy(true);
    setFeedback(null);
    try {
      const res = await forgotPassword(email);
      if (res?.challengeId) {
        setPwChallengeId(res.challengeId);
        setPwDevHint(res.devOtp || null);
        setPwStep('OTP');
        setFeedback({ type: 'success', text: `Verification code sent to ${email}.` });
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Unable to start password reset.' });
    } finally {
      setPwBusy(false);
    }
  };

  const handleConfirmPasswordReset = async () => {
    if (pwOtp.length !== 6 || pwNew.length < 6) {
      setFeedback({ type: 'error', text: 'Enter the 6-digit OTP and a password of at least 6 characters.' });
      return;
    }
    setPwBusy(true);
    setFeedback(null);
    try {
      const res = await resetPassword(pwChallengeId, pwOtp, pwNew);
      setPwStep('IDLE');
      setPwOtp('');
      setPwNew('');
      setPwDevHint(null);
      setFeedback({ type: 'success', text: res?.message || 'Password updated successfully.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to reset password.' });
    } finally {
      setPwBusy(false);
    }
  };

  const verificationStatus = user?.verificationStatus || 'UNVERIFIED';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <PageHeader
        title="Settings"
        subtitle="General, notification, interface, privacy, and application preferences"
      />

      {feedback ? (
        <View style={[styles.feedback, feedback.type === 'error' ? styles.feedbackErr : styles.feedbackOk]}>
          <Check size={14} color={feedback.type === 'error' ? COLORS.critical : COLORS.success} />
          <Text style={[styles.feedbackText, { color: feedback.type === 'error' ? COLORS.critical : COLORS.success }]}>
            {feedback.text}
          </Text>
        </View>
      ) : null}

      {/* A. GENERAL */}
      <Card
        title="A. General"
        subtitle="Language preference, date and time format, and display theme"
      >
        <View style={styles.settingRow}>
          <View style={styles.settingTextCol}>
            <Text style={styles.settingLabel}>Language</Text>
            <Text style={styles.settingDesc}>Preferred display language for clinical handoff notes and summaries</Text>
          </View>
          <SegmentedPicker
            options={LANGUAGES}
            value={prefs.language}
            onChange={(v) => updatePref('language', v)}
          />
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingTextCol}>
            <Text style={styles.settingLabel}>Date format</Text>
            <Text style={styles.settingDesc}>Preview: {formatDateTime(new Date().toISOString())}</Text>
          </View>
          <SegmentedPicker
            options={DATE_FORMATS}
            value={prefs.dateFormat}
            onChange={(v) => updatePref('dateFormat', v)}
          />
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingTextCol}>
            <Text style={styles.settingLabel}>Time format</Text>
            <Text style={styles.settingDesc}>Applied across recent transfers and historical summaries</Text>
          </View>
          <SegmentedPicker
            options={TIME_FORMATS}
            value={prefs.timeFormat}
            onChange={(v) => updatePref('timeFormat', v)}
          />
        </View>

        <View style={[styles.settingRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
          <View style={styles.settingTextCol}>
            <Text style={styles.settingLabel}>Surface theme</Text>
            <Text style={styles.settingDesc}>Choose subtle neutral backdrop contrast</Text>
          </View>
          <SegmentedPicker
            options={THEMES}
            value={prefs.theme}
            onChange={(v) => updatePref('theme', v)}
          />
        </View>
      </Card>

      {/* B. NOTIFICATIONS */}
      <Card
        title="B. Notifications"
        subtitle="Synced with your MediFORM account. Critical emergency alerts are always delivered."
        headerRight={
          <Button
            title={savingPrefs ? 'Saving...' : 'Save'}
            onPress={handleSaveNotifications}
            disabled={savingPrefs || loadingPrefs}
            variant="primary"
            size="small"
            icon={<Bell size={12} color="#FFFFFF" />}
          />
        }
      >
        {loadingPrefs ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.loadingText}>Loading notification preferences...</Text>
          </View>
        ) : (
          NOTIFICATION_PREFS.map((item, idx) => (
            <View
              key={item.key}
              style={[
                styles.settingRow,
                idx === NOTIFICATION_PREFS.length - 1 && { borderBottomWidth: 0, paddingBottom: 0 },
              ]}
            >
              <View style={styles.settingTextCol}>
                <Text style={styles.settingLabel}>{item.label}</Text>
                <Text style={styles.settingDesc}>{item.desc}</Text>
              </View>
              <Switch
                value={Boolean(notifPrefs[item.key])}
                onValueChange={() => handleToggleNotif(item.key)}
                trackColor={{ false: '#CBD5E1', true: COLORS.primary }}
                thumbColor="#FFFFFF"
              />
            </View>
          ))
        )}
      </Card>

      {/* C. INTERFACE */}
      <Card
        title="C. Interface"
        subtitle="Navigation sidebar persistence and clinical readability preferences"
        headerRight={
          <Button
            title="Reset defaults"
            onPress={resetPreferences}
            variant="ghost"
            size="small"
          />
        }
      >
        <View style={styles.settingRow}>
          <View style={styles.settingTextCol}>
            <Text style={styles.settingLabel}>Sidebar layout</Text>
            <Text style={styles.settingDesc}>Saved across sessions; never overrides default Homepage routing</Text>
          </View>
          <SegmentedPicker
            options={[
              { value: 'expanded', label: 'Expanded' },
              { value: 'collapsed', label: 'Collapsed' },
            ]}
            value={sidebarCollapsed ? 'collapsed' : 'expanded'}
            onChange={(v) => setSidebarCollapsed(v === 'collapsed')}
          />
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingTextCol}>
            <Text style={styles.settingLabel}>Text size</Text>
            <Text style={styles.settingDesc}>Adjust interface readability on hospital workstations</Text>
          </View>
          <SegmentedPicker
            options={[
              { value: 'standard', label: 'Standard' },
              { value: 'large', label: 'Large' },
            ]}
            value={prefs.textSize}
            onChange={(v) => updatePref('textSize', v)}
          />
        </View>

        <View style={[styles.settingRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
          <View style={styles.settingTextCol}>
            <Text style={styles.settingLabel}>High-contrast borders</Text>
            <Text style={styles.settingDesc}>Increase border definition for bright ER environments</Text>
          </View>
          <Switch
            value={Boolean(prefs.highContrast)}
            onValueChange={(v) => updatePref('highContrast', v)}
            trackColor={{ false: '#CBD5E1', true: COLORS.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
      </Card>

      {/* D. PRIVACY & SECURITY */}
      <Card
        title="D. Privacy & Security"
        subtitle="Account security, active session, password management, and data minimization"
        headerRight={
          <Badge
            label={verificationStatus === 'VERIFIED' ? 'Verified' : verificationStatus.replace(/_/g, ' ')}
            variant={verificationStatus === 'VERIFIED' ? 'success' : 'warning'}
            dot
          />
        }
      >
        <View style={styles.infoGrid}>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Signed in as</Text>
            <Text style={styles.infoValue}>{user?.email || user?.username || '—'}</Text>
          </View>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Organization</Text>
            <Text style={styles.infoValue}>{user?.hospitalName || 'Not assigned'}</Text>
          </View>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Authentication</Text>
            <Text style={styles.infoValue}>2-Phase Email OTP · JWT Session</Text>
          </View>
        </View>

        <View style={styles.privacyNotice}>
          <ShieldCheck size={15} color={COLORS.success} />
          <Text style={styles.privacyNoticeText}>
            Transfer folios are encrypted with AES-256-GCM and zero-PHI QR tokens. Records older than 48 hours are restricted to minimal 4-field summaries server-side without deleting clinical records.
          </Text>
        </View>

        {/* Password Change via real OTP flow */}
        <View style={styles.actionDivider} />
        <View style={styles.settingRow}>
          <View style={styles.settingTextCol}>
            <Text style={styles.settingLabel}>Password management</Text>
            <Text style={styles.settingDesc}>Reset your account password securely using a 6-digit email OTP</Text>
          </View>
          {pwStep === 'IDLE' && (
            <Button
              title={pwBusy ? 'Sending...' : 'Send reset OTP'}
              onPress={handleRequestPasswordReset}
              disabled={pwBusy}
              variant="outline"
              size="small"
              icon={<Lock size={12} color={COLORS.textPrimary} />}
            />
          )}
        </View>

        {pwStep === 'OTP' && (
          <View style={styles.pwBox}>
            {pwDevHint ? (
              <Text style={styles.devHint}>Dev mode OTP: {pwDevHint}</Text>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Input
                  label="6-digit OTP"
                  value={pwOtp}
                  onChangeText={(t) => setPwOtp(t.replace(/[^0-9]/g, '').slice(0, 6))}
                  placeholder="123456"
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1.5, minWidth: 200 }}>
                <Input
                  label="New password"
                  value={pwNew}
                  onChangeText={setPwNew}
                  placeholder="Minimum 6 characters"
                  secureTextEntry
                  maxLength={25}
                />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
              <Button title="Cancel" onPress={() => setPwStep('IDLE')} variant="outline" size="small" />
              <Button
                title={pwBusy ? 'Updating...' : 'Update password'}
                onPress={handleConfirmPasswordReset}
                disabled={pwBusy || pwOtp.length !== 6 || pwNew.length < 6}
                variant="primary"
                size="small"
              />
            </View>
          </View>
        )}

        <View style={styles.sessionFooter}>
          <Button
            title="Edit Profile & Verification"
            onPress={() => onNavigate && onNavigate('profile')}
            variant="outline"
            size="small"
          />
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

      {/* E. APPLICATION */}
      <Card
        title="E. Application"
        subtitle="About MediFORM, version details, clinical support, and privacy terms"
      >
        <View style={styles.appMetaRow}>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Application</Text>
            <Text style={styles.infoValue}>MediFORM Clinical Handoff Platform</Text>
          </View>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>Version</Text>
            <Text style={styles.infoValue}>v2.4.0 · COLIN Tech</Text>
          </View>
        </View>

        <View style={styles.appLinks}>
          <TouchableOpacity
            onPress={() => setActiveInfoTab(activeInfoTab === 'help' ? null : 'help')}
            style={[styles.appLinkBtn, activeInfoTab === 'help' && styles.appLinkBtnActive]}
          >
            <HelpCircle size={13} color={COLORS.textSecondary} />
            <Text style={styles.appLinkText}>Help & support</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setActiveInfoTab(activeInfoTab === 'terms' ? null : 'terms')}
            style={[styles.appLinkBtn, activeInfoTab === 'terms' && styles.appLinkBtnActive]}
          >
            <FileText size={13} color={COLORS.textSecondary} />
            <Text style={styles.appLinkText}>Terms & privacy</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onNavigate && onNavigate('plans')}
            style={styles.appLinkBtn}
          >
            <Info size={13} color={COLORS.textSecondary} />
            <Text style={styles.appLinkText}>Plans & License</Text>
          </TouchableOpacity>
        </View>

        {activeInfoTab === 'help' && (
          <View style={styles.infoDrawer}>
            <Text style={styles.infoDrawerTitle}>Clinical Support</Text>
            <Text style={styles.infoDrawerText}>
              For emergency transfer issues, QR/PIN verification assistance, or institutional verifier onboarding, contact your hospital IT desk or MediFORM clinical operations support.
            </Text>
          </View>
        )}

        {activeInfoTab === 'terms' && (
          <View style={styles.infoDrawer}>
            <Text style={styles.infoDrawerTitle}>Terms & Privacy Policy</Text>
            <Text style={styles.infoDrawerText}>
              MediFORM enforces role-based access control, patient consent verification, immutable audit trails, and 48-hour rolling history data minimization. Clinical records are retained strictly in accordance with applicable institutional retention policies.
            </Text>
          </View>
        )}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    maxWidth: 880,
    alignSelf: 'center',
    width: '100%',
    paddingBottom: 48,
  },
  feedback: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
    flex: 1,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  settingTextCol: {
    flex: 1,
    minWidth: 200,
    paddingRight: 8,
  },
  settingLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  settingDesc: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  segRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 2,
    gap: 2,
  },
  segBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm - 1,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  segBtnActive: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  segText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  segTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '600',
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
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginBottom: 12,
  },
  infoItem: {
    flex: 1,
    minWidth: 180,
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
  privacyNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 11,
  },
  privacyNoticeText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  actionDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginTop: 12,
  },
  pwBox: {
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 12,
    marginTop: 10,
  },
  devHint: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
    marginBottom: 8,
  },
  sessionFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    flexWrap: 'wrap',
    gap: 8,
  },
  appMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginBottom: 12,
  },
  appLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  appLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  appLinkBtnActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
  },
  appLinkText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  infoDrawer: {
    marginTop: 12,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  infoDrawerTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 3,
  },
  infoDrawerText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
});
