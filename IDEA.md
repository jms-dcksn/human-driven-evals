# Human driven evals

> **Read this first (added 2026-07-26).** This is the original idea doc, kept for its framing
> and motivation. Parts of it have since been decided against — build from
> [`docs/plans/2026-07-26-collaborative-build-plan.md`](docs/plans/2026-07-26-collaborative-build-plan.md),
> `CONTEXT.md`, and `docs/adr/` instead.
>
> Still current: the premise and the argument for human-first evals (everything above
> "## Agent"), the lifecycle stages, and the deliberate-practice build approach.
>
> **Superseded:**
> - **The whole "## Agent" section.** The AP invoice exception + GL coding agent was replaced by
>   an HR leave and benefits agent — chosen for arithmetic (which a DSL judge can check and a
>   human can tune) and two data sources (which makes wrong-record errors possible at all).
>   Its generator also emitted the answer key, which undercut the project's own thesis. See
>   ADR-0003, which records the full reasoning and the intermediate simplified-GL option.
> - **"Analysis agent asynchronously review human labels"** (lifecycle, line 24). The flow is
>   sequential with three human gates, plus a computed readiness indicator — the cheap version
>   of the threshold idea. Background clustering buys nothing in a single-operator tool.
>
> The division of labour the build approach asks for is settled: James writes the agent under
> evaluation, Claude writes the evaluation harness. See the plan.

You have an agent built - now what?

Creating a great eval set is important, but hard.

How can I anticipate all the ways this agent could fail? What is a good representative distribution of input data to stimulate this agent? Will it get off track during the run? Will it confidently provide an incorrect answer? Will it end a conversation too early? How will it handle tool call failures?

The questions go on forever. THe very nature of LLMs provides such a wide surface of possible failure modes - many of which will only emerge in production. In many cases it isn't practical or possible to build the perfect dataset for evals. 

So how do we mitigate the risk of creating a poor experience for users? 

Most evaluation frameworks steer you to building an LLM judge, using code/heuristics, or using an agent to analyse traces to find failure modes and inform a judge build. 

All of these approaches fall short - great evals start with human intuition that maps the intent of the agent to possible application failures. Great data and insights comes from looking at real agent runs, and leveraging that human intuition to find the common failure modes, characterize those against the intent of the application. Evaluators should be built from the combination of intuition, insight and data for thorough definition.

This project will be a demo of an evaluation harness that is human-first. 

The lifecycle is:

- Build a dataset
- Run the agent across the dataset
- Manual labelling of that dataset
- Analysis agent asynchronously review human labels and begins building evaluators
- Once a threshold of labelled data is crossed, evaluators are recommended to user
- Evaluators are run on original dataset and verified against labels for human alignment
- mis-alignment drives an improvement loop
- Once alignment crosses threshold, evaluators are recommended as sufficiently capable


## Agent

We'll build this agent: 

AP invoice exception + GL coding agent — recommended

You already built the demo assets (ML-resistant invoice PDFs, purchase agreement with deliberate term discrepancies, GL reference guide), so the generator is half-done.

Generator (inverted): sample a vendor → contract (rates, payment terms, effective dates) → PO → receipts → invoice. Then inject exactly one labeled exception from a fixed taxonomy: price_variance, qty_over_receipt, duplicate, term_mismatch, missing_po, tax_miscalc, expired_contract, none. The generator emits the label, the expected GL split, and the minimal sufficient evidence set as a byproduct.

Tools (5–6, all local SQLite/JSON — no live APIs needed):
lookup_vendor(name) (fuzzy, returns candidates), get_po(po_id), get_receipts(po_id), search_contract_clauses(vendor_id, topic), gl_chart_search(description), check_duplicates(vendor_id, amount, date_window)

Output schema: {exception_class, gl_lines:[{account, cost_center, amount}], variance_amount, route: pay|hold|escalate, evidence:[record_id]}

Scoring — primarily code-based evaluators, with optional LLM judge(s)

exception_class: exact enum
gl_lines: set equality on (account, cost_center); amounts within $0.01; hard constraint that lines sum to invoice total
variance_amount: tolerance compare
evidence: F1 against the generator's minimal sufficient set
trajectory: check_duplicates must precede route=pay; penalize redundant calls against minimal-path length

Difficulty dials that don't touch the scorer: vendor name variants ("ACME Corp." vs "Acme Corporation LLC"), two plausible GL codes separable only by a contract clause (forces the second hop), contracts with supersession dates.

## project build approach

I want to use this project to delibirately practice some light coding. Specifically, I want to write some of the agent code by hand. I can build some of the evaluator functions too.

Help plan out how we approach this together - treat me like your building partner, we'll divide and conquer the project together and you can review my work. This is concretely so I can internalize deeply the concepts in this project and practice certain skills.




