import { StyleSheet } from 'react-native';
import { useScreenStyles, workspace, type Palette } from './theme';

const makePublicForm = (colors: Palette) => StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  flex: { flex: 1 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: workspace.gutter, paddingBottom: 32 },
  card: { gap: 10, marginTop: 18, padding: 18, borderRadius: workspace.cardRadius, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  cardTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  label: { marginTop: 4, color: colors.ink, fontSize: 13, fontWeight: '800' },
  input: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSoft, color: colors.ink, fontSize: 15 },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  copy: { color: colors.body, fontSize: 14, lineHeight: 21 },
  error: { color: colors.red, fontSize: 14, lineHeight: 20 },
  button: { minHeight: 48, marginTop: 8, justifyContent: 'center', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 13, backgroundColor: colors.button },
  buttonText: { color: colors.white, fontSize: 15, fontWeight: '800', textAlign: 'center' },
  disabled: { opacity: 0.6 },
});

export const usePublicForm = () => useScreenStyles(makePublicForm);
