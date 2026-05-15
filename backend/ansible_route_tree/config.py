from __future__ import annotations

import os
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="ART_", env_file=".env", extra="ignore")

    workspace_root: Path = Path("./.art-workspaces")
    session_ttl_seconds: int = 3600
    clone_timeout_seconds: int = 120
    max_repo_mb: int = 200
    galaxy_base_url: str = "https://galaxy.ansible.com"


def get_settings() -> Settings:
    return Settings()


def workspace_root_resolved() -> Path:
    s = get_settings()
    root = s.workspace_root
    if not root.is_absolute():
        root = (Path.cwd() / root).resolve()
    root.mkdir(parents=True, exist_ok=True)
    return root
