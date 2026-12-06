import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '../lib/session';

export default function IndexScreen() {
  const { status } = useSession();

  if (status === 'signedIn') return <Redirect href="/cases" />;
  if (status === 'signedOut') return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.panel}>
        <ActivityIndicator color="#1c563e" size="large" />
        <Text style={styles.text}>Connecting securely to LAHIT…</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#f4f6ef' },
  panel: { alignItems: 'center', gap: 18, padding: 28, borderRadius: 22, backgroundColor: '#fff' },
  text: { color: '#3c5145', fontSize: 16, fontWeight: '600' },
});
