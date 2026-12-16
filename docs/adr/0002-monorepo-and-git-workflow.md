---
status: Accepted
date: 2026-12-15
---

# 0002. Monorepo, GitHub Flow and Conventional Commits

## Context and problem statement

We need to decide where the code lives and how changes reach `main` and production.

## Decision drivers

- One developer, so the process must stay light
- Every change should go through CI before it reaches production
- History that is readable, and usable for changelogs later
- Public visibility for portfolio purposes

## Considered options

1. Monorepo on GitHub + GitHub Flow + Conventional Commits
2. Separate repositories per part (backend, frontend, infra)
3. Git Flow (develop/release branches)

## Decision outcome

Chosen option: **Option 1**.

- **Hosting:** public GitHub repository `purseloop` on the owner's personal account. Layout: `backend/`, `frontend/`, `infra/`, `docs/`.
- **Branching:** GitHub Flow. `main` is always deployable. Every change goes on a short-lived branch, then a pull request, then a squash merge.
- **Branch protection on `main`:** changes only through a pull request, CI must pass, no force-push.
- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/), using module names as scopes, for example `feat(finance): add income entry` or `fix(auth): refresh token rotation`.
- **Versioning:** no SemVer for now. A deployed build is identified by its commit SHA. SemVer tags can be added at public launch.

### Consequences

- Good, because one pull request can change the API and the UI together.
- Good, because squash merges keep `main` linear and every commit on it has passed CI.
- Bad, because CI must use path filters so a frontend-only change does not rebuild the backend.

## Pros and cons of the options

### Separate repositories

- Good, because each repository has its own pipeline.
- Bad, because cross-cutting changes need several coordinated pull requests.

### Git Flow

- Bad, because release and develop branches add ceremony with no benefit for continuous deployment by one person.
