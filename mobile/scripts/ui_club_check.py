"""#23 Бета-клуб в ВЕБ-РЕНДЕРЕ (тот же код Expo, НЕ нативная сборка) против реального FastAPI через serve_web.mjs.
Четыре независимые сессии браузера: владелец, райдер, механик, посторонний. Приглашения, скриншот (синтетический PNG
через выбор файла), ответ механика, «На рассмотрение» двойным нажатием, статус владельца, обрыв связи без автопубликации,
отзыв доступа. Скриншоты 390 × 844.

python3 scripts/ui_club_check.py http://127.0.0.1:8081 ../docs/stage-23/web
"""
import asyncio
import json
import os
import struct
import sys
import urllib.request
import uuid
import zlib

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8081'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'club-web'
os.makedirs(OUT, exist_ok=True)
R = []
OWNER, DANA, RUSLAN, OUTSIDER = '+447700900030', '+447700900002', '+447700900012', '+447700900031'


def ok(name, cond, info=''):
    R.append({'check': name, 'pass': bool(cond), 'info': str(info)})
    print('PASS' if cond else 'FAIL', name, info, flush=True)


def png(r, g, b, w=180, h=320):
    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    row = b'\x00' + bytes([r, g, b]) * w
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(row * h)) + chunk(b'IEND', b''))


def api(method, path, body=None, token=None):
    h = {'Content-Type': 'application/json', 'Idempotency-Key': str(uuid.uuid4())}
    if token:
        h['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(BASE + path, method=method, headers=h, data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return r.status, json.loads(r.read().decode() or 'null')
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or 'null')


def token(phone):
    c = api('POST', '/v1/auth/otp/request', {'phone': phone})[1]['test_code']
    return api('POST', '/v1/auth/otp/verify', {'phone': phone, 'code': c})[1]['access_token']


def tid(p, t):
    # веб-навигатор держит предыдущие экраны в DOM скрытыми — берём только видимый элемент
    return p.locator(f'[data-testid="{t}"]:visible').first


async def body(p):
    return await p.inner_text('body')


async def click(p, t, wait=900):
    await tid(p, t).scroll_into_view_if_needed()
    await tid(p, t).click()
    await p.wait_for_timeout(wait)


async def login(p, phone, role):
    await p.goto(BASE)
    await p.wait_for_timeout(300)
    await p.locator('[data-testid="first-run-teaser"]').wait_for(state='detached', timeout=4000)
    await tid(p, 'api-url').fill(BASE)
    await click(p, 'api-save', 600)
    await tid(p, 'phone').fill(phone)
    await click(p, 'request-code', 700)
    await click(p, 'verify', 900)
    await click(p, f'role-{role}', 1500)


async def shot(p, name):
    await p.screenshot(path=f'{OUT}/23_{name}.jpg', type='jpeg', quality=80)


async def attach(p, path):
    async with p.expect_file_chooser() as fc:
        await tid(p, 'club-attach').click()
    await (await fc.value).set_files(path)
    await p.wait_for_timeout(800)


