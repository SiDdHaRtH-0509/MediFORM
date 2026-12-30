import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Card, Input, Button, Badge } from '../ui/Controls';
import { COLORS, RADIUS, OTHER_DETAIL_CATEGORIES, OTHER_DETAIL_PRIORITIES } from '../../constants/theme';
import { Plus, Trash2 } from 'lucide-react-native';

const QUICK_OTHER_TEMPLATES = [
  { title: 'NPO / Fasting Status', value: 'Keep NPO for urgent intervention / surgery', category: 'DIETARY', priority: 'CRITICAL' },
  { title: 'Airway / O2 Support', value: 'High-flow O2 mask @ 10L/min; prepare airway kit', category: 'DEVICE', priority: 'CRITICAL' },
  { title: 'IV Access & Lines', value: 'Two 18G peripheral IV cannulas patent', category: 'NURSING', priority: 'IMPORTANT' },
  { title: 'Isolation / Precaution', value: 'Contact & droplet isolation protocol active', category: 'SPECIAL_INSTRUCTIONS', priority: 'IMPORTANT' },
];

export function OtherDetailsSection({ formData, onChange }) {
  const otherDetails = formData.otherDetails || [];

  const addOtherDetail = (template = null) => {
    if (otherDetails.length >= 20) return;
    const newDetail = template
      ? { ...template, timestamp: new Date().toISOString() }
      : {
          title: '',
          value: '',
          category: 'SPECIAL_INSTRUCTIONS',
          priority: 'CRITICAL',
          timestamp: new Date().toISOString(),
        };
    onChange('otherDetails', [...otherDetails, newDetail]);
  };

  const updateDetailField = (index, field, val) => {
    const updated = [...otherDetails];
    updated[index] = { ...updated[index], [field]: val };
    onChange('otherDetails', updated);
  };

  const removeDetail = (index) => {
    onChange('otherDetails', otherDetails.filter((_, i) => i !== index));
  };

  return (
    <Card
      title="7. Orders"
      subtitle="Dietary, airway, lines, precautions, and special nursing instructions"
      headerRight={
        <Button
          title="Add order"
          onPress={() => addOtherDetail()}
          disabled={otherDetails.length >= 20}
          variant="outline"
          size="small"
          icon={<Plus size={13} color={COLORS.textPrimary} />}
        />
      }
    >
      <View style={styles.quickRow}>
        {QUICK_OTHER_TEMPLATES.map((tpl) => (
          <TouchableOpacity
            key={tpl.title}
            onPress={() => addOtherDetail(tpl)}
            style={styles.quickChip}
          >
            <Text style={styles.quickChipText}>+ {tpl.title}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {otherDetails.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>No special orders added. Use a quick order above or click Add order.</Text>
        </View>
      ) : (
        otherDetails.map((detail, idx) => (
          <View key={idx} style={styles.detailCard}>
            <View style={styles.cardTop}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={styles.detailNum}>Order {idx + 1}</Text>
                <Badge
                  label={detail.priority || 'NORMAL'}
                  variant={detail.priority === 'CRITICAL' ? 'critical' : detail.priority === 'IMPORTANT' ? 'warning' : 'neutral'}
                />
              </View>
              <TouchableOpacity onPress={() => removeDetail(idx)} style={styles.removeBtn}>
                <Trash2 size={13} color={COLORS.critical} />
                <Text style={styles.removeText}>Remove</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.rowWrap}>
              <View style={{ flex: 1, minWidth: 200 }}>
                <Input
                  label="Order title"
                  required
                  placeholder="e.g. NPO Status, Ventilator Settings"
                  value={detail.title}
                  onChangeText={(txt) => updateDetailField(idx, 'title', txt)}
                  maxLength={100}
                  counterText={`${(detail.title || '').length}/100`}
                />
              </View>
              <View style={{ flex: 1.6, minWidth: 240 }}>
                <Input
                  label="Instruction details"
                  required
                  placeholder="e.g. Monitor urine output hourly; NPO until surgical review"
                  value={detail.value}
                  onChangeText={(txt) => updateDetailField(idx, 'value', txt)}
                  multiline
                  numberOfLines={2}
                  maxLength={2000}
                  counterText={`${(detail.value || '').length}/2000`}
                />
              </View>
            </View>

            <View style={styles.metaRow}>
              <View style={{ flex: 2, minWidth: 240 }}>
                <Text style={styles.subLabel}>Category</Text>
                <View style={styles.categoryWrap}>
                  {OTHER_DETAIL_CATEGORIES.map((cat) => {
                    const isSelected = detail.category === cat.value;
                    return (
                      <TouchableOpacity
                        key={cat.value}
                        onPress={() => updateDetailField(idx, 'category', cat.value)}
                        style={[styles.catChip, isSelected && styles.catChipActive]}
                      >
                        <Text style={[styles.catText, isSelected && styles.catTextActive]}>
                          {cat.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={{ flex: 1, minWidth: 200 }}>
                <Text style={styles.subLabel}>Priority</Text>
                <View style={styles.prioRow}>
                  {OTHER_DETAIL_PRIORITIES.map((p) => {
                    const isSelected = detail.priority === p.value;
                    return (
                      <TouchableOpacity
                        key={p.value}
                        onPress={() => updateDetailField(idx, 'priority', p.value)}
                        style={[
                          styles.prioBtn,
                          isSelected && {
                            borderColor: p.color,
                            backgroundColor:
                              p.value === 'CRITICAL' ? COLORS.criticalBg : p.value === 'IMPORTANT' ? COLORS.warningBg : COLORS.surfaceMuted,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.prioText,
                            { color: isSelected ? p.color : COLORS.textSecondary, fontWeight: isSelected ? '600' : '500' },
                          ]}
                        >
                          {p.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>
          </View>
        ))
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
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
  detailCard: {
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 12,
    marginBottom: 8,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  detailNum: {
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
    gap: 10,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  subLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  categoryWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  catChip: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  catChipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  catText: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  catTextActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },
  prioRow: {
    flexDirection: 'row',
    gap: 5,
  },
  prioBtn: {
    flex: 1,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  prioText: {
    fontSize: 11,
  },
});
