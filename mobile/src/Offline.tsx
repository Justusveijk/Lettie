import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DESK, LIME, NAVY } from './config';

export function Offline({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={s.page}>
      <Text style={s.title} accessibilityRole="header">
        Geen verbinding
      </Text>
      <Text style={s.text}>Lettie kan nu niet laden. Kijk of wifi of mobiel internet aan staat.</Text>
      <Pressable style={s.button} onPress={onRetry} accessibilityRole="button">
        <Text style={s.buttonText}>Probeer opnieuw</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  page: { ...StyleSheet.absoluteFill, backgroundColor: DESK, padding: 28, gap: 16, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 28, fontWeight: '800', color: NAVY },
  text: { fontSize: 19, lineHeight: 28, color: '#121A3A', textAlign: 'center', maxWidth: 440 },
  button: { backgroundColor: LIME, borderRadius: 999, paddingVertical: 16, paddingHorizontal: 28 },
  buttonText: { fontSize: 19, fontWeight: '700', color: NAVY },
});
