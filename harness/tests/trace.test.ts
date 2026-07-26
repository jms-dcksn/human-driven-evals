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

test("strict envelopes reject a snake_case field name", () => {
  const result = TraceSchema.safeParse({
    runId: "run-001",
    agentVersion: "v1",
    question: "q",
    subjectEmployee: "Ada Chen",
    steps: [
      {
        kind: "final_answer",
        text: "t",
        fields: { stated_days: 14, citedClauseIds: [], abstained: false },
      },
    ],
  });
  expect(result.success).toBe(false);
});
