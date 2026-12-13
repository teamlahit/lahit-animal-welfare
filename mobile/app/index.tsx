import { useCallback } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import BrandLockup from '../components/BrandLockup';
import RescueFrame from '../components/RescueFrame';
import { colors } from '../components/theme';
import { useSession } from '../lib/session';

const portrait = require('../assets/rescue-portrait.webp');
const services = [
  { label: 'Find a pet', accessibilityLabel: 'Adopt an animal', route: '/adoption', glyph: '⌂' },
  { label: 'Volunteer', accessibilityLabel: 'Volunteer', route: '/volunteer', glyph: null },
  { label: 'Donate', accessibilityLabel: 'Donate', route: '/donate', glyph: '♡' },
] as const;

export default function IndexScreen() {
  const { status } = useSession();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const compact = width < 360 || height < 760;
  const photoHeight = Math.max(162, Math.min(320, width - 36, (height - 360) * 0.72));

  useFocusEffect(useCallback(() => {
    if (Platform.OS === 'web') return;
    const entry = StatusBar.pushStackEntry({ barStyle: 'light-content' });
    return () => StatusBar.popStackEntry(entry);
  }, []));

  if (status === 'signedIn') return <Redirect href="/cases" />;

  if (status === 'loading') {
    return (
      <SafeAreaView style={[styles.page, styles.loading]}>
        <BrandLockup markOnly />
        <ActivityIndicator color={colors.rescueAmber} size="large" />
        <Text style={styles.location}>Connecting to LAHIT…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, compact && styles.compactContent]}>
        <View style={styles.header}>
          <View style={styles.brand}>
            <BrandLockup markOnly />
            <View style={styles.brandText}>
              <Text style={styles.brandName}>LAHIT</Text>
              <Text style={styles.location}>Uttarkashi</Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Staff and volunteer sign-in"
            onPress={() => router.push('/login')}
            style={({ pressed }) => [styles.teamLink, pressed && styles.dimmed]}
          >
            <Text style={styles.teamLabel}>Team sign-in</Text>
          </Pressable>
        </View>

        <View style={[styles.focus, compact && styles.compactFocus]}>
          <Text accessibilityRole="header" style={[styles.title, compact && styles.compactTitle]}>
            See an animal{ '\n' }in need?
          </Text>
          <View style={[styles.portrait, { height: photoHeight }]}>
            <Image accessible={false} source={portrait} resizeMode="cover" style={styles.image} />
            <View pointerEvents="none" style={styles.frameInset}>
              <RescueFrame color={colors.rescueAmber} />
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Opens the camera. A photo is optional."
            onPress={() => router.push({ pathname: '/report', params: { photo: 'camera' } })}
            style={({ pressed }) => [styles.rescueButton, pressed && styles.rescuePressed]}
          >
            <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.cameraIcon}>
              <View style={styles.cameraCap} />
              <View style={styles.cameraLens} />
            </View>
            <Text style={styles.rescueLabel}>Report a rescue</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/report')} style={({ pressed }) => [styles.skip, pressed && styles.dimmed]}>
            <Text style={styles.skipLabel}>Report without a photo</Text>
          </Pressable>
        </View>

        <View style={styles.services}>
          {services.map(({ label, accessibilityLabel, route, glyph }, index) => (
            <Pressable
              key={route}
              accessibilityRole="button"
              accessibilityLabel={accessibilityLabel}
              onPress={() => router.push(route)}
              style={({ pressed }) => [styles.service, index > 0 && styles.serviceDivider, pressed && styles.servicePressed]}
            >
              {glyph ? (
                <Text accessible={false} importantForAccessibility="no" style={styles.serviceGlyph}>{glyph}</Text>
              ) : (
                <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.person}>
                  <View style={styles.personHead} />
                  <View style={styles.personBody} />
                </View>
              )}
              <Text style={styles.serviceLabel}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.rescueNight },
  loading: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  content: { flexGrow: 1, width: '100%', maxWidth: 650, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 9, paddingBottom: 14 },
  compactContent: { paddingTop: 4, paddingBottom: 9 },
  header: { minHeight: 57, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  brand: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandText: { flexShrink: 1, gap: 1 },
  brandName: { color: colors.rescueCream, fontSize: 22, fontWeight: '900', letterSpacing: 1.1 },
  location: { color: colors.rescueMuted, fontSize: 13 },
  teamLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: '#607568', borderRadius: 12 },
  teamLabel: { color: colors.rescueCream, fontSize: 13, fontWeight: '700' },
  focus: { paddingTop: 23 },
  compactFocus: { paddingTop: 14 },
  title: { color: colors.rescueCream, fontSize: 43, lineHeight: 45, fontWeight: '900', letterSpacing: -1.5 },
  compactTitle: { fontSize: 34, lineHeight: 37, letterSpacing: -0.9 },
  portrait: { position: 'relative', marginTop: 15, backgroundColor: '#182f24', borderRadius: 23, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  frameInset: { position: 'absolute', top: 17, bottom: 17, left: 21, right: 21 },
  rescueButton: { minHeight: 55, marginTop: 15, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, borderRadius: 15, backgroundColor: colors.rescueAmber },
  rescuePressed: { backgroundColor: '#ffca72' },
  rescueLabel: { flexShrink: 1, color: colors.rescueNight, fontSize: 18, fontWeight: '900' },
  cameraIcon: { width: 25, height: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderRadius: 4, borderColor: colors.rescueNight },
  cameraCap: { position: 'absolute', top: -5, left: 6, width: 9, height: 3, borderTopLeftRadius: 2, borderTopRightRadius: 2, backgroundColor: colors.rescueNight },
  cameraLens: { width: 8, height: 8, borderWidth: 2, borderColor: colors.rescueNight, borderRadius: 5 },
  skip: { minHeight: 46, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  skipLabel: { color: colors.rescueCream, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  dimmed: { opacity: 0.7 },
  services: { marginTop: 7, flexDirection: 'row', borderRadius: 17, backgroundColor: colors.rescueCream, overflow: 'hidden' },
  service: { flex: 1, minWidth: 0, minHeight: 63, padding: 6, justifyContent: 'center', alignItems: 'center', gap: 4 },
  serviceDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: '#c8cfc3' },
  servicePressed: { backgroundColor: '#e0e7d5' },
  serviceGlyph: { color: colors.rescueNight, fontSize: 25, lineHeight: 27, fontWeight: '700' },
  person: { width: 23, height: 27, justifyContent: 'center', alignItems: 'center', gap: 2 },
  personHead: { width: 9, height: 9, borderWidth: 2, borderColor: colors.rescueNight, borderRadius: 5 },
  personBody: { width: 17, height: 9, borderWidth: 2, borderColor: colors.rescueNight, borderTopLeftRadius: 7, borderTopRightRadius: 7, borderBottomWidth: 0 },
  serviceLabel: { color: colors.rescueNight, fontSize: 13, fontWeight: '800', textAlign: 'center' },
});
