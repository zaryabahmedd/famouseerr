import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MapPreview } from '@/components/map-preview';
import { useDraftOrder } from '@/hooks/use-draft-order';
import { usePlaceSearch } from '@/hooks/use-place-search';
import { autocompletePlaces, geocodeAddress, getPlaceDetails, newPlacesSession } from '@/lib/geo';

const COLORS = {
  surface: '#ffffff',
  surfaceLowest: '#ffffff',
  surfaceContainerLow: '#f6f2f7',
  surfaceContainerHigh: '#eae7eb',
  onSurface: '#1b1b1e',
  onSurfaceVariant: '#4b4734',
  secondary: '#5e5e5e',
  outline: '#7d7761',
  outlineVariant: '#cec6ad',
  primary: '#6d5e00',
  primaryContainer: '#fde047',
  onPrimaryContainer: '#726300',
  onPrimaryFixed: '#211b00',
  dropoff: '#ba1a1a',
  error: '#93000a',
};

type RecentPlace = {
  key: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  address: string;
};

const RECENT: RecentPlace[] = [
  { key: 'mom', icon: 'favorite', label: "Mom's House", address: 'Block C, Johar Town, Lahore' },
  { key: 'office', icon: 'business', label: 'Client Office', address: 'Lahore Cantt, Lahore' },
];

