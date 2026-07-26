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

/** Free-form payloads. Tool arguments and results vary per tool and are not part of the contract. */
const JsonObject = z.record(z.string(), z.unknown());

export const ToolCallStepSchema = z.strictObject({
  kind: z.literal("tool_call"),
  tool: z.string().min(1),
  args: JsonObject,
});

export const ToolResultStepSchema = z.strictObject({
  kind: z.literal("tool_result"),
  tool: z.string().min(1),
  /** false means the tool failed. A confident Final Answer after `ok: false` is a Failure Mode. */
  ok: z.boolean(),
  result: JsonObject.optional(),
  error: z.string().optional(),
});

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
   * Who the Question is *about* — not who the agent looked up. Without this, applying the
   * right policy to the wrong Employee Record is undetectable.
   */
  subjectEmployee: z.string().min(1),
  steps: z.array(StepSchema).min(1),
});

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
