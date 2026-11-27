import { copy, statusLabels, type Status } from '@nps/shared';
import type { ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps,
} from 'react-native';

export const words = {
  setup: 'Set the mobile Supabase URL and publishable key to sign in.',
  access: 'Your education fee portal',
  loginHelp: 'Request help with international education fees, get a quote in birr, and follow your payment through to a receipt.',
  admin: 'Use the web dashboard to manage requests with this administrator account.',
  details: 'Request details',
  requestHint: 'Tell us which education fee you need help paying.',
  dateHint: 'YYYY-MM-DD',
  providerHint: 'e.g. Northstar Graduate Institute',
  demoQuote: 'Demo quote',
  demoReceipt: 'Demo receipt',
  receiptHint: 'Opens a fictional PDF receipt in your browser.',
  officeLink: 'Open official payment page',
};
export const colors = { ink: '#241b39', muted: '#655d74', purple: '#5935be', line: '#e4deed', background: '#f7f5fb', paper: '#fff' };
export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 42, gap: 13 },
  title: { fontSize: 30, fontWeight: '800', color: colors.ink, letterSpacing: -0.8 },
  heading: { fontSize: 19, fontWeight: '800', color: colors.ink },
  text: { fontSize: 16, color: colors.ink },
  muted: { fontSize: 14, color: colors.muted, lineHeight: 21 },
  card: { backgroundColor: colors.paper, borderRadius: 13, borderWidth: 1, borderColor: colors.line, padding: 15, gap: 11 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  demo: { backgroundColor: '#eee6ff', color: '#523391', borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 18 },
  error: { backgroundColor: '#ffede8', color: '#8a2721', borderRadius: 10, padding: 12, fontSize: 14 },
  success: { backgroundColor: '#e6f5ec', color: '#1f6245', borderRadius: 10, padding: 12, fontSize: 14 },
  label: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  field: { gap: 5 },
  input: { borderWidth: 1, borderColor: '#d9d1e5', backgroundColor: 'white', borderRadius: 9, minHeight: 48, paddingHorizontal: 11, color: colors.ink, fontSize: 16 },
  button: { minHeight: 46, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9, backgroundColor: colors.purple, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: '#f0ebfc' },
  buttonText: { color: 'white', fontWeight: '800', fontSize: 15, textAlign: 'center' },
  secondaryText: { color: colors.purple },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.55 },
  history: { paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: '#d3c4f7', gap: 2 },
});
export function Screen({ children }: { children: ReactNode }) {
  return <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
}
export function Button({ label, onPress, disabled, secondary }: { label: string; onPress: () => void; disabled?: boolean; secondary?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, secondary && styles.secondary, disabled && styles.disabled, pressed && styles.pressed]}>
    <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{label}</Text></Pressable>;
}
export function Input({ label, ...props }: TextInputProps & { label: string }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted} style={styles.input} {...props} /></View>;
}
export function Choices<T extends string>({ label, values, value, names, onChange, disabled }: {
  label: string; values: readonly T[]; value: T; names?: Record<T, string>; onChange: (value: T) => void; disabled?: boolean;
}) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><View style={styles.row}>
    {values.map(choice => <Pressable key={choice} accessibilityRole="radio" accessibilityState={{ checked: value === choice, disabled }} disabled={disabled}
      style={[styles.button, value !== choice && styles.secondary]} onPress={() => onChange(choice)}>
      <Text style={[styles.buttonText, value !== choice && styles.secondaryText]}>{names?.[choice] ?? choice}</Text></Pressable>)}
  </View></View>;
}
export function Status({ value }: { value: Status }) {
  const backgroundColor = value === 'paid' ? '#e0f4ec' : value === 'expired' || value === 'declined' ? '#fff1dc' : '#eee6fe';
  return <Text style={[styles.demo, { backgroundColor, paddingVertical: 3, paddingHorizontal: 8, alignSelf: 'flex-start', fontWeight: '700' }]}>{statusLabels[value]}</Text>;
}
export function Feedback({ text, error }: { text: string; error?: boolean }) {
  return text ? <Text accessibilityRole={error ? 'alert' : 'text'} accessibilityLiveRegion="polite" style={error ? styles.error : styles.success}>{text}</Text> : null;
}
export function Loading() {
  return <View style={styles.row}><ActivityIndicator color={colors.purple} /><Text accessibilityLiveRegion="polite" style={styles.muted}>{copy.loading}</Text></View>;
}
