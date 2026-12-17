// Настройки (экран 35, #29): язык RU/EN/KZ, уведомления в приложении, офлайн-карты, приватность, адрес API.
import { router } from 'expo-router';

import { LANGS, type Lang } from '@/core/i18n';
import { useT } from '@/lib/i18n';
import { useNotify } from '@/lib/notify';
import { useSession } from '@/lib/session';
import { Btn, Card, Chips, Label, Lead, Mono, Screen } from '@/ui/kit';

export default function Settings() {
  const S = useSession();
  const N = useNotify();
  const { t, lang, setLang } = useT();
  return (
    <Screen>
      <Card>
        <Label>{t('s.lang')}</Label>
        <Chips items={LANGS} value={lang} onChange={(v: Lang) => setLang(v)} testPrefix="lang" />
        <Lead>{t('s.langNote')}</Lead>
      </Card>
      <Card>
        <Label>{t('s.notif')}</Label>
        <Btn testID="settings-notif-toggle" title={N.enabled ? t('s.on') : t('s.off')} kind="secondary" onPress={() => N.setEnabled(!N.enabled)} />
      </Card>
      <Btn testID="settings-offline" title={t('s.offline')} kind="secondary" onPress={() => router.push('/offline')} />
      <Btn testID="settings-reminders" title={t('s.reminders')} kind="secondary" onPress={() => router.push('/garage')} />
      <Card>
        <Label>{t('s.privacy')}</Label>
        <Lead>{t('s.privacyText')}</Lead>
      </Card>
      <Card>
        <Label>{t('s.api')}</Label>
        <Mono>{S.apiUrl}</Mono>
      </Card>
    </Screen>
  );
}
