import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { NAVY } from './config';
import { OPENING_PAGE, OPENING_TIME } from './opening-page';

/** On a slow start the launch screen makes way after this time. Nothing shows: both are the same navy. */
const SLOW = 3000;
/** Should the opening never report that it is there, the app goes on without it. */
const GIVE_UP = 10000;

/**
 * Covers the app while it opens. The phone's own launch screen is plain navy without a logo; this one
 * takes over in the same colour and builds the logo once. It leaves when the logo is finished and the
 * first page is ready, whichever comes last.
 */
export function Opening({ ready, onLeave }: { ready: boolean; onLeave: () => void }) {
  const web = useRef<WebView<object>>(null);
  const started = useRef(false);
  const [built, setBuilt] = useState(false);
  const [gone, setGone] = useState(false);
  const [opacity] = useState(() => new Animated.Value(1));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** The opening has loaded, however late that is: only now can the logo start to build. */
  const begin = useCallback(async () => {
    if (started.current) return;
    started.current = true;
    const still = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
    await SplashScreen.hideAsync().catch(() => {});
    web.current?.injectJavaScript(`document.documentElement.classList.add('go');true;`);
    timer.current = setTimeout(() => setBuilt(true), still ? 600 : OPENING_TIME);
  }, []);

  useEffect(() => {
    const slow = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), SLOW);
    const giveUp = setTimeout(() => {
      if (!started.current) setBuilt(true);
    }, GIVE_UP);
    return () => {
      clearTimeout(slow);
      clearTimeout(giveUp);
      clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    if (!built || !ready) return;
    onLeave();
    Animated.timing(opacity, { toValue: 0, duration: 400, useNativeDriver: true }).start(() => setGone(true));
  }, [built, ready, onLeave, opacity]);

  if (gone) return null;
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { backgroundColor: NAVY, opacity }]}
      pointerEvents={built && ready ? 'none' : 'auto'}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <WebView<object>
        ref={web}
        source={{ html: OPENING_PAGE }}
        originWhitelist={['about:*']}
        style={{ flex: 1, backgroundColor: NAVY }}
        onLoadEnd={begin}
        scrollEnabled={false}
        contentInsetAdjustmentBehavior="never"
      />
    </Animated.View>
  );
}
