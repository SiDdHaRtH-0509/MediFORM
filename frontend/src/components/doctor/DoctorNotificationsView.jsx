import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Platform } from 'react-native';
import { Card, Button, Badge, PageHeader, EmptyState } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';
import { api } from '../../services/api';
import { Bell, CheckCheck, RefreshCw, ArrowUpRight } from 'lucide-react-native';

export function DoctorNotificationsView({ onOpenHandoffUuid, onUnreadChanged }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState('all'); // 'all' | 'unread'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadNotifications = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = filter === 'unread' ? 'isRead=false' : '';
      const res = await api.getNotifications(params);
      setNotifications(res.notifications || []);
      const count = res.totalUnread ?? (res.notifications || []).filter((n) => !n.isRead).length;
      setUnreadCount(count);
      if (onUnreadChanged) onUnreadChanged(count);
    } catch (err) {
      setError(err.message || 'Failed to load alerts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [filter]);

  const handleMarkRead = async (id) => {
    try {
      await api.markNotificationAsRead(id);
      loadNotifications();
    } catch {}
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsAsRead();
      loadNotifications();
    } catch {}
  };

  const extractHandoffUuid = (text) => {
    if (!text) return null;
    const match = text.match(/\/handoff\/([0-9a-fA-F-]{8,})/);
    return match ? match[1] : null;
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <PageHeader
        title="Alerts"
        subtitle="Real-time transfer dispatches, critical clinical alerts, and escalation notices"
        right={
          <Badge
            label={unreadCount > 0 ? `${unreadCount} unread` : 'All read'}
            variant={unreadCount > 0 ? 'critical' : 'success'}
            dot
          />
        }
      />

      <View style={styles.toolbar}>
        <View style={styles.filterGroup}>
          <TouchableOpacity
            onPress={() => setFilter('all')}
            style={[styles.filterBtn, filter === 'all' && styles.filterBtnActive]}
          >
            <Text style={[styles.filterText, filter === 'all' && styles.filterTextActive]}>All</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setFilter('unread')}
            style={[styles.filterBtn, filter === 'unread' && styles.filterBtnActive]}
          >
            <Text style={[styles.filterText, filter === 'unread' && styles.filterTextActive]}>Unread</Text>
          </TouchableOpacity>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button
            title="Refresh"
            onPress={loadNotifications}
            variant="outline"
            size="small"
            icon={<RefreshCw size={12} color={COLORS.textSecondary} />}
          />
          {unreadCount > 0 && (
            <Button
              title="Mark all read"
              onPress={handleMarkAllRead}
              variant="outlinePrimary"
              size="small"
              icon={<CheckCheck size={12} color={COLORS.primary} />}
            />
          )}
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
          <Text style={styles.loadingText}>Syncing alerts...</Text>
        </View>
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={<Bell size={24} color={COLORS.textMuted} />}
          title="All caught up"
          subtitle="Incoming hospital QR dispatches and critical monitoring alerts will appear here immediately."
        />
      ) : (
        <View style={styles.feedCard}>
          {notifications.map((n, idx) => {
            const handoffUuid = extractHandoffUuid(n.message);
            const isCritical =
              n.isEssential ||
              n.category === 'EMERGENCY_TRANSFER' ||
              n.category === 'MONITORING_ALERT';
            return (
              <View
                key={n._id || n.notificationId || idx}
                style={[
                  styles.row,
                  !n.isRead && styles.rowUnread,
                  isCritical && !n.isRead && styles.rowCritical,
                  idx === notifications.length - 1 && { borderBottomWidth: 0 },
                ]}
              >
                <View style={styles.rowTop}>
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <Text style={styles.notifTitle}>{n.title}</Text>
                    <Text style={styles.notifTime}>
                      {n.createdAt ? new Date(n.createdAt).toLocaleString() : 'Just now'}
                    </Text>
                  </View>
                  {!n.isRead && (
                    <Badge label={isCritical ? 'Critical' : 'Unread'} variant={isCritical ? 'critical' : 'info'} dot />
                  )}
                </View>

                <Text style={styles.notifMessage}>{n.message}</Text>

                {(handoffUuid || !n.isRead) && (
                  <View style={styles.rowActions}>
                    {handoffUuid && onOpenHandoffUuid && (
                      <Button
                        title="Open handoff"
                        onPress={() => onOpenHandoffUuid(handoffUuid)}
                        variant="outlinePrimary"
                        size="small"
                        icon={<ArrowUpRight size={12} color={COLORS.primary} />}
                      />
                    )}
                    {!n.isRead && (
                      <Button
                        title="Mark read"
                        onPress={() => handleMarkRead(n._id || n.notificationId)}
                        variant="outline"
                        size="small"
                      />
                    )}
                  </View>
                )}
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
    maxWidth: 920,
    alignSelf: 'center',
    width: '100%',
    paddingBottom: 40,
  },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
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
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADIUS.sm - 1,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  filterBtnActive: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  filterTextActive: {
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
    fontSize: 12,
    color: COLORS.critical,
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
  feedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  row: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  rowUnread: {
    backgroundColor: COLORS.surfaceSubtle,
  },
  rowCritical: {
    borderLeftWidth: 3,
    borderLeftColor: COLORS.critical,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  notifTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  notifTime: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  notifMessage: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 19,
  },
  rowActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
});
