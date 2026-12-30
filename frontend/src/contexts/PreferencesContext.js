import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { storage } from '../utils/storage';

const PREFS_KEY = 'mediform_ui_preferences_v1';
const SIDEBAR_KEY = 'mediform_sidebar_collapsed';

const DEFAULT_PREFS = {
  language: 'en', // 'en' | 'hi' | 'es'
  dateFormat: 'DD/MM/YYYY', // 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD'
  timeFormat: '24h', // '12h' | '24h'
  theme: 'clinical', // 'clinical' | 'neutral'
  density: 'comfortable', // 'comfortable' | 'compact'
  textSize: 'standard', // 'standard' | 'large'
  highContrast: false,
  confirmBeforeDiscard: true,
};

const PreferencesContext = createContext(null);

export function PreferencesProvider({ children }) {
  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = storage.getItem(PREFS_KEY);
      if (saved) return { ...DEFAULT_PREFS, ...JSON.parse(saved) };
    } catch {}
    return DEFAULT_PREFS;
  });

  const [sidebarCollapsed, setSidebarCollapsedState] = useState(() => {
    return storage.getItem(SIDEBAR_KEY) === 'true';
  });

  useEffect(() => {
    try {
      storage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {}
  }, [prefs]);

  const setSidebarCollapsed = useCallback((val) => {
    setSidebarCollapsedState((prev) => {
      const next = typeof val === 'function' ? val(prev) : Boolean(val);
      storage.setItem(SIDEBAR_KEY, next ? 'true' : 'false');
      return next;
    });
  }, []);

  const updatePref = useCallback((key, value) => {
    setPrefs((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetPreferences = useCallback(() => {
    setPrefs(DEFAULT_PREFS);
    storage.setItem(PREFS_KEY, JSON.stringify(DEFAULT_PREFS));
    setSidebarCollapsed(false);
  }, [setSidebarCollapsed]);

  const formatDate = useCallback(
    (isoOrDate) => {
      if (!isoOrDate) return '—';
      const d = new Date(isoOrDate);
      if (isNaN(d.getTime())) return '—';
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      if (prefs.dateFormat === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
      if (prefs.dateFormat === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
      return `${dd}/${mm}/${yyyy}`;
    },
    [prefs.dateFormat]
  );

  const formatTime = useCallback(
    (isoOrDate) => {
      if (!isoOrDate) return '—';
      const d = new Date(isoOrDate);
      if (isNaN(d.getTime())) return '—';
      if (prefs.timeFormat === '12h') {
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
      }
      const hh = String(d.getHours()).padStart(2, '0');
      const min = String(d.getMinutes()).padStart(2, '0');
      return `${hh}:${min}`;
    },
    [prefs.timeFormat]
  );

  const formatDateTime = useCallback(
    (isoOrDate) => {
      if (!isoOrDate) return '—';
      return `${formatDate(isoOrDate)} · ${formatTime(isoOrDate)}`;
    },
    [formatDate, formatTime]
  );

  const canvasBg = prefs.theme === 'neutral' ? '#F1F5F9' : '#F6F8FA';
  const borderColor = prefs.highContrast ? '#94A3B8' : '#E2E8F0';
  const fontScale = prefs.textSize === 'large' ? 1.08 : 1;

  return (
    <PreferencesContext.Provider
      value={{
        prefs,
        updatePref,
        resetPreferences,
        sidebarCollapsed,
        setSidebarCollapsed,
        toggleSidebar: () => setSidebarCollapsed((c) => !c),
        formatDate,
        formatTime,
        formatDateTime,
        canvasBg,
        borderColor,
        fontScale,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    return {
      prefs: DEFAULT_PREFS,
      updatePref: () => {},
      resetPreferences: () => {},
      sidebarCollapsed: false,
      setSidebarCollapsed: () => {},
      toggleSidebar: () => {},
      formatDate: (v) => (v ? new Date(v).toLocaleDateString() : '—'),
      formatTime: (v) => (v ? new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'),
      formatDateTime: (v) => (v ? new Date(v).toLocaleString() : '—'),
      canvasBg: '#F6F8FA',
      borderColor: '#E2E8F0',
      fontScale: 1,
    };
  }
  return ctx;
}
