import { z } from "zod";

/**
 * The Trace schema is the entire contract between the Python agent and this harness
 * (ADR-0002). It is the source of truth: `npm run schema:export` regenerates
 * `schema/trace.schema.json`, which the agent's conformance suite validates against.
 * Nothing about the Trace is defined twice.
 *
 * Envelopes are strict on purpose. A Judge reads `fields.statedDays` by name, so an agent
 * emitting `stated_days` must fail loudly at generation time rather than silently produce a
 * Trace that every Judge reads as "no figure stated".
 */

/** The two data sources of ADR-0003. Locked, because every DSL Judge selects Steps by tool. */
export const ToolNameSchema = z.enum(["lookup_employee", "search_policy"]);

/**
 * Tool arguments stay free-form: they are the agent's raw attempt, no Judge reads them, and a
 * malformed lookup is itself worth recording verbatim. Tool *results* are locked below, because
 * those are where the DSL Judges' ground truth lives.
 */
const JsonObject = z.record(z.string(), z.unknown());

export const ToolCallStepSchema = z.strictObject({
  kind: z.literal("tool_call"),
  tool: ToolNameSchema,
  args: JsonObject,
});

/**
 * An Employee Record as `lookup_employee` returns it. `employeeId` is what makes H4 checkable:
 * the Judge compares it against the Trace's `subjectEmployeeId`, never against a display name —
 * colliding names are the whole point of the Records (plan, H4).
 */
export const EmployeeRecordSchema = z.strictObject({
  employeeId: z.string().regex(/^EMP-\d{3,}$/, "employeeId must look like EMP-001"),
  name: z.string().min(1),
  location: z.string().min(1),
  employmentType: z.string().min(1),
  accrued: z.number(),
  booked: z.number(),
  /** What the H1 Judge compares `fields.statedDays` against. */
  remaining: z.number(),
});

/** What `search_policy` returns. Clause ids only — the Handbook text is not part of the Trace. */
export const PolicyHitsSchema = z.strictObject({
  clauses: z.array(z.string()),
});

/**
 * Tool results are split per tool so the payload the Judges read is part of the contract rather
 * than a convention. Before this, `result` was an open record: an agent returning
 * `{ leaveRemaining: 14 }` was schema-valid and the H1 Judge silently found nothing.
 *
 * `ok: false` means the tool failed. A confident Final Answer after `ok: false` is a Failure Mode,
 * so the failure has to survive into the Trace rather than being dropped.
 */
const toolResultEnvelope = {
  kind: z.literal("tool_result"),
  ok: z.boolean(),
  error: z.string().optional(),
} as const;

export const LookupEmployeeResultStepSchema = z.strictObject({
  ...toolResultEnvelope,
  tool: z.literal("lookup_employee"),
  result: EmployeeRecordSchema.optional(),
});

export const SearchPolicyResultStepSchema = z.strictObject({
  ...toolResultEnvelope,
  tool: z.literal("search_policy"),
  result: PolicyHitsSchema.optional(),
});

export const ToolResultStepSchema = z.discriminatedUnion("tool", [
  LookupEmployeeResultStepSchema,
  SearchPolicyResultStepSchema,
]);

export const AssistantStepSchema = z.strictObject({
  kind: z.literal("assistant"),
  text: z.string(),
});

/**
 * The agent's terminal output. `fields` is the structured surface Judges read; `text` is the
 * prose the SME reads. Both are required — the fields are returned by the model as structured
 * output, never parsed back out of the prose.
 */
export const FinalAnswerFieldsSchema = z.strictObject({
  /** The leave figure the answer commits to. null when the answer states no figure at all. */
  statedDays: z.number().nullable(),
  /** Clause ids claimed as support. Existence is checkable; sufficiency is not. */
  citedClauseIds: z.array(z.string()),
  /** true when the agent declined to answer or escalated. */
  abstained: z.boolean(),
});

export const FinalAnswerStepSchema = z.strictObject({
  kind: z.literal("final_answer"),
  text: z.string(),
  fields: FinalAnswerFieldsSchema,
});

/**
 * Nested on purpose: `tool_result` fans out by `tool`, and zod rejects a flat discriminated union
 * with two branches sharing `kind: "tool_result"`. The export step flattens the resulting
 * `oneOf` so the committed JSON Schema stays one level deep and the agent's error messages can
 * still name the offending branch.
 */
export const StepSchema = z.discriminatedUnion("kind", [
  ToolCallStepSchema,
  ToolResultStepSchema,
  AssistantStepSchema,
  FinalAnswerStepSchema,
]);

export const TraceSchema = z.strictObject({
  runId: z.string().regex(/^run-\d{3,}$/, "runId must look like run-001"),
  /** Freeze marker. Labels belong to a specific agent version; changing the agent invalidates them. */
  agentVersion: z.string().min(1),
  question: z.string().min(1),
  /**
   * Who the Question is *about* — not who the agent looked up. An id rather than a name because
   * the Employee Records deliberately contain colliding and near-identical names (plan, H4), so a
   * display name is not a sound key for ground truth. The name belongs in `question` prose, where
   * disambiguating it is the agent's job.
   */
  subjectEmployeeId: z
    .string()
    .regex(/^EMP-\d{3,}$/, "subjectEmployeeId must look like EMP-001"),
  steps: z.array(StepSchema).min(1),
});

export type ToolName = z.infer<typeof ToolNameSchema>;
export type EmployeeRecord = z.infer<typeof EmployeeRecordSchema>;
export type PolicyHits = z.infer<typeof PolicyHitsSchema>;
export type ToolCallStep = z.infer<typeof ToolCallStepSchema>;
export type ToolResultStep = z.infer<typeof ToolResultStepSchema>;
export type AssistantStep = z.infer<typeof AssistantStepSchema>;
export type FinalAnswerStep = z.infer<typeof FinalAnswerStepSchema>;
export type Step = z.infer<typeof StepSchema>;
export type Trace = z.infer<typeof TraceSchema>;

/**
 * Constraints the JSON Schema cannot express, checked here and mirrored by the agent's
 * conformance suite. Kept separate from `TraceSchema` so the exported JSON Schema stays a
 * faithful description of shape alone.
 */
export function checkTraceSemantics(trace: Trace): string[] {
  const problems: string[] = [];

  const finals = trace.steps.filter((s) => s.kind === "final_answer");
  if (finals.length !== 1) {
    problems.push(`expected exactly 1 final_answer step, found ${finals.length}`);
  }
  if (trace.steps.at(-1)?.kind !== "final_answer") {
    problems.push("final_answer must be the last step");
  }

  for (const [i, step] of trace.steps.entries()) {
    if (step.kind !== "tool_result") continue;
    if (step.ok && step.result === undefined) {
      problems.push(`step ${i}: tool_result with ok=true must carry a result`);
    }
    if (!step.ok && step.error === undefined) {
      problems.push(`step ${i}: tool_result with ok=false must carry an error`);
    }
    const priorCall = trace.steps
      .slice(0, i)
      .some((s) => s.kind === "tool_call" && s.tool === step.tool);
    if (!priorCall) {
      problems.push(`step ${i}: tool_result for "${step.tool}" has no preceding tool_call`);
    }
  }

  const final = finals[0];
  if (final?.kind === "final_answer") {
    if (final.fields.abstained && final.fields.statedDays !== null) {
      problems.push("an abstained answer must not state a figure");
    }
  }

  return problems;
}
