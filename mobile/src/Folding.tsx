import { useMemo, type ReactNode } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import { LIME, NAVY } from './config';

/**
 * The logo folding itself: the same movement as src/components/logo-fold.css on the website, drawn
 * with the phone's own views so it can start at once. It must stand on navy: the cut corner and the
 * gap are navy shapes on top of the paper. All measures are in units of the logo's 64-unit grid.
 *
 * It reads as paper through its creases: thin lines where it will fold, and flat sides that change tone
 * and spread a little as they stand up. No soft shadows, and no gap: every flap runs on under the paper
 * next to it, so there is always paper behind a crease. Nothing really turns in 3D, because tilted
 * pieces get ragged edges and hairlines between them on an iPhone.
 */
export const FOLD_TIME = 2400;

type Ease = [number, number, number, number];
/** A moment (0 to 100, like the percentages in the CSS), the value then, and how it moves on from there. */
type Key = [at: number, value: number, ease?: Ease];

const IN_OUT: Ease = [0.37, 0, 0.63, 1];
const MOVE: Ease = [0.45, 0, 0.25, 1];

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
    for (let step = 1; step < 24; step++) {
      inputRange.push((at + ((next[0] - at) * step) / 24) / 100);
      values.push(value + (next[1] - value) * bezier(ease, step / 24));
    }
  });
  return clock.interpolate({ inputRange, outputRange: values, extrapolate: 'clamp' });
}

type Track = ReturnType<typeof track>;
type Move = { x?: Track; y?: Track; skewX?: Deg; skewY?: Deg };
type Deg = ReturnType<typeof turn>;

/** One edge going round from `from` to `to`: a value for every angle, 0 (flat on the table) to PI (folded over). */
function round(clock: Animated.Value, from: number, to: number, value: (angle: number) => number) {
  const inputRange: number[] = [0];
  const outputRange: number[] = [value(0)];
  for (let i = 0; i <= 48; i++) {
    inputRange.push((from + ((to - from) * i) / 48) / 100);
    outputRange.push(value((Math.PI * i) / 48));
  }
  return clock.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
}

/**
 * How far the ends of an edge spread while it stands up towards you. Never exactly 0: the iPhone only
 * smooths the edges of shapes that are at least a little slanted.
 */
function turn(clock: Animated.Value, from: number, to: number, sign: 1 | -1) {
  const inputRange: number[] = [0];
  const outputRange: string[] = [`${sign * 0.01}deg`];
  for (let i = 0; i <= 48; i++) {
    inputRange.push((from + ((to - from) * i) / 48) / 100);
    outputRange.push(`${(sign * (Math.atan(SPREAD * Math.sin((Math.PI * i) / 48)) * 180)) / Math.PI + sign * 0.01}deg`);
  }
  return clock.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
}

const SPREAD = 0.24;
const PAPER = '#FFFFFF';
/** When the corner, the left edge and the bottom edge fold. */
const CORNER = [6, 22] as const;
const LEFT = [16, 45] as const;
const BOTTOM = [45, 74] as const;

