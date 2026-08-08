---
status: accepted
---

# HR leave domain, with failures supplied by an adversarial Handbook

The agent under evaluation answers HR leave and benefits questions against a Handbook and
a set of Employee Records. Failures are not planted: the agent runs honestly across
generated Questions, and the difficulty lives entirely in the Handbook and the Records.

Two properties decided the domain, and neither is the one the original spec cited.

**Arithmetic.** HR leave involves accrued, booked, and remaining balances, so at least one
Failure Mode is mechanically checkable from Trace fields (`statedDays` against the
`remaining` the tool returned). This is what makes a DSL Judge worth building at all — and therefore
what makes the Binding Trace and the live-tuning interaction possible. A GL coding agent's
output is enum-match and prose; its DSL Judge would be `code == expected`, which is
untunable, and the most technically interesting third of the project would have no reason
to exist.

**Two sources.** The agent reads both a Handbook and an Employee Record, which yields a
Failure Mode a single-document lookup structurally cannot produce: the right policy applied
to the wrong Employee Record. Undetectable from the Handbook alone — and detectable only by
`employeeId`, never by name, since colliding names are exactly what makes H4 hard.

## Considered options

- **AP invoice exception + GL coding**, per `IDEA.md`. Closer to the owner's professional
  domain and half-built in existing assets. Rejected on the two properties above, plus a
  thesis problem: its generator emits the answer key as a byproduct, so field-level scorers
  can be written straight off the schema — which undercuts the argument that evaluators
  should be derived from human judgement.
- **Simplified GL coding** — policy lookup emitting `{code, reason, citation}`. Much better
  than the full AP version and the source of the Citation design below, but still numberless
  and still single-source.
- **Planting failures into Traces post-hoc**, per spec §1. Gives total control over the
  failure distribution. Rejected: labelling synthetic failures no real agent produced is the
  exact practice `IDEA.md` criticises other frameworks for.
- **Weakening the agent** to raise the failure rate. Rejected: produces dumb retrieval misses
  that cluster into one boring Failure Mode, and invites the response "just use a better model."

## Consequences

- The Handbook is now the highest-value asset in the project, inheriting the role the seeded
  critiques held in the original spec (§9). It must contain near-miss clauses separable only
  by a qualifier, jurisdiction-specific entitlements, supersession dates, and questions it
  genuinely doesn't answer.
- **The Final Answer carries Citations as structured Clause ids, not just prose.** Carried over
  from the GL detour. Whether a cited Clause *exists* is mechanically checkable; whether it
  *supports* the answer is not. That split is deliberate — it produces Runs where a code-based
  check passes and the SME fails the Run, which is the demo's central argument.
- The failure rate is an empirical outcome, not a design parameter. If the first batch of Runs
  comes in far below a clusterable rate, the fix is a harder Handbook, not a worse agent.
- Spec §1–2 and implementation-plan Phases 1 and 3 are broadly valid again. Phase 2 (seeded
  critiques) remains void per ADR-0001.
