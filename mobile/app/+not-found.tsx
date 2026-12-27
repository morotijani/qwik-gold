import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, Fonts } from '../src/theme';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Not Found' }} />
      <View style={styles.container}>
        <Text style={styles.title}>This screen doesn&apos;t exist.</Text>
        <Link href="/(tabs)" style={styles.link}>
          <Text style={styles.linkText}>Return to Qwik Gold</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: Colors.bgMain,
  },
  title: {
    fontFamily: Fonts.displaySemi,
    fontSize: 18,
    color: Colors.textMain,
  },
  link: {
    marginTop: 14,
    paddingVertical: 10,
  },
  linkText: {
    fontFamily: Fonts.semi,
    fontSize: 14.5,
    color: Colors.primary,
  },
});
