// Микротизер первого открытия (#22): когда показывать и в каком виде. Без React Native — проверяется в node:test.
export const TEASER_SEEN_KEY = 'teaser_seen_v1';
// ключи, по которым видно, что приложение уже открывали до 0.17.3 (обновление поверх — не «чистая установка»)
export const EXISTING_INSTALL_KEYS = ['apiUrl', 'owner', 'role'] as const;
export const TEASER_MS = 1000;          // полный вариант: блик по металлу и слоган, без звука
export const TEASER_STATIC_MS = 600;    // «уменьшение движения»: статичный кадр, без анимации

export type TeaserMode = 'animated' | 'static' | 'skip';
export type TeaserInput = {
  seen: boolean;               // флаг TEASER_SEEN_KEY
  existingInstall: boolean;    // есть данные прежних версий
  initialUrl: string | null;   // открытие по ссылке (например, сразу в SOS) — не задерживаем
  reduceMotion: boolean;       // системная настройка «уменьшить движение»
};

export function teaserMode(i: TeaserInput): TeaserMode {
  if (i.seen || i.existingInstall) return 'skip';
  if (deepLinkTarget(i.initialUrl)) return 'skip';
  return i.reduceMotion ? 'static' : 'animated';
}

/** Путь ссылки, с которой открыто приложение (`nomadmechanics://rider/new` → `rider/new`); пусто — обычный запуск. */
export function deepLinkTarget(url: string | null): string {
  if (!url) return '';
  const web = /^https?:\/\/[^/]+(\/[^?#]*)?/i.exec(url.trim()); // web-рендер: значим только путь страницы
  if (web) return (web[1] || '').replace(/^\/+|\/+$/g, '');
  const m = /^[a-z][\w+.-]*:\/\/(.*)$/i.exec(url.trim());
  return (m ? m[1] : '').replace(/[?#].*$/, '').replace(/^\/+|\/+$/g, '');
}
