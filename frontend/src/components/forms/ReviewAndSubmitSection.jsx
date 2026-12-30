import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { Card, Button, Badge, AlertCard } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';
import { AIHandoverModal } from '../ui/AIHandoverModal';
import { calculateNEWS2, checkDrugAllergyConflicts } from '../../utils/clinicalDecisionSupport';
import { Sparkles, ShieldCheck, CheckSquare, Square } from 'lucide-react-native';

export function ReviewAndSubmitSection({
  formData,
  onReviewSubmit,
  onSubmit,
  isSubmitting,
  validationErrors = [],
  consentConfirmed = false,
  onToggleConsent,
}) {
  const [showAiModal, setShowAiModal] = useState(false);
  const otherDetails = formData.otherDetails || [];
  const ems = formData.emsDispatch || {};
  const news2 = calculateNEWS2(formData.vit || {});
  const conflicts = checkDrugAllergyConflicts(formData.alg || [], formData.med || []);
  const allergies = formData.alg || [];
  const hasRealAllergies = allergies.some((a) => a !== 'No Known Allergies');

  const triggerPrimary = () => {
    if (onReviewSubmit) onReviewSubmit();
    else if (onSubmit) onSubmit();
  };

  return (
    <Card
      title="8. Review & Secure Handoff"
      subtitle="Verify mandatory fields, safety alerts, and consent before generating the encrypted QR & PIN"
      headerRight={
        <Button
          title="AI Handover Brief"
          onPress={() => setShowAiModal(true)}
          variant="outlinePrimary"
          size="small"
          icon={<Sparkles size={13} color={COLORS.primary} />}
        />
      }
    >
      {conflicts.length > 0 && (
        <AlertCard
          type="critical"
          title={`Critical Drug-Allergy Conflict (${conflicts.length})`}
          message={conflicts.map((c) => c.message).join(' ')}
        />
      )}

      {validationErrors.length > 0 && (
        <AlertCard
          type="warning"
          title={`${validationErrors.length} required item(s) still incomplete`}
          message="Complete all highlighted required fields before creating the secure transfer."
        />
      )}

      <View style={styles.summaryGrid}>
        <View style={styles.summaryBlock}>
          <Text style={styles.blockLabel}>Patient</Text>
          <Text style={styles.blockValue}>{formData.nam || 'Missing name'}</Text>
          <Text style={styles.blockMeta}>
            {formData.pid || 'No UHID'} · {formData.age || '—'}y · {formData.gender || '—'} · {formData.bg || '—'}
          </Text>
        </View>

        <View style={styles.summaryBlock}>
          <Text style={styles.blockLabel}>Routing</Text>
          <Text style={styles.blockValue} numberOfLines={1}>
            {formData.fh || 'Origin'} → {formData.th || 'Destination'}
          </Text>
          <Text style={styles.blockMeta}>
            {formData.priority || 'Priority not set'} · {formData.receivingDepartment || 'Department not set'}
          </Text>
        </View>

        <View style={styles.summaryBlock}>
          <Text style={styles.blockLabel}>Clinical Acuity</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <Badge
              label={`NEWS2 ${news2.score} (${news2.riskLevel})`}
              variant={news2.riskLevel === 'HIGH' ? 'critical' : news2.riskLevel === 'MEDIUM' ? 'warning' : 'success'}
              dot
            />
          </View>
          <Text style={styles.blockMeta} numberOfLines={1}>
            {formData.pd || 'No primary diagnosis entered'}
          </Text>
        </View>
      </View>

      <View style={styles.detailStrip}>
        <View style={styles.detailChip}>
          <Text style={styles.detailKey}>Allergies: </Text>
          <Text style={[styles.detailVal, hasRealAllergies && { color: COLORS.critical, fontWeight: '600' }]}>
            {allergies.length > 0 ? allergies.join(', ') : 'Unverified'}
          </Text>
        </View>
        <View style={styles.detailChip}>
          <Text style={styles.detailKey}>Medications: </Text>
          <Text style={styles.detailVal}>{(formData.med || []).length}</Text>
        </View>
        <View style={styles.detailChip}>
          <Text style={styles.detailKey}>Investigations: </Text>
          <Text style={styles.detailVal}>{(formData.pi || []).length}</Text>
        </View>
        <View style={styles.detailChip}>
          <Text style={styles.detailKey}>Orders: </Text>
          <Text style={styles.detailVal}>{otherDetails.length}</Text>
        </View>
        <View style={styles.detailChip}>
          <Text style={styles.detailKey}>EMS / GPS: </Text>
          <Text style={styles.detailVal}>
            {ems.ambulanceId || (ems.currentLocation?.lat != null ? 'GPS locked' : 'Not set')}
          </Text>
        </View>
      </View>

      {onToggleConsent && (
        <TouchableOpacity
          onPress={onToggleConsent}
          style={[styles.consentRow, consentConfirmed && styles.consentRowChecked]}
        >
          {consentConfirmed ? (
            <CheckSquare size={18} color={COLORS.primary} />
          ) : (
            <Square size={18} color={COLORS.textMuted} />
          )}
          <Text style={styles.consentText}>
            I verify that patient consent has been obtained (or emergency clinical exception applies) and authorize encrypted AES-256 inter-hospital handoff.
          </Text>
        </TouchableOpacity>
      )}

      <View style={styles.actionRow}>
        <View style={styles.securityNote}>
          <ShieldCheck size={14} color={COLORS.success} />
          <Text style={styles.securityText}>Zero-PHI QR + 6-digit PIN · Audit logged</Text>
        </View>
        <Button
          title={isSubmitting ? 'Creating Secure Transfer...' : 'Review & Create Secure Transfer'}
          onPress={triggerPrimary}
          disabled={isSubmitting}
          variant="primary"
          size="large"
        />
      </View>

      <AIHandoverModal
        visible={showAiModal}
        onClose={() => setShowAiModal(false)}
        formData={formData}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  summaryBlock: {
    flex: 1,
    minWidth: 200,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  blockLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginBottom: 3,
  },
  blockValue: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  blockMeta: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  detailStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    marginBottom: 12,
  },
  detailChip: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  detailKey: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  detailVal: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 11,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceSubtle,
    marginBottom: 14,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  consentRowChecked: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
  },
  consentText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textPrimary,
    lineHeight: 17,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  securityText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
});
