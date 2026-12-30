import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Platform } from 'react-native';
import { Input, Button, Badge, PageHeader, EmptyState } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';
import { api } from '../../services/api';
import { QrCode, ArrowRight, Clock, Search, RefreshCw, History } from 'lucide-react-native';

export function TransferHistoryView({ onSelectTransfer, onViewTimeline, onShowQR }) {
  const [tab, setTab] = useState('issued'); // 'issued' | 'scanned'
  const [transfers, setTransfers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchHistory();
  }, [tab]);

  const fetchHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = tab === 'issued'
        ? await api.getDoctorIssuedHistory()
        : await api.getRecipientScannedHistory();
      setTransfers(res.transfers || []);
    } catch (err) {
      setError(err.message || 'Failed to fetch transfer history.');
    } finally {
      setLoading(false);
    }
  };

  const filteredTransfers = transfers.filter((t) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (t.nam || '').toLowerCase().includes(q) ||
      (t.pid || '').toLowerCase().includes(q) ||
      (t.fh || '').toLowerCase().includes(q) ||
      (t.th || '').toLowerCase().includes(q) ||
      (t.pd || '').toLowerCase().includes(q)
    );
  });

  const getPriorityVariant = (p) => {
    if (p === 'Emergency') return 'critical';
    if (p === 'Urgent') return 'warning';
    return 'neutral';
  };

  const getStatusVariant = (st) => {
    if (st === 'DISCREPANCY') return 'critical';
    if (st === 'RECEIVED' || st === 'ACKNOWLEDGED') return 'success';
    if (st === 'IN_TRANSIT') return 'info';
    return 'neutral';
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <PageHeader
        title="Transfers"
        subtitle="Audit-tracked outgoing and received patient transfer folios"
        right={
          <Button
            title="Refresh"
            onPress={fetchHistory}
            variant="outline"
            size="small"
            icon={<RefreshCw size={13} color={COLORS.textSecondary} />}
          />
        }
      />

      <View style={styles.toolbar}>
        <View style={styles.tabs}>
          <TouchableOpacity
            onPress={() => setTab('issued')}
            style={[styles.tabBtn, tab === 'issued' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === 'issued' && styles.tabTextActive]}>
              Issued by me
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setTab('scanned')}
            style={[styles.tabBtn, tab === 'scanned' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === 'scanned' && styles.tabTextActive]}>
              Received / Scanned
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchWrap}>
          <Search size={14} color={COLORS.textMuted} style={styles.searchIcon} />
          <Input
            placeholder="Search patient name, UHID, hospital, or diagnosis..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            maxLength={100}
            style={{ marginBottom: 0, flex: 1 }}
            inputStyle={{ paddingLeft: 32 }}
          />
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
          <Text style={styles.loadingText}>Loading transfers...</Text>
        </View>
      ) : filteredTransfers.length === 0 ? (
        <EmptyState
          icon={<History size={26} color={COLORS.textMuted} />}
          title="No transfers found"
          subtitle="Transfers matching this tab and search filter will appear here."
        />
      ) : (
        <View style={styles.tableCard}>
          <View style={styles.tableHeader}>
            <Text style={[styles.th, { flex: 1.9 }]}>Patient</Text>
            <Text style={[styles.th, { flex: 2.1 }]}>Route & Diagnosis</Text>
            <Text style={[styles.th, { flex: 1.2 }]}>Status</Text>
            <Text style={[styles.th, { flex: 0.9 }]}>Date</Text>
            <Text style={[styles.th, { width: 220, textAlign: 'right' }]}>Actions</Text>
          </View>

          {filteredTransfers.map((item, idx) => (
            <View
              key={item._id}
              style={[styles.row, idx === filteredTransfers.length - 1 && { borderBottomWidth: 0 }]}
            >
              <View style={{ flex: 1.9, paddingRight: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={styles.patientName}>{item.nam}</Text>
                  <Badge
                    label={item.priority || 'Routine'}
                    variant={getPriorityVariant(item.priority)}
                    dot={item.priority === 'Emergency'}
                  />
                </View>
                <Text style={styles.meta}>
                  {item.pid} · {item.age || '—'}y · {item.bg || '—'}
                </Text>
              </View>

              <View style={{ flex: 2.1, paddingRight: 10 }}>
                <Text style={styles.route} numberOfLines={1}>
                  {item.fh} → {item.th}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {item.pd || 'No primary diagnosis'}
                </Text>
              </View>

              <View style={{ flex: 1.2, paddingRight: 8 }}>
                <Badge
                  label={(item.status || 'PENDING').replace(/_/g, ' ')}
                  variant={getStatusVariant(item.status)}
                />
              </View>

              <View style={{ flex: 0.9, paddingRight: 8 }}>
                <Text style={styles.dateText}>
                  {item.submittedAt ? new Date(item.submittedAt).toLocaleDateString() : '—'}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {item.issuerUsername ? item.issuerUsername.split('@')[0] : ''}
                </Text>
              </View>

              <View style={styles.actionsCell}>
                {onShowQR && (
                  <Button
                    title="QR"
                    onPress={() => onShowQR(item)}
                    variant="outline"
                    size="small"
                    icon={<QrCode size={12} color={COLORS.textSecondary} />}
                  />
                )}
                <Button
                  title="Timeline"
                  onPress={() => onViewTimeline(item.pid)}
                  variant="outline"
                  size="small"
                  icon={<Clock size={12} color={COLORS.textSecondary} />}
                />
                <Button
                  title="Open"
                  onPress={() => onSelectTransfer(item)}
                  variant="outlinePrimary"
                  size="small"
                  icon={<ArrowRight size={12} color={COLORS.primary} />}
                />
              </View>
            </View>
          ))}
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
    gap: 12,
    alignItems: 'center',
    marginBottom: 14,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.sm,
    padding: 2,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADIUS.sm - 1,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  tabBtnActive: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '600',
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
  route: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  dateText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  meta: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  actionsCell: {
    width: 220,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 6,
  },
});
