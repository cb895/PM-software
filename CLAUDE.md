# CLAUDE.md — Lab PM tracker (Cascadia Biotechnologies)

Project-management app Chris Bagley (ops, Cascadia Biotechnologies) runs
for the lab. Originally built at Metabolic Track. Dec 2026: the visible
Metabolic Track branding was replaced with the neutral name **PILOT**
(Projects, Inventory, Logs, Operations & Tracking; "PL" logo badge). Do NOT
brand it as Cascadia — the company hasn't formally moved over yet. Still
deliberately unchanged: the @metabolictrack.com login emails (live
accounts) and internal `labpm_*` container/DB names (renaming would orphan
the server's data volume). Cascadia does R&D of rapid lateral flow assays;
next launch is a bovine TB test for dairy cows (UK market). The company
moves Cleveland → Portland in spring 2027 (lab space via Hemex).

Team / roles: Chris = ops_manager, Kevin = ceo (science lead),
Kaytlyn = qm_director (Quality Manager), Andrew = lab_tech.

## Stack
- `app/backend` — FastAPI + SQLAlchemy async (raw `text()` SQL), Postgres 16
- `app/frontend` — React 18 (CRA), @tanstack/react-query, axios at `/api`
- `app/docker-compose.yml` — db, backend, frontend, nginx, cron (Intel N100, Ubuntu 24.04)
- Schema: `app/scripts/init/*.sql` (first boot) + `sql_patches/NN_*.sql`
  (applied by hand on the server, must be re-runnable). See DEPLOY_INSTRUCTIONS.md.

## Conventions
- Routers use `require_roles(...)` from `core/security.py`; PATCH bodies are
  pydantic models dumped with `exclude_unset=True`, column names only from
  model fields.
- New record pages use the config-driven `components/ui/RecordForm.js`
  (`fields` array → form; empty → null; `onlyChanged` for edits) and
  `utils/errors.js` `apiError()` for toasts.
- Frontend must build with `CI=true npm run build` (warnings fail the build).
  The Dockerfile uses `npm ci`, so keep package-lock.json in sync.
- Hard project delete in `routers/projects.py` must clear every table with a
  `project_id` FK — add new tables there.

## Work done Dec 2026 (branch `cascadia-tb-launch`, v1.10.0)
- Validation page (`routers/validation.py`, `pages/validation/`, patch 16):
  validation studies, QC lot release, regulatory submissions. Only
  qm_director approves studies / releases or rejects lots; approved studies
  and released/rejected lots are locked (notes only).
- Patch 17: templates "Diagnostic test launch — lateral flow" (33 tasks) and
  "Lab relocation" (31 tasks); project PDX-MOVE created from the latter
  (start 2027-01-04, Cleveland last day Apr 2, Portland first day Apr 26 —
  placeholder dates until the lease is confirmed).

## Open items
- Branch not yet merged into the default branch
  (`claude/project-mgmt-deployment-review-cq7700`).
- The repo is public and PERMISSIONS.md lists staff names/emails.
- A sister copy for Split Y Ranch lives in cb895/SplitYRanch-PM.
