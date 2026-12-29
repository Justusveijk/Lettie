import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { NAVY } from './config';
import { FOLD_TIME, Folding } from './Folding';

/**
 * Covers the app while it opens. The phone's own launch screen is plain navy without a logo; this one
 * takes over in the same colour and builds the logo once. It leaves when the logo is finished and the
 * first page is ready, whichever comes last.
 */
export function Opening({ ready, onLeave }: { ready: boolean; onLeave: () => void }) {
  const { width, height } = useWindowDimensions();
  const started = useRef(false);
  const [built, setBuilt] = useState(false);
  const [gone, setGone] = useState(false);
  const [clock] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(1));

  /** The navy is on the screen, so the launch screen can go without anyone seeing it. */
  const begin = useCallback(async () => {
    if (started.current) return;
    started.current = true;
    const still = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
    if (still) clock.setValue(1);
    await SplashScreen.hideAsync().catch(() => {});
    // `delay`: a moment of nothing first, and at the end the finished logo stays for a moment.
    const fold = Animated.timing(clock, { toValue: 1, duration: FOLD_TIME, delay: 250, easing: Easing.linear, useNativeDriver: true, isInteraction: false });
    Animated.sequence(still ? [Animated.delay(600)] : [fold, Animated.delay(350)]).start(() => setBuilt(true));
  }, [clock]);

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
      onLayout={begin}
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
