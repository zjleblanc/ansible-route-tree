from __future__ import annotations

import re
from typing import Any

# namespace.collection.module or ansible.builtin.debug
FQCN_RE = re.compile(
    r"\b([a-z0-9_]{2,})\.([a-z0-9_]{2,})\.([a-z0-9_]+)\b",
    re.IGNORECASE,
)

RESERVED_TASK_KEYS = {
    "name",
    "when",
    "failed_when",
    "changed_when",
    "vars",
    "loop",
    "loop_control",
    "until",
    "retries",
    "delay",
    "register",
    "notify",
    "listen",
    "tags",
    "block",
    "rescue",
    "always",
    "import_tasks",
    "include_tasks",
    "import_playbook",
    "import_role",
    "include_role",
    "role",
    "roles",
    "tasks",
    "pre_tasks",
    "post_tasks",
    "handlers",
    "environment",
    "become",
    "become_user",
    "become_flags",
    "become_method",
    "delegate_to",
    "delegate_facts",
    "any_errors_fatal",
    "ignore_errors",
    "no_log",
    "run_once",
    "order",
    "serial",
    "strategy",
    "throttle",
    "timeout",
    "diff",
    "check_mode",
    "collections",
    "module_defaults",
    "args",
    "action",
    "local_action",
    "prompt",
    "async",
    "poll",
}


def task_module_key(task: dict[str, Any]) -> str | None:
    if "action" in task:
        return "action"
    if "local_action" in task:
        return "local_action"
    for k in task:
        if k in RESERVED_TASK_KEYS:
            continue
        if k.startswith("with_"):
            continue
        return k
    return None


def fqcn_from_module_key(key: str | None, task: dict[str, Any], play_collections: list[str]) -> str | None:
    if key is None:
        return None
    if key in ("action", "local_action"):
        val = task.get(key)
        if isinstance(val, str) and "." in val:
            return val
        return None
    if "." in key:
        return key
    # short module — search play collections then builtin
    for prefix in play_collections:
        if prefix.count(".") >= 1:
            return f"{prefix}.{key}"
    return f"ansible.builtin.{key}"


def collect_fqcn_strings_from_value(val: Any, out: set[str]) -> None:
    if isinstance(val, str):
        for m in FQCN_RE.finditer(val):
            out.add(m.group(0))
    elif isinstance(val, dict):
        for v in val.values():
            collect_fqcn_strings_from_value(v, out)
    elif isinstance(val, list):
        for v in val:
            collect_fqcn_strings_from_value(v, out)


def scan_task_fqcns(task: dict[str, Any], play_collections: list[str], out: set[str]) -> None:
    key = task_module_key(task)
    fq = fqcn_from_module_key(key, task, play_collections)
    if fq:
        out.add(fq)
    for k, v in task.items():
        if k == key:
            continue
        collect_fqcn_strings_from_value(v, out)


def collection_prefixes_from_fqcn(fqcn: str) -> list[str]:
    parts = fqcn.split(".")
    if len(parts) >= 3:
        return [f"{parts[0]}.{parts[1]}"]
    return []
