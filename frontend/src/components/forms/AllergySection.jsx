import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Card, Input, Button, Badge } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';
import { Check, X } from 'lucide-react-native';

const COMMON_ALLERGIES = ['Penicillin', 'Sulfa Drugs', 'NSAIDs / Aspirin', 'Cephalosporins', 'Latex', 'IV Contrast Dye'];

export function AllergySection({ formData, onChange, embedded = false }) {
  const [newAllergy, setNewAllergy] = useState('');
  const allergies = formData.alg || [];
  const noKnownAllergies = formData.noKnownAllergies || false;
  const hasRealAllergies = allergies.some((a) => a !== 'No Known Allergies');

  const toggleNoKnownAllergies = () => {
    if (!noKnownAllergies) {
      onChange('noKnownAllergies', true);
      onChange('alg', ['No Known Allergies']);
    } else {
      onChange('noKnownAllergies', false);
      onChange('alg', []);
    }
  };

  const addSpecificAllergy = (itemText) => {
    const trimmed = (itemText || '').trim();
    if (!trimmed) return;
    if (allergies.length >= 20) return;
    if (allergies.some((a) => a.toLowerCase() === trimmed.toLowerCase())) return;

    const updated = allergies.filter((a) => a !== 'No Known Allergies').concat(trimmed);
    onChange('noKnownAllergies', false);
    onChange('alg', updated);
  };

  const addAllergy = () => {
    addSpecificAllergy(newAllergy);
    setNewAllergy('');
  };

  const removeAllergy = (index) => {
    const updated = allergies.filter((_, i) => i !== index);
    onChange('alg', updated);
    if (updated.length === 0) {
      onChange('noKnownAllergies', false);
    }
  };

  const content = (
    <View>
      <View style={styles.topRow}>
        <Text style={styles.fieldLabel}>Drug & contrast allergies</Text>
        <TouchableOpacity
          onPress={toggleNoKnownAllergies}
          style={[styles.nkdaBtn, noKnownAllergies && styles.nkdaBtnActive]}
        >
          {noKnownAllergies && <Check size={12} color={COLORS.success} style={{ marginRight: 4 }} />}
          <Text style={[styles.nkdaText, noKnownAllergies && { color: COLORS.success }]}>
            {noKnownAllergies ? 'NKDA Verified' : 'Mark NKDA'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.quickRow}>
        {COMMON_ALLERGIES.map((item) => {
          const isAdded = allergies.some((a) => a.toLowerCase() === item.toLowerCase());
          return (
            <TouchableOpacity
              key={item}
              onPress={() => addSpecificAllergy(item)}
              style={[styles.quickChip, isAdded && styles.quickChipAdded]}
            >
              <Text style={[styles.quickChipText, isAdded && { color: COLORS.critical, fontWeight: '600' }]}>
                {isAdded ? `Flagged: ${item}` : `+ ${item}`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.inputRow}>
        <View style={{ flex: 1, marginRight: 8 }}>
          <Input
            placeholder="Add other allergy (e.g. Morphine, Iodine, Peanuts)"
            value={newAllergy}
            onChangeText={setNewAllergy}
            onSubmitEditing={addAllergy}
            maxLength={150}
            style={{ marginBottom: 0 }}
          />
        </View>
        <Button
          title="Add"
          onPress={addAllergy}
          variant="outline"
          size="medium"
          disabled={!newAllergy.trim() || allergies.length >= 20}
        />
      </View>

      {allergies.length > 0 && (
        <View style={styles.selectedRow}>
          {allergies.map((item, idx) => {
            const isNkda = item === 'No Known Allergies';
            return (
              <View key={idx} style={[styles.tag, isNkda ? styles.tagNkda : styles.tagCrit]}>
                <Text style={[styles.tagText, { color: isNkda ? COLORS.success : COLORS.critical }]}>
                  {item}
                </Text>
                {!isNkda && (
                  <TouchableOpacity
                    onPress={() => removeAllergy(idx)}
                    style={{ marginLeft: 5 }}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <X size={12} color={COLORS.critical} />
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );

  if (embedded) return content;

  return (
    <Card
      title="Allergies & Drug Safety"
      subtitle="Document known drug, contrast, latex, or food allergies"
      headerRight={
        <Badge
          label={hasRealAllergies ? `${allergies.length} Allergy Alert` : noKnownAllergies ? 'NKDA' : 'Unverified'}
          variant={hasRealAllergies ? 'critical' : noKnownAllergies ? 'success' : 'warning'}
          dot
        />
      }
    >
      {content}
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  nkdaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: '#FFFFFF',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  nkdaBtnActive: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  nkdaText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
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
  quickChipAdded: {
    backgroundColor: COLORS.criticalBg,
    borderColor: COLORS.criticalBorder,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  selectedRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  tagNkda: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  tagCrit: {
    backgroundColor: COLORS.criticalBg,
    borderColor: COLORS.criticalBorder,
  },
  tagText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
