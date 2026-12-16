// Подписи статусов и ошибок (RU). Переводы EN/KZ — следующими срезами этапа 17.
import type { ServiceStatus } from './types';

export const STATUS_RU: Record<ServiceStatus, string> = {
  waiting: 'Ждёт выбора мастерской',
  searching: 'Ищем исполнителя',
  offers: 'Есть предложения',
  assigned: 'Исполнитель выбран',
  on_way: 'Выехал',
  arrived: 'На месте',
  picked_up: 'Погрузил',
  delivered: 'Доставлен',
  received: 'Принят в мастерской',
  estimate: 'Смета на согласовании',
  approved: 'Смета согласована',
  in_work: 'В работе',
  done: 'Работы завершены',
  confirmed: 'Подтверждено',
  paid: 'Оплачено',
  cancelled: 'Отменено',
};

export const KIND_RU = { mobile: 'Выездной механик', workshop: 'Мастерская', tow: 'Эвакуатор' } as const;

/** Следующее действие выездного механика по статусу (сметы и ремонт — следующими срезами). */
export const NEXT_MOBILE_ACTION: Partial<Record<ServiceStatus, { action: 'depart' | 'arrive'; label: string }>> = {
  assigned: { action: 'depart', label: 'Выехал' },
  on_way: { action: 'arrive', label: 'На месте' },
};

export const ERROR_RU: Record<string, string> = {
  offline: 'Нет связи с сервером. Действие НЕ выполнено. Проверьте сеть и адрес API и повторите вручную.',
  unauthorized: 'Сессия истекла. Войдите снова.',
  invalid_transition: 'Это действие сейчас недоступно: статус уже изменился. Обновите экран.',
  offer_exists: 'Ваше предложение по этой заявке уже отправлено.',
  offer_not_available: 'Предложение больше не действует. Обновите экран.',
  service_not_open: 'Заявка уже не принимает предложения.',
  concurrent_update: 'Одновременно произошло другое изменение. Обновите экран.',
  otp_invalid: 'Неверный код.',
  otp_expired: 'Код устарел. Запросите новый.',
  validation_error: 'Проверьте заполненные поля.',
  not_found: 'Не найдено или нет доступа.',
  mechanic_not_verified: 'Нужна подтверждённая роль механика.',
  conversation_closed: 'Переписка закрыта: исполнитель заменён или заказ отменён. История доступна только для чтения.',
  message_id_reused: 'Сообщение изменилось после неудачной отправки. Удалите его и напишите заново.',
  empty_message: 'Пустое сообщение не отправляется.',
  attachments_not_enabled: 'Вложения пока не поддерживаются.',
};

export function errorText(code: string | undefined): string {
  return (code && ERROR_RU[code]) || 'Не удалось выполнить действие. Попробуйте ещё раз.';
}

export const fmtMoney = (m: { amount: number; currency: string }) =>
  `${Math.round(m.amount / 100).toLocaleString('ru-RU').replace(/ /g, ' ')} ${m.currency === 'KZT' ? '₸' : m.currency}`;

export const PROBLEM_RU: Record<string, string> = { chain: 'Цепь', no_start: 'Не заводится', flat: 'Прокол', other: 'Другое' };
export const problemText = (p: string) => PROBLEM_RU[p] ?? p;
