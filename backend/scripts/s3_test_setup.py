"""#30: S3-совместимое ТЕСТОВОЕ хранилище для локального прогона (moto server) — два закрытых бакета и два набора ключей
с раздельными правами, как задумано для MEGAHOST S3:
  api    — чтение/запись только бакета скриншотов;
  backup — чтение бакета скриншотов, чтение/запись/удаление бакета бэкапов;
  restore_api — ключи API «чистого» окружения восстановления: только его пустой бакет скриншотов.
moto проверяет права IAM после первых N действий (INITIAL_NO_AUTH_ACTION_COUNT): N действий этой настройки
выполняются без проверки, всё следующее — с проверкой подписи и политик.

  INITIAL_NO_AUTH_ACTION_COUNT=12 moto_server -p 5100 &
  python scripts/s3_test_setup.py http://127.0.0.1:5100 > /tmp/s3keys.env
"""
import json
import sys

import boto3

EP = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5100'
SCR, BAK, RST = 'nomad-beta-screens', 'nomad-beta-backups', 'nomad-restore-screens'
kw = {'endpoint_url': EP, 'region_name': 'us-east-1', 'aws_access_key_id': 'setup', 'aws_secret_access_key': 'setup'}
s3, iam = boto3.client('s3', **kw), boto3.client('iam', **kw)

POL = {
    'api': [{'Effect': 'Allow', 'Action': ['s3:GetObject', 's3:PutObject'], 'Resource': [f'arn:aws:s3:::{SCR}/*']},
            {'Effect': 'Allow', 'Action': ['s3:ListBucket'], 'Resource': [f'arn:aws:s3:::{SCR}']}],
    'backup': [{'Effect': 'Allow', 'Action': ['s3:GetObject'], 'Resource': [f'arn:aws:s3:::{SCR}/*']},
               {'Effect': 'Allow', 'Action': ['s3:ListBucket'], 'Resource': [f'arn:aws:s3:::{SCR}', f'arn:aws:s3:::{BAK}']},
               {'Effect': 'Allow', 'Action': ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'],
                'Resource': [f'arn:aws:s3:::{BAK}/*']}],
    'restore_api': [{'Effect': 'Allow', 'Action': ['s3:GetObject', 's3:PutObject'], 'Resource': [f'arn:aws:s3:::{RST}/*']},
                    {'Effect': 'Allow', 'Action': ['s3:ListBucket'], 'Resource': [f'arn:aws:s3:::{RST}']}],
}
s3.create_bucket(Bucket=SCR)                       # 1
s3.create_bucket(Bucket=BAK)                       # 2
s3.create_bucket(Bucket=RST)                       # 3
keys = {}
for name, stmts in POL.items():                    # 4..12: по 3 действия на пользователя
    iam.create_user(UserName=f'nomad-{name}')
    iam.put_user_policy(UserName=f'nomad-{name}', PolicyName='p', PolicyDocument=json.dumps({'Version': '2012-10-17', 'Statement': stmts}))
    k = iam.create_access_key(UserName=f'nomad-{name}')['AccessKey']
    keys[name] = (k['AccessKeyId'], k['SecretAccessKey'])
print(f'S3_ENDPOINT={EP}\nS3_SCREENS_BUCKET={SCR}\nBACKUP_S3_BUCKET={BAK}')
print(f'S3_SCREENS_KEY_ID={keys["api"][0]}\nS3_SCREENS_SECRET={keys["api"][1]}')
print(f'BACKUP_S3_KEY_ID={keys["backup"][0]}\nBACKUP_S3_SECRET={keys["backup"][1]}')
print(f'RESTORE_SCREENS_BUCKET={RST}\nRESTORE_SCREENS_KEY_ID={keys["restore_api"][0]}\nRESTORE_SCREENS_SECRET={keys["restore_api"][1]}')
