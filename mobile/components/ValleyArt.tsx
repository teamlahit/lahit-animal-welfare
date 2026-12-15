import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Image, StyleSheet } from 'react-native';
import { useValley } from './theme';

const images = {
  adopt: require('../assets/valley/adopt.webp'), volunteer: require('../assets/valley/volunteer.webp'),
  donate: require('../assets/valley/donate.webp'), siren: require('../assets/valley/siren.webp'),
  map: require('../assets/valley/map.webp'), journal: require('../assets/valley/journal.webp'),
  home: require('../assets/valley/home.webp'), stories: require('../assets/valley/stories.webp'),
  saved: require('../assets/valley/saved.webp'), team: require('../assets/valley/team.webp'),
};
export type ArtName = keyof typeof images;
export function ValleyIcon({ name, size = 46 }: { name: ArtName; size?: number }) {
  return <Image accessible={false} source={images[name]} resizeMode="contain" style={{ width: size, height: size }} />;
}

export function ValleyScene({ compact = false }: { compact?: boolean }) {
  const { night } = useValley();
  const fade = useRef(new Animated.Value(night ? 1 : 0)).current;
  useEffect(() => {
    let active = true;
    let animation: Animated.CompositeAnimation | undefined;
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!active) return;
      animation = Animated.timing(fade, { toValue: night ? 1 : 0, duration: reduced ? 0 : 640, useNativeDriver: true });
      animation.start();
    }).catch(() => { if (active) fade.setValue(night ? 1 : 0); });
    return () => { active = false; animation?.stop(); };
  }, [fade, night]);
  return <>
    <Image accessible={false} source={require('../assets/valley/day.webp')} resizeMode="cover" style={[styles.photo, compact && styles.compact]} />
    <Animated.Image accessible={false} source={require('../assets/valley/night.webp')} resizeMode="cover" style={[styles.photo, compact && styles.compact, { opacity: fade }]} />
  </>;
}
const styles = StyleSheet.create({
  photo: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  compact: { height: undefined, aspectRatio: 1, bottom: undefined },
});
