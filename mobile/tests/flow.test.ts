/// <reference types="node" />
// #29: подсказки действий по заказу (зеркало серверных правил), RU/EN/KZ для всех ключей, напоминания A2.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { executorNext, riderOps } from '../src/core/flow';
import { allKeys, entry, tr } from '../src/core/i18n';
import { MemoryKV } from '../src/core/outbox';
import { dueList, isDue, loadReminders, saveReminders, validateReminder, type Reminder } from '../src/core/reminders';
import type { Deal, Service, Vehicle } from '../src/core/types';

const svc = (p: Partial<Service>): Service => ({ id: 's', sos_id: 'x', code: 'S1', kind: 'mobile', status: 'searching', dest_service_id: null,
  radius_km: 30, created_at: 't', cancelled_at: null, assignment: null, history: [], offers: [], receive_blocked_reason: null, ...p });
const asg = { id: 'a', executor_id: 'e', executor_name: 'E', offer_id: 'o', created_at: 't', ended_at: null, end_reason: null, deal_id: 'd' };

test('исполнитель: следующий шаг по виду услуги; работы — только после согласованной сметы', () => {
  assert.deepEqual(executorNext('mobile', 'assigned'), { action: 'depart', estimate: false, waitApproval: false });
  assert.deepEqual(executorNext('mobile', 'arrived'), { action: null, estimate: true, waitApproval: false });
  assert.deepEqual(executorNext('mobile', 'estimate'), { action: null, estimate: true, waitApproval: true });
  assert.equal(executorNext('mobile', 'approved').action, 'start');
  assert.equal(executorNext('mobile', 'arrived').action, null);              // без сметы «Начать работы» нет
  assert.equal(executorNext('workshop', 'assigned').action, 'receive');
  assert.equal(executorNext('workshop', 'received').estimate, true);
  assert.deepEqual(['assigned', 'on_way', 'picked_up'].map((s) => executorNext('tow', s as never).action), ['depart', 'load', 'deliver']);
  assert.equal(executorNext('tow', 'arrived').estimate, false);              // у эвакуатора нет сметы ремонта
});

test('райдер: отмена/замена/подтверждение/согласование; мастерская заблокирована, пока едет эвакуатор', () => {
  const ws = svc({ id: 'w', kind: 'workshop', status: 'assigned', assignment: asg });
  const tow = svc({ id: 't', kind: 'tow', status: 'picked_up', dest_service_id: 'w', assignment: asg });
  assert.equal(riderOps(ws, [ws, tow]).cancel, false);
  assert.equal(riderOps(ws, [ws, tow]).cancelBlocked, 'tow_en_route');
  assert.equal(riderOps(tow, [ws, tow]).cancel, false);                    // погружен — отменить нельзя
  assert.equal(riderOps(svc({ status: 'done', assignment: asg }), []).confirm, true);
  assert.equal(riderOps(svc({ kind: 'tow', status: 'delivered', assignment: asg }), []).confirm, true);
  assert.equal(riderOps(svc({ status: 'approved', assignment: asg }), []).replace, false);   // замена — до согласования
  assert.equal(riderOps(svc({ status: 'approved', assignment: asg }), []).cancel, true);
  const deal = { id: 'd', estimates: [{ version: 2, approved_at: null }] } as unknown as Deal;
  assert.equal(riderOps(svc({ status: 'estimate', assignment: asg }), [], deal).approve, true);
  assert.equal(riderOps(svc({ status: 'confirmed', assignment: asg }), [], { ...deal, rating: null }).rate, true);
  assert.equal(riderOps(svc({ status: 'done', assignment: asg }), [], deal).rate, false);    // только после подтверждения
  const cancelledTow = svc({ id: 't1', kind: 'tow', status: 'cancelled', cancelled_at: 'x', dest_service_id: 'w' });
  assert.equal(riderOps(cancelledTow, [cancelledTow, ws]).towAgain, true);
});

test('RU/EN/KZ: у каждого ключа три непустых перевода; подстановка параметров', () => {
  for (const k of allKeys()) assert.ok(entry(k)!.every((s) => s.trim().length > 0), k);
  assert.equal(tr('en', 'sos.eta', { m: 20 }), '≈ 20 min');
  assert.equal(tr('kk', 'status.arrived'), 'Орнында');
  assert.equal(tr('ru', 'нет.ключа'), 'нет.ключа');
});

test('A2: напоминание по дате или пробегу, проверка ввода, изоляция по аккаунту', async () => {
  const v = { id: 'v1', mileage_km: 30500 } as Vehicle;
  const r = (p: Partial<Reminder>): Reminder => ({ id: 'r', vehicle_id: 'v1', what: 'Масло', due_date: null, due_km: null, done_at: null, created_at: 't', ...p });
  assert.equal(isDue(r({ due_date: '2026-12-01' }), v, '2026-12-17'), true);
  assert.equal(isDue(r({ due_date: '2027-01-01' }), v, '2026-12-17'), false);
  assert.equal(isDue(r({ due_km: 30000 }), v, '2026-12-17'), true);
  assert.equal(isDue(r({ due_km: 31000, done_at: null }), v, '2026-12-17'), false);
  assert.equal(isDue(r({ due_date: '2026-12-01', done_at: 'x' }), v, '2026-12-17'), false);
  assert.equal(validateReminder('', '2026-01-01', ''), 'what');
  assert.equal(validateReminder('Цепь', '', ''), 'due');
  assert.equal(validateReminder('Цепь', '01.01.2026', ''), 'date');
  assert.equal(validateReminder('Цепь', '', '30000'), null);
  const kv = new MemoryKV();
  const A = { userId: 'a', apiUrl: 'http://x:8000' };
  await saveReminders(kv, A, [r({ due_km: 1 })]);
  assert.equal((await loadReminders(kv, A)).length, 1);
  assert.equal((await loadReminders(kv, { userId: 'b', apiUrl: 'http://x:8000' })).length, 0);
  assert.equal(dueList(await loadReminders(kv, A), [v], '2026-12-17').length, 1);
});
