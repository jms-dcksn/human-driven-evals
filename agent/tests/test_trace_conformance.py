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


def test_snake_case_field_names_are_rejected() -> None:
    """The specific slip this contract exists to catch. Without strict envelopes this parses,
    statedDays reads as absent, and every Judge silently sees 'no figure stated'."""
    trace = {
        "runId": "run-001",
        "agentVersion": "v1",
        "question": "q",
        "subjectEmployee": "Ada Chen",
        "steps": [
            {
                "kind": "final_answer",
                "text": "t",
                "fields": {"stated_days": 14, "citedClauseIds": [], "abstained": False},
            }
        ],
    }
    assert schema_problems(trace) != []


def test_validate_trace_raises_with_every_problem() -> None:
    with pytest.raises(TraceInvalid) as excinfo:
        validate_trace({"runId": "nope", "steps": []})
    assert len(excinfo.value.problems) > 1


@pytest.mark.parametrize("path", sorted(RUNS.glob("*.json")), ids=lambda p: p.name)
def test_generated_runs_conform(path: Path) -> None:
    """Empty until the agent produces Runs. This is the test that turns red on you first."""
    assert check(json.loads(path.read_text())) == []
