---
name: diagnosing-bugs
description: Use when a bug, failing test, error, crash, wrong output, intermittent failure, or performance regression needs its cause found and fixed, even when the cause looks obvious, or when the user says 壞了, 有 bug, 出錯, 為什麼會錯, 查原因, 除錯, or debug. Also used by phase-dev-runner's root-cause analysis.
---

# Diagnosing Bugs

Find the cause of a bug before changing code to fix it, then fix it with a test that proves the fix. Do not patch on an unproven theory: a patch built on one often moves the symptom instead of removing the cause. Each phase below ends on a gate: start the next phase only when the gate is met.

Commands, outputs, and logs you show may contain credentials. Write `<REDACTED>` in their place, and build loops on environment variables rather than pasted secrets.

## Phase 1: Build a loop that goes red

Every later phase depends on one command that reproduces this bug; spend most of your effort here.

Ways to build one, roughly in this order:
- a failing test at the closest seam that reaches the bug (unit, integration, or end to end);
- a script or HTTP call against a running server;
- a CLI run on a fixture input, diffed against known-good output;
- a captured request, payload, or event log replayed through the code path;
- a minimal harness that calls the failing code directly, with slow or external parts stubbed;
- for a bug that appeared between two known-good states (commit, version, dataset), a script that `git bisect run` can drive.

Tighten it before moving on:
- **Sharp:** assert the user's exact symptom, not "did not crash".
- **Fast:** seconds, not minutes.
- **Deterministic:** pin time and random seeds, isolate files and network.

For an intermittent bug, the goal is a high reproduction rate rather than a perfect repro: repeat the trigger many times, add load, or narrow the timing window until it fails often enough to work with.

**Gate:** you have run the command at least once, shown its invocation and output, and it fails with the symptom the user reported, not a different failure nearby.

If you cannot build one, stop and say what you tried. Ask for what would make one possible: access to the environment that reproduces it, a captured artifact (log, request, screen recording with timestamps), or permission for temporary instrumentation. In an unattended run, record that request and stop.

## Phase 2: Minimise

Cut inputs, steps, data, callers, and configuration one at a time, re-running the loop after each cut, and keep only what the failure needs.

**Gate:** removing any remaining element makes the loop pass.

## Phase 3: Rank hypotheses

Write 3 to 5 hypotheses before testing any of them. Each must make a prediction: "If X is the cause, changing Y will make the failure disappear." Sharpen or drop any without one.

Show the ranked list to the user before testing. In an unattended run, record the list and continue.

## Phase 4: Test one variable at a time

Tie each probe to one prediction, and change one thing at a time so the result points at one cause. Prefer a debugger or REPL. Otherwise add targeted logs at the boundaries that separate the hypotheses, each tagged with one unique prefix such as `[DEBUG-a4f2]` so they can all be found and removed later. For a performance regression, measure a baseline first, then bisect; logs rarely answer it.

**Gate:** one hypothesis is confirmed by its prediction, and you can explain why it produces the exact symptom.

## Phase 5: Fix with a regression test

Turn the minimised loop into a regression test at the seam where the bug actually happens, and watch it fail. If the only available seam cannot reproduce the real pattern (the bug needs several callers, or a chain a unit test cannot build), do not write a test there; record the missing seam as a finding and let the user decide whether to fix the structure first.

Fix the cause, not the symptom: one change, without unrelated improvements. Watch the regression test pass, re-run the original un-minimised loop, then run the project's full test command.

If three fixes in a row have failed, or each fix exposes a new problem somewhere else, stop fixing. The design is the likely problem, not the last hypothesis. Report what the attempts showed and discuss the structure with the user before a fourth attempt.

## Phase 6: Clean up

**Gate**, before calling the bug fixed:
- the original loop no longer reproduces the bug;
- the regression test passes, or the missing seam is recorded;
- every tagged debug line is removed (search for the prefix);
- throwaway harnesses are deleted or moved somewhere clearly marked;
- the confirmed cause is stated in the commit message, or in the run record when this runs inside phase-dev-runner.

## When the cause is outside the code

If the evidence shows the cause is external (an unavailable service, a permission, timing in another system), record what you checked and what it showed, add handling that fits (a clear error, a retry, a timeout), and say which parts you could not confirm. This conclusion needs the same evidence as any other.

Inside phase-dev-runner, that skill's root-cause rules decide what the result means for the stage (`blocked` or `failed`).
