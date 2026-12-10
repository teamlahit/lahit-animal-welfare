import { Pressable, StyleSheet, Text, View } from 'react-native';
import BrandLockup from './BrandLockup';
import { colors, workspace } from './theme';

type Props = {
  title?: string;
  backLabel?: string;
  onBack?: () => void;
};

export default function WorkspaceHeader({ title, backLabel, onBack }: Props) {
  return (
    <View style={styles.bar}>
      <View style={styles.inner}>
        {onBack ? (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} style={styles.back}>
              <Text style={styles.arrow}>‹</Text>
            </Pressable>
            <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>{title}</Text>
            <View style={styles.mark}><BrandLockup markOnly /></View>
          </>
        ) : <BrandLockup compact />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, backgroundColor: colors.surface },
  inner: { width: '100%', maxWidth: 1300, minHeight: 64, alignSelf: 'center', flexDirection: 'row', gap: 12, alignItems: 'center', paddingHorizontal: workspace.gutter },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.surfaceSoft },
  arrow: { color: colors.forest, fontSize: 28, lineHeight: 30 },
  title: { flex: 1, color: colors.ink, fontSize: 15, fontWeight: '900', textAlign: 'center' },
  mark: { width: 44, alignItems: 'center' },
});
