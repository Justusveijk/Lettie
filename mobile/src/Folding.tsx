import { type ReactNode, useMemo } from 'react';
import { Animated, Image, StyleSheet, View, type ViewStyle } from 'react-native';
import { LIME, NAVY } from './config';

/**
 * The logo folding itself: the same movement as src/components/logo-fold.css on the website, drawn
 * with the phone's own views so it can start at once. It must stand on navy: the cut corner and the
 * gap are navy shapes on top of the paper. All measures are in units of the logo's 64-unit grid.
 */
export const FOLD_TIME = 2100;

type Ease = [number, number, number, number];
/** A moment (0 to 100, like the percentages in the CSS), the value then, and how it moves on from there. */
type Key = [at: number, value: number, ease?: Ease];

const IN_OUT: Ease = [0.42, 0, 0.58, 1];
const LEAVE: Ease = [0.5, 0, 0.9, 0.6];
const LAND: Ease = [0.1, 0.4, 0.4, 1];
const GAP: Ease = [0.2, 0.8, 0.3, 1];

/** CSS cubic-bezier. */
function bezier([x1, y1, x2, y2]: Ease, x: number): number {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2;
    if (at(x1, x2, mid) < x) low = mid;
    else high = mid;
  }
  return at(y1, y2, low);
}

/** One clock runs everything, so a curve is written out as short straight pieces. */
function track(clock: Animated.Value, keys: Key[], unit?: string) {
  const inputRange: number[] = [];
  const values: number[] = [];
  keys.forEach(([at, value, ease], i) => {
    inputRange.push(at / 100);
    values.push(value);
    const next = keys[i + 1];
    if (!ease || !next) return;
    for (let step = 1; step < 12; step++) {
      inputRange.push((at + ((next[0] - at) * step) / 12) / 100);
      values.push(value + (next[1] - value) * bezier(ease, step / 12));
    }
  });
  const rule = { inputRange, extrapolate: 'clamp' as const };
  return unit ? clock.interpolate({ ...rule, outputRange: values.map((v) => `${v}${unit}`) }) : clock.interpolate({ ...rule, outputRange: values });
}

