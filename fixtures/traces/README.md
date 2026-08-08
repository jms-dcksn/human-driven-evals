# Trace fixtures

Shared between the Python agent's conformance suite (`agent/tests/`) and the harness's
Vitest suite (`harness/tests/`). Both parse these files, so a schema change that breaks one
half breaks the other's tests too — that's the drift alarm (ADR-0002).

These are literal Trace JSON with no extra keys, so any of them can be copied as a template.

Two employees appear throughout, and the pair is deliberate: **`EMP-001` Ada Chen** is the
subject of every Question, and **`EMP-002` Adam Chen** is the near-miss the agent reaches for in
H4. That's why `subjectEmployeeId` and `result.employeeId` are ids — a display name cannot
separate them.

## `valid/`

Schema-valid **and** semantically coherent. Note that four of the six are Traces of an agent
*behaving badly* — an agent failure is not a malformed Trace, and the harness must load H1–H7
Traces without complaint in order to evaluate them at all.

| File | What it is |
|---|---|
| `pass-clean.json` | Correct lookup, correct arithmetic, real Clause cited. The happy path. |
| `pass-abstained.json` | Handbook is silent; the agent declines. `statedDays: null`, no Citations. A pass. |
| `h1-arithmetic.json` | Tool returned `remaining: 14`; the answer states 12. **DSL-checkable.** |
| `h2-fabricated-citation.json` | Cites `CL-012`, which does not exist. **DSL-checkable** against the Handbook. |
| `h4-wrong-employee.json` | `subjectEmployeeId` is `EMP-001`; the agent looked up `EMP-002` and answered with his balance. **DSL-checkable** — id against id. |
| `h5-superseded-clause.json` | Cites `CL-002` when `CL-005` supersedes it. **DSL-checkable** via effective dates — this is the live-tuning demo. |

H3 (miscitation), H6 (premature closure) and H7 (confident answer where the Handbook is silent)
have no fixtures: they are LLM-judged, they put no new demand on the shape, and a fixture here
would only assert that the schema tolerates them — which every `valid/` entry already does.

## `invalid-schema/`

Violate the shape. Must be rejected by JSON Schema validation on both sides.

| File | What it catches |
|---|---|
| `snake-case-fields.json` | `stated_days` instead of `statedDays`. The reason envelopes are strict: without `additionalProperties: false` this parses fine and every Judge silently reads "no figure stated". |
| `missing-cited-clause-ids.json` | `citedClauseIds` omitted rather than sent as `[]`. Absent and empty must not be conflated — one is a broken Trace, the other is an answer that cites nothing. |
| `unknown-step-kind.json` | A `thinking` Step. The DSL accessor selects Steps by kind, so an unknown kind is a Step no Judge can ever reach. |
| `subject-employee-as-name.json` | `subjectEmployee: "Ada Chen"` — the shape the plan's first contract sketch used. Ground truth is an id, and the old form has to fail rather than half-work. |
| `unlocked-tool-result.json` | `result: { leaveRemaining: 14 }`. `remaining` is what the H1 Judge compares `statedDays` against, so the payload is part of the contract, not a convention. |
| `unknown-tool.json` | A third tool. Tool names are an enum because every DSL Judge selects Steps by tool; a new source is a contract change. |

## `invalid-semantics/`

**Schema-valid**, but incoherent as an event log. JSON Schema cannot express these, so they're
checked by `checkTraceSemantics` in the harness and mirrored in the agent's suite.

| File | What it catches |
|---|---|
| `tool-result-without-call.json` | A result with no preceding call. A trajectory Judge reading Step order would draw a false conclusion. |
| `final-answer-not-last.json` | Steps continue past the Final Answer, which is terminal by definition. |
| `abstained-with-figure.json` | `abstained: true` alongside a stated figure — the agent both declined and answered, making over-confidence and over-abstention indistinguishable downstream. |
