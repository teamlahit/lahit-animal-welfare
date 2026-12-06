import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiBaseUrl, checkApiConnection } from '../lib/api';

export default function SetupScreen() {
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState(apiBaseUrl ? 'Ready to check.' : 'API address is missing.');

  async function checkConnection() {
    setChecking(true);
    setMessage('Checking connection…');
    try {
      await checkApiConnection();
      setMessage('Connected to the LAHIT API.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not connect to the LAHIT API.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.panel}>
        <Text accessibilityRole="header" style={styles.title}>LAHIT Connect</Text>
        <Text style={styles.label}>Backend connection</Text>
        <Text accessibilityLiveRegion="polite" style={styles.status}>{message}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: checking || !apiBaseUrl }}
          disabled={checking || !apiBaseUrl}
          onPress={checkConnection}
          style={({ pressed }) => [
            styles.button,
            (pressed || checking || !apiBaseUrl) && styles.dimmed,
          ]}
        >
          <Text style={styles.buttonText}>{checking ? 'Checking…' : 'Check connection'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#f4f6ef' },
  panel: { gap: 12, padding: 24, borderRadius: 20, backgroundColor: '#ffffff' },
  title: { fontSize: 32, fontWeight: '700', color: '#18382a' },
  label: { fontSize: 16, fontWeight: '600', color: '#18382a' },
  status: { fontSize: 16, lineHeight: 23, color: '#3c5145' },
  button: { alignItems: 'center', padding: 14, borderRadius: 10, backgroundColor: '#1c563e' },
  dimmed: { opacity: 0.65 },
  buttonText: { fontSize: 16, fontWeight: '600', color: '#ffffff' },
});
