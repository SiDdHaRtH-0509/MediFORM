import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Platform } from 'react-native';
import { Input, Button, Badge, PageHeader, EmptyState } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';
import { api } from '../../services/api';
import { usePreferences } from '../../contexts/PreferencesContext';
import { QrCode, ArrowRight, Clock, Search, RefreshCw, History, ArrowUpDown, Shield } from 'lucide-react-native';

export function TransferHistoryView({ onSelectTransfer, onViewTimeline, onShowQR }) {
  const { formatDate, formatTime, formatDateTime, borderColor } = usePreferences();

  // 'recent' = Rolling last 48 hours | 'archive' = Older than 48 hours (strictly 4 fields)
  const [section, setSection] = useState('recent');

  // Recent 48h state
  const [recentTransfers, setRecentTransfers] = useState([]);
  const [recentSearch, setRecentSearch] = useState('');
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [openingId, setOpeningId] = useState(null);

  // Archive (>48h) state — holds ONLY { patientName, fromHospital, toHospital, transferredAt }
  const [archiveSummaries, setArchiveSummaries] = useState([]);
  const [archiveSearch, setArchiveSearch] = useState('');
  const [archiveSort, setArchiveSort] = useState('newest'); // 'newest' | 'oldest'
  const [loadingArchive, setLoadingArchive] = useState(false);

  const [error, setError] = useState(null);

  const fetchRecent = useCallback(async () => {
    setLoadingRecent(true);
    setError(null);
    try {
      const res = await api.getRecentTransfers();
      setRecentTransfers(Array.isArray(res?.transfers) ? res.transfers : []);
    } catch (err) {
      setError(err.message || 'Failed to load recent transfers.');
    } finally {
      setLoadingRecent(false);
    }
  }, []);

  const fetchArchive = useCallback(async () => {
    setLoadingArchive(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (archiveSearch.trim()) params.append('search', archiveSearch.trim());
      params.append('sort', archiveSort);
      const res = await api.getArchiveTransferSummaries(params.toString());
      // Defensively enforce exact 4-field shape in frontend state as well
      const safe = (Array.isArray(res?.summaries) ? res.summaries : []).map((row) => ({
        patientName: row.patientName || 'Unknown',
        fromHospital: row.fromHospital || 'Unknown',
        toHospital: row.toHospital || 'Unknown',
        transferredAt: row.transferredAt || null,
      }));
      setArchiveSummaries(safe);
    } catch (err) {
      setError(err.message || 'Failed to load transfer history.');
    } finally {
      setLoadingArchive(false);
    }
  }, [archiveSearch, archiveSort]);

  useEffect(() => {
    if (section === 'recent') {
      fetchRecent();
    } else {
      fetchArchive();
    }
  }, [section, fetchRecent, fetchArchive]);

  const handleOpenRecent = async (item) => {
    if (!onSelectTransfer) return;
    setOpeningId(item._id);
    setError(null);
    try {
      const res = await api.getTransferById(item._id);
      if (res?.transfer) {
        onSelectTransfer(res.transfer);
      } else {
        onSelectTransfer(item);
      }
    } catch (err) {
      setError(err.message || 'You are not authorized to open this transfer record.');
    } finally {
      setOpeningId(null);
    }
  };

  const filteredRecent = recentTransfers.filter((t) => {
    if (!recentSearch.trim()) return true;
    const q = recentSearch.toLowerCase();
    return (
      (t.nam || '').toLowerCase().includes(q) ||
      (t.pid || '').toLowerCase().includes(q) ||
      (t.fh || '').toLowerCase().includes(q) ||
      (t.th || '').toLowerCase().includes(q) ||
      (t.referringDoctor || t.issuerUsername || '').toLowerCase().includes(q)
    );
  });

  const getStatusVariant = (st) => {
    if (st === 'DISCREPANCY') return 'critical';
    if (st === 'RECEIVED' || st === 'ACKNOWLEDGED') return 'success';
    if (st === 'IN_TRANSIT') return 'info';
    return 'neutral';
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <PageHeader
        title="Old Transfers"
        subtitle="Recent authorized transfers (last 48 hours) and minimal historical transfer logs"
        right={
          <Button
            title="Refresh"
            onPress={section === 'recent' ? fetchRecent : fetchArchive}
            variant="outline"
            size="small"
            icon={<RefreshCw size={13} color={COLORS.textSecondary} />}
          />
        }
      />

      {/* Section Switcher: Rolling 48 Hours vs Older Than 48 Hours */}
      <View style={styles.toolbar}>
        <View style={[styles.tabs, { borderColor }]}>
          <TouchableOpacity
            onPress={() => setSection('recent')}
            style={[styles.tabBtn, section === 'recent' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, section === 'recent' && styles.tabTextActive]}>
              Recent Transfers (Last 48h)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setSection('archive')}
            style={[styles.tabBtn, section === 'archive' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, section === 'archive' && styles.tabTextActive]}>
              Transfer History (Older than 48h)
            </Text>
          </TouchableOpacity>
        </View>

        {section === 'recent' ? (
          <View style={styles.searchWrap}>
            <Search size={14} color={COLORS.textMuted} style={styles.searchIcon} />
            <Input
              placeholder="Search patient, ID, hospital, or doctor..."
              value={recentSearch}
              onChangeText={setRecentSearch}
              maxLength={100}
              style={{ marginBottom: 0, flex: 1 }}
              inputStyle={{ paddingLeft: 32 }}
            />
          </View>
        ) : (
          <View style={styles.archiveControls}>
            <View style={styles.searchWrap}>
              <Search size={14} color={COLORS.textMuted} style={styles.searchIcon} />
              <Input
                placeholder="Search name or hospital..."
                value={archiveSearch}
                onChangeText={setArchiveSearch}
                maxLength={100}
                style={{ marginBottom: 0, flex: 1 }}
                inputStyle={{ paddingLeft: 32 }}
              />
            </View>
            <TouchableOpacity
              onPress={() => setArchiveSort((s) => (s === 'newest' ? 'oldest' : 'newest'))}
              style={[styles.sortBtn, { borderColor }]}
            >
              <ArrowUpDown size={13} color={COLORS.textSecondary} />
              <Text style={styles.sortText}>
                {archiveSort === 'newest' ? 'Newest first' : 'Oldest first'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {/* SECTION A: RECENT TRANSFERS — LAST 48 HOURS */}
      {section === 'recent' && (
        loadingRecent ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.loadingText}>Loading transfers from the last 48 hours...</Text>
          </View>
        ) : filteredRecent.length === 0 ? (
          <EmptyState
            icon={<Clock size={24} color={COLORS.textMuted} />}
            title="No transfers in the last 48 hours"
            subtitle="Transfers created within the rolling 48-hour window appear here. Older records are listed under Transfer History."
          />
        ) : (
          <View style={[styles.tableCard, { borderColor }]}>
            <View style={[styles.tableHeader, { borderBottomColor: borderColor }]}>
              <Text style={[styles.th, { flex: 1.5 }]}>Patient</Text>
              <Text style={[styles.th, { flex: 1.9 }]}>From → To</Text>
              <Text style={[styles.th, { flex: 1.2 }]}>Date & Time</Text>
              <Text style={[styles.th, { flex: 1 }]}>Status</Text>
              <Text style={[styles.th, { flex: 1.1 }]}>Doctor</Text>
              <Text style={[styles.th, { width: 205, textAlign: 'right' }]}>Actions</Text>
            </View>

            {filteredRecent.map((item, idx) => (
              <View
                key={item._id}
                style={[
                  styles.row,
                  { borderBottomColor: borderColor },
                  idx === filteredRecent.length - 1 && { borderBottomWidth: 0 },
                ]}
              >
                <View style={{ flex: 1.5, minWidth: 140, paddingRight: 8 }}>
                  <Text style={styles.patientName}>{item.nam}</Text>
                  <Text style={styles.meta}>{item.pid}</Text>
                </View>

                <View style={{ flex: 1.9, minWidth: 160, paddingRight: 8 }}>
                  <Text style={styles.cellText} numberOfLines={2}>
                    {item.fh} → {item.th}
                  </Text>
                </View>

                <View style={{ flex: 1.2, minWidth: 120, paddingRight: 8 }}>
                  <Text style={styles.cellText}>
                    {formatDateTime(item.submittedAt || item.transferDateTime)}
                  </Text>
                </View>

                <View style={{ flex: 1, minWidth: 100, paddingRight: 8 }}>
                  <Badge
                    label={(item.status || 'IN_TRANSIT').replace(/_/g, ' ')}
                    variant={getStatusVariant(item.status)}
                    dot={item.status === 'DISCREPANCY'}
                  />
                </View>

                <View style={{ flex: 1.1, minWidth: 90, paddingRight: 12, overflow: 'hidden' }}>
                  <Text style={styles.cellText} numberOfLines={1} ellipsizeMode="tail">
                    {item.referringDoctor || item.issuerUsername || '—'}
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
                  {onViewTimeline && (
                    <Button
                      title="Timeline"
                      onPress={() => onViewTimeline(item.pid)}
                      variant="outline"
                      size="small"
                      icon={<Clock size={12} color={COLORS.textSecondary} />}
                    />
                  )}
                  <Button
                    title={openingId === item._id ? '...' : 'Open'}
                    onPress={() => handleOpenRecent(item)}
                    disabled={openingId === item._id}
                    variant="outlinePrimary"
                    size="small"
                    icon={<ArrowRight size={12} color={COLORS.primary} />}
                  />
                </View>
              </View>
            ))}
          </View>
        )
      )}

      {/* SECTION B: TRANSFER HISTORY — OLDER THAN 48 HOURS (MINIMAL 4-FIELD SUMMARY ONLY) */}
      {section === 'archive' && (
        <View>
          <View style={styles.privacyBanner}>
            <Shield size={14} color={COLORS.textSecondary} />
            <Text style={styles.privacyText}>
              Data-minimized archive: records older than 48 hours display only patient name, transfer route, date, and time. Full clinical records remain securely retained server-side.
            </Text>
          </View>

          {loadingArchive ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.loadingText}>Loading historical summaries...</Text>
            </View>
          ) : archiveSummaries.length === 0 ? (
            <EmptyState
              icon={<History size={24} color={COLORS.textMuted} />}
              title="No historical transfers found"
              subtitle="Transfers older than 48 hours will appear here as minimal summaries."
            />
          ) : (
            <View style={[styles.tableCard, { borderColor }]}>
              <View style={[styles.tableHeader, { borderBottomColor: borderColor }]}>
                <Text style={[styles.th, { flex: 1.5 }]}>Patient Name</Text>
                <Text style={[styles.th, { flex: 2.3 }]}>Transferred From → To</Text>
                <Text style={[styles.th, { flex: 1 }]}>Date</Text>
                <Text style={[styles.th, { flex: 0.8, textAlign: 'right' }]}>Time</Text>
              </View>

              {archiveSummaries.map((row, idx) => (
                <View
                  key={`${row.patientName}-${row.transferredAt}-${idx}`}
                  style={[
                    styles.row,
                    { borderBottomColor: borderColor },
                    idx === archiveSummaries.length - 1 && { borderBottomWidth: 0 },
                  ]}
                >
                  <View style={{ flex: 1.5, minWidth: 140, paddingRight: 8 }}>
                    <Text style={styles.patientName}>{row.patientName}</Text>
                  </View>
                  <View style={{ flex: 2.3, minWidth: 200, paddingRight: 8 }}>
                    <Text style={styles.cellText}>
                      {row.fromHospital} → {row.toHospital}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 100, paddingRight: 8 }}>
                    <Text style={styles.cellText}>{formatDate(row.transferredAt)}</Text>
                  </View>
                  <View style={{ flex: 0.8, minWidth: 70, alignItems: 'flex-end' }}>
                    <Text style={styles.cellText}>{formatTime(row.transferredAt)}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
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
    justifyContent: 'space-between',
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
    paddingHorizontal: 13,
    paddingVertical: 7,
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
    minWidth: 230,
    position: 'relative',
    justifyContent: 'center',
  },
  searchIcon: {
    position: 'absolute',
    left: 10,
    zIndex: 2,
  },
  archiveControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 280,
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  sortText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  privacyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 12,
  },
  privacyText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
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
  cellText: {
    fontSize: 12.5,
    color: COLORS.textPrimary,
  },
  meta: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  actionsCell: {
    width: 205,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 6,
  },
});
