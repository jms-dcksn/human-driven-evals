---
status: accepted
---

# Local single-operator harness, not a deployed public demo

The approved design spec (`docs/superpowers/specs/2026-07-20-human-driven-evals-design.md` §7)
built the project around a publicly-deployed demo where anonymous visitors label a
handful of Runs inside a cookie-keyed ephemeral session, joining a corpus pre-seeded
with 26 labels from a fictional QA lead. We have dropped that entirely: this is a local
harness with exactly one SME — the project owner — and no deployment target.

The project's actual purpose is deliberate practice, not distribution. Every artifact
that existed to serve anonymous visitors was cost without benefit here.

## Consequences

- **Deleted, not deferred:** cookie sessions, per-IP rate limiting, the showcase
  deep-link, per-visitor cost accounting, and the 26 seeded "Priya" critiques. Spec §7
  and implementation-plan Phases 6 and 8 are void.
- The seeded critiques were the spec's self-declared highest-risk asset (§9). That risk
  is gone, replaced by a new one: the Handbook must be adversarial enough to make an
  honest agent fail at a rate worth clustering. See ADR-0003.
- Postgres/Neon loses its justification — a single-operator local tool uses SQLite.
- Domain selection is no longer constrained by "a stranger must judge it in 30 seconds,"
  which briefly opened the door to AP invoice/GL coding. We came back to HR anyway, for
  unrelated reasons (ADR-0003).
- Promoting this to a deployed demo later means rebuilding the session layer. Accepted:
  that layer is self-contained and would be rewritten against a real audience anyway.
