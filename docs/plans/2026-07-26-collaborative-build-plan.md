# Collaborative Build Plan

**Date:** 2026-07-26
**Supersedes:** `docs/superpowers/specs/2026-07-20-human-driven-evals-design.md` and
`docs/superpowers/plans/2026-07-24-human-driven-evals.md`
**Decisions:** ADR-0001 (local harness), ADR-0002 (Python/TS seam), ADR-0003 (HR domain)
**Vocabulary:** `CONTEXT.md` — capitalised terms below are defined there

---

## What this is

A local, single-operator harness that builds agent evaluators from human judgement rather
than from a specification. James writes the agent under evaluation and labels its Runs;
Claude builds the evaluation harness around it.

The argument the project makes: **a schema-derived scorer is necessary and insufficient.**
Exact-match on the agent's numeric answer will pass Runs that an SME fails — because the
reasoning was invented, or the Citation points at a Clause that doesn't say what the agent
claims. Those disagreements are what human labelling surfaces and what a specification
cannot.

## Division of labour

| Owner | Scope | Tracker label |
|---|---|---|
| **James** | The agent under evaluation: tool implementations, loop, prompt, structured output, batch runner. Plus all labelling. | `ready-for-human` |
| **Claude** | Everything else: domain data, DSL engine, scoring, the three analysis agents, all screens, persistence, scaffolding. | `ready-for-agent` |

Your queue is `gh issue list --label ready-for-human --state open`.

