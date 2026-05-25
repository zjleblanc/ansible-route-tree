# Guidance for automated agents

This repository has a small Python API under `backend/` and a React UI under `frontend/`.

## Changelog

- [frontend/CHANGELOG.md](frontend/CHANGELOG.md) — UI baseline and dated entries
- [backend/CHANGELOG.md](backend/CHANGELOG.md) — API baseline and dated entries

**When to write**: Add a new dated section **only when the user explicitly asks** for a changelog update. Do not add entries proactively or maintain an “Unreleased” section.

**Scope** (which file(s) to update):

| Changes in | Update |
|------------|--------|
| `frontend/` only | [frontend/CHANGELOG.md](frontend/CHANGELOG.md) |
| `backend/` only | [backend/CHANGELOG.md](backend/CHANGELOG.md) |
| Both `frontend/` and `backend/` | **Both** changelogs |

**Cross-stack features** (both sides modified for the same user-facing feature):

1. Add a section to **each** changelog with the **same date and title**: `## YYYY-MM-DD — Short title`.
2. Describe only what changed on that side (API vs UI); do not duplicate the other side’s detail.
3. Link the entries with a **See also** line immediately under the heading:
   - In the frontend entry: `[Backend changelog — same feature](../backend/CHANGELOG.md#yyyy-mm-dd--short-title)` (use the real anchor from the backend heading).
   - In the backend entry: `[Frontend changelog — same feature](../frontend/CHANGELOG.md#yyyy-mm-dd--short-title)`.
4. Use the same anchor slug GitHub generates from the heading (lowercase, spaces → `-`, punctuation dropped). Example: `## 2026-05-16 — Node metadata for plays and tasks` → `#2026-05-16--node-metadata-for-plays-and-tasks`.

**Entry shape**: `## YYYY-MM-DD — Title`, then **Changes** (bullets), optional tuning notes, and a **Related files** table when helpful. Do not rewrite the **Baseline** section.

**Order**: Keep dated sections in **reverse chronological** order (newest first). **Baseline** stays at the top and is never reordered. When adding an entry, insert it immediately below the `---` after **Baseline**—above all older dated sections. If several entries share the same date, put the new one above the others for that date unless the user says otherwise.

## Frontend (`frontend/`)

When editing anything under `frontend/`, follow the project Cursor rule (architecture + Red Hat / PatternFly brand):

- **Rule file**: [.cursor/rules/frontend-architecture-and-brand.mdc](.cursor/rules/frontend-architecture-and-brand.mdc)

Human-oriented layout, data flow, and extension notes live in:

- [frontend/README.md](frontend/README.md)
- [frontend/CHANGELOG.md](frontend/CHANGELOG.md)

**Summary**: Keep `App.tsx` minimal; put orchestration in `InnerApp.tsx`; keep `fetch` in `src/api/`; keep graph math and node styling in `src/graph/`; use PatternFly for UI shell; align graph and theme colors with the [Red Hat brand color standards](https://www.redhat.com/en/about/brand/standards/color) via `nodeChrome.ts` and `constants.ts` / `index.css`, not arbitrary new hex values.

## Backend (`backend/`)

No dedicated agent rule file yet. Prefer small, testable changes and match existing patterns in the package.

- [backend/README.md](backend/README.md)
- [backend/CHANGELOG.md](backend/CHANGELOG.md)
