---
status: accepted
---

# Python agent, TypeScript harness, Trace JSON as the seam

The agent under evaluation is written in Python (uv) and owned by the SME; the evaluation
harness is TypeScript and owned by Claude. They never share a runtime. The agent writes
one conforming Trace JSON file per Run into `runs/`; the harness reads that directory.
The Trace schema is the entire contract between the two halves.

This exists because the two halves have different purposes. The agent is a deliberate-practice
artifact — it will be rewritten, thrown away, and rewritten again, and it should live in the
toolchain its author thinks fastest in. The harness is the actual deliverable. Coupling them
through a shared build would let refactors on either side break the other for no gain.

## Considered options

- **TypeScript agent in the same repo, importing the harness's zod schema.** Removes schema
  drift entirely and gives typed autocomplete. Rejected: it couples throwaway practice code
  to the deliverable's build, and puts the agent in the weaker language for its author.
- **SQLite as the seam** — agent writes Runs straight into the harness DB. Rejected: it hands
  the agent a schema-migration concern, which is plumbing rather than learning, and stops the
  agent running standalone.

## Consequences

- ~~The Trace schema is defined twice — zod in the harness, pydantic in the agent — and *can*
  drift.~~ **Revised 2026-07-26 during #1.** The schema is defined *once*, in zod, and
  `schema/trace.schema.json` is generated from it and committed; the agent validates against
  that artifact with `jsonschema` rather than restating the shape in pydantic. Cross-language
  drift is now structurally impossible rather than merely tested for. A harness test asserts
  the committed artifact is not stale, and the shared fixtures under `fixtures/traces/` are
  still parsed by both suites — they now catch *semantic* divergence, which JSON Schema cannot
  express and which is therefore genuinely implemented twice.
- **The contract covers tool result payloads, not just the envelope.** Every DSL Judge reads its
  ground truth out of a tool `result`, so leaving those payloads free-form would have moved the
  drift one level down instead of removing it: an agent renaming `remaining` would stay
  schema-valid while the Judge built against it silently stopped firing. Tool names are an enum
  and each tool's result shape is locked, which means **adding a tool or changing what one
  returns is a contract change** — deliberate, and the reason ADR-0003 fixes the source count at
  two.
- The schema must be locked before either side writes code, because it is the only thing
  keeping two people building in parallel from diverging.
- The harness can be built entirely against fixtures before a single real Run exists, which
  takes the agent off the critical path.
- Re-running the agent is a filesystem operation with no harness involvement — the SME can
  iterate on the agent freely without coordinating.
