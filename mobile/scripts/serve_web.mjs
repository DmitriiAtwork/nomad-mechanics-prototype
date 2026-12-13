// Только для иллюстраций и проверок интерфейса: раздаёт веб-рендер (dist-web) и проксирует /v1 на тестовый API,
// чтобы браузер работал с тем же источником (у FastAPI этапа 16 нет CORS, и менять его не нужно).
// Веб-рендер НЕ является нативной сборкой.
//   node scripts/serve_web.mjs 8081 http://127.0.0.1:8000
import { createReadStream, existsSync, statSync } from 'node:fs';
import http from 'node:http';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.argv[2] ?? 8081);
const API = new URL(process.argv[3] ?? 'http://127.0.0.1:8000');
const ROOT = join(process.cwd(), 'dist-web');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.ttf': 'font/ttf' };

http.createServer((req, res) => {
  if (req.url.startsWith('/v1/')) {
    const p = http.request({ host: API.hostname, port: API.port, path: req.url, method: req.method, headers: { ...req.headers, host: API.host } }, (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    p.on('error', () => { res.writeHead(502); res.end(); });
    req.pipe(p);
    return;
  }
  if (req.url.split('?')[0] === '/test-style.json') {
    // Этап 18: стиль карты ДЛЯ ПРОВЕРОК без сети — только фон (тайлы OpenFreeMap в среде проверки недоступны).
    // В сборке приложения используется OpenFreeMap (EXPO_PUBLIC_MAP_STYLE_URL не задан).
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ version: 8, name: 'nomad-test-offline', sources: {},
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#16181a' } }] }));
    return;
  }
  let f = normalize(join(ROOT, decodeURIComponent(req.url.split('?')[0])));
  if (!f.startsWith(ROOT) || !existsSync(f) || statSync(f).isDirectory()) f = join(ROOT, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' });
  createReadStream(f).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`web render on http://127.0.0.1:${PORT} → API ${API.origin}`));