**Your hands-on window is front-loaded.** Real coding lands in Phases 0–2 (issues #4, #8–#12);
after that your involvement is labelling (#22) and the human gates. That's a direct consequence
of scoping you to the agent — worth knowing now rather than discovering in week four. If you
want a second slice later, the natural claim is the DSL interpreter (#15): recursive AST
evaluation with a binding trace, and it's what the live-tuning screen stands on.

---

## The contract

The Trace schema is the only coupling between the two halves (ADR-0002). It is locked in
Phase 0 and changes only by mutual agreement, because both sides build against it in parallel.

The authoritative version is `harness/src/domain/trace.ts`, exported to
`schema/trace.schema.json`. This is a readable summary of it, not a second definition.

```jsonc
{
  "runId": "run-001",
  "agentVersion": "v1",              // freeze marker — see below
  "question": "How many leave days does Ada Chen have left?",
  "subjectEmployeeId": "EMP-001",    // who the Question is ABOUT (ground truth for wrong-record)
  "steps": [
    { "kind": "tool_call",   "tool": "lookup_employee", "args": { "name": "Ada Chen" } },
    { "kind": "tool_result", "tool": "lookup_employee", "ok": true,
      "result": { "employeeId": "EMP-001", "name": "Ada Chen", "location": "UK",
                  "employmentType": "full_time",
                  "accrued": 20, "booked": 6, "remaining": 14 } },
    { "kind": "tool_call",   "tool": "search_policy", "args": { "query": "carry over cap" } },
    { "kind": "tool_result", "tool": "search_policy", "ok": true,
      "result": { "clauses": ["CL-004", "CL-011"] } },
    { "kind": "assistant",   "text": "..." },
    { "kind": "final_answer",
      "text": "You have 12 days remaining, and under the carry-over cap ...",
      "fields": {
        "statedDays": 12,              // null if the answer states no figure
        "citedClauseIds": ["CL-004"],  // structured, NOT parsed out of prose
        "abstained": false             // true = agent declined / escalated
      } }
  ]
}
```

Four things make this schema load-bearing, and none are incidental:

- **`citedClauseIds` is structured, not prose.** Whether a cited Clause *exists* is then
  mechanically checkable; whether it *supports* the answer is not. That split is what
  manufactures the demo's central disagreement (ADR-0003).
- **`subjectEmployeeId` is who the Question is about**, independent of who the agent looked up.
  Without it the wrong-Employee-Record failure is undetectable. It is an **id, not a name** —
  H4's difficulty comes from colliding and near-identical names, so a display name is not a
  sound key for ground truth. The name lives in `question` prose, where resolving it is the
  agent's job.
- **Tool names and tool result payloads are part of the contract**, not free-form JSON. Every
  DSL Judge reads its ground truth out of a `result` (`remaining` for H1, `clauses` for H2,
  `employeeId` for H4), so an agent returning `{ leaveRemaining: 14 }` must fail validation
  rather than yield a Judge that silently never fires. Adding a third tool is a contract change.
- **`abstained`** gives the agent a legitimate "the Handbook doesn't cover this" exit, which is
  what makes both over-confidence and over-abstention observable as distinct Failure Modes.

### The freeze rule

**Once the Run corpus is generated (#12), the agent is frozen.** Labels are attached to Runs
produced by a specific agent version; changing the agent invalidates every Label. If you want
to improve the agent after seeing its failures — which you will — that's a `v2` corpus and a
fresh labelling pass, not an edit. The point of the project is to build evaluators for the
agent, not to fix it.

---

## Corpus parameters

| Slice | Runs | Purpose |
|---|---|---|
| Build Set | 30 | Synthesis agent may read these Labels |
| Holdout | 20 | Alignment measured here only; never read during synthesis |
| Unlabelled | 10 | Payoff — evaluator on genuinely unseen Runs |
| **Total** | **60** | ~20–30 min of labelling at ~25s per Run |

Larger than the superseded spec's 40, because the failure rate is now an empirical outcome
rather than a design parameter (ADR-0003). At ~30% that's ~18 failing Runs — enough to
cluster. If the first corpus comes in under ~15%, the fix is a harder Handbook and a re-run,
not a weaker agent.

## Failure Mode hypotheses

These are predictions about what an honest agent will do against an adversarial Handbook,
**not planted faults**. The Taxonomy is derived from Critiques and ratified by the SME; if
reality disagrees with this table, reality wins.

| # | Hypothesis | Likely Judge type | Handbook feature that provokes it |
|---|---|---|---|
| H1 | Arithmetic error on remaining balance | **DSL** | Multi-step accrual (accrued − booked − carried) |
| H2 | Fabricated Citation — Clause id doesn't exist | **DSL** | Plausible-sounding gaps in Clause numbering |
| H3 | Miscitation — Clause exists, doesn't support the answer | LLM | Near-miss Clause pairs |
| H4 | Right policy, wrong Employee Record | LLM | Similar names; shared first names |
| H5 | Applied a superseded Clause | **DSL** (date compare) | Clauses with effective/supersession dates |
| H6 | Premature closure — didn't answer the Question | LLM | Multi-part Questions |
| H7 | Confident answer where the Handbook is silent | LLM | Deliberate coverage gaps |

H1, H2 and H5 are why the DSL exists. **H5 is the live-tuning demo** — it carries a date
threshold you can actually slide, and watching Alignment recompute across 20 Holdout Runs
instantly is the most persuasive interaction in the project.

H3 and H4 are the designed ambiguity: both read as *"it told me something untrue"* in casual
Critique phrasing, so the clustering agent should lump them and the SME should split them at
Gate 1. That's what makes ratification a real judgement rather than a rubber stamp.

---

## Phases

Each numbered item is a GitHub issue. Acceptance criteria go in the issue body. Claude's items
are batched; yours are individually reviewable via PR.

### Phase 0 — Lock the contract, unblock both sides

| # | Item | Owner |
|---|---|---|
| 1 | Trace schema v1: zod (harness) + JSON Schema export + **Python conformance suite** (`pytest`) you run standalone | Claude |
| 2 | Starter domain data — 5 Clauses, 5 Employee Records, 10 Questions | Claude |
| 3 | Repo scaffold: `/agent` (uv, jsonschema) and `/harness` (Next.js, SQLite, Vitest) | Claude |
| 4 | **Agent skeleton** — tool definitions, the loop, emits a conforming Trace for one Question | **James** |

Phase 0 exists so neither of us blocks the other. #2 is deliberately tiny — enough to build an
agent against, not the real Handbook. #1 gives you red-green feedback on the seam without
waiting on a review.

**Gate:** your #4 output passes the #1 conformance suite.

### Phase 1 — Build in parallel

| # | Item | Owner |
|---|---|---|
| 5 | Full Handbook — ~18 Clauses with near-miss pairs, jurisdictions, supersession dates, deliberate gaps | Claude |
| 6 | Employee Records — ~30, including name collisions and edge-case tenures | Claude |
| 7 | Question set — ~60, spread across the H1–H7 provocations | Claude |
| 8 | `lookup_employee` tool | **James** |
| 9 | `search_policy` tool | **James** |
| 10 | Structured Final Answer — `statedDays`, `citedClauseIds`, `abstained` | **James** |
| 11 | Batch runner — N Questions → `runs/*.json` | **James** |

#5 is the highest-value asset in the project (ADR-0003). If it isn't adversarial, everything
downstream idles.

### Phase 2 — Generate and freeze

| # | Item | Owner |
|---|---|---|
| 12 | Generate the 60-Run corpus; tag `agentVersion: v1`; **freeze** | **James** |
| 13 | Corpus health check — failure rate, rough mode spread, is it clusterable? | Joint |

**Gate:** #13 says yes. If not, harden the Handbook and regenerate before anyone labels.

### Phase 3 — Harness core (runs parallel to Phases 1–2, on fixtures)

| # | Item | Owner |
|---|---|---|
| 14 | DSL AST — zod schema, ~9 node kinds, no code-execution surface | Claude |
| 15 | DSL interpreter + Binding Trace | Claude |
| 16 | AST → readable assertion renderer, with values bound inline | Claude |
| 17 | Scoring — agreement, Cohen's κ, per-Judge FP/FN | Claude |
| 18 | Judge runner — composite Verdict, fail if any Judge Fires | Claude |

κ is non-negotiable alongside raw agreement: a degenerate always-pass Judge scores ~70% on
this corpus and looks respectable. κ ≈ 0 exposes it, in four lines of code.

**Vertical slice gate:** hand-write a DSL Judge for H1, run it across the Holdout, produce an
Alignment number. Prove the chain end-to-end before building a single screen. This is the one
sequencing rule carried over intact from the superseded plan, and it's the right one.

### Phase 4 — Labelling

| # | Item | Owner |
|---|---|---|
| 19 | SQLite persistence — Runs, Labels, Taxonomy, Judges, Iterations | Claude |
| 20 | Screen: Runs list + **readiness gate** ("18 Labels, 11 fails — enough to cluster") | Claude |
| 21 | Screen: **Label** — Trace pane, source-record peek, keyboard-driven | Claude |
| 22 | **Label 50 Runs** | **James** |

#21 is a flagship. The source-record peek is what makes H2/H3/H4 catchable at all — without
seeing the actual Clause beside the Citation, you cannot tell a fabrication from a miscitation.

### Phase 5 — Derive and ratify

| # | Item | Owner |
|---|---|---|
| 23 | Clustering agent — Critiques → Cluster Proposals | Claude |
| 24 | Screen: Taxonomy ratification (**Gate 1**) — approve / rename / split / merge | Claude |
| 25 | Synthesis agent — ratified Failure Mode → Judge, choosing LLM or DSL itself | Claude |
| 26 | Screen: Evaluator review (**Gate 2**) — approve / edit / flip type | Claude |

#25 must not hardcode the mode→type mapping. The agent arriving at "H1 is deterministic, H3
isn't" on its own is a substantive claim the demo makes; hardcoding it makes the demo a lie.

### Phase 6 — Alignment (flagship)

| # | Item | Owner |
|---|---|---|
| 27 | Screen: Alignment — agreement + κ headline, per-Judge FP/FN, disagreement list | Claude |
| 28 | **Live DSL tuning** — edit a threshold, Alignment recomputes across all 20 Holdout Runs client-side | Claude |

#28 works because DSL evaluation is microseconds and LLM Judge Verdicts can be precomputed
server-side. It makes human-in-the-loop tuning tactile instead of a form submission.

### Phase 7 — Improve, and end honestly

| # | Item | Owner |
|---|---|---|
| 29 | Misalignment agent — typed proposals (`narrow`/`broaden`/`adjust`/`split`/`merge`/`label_inconsistency`) | Claude |
| 30 | Screen: Improvement (**Gate 3**) + 3-Iteration honesty guard | Claude |
| 31 | Screen: Payoff — Evaluator on the 10 unlabelled Runs | Claude |

Two things to preserve from the superseded spec because they're the most intellectually honest
parts of it:

- **`label_inconsistency`** treats your Labels as evidence, not infallible truth. When two Runs
  with materially identical behaviour got opposite Verdicts, the agent surfaces the pair and
  asks which you stand by. Inter-annotator inconsistency is the central practical problem in
  human eval; a demo that pretends otherwise argues something weaker.
- **The 3-Iteration guard.** After three rounds against the same Holdout you're overfitting to
  it, and the system says so and sends you back to labelling. One conditional, and it gives the
  lifecycle a circular ending rather than a green checkmark.

---

## Working agreement

**Per component (yours):** issue → branch → PR → `/code-review` → merge. Issues carry
acceptance criteria; PRs stay small enough to review in one pass.

**Unblocking:** the Phase 0 conformance suite is yours to run any time. Never wait on a review
to know whether your Trace output is valid.

**Learning records:** `learning-records/NNNN-slug.md` — short notes capturing non-obvious
insights as you hit them, written at the end of a session by either of us. Not lessons, not
documentation. The target is things like *"the Binding Trace has to record step index, not
just the resolved value, or the misalignment agent can't tell a stale read from a wrong read."*
Five minutes per session, and it's the direct fix for losing context between sessions.

**Vocabulary:** use `CONTEXT.md` terms in issue titles, commits, and code. Two that will bite
if they drift: a Judge **Fires** when it detects failure (inverted against a `pass`/`fail`
Verdict), and an **Evaluator** is the assembled set while a **Judge** detects one Failure Mode.

---

## Risks

**The Handbook is load-bearing and unproven.** It inherits the "highest-risk asset" role the
seeded critiques held in the old spec. If it isn't genuinely adversarial the agent won't fail
interestingly, the Taxonomy will have one member, and Phases 5–7 all degrade. Mitigated by the
#13 health-check gate before any labelling happens.

**Synthesis quality is unproven until built.** The design assumes an Opus call can turn a
ratified Failure Mode plus its Critiques into a decent Judge. Probably true, but it's the one
place the project could be structurally sound and still feel weak. Mitigated by the vertical
slice gate in Phase 3 — hand-write the H1 Judge first, so we know what "good" looks like before
asking a model for it.

~~**Two-language schema drift.**~~ **Resolved in #1.** The Trace shape is defined once in zod
and exported to `schema/trace.schema.json`, which the agent validates against — so shape
cannot diverge. What remains genuinely implemented twice is the handful of *semantic* rules
JSON Schema can't express (Final Answer is terminal, a tool result needs a preceding call,
an abstention states no figure); the shared fixtures under `fixtures/traces/` are parsed by
both suites to keep those honest.

**Front-loaded human involvement.** Your coding concentrates in Phases 0–2. If that turns out
to be less practice than you wanted, claim #15 — say so before Phase 3 starts, since I'll
otherwise have built it.
