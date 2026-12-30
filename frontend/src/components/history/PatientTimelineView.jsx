import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { Card, Badge, Button, PageHeader, EmptyState } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';
import { api } from '../../services/api';
import { ChevronLeft, Clock } from 'lucide-react-native';

export function PatientTimelineView({ pid, onSelectVersion, onBack }) {
  const [timeline, setTimeline] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (pid) {
      fetchTimeline();
    }
  }, [pid]);

  const fetchTimeline = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getPatientTimeline(pid);
      setTimeline(res.timeline || []);
    } catch (err) {
      setError(err.message || 'Failed to load timeline.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={{ marginBottom: 10 }}>
        <Button
          title="Back"
          onPress={onBack}
          size="small"
          variant="ghost"
          icon={<ChevronLeft size={14} color={COLORS.textSecondary} />}
          style={{ alignSelf: 'flex-start', paddingHorizontal: 4 }}
        />
      </View>

      <PageHeader
        title="Patient Immutable Timeline"
        subtitle={`UHID: ${pid} · Complete versioned transfer and audit history`}
      />

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="small" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading timeline...</Text>
        </View>
      ) : timeline.length === 0 ? (
        <EmptyState
          icon={<Clock size={24} color={COLORS.textMuted} />}
          title="No transfer history"
          subtitle={`No immutable records found for patient ID ${pid}.`}
        />
      ) : (
        timeline.map((item, idx) => (
          <View key={item._id} style={styles.timelineNode}>
            <View style={styles.railCol}>
              <View style={[styles.dot, item.isCurrent && styles.dotActive]} />
              {idx < timeline.length - 1 && <View style={styles.line} />}
            </View>
            <View style={{ flex: 1 }}>
              <Card
                style={[
                  { marginBottom: 12 },
                  item.isCurrent && { borderColor: COLORS.primaryBorder },
                ]}
              >
                <View style={styles.cardTop}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={styles.route}>{item.fh} → {item.th}</Text>
                    <Text style={styles.meta}>
                      v{item.version || 1} · {item.priority || 'Routine'} · {item.issuerUsername} · {new Date(item.submittedAt).toLocaleString()}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {item.isCurrent && <Badge label="Current" variant="success" dot />}
                    <Badge
                      label={item.status || 'RECORDED'}
                      variant={item.status === 'DISCREPANCY' ? 'critical' : item.status === 'RECEIVED' ? 'success' : 'info'}
                    />
                  </View>
                </View>

                <Text style={styles.diagnosis}>
                  <Text style={styles.labelInline}>Diagnosis: </Text>
                  {item.pd || 'Not specified'}
                </Text>

                {item.history && item.history.length > 0 && (
                  <View style={styles.auditBox}>
                    <Text style={styles.auditTitle}>Audit Events</Text>
                    {item.history.map((h, i) => (
                      <Text key={i} style={styles.auditItem}>
                        {new Date(h.timestamp).toLocaleTimeString()} · {h.action}: {h.notes}
                      </Text>
                    ))}
                  </View>
                )}

                <View style={{ marginTop: 10, alignItems: 'flex-start' }}>
                  <Button
                    title="Open record"
                    onPress={() => onSelectVersion(item)}
                    variant="outline"
                    size="small"
                  />
                </View>
              </Card>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    maxWidth: 880,
    alignSelf: 'center',
    width: '100%',
    paddingBottom: 40,
  },
  errorBox: {
    backgroundColor: COLORS.criticalBg,
    borderWidth: 1,
    borderColor: COLORS.criticalBorder,
    borderRadius: RADIUS.md,
    padding: 10,
    marginBottom: 12,
  },
  errorText: {
    color: COLORS.critical,
    fontSize: 12,
  },
  loadingWrap: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 32,
  },
  loadingText: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  timelineNode: {
    flexDirection: 'row',
  },
  railCol: {
    width: 24,
    alignItems: 'center',
    marginRight: 10,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.borderStrong,
    marginTop: 16,
  },
  dotActive: {
    backgroundColor: COLORS.primary,
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  line: {
    flex: 1,
    width: 1.5,
    backgroundColor: COLORS.border,
    marginVertical: 4,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  route: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  meta: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  diagnosis: {
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  labelInline: {
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  auditBox: {
    marginTop: 10,
    padding: 10,
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  auditTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  auditItem: {
    fontSize: 11,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
});
