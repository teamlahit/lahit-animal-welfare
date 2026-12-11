import { Image, StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';

const logo = require('../assets/lahit.png');

type BrandLockupProps = {
  compact?: boolean;
  markOnly?: boolean;
};

export default function BrandLockup({ compact = false, markOnly = false }: BrandLockupProps) {
  const markSize = compact || markOnly ? 40 : 56;

  return (
    <View style={[styles.row, markOnly && styles.markOnly]}>
      <Image
        accessibilityLabel="LAHIT Animal Welfare Group logo"
        resizeMode="cover"
        source={logo}
        style={[styles.logo, { width: markSize, height: markSize, borderRadius: compact || markOnly ? 13 : 18 }]}
      />
      {!markOnly ? (
        <View style={styles.wordmark}>
          <Text style={[styles.name, compact && styles.compactName]}>LAHIT</Text>
          {!compact ? <Text style={styles.tagline}>ANIMAL WELFARE GROUP</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  markOnly: { justifyContent: 'center' },
  logo: { borderWidth: 1, borderColor: '#e8e0d1', backgroundColor: '#f2eadc' },
  wordmark: { gap: 3 },
  name: { color: colors.ink, fontSize: 17, fontWeight: '900', letterSpacing: 1.2 },
  compactName: { fontSize: 14, letterSpacing: 0.9 },
  tagline: { color: colors.terracotta, fontSize: 8, fontWeight: '900', letterSpacing: 1.15 },
});
