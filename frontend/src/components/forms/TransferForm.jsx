import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Platform,
} from 'react-native';
import { useAuth } from '../../contexts/AuthContext';
import { PatientIdentitySection } from './PatientIdentitySection';
import { TransferInformationSection } from './TransferInformationSection';
import { EmsLocationContactSection } from './EmsLocationContactSection';
import { ClinicalInformationSection } from './ClinicalInformationSection';
import { AllergySection } from './AllergySection';
import { MedicationSection } from './MedicationSection';
import { VitalsSection } from './VitalsSection';
import { InvestigationSection } from './InvestigationSection';
import { OtherDetailsSection } from './OtherDetailsSection';
import { ReviewAndSubmitSection } from './ReviewAndSubmitSection';
import { AIHandoverModal } from '../ui/AIHandoverModal';
import { Button, Badge, Card, AlertCard } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';
import { api } from '../../services/api';
import { storage } from '../../utils/storage';
import { calculateNEWS2, checkDrugAllergyConflicts } from '../../utils/clinicalDecisionSupport';
import {
  Check,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  ShieldCheck,
  RotateCcw,
  Sparkles,
  CheckSquare,
  Square,
  X,
  ArrowRight,
  Layers,
  LayoutList,
} from 'lucide-react-native';

const DRAFT_STORAGE_KEY = 'mediform_transfer_draft_v2';

const generateUUID = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 10);
};

const getInitialFormData = () => ({
  pid: '',
  nam: '',
  age: '',
  gender: '',
  bg: '',
  contactNumber: '',
  emergencyContact: '',
  fh: '',
  th: '',
  rt: '',
  priority: '',
  referringDoctor: '',
  receivingDepartment: '',
  pd: '',
  secondaryDiagnosis: '',
  currentCondition: '',
  sum: '',
  alg: [],
  noKnownAllergies: false,
  med: [],
  vit: { hr: null, bp: '', rr: null, spo2: null, temp: null, gcs: null, glucose: null },
  pi: [],
  otherDetails: [],
  emsDispatch: {
    ambulanceId: '',
    ambulanceCrewName: '',
    ambulancePhone: '',
    referringHospitalPhone: '',
    receivingHospitalPhone: '',
    dispatchStatus: '',
    currentLocation: { lat: null, lng: null, address: '', landmark: '', speedKmh: 0 },
    etaMinutes: null,
  },
});

const CLINICAL_TEMPLATES = [
  {
    id: 'stemi',
    label: 'STEMI',
    patch: {
      priority: 'Emergency',
      receivingDepartment: 'Cardiology CCU',
      pd: 'Acute ST-Elevation Myocardial Infarction (STEMI)',
      rt: 'Urgent Primary PCI / Cath Lab Intervention',
      currentCondition: 'Hemodynamically monitored, on O2 & antiplatelets',
      sum: 'Acute onset retrosternal chest pain with diaphoresis. 12-lead ECG confirms ST elevation. Loading antiplatelet and anticoagulation initiated; urgent Cath Lab transfer requested.',
      med: [
        { n: 'Aspirin', d: '300 mg', r: 'PO', frequency: 'STAT', notes: 'Loading dose given' },
        { n: 'Heparin', d: '5000 IU', r: 'IV', frequency: 'STAT', notes: 'Critical anticoagulation' },
      ],
      pi: ['ECG 12-Lead [Abnormal]: ST elevation', 'Troponin-I [Pending]'],
    },
  },
  {
    id: 'trauma',
    label: 'Polytrauma',
    patch: {
      priority: 'Emergency',
      receivingDepartment: 'Emergency / Trauma',
      pd: 'Polytrauma Secondary to Road Traffic Accident',
      rt: 'Level-1 Trauma Center surgical & neuro-critical evaluation',
      currentCondition: 'C-spine immobilized, two 18G IV lines patent',
      sum: 'High-velocity road traffic accident. Primary survey completed (ATLS). Airway maintained, C-spine collar applied, fluid resuscitation ongoing. Requires urgent CT trauma series & surgical review.',
      med: [
        { n: 'Normal Saline 0.9%', d: '1000 ml', r: 'IV', frequency: 'Infusion', notes: 'Trauma bolus running' },
        { n: 'Tranexamic Acid', d: '1 g', r: 'IV', frequency: 'STAT', notes: 'Critical hemorrhage control' },
      ],
      pi: ['FAST Ultrasound [Completed]', 'CT Brain [Pending]'],
    },
  },
  {
    id: 'stroke',
    label: 'Acute Stroke',
    patch: {
      priority: 'Emergency',
      receivingDepartment: 'Neuro ICU',
      pd: 'Acute Cerebrovascular Accident (Suspected Ischemic Stroke)',
      rt: 'Urgent Neurology / Thrombolysis / Mechanical Thrombectomy window',
      currentCondition: 'Acute focal neurological deficit, airway protected',
      sum: 'Sudden onset hemiparesis and slurred speech within thrombolysis window. Airway patent, BP monitored closely. Urgent NCCT Brain & Stroke Team activation requested.',
      pi: ['CT Brain [Pending]: Rule out hemorrhage', 'Blood Glucose [Completed]'],
    },
  },
  {
    id: 'sepsis',
    label: 'Sepsis',
    patch: {
      priority: 'Urgent',
      receivingDepartment: 'ICU',
      pd: 'Severe Sepsis with Hemodynamic Instability',
      rt: 'Tertiary ICU care, vasopressor titration & multi-organ support',
      currentCondition: 'Unstable / On Inotropes',
      sum: 'Febrile with tachycardia, hypotension and elevated lactate. Broad-spectrum IV antibiotics and crystalloid resuscitation started. Requires ICU bed and invasive monitoring.',
      med: [
        { n: 'Ceftriaxone', d: '2 g', r: 'IV', frequency: 'STAT', notes: 'Empirical antibiotic' },
        { n: 'Noradrenaline', d: '4 mg', r: 'IV', frequency: 'Infusion', notes: 'Critical vasopressor titration' },
      ],
      pi: ['ABG [Abnormal]: Elevated lactate', 'CBC [Pending]'],
    },
  },
];

