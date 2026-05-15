from __future__ import annotations

from pathlib import Path
from typing import Any

from ruamel.yaml import YAML

_yaml = YAML(typ="safe")


def load_yaml(path: Path) -> Any:
    text = path.read_text(encoding="utf-8", errors="replace")
    return _yaml.load(text)
