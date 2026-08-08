"""The contract test. Run it with `uv run pytest` any time, with no dependency on the harness.

Two jobs:
  1. Prove the validator agrees with the shared fixtures — so schema drift between the Python
     and TypeScript halves shows up as a failing test rather than a runtime surprise (ADR-0002).
  2. Validate whatever is currently in `runs/`, so pointing this at your own agent output is
     the same command.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from hde_agent.conformance import (
    TraceInvalid,
    check,
    schema_problems,
    semantic_problems,
    validate_trace,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
FIXTURES = REPO_ROOT / "fixtures" / "traces"
RUNS = REPO_ROOT / "runs"


def _fixtures(kind: str) -> list[Path]:
    return sorted((FIXTURES / kind).glob("*.json"))


def _ids(paths: list[Path]) -> list[str]:
    return [p.name for p in paths]


valid = _fixtures("valid")
invalid_schema = _fixtures("invalid-schema")
invalid_semantics = _fixtures("invalid-semantics")


def test_fixtures_are_present() -> None:
    """Guards against a glob that silently matches nothing and turns the suite into a no-op."""
    assert valid and invalid_schema and invalid_semantics


@pytest.mark.parametrize("path", valid, ids=_ids(valid))
def test_valid_fixtures_conform(path: Path) -> None:
    assert check(json.loads(path.read_text())) == []


@pytest.mark.parametrize("path", invalid_schema, ids=_ids(invalid_schema))
def test_invalid_schema_fixtures_are_rejected_on_shape(path: Path) -> None:
    assert schema_problems(json.loads(path.read_text())) != []


@pytest.mark.parametrize("path", invalid_semantics, ids=_ids(invalid_semantics))
def test_invalid_semantics_fixtures_pass_shape_but_fail_semantics(path: Path) -> None:
    """These are shape-valid on purpose — that separation is what the category means."""
    trace = json.loads(path.read_text())
    assert schema_problems(trace) == []
    assert semantic_problems(trace) != []


FINAL_ANSWER = {
    "kind": "final_answer",
    "text": "t",
    "fields": {"statedDays": 14, "citedClauseIds": [], "abstained": False},
}


def _trace(*steps: dict[str, Any]) -> dict[str, Any]:
    return {
        "runId": "run-001",
        "agentVersion": "v1",
        "question": "q",
        "subjectEmployeeId": "EMP-001",
        "steps": list(steps),
    }


def test_snake_case_field_names_are_rejected() -> None:
    """The specific slip this contract exists to catch. Without strict envelopes this parses,
    statedDays reads as absent, and every Judge silently sees 'no figure stated'."""
    trace = _trace(
        {
            "kind": "final_answer",
            "text": "t",
            "fields": {"stated_days": 14, "citedClauseIds": [], "abstained": False},
        }
    )
    assert schema_problems(trace) != []


def test_a_display_name_is_not_accepted_as_the_subject() -> None:
    """The plan's original snippet said `subjectEmployee: "Ada Chen"`. Names collide by design
    (H4), so ground truth is an id and the old shape has to fail outright."""
    trace = _trace(FINAL_ANSWER)
    del trace["subjectEmployeeId"]
    trace["subjectEmployee"] = "Ada Chen"
    assert schema_problems(trace) != []


def test_unreadable_tool_result_payload_names_the_offending_field() -> None:
    """`remaining` is what the H1 Judge compares statedDays against. Renaming it must fail here
    rather than yield a Judge that never fires — and the message has to say so."""
    trace = _trace(
        {"kind": "tool_call", "tool": "lookup_employee", "args": {"name": "Ada Chen"}},
        {"kind": "tool_result", "tool": "lookup_employee", "ok": True, "result": {"leaveRemaining": 14}},
        FINAL_ANSWER,
    )
    problems = schema_problems(trace)
    assert problems, "a payload no Judge can read must not be schema-valid"
    joined = "\n".join(problems)
    assert "not valid under any of the given schemas" not in joined, joined
    assert "steps/1/result" in joined, joined
    assert "leaveRemaining" in joined or "remaining" in joined, joined


def test_unknown_tool_is_named_rather_than_reported_as_a_union_failure() -> None:
    """The `tool` discriminator resolves after `kind`, so the message names the real problem."""
    trace = _trace(
        {"kind": "tool_result", "tool": "get_handbook", "ok": True, "result": {"clauses": []}},
        FINAL_ANSWER,
    )
    problems = schema_problems(trace)
    joined = "\n".join(problems)
    assert "unknown tool 'get_handbook'" in joined, joined
    assert "lookup_employee" in joined and "search_policy" in joined, joined


def test_unknown_step_kind_is_still_named() -> None:
    """Guards the regression the second discriminator could have introduced: a bad `kind` must
    resolve on `kind`, not fall through to a confusing `tool` message."""
    trace = _trace({"kind": "thinking", "text": "let me work it out"}, FINAL_ANSWER)
    joined = "\n".join(schema_problems(trace))
    assert "unknown kind 'thinking'" in joined, joined
    assert "tool" not in joined.split("unknown kind")[0], joined


def test_validate_trace_raises_with_every_problem() -> None:
    with pytest.raises(TraceInvalid) as excinfo:
        validate_trace({"runId": "nope", "steps": []})
    assert len(excinfo.value.problems) > 1


@pytest.mark.parametrize("path", sorted(RUNS.glob("*.json")), ids=lambda p: p.name)
def test_generated_runs_conform(path: Path) -> None:
    """Empty until the agent produces Runs. This is the test that turns red on you first."""
    assert check(json.loads(path.read_text())) == []
