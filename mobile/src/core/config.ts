// Адрес тестового API. Порядок: сохранённый на устройстве → EXPO_PUBLIC_API_URL (при сборке) → по платформе.
// Эмулятор Android видит компьютер разработчика как 10.0.2.2; iOS Simulator — как 127.0.0.1.
// Телефон в доверенной локальной сети — IP компьютера с API, например http://192.168.1.20:8000 (см. mobile/README.md).

export function defaultApiUrl(platform: string, env: string | undefined): string {
  if (env && env.trim()) return env.trim();
  if (platform === 'android') return 'http://10.0.2.2:8000';
  return 'http://127.0.0.1:8000';
}

export function normalizeApiUrl(s: string): string | null {
  const v = s.trim().replace(/\/+$/, '');
  return /^https?:\/\/[^\s/]+(:\d+)?$/.test(v) ? v : null;
}
