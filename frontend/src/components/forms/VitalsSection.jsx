import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Card, Input, Badge } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';
import { calculateNEWS2 } from '../../utils/clinicalDecisionSupport';

export function VitalsSection({ formData, onChange, embedded = false }) {
  const vitals = formData.vit || {};

  const updateVital = (field, val) => {
    onChange('vit', { ...vitals, [field]: val });
  };

  const news = calculateNEWS2(vitals);
  const badgeVariant =
    news.riskLevel === 'HIGH' ? 'critical'
      : news.riskLevel === 'MEDIUM' ? 'warning'
        : news.riskLevel === 'INCOMPLETE' ? 'neutral' : 'success';
  const borderColor =
    news.riskLevel === 'HIGH' ? COLORS.criticalBorder
      : news.riskLevel === 'MEDIUM' ? COLORS.warningBorder : COLORS.border;
  const bgColor =
    news.riskLevel === 'HIGH' ? COLORS.criticalBg
      : news.riskLevel === 'MEDIUM' ? COLORS.warningBg : COLORS.surfaceSubtle;
  const scoreColor =
    news.riskLevel === 'HIGH' ? COLORS.critical
      : news.riskLevel === 'MEDIUM' ? COLORS.warning
        : news.riskLevel === 'INCOMPLETE' ? COLORS.textMuted : COLORS.success;

  const content = (
    <View>
      <View style={styles.newsStrip}>
        <View style={[styles.newsBox, { borderColor, backgroundColor: bgColor }]}>
          <View style={styles.newsLeft}>
            <Text style={styles.newsTitle}>NEWS2 Early Warning Score</Text>
            <Text style={styles.newsSub}>{news.label}</Text>
            {news.notDocumentedParameters?.length > 0 && (
              <Text style={styles.newsHint}>Not documented: {news.notDocumentedParameters.join(', ')}</Text>
            )}
          </View>
          <View style={styles.newsRight}>
            <Text style={[styles.newsScore, { color: scoreColor }]}>
              {news.riskLevel === 'INCOMPLETE' ? '—' : news.score}
            </Text>
            <Badge label={news.riskLevel === 'INCOMPLETE' ? 'INCOMPLETE' : `${news.riskLevel} RISK`} variant={badgeVariant} />
          </View>
        </View>
      </View>

      <View style={styles.grid}>
        <View style={styles.cell}>
          <Input
            label="Heart rate (bpm)"
            keyboardType="numeric"
            value={vitals.hr !== undefined && vitals.hr !== null ? String(vitals.hr) : ''}
            onChangeText={(txt) => updateVital('hr', txt ? Number(txt.replace(/[^0-9]/g, '')) : null)}
            placeholder="60–100"
            maxLength={3}
          />
        </View>
        <View style={styles.cell}>
          <Input
            label="Blood pressure (mmHg)"
            value={vitals.bp || ''}
            onChangeText={(txt) => updateVital('bp', txt)}
            placeholder="120/80"
            maxLength={15}
          />
        </View>
        <View style={styles.cell}>
          <Input
            label="Resp. rate (/min)"
            keyboardType="numeric"
            value={vitals.rr !== undefined && vitals.rr !== null ? String(vitals.rr) : ''}
            onChangeText={(txt) => updateVital('rr', txt ? Number(txt.replace(/[^0-9]/g, '')) : null)}
            placeholder="12–20"
            maxLength={3}
          />
        </View>
        <View style={styles.cell}>
          <Input
            label="SpO₂ (%)"
            keyboardType="numeric"
            value={vitals.spo2 !== undefined && vitals.spo2 !== null ? String(vitals.spo2) : ''}
            onChangeText={(txt) => updateVital('spo2', txt ? Number(txt.replace(/[^0-9]/g, '')) : null)}
            placeholder="96–100"
            maxLength={3}
          />
        </View>
        <View style={styles.cell}>
          <Input
            label={`Temperature (${vitals.tempUnit === 'F' ? '°F' : '°C'})`}
            keyboardType="numeric"
            value={vitals.temp !== undefined && vitals.temp !== null ? String(vitals.temp) : ''}
            onChangeText={(txt) => updateVital('temp', txt ? Number(txt.replace(/[^0-9.]/g, '')) : null)}
            placeholder={vitals.tempUnit === 'F' ? '97.7–99.5' : '36.5–37.5'}
            maxLength={5}
            style={{ marginBottom: 0 }}
          />
        </View>
        <View style={styles.cell}>
          <Input
            label="GCS score (3–15)"
            keyboardType="numeric"
            value={vitals.gcs !== undefined && vitals.gcs !== null ? String(vitals.gcs) : ''}
            onChangeText={(txt) => updateVital('gcs', txt ? Number(txt.replace(/[^0-9]/g, '')) : null)}
            placeholder="15"
            maxLength={2}
            style={{ marginBottom: 0 }}
          />
        </View>
        <View style={styles.cell}>
          <Input
            label="Blood glucose (mg/dL)"
            keyboardType="numeric"
            value={vitals.glucose !== undefined && vitals.glucose !== null ? String(vitals.glucose) : ''}
            onChangeText={(txt) => updateVital('glucose', txt ? Number(txt.replace(/[^0-9]/g, '')) : null)}
            placeholder="70–140"
            maxLength={4}
            style={{ marginBottom: 0 }}
          />
        </View>
      </View>
    </View>
  );

  if (embedded) return content;

  return (
    <Card
      title="Physiological Vitals & NEWS2"
      subtitle="Live early-warning score updates automatically as values are entered"
      headerRight={<Badge label={`NEWS2: ${news.score}`} variant={badgeVariant} dot />}
    >
      {content}
    </Card>
  );
}

const styles = StyleSheet.create({
  newsStrip: {
    marginBottom: 12,
  },
  newsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 10,
  },
  newsLeft: {
    flex: 1,
  },
  newsTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  newsSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  newsHint: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  newsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  newsScore: {
    fontSize: 20,
    fontWeight: '800',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  cell: {
    flex: 1,
    minWidth: 145,
  },
});
