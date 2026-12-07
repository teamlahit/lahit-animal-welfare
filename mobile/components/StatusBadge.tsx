import { StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';

const palettes: Record<string, { backgroundColor: string; color: string }> = {
  open: { backgroundColor: colors.amberSoft, color: colors.amber },
  closed: { backgroundColor: '#e4f1e7', color: colors.forest },
  new: { backgroundColor: colors.amberSoft, color: colors.amber },
  reviewing: { backgroundColor: colors.blueSoft, color: colors.blue },
  dispatched: { backgroundColor: '#f5eadf', color: '#8b563b' },
  resolved: { backgroundColor: '#e4f1e7', color: colors.forest },
  dismissed: { backgroundColor: '#ecefed', color: '#627067' },
  duplicate: { backgroundColor: '#ecefed', color: '#627067' },
};

export function statusLabel(value: string) {
  if (['new', 'reviewing', 'dispatched'].includes(value.toLowerCase())) return 'Open';
  if (['resolved', 'dismissed', 'duplicate'].includes(value.toLowerCase())) return 'Closed';
  return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function StatusBadge({ status }: { status: string }) {
  const normalized = ['new', 'reviewing', 'dispatched'].includes(status.toLowerCase()) ? 'open'
    : ['resolved', 'dismissed', 'duplicate'].includes(status.toLowerCase()) ? 'closed' : status.toLowerCase();
  const palette = palettes[normalized] ?? palettes.open;

  return (
    <View style={[styles.badge, { backgroundColor: palette.backgroundColor }]}>
      <Text style={[styles.label, { color: palette.color }]}>{statusLabel(status)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99 },
  label: { fontSize: 10, fontWeight: '900', letterSpacing: 0.3 },
});
