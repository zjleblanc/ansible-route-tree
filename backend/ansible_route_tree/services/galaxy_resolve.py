from __future__ import annotations

import json
import logging
from pathlib import Path

from ansible_route_tree.galaxy.client import GalaxyClient

logger = logging.getLogger(__name__)


def collection_key_from_extract_root(extract_root: Path) -> str | None:
    manifest = extract_root / "MANIFEST.json"
    if not manifest.is_file():
        return None
    try:
        data = json.loads(manifest.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    ci = data.get("collection_info") or {}
    ns = ci.get("namespace")
    name = ci.get("name")
    if isinstance(ns, str) and isinstance(name, str):
        return f"{ns}.{name}"
    return None


def fetch_missing_collections(
    session_dir: Path,
    missing_keys: list[tuple[str, str]],
    warnings: list[str],
) -> dict[str, Path]:
    """missing_keys: list of (namespace, name). Returns map collection_key -> extract root."""
    galaxy_dir = session_dir / "galaxy_cache"
    galaxy_dir.mkdir(parents=True, exist_ok=True)
    client = GalaxyClient()
    out: dict[str, Path] = {}
    for ns, name in missing_keys:
        key = f"{ns}.{name}"
        if key in out:
            continue
        try:
            ver = client.latest_version(ns, name)
            if not ver:
                warnings.append(f"Galaxy: no published version for {key}")
                continue
            root = client.download_collection(ns, name, ver, galaxy_dir / key.replace(".", "_"))
            ck = collection_key_from_extract_root(root)
            if ck:
                out[ck] = root
            else:
                warnings.append(f"Galaxy: could not read MANIFEST for {key} at {root}")
        except Exception as e:  # noqa: BLE001
            logger.exception("Galaxy fetch failed for %s.%s", ns, name)
            warnings.append(f"Galaxy fetch failed for {key}: {e}")
    return out
