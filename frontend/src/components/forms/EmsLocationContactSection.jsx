import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import * as Location from 'expo-location';
import { Input, Button } from '../ui/Controls';
import { COLORS, RADIUS } from '../../constants/theme';
import { MapPin, Navigation } from 'lucide-react-native';

const DISPATCH_STATUSES = [
  { value: 'PREPARING', label: 'Preparing' },
  { value: 'DISPATCHED', label: 'Dispatched' },
  { value: 'EN_ROUTE', label: 'En Route' },
  { value: 'CRITICAL_DIVERT', label: 'Critical Divert' },
];

export function EmsLocationContactSection({ formData, onChange }) {
  const [locating, setLocating] = useState(false);
  const [locMsg, setLocMsg] = useState(null);

  const ems = formData.emsDispatch || {};
  const currentLocation = ems.currentLocation || {};

  const updateEms = (patch) => {
    onChange('emsDispatch', { ...ems, ...patch });
  };

  const updateLocationField = (field, value) => {
    updateEms({
      currentLocation: {
        ...currentLocation,
        [field]: value,
        updatedAt: new Date().toISOString(),
      },
    });
  };

  const handleCaptureGps = async () => {
    setLocating(true);
    setLocMsg(null);
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.geolocation) {
        await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              const { latitude, longitude, accuracy, speed } = pos.coords;
              updateEms({
                currentLocation: {
                  ...currentLocation,
                  lat: Number(latitude.toFixed(6)),
                  lng: Number(longitude.toFixed(6)),
                  accuracyMeters: accuracy ? Math.round(accuracy) : null,
                  speedKmh: speed ? Math.round(speed * 3.6) : (currentLocation.speedKmh || 0),
                  address: currentLocation.address || `GPS Fix (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`,
                  updatedAt: new Date().toISOString(),
                },
              });
              setLocMsg(`GPS locked: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
              resolve();
            },
            (err) => reject(err),
            { enableHighAccuracy: true, timeout: 10000 }
          );
        });
      } else {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          setLocMsg('Location permission denied. Enter address or coordinates manually.');
          setLocating(false);
          return;
        }
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const { latitude, longitude, accuracy, speed } = pos.coords;
        let resolvedAddress = currentLocation.address || '';
        try {
          const rev = await Location.reverseGeocodeAsync({ latitude, longitude });
          if (rev && rev[0]) {
            const r = rev[0];
            resolvedAddress = [r.name, r.street, r.city, r.region].filter(Boolean).join(', ');
          }
        } catch (e) {}
        updateEms({
          currentLocation: {
            ...currentLocation,
            lat: Number(latitude.toFixed(6)),
            lng: Number(longitude.toFixed(6)),
            accuracyMeters: accuracy ? Math.round(accuracy) : null,
            speedKmh: speed ? Math.round(speed * 3.6) : (currentLocation.speedKmh || 0),
            address: resolvedAddress || `GPS (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`,
            updatedAt: new Date().toISOString(),
          },
        });
        setLocMsg(`GPS locked: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
      }
    } catch {
      setLocMsg('Unable to acquire GPS automatically. Enter landmark or address below.');
    } finally {
      setLocating(false);
    }
  };

  return (
    <View style={styles.wrap}>
      {/* Dispatch Status & GPS Row */}
      <View style={styles.topRow}>
        <View style={{ flex: 1, minWidth: 260 }}>
          <Text style={styles.fieldLabel}>Transit status</Text>
          <View style={styles.chipRow}>
            {DISPATCH_STATUSES.map((st) => {
              const selected = (ems.dispatchStatus || 'DISPATCHED') === st.value;
              const isCrit = st.value === 'CRITICAL_DIVERT';
              return (
                <TouchableOpacity
                  key={st.value}
                  onPress={() => updateEms({ dispatchStatus: st.value })}
                  style={[
                    styles.statusChip,
                    selected && {
                      backgroundColor: isCrit ? COLORS.criticalBg : COLORS.primarySoft,
                      borderColor: isCrit ? COLORS.critical : COLORS.primary,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      selected && { color: isCrit ? COLORS.critical : COLORS.primary, fontWeight: '600' },
                    ]}
                  >
                    {st.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.gpsAction}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <MapPin size={13} color={COLORS.textSecondary} />
              <Text style={styles.gpsLabel}>
                {currentLocation.lat != null && currentLocation.lng != null
                  ? `${currentLocation.lat}, ${currentLocation.lng}`
                  : 'No GPS coordinates yet'}
              </Text>
            </View>
            {locMsg ? <Text style={styles.locFeedback}>{locMsg}</Text> : null}
          </View>
          <Button
            title={locating ? 'Locating...' : 'Capture GPS'}
            onPress={handleCaptureGps}
            disabled={locating}
            variant="outline"
            size="small"
            icon={<Navigation size={12} color={COLORS.textPrimary} />}
          />
        </View>
      </View>

      <View style={styles.rowWrap}>
        <View style={{ flex: 2, minWidth: 220 }}>
          <Input
            label="Current location / landmark"
            value={currentLocation.address || ''}
            onChangeText={(txt) => updateLocationField('address', txt)}
            placeholder="e.g. NH-48 Toll Plaza, Sector 42"
            maxLength={200}
          />
        </View>
        <View style={{ flex: 1, minWidth: 110 }}>
          <Input
            label="Latitude"
            keyboardType="numeric"
            value={currentLocation.lat !== undefined && currentLocation.lat !== null ? String(currentLocation.lat) : ''}
            onChangeText={(txt) => updateLocationField('lat', txt ? txt.replace(/[^0-9.-]/g, '') : null)}
            placeholder="28.6139"
          />
        </View>
        <View style={{ flex: 1, minWidth: 110 }}>
          <Input
            label="Longitude"
            keyboardType="numeric"
            value={currentLocation.lng !== undefined && currentLocation.lng !== null ? String(currentLocation.lng) : ''}
            onChangeText={(txt) => updateLocationField('lng', txt ? txt.replace(/[^0-9.-]/g, '') : null)}
            placeholder="77.2090"
          />
        </View>
        <View style={{ width: 100 }}>
          <Input
            label="ETA (min)"
            keyboardType="numeric"
            value={ems.etaMinutes !== undefined && ems.etaMinutes !== null ? String(ems.etaMinutes) : ''}
            onChangeText={(txt) => updateEms({ etaMinutes: txt ? Number(txt.replace(/[^0-9]/g, '')) : null })}
            placeholder="14"
            maxLength={3}
          />
        </View>
      </View>

      <View style={styles.rowWrap}>
        <View style={{ flex: 1, minWidth: 160 }}>
          <Input
            label="Ambulance unit ID"
            value={ems.ambulanceId || ''}
            onChangeText={(txt) => updateEms({ ambulanceId: txt })}
            placeholder="AMB-108-A"
            maxLength={40}
          />
        </View>
        <View style={{ flex: 1, minWidth: 160 }}>
          <Input
            label="Paramedic / crew lead"
            value={ems.ambulanceCrewName || ''}
            onChangeText={(txt) => updateEms({ ambulanceCrewName: txt })}
            placeholder="EMT R. Kumar"
            maxLength={80}
          />
        </View>
        <View style={{ flex: 1, minWidth: 160 }}>
          <Input
            label="Ambulance phone"
            keyboardType="phone-pad"
            value={ems.ambulancePhone || ''}
            onChangeText={(txt) => updateEms({ ambulancePhone: txt })}
            placeholder="+91 98765 43210"
            maxLength={25}
          />
        </View>
      </View>

      <View style={styles.rowWrap}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <Input
            label="Referring hospital desk phone"
            keyboardType="phone-pad"
            value={ems.referringHospitalPhone || ''}
            onChangeText={(txt) => updateEms({ referringHospitalPhone: txt })}
            placeholder="+91 11 2659 0000"
            maxLength={25}
            style={{ marginBottom: 0 }}
          />
        </View>
        <View style={{ flex: 1, minWidth: 200 }}>
          <Input
            label="Receiving hospital ER phone"
            keyboardType="phone-pad"
            value={ems.receivingHospitalPhone || ''}
            onChangeText={(txt) => updateEms({ receivingHospitalPhone: txt })}
            placeholder="+91 11 2659 1111"
            maxLength={25}
            style={{ marginBottom: 0 }}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingTop: 4,
  },
  topRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    alignItems: 'flex-end',
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 5,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  statusChip: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } : {}),
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  gpsAction: {
    flex: 1,
    minWidth: 240,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  gpsLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  locFeedback: {
    fontSize: 11,
    color: COLORS.success,
    marginTop: 2,
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 2,
  },
});