export function Folding({ clock, unit: u }: { clock: Animated.Value; unit: number }) {
  const m = useMemo(() => {
    const t = (keys: Key[], unit?: string) => track(clock, keys, unit);
    const until = (at: number) => t([[0, 1], [at, 1], [at + 0.1, 0], [100, 0]]);
    const from = (at: number) => t([[0, 0], [at, 0], [at + 0.1, 1], [100, 1]]);
    const between = (a: number, b: number) => t([[0, 0], [a, 0], [a + 0.1, 1], [b, 1], [b + 0.1, 0], [100, 0]]);
    /** The whole logo: comes in small from below, and grows to its own size while it folds. */
    const stage = (start: number, small: number, end: number): Key[] => [[0, start, [0.2, 0.9, 0.3, 1.2]], [16, small], [28, small, [0.5, 0, 0.3, 1]], [76, end], [100, end]];
    return {
      until,
      from,
      between,
      stage: {
        opacity: t([[0, 0], [6, 1], [100, 1]]),
        transform: [{ translateX: t(stage(3.3 * u, 4.4 * u, 0)) }, { translateY: t(stage(8.2 * u, -4.4 * u, 0)) }, { scale: t(stage(0.6, 0.8, 1)) }],
      },
      corner: { turn: t([[0, 0], [16, 0, IN_OUT], [28, 90], [100, 90]], 'deg'), shade: t([[0, 0], [16, 0, IN_OUT], [28, 0.2], [100, 0.2]]) },
      leftOut: { turn: t([[0, 0], [26, 0, LEAVE], [38, 90], [100, 90]], 'deg'), shade: t([[0, 0], [26, 0, LEAVE], [38, 0.18], [100, 0.18]]) },
      leftIn: { turn: t([[0, -90], [38.1, -90, LAND], [50, 0], [100, 0]], 'deg'), shade: t([[0, 0.2], [38.1, 0.2, LAND], [50, 0], [100, 0]]) },
      bottomOut: { turn: t([[0, 0], [50.1, 0, LEAVE], [62, 90], [100, 90]], 'deg'), shade: t([[0, 0], [50.1, 0, LEAVE], [62, 0.18], [100, 0.18]]) },
      bottomIn: { turn: t([[0, -90], [62.1, -90, LAND], [75, 0], [100, 0]], 'deg'), shade: t([[0, 0.2], [62.1, 0.2, LAND], [75, 0], [100, 0]]) },
      gap: t([[0, 0], [77, 0, GAP], [90, 1], [100, 1]]),
      done: t([[0, 0], [90, 0], [96, 1], [100, 1]]),
    };
  }, [clock, u]);

  const box = (left: number, top: number, width: number, height: number, backgroundColor?: string): ViewStyle => ({
    position: 'absolute',
    left: left * u,
    top: top * u,
    width: width * u,
    height: height * u,
    backgroundColor,
  });
  /** The triangle that is cut off the paper's top right corner; `more` lets it reach past the paper's edges. */
  const corner = (color: string, more = 0): ViewStyle => ({
    position: 'absolute',
    left: (37 - more) * u,
    top: (9 - more) * u,
    width: 0,
    height: 0,
    borderTopWidth: (12 + 2 * more) * u,
    borderLeftWidth: (12 + 2 * more) * u,
    borderTopColor: color,
    borderLeftColor: 'transparent',
  });
  const shade = (opacity: ReturnType<typeof track>) => <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity }]} />;
  /** Turns around one of its own edges: `x` and `y` say how far that edge is from the middle. */
  const hinge = (turn: { rotateX: ReturnType<typeof track> } | { rotateY: ReturnType<typeof track> }, x: number, y: number) => ({
    transform: [{ translateX: x * u }, { translateY: y * u }, { perspective: 60 * u }, turn, { translateX: -x * u }, { translateY: -y * u }],
  });
  const paper = (at: ViewStyle, opacity: ReturnType<typeof track> | number, cut: boolean): ReactNode => (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
      <View style={at} />
      {cut && <View style={corner(NAVY, 1)} />}
    </Animated.View>
  );
  /**
   * A turning part gets a flat layer of its own. The iPhone sorts neighbours by depth, so a part that
   * turns away would otherwise vanish behind the paper that lies under it.
   */
  const layer = (opacity: ReturnType<typeof track>, part: ReactNode, shadow?: ReactNode): ReactNode => (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
      <View collapsable={false} style={StyleSheet.absoluteFill}>
        {part}
      </View>
      {shadow && (
        <View collapsable={false} style={StyleSheet.absoluteFill}>
          {shadow}
        </View>
      )}
    </Animated.View>
  );
  const flap = { transform: [{ perspective: 90 * u }, { rotateZ: '45deg' }, { rotateX: m.corner.turn }, { rotateZ: '-45deg' }] };

  return (
    <View style={{ width: 64 * u, height: 64 * u }}>
      <Animated.View style={[StyleSheet.absoluteFill, m.stage]}>
        {paper(box(15, 9, 34, 46, '#FFFFFF'), 1, true)}
        {paper(box(15, 9, 34, 57, '#FFFFFF'), m.until(50), true)}
        {paper(box(4, 9, 45, 57, '#FFFFFF'), m.until(26), true)}
        {paper(box(4, 9, 45, 57, '#FFFFFF'), m.until(16), false)}

        {layer(
          m.between(16, 28),
          <Animated.View style={[corner('#FFFFFF'), flap]} />,
          <Animated.View style={[corner('#000000'), flap, { opacity: m.corner.shade }]} />,
        )}
        {layer(m.between(26, 38), <Animated.View style={[box(4, 9, 11.1, 57, '#FFFFFF'), hinge({ rotateY: m.leftOut.turn }, 5.55, 0)]}>{shade(m.leftOut.shade)}</Animated.View>)}
        {layer(
          m.between(50, 62),
          <Animated.View style={[box(15, 54.9, 34, 11.1, '#FFFFFF'), hinge({ rotateX: m.bottomOut.turn }, 0, -5.55)]}>
            <View style={box(0, 0, 11, 11.1, LIME)} />
            {shade(m.bottomOut.shade)}
          </Animated.View>,
        )}
        {layer(m.between(38, 50), <Animated.View style={[box(15, 9, 11, 57, LIME), hinge({ rotateY: m.leftIn.turn }, -5.5, 0)]}>{shade(m.leftIn.shade)}</Animated.View>)}
        <Animated.View style={[box(15, 9, 11, 46, LIME), { opacity: m.from(50) }]} />
        {layer(m.from(62), <Animated.View style={[box(15, 44, 34, 11, LIME), hinge({ rotateX: m.bottomIn.turn }, 0, 5.5)]}>{shade(m.bottomIn.shade)}</Animated.View>)}

        <Animated.View style={[box(26, 8, 3, 36, NAVY), { transform: [{ translateX: -1.5 * u }, { scaleX: m.gap }, { translateX: 1.5 * u }] }]} />
        <Animated.View style={[box(26, 41, 24, 3, NAVY), { transform: [{ translateY: 1.5 * u }, { scaleY: m.gap }, { translateY: -1.5 * u }] }]} />
      </Animated.View>
      {/* The real logo takes over at the end, with its rounded corners. */}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: NAVY, opacity: m.done }]}>
        <Image source={require('../assets/mark.png')} style={{ width: 64 * u, height: 64 * u }} fadeDuration={0} />
      </Animated.View>
    </View>
  );
}
