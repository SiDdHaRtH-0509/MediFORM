import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Card, Input, Button, Badge } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';
import { X, Plus } from 'lucide-react-native';

const QUICK_TESTS = ['ECG 12-Lead', 'Troponin-I', 'CBC', 'ABG', 'Chest X-Ray', 'CT Brain', 'RFT / Electrolytes'];

export function InvestigationSection({ formData, onChange }) {
  const [name, setName] = useState('');
  const [status, setStatus] = useState('Pending');
  const [notes, setNotes] = useState('');

  const investigations = formData.pi || [];

  const addInvestigationEntry = (invName, invStatus = status, invNotes = notes) => {
    if (!invName.trim() || investigations.length >= 50) return;
    const entry = `${invName.trim()} [${invStatus}]${invNotes.trim() ? `: ${invNotes.trim()}` : ''}`;
    onChange('pi', [...investigations, entry]);
  };

  const addInvestigation = () => {
    if (!name.trim()) return;
    addInvestigationEntry(name, status, notes);
    setName('');
    setNotes('');
  };

  const removeInvestigation = (index) => {
    onChange('pi', investigations.filter((_, i) => i !== index));
  };

  const parseStatus = (str) => {
    if (str.includes('[Abnormal]')) return 'critical';
    if (str.includes('[Completed]')) return 'success';
    return 'warning';
  };

  return (
    <Card
      title="6. Investigations & Laboratory Results"
      subtitle="Pending, completed, or abnormal imaging and lab findings"
      headerRight={
        <Badge
          label={`${investigations.length} recorded`}
          variant={investigations.length > 0 ? 'info' : 'neutral'}
        />
      }
    >
      <View style={styles.quickRow}>
        {QUICK_TESTS.map((t) => (
          <TouchableOpacity
            key={t}
            onPress={() => addInvestigationEntry(t, status, '')}
            style={styles.quickChip}
          >
            <Text style={styles.quickChipText}>+ {t}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.addRow}>
        <View style={{ flex: 1.4, minWidth: 180 }}>
          <Input
            label="Test / study name"
            placeholder="e.g. CBC, CT Brain"
            value={name}
            onChangeText={setName}
            maxLength={150}
          />
        </View>
        <View style={{ flex: 1.6, minWidth: 200 }}>
          <Input
            label="Findings / notes"
            placeholder="e.g. Hb 8.4 g/dL, ST elevation V1–V4"
            value={notes}
            onChangeText={setNotes}
            onSubmitEditing={addInvestigation}
            maxLength={300}
          />
        </View>
      </View>

      <View style={styles.controlRow}>
        <View style={styles.statusGroup}>
          {['Pending', 'Completed', 'Abnormal'].map((st) => {
            const active = status === st;
            const toneColor = st === 'Abnormal' ? COLORS.critical : st === 'Completed' ? COLORS.success : COLORS.warning;
            const toneBg = st === 'Abnormal' ? COLORS.criticalBg : st === 'Completed' ? COLORS.successBg : COLORS.warningBg;
            return (
              <TouchableOpacity
                key={st}
                onPress={() => setStatus(st)}
                style={[
                  styles.statusBtn,
                  active && { backgroundColor: toneBg, borderColor: toneColor },
                ]}
              >
                <Text
                  style={[
                    styles.statusText,
                    active && { color: toneColor, fontWeight: '600' },
                  ]}
                >
                  {st}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Button
          title="Add result"
          onPress={addInvestigation}
          disabled={!name.trim() || investigations.length >= 50}
          variant="outline"
          size="small"
          icon={<Plus size={13} color={COLORS.textPrimary} />}
        />
      </View>

      {investigations.length > 0 && (
        <View style={styles.list}>
          {investigations.map((item, idx) => {
            const text = typeof item === 'string' ? item : JSON.stringify(item);
            const variant = parseStatus(text);
            return (
              <View key={idx} style={[styles.listRow, idx === investigations.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View
                    style={[
                      styles.dot,
                      {
                        backgroundColor:
                          variant === 'critical' ? COLORS.critical : variant === 'success' ? COLORS.success : COLORS.warning,
                      },
                    ]}
                  />
                  <Text style={styles.itemText}>{text}</Text>
                </View>
                <TouchableOpacity onPress={() => removeInvestigation(idx)} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                  <X size={14} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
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
  addRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  controlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  statusGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  statusBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  list: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: '#FFFFFF',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  itemText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
});
