from __future__ import annotations

import tarfile
from pathlib import Path

import httpx

from ansible_route_tree.config import get_settings


class GalaxyClient:
    def __init__(self, base_url: str | None = None) -> None:
        s = get_settings()
        self.base = (base_url or s.galaxy_base_url).rstrip("/")

    def latest_version(self, namespace: str, name: str) -> str | None:
        url = f"{self.base}/api/v3/plugin/ansible/content/published/collections/index/{namespace}/{name}/versions/"
        with httpx.Client(timeout=60.0) as client:
            r = client.get(url, params={"limit": 200})
            if r.status_code == 404:
                return None
            r.raise_for_status()
            data = r.json()
        results = data.get("data") or data.get("results") or []
        versions = [str(v.get("version", "")) for v in results if v.get("version")]
        if not versions:
            return None
        return sorted(versions, key=_semver_tuple)[-1]

    def version_detail(self, namespace: str, name: str, version: str) -> dict:
        url = (
            f"{self.base}/api/v3/plugin/ansible/content/published/collections/index/"
            f"{namespace}/{name}/versions/{version}/"
        )
        with httpx.Client(timeout=60.0) as client:
            r = client.get(url)
            if r.status_code == 404:
                return {}
            r.raise_for_status()
            return r.json()

    def download_collection(self, namespace: str, name: str, version: str, dest_dir: Path) -> Path:
        detail = self.version_detail(namespace, name, version)
        download_url = detail.get("download_url")
        if not download_url:
            raise RuntimeError(f"No download_url for {namespace}.{name}:{version}")
        dest_dir.mkdir(parents=True, exist_ok=True)
        with httpx.Client(timeout=120.0, follow_redirects=True) as client:
            r = client.get(download_url)
            r.raise_for_status()
            content = r.content
        filename = f"{namespace}-{name}-{version}.tar.gz"
        archive_path = dest_dir / filename.replace("/", "_")
        archive_path.write_bytes(content)
        extract_root = dest_dir / f"extract_{namespace}_{name}_{version}".replace("/", "_")
        if extract_root.exists():
            import shutil

            shutil.rmtree(extract_root)
        extract_root.mkdir(parents=True)
        _safe_extract_tar(archive_path, extract_root)
        return extract_root


def _semver_tuple(v: str) -> tuple[int, ...]:
    parts = []
    for p in v.replace("-", ".").split("."):
        if p.isdigit():
            parts.append(int(p))
        else:
            nums = "".join(ch for ch in p if ch.isdigit())
            parts.append(int(nums) if nums else 0)
    return tuple(parts)


def _safe_extract_tar(archive: Path, dest: Path) -> None:
    dest_resolved = dest.resolve()
    with tarfile.open(archive, "r:*") as tf:
        for m in tf.getmembers():
            if m.name.startswith("/") or ".." in Path(m.name).parts:
                raise ValueError(f"Unsafe path in archive: {m.name}")
            target = (dest / m.name).resolve()
            try:
                target.relative_to(dest_resolved)
            except ValueError as e:
                raise ValueError(f"Unsafe path in archive: {m.name}") from e
        tf.extractall(dest)
