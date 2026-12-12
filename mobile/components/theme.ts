import { StyleSheet } from 'react-native';

export const colors = {
  canvas: '#f5f6f1',
  surface: '#ffffff',
  surfaceSoft: '#edf3ed',
  forest: '#18553d',
  forestDeep: '#123f2f',
  ink: '#19382b',
  body: '#56675c',
  muted: '#626f65',
  border: '#dfe7df',
  terracotta: '#92523d',
  amber: '#94642d',
  amberSoft: '#fff0d7',
  blue: '#355e73',
  blueSoft: '#e7f0f4',
  red: '#a94338',
  redSoft: '#fcebe8',
  white: '#ffffff',
  rescueNight: '#0a2018',
  rescueCream: '#f5f0df',
  rescueMuted: '#b7c9bf',
  rescueAmber: '#ffb23e',
};

export const workspace = { gutter: 20, topSpacing: 20, cardRadius: 20 };

export const workspaceHeading = StyleSheet.create({
  eyebrow: { color: colors.terracotta, fontSize: 10, fontWeight: '900', letterSpacing: 1.2 },
  title: { marginTop: 6, color: colors.ink, fontSize: 28, lineHeight: 34, fontWeight: '900', letterSpacing: -0.8 },
  subtitle: { marginTop: 6, color: colors.body, fontSize: 14, lineHeight: 21 },
});
