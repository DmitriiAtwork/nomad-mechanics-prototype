"""Хранилище скриншотов Бета-клуба (#23, P-B #30).

local — папка CLUB_DIR (локальный контур и тесты).
s3 — закрытый S3-совместимый бакет (закрытая бета: MEGAHOST S3). Бакет не публичный: файл получает только API
после проверки членства в клубе (app/club.py) и отдаёт его участнику сам. Подписанных ссылок нет — отзыв доступа
действует сразу, прямой адрес объекта без ключей S3 не открывается.
Ключ объекта — id файла (UUID); объекты не изменяются и не удаляются приложением.
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Protocol

from .config import get_settings


class Storage(Protocol):
    kind: str

    def put(self, key: str, data: bytes, mime: str) -> None: ...
    def get(self, key: str) -> bytes | None: ...
    def exists(self, key: str) -> bool: ...


class LocalStorage:
    kind = 'local'

    def __init__(self, root: str):
        self.root = Path(root)

    def _p(self, key: str) -> Path:
        self.root.mkdir(parents=True, exist_ok=True)
        return self.root / key

    def put(self, key: str, data: bytes, mime: str) -> None:
        tmp = self._p(f'{key}.part')
        tmp.write_bytes(data)
        tmp.replace(self._p(key))

    def get(self, key: str) -> bytes | None:
        p = self._p(key)
        return p.read_bytes() if p.exists() else None

    def exists(self, key: str) -> bool:
        return self._p(key).exists()


def s3_client(endpoint: str, key_id: str, secret: str, region: str, addressing: str):
    import boto3
    from botocore.config import Config
    return boto3.client('s3', endpoint_url=endpoint or None, aws_access_key_id=key_id, aws_secret_access_key=secret,
                        region_name=region, config=Config(s3={'addressing_style': addressing}, retries={'max_attempts': 3},
                                                          connect_timeout=5, read_timeout=30))


class S3Storage:
    kind = 's3'

    def __init__(self, client, bucket: str, prefix: str = ''):
        self.c, self.bucket, self.prefix = client, bucket, prefix

    def put(self, key: str, data: bytes, mime: str) -> None:
        self.c.put_object(Bucket=self.bucket, Key=self.prefix + key, Body=data, ContentType=mime)

    def get(self, key: str) -> bytes | None:
        try:
            return self.c.get_object(Bucket=self.bucket, Key=self.prefix + key)['Body'].read()
        except self.c.exceptions.NoSuchKey:
            return None

    def exists(self, key: str) -> bool:
        from botocore.exceptions import ClientError
        try:
            self.c.head_object(Bucket=self.bucket, Key=self.prefix + key)
            return True
        except ClientError as e:
            if e.response.get('Error', {}).get('Code') in ('404', 'NoSuchKey', 'NotFound'):
                return False
            raise


@lru_cache
def club_storage() -> Storage:
    st = get_settings()
    if st.club_storage == 's3':
        return S3Storage(s3_client(st.s3_endpoint, st.s3_screens_key_id, st.s3_screens_secret, st.s3_region,
                                   st.s3_addressing), st.s3_screens_bucket)
    return LocalStorage(st.club_dir)
