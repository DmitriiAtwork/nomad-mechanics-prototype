import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View } from 'react-native';

import { MapStateProvider } from '@/lib/mapstate';
import { NotifyProvider } from '@/lib/notify';
import { OfflineProvider } from '@/lib/offline';
import { SessionProvider, useSession } from '@/lib/session';
import { FirstRunTeaser } from '@/ui/FirstRunTeaser';
import { AndroidSystemBars } from '@/ui/SystemBars';
import { T } from '@/ui/theme';

// #22: системный экран запуска (знак на #080808) держится, пока не решено, показывать ли микротизер,
// и пока не восстановлена сессия; страховка — не дольше SPLASH_MAX_MS.
SplashScreen.preventAutoHideAsync().catch(() => {});
const SPLASH_MAX_MS = 3000;
setTimeout(() => { try { SplashScreen.hide(); } catch { /* уже скрыт */ } }, SPLASH_MAX_MS);

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="light" />
        <AndroidSystemBars />
        <Ready>
        <MapStateProvider>
        <OfflineProvider>
        <NotifyProvider>
        <Stack screenOptions={{
          headerStyle: { backgroundColor: T.bg }, headerTintColor: T.ink, headerShadowVisible: false,
          contentStyle: { backgroundColor: T.bg }, headerTitleStyle: { fontWeight: '600' },
        }}>
          <Stack.Screen name="index" options={{ title: 'NOMAD MECHANICS' }} />
          <Stack.Screen name="rider/index" options={{ title: 'Мои заявки' }} />
          <Stack.Screen name="rider/new" options={{ title: 'SOS · выездной механик' }} />
          <Stack.Screen name="rider/sos/[id]" options={{ title: 'Заявка' }} />
          <Stack.Screen name="mechanic/index" options={{ title: 'Кабинет механика' }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="m/[id]" options={{ title: 'Карточка исполнителя' }} />
          <Stack.Screen name="offline" options={{ title: 'Офлайн-карты' }} />
          <Stack.Screen name="chat/[id]" options={{ title: 'Переписка' }} />
          <Stack.Screen name="notifications" options={{ title: 'Уведомления' }} />
        </Stack>
        </NotifyProvider>
        </OfflineProvider>
        </MapStateProvider>
        </Ready>
        <Teaser />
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

function Teaser() {
  const S = useSession();
  return <FirstRunTeaser appReady={S.ready} />;
}
