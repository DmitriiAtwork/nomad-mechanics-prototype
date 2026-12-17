// A2 · напоминания об обслуживании (#29): локальные, на этом телефоне, до решения по push (этап 21).
// Срок — дата и/или пробег; «пора», когда наступила дата или пробег мотоцикла в гараже достиг порога.
// Принадлежат паре «аккаунт + адрес API», как черновики (чужие не видны).
import type { KV, OutboxOwner } from './outbox';
import type { Vehicle } from './types';

export type Reminder = { id: string; vehicle_id: string; what: string; due_date: string | null; due_km: number | null; done_at: string | null; created_at: string };

const canon = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase();
export const remindersKey = (o: OutboxOwner) => `remind:v1:${encodeURIComponent(canon(o.apiUrl))}:${encodeURIComponent(o.userId)}`;

export async function loadReminders(kv: KV, o: OutboxOwner | null): Promise<Reminder[]> {
  if (!o?.userId) return [];
  try { return JSON.parse((await kv.get(remindersKey(o))) || '[]') as Reminder[]; } catch { return []; }
}
export async function saveReminders(kv: KV, o: OutboxOwner, list: Reminder[]): Promise<void> {
  await kv.set(remindersKey(o), JSON.stringify(list));
}

/** Проверка ввода: нужен текст и хотя бы один срок; дата — ГГГГ-ММ-ДД. */
export function validateReminder(what: string, date: string, km: string): string | null {
  if (!what.trim()) return 'what';
  if (!date.trim() && !km.trim()) return 'due';
  if (date.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) return 'date';
  if (km.trim() && !/^\d{1,7}$/.test(km.trim())) return 'km';
  return null;
}

export function isDue(r: Reminder, v: Vehicle | undefined, today: string): boolean {
  if (r.done_at) return false;
  if (r.due_date && r.due_date <= today) return true;
  if (r.due_km != null && v?.mileage_km != null && v.mileage_km >= r.due_km) return true;
  return false;
}

export const dueList = (list: Reminder[], vehicles: Vehicle[], today: string) =>
  list.filter((r) => isDue(r, vehicles.find((v) => v.id === r.vehicle_id), today));
