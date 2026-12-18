"""Бета-клуб NOMAD (#23): закрытая группа по приглашениям, скриншоты в закрытом хранилище, очередь владельца.

Обратно совместимо: новые таблицы и два столбца message со значениями по умолчанию (reply_to NULL, kind 'text').
Чат сделки не меняется: группа клуба — conversation.kind='group' (заложено в 0004), доступ — только через club_member,
в /v1/conversations она не попадает (там участие по conversation_member).
Коды приглашений хранятся только как SHA-256. Файлы — в папке CLUB_DIR на сервере, в БД — метаданные.

Revision ID: 0006
Revises: 0005
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision = '0006'
down_revision = '0005'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('message', sa.Column('reply_to', sa.BigInteger, sa.ForeignKey('message.id', ondelete='RESTRICT'),
                                       nullable=True))
    op.add_column('message', sa.Column('kind', sa.String(10), nullable=False, server_default='text'))
    op.create_check_constraint('ck_message_kind', 'message', "kind IN ('text','decision')")
    op.create_table(
        'club_invite',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('code_hash', sa.String(64), nullable=False, unique=True),
        sa.Column('label', sa.String(80), nullable=False, server_default=''),
        sa.Column('role_hint', sa.String(8), nullable=False, server_default='any'),
        sa.Column('created_by', UUID(as_uuid=True), sa.ForeignKey('account.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('used_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('used_by', UUID(as_uuid=True), sa.ForeignKey('account.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("role_hint IN ('rider','mechanic','any')", name='ck_club_invite_role'),
    )
    op.create_table(
        'club_member',
        sa.Column('account_id', UUID(as_uuid=True), sa.ForeignKey('account.id', ondelete='RESTRICT'), primary_key=True),
        sa.Column('role', sa.String(8), nullable=False, server_default='member'),
        sa.Column('invite_id', UUID(as_uuid=True), sa.ForeignKey('club_invite.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('joined_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('last_read_id', sa.BigInteger, nullable=False, server_default='0'),
        sa.CheckConstraint("role IN ('owner','member')", name='ck_club_member_role'),
    )
    op.create_table(
        'club_file',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('uploader_id', UUID(as_uuid=True), sa.ForeignKey('account.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('mime', sa.String(20), nullable=False),
        sa.Column('bytes', sa.Integer, nullable=False),
        sa.Column('sha256', sa.String(64), nullable=False),
        sa.Column('message_id', sa.BigInteger, sa.ForeignKey('message.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    # повтор загрузки узнаётся по (загрузивший, sha256) среди ещё не прикреплённых; тот же скриншот в новом сообщении —
    # новый объект, поэтому индекс не уникальный
    op.create_index('ix_club_file_dedup', 'club_file', ['uploader_id', 'sha256'])
    op.create_table(
        'club_review',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('message_id', sa.BigInteger, sa.ForeignKey('message.id', ondelete='RESTRICT'), nullable=False,
                  unique=True),
        sa.Column('added_by', UUID(as_uuid=True), sa.ForeignKey('account.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('status', sa.String(8), nullable=False, server_default='check'),
        sa.Column('note', sa.Text, nullable=False, server_default=''),
        sa.Column('issue_url', sa.String(300), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('check','plan','later','closed')", name='ck_club_review_status'),
    )


def downgrade():
    op.drop_table('club_review')
    op.drop_table('club_file')
    op.drop_table('club_member')
    op.drop_table('club_invite')
    op.drop_constraint('ck_message_kind', 'message')
    op.drop_column('message', 'kind')
    op.drop_column('message', 'reply_to')
