import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Card, Input, Button, Badge, AlertCard } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';
import { checkDrugAllergyConflicts } from '../../utils/clinicalDecisionSupport';
import { Plus, Trash2 } from 'lucide-react-native';

const QUICK_DRUGS = [
  { n: 'Aspirin', d: '300 mg', r: 'PO', frequency: 'STAT', notes: 'Loading antiplatelet dose' },
  { n: 'Heparin', d: '5000 IU', r: 'IV', frequency: 'STAT', notes: 'Urgent anticoagulation' },
  { n: 'Ceftriaxone', d: '1 g', r: 'IV', frequency: 'BD', notes: 'Empirical broad-spectrum antibiotic' },
  { n: 'Normal Saline 0.9%', d: '500 ml', r: 'IV', frequency: 'Infusion', notes: 'Resuscitation bolus' },
  { n: 'Adrenaline (Epinephrine)', d: '1 mg', r: 'IV', frequency: 'STAT', notes: 'Critical resuscitation drug' },
];

const ROUTES = ['IV', 'IM', 'PO', 'SC', 'Neb'];
const FREQUENCIES = ['STAT', 'OD', 'BD', 'TDS', 'QID', 'Infusion'];

export function MedicationSection({ formData, onChange, embedded = false }) {
  const medications = formData.med || [];
  const allergies = formData.alg || [];
  const conflicts = checkDrugAllergyConflicts(allergies, medications);

  const addMedication = (preset = null) => {
    if (medications.length >= 50) return;
    const updated = [
      ...medications,
      preset ? { ...preset } : { n: '', d: '', r: 'IV', frequency: 'STAT', notes: '' },
    ];
    onChange('med', updated);
  };

  const updateMedicationField = (index, field, value) => {
    const updated = [...medications];
    updated[index] = { ...updated[index], [field]: value };
    onChange('med', updated);
  };

  const removeMedication = (index) => {
    onChange('med', medications.filter((_, i) => i !== index));
  };

  const content = (
    <View>
      {conflicts.length > 0 && (
        <AlertCard
          type="critical"
          title={`Drug-Allergy Conflict Detected (${conflicts.length})`}
          message={conflicts.map((c) => c.message).join(' ')}
        />
      )}

      <View style={styles.toolbar}>
        <View style={styles.quickRow}>
          {QUICK_DRUGS.map((drug) => (
            <TouchableOpacity
              key={drug.n}
              onPress={() => addMedication(drug)}
              style={styles.quickChip}
            >
              <Text style={styles.quickChipText}>+ {drug.n}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Button
          title="Add drug"
          onPress={() => addMedication()}
          variant="outline"
          size="small"
          disabled={medications.length >= 50}
          icon={<Plus size={13} color={COLORS.textPrimary} />}
        />
      </View>

      {medications.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>No active medications recorded. Select a preset or click Add drug.</Text>
        </View>
      ) : (
        medications.map((med, idx) => {
          const isHighPriority = (med.notes || '').toLowerCase().includes('critical') || med.frequency === 'STAT';
          return (
            <View key={idx} style={styles.medRow}>
              <View style={styles.medTop}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.medIndex}>Medication {idx + 1}</Text>
                  {isHighPriority && <Badge label="STAT" variant="critical" />}
                </View>
                <TouchableOpacity onPress={() => removeMedication(idx)} style={styles.removeBtn}>
                  <Trash2 size={13} color={COLORS.critical} />
                  <Text style={styles.removeText}>Remove</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.rowWrap}>
                <View style={{ flex: 2, minWidth: 200 }}>
                  <Input
                    label="Drug name"
                    required
                    placeholder="e.g. Ceftriaxone, Heparin"
                    value={med.n}
                    onChangeText={(txt) => updateMedicationField(idx, 'n', txt)}
                    maxLength={150}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 100 }}>
                  <Input
                    label="Dose"
                    placeholder="e.g. 1 g"
                    value={med.d}
                    onChangeText={(txt) => updateMedicationField(idx, 'd', txt)}
                    maxLength={100}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 90 }}>
                  <Input
                    label="Route"
                    placeholder="IV"
                    value={med.r}
                    onChangeText={(txt) => updateMedicationField(idx, 'r', txt)}
                    maxLength={50}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 100 }}>
                  <Input
                    label="Frequency"
                    placeholder="STAT"
                    value={med.frequency}
                    onChangeText={(txt) => updateMedicationField(idx, 'frequency', txt)}
                    maxLength={100}
                  />
                </View>
              </View>

              <View style={styles.pillRow}>
                {ROUTES.map((r) => (
                  <TouchableOpacity
                    key={r}
                    onPress={() => updateMedicationField(idx, 'r', r)}
                    style={[styles.miniPill, med.r === r && styles.miniPillActive]}
                  >
                    <Text style={[styles.miniText, med.r === r && styles.miniTextActive]}>{r}</Text>
                  </TouchableOpacity>
                ))}
                <View style={styles.pillDivider} />
                {FREQUENCIES.map((f) => (
                  <TouchableOpacity
                    key={f}
                    onPress={() => updateMedicationField(idx, 'frequency', f)}
                    style={[styles.miniPill, med.frequency === f && styles.miniPillActive]}
                  >
                    <Text style={[styles.miniText, med.frequency === f && styles.miniTextActive]}>{f}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Input
                placeholder="Administration notes (e.g. infusion rate, line access)"
                value={med.notes}
                onChangeText={(txt) => updateMedicationField(idx, 'notes', txt)}
                maxLength={500}
                style={{ marginBottom: 0 }}
              />
            </View>
          );
        })
      )}
    </View>
  );

  if (embedded) return content;

  return (
    <Card
      title="Active Medications & Infusions"
      subtitle="Document STAT drugs, active infusions, and dosage schedules"
    >
      {content}
    </Card>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
  },
  quickChip: {
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceSubtle,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  emptyBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    padding: 14,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  medRow: {
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 8,
  },
  medTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  medIndex: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  removeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.critical,
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  pillDivider: {
    width: 1,
    height: 14,
    backgroundColor: COLORS.borderStrong,
    marginHorizontal: 4,
  },
  miniPill: {
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  miniPillActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  miniText: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  miniTextActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },
});
