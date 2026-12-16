"""Чат по сделке и уведомления внутри приложения (этап 19, #27).

Обратно совместимо: только новые таблицы. Для уже существующих сделок создаются диалоги и участники
(заказчик и исполнитель), чтобы переписка была доступна и по старым заказам.

- conversation: диалог; kind = 'deal' (одна сделка — один диалог). Поле kind и таблица участников
  заложены для групповых диалогов бета-клуба (#23) без изменения правил доступа.
- conversation_member: участник, роль, отметка прочтения (last_read_id), выход (left_at).
- message: сообщение; id — порядок; (conversation, author, client_msg_id) уникален — идемпотентность отправки;
  attachments — интерфейс вложений (в этом блоке только пустой список).
- notification: уведомление внутри приложения; id — курсор дозагрузки после пропуска или перезапуска.

Revision ID: 0004
Revises: 0003
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB, UUID

revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'conversation',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('kind', sa.String(12), nullable=False),
        sa.Column('deal_id', UUID(as_uuid=True), sa.ForeignKey('deal.id', ondelete='RESTRICT'), nullable=True, unique=True),
        sa.Column('title', sa.String(120), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("kind IN ('deal','group')", name='ck_conversation_kind'),
        sa.CheckConstraint("(kind = 'deal') = (deal_id IS NOT NULL)", name='ck_conversation_deal'),
    )
    op.create_table(
        'conversation_member',
        sa.Column('conversation_id', UUID(as_uuid=True), sa.ForeignKey('conversation.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('account_id', UUID(as_uuid=True), sa.ForeignKey('account.id', ondelete='RESTRICT'), primary_key=True),
        sa.Column('role', sa.String(12), nullable=False),
        sa.Column('last_read_id', sa.BigInteger, nullable=False, server_default='0'),
        sa.Column('joined_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('left_at', sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("role IN ('requester','executor','member','moderator')", name='ck_member_role'),
    )
    op.create_index('ix_member_account', 'conversation_member', ['account_id'])
    op.create_table(
        'message',
        sa.Column('id', sa.BigInteger, primary_key=True, autoincrement=True),
        sa.Column('conversation_id', UUID(as_uuid=True), sa.ForeignKey('conversation.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('author_id', UUID(as_uuid=True), sa.ForeignKey('account.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('client_msg_id', sa.String(80), nullable=False),
        sa.Column('text', sa.Text, nullable=False),
        sa.Column('attachments', JSONB, nullable=False, server_default='[]'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('conversation_id', 'author_id', 'client_msg_id', name='uq_message_client_id'),
    )
    op.create_index('ix_message_conv', 'message', ['conversation_id', 'id'])
    op.create_table(
        'notification',
        sa.Column('id', sa.BigInteger, primary_key=True, autoincrement=True),
        sa.Column('account_id', UUID(as_uuid=True), sa.ForeignKey('account.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('kind', sa.String(16), nullable=False),
        sa.Column('data', JSONB, nullable=False, server_default='{}'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('read_at', sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index('ix_notification_account', 'notification', ['account_id', 'id'])
    # диалоги для существующих сделок
    op.execute("""
        INSERT INTO conversation (id, kind, deal_id, created_at)
        SELECT gen_random_uuid(), 'deal', d.id, d.created_at FROM deal d
        WHERE NOT EXISTS (SELECT 1 FROM conversation c WHERE c.deal_id = d.id)""")
    op.execute("""
        INSERT INTO conversation_member (conversation_id, account_id, role, joined_at)
        SELECT c.id, d.requester_id, 'requester', c.created_at FROM conversation c JOIN deal d ON d.id = c.deal_id
        UNION ALL
        SELECT c.id, d.executor_id, 'executor', c.created_at FROM conversation c JOIN deal d ON d.id = c.deal_id
        ON CONFLICT DO NOTHING""")


def downgrade():
    op.drop_index('ix_notification_account', 'notification')
    op.drop_table('notification')
    op.drop_index('ix_message_conv', 'message')
    op.drop_table('message')
    op.drop_index('ix_member_account', 'conversation_member')
    op.drop_table('conversation_member')
    op.drop_table('conversation')
