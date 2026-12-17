"""Оценка исполнителя по подтверждённому заказу и одноразовый код прибытия/передачи A3 (этап 19, #29).

Оценка — экран 20, MVP_SCOPE «Рейтинги по подтверждённым заказам».

Обратно совместимо: новая таблица rating и два счётчика в mechanic_profile (по умолчанию 0).
Одна оценка на сделку; ставит только заказчик и только после подтверждения завершения (confirmed / paid).
Модерация отзывов — P-A (админ-панель), здесь не реализуется.
A3: таблица handover — одноразовый 6-значный код на сделку. Код видит только заказчик; исполнитель вводит его при
встрече. Подтверждение кодом не меняет статус услуги, не согласует смету и не означает оплату. 5 неверных попыток — блок.

Revision ID: 0005
Revises: 0004
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision = '0005'
down_revision = '0004'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'rating',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('deal_id', UUID(as_uuid=True), sa.ForeignKey('deal.id', ondelete='RESTRICT'), nullable=False, unique=True),
        sa.Column('rater_id', UUID(as_uuid=True), sa.ForeignKey('account.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('ratee_id', UUID(as_uuid=True), sa.ForeignKey('account.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('stars', sa.SmallInteger, nullable=False),
        sa.Column('comment', sa.Text, nullable=False, server_default=''),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint('stars BETWEEN 1 AND 5', name='ck_rating_stars'),
    )
    op.create_index('ix_rating_ratee', 'rating', ['ratee_id'])
    op.create_table(
        'handover',
        sa.Column('deal_id', UUID(as_uuid=True), sa.ForeignKey('deal.id', ondelete='RESTRICT'), primary_key=True),
        sa.Column('code', sa.String(6), nullable=False),
        sa.Column('attempts', sa.SmallInteger, nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('confirmed_at', sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column('mechanic_profile', sa.Column('rating_sum', sa.Integer, nullable=False, server_default='0'))
    op.add_column('mechanic_profile', sa.Column('rating_count', sa.Integer, nullable=False, server_default='0'))


def downgrade():
    op.drop_column('mechanic_profile', 'rating_count')
    op.drop_column('mechanic_profile', 'rating_sum')
    op.drop_table('handover')
    op.drop_index('ix_rating_ratee', 'rating')
    op.drop_table('rating')
