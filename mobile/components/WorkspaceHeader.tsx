import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import BrandLockup from './BrandLockup';
import { ValleyIcon, ValleyScene, type ArtName } from './ValleyArt';
import { type, useValley } from './theme';

type Props = { title?: string; backLabel?: string; onBack?: () => void; illustration?: ArtName };

export default function WorkspaceHeader({ title, backLabel, onBack, illustration }: Props) {
  const router = useRouter();
  const { night, toggle, colors } = useValley();
  const ink = night ? '#fff9ea' : '#123d34';
  const glass = night ? '#152b52d9' : '#eff9ffdf';
  const art = illustration ?? (title?.includes('Rescue report') ? 'map' : title?.includes('Adopt') ? 'adopt' : title?.includes('Volunteer') ? 'volunteer' : title?.includes('Donate') ? 'donate' : undefined);
  return (
    <View style={[styles.bar, { borderColor: colors.border }]}>
      <ValleyScene compact />
      <View style={styles.inner}>
        {onBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel={backLabel ?? 'Back'} onPress={onBack} style={[styles.button, { backgroundColor: glass }]}>
            <Ionicons name="arrow-back" color={ink} size={22} />
          </Pressable>
        ) : <BrandLockup markOnly />}
        <Text accessibilityRole="header" style={[styles.title, { color: ink }]}>{title ?? 'Lahit Connect'}</Text>
        {art && <ValleyIcon name={art} size={54} />}
        {!onBack && title && <Pressable accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => router.push('/?alerts=open')} style={[styles.button, { backgroundColor: glass }]}>
          <Ionicons name="notifications-outline" color={ink} size={21} />
        </Pressable>}
        <Pressable accessibilityRole="switch" accessibilityLabel="Night mode" accessibilityState={{ checked: night }} onPress={toggle} style={[styles.button, { backgroundColor: glass }]}>
          <Ionicons name={night ? 'sunny-outline' : 'moon-outline'} color={ink} size={21} />
        </Pressable>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  bar: { overflow: 'hidden', backgroundColor: '#b8e1ff', borderBottomWidth: 1 },
  inner: { width: '100%', maxWidth: 1300, minHeight: 82, alignSelf: 'center', flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 11 },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  title: { flex: 1, fontFamily: type.display, fontSize: 25, lineHeight: 29 },
});
