"""Публичная точка и адрес исполнителя (этап 18, #24): для маркера на карте, карточки и маршрута R-ROUTE-2.

Обратно совместимо: два nullable-поля; точная «база» (base) по-прежнему не раскрывается.
Публичная точка задаётся исполнителем отдельно — мастерская обычно публикует адрес, выездной механик может не публиковать.

Revision ID: 0003
Revises: 0002
"""
import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geography

revision = '0003'
down_revision = '0002'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('mechanic_profile', sa.Column('public_point', Geography('POINT', srid=4326, spatial_index=False),
                                                nullable=True))
    op.add_column('mechanic_profile', sa.Column('public_address', sa.String(200), nullable=True))


def downgrade():
    op.drop_column('mechanic_profile', 'public_address')
    op.drop_column('mechanic_profile', 'public_point')
