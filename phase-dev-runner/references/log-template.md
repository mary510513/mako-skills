# Phased Development Run Log Template

Use this template for every staged development run when the source workflow expects a log, including completed, skipped, blocked, and failed runs.

```markdown
# [Source Doc Stem] [Stage ID] Development Log

- Source document:
- Stage:
- Started at:
- Finished at:
- Run result: completed | skipped | blocked | critical_gap | failed
- Previous stage status:
- Current stage status before run:
- Current stage status after run:
- Git status before:
- Git status after:
- Commit:
- Development plan:

## Stage Execution Manifest

- Contract sources:
- Allowed scope:
- Acceptance contract IDs:
- External hard-gate IDs:
- Explicit exclusions:
- Allowed files/modules:

## Advisory Observations

- Observation:
- Suggested owner:
- Did not affect stage status: yes

## Stage Readiness Check

- Result: No Gap | Minor Readiness Gap | Critical Gap
- Evidence:
- Action taken:

## Implementation Direction Check

- Relevant files inspected:
- Existing patterns found:
- Proposed implementation direction:
- Reuse vs new module decision:
- Risks or conflicts:
- Decision: proceed | blocked | critical_gap

## Work Performed

## Code Writer

<!-- Only when Antigravity wrote the code (see antigravity-coding.md). -->
- Models (review / code):
- Test review rounds: concerns, each with its kind, cited requirement, and the ruling:
- Code and fix rounds: files changed per round:
- Files restored (tests, spec, plan, or out of scope):
- stderr notices:
- Taken over by Claude: no | yes, at which step and why

## Validation

- Plan baseline (first stage only: the full test command before the plan) and its failures:
- Existing tests of the changed parts, and the expected results changed before the code:
- Regression tests written first, with their failing output before the fix:
- Commands run and results:
- Tests of the changed parts and the parts that use them, and quick checks, after implementation:
- Full test command (last stage only): new failures (none allowed) / plan baseline failures still present:

## Acceptance Contract Matrix

| Contract ID / source | Assertion | Evidence method | Result | Evidence / reason |
|---|---|---|---|---|
| | | | pass | |

## Codex Cross-Review

- Gate B: run | left to the coordinator's verification
- Codex availability: available | unavailable (reason)
- Reviewer per gate: Codex | Antigravity (model) | Claude subagent (model) | none (user approved running without review, or unattended with no reviewer able to run)

| Gate | Round | Verdict | Severity | Contract ID | Issue | Handling: fixed / dismissed (evidence) / advisory / escalated |
|---|---|---|---|---|---|---|
| A plan | 1 | | | | | |
| B diff | 1 | | | | | |

## Root Cause Analysis

- Symptom / reproducibility:
- Error evidence:
- Code, configuration, logs, and dependencies inspected:
- Hypotheses tested:
- Safe repairs or retries attempted:
- Root-cause classification:
- Why this cannot be resolved within the current stage:
- Required external action and responsible party:

## Terminal Closure

- Closing Gate: passed | failed
- Base commit:
- Terminal next action:
- Reason for terminal outcome:

## Files Changed

## Follow-up / Human Intervention Needed
```

