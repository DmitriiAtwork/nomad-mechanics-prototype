// Типы ответов API /v1 этапа 16 (docs/stage-16/API.md, backend/openapi/openapi.yaml) — только то, что нужно срезу SOS.

export type Money = { amount: number; currency: string };
export type Point = { lat: number; lon: number };
export type ServiceKind = 'mobile' | 'workshop' | 'tow';
export type ServiceStatus =
  | 'waiting' | 'searching' | 'offers' | 'assigned' | 'on_way' | 'arrived' | 'picked_up' | 'delivered'
  | 'received' | 'estimate' | 'approved' | 'in_work' | 'done' | 'confirmed' | 'paid' | 'cancelled';
export type ExecutorAction = 'depart' | 'arrive' | 'load' | 'deliver' | 'receive' | 'start' | 'complete';
export type QuoteAction = 'start' | 'complete';

export type Tokens = {
  access_token: string; access_expires_at: string; refresh_token: string; account_id: string; created: boolean;
};
export type OtpRequestOut = { sent: boolean; test_code: string | null; expires_at: string };
export type Me = {
  id: string; phone: string; name: string; locale: string; country: string;
  roles: ('RIDER' | 'MECHANIC')[]; mechanic_verification: string | null;
};
export type MechanicPublic = {
  id: string; display_name: string; about: string; formats: string[]; classes: string[]; powertrains: string[];
  radius_km: number; available: boolean; verified: boolean; price_from: Money | null;
  // этап 18: опубликованные точка и адрес; null — не опубликованы (старые ответы API могут их не содержать)
  public_point?: Point | null; public_address?: string | null;
  rating?: { avg: number; count: number } | null;   // #29: только по подтверждённым заказам
};
export type SearchHit = MechanicPublic & { distance_m: number; compatibility: 'match' | 'needs_confirmation' };
export type SearchParams = {
  lat: number; lon: number; radius_km?: number; kind?: ServiceKind; q?: string; with_point?: boolean;
  vclass?: string; powertrain?: string; vehicle_id?: string;
};
export type RouteConfig = {
  provider: string; available: boolean; allow_device_origin: boolean; synthetic_origin: Point; attribution: string;
};
export type RouteOut = {
  provider: string; distance_m: number; duration_s: number; origin: Point; destination: Point;
  origin_synthetic: boolean; geometry: [number, number][]; attribution: string;
};
export type MechanicOwn = MechanicPublic & { verification: string; base: Point | null };
export type Vehicle = {
  id: string; make: string; model: string; year: number | null; mileage_km: number | null;
  vclass: string; powertrain: string; vin: string | null; plate: string | null; created_at: string;
};
export type VehicleShared = { make: string; model: string; year: number | null; vclass: string; powertrain: string };
export type Offer = {
  id: string; service_id: string; mechanic: MechanicPublic; price: Money; eta_min: number; comment: string;
  status: 'active' | 'withdrawn' | 'accepted' | 'rejected'; created_at: string;
};
export type Assignment = {
  id: string; executor_id: string; executor_name: string; offer_id: string; created_at: string;
  ended_at: string | null; end_reason: string | null; deal_id: string | null;
};
export type Service = {
  id: string; sos_id: string; code: string; kind: ServiceKind; status: ServiceStatus; dest_service_id: string | null;
  radius_km: number; created_at: string; cancelled_at: string | null; assignment: Assignment | null;
  history: Assignment[]; offers: Offer[] | null; receive_blocked_reason: string | null;
};
export type ApiEvent = {
  kind: string; from_status: string | null; to_status: string | null; actor_id: string | null;
  data: Record<string, unknown>; at: string;
};
export type Sos = {
  id: string; number: string; requester_id: string; vehicle: VehicleShared | null; problem: string;
  description: string; point: Point; landmark: string; created_at: string; services: Service[]; events: ApiEvent[];
};
export type SosIn = {
  vehicle_id?: string | null; problem: string; description?: string; point: Point; landmark?: string;
  services: ServiceKind[]; radius_km?: number;
};
export type FeedItem = {
  service_id: string; sos_number: string; kind: ServiceKind; status: ServiceStatus; problem: string;
  vehicle: VehicleShared | null; approx_point: Point; distance_m: number; created_at: string; my_offer: Offer | null;
};
export type EstimateLine = { kind: 'work' | 'part'; title: string; qty: number; unit_price: number };
export type Estimate = {
  id: string; version: number; lines: EstimateLine[]; amount: Money;
  totals: Record<string, Money | number | string>; created_at: string; approved_at: string | null;
};
export type Deal = {
  id: string; type: 'sos_service' | 'quote'; status: string; service_id: string | null; quote_request_id: string | null;
  requester_id: string; executor_id: string; currency: string; archived_at: string | null; archive_reason: string | null;
  service_kind?: ServiceKind | null; sos_id?: string | null; sos_number?: string | null; problem?: string | null; created_at?: string | null;
  estimates?: Estimate[]; work_order?: { id: string; number: string; base_version: number; created_at: string } | null;
  events?: ApiEvent[]; rating?: { stars: number; comment: string; created_at: string } | null;
};
export type Quote = {
  id: string; number: string; requester_id: string; mechanic_id: string; services: string[]; comment: string;
  status: string; quote_price: Money | null; deal_id: string; created_at: string;
};
export type MechanicProfileIn = {
  display_name: string; about: string; formats: ServiceKind[]; classes: string[]; powertrains: ('ice' | 'ev' | 'hybrid')[];
  base: Point; radius_km: number; price_from: number | null; public_point?: Point | null; public_address?: string | null;
};
export type VehicleIn = Partial<Omit<Vehicle, 'id' | 'created_at'>> & { make: string; model: string };
export type ApiErrorBody = { code: string; message: string; details?: unknown };

