---
status: Accepted
date: 2026-12-15
---

# 0001. Record architecture decisions

## Context and problem statement

Purseloop is built by one developer over a long period and also serves as a portfolio. We need a lightweight way to remember why things were decided and to show the reasoning to others.

## Decision drivers

- Low overhead for a solo developer
- Readable on GitHub without extra tooling
- Shows the alternatives considered, not only the result

## Considered options

1. MADR (Markdown Architectural Decision Records)
2. Nygard-style ADRs (Context / Decision / Consequences)
3. No formal records (README notes only)

## Decision outcome

Chosen option: **MADR**, stored in `docs/adr/NNNN-short-title.md` with an index in `docs/adr/README.md`.

Decisions made before this process started (PWA with Angular, Spring Modulith, and so on) are summarised in the project README instead of being written as retroactive ADRs. Consciously postponed topics are tracked in `docs/deferred-decisions.md`.

### Consequences

- Good, because considered options and trade-offs are explicit, which is useful for the portfolio.
- Good, because it is plain Markdown, reviewed through pull requests like code.
- Bad, because it is slightly more writing than Nygard style.

## More information

- [MADR](https://adr.github.io/madr/)
