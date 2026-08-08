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

/**
 * Collapses `oneOf: [{ oneOf: [A, B] }, C]` into `oneOf: [A, B, C]`.
 *
 * `tool_result` fans out by `tool` inside a union already discriminated by `kind`, which zod can
 * only express by nesting. Nesting is safe here — the branches are mutually exclusive on their
 * `kind`/`tool` consts, so exactly-one-match is unchanged — but the agent's validator resolves a
 * failing union by looking one level down at the discriminator, and a nested `oneOf` would put
 * `"is not valid under any of the given schemas"` back in the error output. Flatten it here so the
 * committed artifact is what the agent actually needs.
 */
function flattenOneOf(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(flattenOneOf);
  if (node === null || typeof node !== "object") return node;

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key === "oneOf" && Array.isArray(value)) {
      out[key] = value.flatMap((branch) => {
        const flat = flattenOneOf(branch) as Record<string, unknown>;
        const nested = flat?.oneOf;
        // Only inline a branch that is *nothing but* a oneOf; anything else carries
        // sibling constraints that inlining would silently drop.
        return Array.isArray(nested) && Object.keys(flat).length === 1 ? nested : [flat];
      });
    } else {
      out[key] = flattenOneOf(value);
    }
  }
  return out;
}

export function buildJsonSchema(): unknown {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://github.com/jms-dcksn/human-driven-evals/schema/trace.schema.json",
    title: "Trace",
    description:
      "One Run's execution record. Generated from harness/src/domain/trace.ts — do not edit by hand.",
    ...(flattenOneOf(z.toJSONSchema(TraceSchema, { target: "draft-2020-12" })) as Record<
      string,
      unknown
    >),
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
