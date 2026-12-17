// Полный заказ по услуге (#29): какие действия ПОКАЗЫВАТЬ райдеру и исполнителю. Это подсказка интерфейса —
// решает сервер (backend/app/rules.py, те же таблицы); ошибочный переход сервер отклонит (409 invalid_transition),
// и экран покажет понятную ошибку. Работа начинается только после согласованной сметы (start из approved).
import type { Deal, ExecutorAction, Service, ServiceKind, ServiceStatus } from './types';

export const EXEC_ACTIONS: Record<ServiceKind, Partial<Record<ExecutorAction, [ServiceStatus, ServiceStatus]>>> = {
  mobile: { depart: ['assigned', 'on_way'], arrive: ['on_way', 'arrived'], start: ['approved', 'in_work'], complete: ['in_work', 'done'] },
  workshop: { receive: ['assigned', 'received'], start: ['approved', 'in_work'], complete: ['in_work', 'done'] },
  tow: { depart: ['assigned', 'on_way'], load: ['on_way', 'picked_up'], deliver: ['picked_up', 'delivered'] },
};
export const CONFIRM_FROM: Record<ServiceKind, ServiceStatus> = { mobile: 'done', workshop: 'done', tow: 'delivered' };
export const ESTIMATE_FROM: Partial<Record<ServiceKind, ServiceStatus[]>> = {
  mobile: ['arrived', 'estimate', 'approved'], workshop: ['received', 'estimate', 'approved'],
};
const CANCEL_FROM: ServiceStatus[] = ['waiting', 'searching', 'offers', 'assigned', 'on_way', 'arrived', 'estimate', 'received', 'approved'];
const REPLACE_FROM: ServiceStatus[] = ['assigned', 'on_way', 'arrived', 'estimate', 'received'];
const TOW_LOCKS_WORKSHOP: ServiceStatus[] = ['assigned', 'on_way', 'picked_up'];
export const QUOTE_EXEC: Record<'start' | 'complete', [string, string]> = { start: ['approved', 'in_work'], complete: ['in_work', 'done'] };
export const QUOTE_ESTIMATE_FROM = ['quoted', 'estimate', 'approved'];
export const RATE_FROM = ['confirmed', 'paid'];

/** Действия исполнителя по статусу: следующий шаг и можно ли отправить смету. */
export function executorNext(kind: ServiceKind, status: ServiceStatus): { action: ExecutorAction | null; estimate: boolean; waitApproval: boolean } {
  const a = (Object.entries(EXEC_ACTIONS[kind]) as [ExecutorAction, [ServiceStatus, ServiceStatus]][]).find(([, [from]]) => from === status);
  return { action: a ? a[0] : null, estimate: (ESTIMATE_FROM[kind] ?? []).includes(status) && status !== 'approved', waitApproval: status === 'estimate' };
}

export type RiderOps = { cancel: boolean; replace: boolean; confirm: boolean; approve: boolean; rate: boolean; towAgain: boolean; cancelBlocked?: string };

/** Что может райдер по услуге. `all` — все услуги заявки (для связки «эвакуатор + мастерская»). */
export function riderOps(s: Service, all: Service[], deal?: Deal | null): RiderOps {
  const tow = all.find((x) => x.kind === 'tow' && x.dest_service_id === s.id && !x.cancelled_at);
  const towBusy = s.kind === 'workshop' && !!tow && TOW_LOCKS_WORKSHOP.includes(tow.status);
  const last = deal?.estimates?.length ? deal.estimates[deal.estimates.length - 1] : null;
  return {
    cancel: !s.cancelled_at && CANCEL_FROM.includes(s.status) && !towBusy,
    cancelBlocked: towBusy ? 'tow_en_route' : undefined,
    replace: !s.cancelled_at && !!s.assignment && REPLACE_FROM.includes(s.status),
    confirm: s.status === CONFIRM_FROM[s.kind],
    approve: s.status === 'estimate' && !!last && !last.approved_at,
    rate: !!deal && RATE_FROM.includes(s.status) && !deal.rating,
    // повторный подбор эвакуатора: прежний отменён, мастерская ещё не получила мотоцикл
    towAgain: s.kind === 'tow' && !!s.cancelled_at && all.some((x) => x.kind === 'workshop' && !x.cancelled_at && !['received', 'estimate', 'approved', 'in_work', 'done', 'confirmed', 'paid'].includes(x.status))
      && !all.some((x) => x.kind === 'tow' && !x.cancelled_at),
  };
}

/** Сумма сметы (тиын) — та же формула, что на сервере (qty × цена). */
export const estimateAmount = (lines: { qty: number; unit_price: number }[]) => lines.reduce((a, l) => a + l.qty * l.unit_price, 0);

/** Сервисная история из заказов: подтверждённые/оплаченные сделки с заказ-нарядом или запросом стоимости. */
export function serviceHistory(deals: Deal[]): Deal[] {
  return deals.filter((d) => RATE_FROM.includes(d.status) || d.status === 'done').sort((a, b) => String(b.id).localeCompare(String(a.id)));
}
