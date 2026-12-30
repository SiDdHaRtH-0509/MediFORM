export const COLORS = {
  // Primary clinical accent (restrained medical blue)
  primary: '#0B5C8E',
  primaryHover: '#084870',
  primarySoft: '#EFF6FA',
  primaryBorder: '#BFDBFE',

  // Secondary neutral-slate (replaces loud teal for ordinary chrome)
  secondary: '#334155',
  secondarySoft: '#F1F5F9',

  // Semantic clinical states — reserved strictly for clinical meaning
  critical: '#C81E1E',
  criticalBg: '#FEF2F2',
  criticalBorder: '#FECACA',

  warning: '#B45309',
  warningBg: '#FFFBEB',
  warningBorder: '#FDE68A',

  success: '#15803D',
  successBg: '#F0FDF4',
  successBorder: '#BBF7D0',

  // Aliases used by legacy modules
  danger: '#C81E1E',

  // Neutral clinical surfaces & typography
  background: '#F6F8FA',
  surface: '#FFFFFF',
  surfaceSubtle: '#F8FAFC',
  surfaceMuted: '#F1F5F9',
  card: '#FFFFFF',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  inputBg: '#FFFFFF',
  placeholder: '#94A3B8',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
};

export const RADIUS = {
  sm: 6,
  md: 8,
  lg: 10,
  xl: 12,
  pill: 999,
};

export const TYPOGRAPHY = {
  pageTitle: { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary, letterSpacing: -0.3 },
  sectionTitle: { fontSize: 15, fontWeight: '600', color: COLORS.textPrimary, letterSpacing: -0.2 },
  cardTitle: { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  label: { fontSize: 12, fontWeight: '600', color: '#334155' },
  body: { fontSize: 13, color: COLORS.textPrimary, lineHeight: 19 },
  meta: { fontSize: 12, color: COLORS.textMuted },
  caption: { fontSize: 11, color: COLORS.textMuted },
};

export const OTHER_DETAIL_CATEGORIES = [
  { label: 'Nursing Notes', value: 'NURSING' },
  { label: 'Dietary', value: 'DIETARY' },
  { label: 'Mobility', value: 'MOBILITY' },
  { label: 'Procedure', value: 'PROCEDURE' },
  { label: 'Device / Equipment', value: 'DEVICE' },
  { label: 'Family Information', value: 'FAMILY' },
  { label: 'Social Information', value: 'SOCIAL' },
  { label: 'Administrative', value: 'ADMINISTRATIVE' },
  { label: 'Follow-up', value: 'FOLLOW_UP' },
  { label: 'Special Instructions', value: 'SPECIAL_INSTRUCTIONS' },
  { label: 'Other', value: 'OTHER' },
];

export const OTHER_DETAIL_PRIORITIES = [
  { label: 'Normal', value: 'NORMAL', color: '#475569' },
  { label: 'Important', value: 'IMPORTANT', color: '#B45309' },
  { label: 'Critical', value: 'CRITICAL', color: '#C81E1E' },
];

export const TRANSFER_PRIORITIES = [
  { label: 'Routine', value: 'Routine', color: '#475569', bg: '#F1F5F9', border: '#CBD5E1' },
  { label: 'Urgent', value: 'Urgent', color: '#B45309', bg: '#FFFBEB', border: '#FCD34D' },
  { label: 'Emergency', value: 'Emergency', color: '#C81E1E', bg: '#FEF2F2', border: '#FCA5A5' },
];
