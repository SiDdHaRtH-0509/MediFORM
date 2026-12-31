import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, ScrollView, TouchableOpacity, SafeAreaView, Image, Modal, Linking, useWindowDimensions, Platform } from 'react-native';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import { PreferencesProvider, usePreferences } from './src/contexts/PreferencesContext';
import { Card, Button, Input, Badge } from './src/components/ui/Controls';
import { Sidebar } from './src/components/ui/Sidebar';
import { DoctorHomeView } from './src/components/doctor/DoctorHomeView';
import { TransferForm } from './src/components/forms/TransferForm';
import { EmergencyReceiverScreen } from './src/components/emergency/EmergencyReceiverScreen';
import { SecureHandoffScreen } from './src/components/emergency/SecureHandoffScreen';
import { PatientQRView } from './src/components/patient/PatientQRView';
import { PatientDashboard } from './src/components/patient/PatientDashboard';
import { QRGeneratorModal } from './src/components/qr/QRGeneratorModal';
import { QRScannerModal } from './src/components/qr/QRScannerModal';
import { TransferHistoryView } from './src/components/history/TransferHistoryView';
import { PatientsDirectoryView } from './src/components/history/PatientsDirectoryView';
import { PatientTimelineView } from './src/components/history/PatientTimelineView';
import { ScreeningReferralView } from './src/components/screening/ScreeningReferralView';
import { DoctorFollowUpView } from './src/components/screening/DoctorFollowUpView';
import { DoctorMonitoringView } from './src/components/screening/DoctorMonitoringView';
import { DoctorProfileView } from './src/components/doctor/DoctorProfileView';
import { DoctorNotificationsView } from './src/components/doctor/DoctorNotificationsView';
import { SubscriptionPlansView } from './src/components/doctor/SubscriptionPlansView';
import { AccountSettingsView } from './src/components/doctor/AccountSettingsView';
import { InstitutionalVerifierView } from './src/components/verification/InstitutionalVerifierView';
import { SplashScreenLoader } from './src/components/ui/SplashScreenLoader';
import { COLORS, RADIUS } from './src/constants/theme';
import { api } from './src/services/api';
import {
  FilePlus2,
  History,
  Users,
  Bell,
  AlertTriangle,
  Activity,
  CalendarClock,
  UserCheck,
  ShieldCheck,
  Crown,
  QrCode,
  Settings,
  LogOut,
  ChevronDown,
  Menu
} from 'lucide-react-native';

