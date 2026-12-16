// Нижняя панель каркаса (этап 18, #24): Карта · Поиск · Чат · Профиль — как в веб-эталоне (03, 08).
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useNotify } from '@/lib/notify';

import { Icon } from '@/ui/Icon';
import type { IconName } from '@/ui/icons';
import { T } from '@/ui/theme';

const TAB: Record<string, { t: string; i: IconName }> = {
  map: { t: 'КАРТА', i: 'Map' }, search: { t: 'ПОИСК', i: 'Search' }, chat: { t: 'ЧАТ', i: 'MessageCircle' }, profile: { t: 'ПРОФИЛЬ', i: 'User' },
};

export default function TabsLayout() {
  const ins = useSafeAreaInsets();
  const N = useNotify();
  return (
    <Tabs screenOptions={({ route }) => ({
      headerShown: false,
      sceneStyle: { backgroundColor: T.bg },
      tabBarStyle: { backgroundColor: T.bg, borderTopColor: T.line, height: 60 + ins.bottom, paddingTop: 6 },
      tabBarActiveTintColor: T.ink, tabBarInactiveTintColor: T.mute,
      tabBarLabelStyle: { fontSize: 10, letterSpacing: 1.2, fontWeight: '600' },
      tabBarLabel: TAB[route.name]?.t ?? route.name,
      tabBarButtonTestID: `tab-${route.name}`,
      tabBarIcon: ({ color }) => <Icon name={TAB[route.name]?.i ?? 'Map'} color={String(color ?? T.mute)} size={22} />,
    })}>
      <Tabs.Screen name="map" />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="chat" options={{ tabBarBadge: N.unreadMessages > 0 ? N.unreadMessages : undefined, tabBarBadgeStyle: { backgroundColor: T.red, color: T.ink, fontSize: 10 } }} />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
