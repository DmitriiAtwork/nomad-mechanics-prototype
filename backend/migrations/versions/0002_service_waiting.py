"""Статус услуги «waiting»: эвакуатор до мастерской ждёт выбора мастерской (как в принятом прототипе).

Revision ID: 0002
Revises: 0001
"""
from alembic import op

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None

OLD = ("'searching', 'offers', 'assigned', 'on_way', 'arrived', 'picked_up', 'delivered', 'received', 'estimate', "
       "'approved', 'in_work', 'done', 'confirmed', 'paid', 'cancelled'")


def upgrade():
    op.drop_constraint('ck_service_status', 'service', type_='check')
    op.create_check_constraint('ck_service_status', 'service', f"status IN ('waiting', {OLD})")


def downgrade():
    op.execute("UPDATE service SET status = 'searching' WHERE status = 'waiting'")
    op.drop_constraint('ck_service_status', 'service', type_='check')
    op.create_check_constraint('ck_service_status', 'service', f'status IN ({OLD})')
