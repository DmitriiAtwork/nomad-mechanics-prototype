import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View } from 'react-native';

import { SessionProvider, useSession } from '@/lib/session';
import { AndroidSystemBars } from '@/ui/SystemBars';
import { T } from '@/ui/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="light" />
        <AndroidSystemBars />
        <Ready>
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
        </Ready>
      </SessionProvider>
    </SafeAreaProvider>
  );
}

// Экраны открываются только после восстановления сессии (токен, аккаунт, владелец черновиков):
// иначе прямой переход/перезапуск успевал сделать запрос без токена и показать ложное «Сессия истекла».
function Ready({ children }: { children: React.ReactNode }) {
  const S = useSession();
  return S.ready ? <>{children}</> : <View style={{ flex: 1, backgroundColor: T.bg }} />;
}