function AuthScreen({ onSwitchToPatientView, onSwitchToHandoffView }) {
  const { login, register, verifyOtp, resendOtp, forgotPassword, resetPassword } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('dr_smith@gmail.com');
  const [password, setPassword] = useState('password123');
  const [hospitalName, setHospitalName] = useState('Metropolitan Trauma Hospital');

  // 2-Phase OTP & Password Reset State
  const [step, setStep] = useState('CREDENTIALS'); // 'CREDENTIALS' | 'OTP' | 'FORGOT_PASSWORD_REQUEST' | 'FORGOT_PASSWORD_RESET'
  const [challengeId, setChallengeId] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [devOtpHint, setDevOtpHint] = useState(null);
  const [resetEmail, setResetEmail] = useState('dr_smith@gmail.com');
  const [newPassword, setNewPassword] = useState('');
  const [showOtpEmailModal, setShowOtpEmailModal] = useState(false);

  const [errorMsg, setErrorMsg] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Phase 1: Submit Credentials
  const handleCredentialsSubmit = async () => {
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      let res;
      if (isRegister) {
        res = await register(username, password, 'doctor', hospitalName);
      } else {
        res = await login(username, password);
      }

      if (res && res.requireOtp) {
        setChallengeId(res.challengeId);
        setDevOtpHint(res.devOtp);
        setStep('OTP');
        setShowOtpEmailModal(true);
        startCooldownTimer();
      }
    } catch (err) {
      setErrorMsg(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  // Phase 2: Submit OTP Verification Code
  const handleVerifyOtpSubmit = async () => {
    if (!otpCode || otpCode.length !== 6) {
      setErrorMsg('Please enter a 6-digit numeric OTP code.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await verifyOtp(challengeId, otpCode);
    } catch (err) {
      setErrorMsg(err.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  // Forgot Password Phase 1: Request Reset OTP
  const handleRequestPasswordReset = async () => {
    if (!resetEmail) {
      setErrorMsg('Please enter your doctor email address.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await forgotPassword(resetEmail);
      if (res && res.challengeId) {
        setChallengeId(res.challengeId);
        setDevOtpHint(res.devOtp);
        setStep('FORGOT_PASSWORD_RESET');
        setShowOtpEmailModal(true);
        setSuccessMsg(res.message || 'Password reset OTP code generated.');
      } else {
        setSuccessMsg('If an account associated with that email exists, a password reset code has been sent.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to request password reset.');
    } finally {
      setLoading(false);
    }
  };

  // Forgot Password Phase 2: Submit OTP & New Password
  const handleResetPasswordSubmit = async () => {
    if (!otpCode || otpCode.length !== 6) {
      setErrorMsg('Please enter the 6-digit OTP code.');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters long.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await resetPassword(challengeId, otpCode, newPassword);
      setSuccessMsg(res.message || 'Password reset successfully! Please log in with your new password.');
      setStep('CREDENTIALS');
      setPassword(newPassword);
      setOtpCode('');
      setNewPassword('');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await resendOtp(challengeId);
      if (res && res.challengeId) {
        setChallengeId(res.challengeId);
        setDevOtpHint(res.devOtp);
        startCooldownTimer();
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to resend OTP.');
    } finally {
      setLoading(false);
    }
  };

  const startCooldownTimer = () => {
    setResendCooldown(60);
    const interval = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  return (
    <View style={styles.authContainer}>
      {/* POPUP MODAL NOTIFYING USER WHERE OTP WAS SENT & TO CHECK SPAM BOX */}
      {showOtpEmailModal && (
        <Modal visible={showOtpEmailModal} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={styles.modalAlertCard}>
              <View style={styles.modalIconBox}>
                <Text style={{ fontSize: 32 }}>📩</Text>
              </View>
              <Text style={styles.modalAlertTitle}>Check Your Email Inbox & Spam Folder</Text>
              <Text style={styles.modalAlertText}>
                A 6-digit verification code has been sent to:{'\n'}
                <Text style={{ fontWeight: '800', color: COLORS.primary }}>
                  {step === 'FORGOT_PASSWORD_RESET' ? resetEmail : username}
                </Text>
              </Text>
              <Text style={styles.modalAlertSub}>
                If you do not see the email in your primary inbox, please check your <Text style={{ fontWeight: '700' }}>Spam</Text> or <Text style={{ fontWeight: '700' }}>Junk</Text> folder.
              </Text>
              <Button
                title="Got It, Continue"
                onPress={() => setShowOtpEmailModal(false)}
                variant="primary"
                style={{ width: '100%', marginTop: 16 }}
              />
            </View>
          </View>
        </Modal>
      )}

      <Card style={styles.authCard}>
        <View style={styles.brandHeader}>
          <Image source={require('./assets/logo.png')} style={{ width: 76, height: 76, resizeMode: 'contain', marginBottom: 10 }} />
          <Text style={styles.brandTitle}>MediFORM V2</Text>
          <Text style={styles.brandSub}>Secure Digital Medical Transfer & Patient Handoff Platform</Text>
        </View>

        {errorMsg && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>[!] {errorMsg}</Text>
          </View>
        )}

        {successMsg && (
          <View style={styles.successBanner}>
            <Text style={styles.successBannerText}>✓ {successMsg}</Text>
          </View>
        )}

        {step === 'CREDENTIALS' ? (
          <View>
            <View style={styles.tabRow}>
              <TouchableOpacity
                onPress={() => { setIsRegister(false); setErrorMsg(null); setSuccessMsg(null); }}
                style={[styles.authTab, !isRegister && styles.authTabActive]}
              >
                <Text style={[styles.authTabText, !isRegister && styles.authTabTextActive]}>Doctor Login</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => { setIsRegister(true); setErrorMsg(null); setSuccessMsg(null); }}
                style={[styles.authTab, isRegister && styles.authTabActive]}
              >
                <Text style={[styles.authTabText, isRegister && styles.authTabTextActive]}>Doctor Register</Text>
              </TouchableOpacity>
            </View>

            <Input
              label="Doctor Email Address"
              required
              value={username}
              onChangeText={setUsername}
              placeholder="e.g. dr_smith@gmail.com"
              maxLength={80}
            />

            <Input
              label="Password"
              required
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              secureTextEntry
              maxLength={25}
            />

            {!isRegister && (
              <TouchableOpacity
                onPress={() => {
                  setResetEmail(username || 'dr_smith@gmail.com');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  setStep('FORGOT_PASSWORD_REQUEST');
                }}
                style={{ alignSelf: 'flex-end', marginTop: 2, marginBottom: 8 }}
              >
                <Text style={{ fontSize: 13, color: COLORS.primary, fontWeight: '700' }}>
                  Forgot Password?
                </Text>
              </TouchableOpacity>
            )}

            {isRegister && (
              <Input
                label="Hospital Facility Name"
                required
                value={hospitalName}
                onChangeText={setHospitalName}
                placeholder="e.g. City General Hospital"
                maxLength={150}
              />
            )}

            <Button
              title={loading ? "Generating OTP..." : "Continue to OTP Verification"}
              onPress={handleCredentialsSubmit}
              disabled={loading}
              variant="primary"
              style={{ marginTop: 14 }}
            />

            <View style={styles.patientLinkBox}>
              <Text style={styles.patientLinkSub}>Have a Transfer QR Code or Secure Handoff Link?</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                <TouchableOpacity onPress={onSwitchToPatientView}>
                  <Text style={styles.patientLinkText}>Patient QR Portal</Text>
                </TouchableOpacity>
                <Text style={{ color: COLORS.textSecondary, marginHorizontal: 8 }}>|</Text>
                <TouchableOpacity onPress={onSwitchToHandoffView}>
                  <Text style={styles.patientLinkText}>Direct Secure Handoff Link</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : step === 'FORGOT_PASSWORD_REQUEST' ? (
          /* FORGOT PASSWORD STEP 1: REQUEST OTP */
          <View>
            <Text style={styles.otpHeading}>Forgot Password</Text>
            <Text style={styles.otpSub}>
              Enter your registered doctor email address to receive a password reset OTP code.
            </Text>

            <Input
              label="Doctor Email / Username"
              required
              value={resetEmail}
              onChangeText={setResetEmail}
              placeholder="e.g. dr_smith@gmail.com"
              maxLength={80}
            />

            <Button
              title={loading ? "Sending OTP..." : "Send Password Reset OTP"}
              onPress={handleRequestPasswordReset}
              disabled={loading || !resetEmail}
              variant="primary"
              style={{ marginTop: 14 }}
            />

            <View style={styles.resendRow}>
              <TouchableOpacity onPress={() => { setStep('CREDENTIALS'); setErrorMsg(null); setSuccessMsg(null); }}>
                <Text style={styles.backLink}>← Back to Login</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : step === 'FORGOT_PASSWORD_RESET' ? (
          /* FORGOT PASSWORD STEP 2: VERIFY OTP & SET NEW PASSWORD */
          <View>
            <Text style={styles.otpHeading}>Reset Doctor Password</Text>
            <Text style={styles.otpSub}>
              Enter the 6-digit OTP reset code and choose your new password.
            </Text>

            {/* EMAIL & SPAM BOX NOTIFICATION BANNER */}
            <View style={styles.emailNoticeBox}>
              <Text style={styles.emailNoticeTitle}>📩 Check Your Email Inbox & Spam Folder</Text>
              <Text style={styles.emailNoticeText}>
                A 6-digit password reset code has been sent to <Text style={{ fontWeight: '800', color: '#0369a1' }}>{resetEmail}</Text>. If you do not see the email in your inbox, please check your <Text style={{ fontWeight: '700' }}>Spam</Text> or <Text style={{ fontWeight: '700' }}>Junk</Text> folder.
              </Text>
            </View>

            {devOtpHint && (
              <View style={styles.devOtpBanner}>
                <Text style={styles.devOtpText}>[DEV MODE OTP CODE]: <Text style={{ fontWeight: '900', fontSize: 18 }}>{devOtpHint}</Text></Text>
              </View>
            )}

            <Input
              label="6-Digit Reset OTP Code"
              required
              value={otpCode}
              onChangeText={(txt) => setOtpCode(txt.replace(/[^0-9]/g, '').slice(0, 6))}
              placeholder="e.g. 123456"
              keyboardType="numeric"
              maxLength={6}
            />

            <Input
              label="New Password"
              required
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="Minimum 6 characters (max 25)"
              secureTextEntry
              maxLength={25}
            />

            <Button
              title={loading ? "Resetting Password..." : "Reset Password & Invalidate Old Sessions"}
              onPress={handleResetPasswordSubmit}
              disabled={loading || otpCode.length !== 6 || !newPassword}
              variant="primary"
              style={{ marginTop: 14 }}
            />

            <View style={styles.resendRow}>
              <TouchableOpacity onPress={() => { setStep('CREDENTIALS'); setErrorMsg(null); setSuccessMsg(null); }}>
                <Text style={styles.backLink}>← Back to Login</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          /* STEP 2: 2-PHASE LOGIN / REGISTRATION OTP VERIFICATION SCREEN */
          <View>
            <Text style={styles.otpHeading}>Doctor OTP Verification</Text>
            <Text style={styles.otpSub}>
              Enter the 6-digit security code sent to <Text style={{ fontWeight: '700' }}>{username}</Text>
            </Text>

            {/* EMAIL & SPAM BOX NOTIFICATION BANNER */}
            <View style={styles.emailNoticeBox}>
              <Text style={styles.emailNoticeTitle}>📩 Check Your Email Inbox & Spam Folder</Text>
              <Text style={styles.emailNoticeText}>
                A 6-digit verification code has been sent to <Text style={{ fontWeight: '800', color: '#0369a1' }}>{username}</Text>. If you do not see the email in your inbox, please check your <Text style={{ fontWeight: '700' }}>Spam</Text> or <Text style={{ fontWeight: '700' }}>Junk</Text> folder.
              </Text>
            </View>

            {devOtpHint && (
              <View style={styles.devOtpBanner}>
                <Text style={styles.devOtpText}>[DEV MODE OTP CODE]: <Text style={{ fontWeight: '900', fontSize: 18 }}>{devOtpHint}</Text></Text>
              </View>
            )}

            <Input
              label="6-Digit OTP Code"
              required
              value={otpCode}
              onChangeText={(txt) => setOtpCode(txt.replace(/[^0-9]/g, '').slice(0, 6))}
              placeholder="e.g. 123456"
              keyboardType="numeric"
              maxLength={6}
            />

            <Button
              title={loading ? "Verifying..." : "Verify OTP & Sign In"}
              onPress={handleVerifyOtpSubmit}
              disabled={loading || otpCode.length !== 6}
              variant="primary"
              style={{ marginTop: 10 }}
            />

            <View style={styles.resendRow}>
              <TouchableOpacity onPress={handleResend} disabled={resendCooldown > 0}>
                <Text style={[styles.resendText, resendCooldown > 0 && { color: COLORS.textSecondary }]}>
                  {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : "Resend OTP Code"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setStep('CREDENTIALS')}>
                <Text style={styles.backLink}>← Back</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </Card>
    </View>
  );
}

const PAGE_TITLES = {
  home: 'Home',
  new: 'New Transfer',
  history: 'Old Transfers',
  patients: 'Patients',
  screenings: 'Screenings',
  followups: 'Follow-ups',
  notifications: 'Alerts',
  monitoring: 'Risk Monitor',
  profile: 'Profile',
  settings: 'Settings',
  verifier: 'Verifier',
  plans: 'Plans & License',
  timeline: 'Patient Timeline',
  receiver: 'Active Handoff',
};

function DoctorDashboard({ initialHandoffUuid = '', onOpenHandoffUuid }) {
  const { user, logout } = useAuth();
  const { sidebarCollapsed, toggleSidebar, canvasBg, borderColor } = usePreferences();
  const { width } = useWindowDimensions();
  const isMobile = width < 960;

  // Always default authenticated entry & refreshes to the dedicated Homepage ('home')
  // unless opening an explicit secure handoff deep link.
  const [activeTab, setActiveTab] = useState(initialHandoffUuid ? 'handoff' : 'home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedTransfer, setSelectedTransfer] = useState(null);
  const [selectedQrAuth, setSelectedQrAuth] = useState(null);
  const [selectedPid, setSelectedPid] = useState('');
  const [transferPrefill, setTransferPrefill] = useState(null);
  const [generatedTransferForQR, setGeneratedTransferForQR] = useState(null);
  const [showQRGenModal, setShowQRGenModal] = useState(false);
  const [showQRScanModal, setShowQRScanModal] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [activeAlertsCount, setActiveAlertsCount] = useState(0);

  useEffect(() => {
    const refreshBadges = async () => {
      try {
        const [notifRes, alertRes] = await Promise.all([
          api.getUnreadNotificationCount().catch(() => null),
          api.getMonitoringAlerts('status=ACTIVE').catch(() => null)
        ]);
        if (notifRes?.unreadCount !== undefined) setUnreadNotifs(notifRes.unreadCount);
        if (alertRes?.summary?.totalActiveAlerts !== undefined) setActiveAlertsCount(alertRes.summary.totalActiveAlerts);
      } catch (e) {}
    };
    refreshBadges();
    const timer = setInterval(refreshBadges, 20000);
    return () => clearInterval(timer);
  }, []);

  const handleTransferCreated = (transfer) => {
    setSelectedTransfer(transfer);
    setSelectedQrAuth(null);
    setTransferPrefill(null);
    setGeneratedTransferForQR(transfer);
    setShowQRGenModal(true);
    setActiveTab('receiver');
  };

  const handleShowQR = (transfer) => {
    setGeneratedTransferForQR(transfer);
    setShowQRGenModal(true);
  };

  const handleDecryptedSuccess = (transfer, qrAuth = null) => {
    setSelectedTransfer(transfer);
    setSelectedQrAuth(qrAuth);
    setActiveTab('receiver');
  };

  const navigateTo = (tab) => {
    setShowAccountMenu(false);
    setMobileMenuOpen(false);
    if (tab === 'new') {
      // Close any open overlays/modals and clear any stale prefill when opening a blank transfer form
      setShowQRScanModal(false);
      setShowQRGenModal(false);
      setTransferPrefill(null);
    }
    setActiveTab(tab);
  };

  const verificationStatus = user?.verificationStatus || 'UNVERIFIED';
  const verifDotColor =
    verificationStatus === 'VERIFIED' ? COLORS.success :
    verificationStatus === 'REJECTED' ? COLORS.critical :
    verificationStatus === 'PENDING' || verificationStatus === 'RESUBMISSION_REQUIRED' ? COLORS.warning :
    COLORS.textMuted;

  const verifLabel =
    verificationStatus === 'VERIFIED' ? 'Verified' :
    verificationStatus === 'PENDING' ? 'Pending' :
    verificationStatus === 'RESUBMISSION_REQUIRED' ? 'Resubmit' :
    verificationStatus === 'REJECTED' ? 'Rejected' :
    'Unverified';

  const doctorDisplayName = user?.name || user?.username || 'Clinician';
  const initials = doctorDisplayName
    .replace(/^Dr\.?\s+/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase() || 'DR';

  const secondaryMenuItems = [
    { key: 'profile', label: 'Profile', Icon: UserCheck },
    { key: 'verifier', label: 'Verifier', Icon: ShieldCheck },
    { key: 'plans', label: 'Plans & License', Icon: Crown },
    { key: 'settings', label: 'Settings', Icon: Settings },
  ];

  return (
    <SafeAreaView style={[styles.dashboardContainer, { backgroundColor: canvasBg }]}>
      <View style={styles.shellRow}>
        {/* Responsive Auto-Hover Sidebar (Desktop) & Drawer (Mobile) */}
        <Sidebar
          isMobile={isMobile}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          activeTab={activeTab}
          onNavigate={navigateTo}
          unreadNotifs={unreadNotifs}
          activeAlertsCount={activeAlertsCount}
          hasActiveHandoff={Boolean(selectedTransfer)}
          borderColor={borderColor}
        />

        {/* Main Column */}
        <View style={styles.shellMain}>
          {/* Compact Top Header */}
          <View style={[styles.topBar, { borderBottomColor: borderColor }]}>
            <View style={styles.headerLeft}>
              {isMobile && (
                <TouchableOpacity
                  onPress={() => setMobileMenuOpen(true)}
                  style={styles.menuToggleBtn}
                  accessibilityLabel="Open navigation menu"
                >
                  <Menu size={20} color={COLORS.textPrimary} />
                </TouchableOpacity>
              )}
              {isMobile && (
                <TouchableOpacity
                  onPress={() => navigateTo('home')}
                  style={{ flexDirection: 'row', alignItems: 'center', marginRight: 10 }}
                >
                  <Image
                    source={require('./assets/logo.png')}
                    style={{ width: 24, height: 24, resizeMode: 'contain', marginRight: 6 }}
                  />
                  <Text style={styles.logoText}>MediFORM</Text>
                </TouchableOpacity>
              )}
              {!isMobile && (
                <TouchableOpacity
                  onPress={() => navigateTo('home')}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                >
                  <Text style={styles.pageCrumb}>{PAGE_TITLES[activeTab] || 'Home'}</Text>
                  {activeTab !== 'home' && (
                    <Text style={styles.homeHintLink}>· Home</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.navActions}>
              <TouchableOpacity
                onPress={() => setShowQRScanModal(true)}
                style={styles.scanBtn}
                accessibilityLabel="Scan QR"
              >
                <QrCode size={14} color={COLORS.primary} />
                {width >= 480 && <Text style={styles.scanBtnText}>Scan QR</Text>}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => navigateTo('notifications')}
                style={styles.bellBtn}
                accessibilityLabel="Notifications"
              >
                <Bell size={16} color={COLORS.textSecondary} />
                {unreadNotifs > 0 && (
                  <View style={styles.bellBadge}>
                    <Text style={styles.bellBadgeText}>{unreadNotifs > 9 ? '9+' : unreadNotifs}</Text>
                  </View>
                )}
              </TouchableOpacity>

              <View style={[styles.headerDivider, { backgroundColor: borderColor }]} />

              <TouchableOpacity
                onPress={() => setShowAccountMenu(!showAccountMenu)}
                style={[styles.accountTrigger, showAccountMenu && styles.accountTriggerActive]}
              >
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarText}>{initials}</Text>
                  <View style={[styles.verifDot, { backgroundColor: verifDotColor }]} />
                </View>
                {width >= 680 && (
                  <View style={{ marginRight: 2, maxWidth: 160 }}>
                    <Text style={styles.doctorNameText} numberOfLines={1}>
                      {doctorDisplayName}
                    </Text>
                    <Text style={styles.doctorVerifText} numberOfLines={1}>
                      {verifLabel}
                    </Text>
                  </View>
                )}
                <ChevronDown size={14} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Main Content Area */}
          <View style={{ flex: 1 }}>
            {activeTab === 'home' && (
              <DoctorHomeView onNavigate={navigateTo} />
            )}

            {activeTab === 'new' && (
              <TransferForm
                key={transferPrefill ? transferPrefill._prefillKey : 'blank-transfer'}
                initialData={transferPrefill || undefined}
                onTransferCreated={handleTransferCreated}
              />
            )}

            {activeTab === 'patients' && (
              <PatientsDirectoryView
                onViewTimeline={(pid) => {
                  setSelectedPid(pid);
                  setActiveTab('timeline');
                }}
                onSelectTransfer={(tr) => {
                  setSelectedTransfer(tr);
                  setSelectedQrAuth(null);
                  setActiveTab('receiver');
                }}
                onNewTransferForPatient={(p) => {
                  const latest = p.latestTransfer || {};
                  setTransferPrefill({
                    _prefillKey: `${p.pid}-${Date.now()}`,
                    pid: p.pid,
                    nam: p.nam,
                    age: p.age ? String(p.age) : '',
                    gender: p.gender || 'Male',
                    bg: p.bg || 'O+',
                    contactNumber: p.contactNumber || '',
                    emergencyContact: latest.emergencyContact || '',
                    fh: user?.hospitalName || latest.fh || '',
                    th: '',
                    rt: '',
                    priority: 'Emergency',
                    referringDoctor: user?.name || user?.username || '',
                    receivingDepartment: latest.receivingDepartment || 'ICU',
                    pd: '',
                    secondaryDiagnosis: '',
                    currentCondition: '',
                    sum: '',
                    alg: p.allergies && p.allergies.length > 0 ? p.allergies : ['No Known Allergies'],
                    noKnownAllergies: !(p.allergies && p.allergies.length > 0 && !p.allergies.includes('No Known Allergies')),
                    med: [],
                    vit: { hr: null, bp: '', rr: null, spo2: null, temp: null, gcs: null, glucose: null },
                    pi: [],
                    otherDetails: [],
                    emsDispatch: {
                      ambulanceId: '',
                      ambulanceCrewName: '',
                      ambulancePhone: '',
                      referringHospitalPhone: user?.phone || '',
                      receivingHospitalPhone: '',
                      dispatchStatus: 'DISPATCHED',
                      currentLocation: { lat: null, lng: null, address: '', landmark: '', speedKmh: 0 },
                      etaMinutes: null,
                    },
                  });
                  setActiveTab('new');
                }}
              />
            )}

            {activeTab === 'notifications' && (
              <DoctorNotificationsView
                onUnreadChanged={(cnt) => setUnreadNotifs(cnt)}
                onOpenHandoffUuid={(uuid) => {
                  if (onOpenHandoffUuid) onOpenHandoffUuid(uuid);
                }}
              />
            )}

            {activeTab === 'plans' && <SubscriptionPlansView />}

            {activeTab === 'screenings' && (
              <ScreeningReferralView
                onShowQR={handleShowQR}
                onSelectTransfer={(tr) => {
                  setSelectedTransfer(tr);
                  setSelectedQrAuth(null);
                  setActiveTab('receiver');
                }}
              />
            )}

            {activeTab === 'followups' && <DoctorFollowUpView />}

            {activeTab === 'monitoring' && <DoctorMonitoringView />}

            {activeTab === 'history' && (
              <TransferHistoryView
                onSelectTransfer={(tr) => {
                  setSelectedTransfer(tr);
                  setSelectedQrAuth(null);
                  setActiveTab('receiver');
                }}
                onViewTimeline={(pid) => {
                  setSelectedPid(pid);
                  setActiveTab('timeline');
                }}
                onShowQR={handleShowQR}
              />
            )}

            {activeTab === 'profile' && <DoctorProfileView onProfileUpdated={() => {}} />}

            {activeTab === 'settings' && <AccountSettingsView onNavigate={navigateTo} />}

            {activeTab === 'verifier' && <InstitutionalVerifierView />}

            {activeTab === 'timeline' && (
              <PatientTimelineView
                pid={selectedPid || (selectedTransfer ? selectedTransfer.pid : 'PAT-2026')}
                onSelectVersion={(ver) => {
                  setSelectedTransfer(ver);
                  setSelectedQrAuth(null);
                  setActiveTab('receiver');
                }}
                onBack={() => setActiveTab('history')}
              />
            )}

            {activeTab === 'receiver' && selectedTransfer && (
              <EmergencyReceiverScreen
                transfer={selectedTransfer}
                qrAuth={selectedQrAuth}
                onAcknowledgeComplete={(updated) => setSelectedTransfer(updated)}
                onShowQR={handleShowQR}
                onClose={() => setActiveTab('history')}
              />
            )}
          </View>
        </View>
      </View>

      {/* Account Dropdown Menu */}
      {showAccountMenu && (
        <Modal
          visible={showAccountMenu}
          transparent
          animationType="none"
          onRequestClose={() => setShowAccountMenu(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={styles.menuBackdrop}
            onPress={() => setShowAccountMenu(false)}
          >
            <View style={styles.accountDropdown}>
              <View style={styles.dropdownHeader}>
                <Text style={styles.dropdownName} numberOfLines={1}>{doctorDisplayName}</Text>
                <Text style={styles.dropdownEmail} numberOfLines={1}>{user?.email || user?.username}</Text>
                <View style={styles.dropdownMetaRow}>
                  <View style={[styles.statusDotInline, { backgroundColor: verifDotColor }]} />
                  <Text style={styles.dropdownOrg} numberOfLines={1}>
                    {verifLabel} · {user?.hospitalName || 'Hospital'}
                  </Text>
                </View>
              </View>

              <View style={styles.dropdownSection}>
                {secondaryMenuItems.map(({ key, label, Icon }) => {
                  const active = activeTab === key;
                  return (
                    <TouchableOpacity
                      key={key}
                      onPress={() => navigateTo(key)}
                      style={[styles.dropdownItem, active && styles.dropdownItemActive]}
                    >
                      <Icon size={15} color={active ? COLORS.primary : COLORS.textSecondary} style={{ marginRight: 10 }} />
                      <Text style={[styles.dropdownItemText, active && styles.dropdownItemTextActive]}>
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.dropdownFooter}>
                <TouchableOpacity
                  onPress={() => {
                    setShowAccountMenu(false);
                    logout();
                  }}
                  style={styles.dropdownItem}
                >
                  <LogOut size={15} color={COLORS.critical} style={{ marginRight: 10 }} />
                  <Text style={[styles.dropdownItemText, { color: COLORS.critical }]}>Sign out</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        </Modal>
      )}

      {/* QR Modals */}
      <QRGeneratorModal
        visible={showQRGenModal}
        transfer={generatedTransferForQR}
        onClose={() => setShowQRGenModal(false)}
      />

      <QRScannerModal
        visible={showQRScanModal}
        onClose={() => setShowQRScanModal(false)}
        onDecryptedSuccess={handleDecryptedSuccess}
      />
    </SafeAreaView>
  );
}

function parseHandoffFromUrl(urlString) {
  if (!urlString) return '';
  if (urlString.includes('/handoff/')) {
    const parts = urlString.split('/handoff/');
    return parts[parts.length - 1].split('?')[0].split('#')[0] || '';
  }
  if (urlString.includes('handoff?id=')) {
    const parts = urlString.split('handoff?id=');
    return parts[parts.length - 1].split('&')[0] || '';
  }
  if (urlString.startsWith('mediform://handoff/')) {
    return urlString.replace('mediform://handoff/', '').split('?')[0] || '';
  }
  return '';
}

function MainApp() {
  const { user, loading, logout } = useAuth();
  const [showSplash, setShowSplash] = useState(true);
  const [handoffUuid, setHandoffUuid] = useState(() => {
    if (typeof window !== 'undefined' && window.location) {
      return parseHandoffFromUrl(window.location.href);
    }
    return '';
  });
  const [viewMode, setViewMode] = useState(() => {
    if (typeof window !== 'undefined' && window.location && parseHandoffFromUrl(window.location.href)) {
      return 'HANDOFF';
    }
    return 'AUTH';
  });

  // Native iOS / Android Deep Link Listener (mediform://handoff/:uuid or https://.../handoff/:uuid)
  useEffect(() => {
    Linking.getInitialURL().then((initialUrl) => {
      const uuid = parseHandoffFromUrl(initialUrl);
      if (uuid) {
        setHandoffUuid(uuid);
        setViewMode('HANDOFF');
      }
    }).catch(() => {});

    const subscription = Linking.addEventListener('url', ({ url }) => {
      const uuid = parseHandoffFromUrl(url);
      if (uuid) {
        setHandoffUuid(uuid);
        setViewMode('HANDOFF');
      }
    });
    return () => {
      if (subscription && typeof subscription.remove === 'function') {
        subscription.remove();
      }
    };
  }, []);

  if (showSplash) {
    return <SplashScreenLoader duration={1500} onFinish={() => setShowSplash(false)} />;
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <Text style={{ fontSize: 16, color: COLORS.primary }}>Loading MediFORM Clinical Network...</Text>
      </View>
    );
  }

  if (viewMode === 'HANDOFF') {
    return (
      <SecureHandoffScreen
        uuid={handoffUuid}
        onReset={() => {
          setHandoffUuid('');
          setViewMode('AUTH');
        }}
      />
    );
  }

  if (viewMode === 'PATIENT_QR') {
    return <PatientQRView onReset={() => setViewMode('AUTH')} />;
  }

  if (!user) {
    return (
      <AuthScreen
        onSwitchToPatientView={() => setViewMode('PATIENT_QR')}
        onSwitchToHandoffView={() => setViewMode('HANDOFF')}
      />
    );
  }

  if (user.role === 'patient') {
    return <PatientDashboard user={user} onLogout={logout} />;
  }

  return (
    <DoctorDashboard
      onOpenHandoffUuid={(uuid) => {
        setHandoffUuid(uuid);
        setViewMode('HANDOFF');
      }}
    />
  );
}

const IS_STAGING_ENV = process.env.EXPO_PUBLIC_APP_ENV === 'staging';

export default function App() {
  return (
    <AuthProvider>
      <PreferencesProvider>
        <View style={{ flex: 1 }}>
          {IS_STAGING_ENV ? (
            <View
              accessibilityRole="alert"
              style={{
                backgroundColor: '#92400e',
                paddingVertical: 4,
                paddingHorizontal: 12,
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 9999,
              }}
            >
              <Text style={{ color: '#fef3c7', fontSize: 11, fontWeight: '700', letterSpacing: 1 }}>
                MEDIFORM STAGING — SYNTHETIC DATA ONLY
              </Text>
            </View>
          ) : null}
          <MainApp />
        </View>
      </PreferencesProvider>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  authContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  authCard: {
    maxWidth: 450,
    width: '100%',
    padding: 24,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.4,
  },
  brandSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 4,
  },
  errorBox: {
    backgroundColor: COLORS.criticalBg,
    borderLeftWidth: 4,
    borderColor: COLORS.critical,
    padding: 10,
    borderRadius: 6,
    marginBottom: 14,
  },
  errorText: {
    color: COLORS.critical,
    fontSize: 13,
    fontWeight: '600',
  },
  successBanner: {
    backgroundColor: '#E6F4EA',
    borderLeftWidth: 4,
    borderColor: '#137333',
    padding: 10,
    borderRadius: 6,
    marginBottom: 14,
  },
  successBannerText: {
    color: '#137333',
    fontSize: 13,
    fontWeight: '600',
  },
  tabRow: {
    flexDirection: 'row',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  authTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  authTabActive: {
    borderBottomWidth: 3,
    borderBottomColor: COLORS.primary,
  },
  authTabText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  authTabTextActive: {
    color: COLORS.primary,
    fontWeight: '800',
  },
  patientLinkBox: {
    marginTop: 20,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    alignItems: 'center',
  },
  patientLinkSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  patientLinkText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  otpHeading: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.primary,
    marginBottom: 4,
  },
  otpSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 12,
  },
  devOtpBanner: {
    backgroundColor: '#E3F2FD',
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    padding: 12,
    borderRadius: 8,
    marginBottom: 14,
    alignItems: 'center',
  },
  devOtpText: {
    fontSize: 13,
    color: COLORS.primary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    zIndex: 99999,
  },
  modalAlertCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    maxWidth: 420,
    width: '100%',
    alignItems: 'center',
    boxShadow: '0 10px 30px rgba(0, 0, 0, 0.25)',
  },
  modalIconBox: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#E0F2FE',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalAlertTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.primary,
    textAlign: 'center',
    marginBottom: 10,
  },
  modalAlertText: {
    fontSize: 14,
    color: COLORS.textPrimary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 10,
  },
  modalAlertSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 8,
    width: '100%',
  },
  emailNoticeBox: {
    backgroundColor: '#E0F2FE',
    borderWidth: 1.5,
    borderColor: '#0284c7',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  emailNoticeTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0369a1',
    marginBottom: 4,
  },
  emailNoticeText: {
    fontSize: 12,
    color: '#0c4a6e',
    lineHeight: 18,
  },
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
  },
  resendText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  backLink: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  dashboardContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  shellRow: {
    flex: 1,
    flexDirection: 'row',
  },
  shellMain: {
    flex: 1,
    minWidth: 0,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuToggleBtn: {
    padding: 6,
    marginRight: 6,
    borderRadius: RADIUS.sm,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  pageCrumb: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.2,
  },
  homeHintLink: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
  bellBtn: {
    position: 'relative',
    width: 32,
    height: 32,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  bellBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: COLORS.critical,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  bellBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
  },
  doctorVerifText: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    height: 54,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    zIndex: 20,
  },
  brandCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 170,
    maxWidth: 250,
    marginRight: 12,
  },
  logoText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
    lineHeight: 18,
  },
  orgText: {
    fontSize: 11,
    color: COLORS.textMuted,
    lineHeight: 13,
  },
  inlineNav: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 54,
    gap: 2,
  },
  subNavWrapper: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  subNavScroll: {
    paddingHorizontal: 12,
  },
  subNavInner: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    gap: 4,
  },
  navLink: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    height: '100%',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  navLinkActive: {
    backgroundColor: 'transparent',
  },
  navLinkText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  navLinkTextActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },
  navUnderline: {
    position: 'absolute',
    bottom: 0,
    left: 8,
    right: 8,
    height: 2,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    backgroundColor: COLORS.primary,
  },
  navCount: {
    marginLeft: 5,
    borderRadius: 999,
    paddingHorizontal: 5,
    minWidth: 18,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navCountCritical: {
    backgroundColor: COLORS.critical,
  },
  navCountWarning: {
    backgroundColor: COLORS.warning,
  },
  navCountText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  navActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
    gap: 8,
  },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: COLORS.primarySoft,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  scanBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  headerDivider: {
    width: 1,
    height: 22,
    backgroundColor: COLORS.border,
  },
  accountTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  accountTriggerActive: {
    backgroundColor: COLORS.surfaceSubtle,
    borderColor: COLORS.border,
  },
  avatarCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  verifDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  doctorNameText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.14)',
  },
  accountDropdown: {
    position: 'absolute',
    top: 52,
    right: 16,
    width: 256,
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    boxShadow: '0 12px 28px rgba(15, 23, 42, 0.14)',
    overflow: 'hidden',
  },
  dropdownHeader: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surfaceSubtle,
  },
  dropdownName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  dropdownEmail: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  dropdownMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  statusDotInline: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  dropdownOrg: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textSecondary,
    flex: 1,
  },
  dropdownSection: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  dropdownFooter: {
    paddingVertical: 6,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  dropdownItemActive: {
    backgroundColor: COLORS.primarySoft,
  },
  dropdownItemText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  dropdownItemTextActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  }
});
