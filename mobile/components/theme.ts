import { createContext, createElement, useContext, useMemo, useState, type PropsWithChildren } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';

export const colors = {
  canvas: '#fffdf7', surface: '#fffdf7', surfaceSoft: '#f5f4e9', forest: '#165a46',
  forestDeep: '#103f36', ink: '#123d34', body: '#405f51', muted: '#526f62',
  border: '#dde5d9', terracotta: '#a03c1c', amber: '#8d3814', amberSoft: '#ffe4cc',
  blue: '#355e73', blueSoft: '#e7f0f4', red: '#a94338', redSoft: '#fcebe8',
  white: '#fffdf7', button: '#103f36', rescueNight: '#0a2018', rescueCream: '#fff0d6',
  rescueMuted: '#b7c9bf', rescueAmber: '#c33b11',
};

export type Palette = typeof colors;
const nightColors: Palette = {
  ...colors, canvas: '#102231', surface: '#172d3b', surfaceSoft: '#203948',
  forest: '#96e7ce', forestDeep: '#e2fff1', ink: '#fff9ea', body: '#c6dce2',
  muted: '#afc7d0', border: '#365266', terracotta: '#ffd199', amber: '#ffd199',
  amberSoft: '#4c3729', blue: '#b1dcf6', blueSoft: '#244355', red: '#ffc2ad',
  redSoft: '#492c30', button: '#17624e',
};
export const workspace = { gutter: 20, topSpacing: 20, cardRadius: 20 };
export const type = { display: 'ValleyDisplay', body: 'DM', bold: 'DMBold' };

const Theme = createContext({ colors, night: false, toggle: () => {} });
export function ValleyThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const [choice, setChoice] = useState<boolean>();
  const night = choice ?? system === 'dark';
  const value = useMemo(() => ({
    night, colors: night ? nightColors : colors, toggle: () => setChoice(!night),
  }), [night]);
  return createElement(Theme.Provider, { value }, children);
}
export const useValley = () => useContext(Theme);

export const makeWorkspaceHeading = (colors: Palette) => StyleSheet.create({
  eyebrow: { color: colors.terracotta, fontFamily: type.bold, fontSize: 11, letterSpacing: 1.2 },
  title: { marginTop: 6, color: colors.ink, fontFamily: type.display, fontSize: 32, lineHeight: 36 },
  subtitle: { marginTop: 6, color: colors.body, fontFamily: type.body, fontSize: 14, lineHeight: 22 },
});
export function useScreenStyles<T>(factory: (palette: Palette) => T) {
  const { colors } = useValley();
  return useMemo(() => factory(colors), [colors, factory]);
}
