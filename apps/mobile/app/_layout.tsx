import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { copy } from '@nps/shared';
import { SessionProvider } from '../src/session';
import { colors, words } from '../src/ui';

export default function Layout() {
  return <SessionProvider><StatusBar style="dark" />
    <Stack screenOptions={{ headerTintColor: colors.ink, headerTitleStyle: { fontWeight: '800' }, headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ title: copy.product }} />
      <Stack.Screen name="new" options={{ title: copy.newRequest }} />
      <Stack.Screen name="requests/[id]" options={{ title: words.details }} />
    </Stack>
  </SessionProvider>;
}
