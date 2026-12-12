// Явный выбор исполнителя райдером (#19, QA раунд 2, P2).
// Черновик выбора один на услугу (`pick:<service_id>`), но его тело и ключ принадлежат конкретному предложению:
// • повтор того же предложения — прежний Idempotency-Key (сервер не назначит дважды);
// • подтверждение ДРУГОГО предложения никогда не отправляет прежнее. Если результат прежней отправки неизвестен
//   (не было связи, ответ потерян, приложение закрылось во время отправки), сначала сверяемся с сервером:
//   назначение уже есть — показываем действующее и ничего не отправляем; назначения нет — прежний черновик
//   снимается и уходит новое подтверждение с телом и ключом выбранного предложения;
// • сверка не удалась (нет связи) — ничего не отправляется, прежний черновик остаётся, пользователь повторит сам.
import type { Outbox, Pending } from './outbox';
import type { Sos } from './types';

export type PickBody = { offer_id: string };
export type PickApi = {
  sos(id: string): Promise<Sos>;
  pick(serviceId: string, offerId: string, key: string): Promise<Sos>;
};

export type PickOutcome =
  | { kind: 'picked'; sos: Sos; pending: Pending<PickBody> }
  | { kind: 'already_assigned'; sos: Sos; executor: string; offerId: string }
  | { kind: 'failed'; error: unknown; pending: Pending<PickBody> | null; reconciled: boolean };

export const pickDraftId = (serviceId: string) => `pick:${serviceId}`;

function activeAssignment(sos: Sos, serviceId: string) {
  const s = sos.services.find((x) => x.id === serviceId);
  return s?.assignment && !s.assignment.ended_at ? s.assignment : null;
}

export async function confirmAndPick(
  box: Outbox, api: PickApi, sosId: string, serviceId: string, offerId: string,
): Promise<PickOutcome> {
  const id = pickDraftId(serviceId);
  const prev = await box.get<PickBody>(id);
  let reconciled = false;
  if (prev && prev.state !== 'sent' && prev.body.offer_id !== offerId) {
    // результат прежнего выбора неизвестен — сверка с сервером до любой отправки
    let fresh: Sos;
    try { fresh = await api.sos(sosId); } catch (e) {
      return { kind: 'failed', error: e, pending: prev, reconciled: false };
    }
    reconciled = true;
    const a = activeAssignment(fresh, serviceId);
    await box.clear(id); // прежнее подтверждение больше не действует ни в одном из исходов
    if (a) return { kind: 'already_assigned', sos: fresh, executor: a.executor_name, offerId: a.offer_id };
  }
  await box.confirm<PickBody>(id, 'pick', { offer_id: offerId });
  const r = await box.send<PickBody, Sos>(id, (b, key) => api.pick(serviceId, b.offer_id, key));
  if (r.result) {
    await box.clear(id);
    return { kind: 'picked', sos: r.result, pending: r.pending };
  }
  // сервер отказал — подтверждение больше не действует; без связи — остаётся для ручного повтора тем же ключом
  if (r.pending.reason !== 'offline') await box.clear(id);
  return { kind: 'failed', error: r.error, pending: r.pending.reason === 'offline' ? r.pending : null, reconciled };
}
