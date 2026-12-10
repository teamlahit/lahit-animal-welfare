import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import BrandLockup from '../components/BrandLockup';
import WorkspaceHeader from '../components/WorkspaceHeader';
import { colors, workspace, workspaceHeading } from '../components/theme';
import { publicSiteUrl } from '../lib/api';
import { useSession } from '../lib/session';

export default function IndexScreen() {
  const { status } = useSession();
  const router = useRouter();
  const [linkError, setLinkError] = useState('');

  async function openWebsite(section: 'volunteer' | 'donate') {
    setLinkError('');
    try {
      const url = publicSiteUrl(`/#${section}`);
      if (!url) throw new Error();
      await Linking.openURL(url);
    } catch {
      setLinkError('The LAHIT website could not open. Please try again.');
    }
  }

  if (status === 'signedIn') return <Redirect href="/cases" />;

  if (status === 'signedOut') {
    return (
      <SafeAreaView style={styles.publicPage}>
        <WorkspaceHeader />
        <ScrollView contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={workspaceHeading.title}>Help animals in Uttarkashi</Text>
          <Text style={workspaceHeading.subtitle}>Send a rescue report or find an animal to adopt. No account needed.</Text>

          <Pressable accessibilityRole="button" onPress={() => router.push('/report')} style={styles.rescueCard}>
            <Text style={styles.rescueTitle}>Report a rescue</Text>
            <Text style={styles.rescueCopy}>Tell the LAHIT team where the animal is and what help it needs.</Text>
          </Pressable>

          <Pressable accessibilityRole="button" onPress={() => router.push('/adoption')} style={styles.adoptionCard}>
            <Text style={styles.adoptionTitle}>Adopt an animal</Text>
            <Text style={styles.adoptionCopy}>Meet animals looking for homes and send an adoption enquiry.</Text>
          </Pressable>

          <View style={styles.websiteLinks}>
            <Pressable accessibilityRole="link" onPress={() => void openWebsite('volunteer')} style={styles.websiteLink}>
              <Text style={styles.signInText}>Volunteer on website</Text>
            </Pressable>
            <Pressable accessibilityRole="link" onPress={() => void openWebsite('donate')} style={styles.websiteLink}>
              <Text style={styles.signInText}>Donate on website</Text>
            </Pressable>
          </View>
          {linkError ? <Text accessibilityRole="alert" style={styles.error}>{linkError}</Text> : null}

          <Pressable accessibilityRole="link" onPress={() => router.push('/login')} style={styles.signIn}>
            <Text style={styles.signInText}>Staff and volunteer sign-in</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.panel}>
        <BrandLockup />
        <ActivityIndicator color={colors.forest} size="large" />
        <Text style={styles.text}>Connecting to your rescue workspace…</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.canvas },
  publicPage: { flex: 1, backgroundColor: colors.canvas },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: workspace.gutter, paddingBottom: 32 },
  rescueCard: { marginTop: 24, padding: 20, borderRadius: workspace.cardRadius, backgroundColor: colors.forestDeep },
  rescueTitle: { color: colors.white, fontSize: 19, fontWeight: '900' },
  rescueCopy: { marginTop: 5, color: '#dce9df', fontSize: 13, lineHeight: 20 },
  adoptionCard: { marginTop: 12, padding: 20, borderRadius: workspace.cardRadius, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  adoptionTitle: { color: colors.ink, fontSize: 19, fontWeight: '900' },
  adoptionCopy: { marginTop: 5, color: colors.body, fontSize: 13, lineHeight: 20 },
  websiteLinks: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, gap: 8 },
  websiteLink: { flexGrow: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 10 },
  error: { color: colors.red, marginTop: 8, fontSize: 13 },
  signIn: { marginTop: 12, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  signInText: { color: colors.forest, fontSize: 13, fontWeight: '800' },
  panel: { alignItems: 'center', gap: 18, padding: 28, borderRadius: 22, backgroundColor: colors.surface },
  text: { color: colors.body, fontSize: 14, fontWeight: '600' },
});
