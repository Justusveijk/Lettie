import * as WebBrowser from 'expo-web-browser';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DESK, LIME, NAVY, ORIGIN } from './config';
import { say } from './lang';

/**
 * The first screen on a new phone. Says before anything is sent who reads it: Apple (and the law)
 * want a clear yes before letters go to an AI of another company.
 */
export function Welcome({ busy, onAgree }: { busy: boolean; onAgree: () => void }) {
  return (
    <SafeAreaView style={s.page}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Image source={require('../assets/icon.png')} style={s.mark} accessible={false} />
        <Text style={s.title} accessibilityRole="header">
          {say('Een brief of bericht? Lettie legt het uit.', 'A letter or a message? Lettie explains it.')}
        </Text>
        <Text style={s.text}>
          {say(
            'Maak een foto, of deel een schermafbeelding met Lettie. U leest in gewone taal wat het is, of het echt is, en wat u kunt doen.',
            'Take a photo, or share a screenshot with Lettie. You read in plain words what it is, whether there are signs of a scam, and what you can do.',
          )}
        </Text>
        <View style={s.card}>
          <Text style={s.cardTitle}>{say('Wie leest wat u stuurt?', 'Who reads what you send?')}</Text>
          <Text style={s.text}>
            {say(
              'Lettie is een computerhulp met AI, geen mens. Wat u stuurt (foto’s, tekst en PDF’s) gaat naar Claude, de AI van het bedrijf Anthropic. Dat kan in de Verenigde Staten gebeuren. Anthropic gebruikt het niet om de AI te trainen, en wist het normaal binnen 30 dagen.',
              'Lettie is a computer helper that uses AI, not a person. What you send (photos, text and PDFs) goes to Claude, the AI of the company Anthropic. This may happen in the United States. Anthropic doesn’t use it to train the AI, and normally deletes it within 30 days.',
            )}
          </Text>
          <Text style={s.text}>{say('Uw foto’s bewaren wij niet. Alles wissen kan altijd.', 'We don’t keep your photos. You can delete everything at any time.')}</Text>
          <Text style={s.link} accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${ORIGIN}${say('/privacy', '/en/privacy')}`)}>
            {say('Lees de privacyverklaring', 'Read the privacy statement')}
          </Text>
        </View>
      </ScrollView>
      <View style={s.bottom}>
        <Pressable style={({ pressed }) => [s.button, (pressed || busy) && { opacity: 0.8 }]} onPress={onAgree} disabled={busy} accessibilityRole="button" accessibilityState={{ busy }}>
          <Text style={s.buttonText}>{busy ? say('Even geduld…', 'One moment…') : say('Dat is goed, beginnen', 'That’s fine, start')}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: DESK },
  scroll: { padding: 24, gap: 16, maxWidth: 640, width: '100%', alignSelf: 'center' },
  mark: { width: 76, height: 76, borderRadius: 18 },
  title: { fontSize: 32, lineHeight: 38, fontWeight: '800', color: NAVY },
  text: { fontSize: 19, lineHeight: 28, color: '#121A3A' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 20, gap: 12 },
  cardTitle: { fontSize: 21, fontWeight: '700', color: NAVY },
  link: { fontSize: 19, color: NAVY, textDecorationLine: 'underline', paddingVertical: 8 },
  bottom: { padding: 20, maxWidth: 640, width: '100%', alignSelf: 'center' },
  button: { backgroundColor: LIME, borderRadius: 999, paddingVertical: 18, alignItems: 'center' },
  buttonText: { fontSize: 20, fontWeight: '700', color: NAVY },
});
