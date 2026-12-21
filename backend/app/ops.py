"""Эксплуатация закрытой беты (#30, P-B): участники и коды входа, предстартовая проверка, бэкап, восстановление, объём.

    python -m app.ops preflight                       # готовность конфигурации и БД к APP_ENV=beta
    python -m app.ops user add --phone +7… --name "Имя"
    python -m app.ops user code --phone +7… [--hours 24]   # одноразовый код входа: владелец передаёт лично
    python -m app.ops user approve-mechanic --phone +7…    # анкета «На проверке» → MECHANIC (решение владельца)
    python -m app.ops user list
    python -m app.ops club owner --phone +7…
    python -m app.ops backup run | list | status
    python -m app.ops restore --stamp latest --database-url postgresql://… [--screens-dir DIR]
    python -m app.ops usage

SMS нет (этап 21): в бете код входа выдаёт владелец этой командой. Номера в выводе маскируются.
Бэкап работает со своими ключами S3 (BACKUP_S3_*): чтение бакета скриншотов и запись бакета бэкапов. У API их нет.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import secrets
import subprocess
import sys
import tempfile
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import create_engine, func, select, text
from sqlalchemy.orm import Session

from . import db as dbm
from .config import get_settings
from .models import (
    Account,
    ClubFile,
    ClubMember,
    MechanicProfile,
    OtpChallenge,
    RoleGrant,
)
from .security import hmac_hex, now
from .storage import LocalStorage, S3Storage, club_storage, s3_client

SYNTHETIC = '+4477009'   # диапазон Ofcom для вымышленных номеров — им пользуется seed
PROBLEM = 2


def mask(phone: str) -> str:
    return phone[:3] + ' *** ' + phone[-2:] if len(phone) > 6 else '***'


def pg_url(url: str) -> str:
    return url.replace('postgresql+psycopg://', 'postgresql://')


def say(*a):
    print(*a, flush=True)


# ---------------------------------------------------------------- preflight
def preflight(_a) -> int:
    from .main import beta_problems
    st = get_settings()
    probs = beta_problems(st) if st.beta else [f'APP_ENV={st.app_env}: ожидается beta']
    if not (st.backup_s3_bucket and st.backup_s3_key_id and st.backup_s3_secret):
        probs.append('BACKUP_S3_*: бакет и отдельные ключи бэкапа')
    with dbm.new_session() as s:
        mig = s.scalar(text('SELECT version_num FROM alembic_version'))
        synth = s.scalar(select(func.count()).select_from(Account).where(Account.phone.like(SYNTHETIC + '%'))) or 0
        owners = s.scalar(select(func.count()).select_from(ClubMember).where(ClubMember.role == 'owner')) or 0
    if synth:
        probs.append(f'в БД {synth} синтетических аккаунтов ({SYNTHETIC}…) — seed не для беты')
    if not owners:
        probs.append('нет владельца клуба: python -m app.ops club owner --phone …')
    say(f'миграция: {mig}')
    for p in probs:
        say('FAIL', p)
    say('PASS: конфигурация беты готова' if not probs else f'НЕ ГОТОВО: {len(probs)}')
    return 0 if not probs else PROBLEM


# ---------------------------------------------------------------- участники
def _acc(s: Session, phone: str) -> Account:
    a = s.scalars(select(Account).where(Account.phone == phone)).first()
    if a is None:
        raise SystemExit(f'нет аккаунта {mask(phone)}: сначала user add')
    return a


def user(a) -> int:
    st = get_settings()
    with dbm.new_session() as s:
        if a.cmd == 'add':
            if st.beta and a.phone.startswith(SYNTHETIC):
                raise SystemExit('синтетический номер в бете не заводится')
            acc = s.scalars(select(Account).where(Account.phone == a.phone)).first()
            if acc is None:
                acc = Account(phone=a.phone, name=a.name or '')
                s.add(acc)
                s.flush()
                s.add(RoleGrant(account_id=acc.id, role='RIDER'))
                s.commit()
                say(f'создан {mask(a.phone)} · {acc.name} · RIDER')
            else:
                say(f'уже есть {mask(a.phone)} · {acc.name}')
        elif a.cmd == 'code':
            acc = _acc(s, a.phone)
            code = f'{secrets.randbelow(10**6):06d}'
            for old in s.scalars(select(OtpChallenge).where(OtpChallenge.phone == a.phone, OtpChallenge.used_at.is_(None))):
                old.used_at = now()   # прежний невыданный код больше не действует
            s.add(OtpChallenge(phone=a.phone, code_hash=hmac_hex(a.phone + ':' + code), attempts_left=st.otp_attempts,
                               expires_at=now() + timedelta(hours=a.hours)))
            s.commit()
            say(f'код входа для {mask(acc.phone)} ({acc.name}): {code} · действует {a.hours} ч, {st.otp_attempts} попыток.'
                ' Передайте лично; повторная команда отменяет этот код.')
        elif a.cmd == 'approve-mechanic':
            acc = _acc(s, a.phone)
            p = s.get(MechanicProfile, acc.id)
            if p is None or p.verification != 'review':
                raise SystemExit(f'анкета не на проверке ({p.verification if p else "нет анкеты"})')
            p.verification = 'approved'
            g = s.scalars(select(RoleGrant).where(RoleGrant.account_id == acc.id, RoleGrant.role == 'MECHANIC')).first()
            if g is None:
                s.add(RoleGrant(account_id=acc.id, role='MECHANIC'))
            else:
                g.active = True
            s.commit()
            say(f'MECHANIC выдан {mask(acc.phone)} ({p.display_name}) — решение владельца в закрытой бете (P-A не заменяет)')
        elif a.cmd == 'list':
            for acc in s.scalars(select(Account).order_by(Account.created_at)):
                roles = [g.role for g in s.scalars(select(RoleGrant).where(RoleGrant.account_id == acc.id, RoleGrant.active))]
                cm = s.get(ClubMember, acc.id)
                club = '—' if cm is None else ('owner' if cm.role == 'owner' else 'отозван' if cm.revoked_at else 'участник')
                say(f'{mask(acc.phone)} · {acc.name or "—"} · {",".join(roles)} · клуб: {club}')
    return 0


def club(a) -> int:
    from .club import ensure_conversation
    with dbm.new_session() as s:
        acc = _acc(s, a.phone)
        ensure_conversation(s)
        m = s.get(ClubMember, acc.id)
        if m is None:
            s.add(ClubMember(account_id=acc.id, role='owner'))
        else:
            m.role, m.revoked_at = 'owner', None
        s.commit()
        say(f'владелец клуба: {mask(acc.phone)} ({acc.name})')
    return 0


# ---------------------------------------------------------------- бэкап
def backup_client():
    st = get_settings()
    if not (st.backup_s3_bucket and st.backup_s3_key_id):
        raise SystemExit('BACKUP_S3_BUCKET / BACKUP_S3_KEY_ID / BACKUP_S3_SECRET не заданы')
    return s3_client(st.s3_endpoint, st.backup_s3_key_id, st.backup_s3_secret, st.s3_region, st.s3_addressing)


def screens_source(bc):
    """Откуда бэкап читает скриншоты: бакет скриншотов ключами бэкапа (s3) или локальная папка (локальный контур)."""
    st = get_settings()
    return S3Storage(bc, st.s3_screens_bucket) if st.club_storage == 's3' else LocalStorage(st.club_dir)


def manifests(bc) -> list[dict]:
    st = get_settings()
    out, tok = [], None
    while True:
        kw = {'Bucket': st.backup_s3_bucket, 'Prefix': 'manifests/'}
        if tok:
            kw['ContinuationToken'] = tok
        r = bc.list_objects_v2(**kw)
        for o in r.get('Contents', []):
            out.append(json.loads(bc.get_object(Bucket=st.backup_s3_bucket, Key=o['Key'])['Body'].read()))
        if not r.get('IsTruncated'):
            break
        tok = r['NextContinuationToken']
    return sorted(out, key=lambda m: m['stamp'])


def bucket_bytes(c, bucket: str) -> int:
    total, tok = 0, None
    while True:
        kw = {'Bucket': bucket}
        if tok:
            kw['ContinuationToken'] = tok
        r = c.list_objects_v2(**kw)
        total += sum(o['Size'] for o in r.get('Contents', []))
        if not r.get('IsTruncated'):
            return total
        tok = r['NextContinuationToken']


def usage_numbers(bc) -> dict:
    st = get_settings()
    scr = bucket_bytes(bc, st.s3_screens_bucket) if st.club_storage == 's3' else sum(
        p.stat().st_size for p in Path(st.club_dir).glob('*') if p.is_file())
    bak = bucket_bytes(bc, st.backup_s3_bucket)
    pct = round(100 * (scr + bak) / st.s3_quota_bytes, 2)
    return {'screens_bytes': scr, 'backups_bytes': bak, 'quota_bytes': st.s3_quota_bytes, 'percent': pct,
            'level': 'critical' if pct >= 90 else 'warning' if pct >= 70 else 'ok'}


def write_status(st, status: dict, bc=None):
    Path(st.backup_status_file).parent.mkdir(parents=True, exist_ok=True)
    tmp = Path(st.backup_status_file + '.part')
    tmp.write_text(json.dumps(status, ensure_ascii=False, indent=1))
    tmp.replace(st.backup_status_file)
    if bc is not None:
        try:
            bc.put_object(Bucket=st.backup_s3_bucket, Key='status/last.json', Body=json.dumps(status).encode(),
                          ContentType='application/json')
        except Exception as e:  # noqa: BLE001 — статус в бакете вторичен, локальный файл уже записан
            say('WARN статус в бакет не записан:', type(e).__name__)


def backup_run(_a) -> int:
    st = get_settings()
    started = datetime.now(UTC)
    stamp = started.strftime('%Y%m%dT%H%M%SZ')
    status = {'ok': False, 'stamp': stamp, 'started_at': started.isoformat(), 'step': 'init'}
    bc = None
    try:
        bc = backup_client()
        src = screens_source(bc)
        # 1. момент среза: все строки club_file, попавшие в дамп, созданы не позже него (файл кладётся до commit)
        with dbm.new_session() as s:
            t0 = s.scalar(text('SELECT now()'))
            mig = s.scalar(text('SELECT version_num FROM alembic_version'))
        status['step'] = 'pg_dump'
        with tempfile.TemporaryDirectory() as td:
            dump = Path(td) / f'{stamp}.dump'
            r = subprocess.run(['pg_dump', '--format=custom', '--no-owner', '--no-privileges', '-f', str(dump),
                                pg_url(st.database_url)], capture_output=True, text=True, check=False)
            if r.returncode != 0:
                raise RuntimeError(f'pg_dump: {r.stderr.strip()[-300:]}')
            data = dump.read_bytes()
        sha = hashlib.sha256(data).hexdigest()
        # 2. скриншоты на момент среза — согласованно с дампом (лишние, добавленные после, не мешают)
        with dbm.new_session() as s:
            files = [(str(f.id), f.sha256) for f in s.scalars(select(ClubFile).where(ClubFile.created_at <= t0))]
        status['step'] = 'screens'
        have = set()
        tok = None
        while True:
            kw = {'Bucket': st.backup_s3_bucket, 'Prefix': 'screens/'}
            if tok:
                kw['ContinuationToken'] = tok
            r2 = bc.list_objects_v2(**kw)
            have |= {o['Key'][8:] for o in r2.get('Contents', [])}
            if not r2.get('IsTruncated'):
                break
            tok = r2['NextContinuationToken']
        copied = 0
        for fid, fsha in files:
            if fid in have:
                continue          # объекты неизменяемы: уже скопированный не копируется повторно
            body = src.get(fid)
            if body is None:
                raise RuntimeError(f'скриншот {fid} есть в БД, но нет в хранилище')
            if hashlib.sha256(body).hexdigest() != fsha:
                raise RuntimeError(f'скриншот {fid}: контрольная сумма не совпадает')
            bc.put_object(Bucket=st.backup_s3_bucket, Key=f'screens/{fid}', Body=body)
            copied += 1
        # 3. дамп и опись
        status['step'] = 'upload'
        bc.put_object(Bucket=st.backup_s3_bucket, Key=f'db/{stamp}.dump', Body=data)
        man = {'stamp': stamp, 'created_at': started.isoformat(), 'snapshot_at': t0.isoformat(), 'migration': mig,
               'db_key': f'db/{stamp}.dump', 'db_bytes': len(data), 'db_sha256': sha,
               'screens': [{'id': fid, 'sha256': fsha} for fid, fsha in files]}
        bc.put_object(Bucket=st.backup_s3_bucket, Key=f'manifests/{stamp}.json', Body=json.dumps(man).encode(),
                      ContentType='application/json')
        # 4. хранение: последние BACKUP_KEEP копий; скриншоты, на которые не ссылается ни одна оставшаяся опись, — удалить
        status['step'] = 'retention'
        mans = manifests(bc)
        drop, keep = mans[:-st.backup_keep], mans[-st.backup_keep:]
        for m in drop:
            bc.delete_object(Bucket=st.backup_s3_bucket, Key=m['db_key'])
            bc.delete_object(Bucket=st.backup_s3_bucket, Key=f"manifests/{m['stamp']}.json")
        needed = {x['id'] for m in keep for x in m['screens']}
        gone = 0
        for fid in sorted((have | {f for f, _ in files}) - needed):
            bc.delete_object(Bucket=st.backup_s3_bucket, Key=f'screens/{fid}')
            gone += 1
        status.update({'ok': True, 'step': 'done', 'finished_at': datetime.now(UTC).isoformat(), 'migration': mig,
                       'db_bytes': len(data), 'db_sha256': sha, 'screens_total': len(files), 'screens_copied': copied,
                       'kept': [m['stamp'] for m in keep], 'deleted_backups': [m['stamp'] for m in drop],
                       'deleted_screens': gone, 'usage': usage_numbers(bc)})
        write_status(st, status, bc)
        u = status['usage']
        say(f"PASS бэкап {stamp}: БД {len(data)} Б, скриншотов {len(files)} (новых {copied}); копий {len(keep)}; "
            f"объём {u['percent']} % из {u['quota_bytes'] // 1024**3} ГБ ({u['level']})")
        return 0 if u['level'] != 'critical' else PROBLEM
    except Exception as e:  # noqa: BLE001 — любая ошибка: понятный статус и ненулевой код для systemd OnFailure
        status.update({'ok': False, 'finished_at': datetime.now(UTC).isoformat(),
                       'error': f'{type(e).__name__}: {str(e)[:400]}'})
        write_status(st, status, bc)
        print(f"FAIL бэкап {stamp} на шаге «{status['step']}»: {status['error']}", file=sys.stderr, flush=True)
        return PROBLEM


def backup_list(_a) -> int:
    for m in manifests(backup_client()):
        say(f"{m['stamp']} · миграция {m['migration']} · БД {m['db_bytes']} Б · скриншотов {len(m['screens'])}")
    return 0


def backup_status(a) -> int:
    """Для мониторинга и OnFailure: ненулевой код, если последний бэкап с ошибкой или старше max-age часов."""
    st = get_settings()
    p = Path(st.backup_status_file)
    if not p.exists():
        say('FAIL бэкапов ещё не было')
        return PROBLEM
    s = json.loads(p.read_text())
    age = (datetime.now(UTC) - datetime.fromisoformat(s.get('finished_at') or s['started_at'])).total_seconds() / 3600
    if not s.get('ok'):
        say(f"FAIL последний бэкап {s['stamp']} — ошибка на шаге «{s.get('step')}»: {s.get('error')}")
        return PROBLEM
    if age > a.max_age:
        say(f"FAIL последний успешный бэкап {s['stamp']} — {age:.1f} ч назад (порог {a.max_age} ч)")
        return PROBLEM
    u = s.get('usage', {})
    say(f"PASS последний бэкап {s['stamp']} — {age:.1f} ч назад; копий {len(s.get('kept', []))}; объём {u.get('percent')} % ({u.get('level')})")
    return 0 if u.get('level') != 'critical' else PROBLEM


def usage(_a) -> int:
    u = usage_numbers(backup_client())
    say(f"скриншоты {u['screens_bytes'] / 1024**2:.1f} МБ · бэкапы {u['backups_bytes'] / 1024**2:.1f} МБ · "
        f"{u['percent']} % из {u['quota_bytes'] // 1024**3} ГБ · {u['level']}")
    return {'ok': 0, 'warning': 1, 'critical': PROBLEM}[u['level']]


# ---------------------------------------------------------------- восстановление
def restore(a) -> int:
    """Восстановление в ЧИСТОЕ окружение: пустая БД (без таблиц приложения) и хранилище скриншотов этого окружения
    (настройки CLUB_STORAGE/S3_SCREENS_* или --screens-dir). Проверяет контрольные суммы дампа и каждого файла."""
    st = get_settings()
    bc = backup_client()
    mans = manifests(bc)
    if not mans:
        raise SystemExit('нет ни одной копии')
    m = mans[-1] if a.stamp == 'latest' else next((x for x in mans if x['stamp'] == a.stamp), None)
    if m is None:
        raise SystemExit(f'копии {a.stamp} нет; есть: ' + ', '.join(x['stamp'] for x in mans))
    url = pg_url(a.database_url)
    eng = create_engine(url.replace('postgresql://', 'postgresql+psycopg://'))
    with eng.connect() as c:
        if c.scalar(text("SELECT to_regclass('public.account')")) is not None:
            raise SystemExit('целевая БД не пустая (есть таблица account) — восстановление только в чистую БД')
    data = bc.get_object(Bucket=st.backup_s3_bucket, Key=m['db_key'])['Body'].read()
    if hashlib.sha256(data).hexdigest() != m['db_sha256']:
        raise SystemExit('контрольная сумма дампа не совпадает')
    with tempfile.TemporaryDirectory() as td:
        f = Path(td) / 'db.dump'
        f.write_bytes(data)
        r = subprocess.run(['pg_restore', '--no-owner', '--no-privileges', '--exit-on-error', '-d', url, str(f)],
                           capture_output=True, text=True, check=False)
        if r.returncode != 0:
            raise SystemExit(f'pg_restore: {r.stderr.strip()[-400:]}')
    target = LocalStorage(a.screens_dir) if a.screens_dir else club_storage()
    for x in m['screens']:
        body = bc.get_object(Bucket=st.backup_s3_bucket, Key=f"screens/{x['id']}")['Body'].read()
        if hashlib.sha256(body).hexdigest() != x['sha256']:
            raise SystemExit(f"скриншот {x['id']}: контрольная сумма не совпадает")
        target.put(x['id'], body, 'image/png' if body.startswith(b'\x89PNG') else 'image/jpeg')
    with eng.connect() as c:
        mig = c.scalar(text('SELECT version_num FROM alembic_version'))
        n = c.scalar(text('SELECT count(*) FROM club_file WHERE created_at <= :t'), {'t': m['snapshot_at']})
    ok = mig == m['migration'] and n == len(m['screens'])
    say(f"{'PASS' if ok else 'FAIL'} восстановлено {m['stamp']}: миграция {mig}, скриншотов {len(m['screens'])} "
        f"(в БД {n}), хранилище {target.kind}")
    return 0 if ok else PROBLEM


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog='python -m app.ops', description=__doc__.split('\n')[0])
    sub = ap.add_subparsers(dest='group', required=True)
    sub.add_parser('preflight').set_defaults(fn=preflight)
    u = sub.add_parser('user')
    u.add_argument('cmd', choices=['add', 'code', 'approve-mechanic', 'list'])
    u.add_argument('--phone', default='')
    u.add_argument('--name', default='')
    u.add_argument('--hours', type=int, default=24)
    u.set_defaults(fn=user)
    c = sub.add_parser('club')
    c.add_argument('cmd', choices=['owner'])
    c.add_argument('--phone', required=True)
    c.set_defaults(fn=club)
    b = sub.add_parser('backup')
    b.add_argument('cmd', choices=['run', 'list', 'status'])
    b.add_argument('--max-age', type=float, default=26.0, help='status: допустимый возраст последнего бэкапа, ч')
    b.set_defaults(fn=lambda a: {'run': backup_run, 'list': backup_list, 'status': backup_status}[a.cmd](a))
    r = sub.add_parser('restore')
    r.add_argument('--stamp', default='latest')
    r.add_argument('--database-url', required=True)
    r.add_argument('--screens-dir', default='')
    r.set_defaults(fn=restore)
    sub.add_parser('usage').set_defaults(fn=usage)
    a = ap.parse_args(argv)
    if a.group == 'user' and a.cmd != 'list' and not a.phone:
        ap.error('--phone обязателен')
    t = time.monotonic()
    rc = a.fn(a)
    if os.environ.get('NOMAD_OPS_TIMING'):
        say(f'({time.monotonic() - t:.1f} с)')
    return rc


if __name__ == '__main__':
    sys.exit(main())
