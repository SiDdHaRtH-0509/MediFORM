import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, ScrollView, Modal, Platform } from 'react-native';
import { COLORS, RADIUS } from '../../constants/theme';
import {
  Home,
  FilePlus2,
  History,
  UserCheck,
  Settings,
  Users,
  Activity,
  CalendarClock,
  Bell,
  AlertTriangle,
  ShieldCheck,
  Crown,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  X,
} from 'lucide-react-native';

function SidebarItem({ icon: Icon, label, active, collapsed, badgeCount = 0, badgeTone = 'critical', onPress }) {
  const [hovered, setHovered] = useState(false);

  const webProps =
    Platform.OS === 'web'
      ? {
          onMouseEnter: () => setHovered(true),
          onMouseLeave: () => setHovered(false),
          title: collapsed ? label : undefined,
        }
      : {};

  return (
    <View style={styles.itemOuter}>
      <TouchableOpacity
        {...webProps}
        accessibilityLabel={label}
        accessibilityRole="button"
        onPress={onPress}
        style={[
          styles.item,
          collapsed && styles.itemCollapsed,
          active && styles.itemActive,
          hovered && !active && styles.itemHovered,
        ]}
      >
        <View style={styles.iconWrap}>
          <Icon
            size={17}
            color={active ? COLORS.primary : hovered ? COLORS.textPrimary : COLORS.textSecondary}
            strokeWidth={active ? 2.2 : 1.8}
          />
          {collapsed && badgeCount > 0 && (
            <View
              style={[
                styles.collapsedDot,
                { backgroundColor: badgeTone === 'warning' ? COLORS.warning : COLORS.critical },
              ]}
            />
          )}
        </View>

        {!collapsed && (
          <Text
            style={[
              styles.itemLabel,
              active && styles.itemLabelActive,
            ]}
            numberOfLines={1}
          >
            {label}
          </Text>
        )}

        {!collapsed && badgeCount > 0 && (
          <View
            style={[
              styles.countBadge,
              { backgroundColor: badgeTone === 'warning' ? COLORS.warning : COLORS.critical },
            ]}
          >
            <Text style={styles.countBadgeText}>{badgeCount > 99 ? '99+' : badgeCount}</Text>
          </View>
        )}
      </TouchableOpacity>

      {/* Hover Tooltip when Collapsed (web) */}
      {Platform.OS === 'web' && collapsed && hovered && (
        <View style={styles.tooltip} pointerEvents="none">
          <Text style={styles.tooltipText}>{label}</Text>
        </View>
      )}
    </View>
  );
}

