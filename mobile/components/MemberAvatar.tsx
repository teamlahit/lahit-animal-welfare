import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useValley, useScreenStyles, type, type Palette } from './theme';

export default function MemberAvatar({ name, uri, size = 36 }: { name: string; uri?: string | null; size?: number }) {
  const styles = useScreenStyles(makeStyles);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0] || '').join('').toUpperCase() || 'L';

  return (
    <View accessible={false} style={[styles.avatar, { width: size, height: size, borderRadius: size * 0.32 }]}>
      {uri && failedUri !== uri ? (
        <Image source={{ uri }} style={styles.image} onError={() => setFailedUri(uri)} />
      ) : <Text style={[styles.initials, { fontSize: Math.max(11, size * 0.31) }]}>{initials}</Text>}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.surfaceSoft },
  initials: { color: colors.forest, fontWeight: '900' },
  image: { width: '100%', height: '100%' },
});
