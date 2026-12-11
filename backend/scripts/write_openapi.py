"""Запись схемы OpenAPI в backend/openapi/openapi.yaml (схема собирается из кода, БД не нужна).

APP_ENV=local python scripts/write_openapi.py
В работающем API та же схема доступна как JSON: /v1/openapi.json.
"""
import os
import sys

import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
os.environ.setdefault('APP_ENV', 'local')

from app.main import create_app  # noqa: E402

out = os.path.join(ROOT, 'openapi', 'openapi.yaml')
spec = create_app().openapi()
with open(out, 'w') as f:
    yaml.safe_dump(spec, f, allow_unicode=True, sort_keys=False, width=120)
print(out, len(spec['paths']), 'paths')
