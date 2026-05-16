# Ansible Route Tree API

Python FastAPI service for cloning Ansible repositories and building static route graphs.

## Run locally

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
ART_WORKSPACE_ROOT="$(pwd)/.art-workspaces" .venv/bin/uvicorn ansible_route_tree.main:app --reload --host 0.0.0.0 --port 8000
```

With [uv](https://github.com/astral-sh/uv): `uv sync && uv run uvicorn ansible_route_tree.main:app --reload --host 0.0.0.0 --port 8000`

## Tests

```bash
uv run pytest
```

**Changelog**: [CHANGELOG.md](CHANGELOG.md) — baseline description of the API and notes on graph/analysis behavior. Cross-stack features: document in both changelogs with links; see [AGENTS.md](../AGENTS.md#changelog).
