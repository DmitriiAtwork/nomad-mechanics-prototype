import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SessionProvider } from '@/lib/session';
import { T } from '@/ui/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="light" />
        <Stack screenOptions={{
          headerStyle: { backgroundColor: T.bg }, headerTintColor: T.ink, headerShadowVisible: false,
          contentStyle: { backgroundColor: T.bg }, headerTitleStyle: { fontWeight: '600' },
        }}>
          <Stack.Screen name="index" options={{ title: 'NOMAD MECHANICS' }} />
          <Stack.Screen name="rider/index" options={{ title: 'Мои заявки' }} />
          <Stack.Screen name="rider/new" options={{ title: 'SOS · выездной механик' }} />
          <Stack.Screen name="rider/sos/[id]" options={{ title: 'Заявка' }} />
          <Stack.Screen name="mechanic/index" options={{ title: 'Кабинет механика' }} />
        </Stack>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
