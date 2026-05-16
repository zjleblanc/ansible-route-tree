# Guidance for automated agents

This repository has a small Python API under `backend/` and a React UI under `frontend/`.

## Frontend (`frontend/`)

When editing anything under `frontend/`, follow the project Cursor rule (architecture + Red Hat / PatternFly brand):

- **Rule file**: [.cursor/rules/frontend-architecture-and-brand.mdc](.cursor/rules/frontend-architecture-and-brand.mdc)

Human-oriented layout, data flow, and extension notes live in:

- [frontend/README.md](frontend/README.md)
- [frontend/CHANGELOG.md](frontend/CHANGELOG.md) — baseline description of the UI; **add a new dated changelog entry only when the user asks** (no “Unreleased” section).

**Summary**: Keep `App.tsx` minimal; put orchestration in `InnerApp.tsx`; keep `fetch` in `src/api/`; keep graph math and node styling in `src/graph/`; use PatternFly for UI shell; align graph and theme colors with the [Red Hat brand color standards](https://www.redhat.com/en/about/brand/standards/color) via `nodeChrome.ts` and `constants.ts` / `index.css`, not arbitrary new hex values.

## Backend (`backend/`)

No dedicated agent rule file yet. Prefer small, testable changes and match existing patterns in the package.
