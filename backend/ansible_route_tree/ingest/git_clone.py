from __future__ import annotations

import logging
import shutil
import time
import uuid
from pathlib import Path
from urllib.parse import urlparse

from git import Repo

from ansible_route_tree.config import get_settings

logger = logging.getLogger(__name__)


def _inject_basic_auth(url: str, username: str | None, password: str | None) -> str:
    if not username:
        return url
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        return url
    host = parsed.netloc
    if "@" in host:
        return url
    userinfo = username
    if password:
        userinfo += f":{password}"
    new_netloc = f"{userinfo}@{host}"
    return parsed._replace(netloc=new_netloc).geturl()


def redact_url(url: str) -> str:
    parsed = urlparse(url)
    if "@" not in parsed.netloc:
        return url
    host = parsed.netloc.split("@")[-1]
    return parsed._replace(netloc=host).geturl()


def clone_repo(
    git_url: str,
    dest: Path,
    *,
    ref: str | None = None,
    username: str | None = None,
    password: str | None = None,
    timeout_seconds: int | None = None,
) -> Path:
    """Clone git repository to dest (directory must not exist or be empty)."""
    settings = get_settings()
    timeout = timeout_seconds if timeout_seconds is not None else settings.clone_timeout_seconds
    clone_url = _inject_basic_auth(git_url, username, password)
    safe_log = redact_url(clone_url)
    logger.info("Cloning %s into %s", safe_log, dest)

    if dest.exists():
        shutil.rmtree(dest, ignore_errors=True)
    dest.parent.mkdir(parents=True, exist_ok=True)

    Repo.clone_from(
        clone_url,
        dest,
        depth=1,
        env={"GIT_TERMINAL_PROMPT": "0"},
    )
    # Shallow clone may not get branch if ref is commit-ish; try checkout
    if ref:
        try:
            repo = Repo(dest)
            repo.git.checkout(ref)
        except Exception as e:  # noqa: BLE001
            logger.warning("Checkout ref %s: %s", ref, e)

    return dest


def dir_size_mb(path: Path) -> float:
    total = 0
    for f in path.rglob("*"):
        if f.is_file():
            total += f.stat().st_size
    return total / (1024 * 1024)
