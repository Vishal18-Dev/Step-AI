import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { StyleSheet, View } from 'react-native';

const SITTING = {
  hip: [172, 132],
  shoulder: [184, 84],
  knee: [226, 134],
  foot: [226, 192],
  head: [192, 48],
  arm: 'M186,90l16,22l-14,4',
} as const;
const STANDING = {
  hip: [228, 124],
  shoulder: [228, 72],
  knee: [228, 158],
  foot: [228, 192],
  head: [230, 36],
  arm: 'M230,78l16,22l-14,4',
} as const;

/** A person at a chair. The camera look draws the points that a phone would follow. */
export function Person({ isUp, camera = false }: { isUp: boolean; camera?: boolean }) {
  const { hip, shoulder, knee, foot, head, arm } = isUp ? STANDING : SITTING;
  const line = (...points: (readonly [number, number])[]) =>
    points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.join(',')}`).join('');
  const color = camera
    ? { floor: '#0c1f1e', leg: '#5b7f7c', body: '#8fbdb8', skin: '#c9d6d4' }
    : { floor: '#b9d8d4', leg: '#17302f', body: '#0f6b66', skin: '#e8a878' };
  return (
    // Decoration: the words and the count beside it say the same.
    <View
      style={[styles.stage, camera && styles.camera]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      <Svg width="100%" height="100%" viewBox="70 0 250 230" preserveAspectRatio="xMidYMax meet">
        <Rect x={-400} y={200} width={1200} height={30} fill={color.floor} />
        <G fill="none" strokeLinecap="round" strokeLinejoin="round">
          <Path d="M146 84v112M146 144h58v52" stroke="#7d9391" strokeWidth={8} />
          <Path d={`${line(hip, knee, foot)}h13`} stroke={color.leg} strokeWidth={18} />
          <Path d={line(hip, shoulder)} stroke={color.body} strokeWidth={30} />
          <Path d={arm} stroke={color.skin} strokeWidth={10} />
          {camera && <Path d={line(head, shoulder, hip, knee, foot)} stroke="#ffc857" strokeWidth={3} />}
        </G>
        <Circle cx={head[0]} cy={head[1]} r={17} fill={color.skin} />
        {camera &&
          [head, shoulder, hip, knee, foot].map(([x, y]) => (
            <Circle key={`${x},${y}`} cx={x} cy={y} r={6} fill="#ffc857" />
          ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { height: 200, borderRadius: 12, overflow: 'hidden', backgroundColor: '#e2efed' },
  camera: { backgroundColor: '#17302f' },
});
