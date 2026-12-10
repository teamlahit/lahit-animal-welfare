import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import BrandLockup from '../components/BrandLockup';
import { colors } from '../components/theme';
import { useSession } from '../lib/session';

export default function IndexScreen() {
  const { status } = useSession();

  if (status === 'signedIn') return <Redirect href="/cases" />;
  if (status === 'signedOut') return <Redirect href="/login" />;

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
  panel: { alignItems: 'center', gap: 18, padding: 28, borderRadius: 22, backgroundColor: colors.surface },
  text: { color: colors.body, fontSize: 14, fontWeight: '600' },
});
