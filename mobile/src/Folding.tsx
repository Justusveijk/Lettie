import { useMemo } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import { LIME, NAVY } from './config';

/**
 * The logo folding itself: the same movement as src/components/logo-fold.css on the website, drawn
 * with the phone's own views so it can start at once. It must stand on navy: the cut corner and the
 * gap are navy shapes on top of the paper. All measures are in units of the logo's 64-unit grid.
 *
 * No creases: a fold is one flat shape getting smaller and the next one growing over it, never two
 * pieces side by side. Pieces that touch show a hairline where they meet, and pieces that tilt get
 * ragged edges on an iPhone. So nothing here turns, and what comes next always overlaps what it covers.
 */
export const FOLD_TIME = 2100;

type Ease = [number, number, number, number];
/** A moment (0 to 100, like the percentages in the CSS), the value then, and how it moves on from there. */
type Key = [at: number, value: number, ease?: Ease];

const IN_OUT: Ease = [0.42, 0, 0.58, 1];
/** An edge folding away: slow at first. Its back landing on the paper: slow at the end. */
const LEAVE: Ease = [0.6, 0, 0.95, 0.55];
const LAND: Ease = [0.05, 0.5, 0.3, 1];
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
function track(clock: Animated.Value, keys: Key[]) {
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
  return clock.interpolate({ inputRange, outputRange: values, extrapolate: 'clamp' });
}

type Track = ReturnType<typeof track>;

export function Folding({ clock, unit: u }: { clock: Animated.Value; unit: number }) {
  const m = useMemo(() => {
    const t = (keys: Key[]) => track(clock, keys);
    /** The whole logo: comes in small from below, and grows to its own size while it folds. */
    const stage = (start: number, small: number, end: number): Key[] => [[0, start, [0.2, 0.9, 0.3, 1.2]], [16, small], [28, small, [0.5, 0, 0.3, 1]], [76, end], [100, end]];
    return {
      stage: {
        opacity: t([[0, 0], [6, 1], [100, 1]]),
        transform: [{ translateX: t(stage(3.3 * u, 4.4 * u, 0)) }, { translateY: t(stage(8.2 * u, -4.4 * u, 0)) }, { scale: t(stage(0.6, 0.8, 1)) }],
      },
      // The paper follows each fold, and then draws back under the lime a moment after it.
      paperX: t([[0, 1], [26, 1, LEAVE], [38, 34 / 45], [39.5, 34 / 45, LAND], [50, 24 / 45], [100, 24 / 45]]),
      paperY: t([[0, 1], [50, 1, LEAVE], [62, 46 / 57], [63.5, 46 / 57, LAND], [75, 36 / 57], [100, 36 / 57]]),
      corner: t([[0, 0], [16, 0, IN_OUT], [28, 1], [100, 1]]),
      leftX: t([[0, 0], [38, 0, LAND], [50, 1], [100, 1]]),
      leftY: t([[0, 1], [50, 1, LEAVE], [62, 46 / 57], [100, 46 / 57]]),
      bottomY: t([[0, 0], [62, 0, LAND], [75, 1], [100, 1]]),
      gap: t([[0, 0], [77, 0, GAP], [90, 1], [100, 1]]),
      done: t([[0, 0], [90, 0], [96, 1], [100, 1]]),
    };
  }, [clock, u]);

  /** A flat shape that gets smaller or bigger from one fixed point: `x` and `y` are 0 (left, top) to 1 (right, bottom). */
  const piece = (left: number, top: number, width: number, height: number, color: string, x: number, y: number, by: { x?: Track; y?: Track }) => (
    <Animated.View
      style={{
        position: 'absolute',
        left: left * u,
        top: top * u,
        width: width * u,
        height: height * u,
        backgroundColor: color,
        transformOrigin: [x * width * u, y * height * u, 0],
        transform: [{ scaleX: by.x ?? 1 }, { scaleY: by.y ?? 1 }],
      }}
    />
  );

  return (
    <View style={{ width: 64 * u, height: 64 * u }}>
      <Animated.View style={[StyleSheet.absoluteFill, m.stage]}>
        {piece(4, 9, 45, 57, '#FFFFFF', 1, 0, { x: m.paperX, y: m.paperY })}
        {/* The cut corner, reaching well past the paper's edges; it grows out of the paper's own corner. */}
        <Animated.View
          style={{
            position: 'absolute',
            left: 33 * u,
            top: 5 * u,
            width: 0,
            height: 0,
            borderTopWidth: 20 * u,
            borderLeftWidth: 20 * u,
            borderTopColor: NAVY,
            borderLeftColor: 'transparent',
            transformOrigin: [16 * u, 4 * u, 0],
            transform: [{ scale: m.corner }],
          }}
        />
        {/* The gap lies under the lime, so no white shows between them. */}
        {piece(25, 8, 4, 37, NAVY, 0, 0, { x: m.gap })}
        {piece(25, 41, 25, 4, NAVY, 0, 1, { y: m.gap })}
        {piece(15, 9, 11, 57, LIME, 0, 0, { x: m.leftX, y: m.leftY })}
        {piece(20, 44, 29, 11, LIME, 0, 1, { y: m.bottomY })}
      </Animated.View>
      {/* The real logo takes over at the end, with its rounded corners. */}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: NAVY, opacity: m.done }]}>
        <Image source={require('../assets/mark.png')} style={{ width: 64 * u, height: 64 * u }} fadeDuration={0} />
      </Animated.View>
    </View>
  );
}
