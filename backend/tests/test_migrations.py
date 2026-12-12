from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from app.core.config import BACKEND_ROOT, settings
from app.db.database import Base
from app.models.models import (
    ActionTaskSettings,
    Dependency,
    Node,
    NodeType,
    Project,
    Task,
)
from sqlalchemy import create_engine, inspect, select
from sqlalchemy.orm import Session


def alembic_config() -> Config:
    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "alembic"))
    return config


def test_alembic_ini_does_not_pin_a_database_url() -> None:
    assert not (alembic_config().get_main_option("sqlalchemy.url") or "").strip()


def test_migrations_build_the_model_schema(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    url = f"sqlite:///{tmp_path / 'migration_check.db'}"
    monkeypatch.setattr(settings, "database_url", url)
    command.upgrade(alembic_config(), "head")

    inspector = inspect(create_engine(url))
    assert set(inspector.get_table_names()) == set(Base.metadata.tables) | {
        "alembic_version"
    }
    for name, table in Base.metadata.tables.items():
        migrated = {column["name"] for column in inspector.get_columns(name)}
        assert migrated == {column.name for column in table.columns}


def test_upgrade_removes_existing_project_data(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    url = f"sqlite:///{tmp_path / 'old.db'}"
    monkeypatch.setattr(settings, "database_url", url)
    command.upgrade(alembic_config(), "bf39a5c1d2e4")
    engine = create_engine(url)
    with Session(engine) as db:
        db.add(Project(id="p", name="Old project"))
        db.flush()
        db.add(Node(id="g", project_id="p", text="Goal", node_type=NodeType.GOAL))
        db.flush()
        db.add(
            Node(
                id="a",
                project_id="p",
                parent_id="g",
                text="Action",
                node_type=NodeType.ACTION,
            )
        )
        db.flush()
        db.add_all(
            [
                Task(id="t", action_id="a", text="Task"),
                ActionTaskSettings(action_id="a"),
                Dependency(
                    id="d", project_id="p", predecessor_id="a", successor_id="g"
                ),
            ]
        )
        db.commit()
    command.upgrade(alembic_config(), "head")
    with Session(engine) as db:
        for model in (Project, Node, Task, ActionTaskSettings, Dependency):
            assert db.scalars(select(model)).all() == []
