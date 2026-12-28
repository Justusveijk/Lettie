import * as WebBrowser from 'expo-web-browser';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DESK, LIME, NAVY, ORIGIN } from './config';

/**
 * The first screen on a new phone. Says before anything is sent who reads it: Apple (and the law)
 * want a clear yes before letters go to an AI of another company.
 */
export function Welcome({ onAgree }: { onAgree: () => void }) {
  return (
    <SafeAreaView style={s.page}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Image source={require('../assets/icon.png')} style={s.mark} accessible={false} />
        <Text style={s.title} accessibilityRole="header">
          Een brief of bericht? Lettie legt het uit.
        </Text>
        <Text style={s.text}>Maak een foto, of deel een schermafbeelding met Lettie. U leest in gewone taal wat het is, of het echt is, en wat u kunt doen.</Text>
        <View style={s.card}>
          <Text style={s.cardTitle}>Wie leest wat u stuurt?</Text>
          <Text style={s.text}>
            Lettie is een computerhulp met AI, geen mens. Wat u stuurt (foto’s, tekst en PDF’s) gaat naar Claude, de AI van het bedrijf
            Anthropic. Dat kan in de Verenigde Staten gebeuren. Anthropic gebruikt het niet om de AI te trainen, en wist het normaal binnen 30 dagen.
          </Text>
          <Text style={s.text}>Uw foto’s bewaren wij niet. Alles wissen kan altijd.</Text>
          <Text style={s.link} accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${ORIGIN}/privacy`)}>
            Lees de privacyverklaring
          </Text>
        </View>
      </ScrollView>
      <View style={s.bottom}>
        <Pressable style={({ pressed }) => [s.button, pressed && { opacity: 0.8 }]} onPress={onAgree} accessibilityRole="button">
          <Text style={s.buttonText}>Dat is goed, beginnen</Text>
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
