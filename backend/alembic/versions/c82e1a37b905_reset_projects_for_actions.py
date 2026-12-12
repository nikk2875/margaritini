"""Reset projects for the new action hierarchy (irreversible)."""

from alembic import op

revision = "c82e1a37b905"
down_revision = "bf39a5c1d2e4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("DELETE FROM dependencies")
    op.execute("DELETE FROM tasks")
    op.execute("DELETE FROM action_task_settings")
    op.execute("DELETE FROM nodes")
    op.execute("DELETE FROM projects")


def downgrade() -> None:
    raise RuntimeError("Deleted projects cannot be restored by downgrading")
