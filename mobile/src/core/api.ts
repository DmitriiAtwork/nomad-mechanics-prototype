// Клиент REST API /v1. Без зависимостей от React Native — проверяется в Node (tests/, scripts/e2e_sos.ts).
import type {
  AppNotification, ChatMessage, Conversation, NotificationsOut,
  Deal, ExecutorAction, FeedItem, Me, MechanicOwn, MechanicPublic, Offer, OtpRequestOut, Point, RouteConfig, RouteOut,
  SearchHit, SearchParams, Sos, SosIn, Tokens, Vehicle,
} from './types';

/** Сервер ответил ошибкой в едином формате {code, message, details}. */
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

/** Ответа нет: нет сети, сервер недоступен или истекло время ожидания. Результат команды неизвестен. */
export class NetworkError extends Error {
  /** true — ответа не дождались за отведённое время (запрос мог дойти до сервера). */
  constructor(message = 'network unavailable', public timedOut = false) {
    super(message);
  }
}

/** Отправка сообщения в чат ждёт ответа не дольше этого (#27 р.4): на Android после обрыва первый запрос может
 * уйти в «мёртвое» соединение из пула и висеть без ответа. Тогда сообщение помечается «не подтверждено»,
 * и повтор — снова только кнопкой, с тем же client_msg_id (дубля нет). */
export const CHAT_SEND_TIMEOUT_MS = 8000;

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) =>
  Promise<{ status: number; ok: boolean; json(): Promise<unknown>; headers: { get(name: string): string | null } }>;

export type ApiOptions = { baseUrl: string; fetch?: FetchLike; timeoutMs?: number; token?: string | null };

export class Api {
  baseUrl: string;
  token: string | null;
  private f: FetchLike;
  private timeoutMs: number;

  constructor(o: ApiOptions) {
    this.baseUrl = o.baseUrl.replace(/\/+$/, '');
    // fetch вызывается как функция, а не метод класса: иначе браузер/RN бросает «Illegal invocation»
    this.f = o.fetch ?? ((u, i) => (globalThis.fetch as unknown as FetchLike)(u, i));
    this.timeoutMs = o.timeoutMs ?? 15000;
    this.token = o.token ?? null;
  }

