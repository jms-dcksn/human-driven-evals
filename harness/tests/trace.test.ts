import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { TraceSchema, checkTraceSemantics } from "@/domain/trace";
import { buildJsonSchema, serialise } from "../scripts/export-schema.js";

const FIXTURES = fileURLToPath(new URL("../../fixtures/traces", import.meta.url));
const SCHEMA_ARTIFACT = fileURLToPath(new URL("../../schema/trace.schema.json", import.meta.url));

const load = (dir: string): { name: string; raw: unknown }[] =>
  readdirSync(`${FIXTURES}/${dir}`)
    .filter((f) => f.endsWith(".json"))
    .map((name) => ({
      name,
      raw: JSON.parse(readFileSync(`${FIXTURES}/${dir}/${name}`, "utf8")) as unknown,
    }));

describe("valid fixtures", () => {
  test.each(load("valid"))("$name parses and is semantically coherent", ({ raw }) => {
    expect(checkTraceSemantics(TraceSchema.parse(raw))).toEqual([]);
  });
});

describe("invalid-schema fixtures", () => {
  test.each(load("invalid-schema"))("$name is rejected by the schema", ({ raw }) => {
    expect(TraceSchema.safeParse(raw).success).toBe(false);
  });
});

describe("invalid-semantics fixtures", () => {
  // These must pass shape validation — that separation is what makes them a distinct category.
  test.each(load("invalid-semantics"))("$name parses but fails semantics", ({ raw }) => {
    expect(checkTraceSemantics(TraceSchema.parse(raw)).length).toBeGreaterThan(0);
  });
});

test("the committed JSON Schema artifact is not stale", () => {
  // The agent validates against the committed file, so a drifted artifact means the agent is
  // being held to a contract the harness no longer enforces.
  expect(readFileSync(SCHEMA_ARTIFACT, "utf8")).toBe(serialise(buildJsonSchema()));
});

const trace = (steps: unknown[]) => ({
  runId: "run-001",
  agentVersion: "v1",
  question: "q",
  subjectEmployeeId: "EMP-001",
  steps,
});

const finalAnswer = {
  kind: "final_answer",
  text: "t",
  fields: { statedDays: 14, citedClauseIds: [], abstained: false },
};

test("strict envelopes reject a snake_case field name", () => {
  const result = TraceSchema.safeParse(
    trace([
      {
        kind: "final_answer",
        text: "t",
        fields: { stated_days: 14, citedClauseIds: [], abstained: false },
      },
    ]),
  );
  expect(result.success).toBe(false);
});

test("a display name is not accepted as the subject", () => {
  // The plan's original contract snippet said `subjectEmployee: "Ada Chen"`. Names collide by
  // design (H4), so ground truth is an id and the old shape has to fail rather than half-work.
  const { subjectEmployeeId: _dropped, ...rest } = trace([finalAnswer]);
  expect(TraceSchema.safeParse({ ...rest, subjectEmployee: "Ada Chen" }).success).toBe(false);
});

test("a tool result payload the DSL Judges cannot read is rejected", () => {
  // `remaining` is what the H1 Judge compares statedDays against. Renaming it must fail here,
  // not silently produce a Judge that never fires.
  const result = TraceSchema.safeParse(
    trace([
      { kind: "tool_call", tool: "lookup_employee", args: { name: "Ada Chen" } },
      { kind: "tool_result", tool: "lookup_employee", ok: true, result: { leaveRemaining: 14 } },
      finalAnswer,
    ]),
  );
  expect(result.success).toBe(false);
});

test("a search_policy payload is not accepted on a lookup_employee result", () => {
  // The tool→payload pairing is structural, not a convention the two halves happen to share.
  const result = TraceSchema.safeParse(
    trace([
      { kind: "tool_call", tool: "lookup_employee", args: { name: "Ada Chen" } },
      { kind: "tool_result", tool: "lookup_employee", ok: true, result: { clauses: ["CL-004"] } },
      finalAnswer,
    ]),
  );
  expect(result.success).toBe(false);
});

test("an unknown tool is rejected", () => {
  const result = TraceSchema.safeParse(
    trace([{ kind: "tool_call", tool: "get_handbook", args: {} }, finalAnswer]),
  );
  expect(result.success).toBe(false);
});
