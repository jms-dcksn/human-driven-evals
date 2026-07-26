# Human-Driven Evals

A harness for building agent evaluators from human judgement rather than from a
specification. An SME labels real agent runs; structure is derived from those
labels and ratified by the SME; evaluators are synthesised per ratified failure
mode; and disagreement between evaluator and SME drives an improvement loop.

## The agent under evaluation

**Handbook**:
The HR leave and benefits policy document the agent reasons over. Composed of
Clauses.
_Avoid_: policy doc, knowledge base, corpus

**Clause**:
One addressable, citable rule in the Handbook. Has a stable id.
_Avoid_: policy, rule, section

**Employee Record**:
One employee's data — tenure, location, employment type, accrued and remaining
leave. The second source the agent reads, distinct from the Handbook.
_Avoid_: employee, profile, user

**Question**:
The natural-language input given to the agent for one Run.
_Avoid_: query, prompt, case, input

## Execution

**Run**:
One execution of the agent over one Question. The unit that gets labelled,
judged, and scored. Identified by a Run Id.
_Avoid_: sample, row, example, case

**Trace**:
The ordered record of what happened during a Run — the Steps. A Run *has* a
Trace; the two are not interchangeable.
_Avoid_: transcript, log, history

**Step**:
One event in a Trace: a tool call, a tool result, an assistant turn, or the
Final Answer.
_Avoid_: turn, event, message

**Final Answer**:
The agent's terminal output for a Run. Carries prose plus extracted fields,
including its stated figures and the Clause ids it cites.
_Avoid_: response, output, result, completion

**Citation**:
A Clause id the Final Answer claims as support. Its *existence* is mechanically
checkable; whether it *supports* the answer is not.
_Avoid_: reference, source, evidence

## Human judgement

**SME**:
The human doing the labelling. Single operator in this harness — there is no
visitor and no second annotator.
_Avoid_: user, labeller, annotator, reviewer, visitor

**Verdict**:
`pass` or `fail`. Produced by an SME *and* by a Judge — always qualify which
when both are in play.
_Avoid_: rating, score, grade, outcome

**Critique**:
The SME's freeform prose explaining a Verdict. Unstructured by design: no tags,
no categories, no checklist. The raw material the Taxonomy is derived from.
_Avoid_: comment, note, feedback, annotation

**Label**:
A Verdict and a Critique together, applied to one Run by the SME.
_Avoid_: judgement, assessment, mark

## Derived structure

**Cluster Proposal**:
A grouping of Critiques suggested by the clustering agent. Unratified — has no
authority until the SME acts on it.
_Avoid_: cluster, group, category

**Failure Mode**:
A named, SME-ratified category of agent failure. A Cluster Proposal becomes a
Failure Mode only by passing the ratification gate.
_Avoid_: failure type, error class, bug class, issue

**Taxonomy**:
The complete set of ratified Failure Modes. Amendable later — a `split` or
`merge` proposal from the improvement loop reaches back and changes it.
_Avoid_: schema, ontology, categories

## Evaluation

**Judge**:
One detector for exactly one Failure Mode. Either an LLM Judge or a DSL Judge.
_Avoid_: check, scorer, test, assertion, detector

**Evaluator**:
The assembled set of Judges plus the rule that combines them. One per project.
An Evaluator is composed of Judges — the two are not synonyms.
_Avoid_: eval, suite, harness

**Fires**:
What a Judge does when it asserts its Failure Mode is present in a Run. A Judge
firing means the Run failed — the polarity is inverted relative to a Verdict and
is a standing source of confusion.
_Avoid_: triggers, matches, passes, hits

**DSL Judge**:
A Judge expressed as a validated AST evaluated against the Trace. Deterministic,
instant, and carries a Binding Trace.
_Avoid_: code judge, rule, heuristic, programmatic judge

**LLM Judge**:
A Judge expressed as a prompt, evaluated by a model against the Trace.
_Avoid_: model judge, AI judge, semantic judge

**Binding Trace**:
The record of what a DSL Judge actually read while evaluating — each accessor,
the value it resolved to, and the Step it came from. What makes a DSL Judge
diagnosable rather than merely correct or incorrect.
_Avoid_: bindings, debug output, execution log

## Measurement

**Alignment**:
How well the Evaluator's Verdicts match the SME's Verdicts. Measured on the
Holdout only.
_Avoid_: accuracy, correlation, agreement rate, performance

**Build Set**:
The labelled Runs the synthesis agent is permitted to read when constructing
Judges.
_Avoid_: training set, dev set

**Holdout**:
The labelled Runs reserved for measuring Alignment. Never read during synthesis.
_Avoid_: test set, validation set, eval set

**Iteration**:
One pass of the improvement loop — propose, apply, re-score. Counted, because
repeated Iterations against the same Holdout erode its independence.
_Avoid_: round, cycle, epoch, revision