export function Folding({ clock, unit: u }: { clock: Animated.Value; unit: number }) {
  const m = useMemo(() => {
    const t = (keys: Key[]) => track(clock, keys);
    const up = (angle: number) => Math.max(0, Math.cos(angle));
    const over = (angle: number) => Math.max(0, -Math.cos(angle));
    const edge = ([from, to]: readonly [number, number]) => {
      const half = (from + to) / 2;
      return {
        up: round(clock, from, to, up),
        over: round(clock, from, to, over),
        /** The side you see gets darker as it turns away, and its lime back gets lighter as it comes down. */
        shade: round(clock, from, to, (angle) => 0.16 * (1 - Math.cos(2 * Math.min(angle, Math.PI - angle)))),
        spread: turn(clock, from, to, 1),
        spreadBack: turn(clock, from, to, -1),
        /** 1 until the edge stands straight up, then 0, and the other way round. */
        before: t([[0, 1], [half, 1], [half + 0.01, 0], [100, 0]]),
        crease: t([[0, 0.3], [half - 3, 0.3], [half, 0], [100, 0]]),
      };
    };
    const [start] = BOTTOM;
    return {
      // The whole logo grows and moves to its place in one go, while it folds.
      stage: {
        opacity: t([[0, 0, IN_OUT], [10, 1], [100, 1]]),
        transformOrigin: [26.5 * u, 37.5 * u, 0],
        transform: [
          { translateX: t([[0, 5.5 * u, MOVE], [84, 0], [100, 0]]) },
          { translateY: t([[0, -4 * u, MOVE], [84, 0], [100, 0]]) },
          { scale: t([[0, 0.76, MOVE], [84, 1], [100, 1]]) },
        ],
      },
      left: edge(LEFT),
      bottom: edge(BOTTOM),
      // The paper draws back under the lime, just behind its edge. Its lower strip becomes a flap of its own.
      paperX: round(clock, ...LEFT, (angle) => 1 - (10 / 34) * over(angle)),
      paperY: round(clock, ...BOTTOM, (angle) => (46 - 10 * over(angle)) / 46),
      strip: t([[0, 1], [start, 1], [start + 0.01, 0], [100, 0]]),
      stripFlap: t([[0, 0], [start - 0.01, 0], [start, 1], [(start + BOTTOM[1]) / 2, 1], [(start + BOTTOM[1]) / 2 + 0.01, 0], [100, 0]]),
      limeCrease: t([[0, 0], [LEFT[1] - 5, 0], [LEFT[1], 0.3], [(start + BOTTOM[1]) / 2 - 3, 0.3], [(start + BOTTOM[1]) / 2, 0], [100, 0]]),
      corner: t([[0, 0], [CORNER[0], 0, IN_OUT], [CORNER[1], 1], [100, 1]]),
      cornerShade: t([[0, 0], [CORNER[0], 0, IN_OUT], [CORNER[1], 0.32], [100, 0.32]]),
      cornerCrease: t([[0, 0.3], [CORNER[1] - 4, 0.3], [CORNER[1], 0], [100, 0]]),
      gap: t([[0, 0], [68, 0, IN_OUT], [86, 1], [100, 1]]),
      done: t([[0, 0], [86, 0, IN_OUT], [96, 1], [100, 1]]),
    };
  }, [clock, u]);

  /** A flat shape that changes size or slants from one fixed point: `x` and `y` are that point on the logo's grid. */
  const piece = (left: number, top: number, width: number, height: number, color: string, x: number, y: number, by: Move, opacity?: Track) => (
    <Animated.View
      style={{
        position: 'absolute',
        left: left * u,
        top: top * u,
        width: width * u,
        height: height * u,
        backgroundColor: color,
        opacity,
        transformOrigin: [(x - left) * u, (y - top) * u, 0],
        transform: [{ scaleX: by.x ?? 1 }, { scaleY: by.y ?? 1 }, ...(by.skewX ? [{ skewX: by.skewX }] : []), ...(by.skewY ? [{ skewY: by.skewY }] : [])] as never,
      }}
    />
  );
  /** Pieces that lie over each other but share one see-through colour. */
  const together = (opacity: Track, children: ReactNode) => (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} needsOffscreenAlphaCompositing>
      {children}
    </Animated.View>
  );
  const { left: l, bottom: b } = m;

  return (
    <View style={{ width: 64 * u, height: 64 * u }}>
      <Animated.View style={[StyleSheet.absoluteFill, m.stage]}>
        {/* The left edge, in two halves that overlap in the middle. It runs on under the paper, so the fold can't open. */}
        {together(l.before, (
          <>
            {piece(4, 9, 13, 36, PAPER, 15, 9, { x: l.up, skewY: l.spread })}
            {piece(4, 30, 13, 36, PAPER, 15, 66, { x: l.up, skewY: l.spreadBack })}
            {together(l.shade, (
              <>
                {piece(2, 7, 15, 38, NAVY, 15, 9, { x: l.up, skewY: l.spread })}
                {piece(2, 30, 15, 38, NAVY, 15, 66, { x: l.up, skewY: l.spreadBack })}
              </>
            ))}
            {piece(4, 54.75, 11, 0.5, NAVY, 15, 55, { x: l.up }, b.crease)}
          </>
        ))}
        {/* The bottom edge, the same way: white, with the lime of the first fold at its left. */}
        {together(m.stripFlap, (
          <>
            {piece(17, 53, 23, 13, PAPER, 15, 55, { y: b.up, skewX: b.spreadBack })}
            {piece(26, 53, 23, 13, PAPER, 49, 55, { y: b.up, skewX: b.spread })}
            {piece(15, 53, 11, 13, LIME, 15, 55, { y: b.up, skewX: b.spreadBack })}
            {together(b.shade, (
              <>
                {piece(13, 53, 27, 15, NAVY, 15, 55, { y: b.up, skewX: b.spreadBack })}
                {piece(26, 53, 25, 15, NAVY, 49, 55, { y: b.up, skewX: b.spread })}
              </>
            ))}
          </>
        ))}
        {piece(15, 50, 34, 16, PAPER, 49, 50, { x: m.paperX }, m.strip)}
        {piece(15, 9, 34, 46, PAPER, 49, 9, { x: m.paperX, y: m.paperY })}
        {/* The corner turns away and is gone. */}
        <Animated.View style={[corner(37, 9, 12), { opacity: m.cornerShade }]} />
        {/* Reaching well past the paper's edges; it grows out of the paper's own corner. */}
        <Animated.View style={[corner(33, 5, 20), { transformOrigin: [16 * u, 4 * u, 0], transform: [{ scale: m.corner }] }]} />
        {/* The creases, there from the start. */}
        <Animated.View
          style={{ position: 'absolute', left: 34.5 * u, top: 14.75 * u, width: 17 * u, height: 0.5 * u, backgroundColor: NAVY, opacity: m.cornerCrease, transform: [{ rotate: '45deg' }] }}
        />
        {piece(14.75, 9, 0.5, 57, NAVY, 15, 9, {}, l.crease)}
        {piece(15, 54.75, 34, 0.5, NAVY, 15, 55, {}, b.crease)}
        {/* The gap lies under the lime, so no white shows between them. */}
        {piece(25, 8, 4, 37, NAVY, 25, 8, { x: m.gap })}
        {piece(25, 41, 25, 4, NAVY, 25, 45, { y: m.gap })}
        {/* The lime back of the left edge. */}
        {piece(15, 9, 11, 36, LIME, 15, 9, { x: l.over, skewY: l.spreadBack })}
        {piece(15, 30, 11, 25, LIME, 15, 55, { x: l.over, skewY: l.spread })}
        {together(m.strip, piece(15, 30, 11, 36, LIME, 15, 66, { x: l.over, skewY: l.spread }))}
        {together(l.shade, (
          <>
            {piece(14, 7, 12.3, 38, NAVY, 15, 9, { x: l.over, skewY: l.spreadBack })}
            {piece(14, 30, 12.3, 38, NAVY, 15, 66, { x: l.over, skewY: l.spread })}
          </>
        ))}
        {piece(15, 54.75, 11, 0.5, NAVY, 15, 55, {}, m.limeCrease)}
        {/* The lime back of the bottom edge. */}
        {piece(15, 44, 22, 11, LIME, 15, 55, { y: b.over, skewX: b.spread })}
        {piece(27, 44, 22, 11, LIME, 49, 55, { y: b.over, skewX: b.spreadBack })}
        {together(b.shade, (
          <>
            {piece(13, 43.7, 24, 12.3, NAVY, 15, 55, { y: b.over, skewX: b.spread })}
            {piece(27, 43.7, 24, 12.3, NAVY, 49, 55, { y: b.over, skewX: b.spreadBack })}
          </>
        ))}
      </Animated.View>
      {/* The real logo takes over at the end, with its rounded corners. */}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: NAVY, opacity: m.done }]}>
        <Image source={require('../assets/mark.png')} style={{ width: 64 * u, height: 64 * u }} fadeDuration={0} />
      </Animated.View>
    </View>
  );

  /** A navy triangle in the top right of a square. */
  function corner(left: number, top: number, size: number) {
    return {
      position: 'absolute' as const,
      left: left * u,
      top: top * u,
      width: 0,
      height: 0,
      borderTopWidth: size * u,
      borderLeftWidth: size * u,
      borderTopColor: NAVY,
      borderLeftColor: 'transparent',
    };
  }
}
