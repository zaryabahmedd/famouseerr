// The assigned rider's profile picture. Mirrors UserAvatar: shows the photo
// from the riders table when set, otherwise the rider's initials — never a
// stock image.
import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

const COLORS = {
  surfaceContainerHigh: '#eae7eb',
  onSurfaceVariant: '#4b4734',
};

function initialsOf(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

type Props = {
  size?: number;
  avatarUrl?: string | null;
  fullName?: string | null;
};

export function RiderAvatar({ size = 48, avatarUrl, fullName }: Props) {
  const initials = initialsOf(fullName);
  const box = { width: size, height: size, borderRadius: size / 2 };

  if (avatarUrl) {
    return (
      <Image
        source={{ uri: avatarUrl }}
        style={box}
        contentFit="cover"
        accessibilityLabel="Rider photo"
      />
    );
  }

  return (
    <View style={[box, styles.fallback]} accessibilityLabel="Rider photo">
      {initials ? (
        <Text style={[styles.initials, { fontSize: size * 0.4 }]}>{initials}</Text>
      ) : (
        <MaterialIcons name="person" size={size * 0.6} color={COLORS.onSurfaceVariant} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceContainerHigh,
  },
  initials: {
    fontWeight: '700',
    color: COLORS.onSurfaceVariant,
  },
});
