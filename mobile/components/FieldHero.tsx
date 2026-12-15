import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { publicSiteUrl } from '../lib/api';
import type { Story } from '../lib/stories';
import { ValleyIcon, ValleyScene } from './ValleyArt';
import { type, useValley } from './theme';

export function Cover({ post }: { post?: Story }) {
  const { colors } = useValley();
  const [failed, setFailed] = useState<string>();
  const url = post?.coverImage;
  const uri = url?.startsWith('/') ? publicSiteUrl(url) : url;
  if (!uri?.startsWith('https://') || uri === failed) {
    return <View style={[styles.fallback, { backgroundColor: colors.surfaceSoft }]}><ValleyIcon name="journal" size={54} /></View>;
  }
  return <Image source={{ uri }} accessibilityLabel={post?.title} onError={() => setFailed(uri)}
    resizeMode="contain" style={styles.cover} />;
}

type Props = { team: boolean; loading: boolean; alerts: () => void; profile: () => void };
export default function FieldHero({ team, loading, alerts, profile }: Props) {
  const { night, toggle } = useValley();
  const ink = night ? '#fff9ea' : '#123d34';
  const glass = night ? '#152b52c9' : '#eff9ffd9';
  return (
    <View style={styles.hero}>
      <ValleyScene />
      <View style={styles.header}>
        <Image source={require('../assets/lahit.png')} accessibilityLabel="Lahit Animal Welfare Group" style={styles.logo} />
        <View style={styles.place}>
          <Text style={[styles.title, { color: ink }]}>{team ? 'Lahit' : 'Guest mode'}</Text>
          <Text style={[styles.town, { color: ink }]}>Uttarkashi</Text>
        </View>
        <Pressable accessibilityRole="switch" accessibilityLabel="Night mode" accessibilityState={{ checked: night }} onPress={toggle} style={[styles.circle, { backgroundColor: glass }]}>
          <Ionicons name={night ? 'sunny-outline' : 'moon-outline'} size={21} color={ink} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={team ? 'Notifications' : 'Sign in'} disabled={loading} onPress={team ? alerts : profile}
          style={[styles.control, { backgroundColor: glass }]}>
          {team ? <Ionicons name="notifications-outline" size={22} color={ink} /> :
            <><ValleyIcon name="team" size={26} /><Text style={[styles.login, { color: ink }]}>Sign in</Text></>}
        </Pressable>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  hero: { aspectRatio: 1, backgroundColor: '#b8e1ff' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingTop: 12 },
  logo: { width: 62, height: 62, borderRadius: 31, borderWidth: 2, borderColor: '#fff0d6' },
  place: { flex: 1, minWidth: 0, marginLeft: 2 },
  title: { fontFamily: type.display, fontSize: 18 },
  town: { fontFamily: type.bold, fontSize: 11 },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#fff9' },
  control: { minHeight: 44, borderRadius: 24, borderWidth: 1, borderColor: '#fff9', flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 9 },
  login: { fontFamily: type.display, fontSize: 14 },
  cover: { width: '100%', height: '100%' },
  fallback: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center' },
});
