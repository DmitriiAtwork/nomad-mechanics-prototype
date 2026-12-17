// A1 · добровольная помощь райдеров (#29): отдельный вход, отдельно от коммерческого SOS и экстренных служб.
// Рассылка другим райдерам требует сервера, модерации (P-A) и правил безопасности (P-C) — в этой сборке НЕ РЕАЛИЗОВАНО.
import { router } from 'expo-router';
import { Text } from 'react-native';

import { useT } from '@/lib/i18n';
import { Banner, Btn, Card, Lead, Screen, Tag } from '@/ui/kit';

export default function Volunteer() {
  const { t } = useT();
  return (
    <Screen>
      <Lead>{t('a1.lead')}</Lead>
      <Card>
        <Text><Tag tone="demo">{t('c.notImpl')}</Tag></Text>
        <Lead>{t('a1.blocked')}</Lead>
      </Card>
      <Banner tone="info" testID="volunteer-alts">{t('a1.alts')}</Banner>
      <Btn testID="volunteer-emergency" title={t('p.gov')} kind="secondary" onPress={() => router.push('/emergency')} />
      <Btn testID="volunteer-sos" title={t('sos.newBtn')} kind="danger" onPress={() => router.push('/rider/new')} />
    </Screen>
  );
}
