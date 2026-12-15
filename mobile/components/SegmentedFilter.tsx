import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useValley, useScreenStyles, type, type Palette } from './theme';

type Option<Key extends string> = { key: Key; label: string; count?: number };

export default function SegmentedFilter<Key extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly Option<Key>[];
  value: Key;
  onChange: (value: Key) => void;
}) {
  const styles = useScreenStyles(makeStyles);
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

const makeStyles = (colors: Palette) => StyleSheet.create({
  group: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border },
  option: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4, paddingVertical: 5, borderBottomWidth: 4, borderColor: 'transparent' },
  selected: { borderColor: '#ffca05' },
  pressed: { opacity: 0.74 },
  label: { color: colors.body, fontSize: 15, fontFamily: 'DMBold', textAlign: 'center' },
  count: { color: colors.muted, fontSize: 11, fontWeight: '700', textAlign: 'center' },
  active: { color: colors.forestDeep },
});
