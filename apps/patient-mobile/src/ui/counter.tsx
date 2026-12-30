import { StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';

/** One big number, readable from where the phone stands. */
export function Counter({ value, unit }: { value: number; unit: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${value} ${unit}`}>
      <Text style={styles.number}>{value}</Text>
      <Text style={styles.unit}>{unit}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'center', gap: 12 },
  number: { color: colors.ink, fontSize: 88, fontWeight: '700', fontVariant: ['tabular-nums'] },
  unit: { color: colors.quiet, fontSize: 24 },
});
