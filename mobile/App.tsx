import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { useIncomingShare } from 'expo-sharing';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StatusBar as PhoneStatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { answer, BEFORE_PAGE, parseMessage, send } from './src/bridge';
import { HOME, isAppPage, PAPER, USER_AGENT } from './src/config';
import { Offline } from './src/Offline';
import { Opening } from './src/Opening';
import { readShared, type Shared } from './src/shared';
import { Welcome } from './src/Welcome';

SplashScreen.preventAutoHideAsync().catch(() => {});
// Before anything is drawn, so the clock is not dark on the navy for longer than needed.
PhoneStatusBar.setBarStyle('light-content');

/** Raise the number when the text on the welcome screen changes in a way people must agree to again. */
const AGREED = 'lettie-agreed-1';
const NOTHING: Shared = { text: '', files: [] };

/** Family links ("Mark heeft Lettie voor u geregeld") open here when the app is installed. */
const isFamilyLink = (url: string) => url.startsWith(`${HOME}/welkom`) || url.startsWith(`${HOME}/link`);

export default function App() {
  const [agreed, setAgreed] = useState<boolean | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [settled, setSettled] = useState(false);
  const [welcomed, setWelcomed] = useState(false);
  const [opening, setOpening] = useState(true);
  const onSettled = useCallback(() => setSettled(true), []);
  const onLoaded = useCallback(() => setLoaded(true), []);
  const onLeave = useCallback(() => setOpening(false), []);

  useEffect(() => {
    AsyncStorage.getItem(AGREED)
      .then((v) => setAgreed(!!v))
      .catch(() => setAgreed(false));
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style={opening ? 'light' : 'dark'} />
      {agreed && <Lettie onSettled={onSettled} onLoaded={onLoaded} />}
      {/* Stays on top after the yes until the first page is there, so nobody looks at an empty screen. */}
      {(agreed === false || (welcomed && !loaded)) && (
        <View style={StyleSheet.absoluteFill}>
          <Welcome
            busy={!!agreed}
            onAgree={() => {
              AsyncStorage.setItem(AGREED, new Date().toISOString()).catch(() => {});
              setWelcomed(true);
              setAgreed(true);
            }}
          />
        </View>
      )}
      <Opening settled={agreed === false || settled} ready={agreed === false || loaded} onLeave={onLeave} />
    </SafeAreaProvider>
  );
}

/** onSettled: the first page is on its way. onLoaded: the first page is there, or the screen that says it can't be reached. */
function Lettie({ onSettled, onLoaded }: { onSettled: () => void; onLoaded: () => void }) {
  const web = useRef<WebView<object>>(null);
  const [start, setStart] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const page = useRef('');
  /** Goes up at every full load, so an answer never lands in a page that didn't ask for it. */
  const loads = useRef(0);
  const shared = useRef<Shared>(NOTHING);

  const go = useCallback((url: string) => web.current?.injectJavaScript(`location.href=${JSON.stringify(url)};true;`), []);

  /** Puts files or text on the question screen, and goes there first if needed. The screen asks for them itself. */
  const deliver = useCallback(
    (what: Shared) => {
      shared.current = what;
      if (page.current === HOME) web.current?.injectJavaScript(send('lettie:shared'));
      else if (page.current) go(HOME);
    },
    [go],
  );

  // ---- a family link, at the start or later ----
  useEffect(() => {
    Linking.getInitialURL()
      .then((url) => setStart(url && isFamilyLink(url) ? url : HOME))
      .catch(() => setStart(HOME));
    const sub = Linking.addEventListener('url', ({ url }) => {
      if (isFamilyLink(url)) go(url);
    });
    return () => sub.remove();
  }, [go]);

  // ---- the back button of an Android phone goes back a page, and leaves the app on the first ----
  const canGoBack = useRef(false);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack.current) return false;
      web.current?.goBack();
      return true;
    });
    return () => sub.remove();
  }, []);

  // ---- a tap on a reminder ----
  const tapped = Notifications.useLastNotificationResponse();
  const tappedId = tapped?.notification.request.identifier;
  useEffect(() => {
    if (!tappedId) return;
    const url = `${HOME}/herinneringen`;
    if (page.current) go(url);
    else setStart(url);
    Notifications.clearLastNotificationResponse();
  }, [tappedId, go]);

  // ---- something sent to Lettie from another app ----
  const { resolvedSharedPayloads, clearSharedPayloads } = useIncomingShare();
  useEffect(() => {
    if (!resolvedSharedPayloads.length) return;
    readShared(resolvedSharedPayloads)
      .then((what) => {
        clearSharedPayloads();
        if (what.text || what.files.length) deliver(what);
      })
      .catch(() => clearSharedPayloads());
  }, [resolvedSharedPayloads, clearSharedPayloads, deliver]);

  // ---- the page asks something of the phone ----
  const openOutside = useCallback((url: string) => {
    const opened = /^https?:/.test(url) && !/^https:\/\/(wa\.me|apps\.apple\.com|play\.google\.com)\//.test(url) ? WebBrowser.openBrowserAsync(url) : Linking.openURL(url);
    opened.catch(() => {});
  }, []);

  async function onMessage(e: WebViewMessageEvent) {
    if (!isAppPage(e.nativeEvent.url)) return;
    const message = parseMessage(e.nativeEvent.data);
    if (!message) return;
    const load = loads.current;
    let reply: { id: string; result?: unknown; error?: string };
    try {
      const result = await answer(message, {
        takeShared: () => {
          const what = shared.current;
          shared.current = NOTHING;
          return what;
        },
        open: openOutside,
      });
      // An old iPhone can throw the page away while the scanner is open. The pages are not lost.
      if (message.call === 'scan' && load !== loads.current) return deliver({ text: '', files: result as Shared['files'] });
      reply = { id: message.id, result };
    } catch (err) {
      reply = { id: message.id, error: String((err as Error)?.message ?? err) };
    }
    if (load === loads.current) web.current?.injectJavaScript(send('lettie:answer', reply));
  }

  const retry = () => {
    setFailed(false);
    web.current?.reload();
  };
  const fail = () => {
    setFailed(true);
    onLoaded();
  };

  if (!start) return null;
  return (
    <SafeAreaView style={s.page}>
      <View style={s.page}>
        <WebView<object>
          ref={web}
          source={{ uri: start }}
          style={s.page}
          applicationNameForUserAgent={USER_AGENT}
          injectedJavaScriptBeforeContentLoaded={BEFORE_PAGE}
          onMessage={onMessage}
          onShouldStartLoadWithRequest={(r) => {
            if (isAppPage(r.url) || r.url === 'about:blank') return true;
            if (r.isTopFrame !== false) openOutside(r.url);
            return false;
          }}
          onLoadStart={() => {
            loads.current += 1;
            onSettled();
          }}
          onLoadEnd={onLoaded}
          onNavigationStateChange={(n) => {
            canGoBack.current = n.canGoBack;
            page.current = n.url.split(/[?#]/)[0].replace(/\/$/, '');
          }}
          onError={fail}
          onHttpError={(e) => {
            if (e.nativeEvent.statusCode >= 500 && isAppPage(e.nativeEvent.url)) fail();
          }}
          onContentProcessDidTerminate={() => web.current?.reload()}
          onRenderProcessGone={() => web.current?.reload()}
          allowsBackForwardNavigationGestures
          allowsInlineMediaPlayback
          setSupportMultipleWindows={false}
          mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
          contentInsetAdjustmentBehavior="never"
          decelerationRate="normal"
        />
        {failed && <Offline onRetry={retry} />}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({ page: { flex: 1, backgroundColor: PAPER } });
