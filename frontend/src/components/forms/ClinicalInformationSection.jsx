import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Card, Input } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';

const CONDITION_PRESETS = [
  'Conscious & Oriented',
  'Hemodynamically Stable',
  'Unstable / On Inotropes',
  'Intubated & Ventilated',
  'On Supplemental O2',
  'Sedated',
];

function countWords(str) {
  if (!str || typeof str !== 'string') return 0;
  return str.trim().split(/\s+/).filter(Boolean).length;
}

export function ClinicalInformationSection({ formData, onChange, mode = 'full', embedded = false }) {
  const summaryText = formData.sum || '';
  const wordCount = countWords(summaryText);
  const isOverWordLimit = wordCount > 200;
  const excessWords = wordCount - 200;

  const showDiagnosis = mode === 'full' || mode === 'diagnosis';
  const showAssessment = mode === 'full' || mode === 'assessment';

  const content = (
    <View>
      {showDiagnosis && (
        <View style={styles.rowWrap}>
          <View style={{ flex: 1.4, minWidth: 260 }}>
            <Input
              label="Primary diagnosis"
              required
              value={formData.pd}
              onChangeText={(txt) => onChange('pd', txt)}
              placeholder="e.g. Acute Anterior Wall STEMI"
              maxLength={500}
              counterText={`${(formData.pd || '').length}/500`}
            />
          </View>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Input
              label="Secondary diagnosis / comorbidities"
              value={formData.secondaryDiagnosis}
              onChangeText={(txt) => onChange('secondaryDiagnosis', txt)}
              placeholder="e.g. Type 2 DM, Hypertension"
              maxLength={500}
            />
          </View>
        </View>
      )}

      {showAssessment && (
        <View>
          <Text style={styles.fieldLabel}>Current clinical condition</Text>
          <View style={styles.chipRow}>
            {CONDITION_PRESETS.map((cond) => {
              const active = (formData.currentCondition || '').includes(cond);
              return (
                <TouchableOpacity
                  key={cond}
                  onPress={() => onChange('currentCondition', cond)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{cond}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Input
            value={formData.currentCondition}
            onChangeText={(txt) => onChange('currentCondition', txt)}
            placeholder="Describe patient acuity, airway, perfusion, and monitoring status"
            maxLength={300}
          />

          <Input
            label="Clinical summary & stabilization course"
            value={summaryText}
            onChangeText={(txt) => onChange('sum', txt)}
            placeholder="Summarize onset, initial stabilization, procedures completed, and key handoff concerns..."
            multiline
            numberOfLines={4}
            maxLength={1500}
            counterText={`${wordCount}/200 words`}
            error={
              isOverWordLimit
                ? `Clinical summary exceeds 200 words. Please shorten by ${excessWords} word${excessWords > 1 ? 's' : ''}.`
                : null
            }
            style={{ marginBottom: 0 }}
          />
        </View>
      )}
    </View>
  );

  if (embedded) return content;

  return (
    <Card
      title={mode === 'assessment' ? '3. Clinical Assessment' : 'Clinical Diagnosis & Condition'}
      subtitle={
        mode === 'assessment'
          ? 'Current acuity status and concise handoff clinical summary'
          : 'Primary diagnosis, comorbidities, and clinical summary'
      }
    >
      {content}
    </Card>
  );
}

const styles = StyleSheet.create({
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 5,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  chip: {
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceSubtle,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  chipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  chipTextActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },
});
