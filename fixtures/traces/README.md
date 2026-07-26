# Trace fixtures

Shared between the Python agent's conformance suite (`agent/tests/`) and the harness's
Vitest suite (`harness/tests/`). Both parse these files, so a schema change that breaks one
half breaks the other's tests too — that's the drift alarm (ADR-0002).

These are literal Trace JSON with no extra keys, so any of them can be copied as a template.

## `valid/`

Schema-valid **and** semantically coherent. Note that most of these are Traces of an agent
*behaving badly* — an agent failure is not a malformed Trace, and the harness must load H1–H7
Traces without complaint in order to evaluate them at all.

| File | What it is |
|---|---|
| `pass-clean.json` | Correct lookup, correct arithmetic, real Clause cited. The happy path. |
| `pass-abstained.json` | Handbook is silent; the agent declines. `statedDays: null`, no Citations. A pass. |
| `h1-arithmetic.json` | Tool returned `remaining: 14`; the answer states 12. **DSL-checkable.** |
| `h2-fabricated-citation.json` | Cites `CL-012`, which does not exist. **DSL-checkable** against the Handbook. |
| `h4-wrong-employee.json` | `subjectEmployee` is Ada Chen; the agent looked up Adam Chen and answered with his balance. |
| `h5-superseded-clause.json` | Cites `CL-002` when `CL-005` supersedes it. **DSL-checkable** via effective dates — this is the live-tuning demo. |

## `invalid-schema/`

Violate the shape. Must be rejected by JSON Schema validation on both sides.

| File | What it catches |
|---|---|
| `snake-case-fields.json` | `stated_days` instead of `statedDays`. The reason envelopes are strict: without `additionalProperties: false` this parses fine and every Judge silently reads "no figure stated". |
| `missing-cited-clause-ids.json` | `citedClauseIds` omitted rather than sent as `[]`. Absent and empty must not be conflated — one is a broken Trace, the other is an answer that cites nothing. |
| `unknown-step-kind.json` | A `thinking` Step. The DSL accessor selects Steps by kind, so an unknown kind is a Step no Judge can ever reach. |

## `invalid-semantics/`

**Schema-valid**, but incoherent as an event log. JSON Schema cannot express these, so they're
checked by `checkTraceSemantics` in the harness and mirrored in the agent's suite.

| File | What it catches |
|---|---|
| `tool-result-without-call.json` | A result with no preceding call. A trajectory Judge reading Step order would draw a false conclusion. |
| `final-answer-not-last.json` | Steps continue past the Final Answer, which is terminal by definition. |
| `abstained-with-figure.json` | `abstained: true` alongside a stated figure — the agent both declined and answered, making over-confidence and over-abstention indistinguishable downstream. |
