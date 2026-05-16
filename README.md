<h1>
  <img
    src="frontend/src/assets/ansible_route_tree_helmet.png"
    width="52"
    height="52"
    align="middle"
    alt=""
  />
  <picture>
    <source
      media="(prefers-color-scheme: dark)"
      srcset="frontend/src/assets/art_name_white.svg"
    />
    <img
      src="frontend/src/assets/art_name_black.svg"
      height="40"
      align="middle"
      alt="Ansible Route Tree"
    />
  </picture>
</h1>

Interactive **route tree** visualization for Ansible playbooks. Point the app at a Git repository, pick a playbook, and explore execution paths—plays, roles, tasks, blocks, imports, and `when` forks—as an interactive graph. Optionally evaluate fork branches with `env` and `extra_vars`, and resolve missing collections from public Ansible Galaxy.

The project is a **two-stack monorepo**: a Python API that clones repos and builds static route graphs, and a React UI that renders them with pan/zoom, branch highlighting, simulation hints, and browser-local saved sessions.

## Documentation

| Area | README | Changelog |
|------|--------|-----------|
| API (clone, parse, graph, simulate) | [backend/README.md](backend/README.md) | [backend/CHANGELOG.md](backend/CHANGELOG.md) |
| UI (graph, forms, simulation panel) | [frontend/README.md](frontend/README.md) | [frontend/CHANGELOG.md](frontend/CHANGELOG.md) |
| Agent / contributor conventions | [AGENTS.md](AGENTS.md) | — |

## Key frameworks

| Layer | Technologies |
|-------|----------------|
| **API** | [FastAPI](https://fastapi.tiangolo.com/), [Pydantic v2](https://docs.pydantic.dev/), [Uvicorn](https://www.uvicorn.org/), [ruamel.yaml](https://yaml.dev/doc/ruamel.yaml/), [GitPython](https://gitpython.readthedocs.io/), [httpx](https://www.python-httpx.org/) |
| **UI** | [React 18](https://react.dev/), [Vite](https://vitejs.dev/), [TypeScript](https://www.typescriptlang.org/), [PatternFly 6](https://www.patternfly.org/), [React Flow](https://reactflow.dev/) (`@xyflow/react`) |

Python **3.11+** is required for the backend.

## Usage

### Prerequisites

- **Backend**: Python 3.11+, `git` on `PATH` for repository clones
- **Frontend**: Node.js (LTS recommended) and npm

### Run locally (development)

Start the API and UI in separate terminals.

**API** (from `backend/`):

```bash
python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"
ART_WORKSPACE_ROOT="$(pwd)/.art-workspaces" .venv/bin/uvicorn ansible_route_tree.main:app --reload --host 0.0.0.0 --port 8000
```

With [uv](https://github.com/astral-sh/uv): `uv sync && ART_WORKSPACE_ROOT="$(pwd)/.art-workspaces" uv run uvicorn ansible_route_tree.main:app --reload --host 0.0.0.0 --port 8000`

**UI** (from `frontend/`):

```bash
npm install && npm run dev
```

Open the Vite dev server (default `http://127.0.0.1:5173`). Vite proxies `/sessions` and `/health` to the API on port 8000.

Set `ART_WORKSPACE_ROOT` to a writable directory where cloned repositories are stored (see [backend/README.md](backend/README.md)).

### Build

**Frontend** — typecheck and production bundle:

```bash
cd frontend
npm install
npm run build
```

Preview the production build: `npm run preview`.

**Backend** — install the package (editable for development):

```bash
cd backend
python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"
```

There is no separate container or static asset step for the API; run it with Uvicorn as above.

### Tests

```bash
cd backend && .venv/bin/pytest
```

Or with uv: `cd backend && uv run pytest`

## Development practices

- **Scope changes**: Prefer small, testable diffs. Match existing patterns in each package; avoid drive-by refactors outside the task.
- **Frontend layout**: Keep `App.tsx` as shell only; orchestration lives in `InnerApp.tsx`; HTTP in `src/api/`; graph math and styling in `src/graph/`; presentational UI in `src/components/`. Full boundaries and Red Hat / PatternFly brand rules: [.cursor/rules/frontend-architecture-and-brand.mdc](.cursor/rules/frontend-architecture-and-brand.mdc) and [frontend/README.md](frontend/README.md).
- **Backend**: Session API, YAML parsing, and graph construction live under `backend/ansible_route_tree/`. See [backend/README.md](backend/README.md) and [backend/CHANGELOG.md](backend/CHANGELOG.md) for the HTTP surface and graph model.
- **Changelogs**: Update [frontend/CHANGELOG.md](frontend/CHANGELOG.md) and/or [backend/CHANGELOG.md](backend/CHANGELOG.md) only when explicitly requested. Cross-stack features get matching dated sections in both files with **See also** links—details in [AGENTS.md](AGENTS.md#changelog).
- **Automated agents**: [AGENTS.md](AGENTS.md) summarizes repo layout and changelog rules for coding agents.

VS Code users can use tasks/launch configs under `.vscode/` to run the API with `ART_WORKSPACE_ROOT` set to `backend/.art-workspaces`.

## License

Copyright 2026 Zach LeBlanc.

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
