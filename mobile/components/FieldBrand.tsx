import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export const field = { pine: '#073e30', gold: '#ffca05', paper: '#fffaf0', ink: '#151914' };

export function Wordmark() {
  return (
    <View accessible accessibilityLabel="Lahit">
      <Text style={s.mark}>lahit</Text>
      <Ionicons name="paw" size={15} color={field.gold} style={s.dot} />
    </View>
  );
}

export function Trail({ reduced = true }: { reduced?: boolean }) {
  const offset = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) return;
    offset.setValue(0);
    const motion = Animated.timing(offset, { toValue: 1, duration: 900, useNativeDriver: true });
    motion.start();
    return () => { motion.stop(); offset.setValue(1); };
  }, [offset, reduced]);
  return (
    <View style={s.trail} pointerEvents="none" accessible={false}>
      <Svg width={172} height={55} viewBox="0 0 172 55">
        <Path d="M0 58 C42 40 68 4 96 24 S135 67 175 15" fill="none" stroke={field.gold} strokeWidth={2} />
      </Svg>
      <Animated.View style={{ position: 'absolute', right: 27, top: 7, opacity: offset,
        transform: [{ translateY: offset.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }, { rotate: '25deg' }, { scale: offset }] }}>
        <Ionicons name="paw" color={field.gold} size={22} />
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  mark: { color: field.paper, fontFamily: 'Anton', fontSize: 36, letterSpacing: -1, transform: [{ skewX: '-10deg' }] },
  dot: { position: 'absolute', top: -3, right: 6, transform: [{ rotate: '25deg' }] },
  trail: { position: 'absolute', right: -4, bottom: 0 },
});
