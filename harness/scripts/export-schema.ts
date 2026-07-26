/**
 * Regenerates `schema/trace.schema.json` from the zod schema.
 *
 * The generated file is committed and is what the Python agent validates against, so the
 * Trace shape is never written twice. Run after any change to `src/domain/trace.ts`;
 * `npm test` fails if the committed artifact is stale.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { TraceSchema } from "../src/domain/trace.js";

const OUT = fileURLToPath(new URL("../../schema/trace.schema.json", import.meta.url));

export function buildJsonSchema(): unknown {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://github.com/jms-dcksn/human-driven-evals/schema/trace.schema.json",
    title: "Trace",
    description:
      "One Run's execution record. Generated from harness/src/domain/trace.ts — do not edit by hand.",
    ...(z.toJSONSchema(TraceSchema, { target: "draft-2020-12" }) as Record<string, unknown>),
  };
}

export function serialise(schema: unknown): string {
  return JSON.stringify(schema, null, 2) + "\n";
}

const invokedDirectly =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (invokedDirectly) {
  writeFileSync(OUT, serialise(buildJsonSchema()));
  console.log(`wrote ${OUT}`);
}
