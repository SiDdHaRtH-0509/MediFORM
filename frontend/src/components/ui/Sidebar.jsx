import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, ScrollView, Modal, Platform } from 'react-native';
import { COLORS, RADIUS } from '../../constants/theme';
import {
  Home,
  Users,
  Activity,
  CalendarClock,
  Bell,
  AlertTriangle,
  X,
} from 'lucide-react-native';

function SidebarItem({ icon: Icon, label, active, expanded, badgeCount = 0, badgeTone = 'critical', onPress }) {
  const [hovered, setHovered] = useState(false);

  const webProps =
    Platform.OS === 'web'
      ? {
          onMouseEnter: () => setHovered(true),
          onMouseLeave: () => setHovered(false),
        }
      : {};

  return (
    <TouchableOpacity
      {...webProps}
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.item,
        !expanded && styles.itemCollapsed,
        active && styles.itemActive,
        hovered && !active && styles.itemHovered,
      ]}
    >
      <View style={styles.iconWrap}>
        <Icon
          size={18}
          color={active ? COLORS.primary : hovered ? COLORS.textPrimary : COLORS.textSecondary}
          strokeWidth={active ? 2.2 : 1.8}
        />
        {!expanded && badgeCount > 0 && (
          <View
            style={[
              styles.collapsedDot,
              { backgroundColor: badgeTone === 'warning' ? COLORS.warning : COLORS.critical },
            ]}
          />
        )}
      </View>

      {expanded && (
        <Text
          style={[styles.itemLabel, active && styles.itemLabelActive]}
          numberOfLines={1}
        >
          {label}
        </Text>
      )}

      {expanded && badgeCount > 0 && (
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
  );
}

function SidebarList({
  activeTab,
  onNavigate,
  expanded,
  unreadNotifs = 0,
  activeAlertsCount = 0,
  hasActiveHandoff = false,
  isDrawer = false,
  onCloseDrawer,
  borderColor = COLORS.border,
}) {
  const navItems = [
    { key: 'home', label: 'Home', icon: Home },
    { key: 'patients', label: 'Patients', icon: Users },
    { key: 'screenings', label: 'Screenings', icon: Activity },
    { key: 'followups', label: 'Follow-ups', icon: CalendarClock },
    { key: 'notifications', label: 'Alerts', icon: Bell, badgeCount: unreadNotifs, badgeTone: 'critical' },
    { key: 'monitoring', label: 'Risk Monitor', icon: AlertTriangle, badgeCount: activeAlertsCount, badgeTone: 'warning' },
  ];

  const handleSelect = (key) => {
    onNavigate(key);
    if (isDrawer && onCloseDrawer) onCloseDrawer();
  };

  return (
    <>
      {/* Logo header — clicking returns to Homepage */}
      <View
        style={[
          styles.brandRow,
          !expanded && !isDrawer && styles.brandRowCollapsed,
          { borderBottomColor: borderColor },
        ]}
      >
        <TouchableOpacity
          onPress={() => handleSelect('home')}
          accessibilityLabel="MediFORM Home"
          style={[styles.brandBtn, !expanded && !isDrawer && { justifyContent: 'center' }]}
        >
          <Image
            source={require('../../../assets/logo.png')}
            style={{ width: 28, height: 28, resizeMode: 'contain' }}
          />
          {(expanded || isDrawer) && (
            <View style={{ marginLeft: 10 }}>
              <Text style={styles.brandName} numberOfLines={1}>MediFORM</Text>
              <Text style={styles.brandSub} numberOfLines={1}>Clinical Handoff</Text>
            </View>
          )}
        </TouchableOpacity>
        {isDrawer && (
          <TouchableOpacity onPress={onCloseDrawer} style={styles.drawerCloseBtn} accessibilityLabel="Close navigation">
            <X size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Home + Clinical Tools */}
      <ScrollView style={styles.scrollArea} showsVerticalScrollIndicator={false}>
        <View style={styles.group}>
          <SidebarItem
            icon={navItems[0].icon}
            label={navItems[0].label}
            active={activeTab === navItems[0].key}
            expanded={expanded || isDrawer}
            onPress={() => handleSelect(navItems[0].key)}
          />

          <View style={[styles.groupDivider, { backgroundColor: borderColor }]} />

          {(expanded || isDrawer) && <Text style={styles.groupLabel}>Clinical Tools</Text>}
          {navItems.slice(1).map((item) => (
            <SidebarItem
              key={item.key}
              icon={item.icon}
              label={item.label}
              active={activeTab === item.key}
              expanded={expanded || isDrawer}
              badgeCount={item.badgeCount}
              badgeTone={item.badgeTone}
              onPress={() => handleSelect(item.key)}
            />
          ))}

          {hasActiveHandoff && (
            <View style={{ marginTop: 8 }}>
              <SidebarItem
                icon={Activity}
                label="Active Handoff"
                active={activeTab === 'receiver'}
                expanded={expanded || isDrawer}
                badgeCount={1}
                badgeTone="critical"
                onPress={() => handleSelect('receiver')}
              />
            </View>
          )}
        </View>
      </ScrollView>
    </>
  );
}

export function Sidebar({
  isMobile,
  mobileOpen,
  onCloseMobile,
  borderColor = COLORS.border,
  ...props
}) {
  const [isHovered, setIsHovered] = useState(false);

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
          <View style={[styles.drawerPanel, { borderRightColor: borderColor }]}>
            <SidebarList
              {...props}
              expanded
              isDrawer
              onCloseDrawer={onCloseMobile}
              borderColor={borderColor}
            />
          </View>
          <TouchableOpacity
            style={styles.drawerScrim}
            activeOpacity={1}
            onPress={onCloseMobile}
          />
        </View>
      </Modal>
    );
  }

  // Desktop: Auto-collapsing hover-expand rail.
  // Outer slot stays a calm fixed 64px so main clinical content never shifts or flickers on hover.
  const webHoverProps =
    Platform.OS === 'web'
      ? {
          onMouseEnter: () => setIsHovered(true),
          onMouseLeave: () => setIsHovered(false),
        }
      : {};

  return (
    <View style={styles.slot} {...webHoverProps}>
      <View
        style={[
          styles.floatingRail,
          {
            width: isHovered ? 220 : 64,
            borderRightColor: borderColor,
          },
          isHovered && styles.floatingRailExpanded,
          Platform.OS === 'web' && {
            transitionProperty: 'width, box-shadow',
            transitionDuration: '170ms',
            transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          },
        ]}
      >
        <SidebarList
          {...props}
          expanded={isHovered}
          isDrawer={false}
          borderColor={borderColor}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    width: 64,
    zIndex: 50,
    position: 'relative',
  },
  floatingRail: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#FFFFFF',
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    overflow: 'hidden',
  },
  floatingRailExpanded: {
    boxShadow: '6px 0 24px rgba(15, 23, 42, 0.12)',
  },
  drawerPanel: {
    width: 244,
    backgroundColor: '#FFFFFF',
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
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
    paddingVertical: 14,
  },
  group: {
    paddingHorizontal: 8,
    gap: 4,
  },
  groupDivider: {
    height: 1,
    marginVertical: 8,
    marginHorizontal: 8,
  },
  groupLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: 10,
    marginBottom: 4,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  itemCollapsed: {
    justifyContent: 'center',
    paddingHorizontal: 0,
    width: 44,
    height: 40,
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
    marginLeft: 12,
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textSecondary,
    whiteSpace: 'nowrap',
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
  drawerBackdrop: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
  },
  drawerScrim: {
    flex: 1,
  },
});