export function DropoffAddress() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { dropoff, setDropoff, updateDropoff } = useDraftOrder();
  // A single autocomplete field for the complete drop-off address: it drives the
  // map, the geocoding, and the fine-tune pin.
  const addressSearch = usePlaceSearch(dropoff?.address ?? '');
  const [detail] = useState(dropoff?.detail ?? '');
  const [name, setName] = useState(dropoff?.contactName ?? '');
  const [phone, setPhone] = useState(dropoff?.contactPhone ?? '');
  const [notes, setNotes] = useState(dropoff?.notes ?? '');
  // Set once Continue is pressed so errors only appear after a submit attempt.
  const [showErrors, setShowErrors] = useState(false);

  // What the map is currently centered on, and how tightly it is zoomed.
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number } | null>(
    dropoff ? { lat: dropoff.lat, lng: dropoff.lng } : null,
  );
  const [mapSpan, setMapSpan] = useState(dropoff ? 0.01 : 0.08);
  // True once a precise address has been geocoded; gates the pin / "Move on map"
  // option so it only appears after the map has navigated to the address.
  const [addressResolved, setAddressResolved] = useState(!!dropoff);

  // Address, recipient name and phone are all required; delivery instructions
  // stay optional. A location counts as set once an address is typed or the map
  // pin has been placed.
  const hasAddress = addressSearch.query.trim().length > 0 || !!mapCenter;
  const hasName = name.trim().length > 0;
  const hasPhone = phone.trim().length > 0;
  const canContinue = hasAddress && hasName && hasPhone;

  const openMapPicker = () => {
    router.push({
      pathname: '/map-picker',
      params: {
        mode: 'dropoff',
        ...(dropoff ? { lat: String(dropoff.lat), lng: String(dropoff.lng) } : {}),
        address: addressSearch.query || dropoff?.address || '',
      },
    });
  };

  // Address selected -> set it as the drop-off location and zoom the map to it.
  // The user can still fine-tune the exact spot with the map pin.
  const handleAddressSelect = async (placeId: string, description: string) => {
    const place = await addressSearch.select({
      place_id: placeId,
      description,
      main_text: description,
      secondary_text: '',
    });
    if (place) {
      setDropoff(place);
      setMapCenter({ lat: place.lat, lng: place.lng });
      setMapSpan(0.01);
      setAddressResolved(true);
    }
  };

  // Address selected -> geocode, move the map to the exact spot, and reveal the
  // fine-tune pin option.
  const handleRecentSelect = (address: string) => {
    addressSearch.setQuery(address);
    // Resolve the recent place to precise coordinates in the background.
    autocompletePlaces(address, newPlacesSession())
      .then((results) => {
        if (results.length > 0) {
          getPlaceDetails(results[0].place_id, newPlacesSession())
            .then((place) => {
              if (place) {
                setDropoff(place);
                setMapCenter({ lat: place.lat, lng: place.lng });
                setMapSpan(0.01);
                setAddressResolved(true);
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  };

  const handlePinMove = (lat: number, lng: number) => {
    setMapCenter({ lat, lng });
    if (dropoff) {
      updateDropoff({ lat, lng });
    } else {
      const address =
        addressSearch.query.trim().length > 0
          ? addressSearch.query
          : `Pinned location (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
      setDropoff({ address, lat, lng });
    }
    setAddressResolved(true);
  };

  // Auto-geocode the typed address so the map and the draft drop-off location
  // stay in sync even if the user types without tapping a suggestion.
  const lastAddressGeocode = useRef('');
  useEffect(() => {
    const q = addressSearch.query.trim();
    if (q.length < 3 || q === lastAddressGeocode.current) return;
    const t = setTimeout(() => {
      lastAddressGeocode.current = q;
      geocodeAddress(q)
        .then((place) => {
          if (place?.lat != null) {
            setDropoff({ address: place.address || q, lat: place.lat, lng: place.lng });
            setMapCenter({ lat: place.lat, lng: place.lng });
            setMapSpan(0.01);
            setAddressResolved(true);
          }
        })
        .catch(() => {});
    }, 700);
    return () => clearTimeout(t);
  }, [addressSearch.query]);

  // Wipes the address field and its suggestion list in one tap. The geocode ref
  // is reset so retyping the same address still re-triggers the effect above.
  const handleClearAddress = () => {
    addressSearch.setQuery('');
    addressSearch.clear();
    lastAddressGeocode.current = '';
  };

  const handleContinue = async () => {
    if (!canContinue) {
      setShowErrors(true);
      return;
    }

    // Fall back to the map center if the user only moved the pin without typing.
    if (!dropoff && mapCenter) {
      setDropoff({
        address: `Pinned location (${mapCenter.lat.toFixed(5)}, ${mapCenter.lng.toFixed(5)})`,
        lat: mapCenter.lat,
        lng: mapCenter.lng,
      });
    }

    updateDropoff({ detail, contactName: name, contactPhone: phone, notes });
    router.push('/size-weight');
  };


  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="dark" />

      {/* Top bar */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          style={styles.iconButton}
          accessibilityRole="button"
          accessibilityLabel="Go back">
          <MaterialIcons name="arrow-back" size={24} color={COLORS.onSurface} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerEyebrow}>STEP 2 OF 2</Text>
          <Text style={styles.headerTitle}>Drop-off address</Text>
        </View>
        <View style={styles.iconButton} />
      </View>

      {/* Progress */}
      <View style={styles.progress}>
        <View style={[styles.progressBar, styles.progressActive]} />
        <View style={[styles.progressBar, styles.progressActive]} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        {/* Map preview */}
        <MapPreview
          lat={mapCenter?.lat}
          lng={mapCenter?.lng}
          tint={COLORS.dropoff}
          kind="dropoff"
          onMovePress={openMapPicker}
          onCoordinateChange={handlePinMove}
          showMoveButton={!!mapCenter}
          spanDelta={mapSpan}
        />

        {/* Recent places */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.savedRow}>
          {RECENT.map((place) => (
            <Pressable
              key={place.key}
              onPress={() => handleRecentSelect(place.address)}
              style={({ pressed }) => [styles.savedChip, pressed && styles.savedChipPressed]}
              accessibilityRole="button">
              <MaterialIcons name={place.icon} size={18} color={COLORS.primary} />
              <Text style={styles.savedChipText}>{place.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Address */}
        <Text style={styles.sectionTitle}>
          Drop-off address <Text style={styles.required}>*</Text>
        </Text>
        <View style={[styles.field, showErrors && !hasAddress && styles.fieldError]}>
          <MaterialIcons name="location-on" size={20} color={COLORS.dropoff} />
          <TextInput
            value={addressSearch.query}
            onChangeText={addressSearch.onChangeText}
            placeholder="Enter your complete address"
            placeholderTextColor={COLORS.outline}
            style={styles.input}
          />
          {addressSearch.loading ? <ActivityIndicator size="small" color={COLORS.primary} /> : null}
          {addressSearch.query.length > 0 ? (
            <Pressable
              onPress={handleClearAddress}
              hitSlop={10}
              style={({ pressed }) => [styles.clearBtn, pressed && styles.clearBtnPressed]}
              accessibilityRole="button"
              accessibilityLabel="Clear address">
              <MaterialIcons name="close" size={18} color={COLORS.onSurfaceVariant} />
            </Pressable>
          ) : null}
        </View>
        {showErrors && !hasAddress ? (
          <Text style={styles.errorText}>Please enter the drop-off address.</Text>
        ) : null}
        {addressSearch.unavailable ? (
          <Text style={styles.hint}>Address search is temporarily unavailable.</Text>
        ) : null}
        {addressSearch.predictions.length > 0 ? (
          <View style={styles.suggestions}>
            {addressSearch.predictions.map((p) => (
              <Pressable
                key={p.place_id}
                onPress={() => handleAddressSelect(p.place_id, p.description)}
                style={({ pressed }) => [styles.suggestion, pressed && styles.suggestionPressed]}
                accessibilityRole="button">
                <MaterialIcons name="location-on" size={18} color={COLORS.outline} />
                <View style={styles.suggestionText}>
                  <Text style={styles.suggestionMain} numberOfLines={1}>
                    {p.main_text || p.description}
                  </Text>
                  {p.secondary_text ? (
                    <Text style={styles.suggestionSecondary} numberOfLines={1}>
                      {p.secondary_text}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Recipient contact */}
        <Text style={styles.sectionTitle}>
          Recipient details <Text style={styles.required}>*</Text>
        </Text>
        <View style={[styles.field, showErrors && !hasName && styles.fieldError]}>
          <MaterialIcons name="person" size={20} color={COLORS.outline} />
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Recipient name"
            placeholderTextColor={COLORS.outline}
            style={styles.input}
          />
        </View>
        {showErrors && !hasName ? (
          <Text style={styles.errorText}>Please enter the recipient name.</Text>
        ) : null}
        <View style={[styles.field, showErrors && !hasPhone && styles.fieldError]}>
          <MaterialIcons name="call" size={20} color={COLORS.outline} />
          <TextInput
            value={phone}
            onChangeText={setPhone}
            placeholder="Phone number"
            placeholderTextColor={COLORS.outline}
            keyboardType="phone-pad"
            style={styles.input}
          />
        </View>
        {showErrors && !hasPhone ? (
          <Text style={styles.errorText}>Please enter the recipient phone number.</Text>
        ) : null}

        {/* Notes */}
        <Text style={styles.sectionTitle}>Delivery instructions (optional)</Text>
        <View style={[styles.field, styles.fieldNote]}>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="e.g. Leave at the reception desk"
            placeholderTextColor={COLORS.outline}
            style={[styles.input, styles.inputNote]}
            multiline
          />
        </View>

        {/* Continue */}
        <Pressable
          disabled={!canContinue}
          onPress={handleContinue}
          style={({ pressed }) => [
            styles.next,
            !canContinue && styles.nextDisabled,
            pressed && canContinue && styles.nextPressed,
          ]}
          accessibilityRole="button">
          <Text style={[styles.nextText, !canContinue && styles.nextTextDisabled]}>
            Confirm addresses
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    ...(Platform.OS === 'web' ? ({ position: 'fixed', inset: 0 } as object) : null),
    backgroundColor: COLORS.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: COLORS.surface,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    alignItems: 'center',
  },
  headerEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.secondary,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.onSurface,
  },
  progress: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  progressBar: {
    flex: 1,
    height: 4,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceContainerHigh,
  },
  progressActive: {
    backgroundColor: COLORS.primary,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  map: {
    height: 180,
    borderRadius: 20,
    backgroundColor: COLORS.surfaceContainerHigh,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapGrid: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.surfaceContainerLow,
    opacity: 0.6,
  },
  mapPin: {
    alignItems: 'center',
    marginBottom: 12,
  },
  pinBadge: {
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#ffffff',
  },
  pinStem: {
    width: 3,
    height: 14,
    borderRadius: 999,
  },
  mapBtn: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
  },
  mapBtnPressed: {
    opacity: 0.8,
  },
  mapBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.onSurface,
  },
  savedRow: {
    gap: 10,
    paddingTop: 16,
  },
  savedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceContainerLow,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
  },
  savedChipPressed: {
    opacity: 0.8,
  },
  savedChipText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.onSurface,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: COLORS.onSurfaceVariant,
    marginTop: 22,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: COLORS.surfaceLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    marginBottom: 12,
  },
  fieldError: {
    borderColor: COLORS.error,
  },
  required: {
    color: COLORS.error,
  },
  errorText: {
    fontSize: 13,
    color: COLORS.error,
    paddingHorizontal: 4,
    marginTop: -6,
    marginBottom: 12,
  },
  fieldNote: {
    alignItems: 'flex-start',
    minHeight: 88,
  },
  hint: {
    fontSize: 13,
    color: COLORS.outline,
    paddingHorizontal: 4,
    marginBottom: 12,
  },
  suggestions: {
    borderRadius: 14,
    backgroundColor: COLORS.surfaceLowest,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    marginBottom: 12,
    overflow: 'hidden',
  },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.outlineVariant,
  },
  suggestionPressed: {
    backgroundColor: COLORS.surfaceContainerLow,
  },
  suggestionText: {
    flex: 1,
  },
  suggestionMain: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.onSurface,
  },
  suggestionSecondary: {
    fontSize: 13,
    color: COLORS.onSurfaceVariant,
    marginTop: 2,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: COLORS.onSurface,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  inputNote: {
    textAlignVertical: 'top',
    paddingTop: 4,
  },
  clearBtn: {
    width: 24,
    height: 24,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceContainerHigh,
  },
  clearBtnPressed: {
    opacity: 0.6,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.outlineVariant,
    backgroundColor: COLORS.surface,
  },
  next: {
    height: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryContainer,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
    marginTop: 24,
  },
  nextDisabled: {
    backgroundColor: COLORS.surfaceContainerHigh,
  },
  nextPressed: {
    transform: [{ scale: 0.98 }],
  },
  nextText: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: '#000000',
  },
  nextTextDisabled: {
    color: COLORS.outline,
  },
});