const SECTIONS = [
  { key: 'sec_1', num: '1', short: 'Patient', required: true },
  { key: 'sec_2', num: '2', short: 'Routing', required: true },
  { key: 'sec_3', num: '3', short: 'Assessment', required: false },
  { key: 'sec_4', num: '4', short: 'Diagnosis', required: true },
  { key: 'sec_5', num: '5', short: 'Meds & Vitals', required: false },
  { key: 'sec_6', num: '6', short: 'Labs', required: false },
  { key: 'sec_7', num: '7', short: 'Orders', required: false },
  { key: 'sec_8', num: '8', short: 'Review', required: false },
];

function hasMeaningfulDraftData(d) {
  if (!d || typeof d !== 'object') return false;
  return Boolean(
    (d.nam && d.nam.trim()) ||
    (d.pid && d.pid.trim()) ||
    (d.th && d.th.trim()) ||
    (d.pd && d.pd.trim()) ||
    (d.sum && d.sum.trim()) ||
    (Array.isArray(d.med) && d.med.length > 0) ||
    (Array.isArray(d.pi) && d.pi.length > 0) ||
    (Array.isArray(d.otherDetails) && d.otherDetails.length > 0)
  );
}

export function TransferForm({ onTransferCreated, initialData }) {
  const { user } = useAuth();
  const scrollViewRef = useRef(null);
  const sectionYPositions = useRef({});
  const idempotencyKeyRef = useRef(generateUUID());
  const isDirtyRef = useRef(false);

  // Always start with a completely blank form so clinicians enter everything manually.
  // Never silently auto-fill sections from stale browser drafts.
  const [formData, setFormData] = useState(() => {
    if (initialData) return { ...getInitialFormData(), ...initialData };
    return getInitialFormData();
  });

// Patient transfer form drafts remain strictly in React memory for the active screen session.
// Never persist unencrypted PHI in localStorage or sessionStorage across refreshes, tabs, or users.
function readEphemeralDraft() {
  return null;
}

function writeEphemeralDraft() {
  // Intentionally no-op: no browser persistence of sensitive clinical data.
}

function clearEphemeralDraft() {
  try {
    if (typeof window !== 'undefined') {
      if (window.sessionStorage) window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      if (window.localStorage) window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    }
  } catch (_) {}
  storage.removeItem(DRAFT_STORAGE_KEY);
}

  // Check if an older ephemeral draft exists (sessionStorage only — never persisted across sessions in localStorage)
  const [availableDraft, setAvailableDraft] = useState(() => {
    if (initialData) return null;
    try {
      const saved = readEphemeralDraft();
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      return hasMeaningfulDraftData(parsed) ? parsed : null;
    } catch {
      return null;
    }
  });

  const [viewMode, setViewMode] = useState('folio'); // 'folio' | 'guided'
  const [guidedIndex, setGuidedIndex] = useState(0);
  const [activeSectionKey, setActiveSectionKey] = useState('sec_1');
  const [emsExpanded, setEmsExpanded] = useState(false);
  const [validationErrors, setValidationErrors] = useState([]);
  const [apiErrorMsg, setApiErrorMsg] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showClearModal, setShowClearModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState(null);

  // Purge any legacy persisted draft on mount; keep active draft strictly in memory.
  useEffect(() => {
    clearEphemeralDraft();
  }, []);

  useEffect(() => {
    if (!isDirtyRef.current) return;
    if (!hasMeaningfulDraftData(formData)) return;
    const timer = setTimeout(() => {
      setDraftSavedAt('In-memory only');
    }, 450);
    return () => clearTimeout(timer);
  }, [formData]);

  const handleFieldChange = (field, val) => {
    isDirtyRef.current = true;
    setFormData((prev) => ({ ...prev, [field]: val }));
    setValidationErrors([]);
    setApiErrorMsg(null);
  };

  const applyClinicalTemplate = (tpl) => {
    isDirtyRef.current = true;
    setFormData((prev) => ({
      ...prev,
      ...tpl.patch,
      med: tpl.patch.med ? tpl.patch.med : prev.med,
      pi: tpl.patch.pi ? tpl.patch.pi : prev.pi,
    }));
    setValidationErrors([]);
  };

  const handleRestoreDraft = () => {
    if (!availableDraft) return;
    isDirtyRef.current = true;
    setFormData({ ...getInitialFormData(), ...availableDraft });
    setAvailableDraft(null);
    setValidationErrors([]);
  };

  const handleDiscardDraft = () => {
    storage.removeItem(DRAFT_STORAGE_KEY);
    setAvailableDraft(null);
  };

  const handleSectionLayout = (key, event) => {
    sectionYPositions.current[key] = event.nativeEvent.layout.y;
  };

  const scrollToSection = (key) => {
    setActiveSectionKey(key);
    const idx = SECTIONS.findIndex((s) => s.key === key);
    if (viewMode === 'guided' && idx >= 0) {
      setGuidedIndex(idx);
      scrollViewRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    const targetY = sectionYPositions.current[key] || 0;
    scrollViewRef.current?.scrollTo({ y: Math.max(0, targetY - 12), animated: true });
  };

  const getSectionStatus = (key) => {
    if (validationErrors.some((e) => e.sectionKey === key)) return 'error';
    if (key === 'sec_1') {
      return formData.nam?.trim() && formData.pid?.trim() && Number(formData.age) > 0 && formData.bg?.trim()
        ? 'done'
        : 'incomplete';
    }
    if (key === 'sec_2') {
      return formData.fh?.trim() && formData.th?.trim() && formData.priority?.trim() && formData.rt?.trim() ? 'done' : 'incomplete';
    }
    if (key === 'sec_3') {
      const words = (formData.sum || '').trim().split(/\s+/).filter(Boolean).length;
      if (words > 200) return 'error';
      return formData.currentCondition?.trim() || formData.sum?.trim() ? 'done' : 'optional';
    }
    if (key === 'sec_4') {
      const algList = formData.alg || [];
      if (algList.includes('No Known Allergies') && algList.length > 1) return 'error';
      return formData.pd?.trim() && algList.length > 0 ? 'done' : 'incomplete';
    }
    if (key === 'sec_5') {
      const hasVitals = formData.vit?.hr || formData.vit?.bp || formData.vit?.spo2;
      return hasVitals || (formData.med || []).length > 0 ? 'done' : 'optional';
    }
    if (key === 'sec_6') return (formData.pi || []).length > 0 ? 'done' : 'optional';
    if (key === 'sec_7') return (formData.otherDetails || []).length > 0 ? 'done' : 'optional';
    return 'optional';
  };

  const completedCount = SECTIONS.filter((s) => s.key !== 'sec_8' && getSectionStatus(s.key) === 'done').length;
  const requiredSections = SECTIONS.filter((s) => s.required);
  const missingRequiredCount = requiredSections.filter((s) => getSectionStatus(s.key) !== 'done').length;
  const progressPct = Math.round((completedCount / 7) * 100);

  const validateAllFields = () => {
    const errors = [];
    if (!formData.nam || !formData.nam.trim()) errors.push({ id: 'nam', sectionKey: 'sec_1', message: 'Patient Information — Patient full name is required.' });
    if (!formData.pid || !formData.pid.trim()) errors.push({ id: 'pid', sectionKey: 'sec_1', message: 'Patient Information — Patient ID / UHID is required.' });
    if (formData.age === '' || formData.age === null || formData.age === undefined || isNaN(Number(formData.age)) || Number(formData.age) < 0 || Number(formData.age) > 130) {
      errors.push({ id: 'age', sectionKey: 'sec_1', message: 'Patient Information — Valid age (0–130) is required.' });
    }
    if (!formData.bg || !formData.bg.trim()) errors.push({ id: 'bg', sectionKey: 'sec_1', message: 'Patient Information — Blood group is required.' });

    if (!formData.fh || !formData.fh.trim()) errors.push({ id: 'fh', sectionKey: 'sec_2', message: 'Destination & Routing — Origin hospital is required.' });
    if (!formData.th || !formData.th.trim()) errors.push({ id: 'th', sectionKey: 'sec_2', message: 'Destination & Routing — Receiving hospital is required.' });
    if (!formData.priority || !formData.priority.trim()) errors.push({ id: 'priority', sectionKey: 'sec_2', message: 'Destination & Routing — Select a transfer priority.' });
    if (!formData.rt || !formData.rt.trim()) errors.push({ id: 'rt', sectionKey: 'sec_2', message: 'Destination & Routing — Reason for transfer is required.' });

    if (formData.sum) {
      const words = formData.sum.trim().split(/\s+/).filter(Boolean).length;
      if (words > 200) {
        errors.push({ id: 'sum', sectionKey: 'sec_3', message: `Clinical Assessment — Summary exceeds 200 words (${words} entered).` });
      }
    }

    if (!formData.pd || !formData.pd.trim()) errors.push({ id: 'pd', sectionKey: 'sec_4', message: 'Diagnosis & Allergies — Primary diagnosis is required.' });
    const algList = formData.alg || [];
    if (algList.includes('No Known Allergies') && algList.length > 1) {
      errors.push({ id: 'alg', sectionKey: 'sec_4', message: 'Diagnosis & Allergies — Cannot combine NKDA with specific allergies.' });
    }

    if (formData.otherDetails && formData.otherDetails.length > 0) {
      formData.otherDetails.forEach((item, idx) => {
        if (!item.title || !item.title.trim()) errors.push({ id: `od_title_${idx}`, sectionKey: 'sec_7', message: `Orders — Order #${idx + 1} title is required.` });
        if (!item.value || !item.value.trim()) errors.push({ id: `od_val_${idx}`, sectionKey: 'sec_7', message: `Orders — Order #${idx + 1} details are required.` });
      });
    }

    return errors;
  };

  const handleOpenReview = () => {
    const errors = validateAllFields();
    if (errors.length > 0) {
      setValidationErrors(errors);
      scrollToSection(errors[0].sectionKey);
      return;
    }
    setValidationErrors([]);
    setApiErrorMsg(null);
    setShowReviewModal(true);
  };

  const handleConfirmSubmit = async () => {
    const errors = validateAllFields();
    if (errors.length > 0) {
      setShowReviewModal(false);
      setValidationErrors(errors);
      scrollToSection(errors[0].sectionKey);
      return;
    }
    if (!consentConfirmed) return;

    setIsSubmitting(true);
    setApiErrorMsg(null);
    try {
      const payload = { ...formData, age: Number(formData.age) };
      const response = await api.createTransfer(payload, { 'Idempotency-Key': idempotencyKeyRef.current });
      idempotencyKeyRef.current = generateUUID();
      isDirtyRef.current = false;
      clearEphemeralDraft();
      setAvailableDraft(null);
      setShowReviewModal(false);
      setConsentConfirmed(false);
      if (onTransferCreated) onTransferCreated(response.transfer);
    } catch (err) {
      setShowReviewModal(false);
      setApiErrorMsg(err.message || 'Failed to create transfer record. Please try again.');
      scrollViewRef.current?.scrollTo({ y: 0, animated: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmClearForm = () => {
    isDirtyRef.current = false;
    setFormData(getInitialFormData());
    storage.removeItem(DRAFT_STORAGE_KEY);
    setAvailableDraft(null);
    setDraftSavedAt(null);
    setValidationErrors([]);
    setApiErrorMsg(null);
    setShowClearModal(false);
    setConsentConfirmed(false);
    setGuidedIndex(0);
    setActiveSectionKey('sec_1');
    idempotencyKeyRef.current = generateUUID();
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  };

  const hasAnyVitals = Boolean(
    formData.vit?.hr || formData.vit?.bp || formData.vit?.rr || formData.vit?.spo2 || formData.vit?.temp || formData.vit?.gcs
  );

  const news = calculateNEWS2(formData.vit || {});
  const allergies = formData.alg || [];
  const realAllergies = allergies.filter((a) => a !== 'No Known Allergies');
  const drugConflicts = checkDrugAllergyConflicts(allergies, formData.med || []);
  const ems = formData.emsDispatch || {};
  const hasEmsInfo = Boolean(ems.ambulanceId || ems.ambulancePhone || ems.currentLocation?.lat != null || ems.currentLocation?.address);

  const renderSectionContent = (idx) => {
    switch (idx) {
      case 0:
        return <PatientIdentitySection formData={formData} onChange={handleFieldChange} />;
      case 1:
        return (
          <Card
            title="2. Destination & Routing"
            subtitle="Originating facility, receiving hospital, priority, and optional EMS telemetry"
          >
            <TransferInformationSection formData={formData} onChange={handleFieldChange} embedded />
            <View style={styles.collapsibleBlock}>
              <TouchableOpacity
                onPress={() => setEmsExpanded(!emsExpanded)}
                style={styles.collapsibleHeader}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {emsExpanded ? (
                    <ChevronDown size={15} color={COLORS.textSecondary} />
                  ) : (
                    <ChevronRight size={15} color={COLORS.textSecondary} />
                  )}
                  <Text style={styles.collapsibleTitle}>EMS, Ambulance & Live GPS Details</Text>
                  <Badge label={hasEmsInfo ? 'Added' : 'Optional'} variant={hasEmsInfo ? 'success' : 'neutral'} />
                </View>
                <Text style={styles.collapsibleAction}>{emsExpanded ? 'Hide' : 'Expand'}</Text>
              </TouchableOpacity>
              {emsExpanded && (
                <View style={styles.collapsibleBody}>
                  <EmsLocationContactSection formData={formData} onChange={handleFieldChange} />
                </View>
              )}
            </View>
          </Card>
        );
      case 2:
        return <ClinicalInformationSection formData={formData} onChange={handleFieldChange} mode="assessment" />;
      case 3:
        return (
          <Card
            title="4. Diagnosis & Allergies"
            subtitle="Primary diagnosis, comorbidities, and safety-critical allergy profile"
            style={realAllergies.length > 0 ? { borderLeftWidth: 3, borderLeftColor: COLORS.critical } : undefined}
            headerRight={
              <Badge
                label={realAllergies.length > 0 ? `${realAllergies.length} Allergy Alert` : formData.noKnownAllergies ? 'NKDA' : 'Unverified'}
                variant={realAllergies.length > 0 ? 'critical' : formData.noKnownAllergies ? 'success' : 'warning'}
                dot
              />
            }
          >
            <ClinicalInformationSection formData={formData} onChange={handleFieldChange} mode="diagnosis" embedded />
            <View style={styles.innerDivider} />
            <AllergySection formData={formData} onChange={handleFieldChange} embedded />
          </Card>
        );
      case 4:
        return (
          <Card
            title="5. Medications & Vitals"
            subtitle="Physiological early warning score (NEWS2), active medications, and infusions"
            headerRight={
              <Badge
                label={`NEWS2 ${news.score}`}
                variant={news.riskLevel === 'HIGH' ? 'critical' : news.riskLevel === 'MEDIUM' ? 'warning' : 'success'}
                dot
              />
            }
          >
            <VitalsSection formData={formData} onChange={handleFieldChange} embedded />
            <View style={styles.innerDivider} />
            <MedicationSection formData={formData} onChange={handleFieldChange} embedded />
          </Card>
        );
      case 5:
        return <InvestigationSection formData={formData} onChange={handleFieldChange} />;
      case 6:
        return <OtherDetailsSection formData={formData} onChange={handleFieldChange} />;
      case 7:
        return (
          <ReviewAndSubmitSection
            formData={formData}
            onReviewSubmit={handleOpenReview}
            isSubmitting={isSubmitting}
            validationErrors={validationErrors}
            consentConfirmed={consentConfirmed}
            onToggleConsent={() => setConsentConfirmed(!consentConfirmed)}
          />
        );
      default:
        return null;
    }
  };

  return (
    <View style={styles.root}>
      {/* Single Clean Minimal Top Stepper Strip (NO second sidebar!) */}
      <View style={styles.topStrip}>
        <View style={styles.topStripInner}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stepperRow}>
            {SECTIONS.map((sec, idx) => {
              const st = getSectionStatus(sec.key);
              const active = viewMode === 'guided' ? guidedIndex === idx : activeSectionKey === sec.key;
              return (
                <TouchableOpacity
                  key={sec.key}
                  onPress={() => scrollToSection(sec.key)}
                  style={[styles.stepItem, active && styles.stepItemActive]}
                >
                  <View
                    style={[
                      styles.stepDot,
                      st === 'done' && styles.stepDotDone,
                      st === 'error' && styles.stepDotError,
                      active && st !== 'done' && st !== 'error' && styles.stepDotActive,
                    ]}
                  >
                    {st === 'done' ? (
                      <Check size={9} color="#FFFFFF" strokeWidth={3} />
                    ) : (
                      <Text style={[styles.stepNum, active && { color: COLORS.primary }, st === 'error' && { color: '#FFFFFF' }]}>
                        {st === 'error' ? '!' : sec.num}
                      </Text>
                    )}
                  </View>
                  <Text
                    style={[
                      styles.stepLabel,
                      active && styles.stepLabelActive,
                      st === 'error' && { color: COLORS.critical },
                    ]}
                    numberOfLines={1}
                  >
                    {sec.short}
                    {sec.required && st !== 'done' ? <Text style={{ color: COLORS.critical }}> *</Text> : null}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.topRightMeta}>
            <TouchableOpacity
              onPress={() => setViewMode(viewMode === 'folio' ? 'guided' : 'folio')}
              style={styles.metaActionBtn}
            >
              {viewMode === 'folio' ? (
                <Layers size={13} color={COLORS.textSecondary} />
              ) : (
                <LayoutList size={13} color={COLORS.textSecondary} />
              )}
              <Text style={styles.metaActionText}>
                {viewMode === 'folio' ? 'Step view' : 'All sections'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShowClearModal(true)} style={styles.metaActionBtn}>
              <RotateCcw size={13} color={COLORS.textMuted} />
              <Text style={[styles.metaActionText, { color: COLORS.textMuted }]}>Reset</Text>
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
        </View>
      </View>

      {/* Main Centered Spacious Clinical Workspace */}
      <ScrollView ref={scrollViewRef} contentContainerStyle={styles.scrollContent}>
        {/* Minimal Patient Context + Quick ER Protocols Row */}
        <View style={styles.contextBar}>
          <View style={styles.contextLeft}>
            <Text style={styles.contextName} numberOfLines={1}>
              {formData.nam?.trim() || 'New Patient Transfer'}
            </Text>
            <Text style={styles.contextMeta} numberOfLines={1}>
              {formData.pid || 'UHID pending'} · {formData.age ? `${formData.age}y` : 'Age —'} · {formData.bg || 'BG —'}
            </Text>
          </View>

          <View style={styles.contextRight}>
            {formData.priority ? (
              <Badge
                label={formData.priority}
                variant={formData.priority === 'Emergency' ? 'critical' : formData.priority === 'Urgent' ? 'warning' : 'neutral'}
                dot
              />
            ) : null}
            {realAllergies.length > 0 && (
              <Badge
                label={`Allergy: ${realAllergies[0]}${realAllergies.length > 1 ? ` +${realAllergies.length - 1}` : ''}`}
                variant="critical"
              />
            )}
            {hasAnyVitals && (
              <Badge
                label={`NEWS2 ${news.score}`}
                variant={news.riskLevel === 'HIGH' ? 'critical' : news.riskLevel === 'MEDIUM' ? 'warning' : 'success'}
              />
            )}
          </View>
        </View>

        {availableDraft && (
          <View style={styles.draftBanner}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={styles.draftBannerTitle}>
                Unfinished draft available{availableDraft.nam ? `: ${availableDraft.nam}` : ''}
              </Text>
              <Text style={styles.draftBannerSub}>
                Form starts blank for manual entry. Restore the saved draft only if you want to continue it.
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Discard" onPress={handleDiscardDraft} variant="outline" size="small" />
              <Button title="Restore draft" onPress={handleRestoreDraft} variant="outlinePrimary" size="small" />
            </View>
          </View>
        )}

        <View style={styles.protocolRow}>
          <Text style={styles.protocolLabel}>Quick fill:</Text>
          {CLINICAL_TEMPLATES.map((tpl) => (
            <TouchableOpacity
              key={tpl.id}
              onPress={() => applyClinicalTemplate(tpl)}
              style={styles.protocolChip}
            >
              <Text style={styles.protocolChipText}>{tpl.label}</Text>
            </TouchableOpacity>
          ))}
          <View style={{ flex: 1 }} />
          {draftSavedAt ? (
            <Text style={styles.savedText}>Draft saved {draftSavedAt}</Text>
          ) : null}
        </View>

        {drugConflicts.length > 0 && (
          <AlertCard
            type="critical"
            title={`Drug-Allergy Conflict Alert (${drugConflicts.length})`}
            message={drugConflicts.map((c) => c.message).join(' ')}
          />
        )}

        {validationErrors.length > 0 && (
          <View style={styles.errorBanner}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6, gap: 6 }}>
              <AlertCircle size={15} color={COLORS.critical} />
              <Text style={styles.errorBannerTitle}>
                Complete {validationErrors.length} required field{validationErrors.length > 1 ? 's' : ''} before submission
              </Text>
            </View>
            {validationErrors.map((err, idx) => (
              <TouchableOpacity
                key={idx}
                onPress={() => scrollToSection(err.sectionKey)}
                style={styles.errorRow}
              >
                <Text style={styles.errorRowText}>· {err.message}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  <Text style={styles.errorJump}>Go</Text>
                  <ArrowRight size={11} color={COLORS.primary} />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {apiErrorMsg && (
          <AlertCard type="critical" title="Transfer Submission Failed" message={apiErrorMsg} />
        )}

        {showClearModal && (
          <View style={styles.clearBox}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={styles.clearTitle}>Reset this transfer draft?</Text>
              <Text style={styles.clearSub}>All entered details in this draft will be cleared.</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Keep draft" onPress={() => setShowClearModal(false)} variant="outline" size="small" />
              <Button title="Reset" onPress={confirmClearForm} variant="critical" size="small" />
            </View>
          </View>
        )}

        {viewMode === 'guided' ? (
          <View>
            {renderSectionContent(guidedIndex)}
            <View style={styles.guidedNav}>
              <Button
                title="Previous"
                onPress={() => {
                  const prev = Math.max(0, guidedIndex - 1);
                  setGuidedIndex(prev);
                  setActiveSectionKey(SECTIONS[prev].key);
                }}
                disabled={guidedIndex === 0}
                variant="outline"
                icon={<ChevronLeft size={14} color={COLORS.textPrimary} />}
              />
              <Text style={styles.guidedStepLabel}>
                Step {guidedIndex + 1} of {SECTIONS.length}
              </Text>
              {guidedIndex < SECTIONS.length - 1 ? (
                <Button
                  title={`Next: ${SECTIONS[guidedIndex + 1].short}`}
                  onPress={() => {
                    const next = Math.min(SECTIONS.length - 1, guidedIndex + 1);
                    setGuidedIndex(next);
                    setActiveSectionKey(SECTIONS[next].key);
                  }}
                  variant="primary"
                />
              ) : (
                <Text style={styles.guidedStepLabel}>Use the button below to review & submit</Text>
              )}
            </View>
          </View>
        ) : (
          SECTIONS.map((sec, idx) => (
            <View key={sec.key} onLayout={(e) => handleSectionLayout(sec.key, e)}>
              {renderSectionContent(idx)}
            </View>
          ))
        )}
      </ScrollView>

      {/* Clean Sticky Primary Action Bar */}
      <View style={styles.bottomBar}>
        <View style={styles.bottomInner}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={styles.bottomRoute} numberOfLines={1}>
              {formData.fh || 'Origin'} → {formData.th || 'Destination'}
            </Text>
            <Text
              style={[
                styles.bottomStatus,
                missingRequiredCount > 0 ? { color: COLORS.warning } : { color: COLORS.success },
              ]}
              numberOfLines={1}
            >
              {missingRequiredCount > 0
                ? `${missingRequiredCount} required section${missingRequiredCount > 1 ? 's' : ''} remaining`
                : 'Ready to review and create transfer'}
            </Text>
          </View>
          <Button
            title={isSubmitting ? 'Creating...' : 'Review & Create Secure Transfer'}
            onPress={handleOpenReview}
            disabled={isSubmitting}
            variant="primary"
            size="medium"
            icon={<ShieldCheck size={14} color="#FFFFFF" />}
          />
        </View>
      </View>

      {/* Pre-Submission Review & Consent Confirmation Modal */}
      {showReviewModal && (
        <Modal
          visible={showReviewModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowReviewModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>Review & Confirm Secure Transfer</Text>
                  <Text style={styles.modalSub}>
                    Verify clinical summary and patient consent before generating encrypted QR & PIN
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setShowReviewModal(false)}>
                  <X size={18} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>

              <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
                {drugConflicts.length > 0 && (
                  <AlertCard
                    type="critical"
                    title={`Drug-Allergy Conflict Warning (${drugConflicts.length})`}
                    message={drugConflicts.map((c) => c.message).join(' ')}
                  />
                )}

                <View style={styles.modalGrid}>
                  <View style={styles.modalBox}>
                    <Text style={styles.modalBoxLabel}>Patient</Text>
                    <Text style={styles.modalBoxVal}>{formData.nam}</Text>
                    <Text style={styles.modalBoxMeta}>
                      {formData.pid} · {formData.age}y · {formData.gender} · {formData.bg}
                    </Text>
                  </View>
                  <View style={styles.modalBox}>
                    <Text style={styles.modalBoxLabel}>Transfer Route</Text>
                    <Text style={styles.modalBoxVal}>{formData.fh} → {formData.th}</Text>
                    <Text style={styles.modalBoxMeta}>
                      {formData.priority} · {formData.receivingDepartment || 'ICU'}
                    </Text>
                  </View>
                </View>

                <View style={styles.modalBoxFull}>
                  <Text style={styles.modalBoxLabel}>Primary Diagnosis & Reason</Text>
                  <Text style={styles.modalBoxVal}>{formData.pd}</Text>
                  <Text style={styles.modalBoxMeta}>{formData.rt}</Text>
                </View>

                <View style={styles.modalMetrics}>
                  <View style={styles.metricItem}>
                    <Text style={styles.metricLabel}>NEWS2</Text>
                    <Badge
                      label={`${news.score} (${news.riskLevel})`}
                      variant={news.riskLevel === 'HIGH' ? 'critical' : news.riskLevel === 'MEDIUM' ? 'warning' : 'success'}
                    />
                  </View>
                  <View style={styles.metricItem}>
                    <Text style={styles.metricLabel}>Allergies</Text>
                    <Text style={[styles.metricVal, realAllergies.length > 0 && { color: COLORS.critical }]}>
                      {allergies.length > 0 ? allergies.join(', ') : 'Unverified'}
                    </Text>
                  </View>
                  <View style={styles.metricItem}>
                    <Text style={styles.metricLabel}>Attached</Text>
                    <Text style={styles.metricVal}>
                      {(formData.med || []).length} meds · {(formData.pi || []).length} labs · {(formData.otherDetails || []).length} orders
                    </Text>
                  </View>
                </View>

                <TouchableOpacity onPress={() => setShowAiModal(true)} style={styles.aiLinkRow}>
                  <Sparkles size={14} color={COLORS.primary} />
                  <Text style={styles.aiLinkText}>Preview AI Clinical Handover Brief</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setConsentConfirmed(!consentConfirmed)}
                  style={[styles.consentBox, consentConfirmed && styles.consentBoxActive]}
                >
                  {consentConfirmed ? (
                    <CheckSquare size={18} color={COLORS.primary} />
                  ) : (
                    <Square size={18} color={COLORS.textMuted} />
                  )}
                  <Text style={styles.consentText}>
                    I confirm that patient consent has been obtained (or documented emergency exception applies) and authorize encrypted AES-256 inter-hospital handoff with audit logging.
                  </Text>
                </TouchableOpacity>
              </ScrollView>

              <View style={styles.modalFooter}>
                <Button title="Return to Edit" onPress={() => setShowReviewModal(false)} variant="outline" />
                <Button
                  title={isSubmitting ? 'Creating...' : 'Confirm & Create Secure Transfer'}
                  onPress={handleConfirmSubmit}
                  disabled={!consentConfirmed || isSubmitting}
                  variant="primary"
                  icon={<ShieldCheck size={14} color="#FFFFFF" />}
                />
              </View>
            </View>
          </View>
        </Modal>
      )}

      <AIHandoverModal
        visible={showAiModal}
        onClose={() => setShowAiModal(false)}
        formData={formData}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topStrip: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  topStripInner: {
    maxWidth: 1080,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 44,
    gap: 10,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingRight: 8,
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    gap: 5,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  stepItemActive: {
    backgroundColor: COLORS.primarySoft,
  },
  stepDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: {
    borderColor: COLORS.primary,
  },
  stepDotDone: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
  stepDotError: {
    backgroundColor: COLORS.critical,
    borderColor: COLORS.critical,
  },
  stepNum: {
    fontSize: 9.5,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  stepLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  stepLabelActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },
  topRightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  savedText: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  metaActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: RADIUS.sm,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  metaActionText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  progressTrack: {
    height: 2,
    backgroundColor: COLORS.surfaceMuted,
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 92,
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
  },
  contextBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
  },
  contextLeft: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 10,
    flex: 1,
    minWidth: 200,
  },
  contextName: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
  },
  contextMeta: {
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  contextRight: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  draftBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  draftBannerTitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  draftBannerSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  protocolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
  },
  protocolLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginRight: 2,
  },
  protocolChip: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  protocolChipText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  collapsibleBlock: {
    marginTop: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 10,
  },
  collapsibleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  collapsibleTitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  collapsibleAction: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  collapsibleBody: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  innerDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 14,
  },
  errorBanner: {
    backgroundColor: COLORS.criticalBg,
    borderWidth: 1,
    borderColor: COLORS.criticalBorder,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.critical,
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 12,
  },
  errorBannerTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.critical,
  },
  errorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  errorRowText: {
    fontSize: 12,
    color: COLORS.critical,
    flex: 1,
  },
  errorJump: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.primary,
  },
  clearBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.criticalBg,
    borderWidth: 1,
    borderColor: COLORS.criticalBorder,
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 12,
    flexWrap: 'wrap',
    gap: 10,
  },
  clearTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.critical,
  },
  clearSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  guidedNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
  guidedStepLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  bottomInner: {
    maxWidth: 920,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bottomRoute: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  bottomStatus: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    width: '100%',
    maxWidth: 560,
    boxShadow: '0 20px 45px rgba(15, 23, 42, 0.22)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  modalSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  modalGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
  },
  modalBox: {
    flex: 1,
    minWidth: 200,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 10,
  },
  modalBoxFull: {
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 10,
    marginBottom: 10,
  },
  modalBoxLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 3,
  },
  modalBoxVal: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  modalBoxMeta: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  modalMetrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    marginBottom: 10,
  },
  metricItem: {
    minWidth: 110,
    flex: 1,
    gap: 4,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
  },
  metricVal: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  aiLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: COLORS.primarySoft,
    marginBottom: 12,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  aiLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  consentBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surfaceSubtle,
    marginBottom: 12,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  consentBoxActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
  },
  consentText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textPrimary,
    lineHeight: 17,
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
});
