from __future__ import annotations

from typing import Any

from jinja2.sandbox import SandboxedEnvironment

from ansible_route_tree.schemas import ForkEvaluation, NodeKind, RouteGraph, SimulateRequest


def _normalize_when(raw: Any) -> str | None:
    if raw is None:
        return None
    if isinstance(raw, bool):
        return "true" if raw else "false"
    if isinstance(raw, list):
        parts = [_normalize_when(x) for x in raw]
        parts = [p for p in parts if p]
        if not parts:
            return None
        return " and ".join(f"({p})" for p in parts)
    return str(raw)


def _ansible_like_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        return value.lower() not in ("", "false", "no", "0", "off", "n", "f")
    return bool(value)


def evaluate_when_expression(when: str, env: dict[str, str], extra_vars: dict[str, Any]) -> tuple[bool | None, str | None]:
    jenv = SandboxedEnvironment(autoescape=False)
    jenv.filters["bool"] = _ansible_like_bool  # noqa: A001
    ctx: dict[str, Any] = dict(extra_vars)
    ctx["ansible_env"] = dict(env)
    # Ansible evaluates `when` as a Jinja expression (not a full template with outer {{ }}).
    wrapped = "{{ (" + when + ") }}"
    try:
        template = jenv.from_string(wrapped)
        rendered = str(template.render(ctx)).strip()
    except Exception as e:  # noqa: BLE001
        return None, str(e)
    low = rendered.lower()
    if low in ("true", "yes", "1"):
        return True, None
    if low in ("false", "no", "0", ""):
        return False, None
    return None, f"non-boolean render: {rendered!r}"


def simulate_graph(graph: RouteGraph, req: SimulateRequest) -> list[ForkEvaluation]:
    forks: list[ForkEvaluation] = []
    for n in graph.nodes:
        if n.kind != NodeKind.Fork:
            continue
        when_raw = n.data.get("when")
        when = _normalize_when(when_raw) if when_raw is not None else None
        if not when:
            forks.append(ForkEvaluation(fork_node_id=n.id, when_expression=None, result=None, reason="no when"))
            continue
        result, reason = evaluate_when_expression(when, req.env, req.extra_vars)
        forks.append(ForkEvaluation(fork_node_id=n.id, when_expression=when, result=result, reason=reason))
    return forks
