import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Card, Input } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';

const GENDERS = ['Male', 'Female', 'Other'];
const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export function PatientIdentitySection({ formData, onChange }) {
  const generateQuickPid = () => {
    const code = `PAT-${new Date().getFullYear().toString().slice(-2)}${Math.floor(10000 + Math.random() * 90000)}`;
    onChange('pid', code);
  };

  return (
    <Card
      title="1. Patient Information"
      subtitle="Verify legal identity, blood group, and emergency contact"
    >
      <View style={styles.rowWrap}>
        <View style={{ flex: 2, minWidth: 240 }}>
          <Input
            label="Patient full name"
            required
            value={formData.nam}
            onChangeText={(txt) => onChange('nam', txt)}
            placeholder="e.g. Rajesh Sharma"
            maxLength={150}
            counterText={`${(formData.nam || '').length}/150`}
          />
        </View>
        <View style={{ flex: 1.3, minWidth: 180 }}>
          <View style={styles.labelWithAction}>
            <Text style={styles.fieldLabelInline}>
              Patient ID / UHID <Text style={{ color: COLORS.critical }}>*</Text>
            </Text>
            <TouchableOpacity onPress={generateQuickPid} style={styles.inlineLinkBtn}>
              <Text style={styles.inlineLinkText}>Generate</Text>
            </TouchableOpacity>
          </View>
          <Input
            value={formData.pid}
            onChangeText={(txt) => onChange('pid', txt)}
            placeholder="e.g. PAT-260142"
            maxLength={64}
          />
        </View>
        <View style={{ width: 100 }}>
          <Input
            label="Age (yrs)"
            required
            keyboardType="numeric"
            value={formData.age ? String(formData.age) : ''}
            onChangeText={(txt) => onChange('age', txt.replace(/[^0-9]/g, ''))}
            placeholder="e.g. 48"
            maxLength={3}
          />
        </View>
      </View>

      <View style={styles.rowWrap}>
        <View style={{ minWidth: 200, flex: 1 }}>
          <Text style={styles.fieldLabel}>Sex / Gender</Text>
          <View style={styles.segmentedRow}>
            {GENDERS.map((g) => {
              const selected = (formData.gender || 'Male') === g;
              return (
                <TouchableOpacity
                  key={g}
                  onPress={() => onChange('gender', g)}
                  style={[styles.segOption, selected && styles.segOptionActive]}
                >
                  <Text style={[styles.segText, selected && styles.segTextActive]}>{g}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={{ minWidth: 280, flex: 1.7 }}>
          <Text style={styles.fieldLabel}>
            Blood Group <Text style={{ color: COLORS.critical }}>*</Text>
          </Text>
          <View style={styles.bgRow}>
            {BLOOD_GROUPS.map((bg) => {
              const selected = (formData.bg || '').toUpperCase() === bg;
              return (
                <TouchableOpacity
                  key={bg}
                  onPress={() => onChange('bg', bg)}
                  style={[styles.bgChip, selected && styles.bgChipActive]}
                >
                  <Text style={[styles.bgChipText, selected && styles.bgChipTextActive]}>{bg}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      <View style={styles.rowWrap}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Input
            label="Patient contact phone"
            keyboardType="phone-pad"
            value={formData.contactNumber}
            onChangeText={(txt) => onChange('contactNumber', txt)}
            placeholder="+91 98765 43210"
            maxLength={20}
            style={{ marginBottom: 0 }}
          />
        </View>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Input
            label="Next of kin / emergency contact"
            value={formData.emergencyContact}
            onChangeText={(txt) => onChange('emergencyContact', txt)}
            placeholder="Name & phone"
            maxLength={150}
            style={{ marginBottom: 0 }}
          />
        </View>
      </View>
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
  labelWithAction: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
    height: 17,
  },
  fieldLabelInline: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 4,
  },
  inlineLinkBtn: {
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  inlineLinkText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.primary,
  },
  segmentedRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    padding: 2,
    marginBottom: 10,
  },
  segOption: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: RADIUS.sm - 1,
    alignItems: 'center',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  segOptionActive: {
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
  bgRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginBottom: 10,
  },
  bgChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: '#FFFFFF',
    minWidth: 42,
    alignItems: 'center',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  bgChipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  bgChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  bgChipTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
});
