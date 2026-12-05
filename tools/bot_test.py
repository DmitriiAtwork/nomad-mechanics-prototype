#!/usr/bin/env python3
"""Проверка логики выбора задачи tools/nomad_bot.py без сети: python3 tools/bot_test.py"""
import datetime as dt
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nomad_bot as B

NOW = dt.datetime.now(dt.timezone.utc)
T = lambda h: (NOW - dt.timedelta(hours=h)).strftime('%Y-%m-%dT%H:%M:%SZ')
R = []


def issue(n, labels=(), body='Задача', created=None, updated=None, assoc='OWNER', bot=False):
    return {'number': n, 'id': 1000 + n, 'title': f'#{n}', 'body': body + (f'\n{B.MARK}issue -->' if bot else ''),
            'labels': [{'name': l} for l in labels], 'created_at': created or T(1), 'updated_at': updated or T(0.5),
            'author_association': assoc}


def cm(i, body, assoc='OWNER', app=None, h=0.2):
    return {'id': i, 'body': body, 'author_association': assoc, 'user': {'login': 'owner'}, 'created_at': T(h),
            'performed_via_github_app': {'slug': app} if app else None}


def check(name, got, want):
    R.append(got == want)
    print('PASS' if got == want else 'FAIL', name, '' if got == want else f'получено {got!r}, ожидалось {want!r}')


def run(issues, comments=None, today=0):
    k, t, a = B.pick(issues, lambda n: (comments or {}).get(n, []), today)
    return k, (t or {}).get('number'), (t or {}).get('round'), a


check('пусто → NONE', run([])[0], 'NONE')
check('новое issue берётся само', run([issue(1)])[:3], ('TASK', 1, 1))
check('старое issue без метки не берётся', run([issue(1, created='2026-12-01T00:00:00Z')])[0], 'NONE')
check('старое issue с claude:todo берётся', run([issue(1, ['claude:todo'], created='2026-12-01T00:00:00Z')])[:2], ('TASK', 1))
check('чужой автор (не участник) не берётся', run([issue(1, assoc='NONE')])[0], 'NONE')
for stop in ('approved', 'needs-owner', 'claude:skip'):
    check(f'метка {stop} — стоп', run([issue(1, [stop])])[0], 'NONE')
check('in-progress свежее → BUSY', run([issue(1, ['claude:in-progress']), issue(2)])[0], 'BUSY')
k, n, r, a = run([issue(1, ['claude:in-progress'], updated=T(4)), issue(2)])
check('зависание > 3 ч → needs-owner и следующая задача', (k, n, a), ('TASK', 2, [('stale', 1)]))
check('лимит 6 отчётов в сутки → CAP', run([issue(1)], today=6)[0], 'CAP')
rep = lambda i, k=1, ack='i1001': cm(i, f'Отчёт\n{B.MARK}report issue=1 round={k} ack={ack} -->', app='claude')
check('после отчёта без замечаний — ждём', run([issue(1, ['claude:review'])], {1: [rep(1)]})[0], 'NONE')
check('замечание ChatGPT → раунд 2', run([issue(1, ['claude:review'])], {1: [rep(1), cm(2, '1. Исправить X', app='chatgpt-codex-connector')]})[:3], ('TASK', 1, 2))
check('/ok — квитанция без работы', run([issue(1, ['claude:review'])], {1: [rep(1), cm(2, '/ok принято')]})[0], 'NONE')
check('/stop — без работы', run([issue(1)], {1: [rep(1), cm(2, '/stop')]})[0], 'NONE')
check('квитированное замечание не берётся повторно', run([issue(1)], {1: [rep(1), cm(2, '1. X'), rep(3, 2, '2')]})[0], 'NONE')
k, n, r, a = run([issue(1)], {1: [rep(1), cm(2, 'a'), rep(3, 2, '2'), cm(4, 'b'), rep(5, 3, '4'), cm(6, 'c')]})
check('4-й раунд → лимит и needs-owner', (k, a), ('NONE', [('limit', 1)]))
check('служебное issue Claude само не берётся', run([issue(1, bot=True)])[0], 'NONE')
check('ответ ChatGPT в служебном issue — берётся', run([issue(1, bot=True)], {1: [cm(2, 'Правки к регламенту: 1. ...')]})[:3], ('TASK', 1, 1))
check('комментарий Claude без метки (через приложение claude) — не замечание', run([issue(1, bot=True)], {1: [cm(2, 'текст', app='claude')]})[0], 'NONE')
print(f'TOTAL {sum(R)} / {len(R)}')
sys.exit(0 if all(R) else 1)