async def main():
    for n, c in (('map', (190, 32, 43)), ('sos', (95, 180, 124)), ('off', (210, 169, 78))):
        open(f'/tmp/club_{n}.png', 'wb').write(png(*c))
    to = token(OUTSIDER)
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        vp = {'width': 390, 'height': 844}
        ctx = {k: await b.new_context(viewport=vp, device_scale_factor=2) for k in ('owner', 'rider', 'mech', 'out')}
        P = {k: await c.new_page() for k, c in ctx.items()}
        errs = []
        for pg in P.values():
            pg.on('pageerror', lambda e: errs.append(str(e)))
        o, r, m, x = P['owner'], P['rider'], P['mech'], P['out']

        # 1. владелец создаёт приглашения
        await login(o, OWNER, 'rider')
        await o.goto(f'{BASE}/profile'); await o.wait_for_timeout(1500)
        await click(o, 'profile-club', 1800)
        ok('владелец: вход в клуб из профиля, метка «Владелец»', 'Владелец' in await body(o) and await o.locator(f'[data-testid=\"club-admin\"]:visible').count() == 1)
        await click(o, 'club-admin', 1500)
        await click(o, 'admin-tab-invites', 600)
        codes = {}
        for who, role in (('Райдер Dana', 'rider'), ('Механик Ruslan', 'mechanic')):
            await tid(o, 'inv-label').fill(who)
            await click(o, f'inv-role-{role}', 200)
            await click(o, 'inv-create', 1500)
            codes[role] = (await tid(o, 'inv-code').inner_text()).strip()
        await shot(o, '01_owner_invite')
        ok('владелец: два приглашения, код показан один раз', all(c.startswith('NMC-') for c in codes.values()) and await o.locator(f'[data-testid=\"inv-active\"]:visible').count() == 2, codes)

        # 2. посторонний
        await login(x, OUTSIDER, 'rider')
        await x.goto(f'{BASE}/club'); await x.wait_for_timeout(1800)
        await shot(x, '02_outsider')
        ok('посторонний: «только по приглашению», ленты и поля отправки нет', await x.locator(f'[data-testid=\"club-invonly\"]:visible').count() == 1 and await x.locator(f'[data-testid=\"club-input\"]:visible').count() == 0)
        await tid(x, 'club-code').fill('NMC-ZZZZ-ZZZZ'); await click(x, 'club-join', 1200)
        ok('посторонний: неверный код — понятная ошибка', 'не найден' in await (tid(x, 'club-err')).inner_text())

        # 3. райдер входит и публикует замечание со скриншотом
        await login(r, DANA, 'rider')
        await r.goto(f'{BASE}/club'); await r.wait_for_timeout(1800)
        await tid(r, 'club-code').fill(codes['rider'].lower()); await click(r, 'club-join', 2000)
        ok('райдер: вход по приглашению (код без учёта регистра)', await r.locator(f'[data-testid=\"club-input\"]:visible').count() == 1)
        await attach(r, '/tmp/club_map.png')
        await tid(r, 'club-input').fill('Карта офлайн: плашка «ДЕМО» перекрывает SOS (веб #23)')
        await shot(r, '03_rider_compose')
        await click(r, 'club-send', 2500)
        st, feed = api('GET', '/v1/club/messages', token=token(OWNER))
        post = [y for y in feed if 'веб #23' in y['text']][0]
        await r.wait_for_timeout(1500)
        ok('райдер: замечание со скриншотом в ленте, скриншот загружен с токеном', await r.locator(f'[data-testid=\"club-img-{post["id"]}-0-loaded\"]:visible').count() == 1 and len(post['attachments']) == 1)
        await shot(r, '04_rider_posted')

        # 4. механик открывает скриншот и отвечает
        await login(m, RUSLAN, 'mechanic')
        await m.goto(f'{BASE}/club'); await m.wait_for_timeout(1500)
        await tid(m, 'club-code').fill(codes['mechanic']); await click(m, 'club-join', 2000)
        await click(m, f'club-open-{post["id"]}', 2500)
        await click(m, f'club-img-{post["id"]}-0', 800)
        await shot(m, '05_mech_image_full')
        full = await m.locator(f'[data-testid=\"club-image-close\"]:visible').count()
        await click(m, 'club-image-close', 400)
        await tid(m, 'club-input').fill('Воспроизвёл на своём Android')
        await click(m, 'club-send', 2000)
        await shot(m, '06_mech_reply')
        ok('механик (активная роль — механик): открыл скриншот на весь экран и ответил в обсуждении', full == 1 and 'Воспроизвёл' in await body(m))
        # прямой адрес скриншота: без токена и с токеном постороннего
        url = post['attachments'][0]['url']
        s1 = urllib.request.Request(BASE + url)
        try:
            urllib.request.urlopen(s1); code_anon = 200
        except urllib.error.HTTPError as e:
            code_anon = e.code
        s2 = urllib.request.Request(BASE + url, headers={'Authorization': f'Bearer {to}'})
        try:
            urllib.request.urlopen(s2); code_out = 200
        except urllib.error.HTTPError as e:
            code_out = e.code
        ok('скриншот по прямому адресу: без токена 401, посторонний 403', (code_anon, code_out) == (401, 403), (code_anon, code_out))

        # 5. владелец: «На рассмотрение» двойным нажатием, очередь, статус
        await o.goto(f'{BASE}/club'); await o.wait_for_timeout(2500)
        btn = tid(o, f'club-review-{post["id"]}')
        await btn.scroll_into_view_if_needed()
        await btn.dblclick()
        await o.wait_for_timeout(2000)
        n_items = len([y for y in api('GET', '/v1/club/reviews', token=token(OWNER))[1] if y['message']['id'] == post['id']])
        ok('«На рассмотрение» двойным нажатием — один элемент очереди', n_items == 1, n_items)
        await click(o, 'club-admin', 2000)
        await shot(o, '07_owner_queue')
        qb = await body(o)
        ok('очередь: текст, скриншот, переход к обсуждению, статус «Нужно проверить»', 'веб #23' in qb and 'Нужно проверить' in qb
           and await o.locator(f'[data-testid=\"club-img-{post["id"]}-0-loaded\"]:visible').count() == 1 and await o.locator(f'[data-testid=\"q-open-{post["id"]}\"]:visible').count() == 1)
        await click(o, f'q-st-{post["id"]}-plan', 300)
        await tid(o, f'q-note-{post["id"]}').fill('Берём в исправление D-058')
        await click(o, f'q-save-{post["id"]}', 2000)
        await click(o, f'q-open-{post["id"]}', 2000)
        ok('из очереди открывается обсуждение', 'Воспроизвёл' in await body(o))
        await r.goto(f'{BASE}/club/thread/{post["id"]}'); await r.wait_for_timeout(2500)
        await shot(r, '08_rider_decision')
        rb = await body(r)
        ok('участник видит решение владельца в обсуждении, задача в GitHub не создана', '«В план». Берём в исправление D-058' in rb and 'github.com' not in rb)

        # 6. обрыв связи
        before = len(api('GET', '/v1/club/messages', token=token(OWNER))[1])
        await r.goto(f'{BASE}/club'); await r.wait_for_timeout(2000)
        await attach(r, '/tmp/club_off.png')
        await tid(r, 'club-input').fill('Отправлено без сети (веб #23)')
        await ctx['rider'].set_offline(True)
        await click(r, 'club-send', 2500)
        what = await (tid(r, 'club-unsent-what')).inner_text() if await r.locator(f'[data-testid=\"club-unsent-what\"]:visible').count() else ''
        await shot(r, '09_rider_unsent')
        ok('без сети: «НЕ отправлено» и что именно — скриншот 1 из 1 не загружен, текст не опубликован', 'Скриншот 1 из 1 не загружен' in what and 'Текст не опубликован' in what, what)
        await ctx['rider'].set_offline(False)
        await r.wait_for_timeout(17000)   # дольше периода опроса ленты
        ok('после восстановления сети ничего не ушло само', len(api('GET', '/v1/club/messages', token=token(OWNER))[1]) == before
           and await r.locator(f'[data-testid=\"club-unsent-failed\"]:visible').count() == 1)
        await click(r, 'club-retry', 3000)
        after = api('GET', '/v1/club/messages', token=token(OWNER))[1]
        ok('«Повторить» вручную — ровно одно сообщение со скриншотом, черновик снят',
           len(after) == before + 1 and len(after[-1]['attachments']) == 1 and await r.locator(f'[data-testid=\"club-unsent-failed\"]:visible').count() == 0)

        # 7. отзыв доступа
        await click(o, 'admin-tab-members', 300) if await o.locator(f'[data-testid=\"admin-tab-members\"]:visible').count() else None
        await o.goto(f'{BASE}/club/admin'); await o.wait_for_timeout(1500)
        await click(o, 'admin-tab-members', 800)
        await click(o, 'member-revoke-Ruslan B.', 500)
        await click(o, 'member-revoke-yes', 1500)
        await m.goto(f'{BASE}/club'); await m.wait_for_timeout(2000)
        await shot(m, '10_mech_revoked')
        ok('отозванный механик: ленты и отправки нет, сообщение об отзыве', await m.locator(f'[data-testid=\"club-revoked\"]:visible').count() == 1 and await m.locator(f'[data-testid=\"club-input\"]:visible').count() == 0)
        await m.goto(f'{BASE}/club/thread/{post["id"]}'); await m.wait_for_timeout(2000)
        ok('отозванный механик: обсуждение по прямой ссылке закрыто', 'отозвал' in await body(m) and 'Воспроизвёл' not in await body(m))

        # 8. чат сделки не затронут; язык EN
        await r.goto(f'{BASE}/chat'); await r.wait_for_timeout(1500)
        ok('чат сделки: клуб не появляется среди диалогов', 'Бета-клуб' not in await body(r))
        await r.goto(f'{BASE}/settings'); await r.wait_for_timeout(1000)
        await click(r, 'lang-en', 800)
        await r.goto(f'{BASE}/club'); await r.wait_for_timeout(2000)
        en = await body(r)
        await click(r, 'lang-ru', 300) if False else None
        await r.goto(f'{BASE}/settings'); await r.wait_for_timeout(800)
        await click(r, 'lang-ru', 800)
        ok('язык EN: экран клуба на английском', 'NOMAD Beta Club' in en and 'Screenshot' in en)
        ok('ошибок страницы нет', not errs, '; '.join(errs[:3]))
        await b.close()
    n = sum(y['pass'] for y in R)
    lines = ['# #23 · веб-рендер: Бета-клуб NOMAD', '',
             f'Среда: веб-экспорт Expo в Chrome (Playwright), {BASE} → локальный FastAPI. НЕ нативная сборка и НЕ физический телефон.',
             'Сессии: владелец (+447700900030), райдер Dana, механик Ruslan, посторонний (+447700900031). Скриншоты — синтетические PNG.', '',
             f'Итог: **{n}/{len(R)} PASS**', '', '| # | Проверка | Результат | Детали |', '|---|---|---|---|']
    lines += [f"| {i} | {y['check']} | {'PASS' if y['pass'] else 'FAIL'} | {y['info']} |" for i, y in enumerate(R, 1)]
    open(f'{OUT}/UI_CLUB_CHECK.md', 'w').write('\n'.join(lines) + '\n')
    print(f'{n}/{len(R)} PASS')


asyncio.run(main())
