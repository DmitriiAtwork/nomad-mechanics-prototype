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


TODO = ['claude:todo']
QA1 = '## Независимый QA ChatGPT — раунд 1\n1. Исправить X'
check('пусто → NONE', run([])[0], 'NONE')
check('новое issue без claude:todo не берётся', run([issue(1)])[0], 'NONE')
check('claude:todo — явная готовность → задача, раунд 1', run([issue(1, TODO)])[:3], ('TASK', 1, 1))
check('чужой автор комментария не учитывается', run([issue(1, TODO)], {1: [cm(2, QA1, assoc='NONE')]})[:2], ('TASK', 1))
for stop in ('approved', 'needs-owner', 'claude:skip'):
    check(f'метка {stop} — стоп даже при claude:todo', run([issue(1, TODO + [stop])])[0], 'NONE')
check('in-progress свежее → BUSY', run([issue(1, ['claude:in-progress']), issue(2, TODO)])[0], 'BUSY')
k, n, r, a = run([issue(1, ['claude:in-progress'], updated=T(4)), issue(2, TODO)])
check('зависание > 3 ч → needs-owner и следующая задача', (k, n, a), ('TASK', 2, [('stale', 1)]))
check('лимит 6 отчётов в сутки → CAP', run([issue(1, TODO)], today=6)[0], 'CAP')
rep = lambda i, k=1, ack='i1001': cm(i, f'Отчёт\n{B.MARK}report issue=1 round={k} ack={ack} -->', app='claude')
check('после отчёта (claude:review) без замечаний — ждём', run([issue(1, ['claude:review'])], {1: [rep(1)]})[0], 'NONE')
check('QA-замечание без возврата claude:todo — не запускает', run([issue(1, ['claude:review'])], {1: [rep(1), cm(2, QA1)]})[0], 'NONE')
check('информационный комментарий не запускает выполненную задачу', run([issue(1, ['claude:review'])], {1: [rep(1), cm(2, 'Спасибо, смотрю')]})[0], 'NONE')
k, n, r, a = run([issue(1, TODO)], {1: [rep(1), cm(2, QA1), cm(3, 'Информация: проверю позже')]})
t = B.pick([issue(1, TODO)], lambda n: [rep(1), cm(2, QA1), cm(3, 'Информация: проверю позже')], 0)[1]
check('claude:todo + QA-замечание → раунд 2, в задании только QA', (k, r, [c['id'] for c in t['new_comments']], t['ack'], t['ignored_info_comments']), ('TASK', 2, [2], ['2'], 1))
check('/ok после отчёта — квитанция, работы нет', run([issue(1, TODO)], {1: [rep(1), cm(2, '/ok принято')]})[0], 'NONE')
check('/stop — без работы', run([issue(1, TODO)], {1: [rep(1), cm(2, '/stop')]})[0], 'NONE')
check('квитированное замечание не попадает в задание повторно', B.pick([issue(1, TODO)], lambda n: [rep(1), cm(2, QA1), rep(3, 2, '2')], 0)[1]['new_comments'], [])
k, n, r, a = run([issue(1, TODO)], {1: [rep(1), cm(2, QA1), rep(3, 2, '2'), cm(4, QA1), rep(5, 3, '4'), cm(6, QA1)]})
check('4-й раунд → лимит и needs-owner', (k, a), ('NONE', [('limit', 1)]))
check('комментарий Claude (приложение claude) — не замечание', B.pick([issue(1, TODO)], lambda n: [rep(1), cm(2, QA1, app='claude')], 0)[1]['new_comments'], [])
check('is_qa: заголовок «Независимый QA»', B.is_qa({'body': '## Независимый QA ChatGPT'}), True)
check('is_qa: «Замечания для раунда 2»', B.is_qa({'body': '\nЗамечания для раунда 2:\n1. ...'}), True)
check('is_qa: информационный текст', B.is_qa({'body': 'Мониторинг включён, жду отчёт'}), False)
for kind, want in (('claim', 'claude:in-progress'), ('report', 'claude:review'), ('fail', 'needs-owner'), ('stale', 'needs-owner'), ('limit', 'needs-owner')):
    add, rem = B.transition(kind)
    left = (set(B.STATUSES) - set(rem)) - {'approved'}
    check(f'один статус после {kind}: {want}', (add, sorted(left)), ([want], [want]))
check('Claude не снимает и не ставит approved', 'approved' in sum((B.transition(k)[0] + B.transition(k)[1] for k in ('claim', 'report', 'fail')), []), False)
print(f'TOTAL {sum(R)} / {len(R)}')
sys.exit(0 if all(R) else 1)
