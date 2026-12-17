// Клиент REST API /v1. Без зависимостей от React Native — проверяется в Node (tests/, scripts/e2e_sos.ts).
import type {
  AppNotification, ChatMessage, Conversation, NotificationsOut,
  Deal, EstimateLine, ExecutorAction, FeedItem, Me, MechanicOwn, MechanicProfileIn, MechanicPublic, Offer, OtpRequestOut,
  Point, Quote, QuoteAction, RouteConfig, RouteOut, SearchHit, SearchParams, Sos, SosIn, Tokens, Vehicle, VehicleIn,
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
  // #29: полный заказ — отмена, замена, повторный эвакуатор, подтверждение, смета, оценка, запрос стоимости
  cancelService(serviceId: string, key: string) { return this.call<Sos>('POST', `/v1/services/${serviceId}/cancel`, undefined, key); }
  replaceExecutor(serviceId: string, key: string) { return this.call<Sos>('POST', `/v1/services/${serviceId}/replace`, undefined, key); }
  towAgain(sosId: string, key: string) { return this.call<Sos>('POST', `/v1/sos/${sosId}/tow-again`, undefined, key); }
  confirmService(serviceId: string, key: string) { return this.call<Sos>('POST', `/v1/services/${serviceId}/confirm`, undefined, key); }
  withdrawOffer(offerId: string, key: string) { return this.call<Offer>('POST', `/v1/offers/${offerId}/withdraw`, undefined, key); }
  deal(id: string) { return this.call<Deal>('GET', `/v1/deals/${id}`); }
  sendEstimate(dealId: string, lines: EstimateLine[], key: string) {
    return this.call<Deal>('POST', `/v1/deals/${dealId}/estimates`, { lines }, key);
  }
  approveEstimate(dealId: string, version: number, key: string) {
    return this.call<Deal>('POST', `/v1/deals/${dealId}/approve`, { version }, key);
  }
  handover(dealId: string) { return this.call<{ code: string | null; confirmed_at: string | null; attempts_left: number }>('GET', `/v1/deals/${dealId}/handover`); }
  confirmHandover(dealId: string, code: string, key: string) {
    return this.call<{ code: string | null; confirmed_at: string | null; attempts_left: number }>('POST', `/v1/deals/${dealId}/handover`, { code }, key);
  }
  rate(dealId: string, stars: number, comment: string, key: string) {
    return this.call<Deal>('POST', `/v1/deals/${dealId}/rating`, { stars, comment }, key);
  }
  createQuote(mechanicId: string, services: string[], comment: string, vehicleId: string | null, key: string) {
    return this.call<Quote>('POST', '/v1/quotes', { mechanic_id: mechanicId, services, comment, vehicle_id: vehicleId }, key);
  }
  quote(id: string) { return this.call<Quote>('GET', `/v1/quotes/${id}`); }
  priceQuote(id: string, price: number, key: string) { return this.call<Quote>('POST', `/v1/quotes/${id}/price`, { price }, key); }
  withdrawQuote(id: string, key: string) { return this.call<Quote>('POST', `/v1/quotes/${id}/withdraw`, undefined, key); }
  quoteAction(id: string, action: QuoteAction, key: string) { return this.call<Quote>('POST', `/v1/quotes/${id}/actions`, { action }, key); }
  confirmQuote(id: string, key: string) { return this.call<Quote>('POST', `/v1/quotes/${id}/confirm`, undefined, key); }
  // профиль, гараж, анкета механика
  updateMe(p: { name?: string; locale?: string }) { return this.call<Me>('PATCH', '/v1/me', p); }
  addVehicle(v: VehicleIn, key: string) { return this.call<Vehicle>('POST', '/v1/me/vehicles', v, key); }
  updateVehicle(id: string, v: Partial<VehicleIn>) { return this.call<Vehicle>('PATCH', `/v1/me/vehicles/${id}`, v); }
  deleteVehicle(id: string) { return this.call<void>('DELETE', `/v1/me/vehicles/${id}`); }
  saveMechanicProfile(p: MechanicProfileIn) { return this.call<MechanicOwn>('PUT', '/v1/me/mechanic-profile', p); }
  submitMechanicProfile(key: string) { return this.call<MechanicOwn>('POST', '/v1/me/mechanic-profile/submit', undefined, key); }
  setAvailability(available: boolean) { return this.call<MechanicOwn>('PUT', '/v1/me/mechanic-profile/availability', { available }); }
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
