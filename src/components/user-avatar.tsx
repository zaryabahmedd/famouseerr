// The signed-in user's profile picture, shared by every screen that shows it.
// Renders the photo uploaded on Edit profile; when none is set it falls back to
// the user's initials rather than a stock image, so nothing dummy is displayed.
import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { useProfile } from '@/hooks/use-profile';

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
  /** Optional pre-loaded profile, to avoid a second fetch on screens that
   *  already call useProfile themselves. */
  avatarUrl?: string | null;
  fullName?: string | null;
};

export function UserAvatar({ size = 40, avatarUrl, fullName }: Props) {
  // Only subscribe to the profile when the caller has not supplied one.
  const shouldFetch = avatarUrl === undefined && fullName === undefined;
  const { profile } = useProfile();

  const uri = shouldFetch ? profile?.avatar_url : avatarUrl;
  const name = shouldFetch ? profile?.full_name : fullName;
  const initials = initialsOf(name);

  const box = { width: size, height: size, borderRadius: size / 2 };

  if (uri) {
    return <Image source={{ uri }} style={box} contentFit="cover" accessibilityLabel="Your profile photo" />;
  }

  return (
    <View style={[box, styles.fallback]} accessibilityLabel="Your profile photo">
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
