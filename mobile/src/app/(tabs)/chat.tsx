// Вкладка «Чат» — в этом блоке НЕ ПОДКЛЮЧЕНА (чат — отдельный этап); честное состояние вместо заглушки-демо.
import { StyleSheet, Text, View } from 'react-native';

import { TabHeader } from '@/ui/Chrome';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/theme';

export default function ChatScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: T.bg }} testID="chat-screen">
      <TabHeader title="Чат" sub="Не подключено в этом блоке" />
      <View style={s.box}>
        <Icon name="MessageSquareOff" size={40} color={T.mute} />
        <Text style={s.tag}>НЕ ПОДКЛЮЧЕНО</Text>
        <Text style={s.t}>Переписка с исполнителем появится отдельным этапом. Сейчас связь — через заявку SOS: предложения, выбор и статусы.</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  tag: { color: T.busy, borderColor: T.busy, borderWidth: 1, borderRadius: T.rS, paddingHorizontal: 8, paddingVertical: 3, fontSize: 11, letterSpacing: 1.4, fontWeight: '700' },
  t: { color: T.ink2, textAlign: 'center', fontSize: 15, lineHeight: 21 },
});
