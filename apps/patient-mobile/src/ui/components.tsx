import { type PropsWithChildren, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, touchTarget } from './theme';

/** A scrolling page, so nothing is cut off when the phone's text size is large. */
export function Screen({ children }: PropsWithChildren) {
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Title({ children }: PropsWithChildren) {
  return (
    <Text accessibilityRole="header" style={styles.title}>
      {children}
    </Text>
  );
}

/** A smaller heading, inside a page that already has a title. */
export function Heading({ children }: PropsWithChildren) {
  return (
    <Text accessibilityRole="header" style={styles.label}>
      {children}
    </Text>
  );
}

export function Body({ children }: PropsWithChildren) {
  return <Text style={styles.body}>{children}</Text>;
}

export function Card({ children }: PropsWithChildren) {
  return <View style={styles.card}>{children}</View>;
}

export function ErrorMessage({ children }: PropsWithChildren) {
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
      {children}
    </Text>
  );
}

interface ButtonProps {
  label: string;
  /** For screen readers, when the label alone does not say what the button acts on. */
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  quiet?: boolean;
}

export function Button({ label, accessibilityLabel, onPress, disabled = false, quiet = false }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        quiet && styles.buttonQuiet,
        pressed && !quiet && styles.buttonPressed,
        disabled && styles.buttonDisabled,
      ]}
    >
      <Text style={[styles.buttonLabel, quiet && styles.buttonLabelQuiet]}>{label}</Text>
    </Pressable>
  );
}

export function TextField({ label, ...input }: { label: string } & TextInputProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={[styles.input, input.multiline && styles.inputTall]}
        {...input}
      />
    </View>
  );
}

/** A password being chosen, which can be shown to check the typing. */
export function NewPasswordField({ label, showLabel, hideLabel, ...input }: NewPasswordProps) {
  const [shown, setShown] = useState(false);
  return (
    <>
      <TextField
        label={label}
        autoCapitalize="none"
        autoComplete="new-password"
        secureTextEntry={!shown}
        textContentType="newPassword"
        {...input}
      />
      <Button quiet label={shown ? hideLabel : showLabel} onPress={() => setShown(!shown)} />
    </>
  );
}

type NewPasswordProps = { label: string; showLabel: string; hideLabel: string } & Pick<
  TextInputProps,
  'value' | 'onChangeText'
>;

interface ChoiceProps {
  label: string;
  selected: boolean;
  /** A radio is one of several. A checkbox stands alone. */
  kind: 'radio' | 'checkbox';
  onPress: () => void;
}

export function Choice({ label, selected, kind, onPress }: ChoiceProps) {
  return (
    <Pressable
      accessibilityRole={kind}
      accessibilityLabel={label}
      aria-checked={selected}
      onPress={onPress}
      style={[styles.choice, selected && styles.choiceSelected]}
    >
      <Text style={styles.body}>
        {selected ? '✓ ' : ''}
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  content: { flexGrow: 1, gap: 16, padding: 24 },
  title: { color: colors.ink, fontSize: 28, fontWeight: '700' },
  body: { color: colors.ink, fontSize: 18, lineHeight: 26 },
  card: {
    gap: 8,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  error: { color: colors.danger, fontSize: 18, lineHeight: 26 },
  button: {
    minHeight: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.accent,
  },
  buttonPressed: { backgroundColor: colors.accentPressed },
  buttonQuiet: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  buttonDisabled: { opacity: 0.6 },
  buttonLabel: { color: colors.surface, fontSize: 18, fontWeight: '600' },
  buttonLabelQuiet: { color: colors.ink },
  choice: {
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderWidth: 2,
    borderColor: colors.line,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  choiceSelected: { borderColor: colors.accent },
  field: { gap: 6 },
  label: { color: colors.ink, fontSize: 18, fontWeight: '600' },
  input: {
    minHeight: touchTarget,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 12,
    backgroundColor: colors.surface,
    color: colors.ink,
    fontSize: 18,
  },
  inputTall: { minHeight: touchTarget * 2, paddingVertical: 12, textAlignVertical: 'top' },
});