  /** Изменяющие запросы передают Idempotency-Key: повтор той же подтверждённой отправки не создаёт дублей. */
  async call<T>(method: string, path: string, body?: unknown, idempotencyKey?: string, o: { timeoutMs?: number } = {}): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    const ms = o.timeoutMs ?? this.timeoutMs;
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // тайм-аут охватывает и заголовки, и тело ответа; срабатывает и там, где fetch не поддерживает отмену
    const deadline = new Promise<never>((_, rej) => {
      timer = setTimeout(() => { timedOut = true; ctl?.abort(); rej(new NetworkError(`no response in ${ms} ms`, true)); }, ms);
    });
    let res: Awaited<ReturnType<FetchLike>>;
    let data: unknown = null;
    try {
      try {
        res = await Promise.race([this.f(this.baseUrl + path, {
          method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl?.signal,
        }), deadline]);
      } catch (e) {
        if (e instanceof NetworkError) throw e;
        throw new NetworkError(e instanceof Error ? e.message : String(e), timedOut);
      }
      if (res.status === 204) return undefined as T;
      try {
        data = await Promise.race([res.json(), deadline]);
      } catch (e) {
        if (e instanceof NetworkError) throw e;
        data = null;
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (!res.ok) {
      const b = (data ?? {}) as { code?: string; message?: string; details?: unknown };
      throw new ApiError(res.status, b.code ?? 'http_error', b.message ?? `HTTP ${res.status}`, b.details);
    }
    return data as T;
  }

  health() { return this.call<{ status: string; db: string; postgis: string; migration: string }>('GET', '/v1/health'); }
  // вход (тестовый контур этапа 16: код приходит в ответе, SMS не отправляется)
  requestCode(phone: string) { return this.call<OtpRequestOut>('POST', '/v1/auth/otp/request', { phone }); }
  verify(phone: string, code: string) { return this.call<Tokens>('POST', '/v1/auth/otp/verify', { phone, code }); }
  me() { return this.call<Me>('GET', '/v1/me'); }
  mechanicProfile() { return this.call<MechanicOwn>('GET', '/v1/me/mechanic-profile'); }
  vehicles() { return this.call<Vehicle[]>('GET', '/v1/me/vehicles'); }
  // райдер
  createSos(body: SosIn, key: string) { return this.call<Sos>('POST', '/v1/sos', body, key); }
  mySos() { return this.call<Sos[]>('GET', '/v1/sos'); }
  sos(id: string) { return this.call<Sos>('GET', `/v1/sos/${id}`); }
  pick(serviceId: string, offerId: string, key: string) {
    return this.call<Sos>('POST', `/v1/services/${serviceId}/pick`, { offer_id: offerId }, key);
  }
  // механик
  // этап 18: карта, поиск, карточка, маршрут
  search(p: SearchParams) {
    const qs = Object.entries(p).filter(([, v]) => v !== undefined && v !== '' && v !== false)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&');
    return this.call<SearchHit[]>('GET', `/v1/mechanics/search?${qs}`);
  }
  mechanic(id: string) { return this.call<MechanicPublic>('GET', `/v1/mechanics/${id}`); }
  routeConfig() { return this.call<RouteConfig>('GET', '/v1/route/config'); }
  route(mechanicId: string, from?: Point | null) {
    const f = from ? `&from_lat=${from.lat}&from_lon=${from.lon}` : '';
    return this.call<RouteOut>('GET', `/v1/route?mechanic_id=${encodeURIComponent(mechanicId)}${f}`);
  }
  feed() { return this.call<FeedItem[]>('GET', '/v1/mechanic/feed'); }
  offer(serviceId: string, price: number, etaMin: number, key: string, comment = '') {
    return this.call<Offer>('POST', `/v1/services/${serviceId}/offers`, { price, eta_min: etaMin, comment }, key);
  }
  deals() { return this.call<Deal[]>('GET', '/v1/deals'); }
  action(serviceId: string, action: ExecutorAction, key: string) {
    return this.call<Sos>('POST', `/v1/services/${serviceId}/actions`, { action }, key);
  }
  // этап 19 (#27): чат по сделке и уведомления внутри приложения
  conversations() { return this.call<Conversation[]>('GET', '/v1/conversations'); }
  conversation(id: string) { return this.call<Conversation>('GET', `/v1/conversations/${id}`); }
  dealConversation(dealId: string) { return this.call<Conversation>('GET', `/v1/deals/${dealId}/conversation`); }
  messages(id: string, o: { after?: number; before?: number; limit?: number } = {}) {
    const qs = Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${v}`).join('&');
    return this.call<ChatMessage[]>('GET', `/v1/conversations/${id}/messages${qs ? `?${qs}` : ''}`);
  }
  /** client_msg_id одновременно Idempotency-Key: повтор того же сообщения не создаёт дубль. */
  sendMessage(id: string, clientMsgId: string, text: string) {
    return this.call<ChatMessage>('POST', `/v1/conversations/${id}/messages`, { client_msg_id: clientMsgId, text }, clientMsgId,
      { timeoutMs: CHAT_SEND_TIMEOUT_MS });
  }
  readConversation(id: string, upTo: number) {
    return this.call<Conversation>('POST', `/v1/conversations/${id}/read`, { up_to: upTo });
  }
  notifications(after?: number, limit = 50) {
    return this.call<NotificationsOut>('GET', `/v1/notifications?limit=${limit}${after !== undefined ? `&after=${after}` : ''}`);
  }
  readNotifications(upTo: number) { return this.call<NotificationsOut>('POST', '/v1/notifications/read', { up_to: upTo }); }
}

export type { AppNotification };
