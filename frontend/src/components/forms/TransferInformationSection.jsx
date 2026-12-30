import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Card, Input } from '../ui/Controls';
import { COLORS, RADIUS, TRANSFER_PRIORITIES } from '../../constants/theme';

const DEPARTMENTS = [
  'ICU',
  'Emergency / Trauma',
  'Cardiology CCU',
  'Neuro ICU',
  'NICU / PICU',
  'Surgery',
  'General Ward',
];

export function TransferInformationSection({ formData, onChange, embedded = false }) {
  const content = (
    <View>
      <View style={styles.rowWrap}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Input
            label="From hospital / facility"
            required
            value={formData.fh}
            onChangeText={(txt) => onChange('fh', txt)}
            placeholder="Referring hospital name"
            maxLength={150}
          />
        </View>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Input
            label="To hospital / facility"
            required
            value={formData.th}
            onChangeText={(txt) => onChange('th', txt)}
            placeholder="Receiving hospital name"
            maxLength={150}
          />
        </View>
      </View>

      <View style={styles.rowWrap}>
        <View style={{ flex: 1, minWidth: 240 }}>
          <Text style={styles.fieldLabel}>
            Transfer priority <Text style={{ color: COLORS.critical }}>*</Text>
          </Text>
          <View style={styles.priorityRow}>
            {TRANSFER_PRIORITIES.map((p) => {
              const isSelected = formData.priority === p.value;
              return (
                <TouchableOpacity
                  key={p.value}
                  onPress={() => onChange('priority', p.value)}
                  style={[
                    styles.priorityBtn,
                    isSelected && { backgroundColor: p.bg, borderColor: p.color },
                  ]}
                >
                  <View
                    style={[
                      styles.priorityDot,
                      { backgroundColor: isSelected ? p.color : COLORS.borderStrong },
                    ]}
                  />
                  <Text
                    style={[
                      styles.priorityText,
                      { color: isSelected ? p.color : COLORS.textSecondary, fontWeight: isSelected ? '700' : '500' },
                    ]}
                  >
                    {p.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={{ flex: 1, minWidth: 220 }}>
          <Input
            label="Referring clinician"
            value={formData.referringDoctor}
            onChangeText={(txt) => onChange('referringDoctor', txt)}
            placeholder="Attending physician"
            maxLength={150}
          />
        </View>
      </View>

      <Text style={styles.fieldLabel}>Receiving department</Text>
      <View style={styles.deptRow}>
        {DEPARTMENTS.map((dept) => {
          const selected = (formData.receivingDepartment || '') === dept;
          return (
            <TouchableOpacity
              key={dept}
              onPress={() => onChange('receivingDepartment', dept)}
              style={[styles.deptChip, selected && styles.deptChipActive]}
            >
              <Text style={[styles.deptText, selected && styles.deptTextActive]}>{dept}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.rowWrap}>
        <View style={{ flex: 2, minWidth: 260 }}>
          <Input
            label="Reason for transfer"
            required
            value={formData.rt}
            onChangeText={(txt) => onChange('rt', txt)}
            placeholder="e.g. Urgent Primary PCI / Level-1 Trauma ICU care"
            multiline
            numberOfLines={2}
            maxLength={500}
            counterText={`${(formData.rt || '').length}/500`}
            style={{ marginBottom: 0 }}
          />
        </View>
        <View style={{ flex: 1, minWidth: 180 }}>
          <Input
            label="Custom department"
            value={formData.receivingDepartment}
            onChangeText={(txt) => onChange('receivingDepartment', txt)}
            placeholder="e.g. Burn Unit"
            maxLength={100}
            style={{ marginBottom: 0 }}
          />
        </View>
      </View>
    </View>
  );

  if (embedded) return content;

  return (
    <Card
      title="2. Destination & Routing"
      subtitle="Originating facility, receiving unit, urgency, and ambulance dispatch"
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
    marginBottom: 4,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 5,
  },
  priorityRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 10,
  },
  priorityBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.sm,
    backgroundColor: '#FFFFFF',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  priorityDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  priorityText: {
    fontSize: 12,
  },
  deptRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  deptChip: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceSubtle,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  deptChipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  deptText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  deptTextActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },
});