function SidebarContent({
  activeTab,
  onNavigate,
  collapsed,
  onToggleCollapse,
  onLogout,
  unreadNotifs = 0,
  activeAlertsCount = 0,
  hasActiveHandoff = false,
  isDrawer = false,
  onCloseDrawer,
  borderColor = COLORS.border,
}) {
  const primaryGroup = [
    { key: 'home', label: 'Home', icon: Home },
    { key: 'new', label: 'New Transfer', icon: FilePlus2 },
    { key: 'history', label: 'Old Transfers', icon: History },
    { key: 'profile', label: 'Profile', icon: UserCheck },
    { key: 'settings', label: 'Settings', icon: Settings },
  ];

  const clinicalGroup = [
    { key: 'patients', label: 'Patients', icon: Users },
    { key: 'screenings', label: 'Screenings', icon: Activity },
    { key: 'followups', label: 'Follow-ups', icon: CalendarClock },
    { key: 'notifications', label: 'Alerts', icon: Bell, badgeCount: unreadNotifs, badgeTone: 'critical' },
    { key: 'monitoring', label: 'Risk Monitor', icon: AlertTriangle, badgeCount: activeAlertsCount, badgeTone: 'warning' },
  ];

  const adminGroup = [
    { key: 'verifier', label: 'Verifier', icon: ShieldCheck },
    { key: 'plans', label: 'Plans & License', icon: Crown },
  ];

  const handleSelect = (key) => {
    onNavigate(key);
    if (isDrawer && onCloseDrawer) onCloseDrawer();
  };

  return (
    <View
      style={[
        styles.sidebar,
        {
          width: isDrawer ? 256 : collapsed ? 64 : 232,
          borderRightColor: borderColor,
        },
        Platform.OS === 'web' && !isDrawer && { transitionProperty: 'width', transitionDuration: '180ms' },
      ]}
    >
      {/* Brand / Logo Header */}
      <View style={[styles.brandRow, collapsed && !isDrawer && styles.brandRowCollapsed]}>
        <TouchableOpacity
          onPress={() => handleSelect('home')}
          style={[styles.brandBtn, collapsed && !isDrawer && { justifyContent: 'center' }]}
        >
          <Image
            source={require('../../../assets/logo.png')}
            style={{ width: 28, height: 28, resizeMode: 'contain' }}
          />
          {(!collapsed || isDrawer) && (
            <View style={{ marginLeft: 9 }}>
              <Text style={styles.brandName}>MediFORM</Text>
              <Text style={styles.brandSub}>Clinical Handoff</Text>
            </View>
          )}
        </TouchableOpacity>
        {isDrawer && (
          <TouchableOpacity onPress={onCloseDrawer} style={styles.drawerCloseBtn} accessibilityLabel="Close navigation">
            <X size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Navigation Groups */}
      <ScrollView style={styles.scrollArea} showsVerticalScrollIndicator={false}>
        <View style={styles.group}>
          {(!collapsed || isDrawer) && <Text style={styles.groupLabel}>Workspace</Text>}
          {primaryGroup.map((item) => (
            <SidebarItem
              key={item.key}
              icon={item.icon}
              label={item.label}
              active={activeTab === item.key}
              collapsed={collapsed && !isDrawer}
              onPress={() => handleSelect(item.key)}
            />
          ))}
        </View>

        {hasActiveHandoff && (
          <View style={styles.group}>
            <SidebarItem
              icon={Activity}
              label="Active Handoff"
              active={activeTab === 'receiver'}
              collapsed={collapsed && !isDrawer}
              badgeCount={1}
              badgeTone="critical"
              onPress={() => handleSelect('receiver')}
            />
          </View>
        )}

        <View style={[styles.divider, { backgroundColor: borderColor }]} />

        <View style={styles.group}>
          {(!collapsed || isDrawer) && <Text style={styles.groupLabel}>Clinical Tools</Text>}
          {clinicalGroup.map((item) => (
            <SidebarItem
              key={item.key}
              icon={item.icon}
              label={item.label}
              active={activeTab === item.key}
              collapsed={collapsed && !isDrawer}
              badgeCount={item.badgeCount}
              badgeTone={item.badgeTone}
              onPress={() => handleSelect(item.key)}
            />
          ))}
        </View>

        <View style={[styles.divider, { backgroundColor: borderColor }]} />

        <View style={styles.group}>
          {(!collapsed || isDrawer) && <Text style={styles.groupLabel}>Administration</Text>}
          {adminGroup.map((item) => (
            <SidebarItem
              key={item.key}
              icon={item.icon}
              label={item.label}
              active={activeTab === item.key}
              collapsed={collapsed && !isDrawer}
              onPress={() => handleSelect(item.key)}
            />
          ))}
        </View>
      </ScrollView>

      {/* Footer: Collapse / Expand + Sign out */}
      <View style={[styles.footer, { borderTopColor: borderColor }]}>
        {!isDrawer && (
          <SidebarItem
            icon={collapsed ? PanelLeftOpen : PanelLeftClose}
            label={collapsed ? 'Expand sidebar' : 'Collapse'}
            active={false}
            collapsed={collapsed}
            onPress={onToggleCollapse}
          />
        )}
        <SidebarItem
          icon={LogOut}
          label="Sign out"
          active={false}
          collapsed={collapsed && !isDrawer}
          onPress={onLogout}
        />
      </View>
    </View>
  );
}

export function Sidebar({
  isMobile,
  mobileOpen,
  onCloseMobile,
  ...props
}) {
  if (isMobile) {
    if (!mobileOpen) return null;
    return (
      <Modal
        visible={mobileOpen}
        transparent
        animationType="fade"
        onRequestClose={onCloseMobile}
      >
        <View style={styles.drawerBackdrop}>
          <SidebarContent
            {...props}
            collapsed={false}
            isDrawer
            onCloseDrawer={onCloseMobile}
          />
          <TouchableOpacity
            style={styles.drawerScrim}
            activeOpacity={1}
            onPress={onCloseMobile}
          />
        </View>
      </Modal>
    );
  }

  return <SidebarContent {...props} isDrawer={false} />;
}

const styles = StyleSheet.create({
  sidebar: {
    backgroundColor: '#FFFFFF',
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    flexDirection: 'column',
    zIndex: 40,
  },
  brandRow: {
    height: 54,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  brandRowCollapsed: {
    paddingHorizontal: 0,
    justifyContent: 'center',
  },
  brandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  brandName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
    lineHeight: 18,
  },
  brandSub: {
    fontSize: 10.5,
    color: COLORS.textMuted,
    lineHeight: 13,
  },
  drawerCloseBtn: {
    padding: 6,
    borderRadius: RADIUS.sm,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  scrollArea: {
    flex: 1,
    paddingVertical: 10,
  },
  group: {
    paddingHorizontal: 8,
    gap: 2,
  },
  groupLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: 10,
    marginBottom: 4,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 10,
    marginHorizontal: 12,
  },
  itemOuter: {
    position: 'relative',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  itemCollapsed: {
    justifyContent: 'center',
    paddingHorizontal: 0,
    width: 44,
    height: 38,
    alignSelf: 'center',
  },
  itemActive: {
    backgroundColor: COLORS.primarySoft,
  },
  itemHovered: {
    backgroundColor: COLORS.surfaceSubtle,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemLabel: {
    flex: 1,
    marginLeft: 10,
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  itemLabelActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },
  collapsedDot: {
    position: 'absolute',
    top: -3,
    right: -4,
    width: 7,
    height: 7,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  countBadge: {
    minWidth: 18,
    height: 17,
    paddingHorizontal: 5,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  countBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  tooltip: {
    position: 'absolute',
    left: 56,
    top: '50%',
    transform: [{ translateY: -14 }],
    backgroundColor: '#0F172A',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    zIndex: 9999,
    whiteSpace: 'nowrap',
    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.2)',
  },
  tooltipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 8,
    paddingHorizontal: 8,
    gap: 2,
  },
  drawerBackdrop: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
  },
  drawerScrim: {
    flex: 1,
  },
});
