#!/usr/bin/env python3
"""Проверка перед коммитом (адаптация LIFE OS): в публичный репозиторий не должны попасть
секреты, персональные данные, экспорты и резервные копии.
Запуск после git add: python3 tools/precommit_check.py  (код выхода 1 — коммит делать нельзя)

Исключение: демо-телефоны прототипа (вымышленные, помечены «ДЕМО») в dev/, unified/, versions/
и index.html. Токены и ключи проверяются во всех файлах без исключений."""
import re
import subprocess
import sys

JSON_OK = {'dashboard/project-data.json', 'dev/screens_meta.json', 'dev/icons.json', 'dev/package.json', 'dev/package-lock.json',
           # мобильный проект этапа 17 — конфигурации сборки (решение владельца 12.12.2026, #19)
           'mobile/package.json', 'mobile/package-lock.json', 'mobile/eas.json', 'mobile/tsconfig.json'}
DEMO_PATHS = ('dev/', 'unified/', 'versions/', 'index.html')
files = [f for f in subprocess.run(['git', 'diff', '--cached', '--name-only', '--diff-filter=AM'],
                                   capture_output=True, text=True).stdout.split('\n') if f]
bad = []
for f in files:
    if (f.endswith('.json') and f not in JSON_OK) or re.search(r'(backup|export|dump|\.env$|\.pem$|\.key$)', f, re.I):
        bad.append(f + ': JSON-данные, экспорт, резервная копия или файл ключей')
SECRETS = {
    'токен GitHub': r'gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}',
    'ключ API': r'sk-(ant-)?[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}',
    'приватный ключ': r'BEGIN (RSA |OPENSSH |EC )?PRIVATE KEY',
}
PERSONAL = {
    'email': r'[A-Za-z0-9._%+-]+@(?!anthropic\.com|example\.(com|org))[A-Za-z0-9.-]+\.[a-z]{2,}',
    'телефон': r'\+7\s?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}',
}
cur = ''
diff = subprocess.run(['git', 'diff', '--cached', '-U0'], capture_output=True, text=True).stdout
for line in diff.split('\n'):
    if line.startswith('+++ '):
        cur = line[6:] if line.startswith('+++ b/') else ''
        continue
    if not line.startswith('+'):
        continue
    for n, p in SECRETS.items():
        if re.search(p, line):
            bad.append(f'{cur}: {n}: {line[:100]}')
    if cur.startswith(DEMO_PATHS):
        continue
    for n, p in PERSONAL.items():
        if re.search(p, line):
            bad.append(f'{cur}: {n}: {line[:100]}')
if bad:
    print('НЕЛЬЗЯ КОММИТИТЬ:')
    print('\n'.join(bad[:20]))
    sys.exit(1)
print('ok: секретов и персональных данных не найдено')
