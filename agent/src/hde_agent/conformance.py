"""Validate Traces against the contract shared with the harness (ADR-0002).

The shape is not defined here. `schema/trace.schema.json` is generated from the harness's zod
schema and is the single source of truth; this module loads it. Semantic rules that JSON Schema
cannot express are mirrored from `checkTraceSemantics` in `harness/src/domain/trace.ts` — if you
change one, change the other, and the shared fixtures will tell you if you forgot.

Call `validate_trace` before writing a Run to disk so a malformed Trace fails at generation time
rather than surfacing as a mystery in the harness days later.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator
from jsonschema.exceptions import ValidationError, best_match

REPO_ROOT = Path(__file__).resolve().parents[3]
SCHEMA_PATH = REPO_ROOT / "schema" / "trace.schema.json"


class TraceInvalid(Exception):
    """Raised when a Trace violates the contract. Carries every problem, not just the first."""

    def __init__(self, problems: list[str]) -> None:
        self.problems = problems
        super().__init__("Trace failed conformance:\n  - " + "\n  - ".join(problems))


@lru_cache(maxsize=1)
def _validator() -> Draft202012Validator:
    return Draft202012Validator(json.loads(SCHEMA_PATH.read_text()))


def _path(error: ValidationError) -> str:
    return "/".join(str(p) for p in error.absolute_path) or "<root>"


def _is_discriminator_mismatch(error: ValidationError) -> bool:
    """True when a sub-error is just 'this isn't the branch you wanted'."""
    return list(error.relative_path)[:1] == ["kind"] and error.validator == "const"


def _explain(error: ValidationError) -> list[str]:
    """Turn one validation error into readable messages.

    A Step that fails every branch of the `oneOf` reports the useless "is not valid under any
    of the given schemas". Steps carry a `kind` discriminator, so the intended branch is
    knowable: discard branches rejected on `kind` alone and report what the surviving branch
    actually objected to.
    """
    if not error.context:
        return [f"{_path(error)}: {error.message}"]

    branches: dict[int, list[ValidationError]] = {}
    for sub in error.context:
        branches.setdefault(sub.schema_path[0], []).append(sub)

    surviving = [
        errs
        for errs in branches.values()
        if not any(_is_discriminator_mismatch(e) for e in errs)
    ]

    if len(surviving) == 1:
        return [f"{_path(sub)}: {sub.message}" for sub in surviving[0]]

    # No branch matched the discriminator at all — the kind itself is wrong.
    kinds = sorted(
        {
            e.validator_value
            for errs in branches.values()
            for e in errs
            if _is_discriminator_mismatch(e)
        }
    )
    if kinds:
        found = error.instance.get("kind") if isinstance(error.instance, dict) else None
        return [f"{_path(error)}: unknown kind {found!r}; expected one of {kinds}"]

    best = best_match([error])
    return [f"{_path(best)}: {best.message}"] if best else [f"{_path(error)}: {error.message}"]


def schema_problems(trace: Any) -> list[str]:
    """Shape violations, as JSON-pointer-prefixed messages."""
    errors = sorted(_validator().iter_errors(trace), key=lambda e: list(e.absolute_path))
    return [message for error in errors for message in _explain(error)]


def semantic_problems(trace: dict[str, Any]) -> list[str]:
    """Coherence violations a JSON Schema cannot express.

    Mirrors `checkTraceSemantics` in the harness. Assumes the Trace is already shape-valid.
    """
    problems: list[str] = []
    steps: list[dict[str, Any]] = trace["steps"]

    finals = [s for s in steps if s["kind"] == "final_answer"]
    if len(finals) != 1:
        problems.append(f"expected exactly 1 final_answer step, found {len(finals)}")
    if steps[-1]["kind"] != "final_answer":
        problems.append("final_answer must be the last step")

    for i, step in enumerate(steps):
        if step["kind"] != "tool_result":
            continue
        if step["ok"] and "result" not in step:
            problems.append(f"step {i}: tool_result with ok=true must carry a result")
        if not step["ok"] and "error" not in step:
            problems.append(f"step {i}: tool_result with ok=false must carry an error")
        called = any(
            s["kind"] == "tool_call" and s["tool"] == step["tool"] for s in steps[:i]
        )
        if not called:
            problems.append(
                f'step {i}: tool_result for "{step["tool"]}" has no preceding tool_call'
            )

    if finals:
        fields = finals[0]["fields"]
        if fields["abstained"] and fields["statedDays"] is not None:
            problems.append("an abstained answer must not state a figure")

    return problems


def check(trace: Any) -> list[str]:
    """Every problem with a Trace. Empty list means it conforms.

    Semantics are only checked once the shape is known good — the semantic rules index into
    fields that a malformed Trace may not have.
    """
    problems = schema_problems(trace)
    if problems:
        return problems
    return semantic_problems(trace)


def validate_trace(trace: Any) -> dict[str, Any]:
    """Return the Trace, or raise TraceInvalid listing everything wrong with it."""
    problems = check(trace)
    if problems:
        raise TraceInvalid(problems)
    return trace


def validate_file(path: Path) -> dict[str, Any]:
    return validate_trace(json.loads(Path(path).read_text()))
