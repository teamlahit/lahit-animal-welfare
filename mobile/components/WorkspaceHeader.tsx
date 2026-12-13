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
          </>
        ) : title ? (
          <>
            <BrandLockup markOnly />
            <View style={styles.heading}>
              <Text style={styles.brand}>LAHIT CONNECT</Text>
              <Text accessibilityRole="header" style={styles.pageTitle}>{title}</Text>
            </View>
          </>
        ) : <BrandLockup compact />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, backgroundColor: colors.surface },
  inner: { width: '100%', maxWidth: 1300, minHeight: 66, alignSelf: 'center', flexDirection: 'row', gap: 12, alignItems: 'center', paddingHorizontal: workspace.gutter, paddingVertical: 8 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.surfaceSoft },
  arrow: { color: colors.forest, fontSize: 28, lineHeight: 30 },
  title: { flex: 1, color: colors.ink, fontSize: 18, fontWeight: '800' },
  heading: { flex: 1, minWidth: 0, gap: 2 },
  brand: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  pageTitle: { color: colors.forestDeep, fontSize: 23, fontWeight: '800', letterSpacing: -0.5 },
});
