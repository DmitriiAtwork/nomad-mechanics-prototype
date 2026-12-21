"""#30 (B-024): журнал неудачных вводов кода приглашения — ограничение перебора кодов на аккаунт.

Обратно совместимо: одна новая таблица.

Revision ID: 0007
Revises: 0006
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision = '0007'
down_revision = '0006'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'club_join_fail',
        sa.Column('id', sa.BigInteger, sa.Identity(), primary_key=True),
        sa.Column('account_id', UUID(as_uuid=True), sa.ForeignKey('account.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('reason', sa.String(16), nullable=False),
        sa.Column('at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_club_join_fail_account_at', 'club_join_fail', ['account_id', 'at'])


def downgrade():
    op.drop_table('club_join_fail')