// ---------- этап 19 (#27): чат по сделке и уведомления внутри приложения ----------
export type ChatMessage = {
  id: number; conversation_id: string; author_id: string; mine: boolean; client_msg_id: string; text: string;
  attachments: unknown[]; created_at: string; replayed?: boolean;
};
export type Conversation = {
  id: string; kind: 'deal' | 'group'; title: string | null; my_role: string;
  participants: { account_id: string; role: string; name: string }[];
  last_message: ChatMessage | null; unread: number; last_read_id: number; open: boolean; updated_at: string;
  deal: {
    deal_id: string; deal_type: 'sos_service' | 'quote'; status: string; archived: boolean; sos_id: string | null;
    sos_number: string | null; service_id: string | null; service_kind: ServiceKind | null;
  } | null;
};
export type NotificationKind = 'message' | 'offer' | 'assigned' | 'unassigned' | 'status' | 'deal';
export type AppNotification = {
  id: number; kind: NotificationKind; data: Record<string, string | number | undefined>; created_at: string; read_at: string | null;
  /** роль получателя в этой заявке/сделке (сервер, 0.19.1+) — для перехода; не выбранная в приложении роль */
  role?: 'requester' | 'executor' | null; conversation_id?: string | null;
};
export type NotificationsOut = { items: AppNotification[]; unread: number; unread_messages: number; cursor: number };

// ---------- #23: Бета-клуб NOMAD ----------
export type ClubReviewStatus = 'check' | 'plan' | 'later' | 'closed';
export type ClubState = { member: boolean; role: 'owner' | 'member' | null; revoked: boolean; title: string; unread: number; last_id: number };
export type ClubFile = { id: string; mime: string; bytes: number; url: string; replayed?: boolean };
export type ClubReviewRef = { id: string; status: ClubReviewStatus; note: string; issue_url: string | null };
export type ClubMessage = {
  id: number; author_id: string; author_name: string; author_badges: string[]; mine: boolean; client_msg_id: string;
  kind: 'text' | 'decision'; text: string; reply_to: number | null; replies: number; attachments: ClubFile[];
  review: ClubReviewRef | null; created_at: string; replayed?: boolean;
};
export type ClubInvite = {
  id: string; code: string | null; label: string; role_hint: 'rider' | 'mechanic' | 'any'; created_at: string; expires_at: string;
  state: 'active' | 'used' | 'expired' | 'revoked'; used_by_name: string | null;
};
export type ClubMember = { account_id: string; name: string; role: 'owner' | 'member'; badges: string[]; joined_at: string; revoked_at: string | null };
export type ClubReview = {
  id: string; status: ClubReviewStatus; note: string; issue_url: string | null; created_at: string; updated_at: string;
  message: ClubMessage; thread: string; replayed?: boolean;
};
