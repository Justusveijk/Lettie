import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { NAVY } from './config';
import { FOLD_TIME, Folding } from './Folding';

/** Starts the logo anyway after this time (milliseconds). */
const TOO_LONG = 1500;

/**
 * Covers the app while it opens. The phone's own launch screen is plain navy without a logo; this one
 * takes over in the same colour and builds the logo once. It leaves when the logo is finished and the
 * first page is ready, whichever comes last.
 *
 * settled: what lies under it has been set up. That keeps the phone busy for a moment, and a logo that
 * is already moving would lose its first part.
 */
export function Opening({ settled, ready, onLeave }: { settled: boolean; ready: boolean; onLeave: () => void }) {
  const { width, height } = useWindowDimensions();
  const [shown, setShown] = useState(false);
  const [late, setLate] = useState(false);
  const [built, setBuilt] = useState(false);
  const [gone, setGone] = useState(false);
  const [clock] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(1));

  /** The navy is on the screen, so the launch screen can go without anyone seeing it. */
  useEffect(() => {
    if (!shown) return;
    SplashScreen.hideAsync().catch(() => {});
    const timer = setTimeout(() => setLate(true), TOO_LONG);
    return () => clearTimeout(timer);
  }, [shown]);

  const go = shown && (settled || late);
  useEffect(() => {
    if (!go) return;
    let run: Animated.CompositeAnimation | undefined;
    let left = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((still) => {
        if (left) return;
        if (still) clock.setValue(1);
        // `delay`: a moment of nothing first, and at the end the finished logo stays for a moment.
        const fold = Animated.timing(clock, { toValue: 1, duration: FOLD_TIME, delay: 200, easing: Easing.linear, useNativeDriver: true, isInteraction: false });
        run = Animated.sequence(still ? [Animated.delay(600)] : [fold, Animated.delay(350)]);
        run.start(({ finished }) => finished && setBuilt(true));
      });
    return () => {
      left = true;
      run?.stop();
    };
  }, [go, clock]);

  useEffect(() => {
    if (!built || !ready) return;
    onLeave();
    Animated.timing(opacity, { toValue: 0, duration: 400, useNativeDriver: true, isInteraction: false }).start(() => setGone(true));
  }, [built, ready, onLeave, opacity]);

  if (gone) return null;
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { backgroundColor: NAVY, opacity }]}
      pointerEvents={built && ready ? 'none' : 'auto'}
      onLayout={() => setShown(true)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={s.middle}>
        <Folding clock={clock} unit={Math.min(width, height) < 600 ? 3 : 4} />
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({ middle: { flex: 1, alignItems: 'center', justifyContent: 'center' } });
