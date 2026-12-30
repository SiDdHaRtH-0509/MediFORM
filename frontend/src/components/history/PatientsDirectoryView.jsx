import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Platform } from 'react-native';
import { Button, Badge, Input, PageHeader, EmptyState } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';
import { api } from '../../services/api';
import { calculateNEWS2 } from '../../utils/clinicalDecisionSupport';
import { Users, Search, RefreshCw, Plus, Clock, ArrowRight } from 'lucide-react-native';

export function PatientsDirectoryView({ onViewTimeline, onSelectTransfer, onNewTransferForPatient }) {
  const [transfers, setTransfers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPriority, setFilterPriority] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadPatients = async () => {
    setLoading(true);
    setError(null);
    try {
      const [issuedRes, scannedRes] = await Promise.all([
        api.getDoctorIssuedHistory().catch(() => ({ transfers: [] })),
        api.getRecipientScannedHistory().catch(() => ({ transfers: [] })),
      ]);
      const rawCombined = [...(issuedRes?.transfers || []), ...(scannedRes?.transfers || [])];
      const seenIds = new Set();
      const combined = rawCombined.filter((t) => {
        const tid = t._id || t.id;
        if (!tid) return true;
        if (seenIds.has(tid)) return false;
        seenIds.add(tid);
        return true;
      });
      setTransfers(combined);
    } catch (err) {
      setError(err.message || 'Unable to load patient records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPatients();
  }, []);

  const patients = useMemo(() => {
    const map = new Map();
    transfers.forEach((t) => {
      const key = (t.pid || t.nam || t._id || '').trim().toUpperCase();
      if (!key) return;
      const existing = map.get(key);
      const tTime = new Date(t.submittedAt || t.createdAt || 0).getTime();
      if (!existing) {
        map.set(key, {
          key,
          pid: t.pid || 'Unknown',
          nam: t.nam || 'Unnamed Patient',
          age: t.age,
          gender: t.gender,
          bg: t.bg,
          contactNumber: t.contactNumber,
          allergies: Array.isArray(t.alg) ? t.alg : [],
          latestTransfer: t,
          latestTime: tTime,
          transferCount: 1,
        });
      } else {
        existing.transferCount += 1;
        if (tTime > existing.latestTime) {
          existing.latestTransfer = t;
          existing.latestTime = tTime;
          existing.nam = t.nam || existing.nam;
          existing.age = t.age ?? existing.age;
          existing.gender = t.gender || existing.gender;
          existing.bg = t.bg || existing.bg;
          existing.allergies = Array.isArray(t.alg) ? t.alg : existing.allergies;
        }
      }
    });
    return Array.from(map.values()).sort((a, b) => b.latestTime - a.latestTime);
  }, [transfers]);

  const filtered = useMemo(() => {
    return patients.filter((p) => {
      if (filterPriority !== 'ALL' && (p.latestTransfer?.priority || 'Routine') !== filterPriority) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        p.nam.toLowerCase().includes(q) ||
        p.pid.toLowerCase().includes(q) ||
        (p.latestTransfer?.pd || '').toLowerCase().includes(q) ||
        (p.bg || '').toLowerCase().includes(q)
      );
    });
  }, [patients, searchQuery, filterPriority]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <PageHeader
        title="Patients"
        subtitle="Unique patients across issued and received transfers with latest acuity and allergy alerts"
        right={
          <Button
            title="Refresh"
            onPress={loadPatients}
            variant="outline"
            size="small"
            icon={<RefreshCw size={13} color={COLORS.textSecondary} />}
          />
        }
      />

      {/* Search & Filter Row */}
      <View style={styles.toolbar}>
        <View style={styles.searchWrap}>
          <Search size={14} color={COLORS.textMuted} style={styles.searchIcon} />
          <Input
            placeholder="Search by patient name, UHID, diagnosis, or blood group..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={{ marginBottom: 0, flex: 1 }}
            inputStyle={{ paddingLeft: 32 }}
          />
        </View>
        <View style={styles.filterGroup}>
          {['ALL', 'Emergency', 'Urgent', 'Routine'].map((lvl) => {
            const active = filterPriority === lvl;
            return (
              <TouchableOpacity
                key={lvl}
                onPress={() => setFilterPriority(lvl)}
                style={[styles.filterBtn, active && styles.filterBtnActive]}
              >
                <Text style={[styles.filterBtnText, active && styles.filterBtnTextActive]}>
                  {lvl === 'ALL' ? 'All' : lvl}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="small" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading patient directory...</Text>
        </View>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users size={26} color={COLORS.textMuted} />}
          title={patients.length === 0 ? 'No patients yet' : 'No matching patients'}
          subtitle={
            patients.length === 0
              ? 'Patients appear here automatically once you create or receive a transfer folio.'
              : 'Try clearing the search query or selecting a different priority filter.'
          }
        />
      ) : (
        <View style={styles.tableCard}>
          {/* Table Header */}
          <View style={styles.tableHeader}>
            <Text style={[styles.th, { flex: 2.2 }]}>Patient</Text>
            <Text style={[styles.th, { flex: 1 }]}>Blood / Demo</Text>
            <Text style={[styles.th, { flex: 2 }]}>Latest Diagnosis & Route</Text>
            <Text style={[styles.th, { flex: 1.1 }]}>Safety / Acuity</Text>
            <Text style={[styles.th, { width: 210, textAlign: 'right' }]}>Actions</Text>
          </View>

          {filtered.map((p, idx) => {
            const tr = p.latestTransfer;
            const news = calculateNEWS2(tr?.vit || {});
            const hasAllergy = p.allergies.length > 0 && !p.allergies.includes('No Known Allergies');
            const isEmerg = tr?.priority === 'Emergency';

            return (
              <View
                key={p.key}
                style={[styles.row, idx === filtered.length - 1 && { borderBottomWidth: 0 }]}
              >
                <View style={{ flex: 2.2, paddingRight: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={styles.patientName}>{p.nam}</Text>
                    {isEmerg && <Badge label="Emergency" variant="critical" dot />}
                  </View>
                  <Text style={styles.meta}>
                    {p.pid} · {p.transferCount} transfer{p.transferCount > 1 ? 's' : ''}
                  </Text>
                </View>

                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.cellMain}>{p.bg || '—'}</Text>
                  <Text style={styles.meta}>
                    {p.age ? `${p.age}y` : '—'} · {p.gender || '—'}
                  </Text>
                </View>

                <View style={{ flex: 2, paddingRight: 10 }}>
                  <Text style={styles.cellMain} numberOfLines={1}>
                    {tr?.pd || 'Pending diagnosis'}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {tr?.fh || '—'} → {tr?.th || '—'}
                  </Text>
                </View>

                <View style={{ flex: 1.1, paddingRight: 8, gap: 4 }}>
                  {hasAllergy ? (
                    <Badge label={`Allergy: ${p.allergies[0]}`} variant="critical" />
                  ) : (
                    <Badge label="NKDA" variant="neutral" />
                  )}
                  <Badge
                    label={`NEWS2 ${news.score}`}
                    variant={news.riskLevel === 'HIGH' ? 'critical' : news.riskLevel === 'MEDIUM' ? 'warning' : 'success'}
                  />
                </View>

                <View style={styles.actionsCell}>
                  <Button
                    title="Timeline"
                    onPress={() => onViewTimeline && onViewTimeline(p.pid)}
                    variant="outline"
                    size="small"
                    icon={<Clock size={12} color={COLORS.textSecondary} />}
                  />
                  <Button
                    title="Open"
                    onPress={() => onSelectTransfer && onSelectTransfer(tr)}
                    variant="outlinePrimary"
                    size="small"
                    icon={<ArrowRight size={12} color={COLORS.primary} />}
                  />
                  {onNewTransferForPatient && (
                    <Button
                      title=""
                      onPress={() => onNewTransferForPatient(p)}
                      variant="ghost"
                      size="small"
                      icon={<Plus size={14} color={COLORS.primary} />}
                    />
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    maxWidth: 1180,
    alignSelf: 'center',
    width: '100%',
    paddingBottom: 40,
  },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    alignItems: 'center',
    marginBottom: 14,
  },
  searchWrap: {
    flex: 1,
    minWidth: 260,
    position: 'relative',
    justifyContent: 'center',
  },
  searchIcon: {
    position: 'absolute',
    left: 10,
    zIndex: 2,
  },
  filterGroup: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.sm,
    padding: 2,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.sm - 1,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  filterBtnActive: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterBtnText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  filterBtnTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '600',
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
    fontWeight: '500',
  },
  loadingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  tableCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceSubtle,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  th: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexWrap: 'wrap',
    gap: 6,
  },
  patientName: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  cellMain: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  meta: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  actionsCell: {
    width: 210,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 6,
  },
});
