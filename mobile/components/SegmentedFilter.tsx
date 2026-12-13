import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';

type Option<Key extends string> = { key: Key; label: string; count?: number };

export default function SegmentedFilter<Key extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly Option<Key>[];
  value: Key;
  onChange: (value: Key) => void;
}) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={styles.group}>
      {options.map((option) => {
        const selected = option.key === value;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="tab"
            accessibilityLabel={option.count == null ? option.label : `${option.label}, ${option.count}`}
            accessibilityState={{ selected }}
            onPress={() => onChange(option.key)}
            style={({ pressed }) => [styles.option, selected && styles.selected, pressed && styles.pressed]}
          >
            <Text style={[styles.label, selected && styles.active]}>{option.label}</Text>
            {option.count == null ? null : <Text style={[styles.count, selected && styles.active]}>{option.count}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', gap: 3, padding: 3, borderWidth: 1, borderColor: colors.border, borderRadius: 15, backgroundColor: colors.surfaceSoft },
  option: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4, paddingVertical: 5, borderRadius: 11 },
  selected: { backgroundColor: colors.surface },
  pressed: { opacity: 0.74 },
  label: { color: colors.body, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  count: { color: colors.muted, fontSize: 11, fontWeight: '700', textAlign: 'center' },
  active: { color: colors.forestDeep, fontWeight: '800' },
});
