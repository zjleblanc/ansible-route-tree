# Ansible Route Tree

Interactive **route tree** visualization for Ansible playbooks: clone a repository, explore execution paths (plays, roles, tasks, `when` forks), optionally evaluate forks with extra vars, and resolve missing collections from public Ansible Galaxy.

## Run

**API** (from `backend/`):

```bash
python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"
ART_WORKSPACE_ROOT="$(pwd)/.art-workspaces" .venv/bin/uvicorn ansible_route_tree.main:app --reload --host 0.0.0.0 --port 8000
```

**UI** (from `frontend/`):

```bash
npm install && npm run dev
```

Open the Vite URL (default `http://127.0.0.1:5173`). The dev server proxies `/sessions` and `/health` to the API on port 8000.

## Tests

```bash
cd backend && .venv/bin/pytest
```

## License

Copyright 2026 Zach LeBlanc.

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
